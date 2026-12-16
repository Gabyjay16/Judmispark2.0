import { getWalletSession, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';
import { notifyUser } from './_webpush.js';

function safeText(value, max) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) return json({ error: 'Cross-origin request rejected.' }, 403);
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to enable background notifications.' }, 401);
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) {
    return json({ error: 'Push notifications are not configured.' }, 503);
  }

  const parsed = await readJson(request, 16_384);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const subscription = parsed.value?.subscription || parsed.value || {};
  const endpoint = safeText(subscription.endpoint, 2048);
  const p256dh = safeText(subscription.keys?.p256dh, 512);
  const auth = safeText(subscription.keys?.auth, 512);
  if (!endpoint || !p256dh || !auth) return json({ error: 'Invalid push subscription.' }, 400);
  try {
    if (new URL(endpoint).protocol !== 'https:') return json({ error: 'Invalid push subscription.' }, 400);
  } catch {
    return json({ error: 'Invalid push subscription.' }, 400);
  }

  try {
    await env.DB.prepare(
      `INSERT INTO push_subscriptions
       (id, account_id, app_user_id, endpoint, p256dh, auth, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(app_user_id, endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth`
    ).bind(
      crypto.randomUUID(),
      session.account_id,
      session.app_user_id,
      endpoint,
      p256dh,
      auth,
      new Date().toISOString()
    ).run();
    // Subscription rotation (pushsubscriptionchange): drop the stale row so
    // delivery never splits across a dead endpoint.
    const oldEndpoint = safeText(parsed.value?.oldEndpoint, 2048);
    if (oldEndpoint && oldEndpoint !== endpoint) {
      await env.DB.prepare(
        'DELETE FROM push_subscriptions WHERE app_user_id = ? AND endpoint = ?'
      ).bind(session.app_user_id, oldEndpoint).run().catch(() => undefined);
    }
    // Explicit enable from the app: fire one real test push through the full
    // server -> push-service -> device path so the user can immediately see
    // that out-of-app alerts work on this phone.
    if (parsed.value?.testPush === true) {
      const text = 'Background notifications are on. You will receive alerts here even when the app is closed.';
      await notifyUser(env, session.app_user_id, {
        title: 'JudmiSpark',
        senderName: 'JudmiSpark',
        body: text,
        preview: text,
        fullBody: text,
        tag: 'push-test',
        type: 'system',
        url: '/'
      }).catch(() => undefined);
    }
    return json({ enabled: true });
  } catch {
    return json({ error: 'Unable to save the push subscription.' }, 503);
  }
}
