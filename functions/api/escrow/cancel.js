import { getWalletSession, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';
import { notifyUser } from '../push/_webpush.js';

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to cancel an escrow contract.' }, 401);

  const parsed = await readJson(request, 8_192);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const contractId = typeof parsed.value?.contractId === 'string'
    ? parsed.value.contractId.trim().slice(0, 200)
    : '';
  if (!contractId) return json({ error: 'Missing escrow contract.' }, 400);

  try {
    const contract = await env.DB.prepare(
      `SELECT id, client_account_id, worker_account_id, worker_app_user_id,
              title, plan, released_cfa, status
         FROM escrow_contracts WHERE id = ? LIMIT 1`
    ).bind(contractId).first();
    if (!contract) return json({ error: 'Escrow contract not found.' }, 404);
    if (contract.client_account_id !== session.account_id) {
      return json({ error: 'Only the client can cancel this escrow.' }, 403);
    }
    if (contract.status === 'cancelled') return json({ ok: true, alreadyProcessed: true });
    const openDispute = await env.DB.prepare(
      "SELECT id FROM escrow_disputes WHERE contract_id = ? AND status = 'open' LIMIT 1"
    ).bind(contractId).first();
    if (openDispute) {
      return json({ error: 'This escrow is disputed and cannot be canceled.' }, 409);
    }
    if (contract.status !== 'active' || Number(contract.released_cfa) > 0) {
      return json({ error: 'Only an untouched escrow can be cancelled. Use Dispute for partially released funds.' }, 409);
    }

    const now = new Date().toISOString();
    await env.DB.batch([
      env.DB.prepare(
        `UPDATE escrow_contracts SET status = 'cancelled', updated_at = ?
          WHERE id = ? AND client_account_id = ? AND status = 'active' AND released_cfa = 0`
      ).bind(now, contractId, session.account_id),
      // Remove any upfront_locked credit so the money is simply returned.
      env.DB.prepare(
        `DELETE FROM escrow_credits WHERE contract_id = ? AND kind = 'locked'`
      ).bind(contractId)
    ]);

    await notifyUser(env, contract.worker_app_user_id, {
      title: session.user?.displayName || 'JudmiSpark Client',
      senderName: session.user?.displayName || 'JudmiSpark Client',
      preview: `canceled the escrow "${contract.title}". The held funds were returned.`,
      body: `canceled the escrow "${contract.title}". The held funds were returned.`,
      fullBody: `Escrow "${contract.title}" was canceled by the client and the hold released.`,
      conversationId: contractId,
      tag: `escrow-${contractId}`,
      type: 'escrow_update',
      url: '/?tab=wallet'
    }).catch(() => undefined);

    return json({ ok: true, status: 'cancelled' });
  } catch {
    return json({ error: 'Unable to cancel this escrow contract.' }, 503);
  }
}
