import { getWalletSession, isSameOrigin, json, readJson } from './wallet/auth/_shared.js';
import { ROOM_ID_PATTERN, parseJsonObject, validatePayloadObject } from './community/_shared.js';

const MOMENT_ID_PATTERN = /^(mom_|moment_)[A-Za-z0-9_-]{1,140}$/;

export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to view Moments.' }, 401);

  try {
    const now = new Date().toISOString();
    const result = await env.DB.prepare(
      `SELECT payload_json FROM moments
        WHERE expires_at > ?
        ORDER BY created_at DESC
        LIMIT 100`
    ).bind(now).all();
    void env.DB.prepare('DELETE FROM moments WHERE expires_at <= ?').bind(now).run().catch(() => undefined);
    return json({ moments: (result.results || []).map((row) => parseJsonObject(row.payload_json)) });
  } catch {
    return json({ error: 'Moments are temporarily unavailable.' }, 503);
  }
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to post a Moment.' }, 401);

  const parsed = await readJson(request, 65_536);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const body = parsed.value || {};
  const action = typeof body.action === 'string' ? body.action : 'create';

  try {
    if (action === 'interact') {
      const momentId = typeof body.momentId === 'string' ? body.momentId.trim() : '';
      const interaction = typeof body.interaction === 'string' ? body.interaction : '';
      if (!MOMENT_ID_PATTERN.test(momentId) || !['view', 'like', 'unlike', 'comment'].includes(interaction)) {
        return json({ error: 'Invalid Moment interaction.' }, 400);
      }
      const row = await env.DB.prepare('SELECT payload_json FROM moments WHERE id = ? LIMIT 1').bind(momentId).first();
      if (!row) return json({ error: 'Moment not found.' }, 404);
      const moment = parseJsonObject(row.payload_json);
      const me = session.app_user_id;
      if (interaction === 'view') {
        moment.viewedBy = Array.from(new Set([...(Array.isArray(moment.viewedBy) ? moment.viewedBy : []), me]));
      } else if (interaction === 'like') {
        moment.likedBy = Array.from(new Set([...(Array.isArray(moment.likedBy) ? moment.likedBy : []), me]));
      } else if (interaction === 'unlike') {
        moment.likedBy = (Array.isArray(moment.likedBy) ? moment.likedBy : []).filter((id) => id !== me);
      } else {
        const text = typeof body.comment?.text === 'string' ? body.comment.text.trim().slice(0, 1000) : '';
        const commentId = typeof body.comment?.id === 'string' ? body.comment.id.slice(0, 160) : '';
        if (!text || !ROOM_ID_PATTERN.test(commentId)) return json({ error: 'Invalid comment.' }, 400);
        moment.comments = Array.isArray(moment.comments) ? moment.comments : [];
        if (!moment.comments.some((c) => c.id === commentId)) {
          moment.comments.push({
            id: commentId,
            userId: me,
            userName: session.user?.displayName || 'Member',
            userPhoto: session.user?.profilePicture || '',
            text,
            createdAt: typeof body.comment?.createdAt === 'string' ? body.comment.createdAt : new Date().toISOString()
          });
        }
      }
      await env.DB.prepare('UPDATE moments SET payload_json = ? WHERE id = ?')
        .bind(JSON.stringify(moment), momentId).run();
      return json({ ok: true, moment });
    }

    const moment = body.moment;
    if (!validatePayloadObject(moment)) return json({ error: 'Invalid Moment.' }, 400);
    if (!MOMENT_ID_PATTERN.test(String(moment.id || ''))) return json({ error: 'Invalid Moment reference.' }, 400);
    if (moment.userId !== session.app_user_id) {
      return json({ error: 'Moments can only be posted as yourself.' }, 403);
    }
    if (typeof moment.mediaUrl !== 'string' || !moment.mediaUrl) {
      return json({ error: 'A Moment needs a photo or video.' }, 400);
    }
    const inserted = await env.DB.prepare(
      `INSERT INTO moments (id, user_app_user_id, payload_json, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(id) DO NOTHING
       RETURNING id`
    ).bind(
      moment.id,
      session.app_user_id,
      JSON.stringify(moment),
      typeof moment.createdAt === 'string' ? moment.createdAt : new Date().toISOString(),
      typeof moment.expiresAt === 'string' ? moment.expiresAt : new Date(Date.now() + 24 * 3600 * 1000).toISOString()
    ).first();
    return json({ ok: true, alreadyExists: !inserted, moment }, 201);
  } catch {
    return json({ error: 'Could not save this Moment.' }, 503);
  }
}

export async function onRequestDelete({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to delete a Moment.' }, 401);

  const parsed = await readJson(request, 8_192);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const momentId = typeof parsed.value?.id === 'string' ? parsed.value.id.trim() : '';
  if (!MOMENT_ID_PATTERN.test(momentId)) return json({ error: 'Invalid Moment reference.' }, 400);

  try {
    const deleted = await env.DB.prepare(
      'DELETE FROM moments WHERE id = ? AND user_app_user_id = ?'
    ).bind(momentId, session.app_user_id).run();
    if (!Number(deleted?.meta?.changes || 0)) return json({ error: 'Moment not found.' }, 404);
    return json({ ok: true });
  } catch {
    return json({ error: 'Could not delete this Moment.' }, 503);
  }
}
