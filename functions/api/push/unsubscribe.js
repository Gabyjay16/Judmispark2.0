import { getWalletSession, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) return json({ error: 'Cross-origin request rejected.' }, 403);
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to change notification settings.' }, 401);
  const parsed = await readJson(request, 8_192);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const endpoint = typeof parsed.value?.endpoint === 'string' ? parsed.value.endpoint.slice(0, 2048) : '';
  try {
    if (endpoint) {
      await env.DB.prepare(
        'DELETE FROM push_subscriptions WHERE app_user_id = ? AND endpoint = ?'
      ).bind(session.app_user_id, endpoint).run();
    } else {
      await env.DB.prepare('DELETE FROM push_subscriptions WHERE app_user_id = ?')
        .bind(session.app_user_id).run();
    }
    return json({ enabled: false });
  } catch {
    return json({ error: 'Unable to disable push notifications.' }, 503);
  }
}
