import { getWalletSession, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';

// Marks server notifications as read (per conversation, or all when omitted)
// so grouped push counts reset once the user opens the conversation.
export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to mark notifications read.' }, 401);

  const parsed = await readJson(request, 8_192);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const conversationId = typeof parsed.value?.conversationId === 'string'
    ? parsed.value.conversationId.trim().slice(0, 200)
    : '';

  try {
    const action = typeof parsed.value?.action === 'string' ? parsed.value.action : '';
    const now = new Date().toISOString();
    let result;
    if (action === 'clear') {
      // "Clear all": rows are deleted server-side so a later hydration can
      // never resurrect them as unread again.
      result = await env.DB.prepare(
        'DELETE FROM push_notifications WHERE app_user_id = ?'
      ).bind(session.app_user_id).run();
    } else if (conversationId) {
      result = await env.DB.prepare(
        `UPDATE push_notifications SET read_at = ?
          WHERE app_user_id = ? AND conversation_id = ? AND read_at IS NULL`
      ).bind(now, session.app_user_id, conversationId).run();
    } else {
      result = await env.DB.prepare(
        `UPDATE push_notifications SET read_at = ?
          WHERE app_user_id = ? AND read_at IS NULL`
      ).bind(now, session.app_user_id).run();
    }
    return json({ ok: true, marked: Number(result?.meta?.changes || 0) });
  } catch {
    return json({ error: 'Unable to mark notifications read.' }, 503);
  }
}
