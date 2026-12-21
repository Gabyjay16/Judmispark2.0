import { getWalletSession, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';
import { notifyUser } from '../push/_webpush.js';
import { LIKE_TYPES } from './_shared.js';

function likeReply(row) {
  return {
    id: row.id,
    fromUserId: row.from_app_user_id,
    toUserId: row.to_app_user_id,
    createdAt: row.created_at,
    type: LIKE_TYPES.has(row.type) ? row.type : 'single_tap_like'
  };
}

export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to view your likes.' }, 401);

  try {
    const result = await env.DB.prepare(
      `SELECT * FROM match_likes
        WHERE from_app_user_id = ? OR to_app_user_id = ?
        ORDER BY created_at DESC
        LIMIT 200`
    ).bind(session.app_user_id, session.app_user_id).all();
    return json({ likes: (result.results || []).map(likeReply) });
  } catch {
    return json({ error: 'Likes are temporarily unavailable.' }, 503);
  }
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to like profiles.' }, 401);

  const parsed = await readJson(request, 8_192);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const body = parsed.value || {};
  const toUserId = typeof body.toUserId === 'string' ? body.toUserId.trim().slice(0, 200) : '';
  const type = typeof body.type === 'string' && LIKE_TYPES.has(body.type) ? body.type : 'single_tap_like';
  if (!toUserId) return json({ error: 'Choose a profile to like.' }, 400);
  if (toUserId === session.app_user_id) return json({ error: 'You cannot like yourself.' }, 400);

  try {
    const target = await env.DB.prepare(
      'SELECT app_user_id FROM wallet_auth_users WHERE app_user_id = ? LIMIT 1'
    ).bind(toUserId).first();
    if (!target) return json({ error: 'That member was not found.' }, 404);

    const now = new Date().toISOString();
    const likeId = typeof body.id === 'string' && /^like_[A-Za-z0-9_-]{1,140}$/.test(body.id)
      ? body.id
      : `like_${crypto.randomUUID()}`;
    // Re-syncing local data on every page load must not re-notify. Only a
    // genuinely new like (or an upgrade to greeting/super-like) rings the
    // other person. Repeat POSTs with the same pair+type are silent.
    const previous = await env.DB.prepare(
      'SELECT type FROM match_likes WHERE from_app_user_id = ? AND to_app_user_id = ? LIMIT 1'
    ).bind(session.app_user_id, toUserId).first().catch(() => null);
    const shouldNotify = !previous || (previous.type !== type && (type === 'greeting' || type === 'super_like'));
    const row = await env.DB.prepare(
      `INSERT INTO match_likes (id, from_app_user_id, to_app_user_id, type, created_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(from_app_user_id, to_app_user_id)
       DO UPDATE SET type = excluded.type, created_at = CASE
         WHEN excluded.type = 'greeting' OR excluded.type = 'super_like' THEN excluded.created_at
         ELSE match_likes.created_at END
       RETURNING *`
    ).bind(likeId, session.app_user_id, toUserId, type, now).first();
    if (shouldNotify) {
      const senderName = session.user?.displayName || 'JudmiSpark Member';
      const preview = type === 'greeting'
        ? `${senderName} sent you an instant Hello 👋`
        : `${senderName} liked your profile ❤️`;
      await notifyUser(env, toUserId, {
        title: senderName,
        senderName,
        senderUserId: session.app_user_id,
        preview,
        body: preview,
        fullBody: preview,
        tag: `like-${session.app_user_id}-${toUserId}`,
        type: 'match',
        url: '/?tab=match'
      }).catch(() => undefined);
    }
    return json({ ok: true, like: likeReply(row) }, 201);
  } catch {
    return json({ error: 'Could not save this like.' }, 503);
  }
}
