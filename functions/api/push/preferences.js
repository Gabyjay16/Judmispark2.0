import { getWalletSession, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';

export const DEFAULT_PUSH_PREFERENCES = {
  enabled: true,
  notifyOnMatches: true,
  notifyOnMessages: true,
  notifyOnGifts: true,
  notifyOnReferrals: true
};

export async function getPushPreferences(env, appUserId) {
  if (!appUserId) return { ...DEFAULT_PUSH_PREFERENCES };
  try {
    const row = await env.DB.prepare(
      'SELECT * FROM push_preferences WHERE app_user_id = ? LIMIT 1'
    ).bind(appUserId).first();
    if (!row) return { ...DEFAULT_PUSH_PREFERENCES };
    return {
      enabled: Number(row.enabled) !== 0,
      notifyOnMatches: Number(row.notify_on_matches) !== 0,
      notifyOnMessages: Number(row.notify_on_messages) !== 0,
      notifyOnGifts: Number(row.notify_on_gifts) !== 0,
      notifyOnReferrals: Number(row.notify_on_referrals) !== 0
    };
  } catch {
    return { ...DEFAULT_PUSH_PREFERENCES };
  }
}

// Returns null when this event is muted by the recipient's saved preferences.
export async function isPushAllowedByPreferences(env, appUserId, type) {
  const prefs = await getPushPreferences(env, appUserId);
  if (!prefs.enabled) return false;
  if (type === 'match') return prefs.notifyOnMatches;
  if (['message', 'page_message', 'job_inquiry', 'admin_support', 'travel_update', 'talk_reply', 'call', 'voice_requirement'].includes(type)) {
    return prefs.notifyOnMessages;
  }
  if (type === 'spark_received' || type === 'spark_gift') return prefs.notifyOnGifts;
  if (type === 'premium_unlocked' || type === 'referral_reward') return prefs.notifyOnReferrals;
  return true;
}

export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to view notification settings.' }, 401);
  return json(await getPushPreferences(env, session.app_user_id));
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to save notification settings.' }, 401);
  const parsed = await readJson(request, 8_192);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const body = parsed.value || {};
  const current = await getPushPreferences(env, session.app_user_id);
  const settings = {
    enabled: typeof body.enabled === 'boolean' ? body.enabled : current.enabled,
    notifyOnMatches: typeof body.notifyOnMatches === 'boolean' ? body.notifyOnMatches : current.notifyOnMatches,
    notifyOnMessages: typeof body.notifyOnMessages === 'boolean' ? body.notifyOnMessages : current.notifyOnMessages,
    notifyOnGifts: typeof body.notifyOnGifts === 'boolean' ? body.notifyOnGifts : current.notifyOnGifts,
    notifyOnReferrals: typeof body.notifyOnReferrals === 'boolean' ? body.notifyOnReferrals : current.notifyOnReferrals
  };
  try {
    await env.DB.prepare(
      `INSERT INTO push_preferences
       (app_user_id, enabled, notify_on_matches, notify_on_messages, notify_on_gifts, notify_on_referrals, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(app_user_id) DO UPDATE SET
         enabled = excluded.enabled,
         notify_on_matches = excluded.notify_on_matches,
         notify_on_messages = excluded.notify_on_messages,
         notify_on_gifts = excluded.notify_on_gifts,
         notify_on_referrals = excluded.notify_on_referrals,
         updated_at = excluded.updated_at`
    ).bind(
      session.app_user_id,
      settings.enabled ? 1 : 0,
      settings.notifyOnMatches ? 1 : 0,
      settings.notifyOnMessages ? 1 : 0,
      settings.notifyOnGifts ? 1 : 0,
      settings.notifyOnReferrals ? 1 : 0,
      new Date().toISOString()
    ).run();
    return json({ ok: true, ...settings });
  } catch {
    return json({ error: 'Could not save notification settings.' }, 503);
  }
}
