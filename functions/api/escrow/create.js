import { getWalletSession, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';
import { notifyUser } from '../push/_webpush.js';
import { MAX_ESCROW_CFA, MIN_ESCROW_CFA, PLANS, REQUEST_ID_PATTERN, spendableSql, sweepAutoEscrow } from './_shared.js';

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to fund an escrow contract.' }, 401);

  const parsed = await readJson(request, 8_192);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const body = parsed.value || {};
  const workerAppUserId = typeof body.workerId === 'string' ? body.workerId.trim().slice(0, 200) : '';
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 200) : '';
  const amountCfa = Number(body.amountCfa);
  const plan = typeof body.plan === 'string' ? body.plan : '';
  const requestId = typeof body.requestId === 'string' ? body.requestId.trim() : '';

  if (!workerAppUserId) return json({ error: 'Choose the service provider for this escrow.' }, 400);
  if (!title) return json({ error: 'Give this escrow contract a title.' }, 400);
  if (!Number.isSafeInteger(amountCfa) || amountCfa < MIN_ESCROW_CFA || amountCfa > MAX_ESCROW_CFA) {
    return json({ error: `Escrow amount must be between ${MIN_ESCROW_CFA} and ${MAX_ESCROW_CFA.toLocaleString('en-US')} CFA.` }, 400);
  }
  if (!PLANS.has(plan)) return json({ error: 'Choose a valid escrow plan.' }, 400);
  if (!REQUEST_ID_PATTERN.test(requestId)) return json({ error: 'Invalid escrow request reference.' }, 400);
  if (workerAppUserId === session.app_user_id) {
    return json({ error: 'You cannot create an escrow contract with yourself.' }, 400);
  }

  try {
    await sweepAutoEscrow(env).catch(() => undefined);
    const existing = await env.DB.prepare(
      'SELECT id, total_cfa, status FROM escrow_contracts WHERE client_account_id = ? AND client_request_id = ? LIMIT 1'
    ).bind(session.account_id, requestId).first();
    if (existing) {
      if (Number(existing.total_cfa) !== amountCfa) {
        return json({ error: 'This escrow request is already tied to a different amount. Start a new request.' }, 409);
      }
      return json({ ok: true, alreadyProcessed: true, contractId: existing.id, status: existing.status });
    }

    const worker = await env.DB.prepare(
      'SELECT account_id, app_user_id, wallet_id FROM wallet_auth_users WHERE app_user_id = ? LIMIT 1'
    ).bind(workerAppUserId).first();
    if (!worker) return json({ error: 'Service provider not found.' }, 404);
    if (worker.account_id === session.account_id) {
      return json({ error: 'You cannot create an escrow contract with yourself.' }, 400);
    }

    const contractId = crypto.randomUUID();
    const now = new Date().toISOString();

    // Atomic hold: insert only if the client's spendable confirmed balance
    // (top-ups + escrow releases + transfers in, minus transfers out, payout
    // holds and existing escrow holds) covers the full amount.
    const inserted = await env.DB.prepare(
      `INSERT INTO escrow_contracts
       (id, client_account_id, client_app_user_id, client_wallet_id,
        worker_account_id, worker_app_user_id, worker_wallet_id,
        title, plan, total_cfa, released_cfa, status, client_request_id, created_at, updated_at)
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'active', ?, ?, ?
       WHERE ${spendableSql()} >= ?`
    ).bind(
      contractId,
      session.account_id,
      session.app_user_id,
      session.wallet_id,
      worker.account_id,
      worker.app_user_id,
      worker.wallet_id,
      title,
      plan,
      amountCfa,
      requestId,
      now,
      now,
      session.account_id,
      session.account_id,
      session.account_id,
      session.account_id,
      session.account_id,
      session.account_id,
      amountCfa
    ).run();

    if (Number(inserted?.meta?.changes || 0) === 0) {
      return json({ error: 'Insufficient confirmed wallet balance for this escrow.' }, 400);
    }

    let advancedCfa = 0;
    if (plan === 'split_30_70') {
      advancedCfa = Math.max(100, Math.round(amountCfa * 0.3));
      const releaseId = crypto.randomUUID();
      await env.DB.batch([
        env.DB.prepare(
          `INSERT INTO escrow_releases
           (id, contract_id, worker_account_id, released_by_account_id, amount_cfa, kind, client_request_id, created_at)
           VALUES (?, ?, ?, ?, ?, 'upfront', ?, ?)`
        ).bind(releaseId, contractId, worker.account_id, session.account_id, advancedCfa, `${requestId}:upfront`, now),
        env.DB.prepare(
          `INSERT INTO escrow_credits (id, account_id, contract_id, release_id, amount_cfa, kind, created_at, released_at)
           VALUES (?, ?, ?, ?, ?, 'release', ?, ?)`
        ).bind(crypto.randomUUID(), worker.account_id, contractId, releaseId, advancedCfa, now, now),
        env.DB.prepare(
          `UPDATE escrow_contracts SET released_cfa = ?, status = 'partially_released', updated_at = ? WHERE id = ?`
        ).bind(advancedCfa, now, contractId)
      ]);
    } else if (plan === 'upfront_locked') {
      const releaseId = crypto.randomUUID();
      await env.DB.batch([
        env.DB.prepare(
          `INSERT INTO escrow_releases
           (id, contract_id, worker_account_id, released_by_account_id, amount_cfa, kind, client_request_id, created_at)
           VALUES (?, ?, ?, ?, ?, 'upfront_locked', ?, ?)`
        ).bind(releaseId, contractId, worker.account_id, session.account_id, amountCfa, `${requestId}:locked`, now),
        env.DB.prepare(
          `INSERT INTO escrow_credits (id, account_id, contract_id, release_id, amount_cfa, kind, created_at, released_at)
           VALUES (?, ?, ?, ?, ?, 'locked', ?, NULL)`
        ).bind(crypto.randomUUID(), worker.account_id, contractId, releaseId, amountCfa, now)
      ]);
    }

    await notifyUser(env, worker.app_user_id, {
      title: session.user?.displayName || 'JudmiSpark Client',
      senderName: session.user?.displayName || 'JudmiSpark Client',
      preview: plan === 'upfront_locked'
        ? `sent you ${amountCfa.toLocaleString()} CFA in escrow. It is in your wallet but locked until you approve.`
        : plan === 'split_30_70'
          ? `funded a ${amountCfa.toLocaleString()} CFA escrow for "${title}". ${advancedCfa.toLocaleString()} CFA advance released to you now.`
          : `funded a ${amountCfa.toLocaleString()} CFA escrow for "${title}".`,
      body: plan === 'upfront_locked'
        ? `sent you ${amountCfa.toLocaleString()} CFA in escrow. It is in your wallet but locked until you approve.`
        : `funded a ${amountCfa.toLocaleString()} CFA escrow for "${title}".`,
      fullBody: `Escrow funded for "${title}": ${amountCfa.toLocaleString()} CFA (${plan}).`,
      conversationId: contractId,
      tag: `escrow-${contractId}`,
      type: 'escrow_update',
      url: '/?tab=wallet'
    }).catch(() => undefined);

    return json({ ok: true, contractId, status: plan === 'split_30_70' ? 'partially_released' : 'active', advancedCfa }, 201);
  } catch {
    return json({ error: 'Unable to create this escrow contract.' }, 503);
  }
}
