import { getWalletSession, isSameOrigin, json, clearWalletSession } from './_shared.js';

export async function onRequestGet({ request, env }) {
  try {
    const session = await getWalletSession(request, env);
    return json({
      authenticated: Boolean(session),
      session: session
        ? {
            appUserId: session.app_user_id,
            walletId: session.wallet_id,
            email: session.user?.email || ''
          }
        : null,
      user: session?.user || null
    });
  } catch {
    return json({ error: 'Authentication service is unavailable.' }, 503);
  }
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) return json({ error: 'Cross-origin request rejected.' }, 403);
  try {
    const cookie = await clearWalletSession(request, env);
    return json({ authenticated: false }, 200, { 'Set-Cookie': cookie });
  } catch {
    return json({ error: 'Unable to end the session.' }, 503);
  }
}
