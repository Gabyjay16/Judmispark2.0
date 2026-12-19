// Shared helpers for Fapshi payouts: float management, admin alerts, and the
// provider initiation call reused by both the user endpoint and the admin
// queue processor.
import { notifyUser } from '../push/_webpush.js';
import {
  fapshiPayoutBaseUrl,
  payoutProviderHeaders,
  payoutReply
} from './_shared.js';

const QUEUE_WINDOW_MS = 60 * 60 * 1000; // tell the user "up to 1 hour"
const BALANCE_TTL_MS = 30_000;

// Query Fapshi's real payout-service balance (GET /balance with payout
// credentials). Cached in D1 for BALANCE_TTL_MS so we don't hit the provider on
// every request; on any provider failure we fall back to the last known value.
export async function getFloat(env, force = false) {
  let cached = 0;
  let cachedAt = 0;
  try {
    const row = await env.DB.prepare(
      'SELECT balance_cfa, updated_at FROM payout_float WHERE id = ?'
    ).bind('primary').first();
    cached = Math.max(0, Number(row?.balance_cfa || 0));
    cachedAt = row?.updated_at ? Date.parse(row.updated_at) : 0;
  } catch {
    // No cached row yet.
  }
  const baseUrl = fapshiPayoutBaseUrl(env);
  if (!baseUrl || !env.FAPSHI_PAYOUT_API_USER || !env.FAPSHI_PAYOUT_API_KEY) return cached;
  if (!force && Number.isFinite(cachedAt) && cachedAt && Date.now() - cachedAt < BALANCE_TTL_MS) return cached;

  try {
    const response = await fetch(`${baseUrl}/balance`, {
      method: 'GET',
      headers: payoutProviderHeaders(env)
    });
    if (!response.ok) return cached;
    const data = await response.json().catch(() => null);
    if (!data || typeof data.balance !== 'number') return cached;
    const balance = Math.max(0, Math.round(data.balance));
    // Persist as the new cached value with a fresh timestamp.
    await env.DB.prepare(
      `INSERT INTO payout_float (id, balance_cfa, updated_at) VALUES ('primary', ?, ?)
       ON CONFLICT(id) DO UPDATE SET balance_cfa = excluded.balance_cfa, updated_at = excluded.updated_at`
    ).bind(balance, new Date().toISOString()).run().catch(() => undefined);
    return balance;
  } catch {
    return cached;
  }
}

export async function notifyAdminsFloatLow(env, payout) {
  try {
    const agents = await env.DB.prepare(
      `SELECT app_user_id FROM wallet_auth_users
        WHERE json_extract(profile_json, '$.role') = 'admin'
           OR json_extract(profile_json, '$.canApproveWallets') = 1
           OR json_extract(profile_json, '$.canSendBroadcasts') = 1
        LIMIT 20`
    ).all().catch(() => ({ results: [] }));
    await Promise.all((agents.results || []).map((row) =>
      notifyUser(env, row.app_user_id, {
        title: '⚠️ Top up the payout account',
        senderName: 'JudmiSpark Wallet',
        preview: `A withdrawal of ${payout.netCfa} CFA is queued. Add money to the Fapshi payout account — the payout will then send automatically.`,
        body: `A withdrawal of ${payout.netCfa} CFA is queued. Add money to the Fapshi payout account — the payout will then send automatically.`,
        tag: `payout-float-${payout.id}`,
        type: 'admin_alert',
        url: '/?tab=admin'
      }).catch(() => undefined)
    ));
  } catch {
    // best effort
  }
}

export async function notifyUserPayout(env, appUserId, title, message, tag) {
  try {
    await notifyUser(env, appUserId, {
      title,
      senderName: 'JudmiSpark Wallet',
      preview: message,
      body: message,
      tag,
      type: 'withdrawal_status',
      url: '/?tab=wallet'
    });
  } catch {
    // best effort
  }
}

// Initiate a payout at Fapshi for a queued row using a dedicated id. Returns
// { ok, transId, message, status }.
export async function initiatePayout(env, payout) {
  const response = await fetch(`${fapshiPayoutBaseUrl(env)}/payout`, {
    method: 'POST',
    headers: payoutProviderHeaders(env),
    body: JSON.stringify({
      amount: payout.netCfa,
      phone: payout.phone,
      medium: payout.medium || undefined,
      name: payout.recipientName || undefined,
      userId: payout.id,
      externalId: payout.externalId || `JPW_${String(payout.id).replace(/-/g, '')}`,
      message: 'JudmiSpark wallet withdrawal'
    })
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    return { ok: false, message: typeof body?.message === 'string' ? body.message : 'Provider rejected the payout.' };
  }
  const transId = typeof body?.transId === 'string' ? body.transId : '';
  if (!transId) return { ok: false, message: 'Provider returned an incomplete response.' };
  return { ok: true, transId, message: typeof body?.message === 'string' ? body.message : undefined };
}

export function queueMessage(netCfa, lang = 'en') {
  return lang === 'fr'
    ? `Votre retrait de ${netCfa} CFA est en cours de traitement et peut prendre jusqu’à 1 heure. Vous serez notifié dès que l’argent sera envoyé.`
    : `Your withdrawal of ${netCfa} CFA is processing and may take up to 1 hour. You'll be notified as soon as the money is sent.`;
}

export { QUEUE_WINDOW_MS, payoutReply };
