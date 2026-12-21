import { checkRateLimit, getWalletSession, isSameOrigin, json, readJson } from './wallet/auth/_shared.js';
import { notifyUser } from './push/_webpush.js';

const USER_ID_PATTERN = /^[A-Za-z0-9_-]{3,160}$/;

function targetIdFromBody(body) {
  const raw = typeof body?.userId === 'string'
    ? body.userId
    : typeof body?.targetUserId === 'string'
      ? body.targetUserId
      : '';
  return raw.trim().slice(0, 200);
}

export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to view who you follow.' }, 401);

  try {
    const following = await env.DB.prepare(
      'SELECT followed_app_user_id FROM user_follows WHERE follower_app_user_id = ? ORDER BY created_at DESC LIMIT 1000'
    ).bind(session.app_user_id).all();
    const followers = await env.DB.prepare(
      'SELECT follower_app_user_id FROM user_follows WHERE followed_app_user_id = ? ORDER BY created_at DESC LIMIT 1000'
    ).bind(session.app_user_id).all();
    return json({
      following: (following.results || [])
        .map((row) => row.followed_app_user_id)
        .filter(Boolean),
      followers: (followers.results || [])
        .map((row) => row.follower_app_user_id)
        .filter(Boolean)
    });
  } catch {
    return json({ error: 'Follows are temporarily unavailable.' }, 503);
  }
}

async function followMember({ env, request, session, targetUserId, silent }) {
  if (!(await checkRateLimit(env, request, `follows:${session.account_id}`, 240, 3600))) {
    return json({ error: 'Too many follow changes. Try again later.' }, 429);
  }
  const target = await env.DB.prepare(
    'SELECT app_user_id FROM wallet_auth_users WHERE app_user_id = ? LIMIT 1'
  ).bind(targetUserId).first();
  if (!target) return json({ error: 'That member was not found.' }, 404);

  const result = await env.DB.prepare(
    `INSERT INTO user_follows (follower_app_user_id, followed_app_user_id, created_at)
     VALUES (?, ?, ?)
     ON CONFLICT(follower_app_user_id, followed_app_user_id) DO NOTHING`
  ).bind(session.app_user_id, targetUserId, new Date().toISOString()).run();
  const created = Number(result?.meta?.changes ?? 0) > 0;

  // Only the FOLLOWED member is ever notified, and only for a genuinely new
  // follow. `silent` is used when syncing follows that already existed on this
  // device before the server knew about them — those must not ping anyone.
  if (created && !silent) {
    const followerName = String(
      session.user?.displayName || session.user?.username || 'A JudmiSpark member'
    ).trim().slice(0, 120) || 'A JudmiSpark member';
    // The name already leads the notification row / push title, so the body
    // carries only the action (Match-row structure: name, then activity).
    const preview = 'Started following you';
    const photo = typeof session.user?.profilePicture === 'string' ? session.user.profilePicture.slice(0, 500) : '';
    await notifyUser(env, targetUserId, {
      title: followerName,
      senderName: followerName,
      senderUserId: session.app_user_id,
      preview,
      body: preview,
      fullBody: preview,
      tag: `follow-${session.app_user_id}-${targetUserId}`,
      type: 'follow',
      url: '/?tab=lifestyle',
      fromUserId: session.app_user_id,
      fromUserPhoto: photo
    }).catch(() => undefined);
  }

  return json(
    { ok: true, following: true, userId: targetUserId, notified: created && !silent },
    created ? 201 : 200
  );
}

async function unfollowMember({ env, request, session, targetUserId }) {
  if (!(await checkRateLimit(env, request, `follows:${session.account_id}`, 240, 3600))) {
    return json({ error: 'Too many follow changes. Try again later.' }, 429);
  }
  const result = await env.DB.prepare(
    'DELETE FROM user_follows WHERE follower_app_user_id = ? AND followed_app_user_id = ?'
  ).bind(session.app_user_id, targetUserId).run();
  return json({
    ok: true,
    following: false,
    userId: targetUserId,
    removed: Number(result?.meta?.changes ?? 0) > 0
  });
}

async function handleChange({ request, env, unfollow }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to follow members.' }, 401);

  const parsed = await readJson(request, 8_192);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const body = parsed.value || {};
  const targetUserId = targetIdFromBody(body);
  const silent = body.silent === true;
  if (!targetUserId || !USER_ID_PATTERN.test(targetUserId)) {
    return json({ error: 'Choose a member to follow.' }, 400);
  }
  if (targetUserId === session.app_user_id) {
    return json({ error: 'You cannot follow yourself.' }, 400);
  }

  try {
    return await (unfollow ? unfollowMember : followMember)({ env, request, session, targetUserId, silent });
  } catch {
    return json({ error: 'Could not update this follow.' }, 503);
  }
}

export async function onRequestPost({ request, env }) {
  return handleChange({ request, env, unfollow: false });
}

export async function onRequestDelete({ request, env }) {
  return handleChange({ request, env, unfollow: true });
}
