import { getWalletSession, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';

// Clears server notifications once seen (specific ids, one conversation, or all
// when the body is empty). Rows are DELETED, not merely flagged read, so a later
// hydration can never resurrect an already-seen notification as unread.
export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to mark notifications read.' }, 401);

  const parsed = await readJson(request, 8_192);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const body = parsed.value || {};
  const conversationId = typeof body.conversationId === 'string'
    ? body.conversationId.trim().slice(0, 200)
    : '';
  const senderId = typeof body.senderId === 'string' ? body.senderId.trim().slice(0, 200) : '';
  const ids = Array.isArray(body.ids)
    ? Array.from(new Set(
        body.ids.filter((id) => typeof id === 'string' && id.length > 0 && id.length <= 200)
      )).slice(0, 100)
    : [];

  try {
    const action = typeof body.action === 'string' ? body.action : '';
    let marked = 0;
    if (action === 'clear') {
      // "Clear all": rows are deleted server-side so a later hydration can
      // never resurrect them as unread again. Keep push_dedupe rows so old
      // events stay permanently suppressed.
      const result = await env.DB.prepare(
        "DELETE FROM push_notifications WHERE app_user_id = ? AND type <> 'push_dedupe'"
      ).bind(session.app_user_id).run();
      marked += Number(result?.meta?.changes || 0);
    } else if (ids.length || conversationId || senderId) {
      // Opening a notification group deletes ONLY that group's rows (never the
      // whole inbox). The conversation/sender sweeps also catch folded rows
      // that have not been hydrated yet.
      if (ids.length) {
        const placeholders = ids.map(() => '?').join(', ');
        const result = await env.DB.prepare(
          `DELETE FROM push_notifications WHERE app_user_id = ? AND type <> 'push_dedupe' AND id IN (${placeholders})`
        ).bind(session.app_user_id, ...ids).run();
        marked += Number(result?.meta?.changes || 0);
      }
      if (conversationId) {
        const result = await env.DB.prepare(
          "DELETE FROM push_notifications WHERE app_user_id = ? AND conversation_id = ? AND type <> 'push_dedupe'"
        ).bind(session.app_user_id, conversationId).run();
        marked += Number(result?.meta?.changes || 0);
      }
      if (senderId) {
        try {
          const result = await env.DB.prepare(
            "DELETE FROM push_notifications WHERE app_user_id = ? AND sender_app_user_id = ? AND type <> 'push_dedupe'"
          ).bind(session.app_user_id, senderId).run();
          marked += Number(result?.meta?.changes || 0);
        } catch (err) {
          if (!/no such column:\s*sender_app_user_id/i.test(String(err?.message || err || ''))) throw err;
          const result = await env.DB.prepare(
            "DELETE FROM push_notifications WHERE app_user_id = ? AND type <> 'push_dedupe' AND (tag LIKE ? OR tag LIKE ?)"
          ).bind(session.app_user_id, `follow-${senderId}-%`, `like-${senderId}-%`).run();
          marked += Number(result?.meta?.changes || 0);
        }
      }
    } else {
      // Mark-all-read (empty body) clears every visible server row for this
      // user while preserving permanent push_dedupe markers.
      const result = await env.DB.prepare(
        "DELETE FROM push_notifications WHERE app_user_id = ? AND type <> 'push_dedupe'"
      ).bind(session.app_user_id).run();
      marked += Number(result?.meta?.changes || 0);
    }
    return json({ ok: true, marked });
  } catch {
    return json({ error: 'Unable to mark notifications read.' }, 503);
  }
}
