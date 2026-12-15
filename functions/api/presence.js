import { getWalletSession, isSameOrigin, json } from './wallet/auth/_shared.js';

const ONLINE_WINDOW_MS = 90_000;

function parseProfile(raw) {
  try {
    const parsed = JSON.parse(raw || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

// GET /api/presence?userId=<app_user_id> -> exact server-side last-seen time.
// POST /api/presence -> heartbeat for the signed-in user (updates lastSeenAt).
export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to view presence.' }, 401);

  const userId = new URL(request.url).searchParams.get('userId') || '';
  if (!userId) return json({ error: 'Missing userId.' }, 400);

  try {
    const row = await env.DB.prepare(
      'SELECT profile_json FROM wallet_auth_users WHERE app_user_id = ? LIMIT 1'
    ).bind(userId).first();
    const profile = parseProfile(row?.profile_json);
    const lastSeenAt = typeof profile.lastSeenAt === 'string' ? profile.lastSeenAt : null;
    const lastSeenMs = lastSeenAt ? new Date(lastSeenAt).getTime() : NaN;
    const isOnline = Number.isFinite(lastSeenMs) && Date.now() - lastSeenMs < ONLINE_WINDOW_MS;
    return json({ userId, lastSeenAt, isOnline });
  } catch {
    return json({ error: 'Presence is temporarily unavailable.' }, 503);
  }
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to send a heartbeat.' }, 401);

  const now = new Date().toISOString();
  const body = await request.json().catch(() => ({}));
  const page = typeof body?.page === 'string' ? body.page.trim().slice(0, 100) : '';
  try {
    if (page) {
      await env.DB.prepare(
        `UPDATE wallet_auth_users
            SET profile_json = json_set(COALESCE(profile_json, '{}'), '$.lastSeenAt', ?, '$.currentPage', ?),
                updated_at = ?
          WHERE account_id = ?`
      ).bind(now, page, now, session.account_id).run();
    } else {
      await env.DB.prepare(
        `UPDATE wallet_auth_users
            SET profile_json = json_set(COALESCE(profile_json, '{}'), '$.lastSeenAt', ?),
                updated_at = ?
          WHERE account_id = ?`
      ).bind(now, now, session.account_id).run();
    }
    return json({ lastSeenAt: now });
  } catch {
    return json({ error: 'Heartbeat could not be saved.' }, 503);
  }
}
