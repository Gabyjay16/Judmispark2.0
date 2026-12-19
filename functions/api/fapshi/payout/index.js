import { getWalletSession, isSameOrigin, readJson } from '../../wallet/auth/_shared.js';
import {
  PAYOUT_MAX_GROSS_CFA,
  PAYOUT_MIN_NET_CFA,
  MIN_WITHDRAWAL_CFA,
  checkPayoutInitiationLimit,
  fapshiJson,
  fapshiPayoutBaseUrl,
  fapshiPayoutEnabled,
  normalizePayoutMedium,
  normalizePayoutPhone,
  payoutFeeCfa,
  payoutProviderHeaders,
  payoutReply
} from '../_shared.js';
import { getFloat, notifyAdminsFloatLow, queueMessage } from '../_payout_queue.js';

const REQUEST_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return fapshiJson({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return fapshiJson({ error: 'Sign in to your wallet before requesting a withdrawal.' }, 401);
  const lang = session.user?.preferredLanguage === 'fr' ? 'fr' : 'en';
  if (!fapshiPayoutEnabled(env)) {
    return fapshiJson({ error: 'Mobile money withdrawals are not configured or have been disabled by the server.' }, 503);
  }

  const parsed = await readJson(request);
  if (parsed.error) return fapshiJson({ error: parsed.error }, 400);
  const body = parsed.value || {};

  const grossCfa = Number(body.amountCfa);
  const requestId = typeof body.requestId === 'string' ? body.requestId.trim() : '';
  const phone = normalizePayoutPhone(body.phone);
  const medium = normalizePayoutMedium(body.medium);
  const recipientName = typeof body.recipientName === 'string' ? body.recipientName.trim().slice(0, 120) : '';

  if (!Number.isSafeInteger(grossCfa) || grossCfa < MIN_WITHDRAWAL_CFA || grossCfa > PAYOUT_MAX_GROSS_CFA) {
    return fapshiJson({
      error: `Withdrawal amount must be between ${MIN_WITHDRAWAL_CFA} and ${PAYOUT_MAX_GROSS_CFA.toLocaleString('en-US')} CFA.`
    }, 400);
  }
  if (!REQUEST_ID_PATTERN.test(requestId)) return fapshiJson({ error: 'Invalid withdrawal request reference.' }, 400);
  if (!phone) {
    return fapshiJson({ error: 'Enter a valid Cameroon mobile money number (for example 671234567).' }, 400);
  }
  if (body.medium !== undefined && body.medium !== null && body.medium !== '' && !medium) {
    return fapshiJson({ error: 'Unsupported mobile money network.' }, 400);
  }

  const feeCfa = payoutFeeCfa(grossCfa);
  const netCfa = grossCfa - feeCfa;
  if (netCfa < PAYOUT_MIN_NET_CFA) {
    return fapshiJson({ error: `The amount after the 5% fee must be at least ${PAYOUT_MIN_NET_CFA} CFA.` }, 400);
  }

  try {
    const existing = await env.DB.prepare(
      `SELECT id, trans_id, amount_cfa, fee_cfa, net_cfa, phone, medium, recipient_name,
              status, created_at
         FROM fapshi_payouts
        WHERE account_id = ? AND client_request_id = ?
        LIMIT 1`
    ).bind(session.account_id, requestId).first();
    if (existing) {
      if (Number(existing.amount_cfa) !== grossCfa) {
        return fapshiJson({ error: 'This withdrawal request is already tied to a different amount. Start a new request.' }, 409);
      }
      return fapshiJson({ ...payoutReply(existing), alreadyProcessed: true });
    }

    if (!(await checkPayoutInitiationLimit(env, request, session.account_id))) {
      return fapshiJson({ error: 'Too many withdrawal attempts. Wait 15 minutes before trying again.' }, 429, { 'Retry-After': '900' });
    }

    const payoutId = crypto.randomUUID();
    const externalId = `JPW_${payoutId.replace(/-/g, '')}`;
    const now = new Date().toISOString();

    // The conditional insert both records the request and atomically checks the
    // spendable D1 balance (confirmed top-ups + received transfers - sent
    // transfers - funds already held by other withdrawals).
    const inserted = await env.DB.prepare(
      `INSERT INTO fapshi_payouts (
         id, account_id, app_user_id, wallet_id, client_request_id, external_id,
         amount_cfa, fee_cfa, net_cfa, phone, medium, recipient_name, status,
         created_at, updated_at
       )
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CREATING', ?, ?
       WHERE (
         COALESCE((SELECT SUM(amount_cfa) FROM wallet_ledger WHERE account_id = ? AND entry_type = 'TOPUP'), 0)
         + COALESCE((SELECT SUM(amount_cfa) FROM wallet_transfers WHERE recipient_account_id = ?), 0)
         - COALESCE((SELECT SUM(amount_cfa) FROM wallet_transfers WHERE sender_account_id = ?), 0)
         - COALESCE((SELECT SUM(amount_cfa) FROM fapshi_payouts WHERE account_id = ? AND status NOT IN ('FAILED', 'CREATE_FAILED')), 0)
       ) >= ?`
    ).bind(
      payoutId,
      session.account_id,
      session.app_user_id,
      session.wallet_id,
      requestId,
      externalId,
      grossCfa,
      feeCfa,
      netCfa,
      phone,
      medium,
      recipientName || null,
      now,
      now,
      session.account_id,
      session.account_id,
      session.account_id,
      session.account_id,
      grossCfa
    ).run();

    if (Number(inserted?.meta?.changes || 0) === 0) {
      return fapshiJson({ error: 'Insufficient confirmed wallet balance for this withdrawal.' }, 400);
    }

    // If the admin-managed payout float cannot cover this withdrawal, keep the
    // request as PROCESSING (funds already held by the insert above), tell the
    // user it may take up to an hour, and alert admins to top up the payout
    // account. It will be sent automatically once float is restored.
    const float = await getFloat(env);
    if (float < netCfa) {
      await env.DB.prepare(
        `UPDATE fapshi_payouts SET status = 'PROCESSING', provider_message = ?, updated_at = ?
          WHERE id = ? AND account_id = ?`
      ).bind('Queued: awaiting payout account float', new Date().toISOString(), payoutId, session.account_id).run();
      void notifyAdminsFloatLow(env, { id: payoutId, netCfa });
      return fapshiJson({
        payoutId,
        status: 'PROCESSING',
        processing: true,
        message: queueMessage(netCfa, lang),
        grossCfa,
        feeCfa,
        netCfa,
        phone,
        medium: medium || undefined
      }, 202);
    }

    const baseUrl = fapshiPayoutBaseUrl(env);
    let response;
    try {
      response = await fetch(`${baseUrl}/payout`, {
        method: 'POST',
        headers: payoutProviderHeaders(env),
        body: JSON.stringify({
          amount: netCfa,
          phone,
          medium: medium || undefined,
          name: recipientName || undefined,
          userId: payoutId,
          externalId,
          message: 'JudmiSpark wallet withdrawal'
        })
      });
    } catch {
      await env.DB.prepare(
        `UPDATE fapshi_payouts SET status = 'UNKNOWN', updated_at = ? WHERE id = ? AND account_id = ?`
      ).bind(new Date().toISOString(), payoutId, session.account_id).run();
      return fapshiJson({
        error: 'The payout gateway did not return a response. This withdrawal is saved and will be reconciled; do not submit it again.',
        outcomeUnknown: true,
        payoutId
      }, 502);
    }

    const responseBody = await response.json().catch(() => null);
    if (!response.ok) {
      await env.DB.prepare(
        `UPDATE fapshi_payouts SET status = 'CREATE_FAILED', provider_message = ?, updated_at = ?
          WHERE id = ? AND account_id = ?`
      ).bind(
        typeof responseBody?.message === 'string' ? responseBody.message.slice(0, 500) : null,
        new Date().toISOString(),
        payoutId,
        session.account_id
      ).run();
      return fapshiJson({
        error: typeof responseBody?.message === 'string' ? responseBody.message : 'The payout gateway could not create this withdrawal.',
        safeToRetry: true
      }, response.status >= 400 && response.status < 500 ? 400 : 502);
    }

    const transId = typeof responseBody?.transId === 'string' ? responseBody.transId : '';
    if (!transId) {
      await env.DB.prepare(
        `UPDATE fapshi_payouts SET status = 'UNKNOWN', updated_at = ? WHERE id = ? AND account_id = ?`
      ).bind(new Date().toISOString(), payoutId, session.account_id).run();
      return fapshiJson({
        error: 'The payout gateway returned an incomplete response. This withdrawal is saved for reconciliation; do not submit it again.',
        outcomeUnknown: true,
        payoutId
      }, 502);
    }

    await env.DB.prepare(
      `UPDATE fapshi_payouts
          SET trans_id = ?, status = 'PENDING', provider_message = ?, updated_at = ?
        WHERE id = ? AND account_id = ?`
    ).bind(
      transId,
      typeof responseBody?.message === 'string' ? responseBody.message.slice(0, 500) : null,
      new Date().toISOString(),
      payoutId,
      session.account_id
    ).run();
    // Consume the float that actually funded this payout.
    await env.DB.prepare(
      `UPDATE payout_float SET balance_cfa = MAX(0, balance_cfa - ?), updated_at = ?
        WHERE id = 'primary'`
    ).bind(netCfa, new Date().toISOString()).run().catch(() => undefined);

    return fapshiJson({
      payoutId,
      transId,
      status: 'PENDING',
      grossCfa,
      feeCfa,
      netCfa,
      phone,
      medium: medium || undefined,
      recipientName: recipientName || undefined,
      alreadyCompleted: false
    }, 201);
  } catch {
    return fapshiJson({ error: 'Unable to save or create the withdrawal request.' }, 503);
  }
}
