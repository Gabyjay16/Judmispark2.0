// Shared status application for Fapshi webhooks. The status-polling endpoints
// keep their own verification logic; webhooks use these helpers so a final
// provider event is applied exactly once and with the same field checks.

const KNOWN_STATUSES = new Set(['CREATED', 'PENDING', 'SUCCESSFUL', 'FAILED', 'EXPIRED']);

function providerStatus(value) {
  const status = typeof value === 'string' ? value.trim().toUpperCase() : '';
  if (!KNOWN_STATUSES.has(status)) return '';
  // Users never see an "expired" payment outcome: it is simply a failed one.
  return status === 'EXPIRED' ? 'FAILED' : status;
}

function providerText(value, max = 200) {
  return typeof value === 'string' ? value.slice(0, max) : null;
}

export async function applyTopupWebhook(env, payload) {
  const externalId = typeof payload?.externalId === 'string' ? payload.externalId : '';
  if (!externalId) return { ignored: true, reason: 'Missing externalId.' };

  const order = await env.DB.prepare(
    `SELECT id, account_id, app_user_id, wallet_id, external_id, trans_id,
            amount_cfa, sparks, status, medium, financial_trans_id
       FROM fapshi_topups WHERE external_id = ? LIMIT 1`
  ).bind(externalId).first();
  if (!order) return { ignored: true, reason: 'Unknown payment order.' };

  if (['SUCCESSFUL', 'FAILED', 'EXPIRED', 'REVIEW_REQUIRED'].includes(order.status)) {
    return { applied: false, status: order.status, alreadyFinal: true };
  }

  const status = providerStatus(payload.status);
  if (!status) return { ignored: true, reason: 'Invalid provider status.' };

  const transId = providerText(payload.transId, 200) || '';
  const amountMatches = Number(payload.amount) === Number(order.amount_cfa);
  const userIdMatches = String(payload.userId || '') === order.id;
  const transIdMatches = !order.trans_id || transId === order.trans_id;
  if (!amountMatches || !userIdMatches || !transIdMatches) {
    await env.DB.prepare(
      `UPDATE fapshi_topups
          SET status = 'REVIEW_REQUIRED', updated_at = ?
        WHERE id = ? AND account_id = ? AND status NOT IN ('SUCCESSFUL', 'REVIEW_REQUIRED')`
    ).bind(new Date().toISOString(), order.id, order.account_id).run();
    return { reviewRequired: true, orderId: order.id };
  }

  const now = new Date().toISOString();
  const medium = providerText(payload.medium, 40);
  const financialTransId = providerText(payload.financialTransId, 200);

  if (status === 'SUCCESSFUL') {
    await env.DB.batch([
      env.DB.prepare(
        `UPDATE fapshi_topups
            SET trans_id = COALESCE(?, trans_id), status = 'SUCCESSFUL',
                medium = COALESCE(?, medium), financial_trans_id = COALESCE(?, financial_trans_id),
                confirmed_at = COALESCE(confirmed_at, ?), credited_at = COALESCE(credited_at, ?),
                updated_at = ?
          WHERE id = ? AND account_id = ? AND external_id = ? AND amount_cfa = ?`
      ).bind(transId || null, medium, financialTransId, now, now, now, order.id, order.account_id, order.external_id, order.amount_cfa),
      env.DB.prepare(
        `INSERT OR IGNORE INTO wallet_ledger
         (id, account_id, app_user_id, wallet_id, entry_type, provider, provider_reference, amount_cfa, sparks, created_at)
         SELECT ?, account_id, app_user_id, wallet_id, 'TOPUP', 'FAPSHI', trans_id, amount_cfa, sparks, ?
           FROM fapshi_topups
          WHERE id = ? AND account_id = ? AND status = 'SUCCESSFUL'
            AND trans_id = ? AND external_id = ? AND amount_cfa = ?`
      ).bind(crypto.randomUUID(), now, order.id, order.account_id, transId || order.trans_id, order.external_id, order.amount_cfa)
    ]);
    return { applied: true, status: 'SUCCESSFUL', orderId: order.id };
  }

  await env.DB.prepare(
    `UPDATE fapshi_topups
        SET trans_id = COALESCE(?, trans_id), status = ?,
            medium = COALESCE(?, medium), financial_trans_id = COALESCE(?, financial_trans_id),
            updated_at = ?
      WHERE id = ? AND account_id = ? AND external_id = ?
        AND status NOT IN ('SUCCESSFUL', 'REVIEW_REQUIRED')`
  ).bind(transId || null, status, medium, financialTransId, now, order.id, order.account_id, order.external_id).run();

  return { applied: true, status, orderId: order.id };
}

