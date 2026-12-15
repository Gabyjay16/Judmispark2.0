import { getWalletSession, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';
import { notifyUser } from '../push/_webpush.js';
import { REQUEST_ID_PATTERN } from './_shared.js';

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to release escrow funds.' }, 401);

  const parsed = await readJson(request, 8_192);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const body = parsed.value || {};
  const contractId = typeof body.contractId === 'string' ? body.contractId.trim().slice(0, 200) : '';
  const requestId = typeof body.requestId === 'string' ? body.requestId.trim() : '';
  const completeAll = body.completeAll === true;
  if (!contractId) return json({ error: 'Missing escrow contract.' }, 400);
  if (!REQUEST_ID_PATTERN.test(requestId)) return json({ error: 'Invalid release request reference.' }, 400);

  try {
    const contract = await env.DB.prepare(
      `SELECT id, client_account_id, worker_account_id, worker_app_user_id,
              title, plan, total_cfa, released_cfa, status
         FROM escrow_contracts WHERE id = ? LIMIT 1`
    ).bind(contractId).first();
    if (!contract) return json({ error: 'Escrow contract not found.' }, 404);
    if (contract.client_account_id !== session.account_id) {
      return json({ error: 'Only the client can release escrow funds.' }, 403);
    }

    const existing = await env.DB.prepare(
      'SELECT id, amount_cfa FROM escrow_releases WHERE released_by_account_id = ? AND client_request_id = ? LIMIT 1'
    ).bind(session.account_id, requestId).first();
    if (existing) {
      return json({ ok: true, alreadyProcessed: true, releasedCfa: Number(contract.released_cfa), status: contract.status });
    }

    if (!['active', 'partially_released'].includes(contract.status)) {
      return json({ error: 'This escrow contract is no longer releasable.' }, 409);
    }
    const openDispute = await env.DB.prepare(
      "SELECT id FROM escrow_disputes WHERE contract_id = ? AND status = 'open' LIMIT 1"
    ).bind(contractId).first();
    if (openDispute) {
      return json({ error: 'This escrow is disputed. Wait for the admin resolution.' }, 409);
    }

    const remaining = Number(contract.total_cfa) - Number(contract.released_cfa);
    const isUpfrontLocked = contract.plan === 'upfront_locked';
    const amountCfa = completeAll || body.amountCfa === undefined || body.amountCfa === null
      ? remaining
      : Number(body.amountCfa);
    if (!Number.isSafeInteger(amountCfa) || amountCfa < 100 || amountCfa > remaining) {
      return json({ error: `Release amount must be between 100 and ${remaining.toLocaleString('en-US')} CFA.` }, 400);
    }
    if (isUpfrontLocked && amountCfa !== remaining) {
      return json({ error: 'Upfront locked escrow is released in full when you approve completion.' }, 400);
    }

    const now = new Date().toISOString();
    const releaseId = crypto.randomUUID();
    const newReleased = Number(contract.released_cfa) + amountCfa;
    const newStatus = newReleased >= Number(contract.total_cfa) ? 'released' : 'partially_released';
    const kind = newReleased >= Number(contract.total_cfa) ? 'final' : 'partial';

    const updated = await env.DB.prepare(
      `UPDATE escrow_contracts
          SET released_cfa = released_cfa + ?, status = ?, updated_at = ?
        WHERE id = ? AND client_account_id = ?
          AND status IN ('active', 'partially_released')
          AND released_cfa + ? <= total_cfa`
    ).bind(amountCfa, newStatus, now, contractId, session.account_id, amountCfa).run();
    if (Number(updated?.meta?.changes || 0) === 0) {
      return json({ error: 'This escrow contract has already been settled.' }, 409);
    }

    if (isUpfrontLocked) {
      // Flip the locked credit to spendable and record the final release.
      await env.DB.batch([
        env.DB.prepare(
          `INSERT INTO escrow_releases
           (id, contract_id, worker_account_id, released_by_account_id, amount_cfa, kind, client_request_id, created_at)
           VALUES (?, ?, ?, ?, ?, 'final', ?, ?)`
        ).bind(releaseId, contractId, contract.worker_account_id, session.account_id, amountCfa, requestId, now),
        env.DB.prepare(
          `UPDATE escrow_credits SET kind = 'release', released_at = ?
            WHERE contract_id = ? AND account_id = ? AND kind = 'locked'`
        ).bind(now, contractId, contract.worker_account_id)
      ]);
    } else {
      await env.DB.batch([
        env.DB.prepare(
          `INSERT INTO escrow_releases
           (id, contract_id, worker_account_id, released_by_account_id, amount_cfa, kind, client_request_id, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(releaseId, contractId, contract.worker_account_id, session.account_id, amountCfa, kind, requestId, now),
        env.DB.prepare(
          `INSERT INTO escrow_credits (id, account_id, contract_id, release_id, amount_cfa, kind, created_at, released_at)
           VALUES (?, ?, ?, ?, ?, 'release', ?, ?)`
        ).bind(crypto.randomUUID(), contract.worker_account_id, contractId, releaseId, amountCfa, now, now)
      ]);
    }

    await notifyUser(env, contract.worker_app_user_id, {
      title: session.user?.displayName || 'JudmiSpark Client',
      senderName: session.user?.displayName || 'JudmiSpark Client',
      preview: `released ${amountCfa.toLocaleString()} CFA to you from escrow "${contract.title}".`,
      body: `released ${amountCfa.toLocaleString()} CFA to you from escrow "${contract.title}".`,
      fullBody: `Escrow release of ${amountCfa.toLocaleString()} CFA for "${contract.title}".`,
      conversationId: contractId,
      tag: `escrow-${contractId}`,
      type: 'escrow_update',
      url: '/?tab=wallet'
    }).catch(() => undefined);

    return json({ ok: true, releasedCfa: newReleased, status: newStatus });
  } catch {
    return json({ error: 'Unable to release these escrow funds.' }, 503);
  }
}
