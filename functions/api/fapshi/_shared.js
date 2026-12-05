import { json, sha256Hex } from '../wallet/auth/_shared.js';

export const SANDBOX_BASE_URL = 'https://sandbox.fapshi.com';
export const LIVE_BASE_URL = 'https://live.fapshi.com';
// Collection is enabled by owner authorization; D1 records confirmed CFA top-ups,
// but the app currently does not expose them as spendable or withdrawable funds.
const TOPUP_COLLECTION_AUTHORIZED = true;

export function fapshiBaseUrl(env) {
  const configured = typeof env.FAPSHI_BASE_URL === 'string' ? env.FAPSHI_BASE_URL.trim().replace(/\/+$/, '') : '';
  if (!configured) return SANDBOX_BASE_URL;
  if (configured === SANDBOX_BASE_URL || configured === LIVE_BASE_URL) return configured;
  return null;
}

export function fapshiReady(env) {
  return Boolean(env.FAPSHI_API_USER && env.FAPSHI_API_KEY && fapshiBaseUrl(env));
}

export function fapshiCollectionEnabled(env) {
  return TOPUP_COLLECTION_AUTHORIZED && fapshiReady(env) && env.FAPSHI_TOPUPS_ENABLED !== 'false';
}

export function fapshiJson(body, status = 200, headers = {}) {
  return json(body, status, headers);
}

export function validCheckoutLink(value) {
  if (typeof value !== 'string' || value.length > 2048) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && (url.hostname === 'fapshi.com' || url.hostname.endsWith('.fapshi.com'));
  } catch {
    return false;
  }
}

export function providerHeaders(env) {
  return {
    apiuser: env.FAPSHI_API_USER,
    apikey: env.FAPSHI_API_KEY,
    'Content-Type': 'application/json',
    Accept: 'application/json'
  };
}

async function consumeInitiationLimit(env, rateKey, windowStart, maxAttempts) {
  await env.DB.prepare(
    `INSERT INTO fapshi_topup_rate_limits (rate_key, window_start, attempts)
     VALUES (?, ?, 1)
     ON CONFLICT(rate_key, window_start) DO UPDATE SET attempts = attempts + 1`
  ).bind(rateKey, windowStart).run();
  const row = await env.DB.prepare(
    'SELECT attempts FROM fapshi_topup_rate_limits WHERE rate_key = ? AND window_start = ?'
  ).bind(rateKey, windowStart).first();
  return Number(row?.attempts || 0) <= maxAttempts;
}

export async function checkTopupInitiationLimit(env, request, accountId) {
  const windowSeconds = 15 * 60;
  const windowStart = Math.floor(Date.now() / (windowSeconds * 1000)) * windowSeconds;
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const accountKey = `account:${await sha256Hex(accountId)}`;
  const ipKey = `ip:${await sha256Hex(ip)}`;
  await env.DB.prepare('DELETE FROM fapshi_topup_rate_limits WHERE window_start < ?')
    .bind(windowStart - 24 * 60 * 60).run();
  const accountAllowed = await consumeInitiationLimit(env, accountKey, windowStart, 5);
  const ipAllowed = await consumeInitiationLimit(env, ipKey, windowStart, 20);
  return accountAllowed && ipAllowed;
}
