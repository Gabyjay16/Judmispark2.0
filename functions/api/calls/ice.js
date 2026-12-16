import { getWalletSession, json } from '../wallet/auth/_shared.js';

const DEFAULT_STUN = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' }
];

// GET /api/calls/ice — ICE servers for WebRTC. STUN alone cannot connect
// mobile (CGNAT) peers: production evidence shows both phones behind
// carrier-grade NAT (10.x/100.x host candidates, symmetric srflx port
// mismatch), where hole-punching essentially never succeeds and a TURN relay
// is the only path that works. Set TURN_URLS (comma-separated),
// TURN_USERNAME and TURN_CREDENTIAL as Pages secrets for a dedicated relay
// (Cloudflare Calls TURN / Metered). Until then, Metered's free public test
// relay is appended as a fallback so calls can connect at all; it may be
// rate-limited, so configure real TURN before relying on calls in production.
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
  } else {
    iceServers.push({
      urls: [
        'turn:openrelay.metered.ca:3478?transport=udp',
        'turn:openrelay.metered.ca:80?transport=tcp',
        'turn:openrelay.metered.ca:443?transport=tcp',
        'turns:openrelay.metered.ca:443?transport=tls'
      ],
      username: 'openrelayproject',
      credential: 'openrelayproject'
    });
  }

  return json({ iceServers });
}
