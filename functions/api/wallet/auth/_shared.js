const COOKIE_SECURE_NAME = '__Host-judmi_wallet_session';
const COOKIE_LOCAL_NAME = 'judmi_wallet_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;
export const MAX_PASSWORD_ITERATIONS = 100_000;

const DEFAULT_PHOTO_IDS = [
  'photo-1534528741775-53994a69daeb',
  'photo-1507003211169-0a1dd7228f2d',
  'photo-1531746020798-e6953c6e8e04',
  'photo-1517841905240-472988babdf9'
];

// True when a profile picture is a real user-uploaded/custom photo (not a stock
// default or a Google avatar). Full registration requires this.
export function isAcceptedProfilePicture(value) {
  const raw = String(value || '').trim();
  if (!raw) return false;
  if (/^\/api\/media\/[A-Za-z0-9_-]{1,200}(?:\?.*)?$/.test(raw)) return true;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:') return false;
    if (url.hostname === 'googleusercontent.com' || url.hostname.endsWith('.googleusercontent.com')) return false;
    if (DEFAULT_PHOTO_IDS.some((id) => raw.includes(id))) return false;
    return true;
  } catch {
    return false;
  }
}

export function json(body, status = 200, extraHeaders = {}) {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', ...extraHeaders }
  });
}

export function isSameOrigin(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return true;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

export async function readJson(request, maxBytes = 16_384) {
  const contentLength = Number(request.headers.get('Content-Length') || 0);
  if (contentLength > maxBytes) return { error: 'Request body is too large.' };
  try {
    const text = await request.text();
    if (new TextEncoder().encode(text).byteLength > maxBytes) return { error: 'Request body is too large.' };
    return { value: JSON.parse(text) };
  } catch {
    return { error: 'Invalid JSON request.' };
  }
}

function base64Url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(value) {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

export function randomToken() {
  return base64Url(crypto.getRandomValues(new Uint8Array(32)));
}

export async function sha256Hex(value) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function hashPassword(password, saltBase64Url, iterations = MAX_PASSWORD_ITERATIONS) {
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > MAX_PASSWORD_ITERATIONS) {
    const error = new RangeError('Unsupported PBKDF2 iteration count');
    throw error;
  }
  const salt = fromBase64Url(saltBase64Url);
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), { name: 'PBKDF2' }, false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    key,
    256
  );
  return base64Url(new Uint8Array(bits));
}

export function randomSalt() {
  return base64Url(crypto.getRandomValues(new Uint8Array(16)));
}

export function constantTimeEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string' || left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return difference === 0;
}

function cookieName(request) {
  return new URL(request.url).protocol === 'https:' ? COOKIE_SECURE_NAME : COOKIE_LOCAL_NAME;
}

function cookieValue(request, name) {
  const header = request.headers.get('Cookie') || '';
  for (const piece of header.split(';')) {
    const [key, ...rest] = piece.trim().split('=');
    if (key === name) return rest.join('=');
  }
  return null;
}

function cookieHeader(request, value, maxAge) {
  const secure = new URL(request.url).protocol === 'https:';
  const name = cookieName(request);
  const secureFlag = secure ? '; Secure' : '';
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secureFlag}`;
}

export async function getWalletSession(request, env) {
  const token = cookieValue(request, cookieName(request));
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const session = await env.DB.prepare(
    `SELECT s.account_id, u.app_user_id, u.wallet_id, u.email, u.profile_json
       FROM wallet_sessions s
       JOIN wallet_auth_users u ON u.account_id = s.account_id
      WHERE s.token_hash = ? AND s.expires_at > ?
      LIMIT 1`
  ).bind(tokenHash, new Date().toISOString()).first();
  if (!session) return null;
  try {
    session.user = JSON.parse(session.profile_json || '{}');
  } catch {
    session.user = null;
  }
  if (!session.user || session.user.id !== session.app_user_id) return null;
  return session;
}

export async function createWalletSession(request, env, accountId) {
  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000).toISOString();
  await env.DB.prepare(
    'INSERT INTO wallet_sessions (token_hash, account_id, created_at, expires_at) VALUES (?, ?, ?, ?)'
  ).bind(tokenHash, accountId, now.toISOString(), expiresAt).run();
  return cookieHeader(request, token, SESSION_TTL_SECONDS);
}

export async function clearWalletSession(request, env) {
  const token = cookieValue(request, cookieName(request));
  if (token) {
    const tokenHash = await sha256Hex(token);
    await env.DB.prepare('DELETE FROM wallet_sessions WHERE token_hash = ?').bind(tokenHash).run();
  }
  return cookieHeader(request, '', 0);
}

export async function checkRateLimit(env, request, identity, maxAttempts, periodSeconds) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const key = await sha256Hex(`${identity.toLowerCase()}|${ip}`);
  const windowStart = Math.floor(Date.now() / (periodSeconds * 1000)) * periodSeconds;
  await env.DB.prepare(
    `INSERT INTO wallet_auth_rate_limits (rate_key, window_start, attempts)
     VALUES (?, ?, 1)
     ON CONFLICT(rate_key, window_start) DO UPDATE SET attempts = attempts + 1`
  ).bind(key, windowStart).run();
  const row = await env.DB.prepare(
    'SELECT attempts FROM wallet_auth_rate_limits WHERE rate_key = ? AND window_start = ?'
  ).bind(key, windowStart).first();
  return Number(row?.attempts || 0) <= maxAttempts;
}
