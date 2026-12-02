import { getWalletSession, json } from './_shared.js';

export async function onRequestGet({ request, env }) {
  try {
    const session = await getWalletSession(request, env);
    return json({
      authenticated: Boolean(session),
      session: session
        ? {
            appUserId: session.app_user_id,
            walletId: session.wallet_id,
            email: session.email
          }
        : null
    });
  } catch {
    return json({ error: 'Wallet authentication service is unavailable.' }, 503);
  }
}

export async function onRequestPost({ request, env }) {
  const { isSameOrigin, clearWalletSession } = await import('./_shared.js');
  if (!isSameOrigin(request)) return json({ error: 'Cross-origin request rejected.' }, 403);
  try {
    const cookie = await clearWalletSession(request, env);
    return json({ authenticated: false }, 200, { 'Set-Cookie': cookie });
  } catch {
    return json({ error: 'Unable to end wallet session.' }, 503);
  }
}
