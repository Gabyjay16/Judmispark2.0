import { getWalletSession } from '../../wallet/auth/_shared.js';
import { fapshiBaseUrl, fapshiJson, fapshiReady, providerHeaders } from '../_shared.js';

const ORDER_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STATUS_THROTTLE_MS = 12_000;
const KNOWN_STATUSES = new Set(['CREATED', 'PENDING', 'SUCCESSFUL', 'FAILED', 'EXPIRED']);

function cachedReply(order, credited) {
  return fapshiJson({
    orderId: order.id,
    transId: order.trans_id,
    status: order.status === 'EXPIRED' ? 'FAILED' : order.status,
    amountCfa: Number(order.amount_cfa),
    link: order.payment_link || undefined,
    medium: order.medium || undefined,
    financialTransId: order.financial_trans_id || undefined,
    credited
  });
}

async function fetchProviderJson(url, env) {
  const response = await fetch(url, { method: 'GET', headers: providerHeaders(env) });
  const data = await response.json().catch(() => null);
  return { response, data };
}

async function reconcileUnknownOrder(order, baseUrl, env) {
  const { response, data } = await fetchProviderJson(
    `${baseUrl}/transaction/${encodeURIComponent(order.id)}`,
    env
  );
  if (!response.ok) return { error: response.status === 429 ? 'Too many status checks. Wait before checking again.' : 'Unable to reconcile this payment request yet.', status: response.status === 429 ? 429 : 502 };

  const rows = Array.isArray(data)
    ? data
    : Array.isArray(data?.transactions)
      ? data.transactions
      : data && typeof data === 'object'
        ? [data]
        : [];
  const match = rows.find((row) =>
    row &&
    String(row.externalId || '') === order.external_id &&
    Number(row.amount) === Number(order.amount_cfa)
  );
  const transId = typeof match?.transId === 'string' ? match.transId : '';
  if (!match || !transId) return { noMatch: true };

  const rawStatus = typeof match.status === 'string' && KNOWN_STATUSES.has(match.status.toUpperCase())
    ? match.status.toUpperCase()
    : 'PENDING';
  const status = rawStatus === 'EXPIRED' ? 'FAILED' : rawStatus;
  const link = typeof match.link === 'string' && /^https:\/\/(?:[a-z0-9-]+\.)*fapshi\.com\//i.test(match.link)
    ? match.link
    : null;
  await env.DB.prepare(
    `UPDATE fapshi_topups
        SET trans_id = ?, payment_link = COALESCE(?, payment_link), status = ?, updated_at = ?
      WHERE id = ? AND account_id = ? AND external_id = ? AND amount_cfa = ?`
  ).bind(transId, link, status, new Date().toISOString(), order.id, order.account_id, order.external_id, order.amount_cfa).run();
  return { transId };
}

