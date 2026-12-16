import { getWalletSession, json } from '../wallet/auth/_shared.js';

const DEFAULT_STUN = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' }
];

const OPENRELAY_FALLBACK = {
  urls: [
    'turn:openrelay.metered.ca:3478?transport=udp',
    'turn:openrelay.metered.ca:80?transport=tcp',
    'turn:openrelay.metered.ca:443?transport=tcp',
    'turns:openrelay.metered.ca:443?transport=tls'
  ],
  username: 'openrelayproject',
  credential: 'openrelayproject'
};

// Exchange the Cloudflare TURN key for short-lived credentials. Production
// devices sit behind carrier-grade NAT (symmetric mappings), where STUN
// hole-punching fails and only a TURN relay path works — the relay
// credentials minted here (TTL 1h) are what make those calls connect.
async function fetchCloudflareIceServers(env) {
  const keyId = String(env.TURN_KEY_ID || '').trim();
  const token = String(env.TURN_API_TOKEN || '').trim();
  if (!keyId || !token) return null;
  try {
    const response = await fetch(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ ttl: 3600 })
      }
    );
    if (!response.ok) return null;
    const data = await response.json().catch(() => null);
    const servers = (Array.isArray(data?.iceServers) ? data.iceServers : []).filter(
      (server) => server && (server.urls || server.url)
    );
    return servers.length ? servers : null;
  } catch {
    return null;
  }
}

// GET /api/calls/ice — ICE servers for WebRTC, in preference order:
// 1. Cloudflare TURN ephemeral credentials minted from TURN_KEY_ID /
//    TURN_API_TOKEN Pages secrets (dedicated relay, preferred).
// 2. Static TURN_URLS / TURN_USERNAME / TURN_CREDENTIAL secrets.
// 3. Metered's free public test relay (fallback only — may be rate-limited).
export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to start a call.' }, 401);

  const cloudflareServers = await fetchCloudflareIceServers(env);
  if (cloudflareServers) {
    return json({ iceServers: [...DEFAULT_STUN, ...cloudflareServers] });
  }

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
    iceServers.push(OPENRELAY_FALLBACK);
  }

  return json({ iceServers });
}
