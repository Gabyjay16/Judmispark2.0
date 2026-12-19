import { getWalletSession, isSameOrigin, json } from './wallet/auth/_shared.js';
import { notifyOnlineWatchers, notifyExpiringAccesses } from './presence/_online_alerts.js';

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
    // D1-backed typing state so "typing…" works on the deployed app, where the
    // WebSocket realtime server is not available. Auto-expire after 8s.
    const rawTyping = profile.typingIn;
    const typingAt = typeof profile.typingAt === 'string' ? Date.parse(profile.typingAt) : NaN;
    const typingIn = typeof rawTyping === 'string' && rawTyping &&
      Number.isFinite(typingAt) && Date.now() - typingAt < 8000 ? rawTyping : '';
    return json({ userId, lastSeenAt, isOnline, typingIn });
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
  const hasTyping = Object.prototype.hasOwnProperty.call(body || {}, 'typingIn');
  const typingIn = typeof body?.typingIn === 'string' ? body.typingIn.trim().slice(0, 200) : '';
  try {
    // Capture the previous last-seen time so we can tell a genuine "came
    // online" transition from a routine 20s heartbeat.
    const before = await env.DB.prepare(
      'SELECT profile_json FROM wallet_auth_users WHERE account_id = ? LIMIT 1'
    ).bind(session.account_id).first();
    const previousLastSeenAt = parseProfile(before?.profile_json).lastSeenAt || null;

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
    // Persist typing state on the same row when supplied (set/stop typing).
    if (hasTyping) {
      await env.DB.prepare(
        `UPDATE wallet_auth_users
            SET profile_json = json_set(COALESCE(profile_json, '{}'), '$.typingIn', ?, '$.typingAt', ?)
          WHERE account_id = ?`
      ).bind(typingIn, typingIn ? now : '', session.account_id).run();
    }

    // Online-alert bells: notify watchers when this member comes online, and
    // warn owners whose 25 CFA weekly pass expires within 6 hours. Fire-and-
    // forget so a notification failure never breaks the heartbeat response.
    void notifyOnlineWatchers(env, session.app_user_id, previousLastSeenAt);
    let onlineIds = [];
    try {
      const onlineRows = await env.DB.prepare(
        `SELECT app_user_id FROM wallet_auth_users
          WHERE json_extract(profile_json, '$.lastSeenAt') >= ?`
      ).bind(new Date(Date.now() - ONLINE_WINDOW_MS).toISOString()).all();
      onlineIds = (onlineRows.results || []).map((r) => r.app_user_id);
    } catch {
      // Presence analytics are best-effort (e.g. minimal DB stub in tests).
    }
    void notifyExpiringAccesses(env, onlineIds);

    return json({ lastSeenAt: now });
  } catch {
    return json({ error: 'Heartbeat could not be saved.' }, 503);
  }
}
