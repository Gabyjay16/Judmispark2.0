import {
  fapshiJson,
  fapshiPayoutBaseUrl,
  payoutProviderHeaders
} from './_shared.js';
import { getFloat, notifyAdminsFloatLow, queueMessage } from './_payout_queue.js';

// Shared post-insert Fapshi payout dispatch used by both main-wallet withdrawals
// and referral-balance withdrawals. The payout row must already be inserted in
// fapshi_payouts with status CREATING.
export async function dispatchFapshiPayout(env, {
  payoutId, externalId, accountId, grossCfa, feeCfa, netCfa,
  phone, medium, recipientName, lang
}) {
  const float = await getFloat(env);
  if (float < netCfa) {
    await env.DB.prepare(
      `UPDATE fapshi_payouts SET status = 'PROCESSING', provider_message = ?, updated_at = ?
        WHERE id = ? AND account_id = ?`
    ).bind('Queued: awaiting payout account float', new Date().toISOString(), payoutId, accountId).run();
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
        message: 'JudmiSpark payout'
      })
    });
  } catch {
    await env.DB.prepare(
      `UPDATE fapshi_payouts SET status = 'UNKNOWN', updated_at = ? WHERE id = ? AND account_id = ?`
    ).bind(new Date().toISOString(), payoutId, accountId).run();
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
      accountId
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
    ).bind(new Date().toISOString(), payoutId, accountId).run();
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
    accountId
  ).run();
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
}
