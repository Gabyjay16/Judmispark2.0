import { getWalletSession, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';
import { checkTopupInitiationLimit, fapshiBaseUrl, fapshiCollectionEnabled, fapshiJson, providerHeaders, validCheckoutLink } from './_shared.js';

const REQUEST_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MIN_AMOUNT_CFA = 550;
const MAX_AMOUNT_CFA = 5_000_000;

function orderReply(order) {
  return {
    orderId: order.id,
    transId: order.trans_id,
    status: order.status,
    amountCfa: Number(order.amount_cfa),
    link: order.payment_link || undefined,
    alreadyCompleted: order.status === 'SUCCESSFUL'
  };
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) return fapshiJson({ error: 'Cross-origin request rejected.' }, 403);
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return fapshiJson({ error: 'Sign in to your wallet before starting a top-up.' }, 401);
  if (!fapshiCollectionEnabled(env)) return fapshiJson({ error: 'Payment collection is not configured or has been disabled by the server.' }, 503);

  const parsed = await readJson(request);
  if (parsed.error) return fapshiJson({ error: parsed.error }, 400);
  const body = parsed.value || {};
  const amount = Number(body.amount);
  const requestId = typeof body.requestId === 'string' ? body.requestId : '';
  if (!Number.isSafeInteger(amount) || amount < MIN_AMOUNT_CFA || amount > MAX_AMOUNT_CFA) {
    return fapshiJson({ error: `Top-up amount must be between ${MIN_AMOUNT_CFA} and ${MAX_AMOUNT_CFA} CFA.` }, 400);
  }
  if (!REQUEST_ID_PATTERN.test(requestId)) return fapshiJson({ error: 'Invalid payment request reference.' }, 400);

  try {
    const existing = await env.DB.prepare(
      `SELECT id, trans_id, amount_cfa, status, payment_link
         FROM fapshi_topups WHERE account_id = ? AND client_request_id = ? LIMIT 1`
    ).bind(session.account_id, requestId).first();
    if (existing) {
      if (Number(existing.amount_cfa) !== amount) {
        return fapshiJson({ error: 'This payment attempt is already tied to a different amount. Start a new attempt.' }, 409);
      }
      if (existing.payment_link && existing.trans_id) return fapshiJson(orderReply(existing));
      if (existing.status === 'SUCCESSFUL') return fapshiJson(orderReply(existing));
      if (existing.status === 'CREATE_FAILED') {
        return fapshiJson({ error: 'The payment gateway rejected this attempt. Start a new payment attempt.', safeToRetry: true }, 409);
      }
      return fapshiJson({
        error: 'The payment request outcome is not yet known. Do not start another payment until this attempt is reconciled.',
        outcomeUnknown: true,
        orderId: existing.id
      }, 409);
    }
    if (!(await checkTopupInitiationLimit(env, request, session.account_id))) {
      return fapshiJson({ error: 'Too many top-up attempts. Wait 15 minutes before starting another payment.' }, 429, { 'Retry-After': '900' });
    }

    const orderId = crypto.randomUUID();
    const externalId = `JP_${orderId.replace(/-/g, '')}`;
    const now = new Date().toISOString();
    const sparks = Math.round(amount / 500);
    await env.DB.prepare(
      `INSERT INTO fapshi_topups
       (id, account_id, app_user_id, wallet_id, client_request_id, external_id, amount_cfa, sparks, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'CREATING', ?, ?)`
    ).bind(orderId, session.account_id, session.app_user_id, session.wallet_id, requestId, externalId, amount, sparks, now, now).run();

    const baseUrl = fapshiBaseUrl(env);
    const redirectUrl = new URL('/', request.url).toString();
    let response;
    try {
      response = await fetch(`${baseUrl}/initiate-pay`, {
        method: 'POST',
        headers: providerHeaders(env),
        body: JSON.stringify({
          amount,
          email: session.email,
          userId: orderId,
          externalId,
          redirectUrl
        })
      });
    } catch {
      await env.DB.prepare(
        `UPDATE fapshi_topups SET status = 'UNKNOWN', updated_at = ? WHERE id = ?`
      ).bind(new Date().toISOString(), orderId).run();
      return fapshiJson({
        error: 'The payment gateway did not return a response. This attempt is saved; do not retry it automatically.',
        outcomeUnknown: true,
        orderId
      }, 502);
    }

    const responseBody = await response.json().catch(() => null);
    if (!response.ok) {
      await env.DB.prepare(
        `UPDATE fapshi_topups SET status = 'CREATE_FAILED', updated_at = ? WHERE id = ?`
      ).bind(new Date().toISOString(), orderId).run();
      return fapshiJson({
        error: typeof responseBody?.message === 'string' ? responseBody.message : 'The payment gateway could not create the payment request.',
        safeToRetry: true
      }, response.status >= 400 && response.status < 500 ? 400 : 502);
    }

    const transId = typeof responseBody?.transId === 'string' ? responseBody.transId : '';
    const link = typeof responseBody?.link === 'string' ? responseBody.link : '';
    if (!transId || transId.length > 200 || !validCheckoutLink(link)) {
      await env.DB.prepare(
        `UPDATE fapshi_topups SET status = 'UNKNOWN', updated_at = ? WHERE id = ?`
      ).bind(new Date().toISOString(), orderId).run();
      return fapshiJson({
        error: 'The payment gateway returned an incomplete checkout response. This attempt is saved for reconciliation; do not retry it.',
        outcomeUnknown: true,
        orderId
      }, 502);
    }

    // Initiation only creates hosted checkout; status must be verified through payment-status.
    const status = 'CREATED';
    await env.DB.prepare(
      `UPDATE fapshi_topups
          SET trans_id = ?, payment_link = ?, status = ?, updated_at = ?
        WHERE id = ? AND account_id = ?`
    ).bind(transId, link, status, new Date().toISOString(), orderId, session.account_id).run();

    return fapshiJson({
      orderId,
      transId,
      status,
      amountCfa: amount,
      link,
      alreadyCompleted: false
    }, 201);
  } catch {
    return fapshiJson({ error: 'Unable to save or create the payment request.' }, 503);
  }
}
