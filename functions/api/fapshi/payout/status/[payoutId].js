import { getWalletSession } from '../../../wallet/auth/_shared.js';
import {
  fapshiJson,
  fapshiPayoutBaseUrl,
  fapshiPayoutReady,
  payoutProviderHeaders,
  payoutReply
} from '../../_shared.js';

const PAYOUT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STATUS_THROTTLE_MS = 12_000;
const KNOWN_STATUSES = new Set(['CREATED', 'PENDING', 'SUCCESSFUL', 'FAILED', 'EXPIRED']);
const TERMINAL_STATUSES = new Set(['SUCCESSFUL', 'FAILED', 'CREATE_FAILED']);

async function fetchTransactions(payoutId, env) {
  const baseUrl = fapshiPayoutBaseUrl(env);
  const response = await fetch(
    `${baseUrl}/transaction/${encodeURIComponent(payoutId)}`,
    { method: 'GET', headers: payoutProviderHeaders(env) }
  );
  const data = await response.json().catch(() => null);
  return { response, data };
}

function rowsFrom(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.transactions)) return data.transactions;
  return data && typeof data === 'object' ? [data] : [];
}

export async function onRequestGet({ request, env, params }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return fapshiJson({ error: 'Sign in to your wallet to check this withdrawal.' }, 401);

  const payoutId = typeof params?.payoutId === 'string' ? params.payoutId : '';
  if (!PAYOUT_ID_PATTERN.test(payoutId)) return fapshiJson({ error: 'Invalid withdrawal reference.' }, 400);

  try {
    let payout = await env.DB.prepare(
      `SELECT id, account_id, external_id, trans_id, amount_cfa, fee_cfa, net_cfa,
              phone, medium, recipient_name, status, financial_trans_id,
              last_status_check_ms, created_at, confirmed_at, failed_at
         FROM fapshi_payouts WHERE id = ? AND account_id = ? LIMIT 1`
    ).bind(payoutId, session.account_id).first();
    if (!payout) return fapshiJson({ error: 'Withdrawal not found for this wallet.' }, 404);

    if (TERMINAL_STATUSES.has(payout.status)) {
      return fapshiJson({ ...payoutReply(payout), alreadyProcessed: true });
    }
    if (!fapshiPayoutReady(env)) {
      return fapshiJson({ error: 'Withdrawal verification is not configured yet.' }, 503);
    }

    const nowMs = Date.now();
    const throttle = await env.DB.prepare(
      `UPDATE fapshi_payouts
          SET last_status_check_ms = ?
        WHERE id = ? AND account_id = ?
          AND (last_status_check_ms IS NULL OR last_status_check_ms <= ?)`
    ).bind(nowMs, payout.id, session.account_id, nowMs - STATUS_THROTTLE_MS).run();
    if (Number(throttle.meta?.changes || 0) === 0) {
      return fapshiJson({ error: 'Please wait a few seconds before checking this withdrawal again.', retryAfterSeconds: 12 }, 429, { 'Retry-After': '12' });
    }

    const { response, data } = await fetchTransactions(payout.id, env);
    if (!response.ok) {
      return fapshiJson({
        error: response.status === 429
          ? 'Too many status checks. Wait before checking again.'
          : 'Could not verify this withdrawal yet.'
      }, response.status === 429 ? 429 : 502, response.status === 429 ? { 'Retry-After': '60' } : {});
    }

    const match = rowsFrom(data).find((row) =>
      row &&
      String(row.externalId || '') === payout.external_id &&
      Number(row.amount) === Number(payout.net_cfa)
    );
    const transId = typeof match?.transId === 'string' ? match.transId : '';
    if (!match || !transId) {
      return fapshiJson({
        ...payoutReply(payout),
        status: payout.trans_id ? payout.status : 'UNKNOWN',
        error: 'No matching payout transaction is visible yet. This withdrawal will not be retried automatically.'
      }, 202);
    }

    const providerStatus = typeof match.status === 'string' && KNOWN_STATUSES.has(match.status.toUpperCase())
      ? match.status.toUpperCase()
      : 'PENDING';
    const financialTransId = typeof match.financialTransId === 'string' ? match.financialTransId : null;
    const reason = typeof match.reason === 'string' ? match.reason.slice(0, 500) : null;
    const now = new Date().toISOString();

    if (providerStatus === 'SUCCESSFUL') {
      await env.DB.prepare(
        `UPDATE fapshi_payouts
            SET trans_id = ?, status = 'SUCCESSFUL', financial_trans_id = ?,
                provider_message = COALESCE(?, provider_message),
                confirmed_at = COALESCE(confirmed_at, ?), updated_at = ?
          WHERE id = ? AND account_id = ? AND external_id = ?`
      ).bind(transId, financialTransId, reason, now, now, payout.id, session.account_id, payout.external_id).run();
    } else if (providerStatus === 'FAILED' || providerStatus === 'EXPIRED') {
      await env.DB.prepare(
        `UPDATE fapshi_payouts
            SET trans_id = ?, status = ?, financial_trans_id = ?,
                provider_message = COALESCE(?, provider_message),
                failed_at = COALESCE(failed_at, ?), updated_at = ?
          WHERE id = ? AND account_id = ? AND external_id = ?`
      ).bind(transId, providerStatus, financialTransId, reason, now, now, payout.id, session.account_id, payout.external_id).run();
    } else {
      await env.DB.prepare(
        `UPDATE fapshi_payouts
            SET trans_id = ?, status = ?, financial_trans_id = ?,
                provider_message = COALESCE(?, provider_message), updated_at = ?
          WHERE id = ? AND account_id = ? AND external_id = ?`
      ).bind(transId, providerStatus, financialTransId, reason, now, payout.id, session.account_id, payout.external_id).run();
    }

    payout = await env.DB.prepare(
      `SELECT id, account_id, external_id, trans_id, amount_cfa, fee_cfa, net_cfa,
              phone, medium, recipient_name, status, financial_trans_id,
              created_at, confirmed_at, failed_at
         FROM fapshi_payouts WHERE id = ? AND account_id = ? LIMIT 1`
    ).bind(payout.id, session.account_id).first();

    return fapshiJson(payoutReply(payout));
  } catch {
    return fapshiJson({ error: 'Unable to verify or record this withdrawal.' }, 503);
  }
}