export async function applyPayoutWebhook(env, payload) {
  const externalId = typeof payload?.externalId === 'string' ? payload.externalId : '';
  if (!externalId) return { ignored: true, reason: 'Missing externalId.' };

  const payout = await env.DB.prepare(
    `SELECT id, account_id, external_id, trans_id, amount_cfa, fee_cfa, net_cfa,
            status, financial_trans_id
       FROM fapshi_payouts WHERE external_id = ? LIMIT 1`
  ).bind(externalId).first();
  if (!payout) return { ignored: true, reason: 'Unknown withdrawal.' };

  if (['SUCCESSFUL', 'FAILED', 'EXPIRED', 'CREATE_FAILED'].includes(payout.status)) {
    return { applied: false, status: payout.status, alreadyFinal: true };
  }

  const status = providerStatus(payload.status);
  if (!status) return { ignored: true, reason: 'Invalid provider status.' };

  const transId = providerText(payload.transId, 200) || '';
  const amountMatches = Number(payload.amount) === Number(payout.net_cfa);
  const userIdMatches = String(payload.userId || '') === payout.id;
  const transIdMatches = !payout.trans_id || transId === payout.trans_id;
  if (!amountMatches || !userIdMatches || !transIdMatches) {
    await env.DB.prepare(
      `UPDATE fapshi_payouts
          SET status = 'REVIEW_REQUIRED', provider_message = ?, updated_at = ?
        WHERE id = ? AND account_id = ?
          AND status NOT IN ('SUCCESSFUL', 'FAILED', 'CREATE_FAILED')`
    ).bind('Webhook details did not match the saved withdrawal.', new Date().toISOString(), payout.id, payout.account_id).run();
    return { reviewRequired: true, payoutId: payout.id };
  }

  const now = new Date().toISOString();
  const financialTransId = providerText(payload.financialTransId, 200);
  const reason = providerText(payload.reason, 500);

  if (status === 'SUCCESSFUL') {
    await env.DB.prepare(
      `UPDATE fapshi_payouts
          SET trans_id = COALESCE(?, trans_id), status = 'SUCCESSFUL',
              financial_trans_id = COALESCE(?, financial_trans_id),
              provider_message = COALESCE(?, provider_message),
              confirmed_at = COALESCE(confirmed_at, ?), updated_at = ?
        WHERE id = ? AND account_id = ? AND external_id = ?`
    ).bind(transId || null, financialTransId, reason, now, now, payout.id, payout.account_id, payout.external_id).run();
    return { applied: true, status: 'SUCCESSFUL', payoutId: payout.id };
  }

  if (status === 'FAILED' || status === 'EXPIRED') {
    await env.DB.prepare(
      `UPDATE fapshi_payouts
          SET trans_id = COALESCE(?, trans_id), status = ?,
              financial_trans_id = COALESCE(?, financial_trans_id),
              provider_message = COALESCE(?, provider_message),
              failed_at = COALESCE(failed_at, ?), updated_at = ?
        WHERE id = ? AND account_id = ? AND external_id = ?`
    ).bind(transId || null, status, financialTransId, reason, now, now, payout.id, payout.account_id, payout.external_id).run();
    return { applied: true, status, payoutId: payout.id };
  }

  await env.DB.prepare(
    `UPDATE fapshi_payouts
        SET trans_id = COALESCE(?, trans_id), status = ?, updated_at = ?
      WHERE id = ? AND account_id = ? AND external_id = ?
        AND status NOT IN ('SUCCESSFUL', 'FAILED', 'CREATE_FAILED')`
  ).bind(transId || null, status, now, payout.id, payout.account_id, payout.external_id).run();

  return { applied: true, status, payoutId: payout.id };
}
