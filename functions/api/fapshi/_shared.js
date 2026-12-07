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

// ---------------------------------------------------------------------------
// Payouts / withdrawals
//
// Fapshi requires a *separate* payout-enabled service: the collection service
// credentials cannot be reused. Payouts are paid from the payout service
// balance, are limited to 100..500,000 XAF each, and have no provider-side
// idempotency. We therefore hold funds in D1 first and reconcile timeouts with
// GET /transaction/{userId}.
// ---------------------------------------------------------------------------

export const PAYOUT_MIN_NET_CFA = 100;
export const PAYOUT_MAX_GROSS_CFA = 500_000;
export const MIN_WITHDRAWAL_CFA = 550;
export const PAYOUT_FEE_RATE = 0.05;
export const PAYOUT_MEDIUMS = new Set(['mobile money', 'orange money']);

export function fapshiPayoutBaseUrl(env) {
  const configured = typeof env.FAPSHI_PAYOUT_BASE_URL === 'string'
    ? env.FAPSHI_PAYOUT_BASE_URL.trim().replace(/\/+$/, '')
    : '';
  if (!configured) return SANDBOX_BASE_URL;
  if (configured === SANDBOX_BASE_URL || configured === LIVE_BASE_URL) return configured;
  return null;
}

export function fapshiPayoutReady(env) {
  return Boolean(env.FAPSHI_PAYOUT_API_USER && env.FAPSHI_PAYOUT_API_KEY && fapshiPayoutBaseUrl(env));
}

export function fapshiPayoutEnabled(env) {
  return fapshiPayoutReady(env) && env.FAPSHI_PAYOUTS_ENABLED !== 'false';
}

export function payoutProviderHeaders(env) {
  return {
    apiuser: env.FAPSHI_PAYOUT_API_USER,
    apikey: env.FAPSHI_PAYOUT_API_KEY,
    'Content-Type': 'application/json',
    Accept: 'application/json'
  };
}

export function payoutFeeCfa(grossCfa) {
  return Math.round(grossCfa * PAYOUT_FEE_RATE);
}

// Accepts 6XXXXXXXX, 2376XXXXXXXX or 002376XXXXXXXX and returns the 9-digit
// local Cameroon number Fapshi expects.
export function normalizePayoutPhone(value) {
  if (typeof value !== 'string') return null;
  const digits = value.replace(/\D/g, '');
  if (/^6\d{8}$/.test(digits)) return digits;
  if (/^2376\d{8}$/.test(digits)) return digits.slice(3);
  if (/^002376\d{8}$/.test(digits)) return digits.slice(5);
  return null;
}

export function normalizePayoutMedium(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') return null;
  const clean = value.trim().toLowerCase();
  return PAYOUT_MEDIUMS.has(clean) ? clean : null;
}

async function consumePayoutLimit(env, rateKey, windowStart, maxAttempts) {
  await env.DB.prepare(
    `INSERT INTO fapshi_payout_rate_limits (rate_key, window_start, attempts)
     VALUES (?, ?, 1)
     ON CONFLICT(rate_key, window_start) DO UPDATE SET attempts = attempts + 1`
  ).bind(rateKey, windowStart).run();
  const row = await env.DB.prepare(
    'SELECT attempts FROM fapshi_payout_rate_limits WHERE rate_key = ? AND window_start = ?'
  ).bind(rateKey, windowStart).first();
  return Number(row?.attempts || 0) <= maxAttempts;
}

export async function checkPayoutInitiationLimit(env, request, accountId) {
  const windowSeconds = 15 * 60;
  const windowStart = Math.floor(Date.now() / (windowSeconds * 1000)) * windowSeconds;
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const accountKey = `account:${await sha256Hex(accountId)}`;
  const ipKey = `ip:${await sha256Hex(ip)}`;
  await env.DB.prepare('DELETE FROM fapshi_payout_rate_limits WHERE window_start < ?')
    .bind(windowStart - 24 * 60 * 60).run();
  const accountAllowed = await consumePayoutLimit(env, accountKey, windowStart, 5);
  const ipAllowed = await consumePayoutLimit(env, ipKey, windowStart, 20);
  return accountAllowed && ipAllowed;
}

export async function payoutHeldCfa(env, accountId) {
  try {
    const row = await env.DB.prepare(
      `SELECT COALESCE(SUM(amount_cfa), 0) AS held_cfa
         FROM fapshi_payouts
        WHERE account_id = ? AND status NOT IN ('FAILED', 'CREATE_FAILED')`
    ).bind(accountId).first();
    return Number(row?.held_cfa || 0);
  } catch {
    return 0;
  }
}

export function payoutReply(payout) {
  return {
    payoutId: payout.id,
    transId: payout.trans_id || undefined,
    status: payout.status,
    grossCfa: Number(payout.amount_cfa),
    feeCfa: Number(payout.fee_cfa),
    netCfa: Number(payout.net_cfa),
    phone: payout.phone,
    medium: payout.medium || undefined,
    recipientName: payout.recipient_name || undefined,
    createdAt: payout.created_at || undefined,
    alreadyCompleted: payout.status === 'SUCCESSFUL'
  };
}
