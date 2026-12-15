import { getWalletSession, json } from '../wallet/auth/_shared.js';

const DEFAULT_STUN = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' }
];

// GET /api/calls/ice — ICE servers for WebRTC. STUN alone cannot connect
// many mobile (CGNAT) peers, so set TURN_URLS (comma-separated), 
// TURN_USERNAME and TURN_CREDENTIAL as Pages secrets to enable TURN relay
// (e.g. Cloudflare Calls TURN or Metered) without code changes.
export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to start a call.' }, 401);

  const iceServers = [...DEFAULT_STUN];
  const turnUrls = String(env.TURN_URLS || env.TURN_URL || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean)
    .slice(0, 4);
  const username = env.TURN_USERNAME ? String(env.TURN_USERNAME) : '';
  const credential = env.TURN_CREDENTIAL ? String(env.TURN_CREDENTIAL) : '';
  if (turnUrls.length && username && credential) {
    iceServers.push({ urls: turnUrls, username, credential });
  }

  return json({ iceServers });
}
