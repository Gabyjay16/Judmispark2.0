import { getWalletSession, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';

const MAX_REQUEST_BYTES = 65_536;
const MAX_VALUE_BYTES = 49_152;
const MAX_STRING_LENGTH = 12_288;
const MAX_NODES = 10_000;
const MAX_DEPTH = 20;

// Exact values confirmed against STORAGE_KEYS in src/utils/storage.ts. This
// foundation intentionally excludes identity, content, messaging, financial,
// moderation, KYC, and administrator-owned/shared state.
const ALLOWED_STORAGE_KEYS = new Set([
  'judmispark_swiped_profiles',
  'judmispark_passed_history',
  'judmispark_blocked_users',
  'judmispark_event_reminders',
  'judmispark_seen_referral_promo',
  'judmispark_lifestyle_visibility_prefs'
]);

const SENSITIVE_FIELD_NAMES = new Set([
  'password', 'passwd', 'pwd', 'passcode', 'pin', 'pincode', 'secret', 'token',
  'credential', 'credentials', 'auth', 'authentication', 'authstate', 'session', 'cookie', 'jwt',
  'accountid', 'userid', 'walletid', 'ownerid', 'admin', 'audit', 'broadcast',
  'transaction', 'transactions', 'payment', 'payments', 'financial', 'balance',
  'amount', 'currency', 'bankaccount', 'cardnumber', 'kyc'
]);

function hasSensitiveFieldName(name) {
  const normalized = name.replace(/[^a-z0-9]/gi, '').toLowerCase();
  return SENSITIVE_FIELD_NAMES.has(normalized)
    || normalized.includes('password')
    || normalized.includes('passwd')
    || normalized.includes('passcode')
    || normalized.startsWith('password')
    || normalized.startsWith('passwd')
    || normalized.startsWith('passcode')
    || normalized.startsWith('pincode')
    || normalized.startsWith('pin')
    || normalized.endsWith('pin')
    || normalized === 'pwd'
    || (normalized.includes('auth') && !normalized.startsWith('author'))
    || normalized.includes('authenticated')
    || normalized.includes('session')
    || normalized.includes('cookie')
    || normalized.includes('jwt')
    || normalized.includes('credential')
    || normalized.includes('secret')
    || normalized.includes('token')
    || normalized.includes('transaction')
    || normalized.includes('payment')
    || normalized.includes('financial')
    || normalized.includes('balance')
    || normalized.includes('amount')
    || normalized.includes('currency')
    || normalized.includes('bank')
    || normalized.includes('card')
    || normalized.includes('wallet')
    || normalized.includes('kyc')
    || normalized.includes('admin')
    || normalized.includes('audit')
    || normalized.includes('broadcast')
    || normalized.includes('accountid')
    || normalized.includes('userid')
    || normalized.includes('ownerid')
    || normalized.startsWith('credential')
    || normalized.startsWith('secret')
    || normalized.startsWith('token')
    || normalized.startsWith('wallet')
    || normalized.startsWith('payment')
    || normalized.startsWith('transaction')
    || normalized.startsWith('financial')
    || normalized.startsWith('balance')
    || normalized.startsWith('kyc')
    || normalized.startsWith('admin')
    || normalized.startsWith('audit')
    || normalized.startsWith('broadcast')
    || normalized === 'authloggedin'
    || normalized === 'authcredentials'
    || normalized === 'bank'
    || normalized === 'card'
    || normalized === 'amountcfa'
    || normalized === 'sparks';
}

function validateValue(value) {
  let nodeCount = 0;
  const visit = (current, depth) => {
    nodeCount += 1;
    if (nodeCount > MAX_NODES || depth > MAX_DEPTH) return false;

    if (typeof current === 'string') {
      if (current.length > MAX_STRING_LENGTH || /data\s*:/i.test(current)) return false;
      // Reject long contiguous base64/base64url payloads without rejecting ordinary prose.
      if (/[A-Za-z0-9+/_-]{256,}={0,2}/.test(current)) return false;
      return true;
    }
    if (current === null || typeof current === 'boolean') return true;
    if (typeof current === 'number') return Number.isFinite(current);
    if (Array.isArray(current)) return current.every((entry) => visit(entry, depth + 1));
    if (typeof current !== 'object') return false;

    for (const [name, entry] of Object.entries(current)) {
      if (name === '__proto__' || name === 'prototype' || name === 'constructor' || hasSensitiveFieldName(name)) return false;
      if (!visit(entry, depth + 1)) return false;
    }
    return true;
  };
  return visit(value, 0);
}

function isJsonRequest(request) {
  const contentType = request.headers.get('Content-Type') || '';
  return /^application\/json(?:\s*;|\s*$)/i.test(contentType);
}

export async function onRequestGet({ request, env }) {
  try {
    const session = await getWalletSession(request, env);
    if (!session) return json({ error: 'Sign in to access app state.' }, 401);

    const result = await env.DB.prepare(
      `SELECT storage_key AS key, value_json, created_at AS createdAt, updated_at AS updatedAt
         FROM account_app_state
        WHERE account_id = ?
        ORDER BY storage_key ASC`
    ).bind(session.account_id).all();

    const records = [];
    for (const row of result.results || []) {
      if (!ALLOWED_STORAGE_KEYS.has(row.key)) continue;
      let value;
      try {
        value = JSON.parse(row.value_json);
      } catch {
        return json({ error: 'App state is temporarily unavailable.' }, 503);
      }
      records.push({ key: row.key, value, createdAt: row.createdAt, updatedAt: row.updatedAt });
    }
    return json({ records });
  } catch {
    return json({ error: 'App state is temporarily unavailable.' }, 503);
  }
}

export async function onRequestPut({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin writes are not allowed.' }, 403);
  }
  if (!isJsonRequest(request)) return json({ error: 'Content-Type must be application/json.' }, 415);

  let session;
  try {
    session = await getWalletSession(request, env);
  } catch {
    return json({ error: 'App state is temporarily unavailable.' }, 503);
  }
  if (!session) return json({ error: 'Sign in to update app state.' }, 401);

  const parsed = await readJson(request, MAX_REQUEST_BYTES);
  if (parsed.error) {
    const tooLarge = parsed.error === 'Request body is too large.';
    return json({ error: tooLarge ? 'App state request is too large.' : 'Invalid JSON request.' }, tooLarge ? 413 : 400);
  }

  const payload = parsed.value;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)
    || Object.keys(payload).length !== 2
    || !Object.prototype.hasOwnProperty.call(payload, 'key')
    || !Object.prototype.hasOwnProperty.call(payload, 'value')) {
    return json({ error: 'Provide exactly a key and value.' }, 400);
  }
  if (typeof payload.key !== 'string' || !ALLOWED_STORAGE_KEYS.has(payload.key)) {
    return json({ error: 'This app-state key is not allowed.' }, 400);
  }

  let serialized;
  try {
    if (!validateValue(payload.value)) return json({ error: 'App state contains a disallowed value.' }, 400);
    serialized = JSON.stringify(payload.value);
  } catch {
    return json({ error: 'App state contains a disallowed value.' }, 400);
  }
  if (typeof serialized !== 'string' || new TextEncoder().encode(serialized).byteLength > MAX_VALUE_BYTES) {
    return json({ error: 'App state value is too large.' }, 413);
  }

  const now = new Date().toISOString();
  try {
    const saved = await env.DB.prepare(
      `INSERT INTO account_app_state (account_id, storage_key, value_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(account_id, storage_key) DO UPDATE SET
         value_json = excluded.value_json,
         updated_at = excluded.updated_at
       RETURNING created_at AS createdAt, updated_at AS updatedAt`
    ).bind(session.account_id, payload.key, serialized, now, now).first();
    if (!saved) return json({ error: 'App state could not be saved.' }, 503);
    return json({ ok: true, key: payload.key, createdAt: saved.createdAt, updatedAt: saved.updatedAt });
  } catch {
    return json({ error: 'App state could not be saved.' }, 503);
  }
}