export async function onRequestGet({ request, env, params }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return fapshiJson({ error: 'Sign in to your wallet to verify this payment.' }, 401);
  const orderId = typeof params?.orderId === 'string' ? params.orderId : '';
  if (!ORDER_ID_PATTERN.test(orderId)) return fapshiJson({ error: 'Invalid payment order reference.' }, 400);

  try {
    let order = await env.DB.prepare(
      `SELECT id, account_id, app_user_id, wallet_id, external_id, trans_id,
              amount_cfa, sparks, status, payment_link, medium, financial_trans_id,
              last_status_check_ms, credited_at
         FROM fapshi_topups WHERE id = ? AND account_id = ? LIMIT 1`
    ).bind(orderId, session.account_id).first();
    if (!order) return fapshiJson({ error: 'Payment order not found for this wallet.' }, 404);

    if (order.status === 'SUCCESSFUL' || order.status === 'FAILED' || order.status === 'EXPIRED') {
      const ledger = order.status === 'SUCCESSFUL'
        ? await env.DB.prepare('SELECT id FROM wallet_ledger WHERE provider = ? AND provider_reference = ? LIMIT 1')
            .bind('FAPSHI', order.trans_id).first()
        : null;
      return cachedReply(order, Boolean(ledger));
    }
    if (order.status === 'REVIEW_REQUIRED') {
      return fapshiJson({ error: 'This payment needs support review and has not been credited.', orderId, status: order.status }, 409);
    }
    if (!fapshiReady(env)) return fapshiJson({ error: 'Payment verification is not configured yet.' }, 503);

    const nowMs = Date.now();
    const throttle = await env.DB.prepare(
      `UPDATE fapshi_topups
          SET last_status_check_ms = ?
        WHERE id = ? AND account_id = ?
          AND (last_status_check_ms IS NULL OR last_status_check_ms <= ?)`
    ).bind(nowMs, order.id, session.account_id, nowMs - STATUS_THROTTLE_MS).run();
    if (Number(throttle.meta?.changes || 0) === 0) {
      return fapshiJson({ error: 'Please wait a few seconds before checking this payment again.', retryAfterSeconds: 12 }, 429, { 'Retry-After': '12' });
    }

    const baseUrl = fapshiBaseUrl(env);
    if (!order.trans_id) {
      const reconciled = await reconcileUnknownOrder(order, baseUrl, env);
      if (reconciled.error) return fapshiJson({ error: reconciled.error }, reconciled.status);
      if (reconciled.noMatch) {
        return fapshiJson({
          orderId,
          status: 'UNKNOWN',
          amountCfa: Number(order.amount_cfa),
          error: 'No matching payment transaction is visible yet. This attempt will not be retried automatically.'
        }, 202);
      }
      order = await env.DB.prepare(
        `SELECT id, account_id, external_id, trans_id, amount_cfa, sparks, status,
                payment_link, medium, financial_trans_id
           FROM fapshi_topups WHERE id = ? AND account_id = ? LIMIT 1`
      ).bind(orderId, session.account_id).first();
    }

    const { response, data } = await fetchProviderJson(
      `${baseUrl}/payment-status/${encodeURIComponent(order.trans_id)}`,
      env
    );
    if (!response.ok) {
      return fapshiJson({ error: response.status === 429 ? 'Too many status checks. Wait before checking again.' : 'Could not verify this payment yet.' }, response.status === 429 ? 429 : 502, response.status === 429 ? { 'Retry-After': '60' } : {});
    }
    if (!data || typeof data !== 'object') return fapshiJson({ error: 'Payment gateway returned an invalid status response.' }, 502);

    const amountMatches = Number(data.amount) === Number(order.amount_cfa);
    const externalIdMatches = String(data.externalId || '') === order.external_id;
    const userIdMatches = String(data.userId || '') === order.id;
    const transIdMatches = String(data.transId || '') === order.trans_id;
    if (!amountMatches || !externalIdMatches || !userIdMatches || !transIdMatches) {
      await env.DB.prepare(
        `UPDATE fapshi_topups SET status = 'REVIEW_REQUIRED', updated_at = ? WHERE id = ? AND account_id = ?`
      ).bind(new Date().toISOString(), order.id, session.account_id).run();
      return fapshiJson({ error: 'Payment details did not match the saved order. No wallet credit was issued.', status: 'REVIEW_REQUIRED' }, 409);
    }

    const providerStatus = typeof data.status === 'string' ? data.status.toUpperCase() : '';
    if (!KNOWN_STATUSES.has(providerStatus)) return fapshiJson({ error: 'Payment gateway returned an unknown payment status.' }, 502);
    const effectiveStatus = providerStatus === 'EXPIRED' ? 'FAILED' : providerStatus;
    const now = new Date().toISOString();
    const medium = typeof data.medium === 'string' ? data.medium : null;
    const financialTransId = typeof data.financialTransId === 'string' ? data.financialTransId : null;

    if (providerStatus === 'SUCCESSFUL') {
      await env.DB.batch([
        env.DB.prepare(
          `UPDATE fapshi_topups
              SET status = 'SUCCESSFUL', medium = ?, financial_trans_id = ?,
                  confirmed_at = COALESCE(confirmed_at, ?), credited_at = COALESCE(credited_at, ?), updated_at = ?
            WHERE id = ? AND account_id = ? AND external_id = ? AND trans_id = ? AND amount_cfa = ?`
        ).bind(medium, financialTransId, now, now, now, order.id, session.account_id, order.external_id, order.trans_id, order.amount_cfa),
        env.DB.prepare(
          `INSERT OR IGNORE INTO wallet_ledger
           (id, account_id, app_user_id, wallet_id, entry_type, provider, provider_reference, amount_cfa, sparks, created_at)
           SELECT ?, account_id, app_user_id, wallet_id, 'TOPUP', 'FAPSHI', trans_id, amount_cfa, sparks, ?
             FROM fapshi_topups
            WHERE id = ? AND account_id = ? AND status = 'SUCCESSFUL'
              AND trans_id = ? AND external_id = ? AND amount_cfa = ?`
        ).bind(crypto.randomUUID(), now, order.id, session.account_id, order.trans_id, order.external_id, order.amount_cfa)
      ]);
    } else {
      await env.DB.prepare(
        `UPDATE fapshi_topups SET status = ?, medium = ?, financial_trans_id = ?, updated_at = ?
          WHERE id = ? AND account_id = ? AND status NOT IN ('SUCCESSFUL', 'REVIEW_REQUIRED')`
      ).bind(effectiveStatus, medium, financialTransId, now, order.id, session.account_id).run();
    }

    const updated = await env.DB.prepare(
      `SELECT id, trans_id, amount_cfa, status, medium, financial_trans_id FROM fapshi_topups WHERE id = ? AND account_id = ? LIMIT 1`
    ).bind(order.id, session.account_id).first();
    const ledger = updated?.status === 'SUCCESSFUL'
      ? await env.DB.prepare('SELECT id FROM wallet_ledger WHERE provider = ? AND provider_reference = ? LIMIT 1')
          .bind('FAPSHI', updated.trans_id).first()
      : null;
    if (updated?.status === 'SUCCESSFUL' && !ledger) return fapshiJson({ error: 'Payment was confirmed but wallet ledger recording is pending. Check again shortly.' }, 503);
    return cachedReply(updated, Boolean(ledger));
  } catch {
    return fapshiJson({ error: 'Unable to verify or record this payment.' }, 503);
  }
}
