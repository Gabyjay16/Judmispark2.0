import { getWalletSession, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';
import { notifyUser } from '../push/_webpush.js';

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to dispute this escrow.' }, 401);

  const parsed = await readJson(request, 8_192);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const contractId = typeof parsed.value?.contractId === 'string'
    ? parsed.value.contractId.trim().slice(0, 200)
    : '';
  const reason = typeof parsed.value?.reason === 'string' ? parsed.value.reason.trim().slice(0, 500) : '';
  if (!contractId) return json({ error: 'Missing escrow contract.' }, 400);
  if (!reason) return json({ error: 'Describe the problem for the admin review.' }, 400);

  try {
    const contract = await env.DB.prepare(
      `SELECT id, client_account_id, client_app_user_id, worker_account_id, worker_app_user_id,
              title, status
         FROM escrow_contracts WHERE id = ? LIMIT 1`
    ).bind(contractId).first();
    if (!contract) return json({ error: 'Escrow contract not found.' }, 404);
    const isParty =
      contract.client_account_id === session.account_id ||
      contract.worker_account_id === session.account_id;
    if (!isParty) return json({ error: 'Only the client or provider can dispute this escrow.' }, 403);
    if (!['active', 'partially_released'].includes(contract.status)) {
      return json({ error: 'This escrow contract is already settled.' }, 409);
    }
    const existing = await env.DB.prepare(
      "SELECT id FROM escrow_disputes WHERE contract_id = ? AND status = 'open' LIMIT 1"
    ).bind(contractId).first();
    if (existing) return json({ error: 'A dispute is already open for this escrow.' }, 409);

    const disputeId = crypto.randomUUID();
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO escrow_disputes (id, contract_id, opened_by_account_id, reason, status, created_at)
       VALUES (?, ?, ?, ?, 'open', ?)`
    ).bind(disputeId, contractId, session.account_id, reason, now).run();

    const otherId = contract.client_account_id === session.account_id
      ? contract.worker_app_user_id
      : contract.client_app_user_id;
    await notifyUser(env, otherId, {
      title: session.user?.displayName || 'JudmiSpark User',
      senderName: session.user?.displayName || 'JudmiSpark User',
      preview: `opened a dispute on escrow "${contract.title}": ${reason}`,
      body: `opened a dispute on escrow "${contract.title}": ${reason}`,
      fullBody: `Dispute opened on escrow "${contract.title}": ${reason}. An admin will review both sides.`,
      conversationId: contractId,
      tag: `escrow-${contractId}`,
      type: 'escrow_update',
      url: '/?tab=wallet'
    }).catch(() => undefined);

    return json({ ok: true, disputeId }, 201);
  } catch {
    return json({ error: 'Unable to open this dispute.' }, 503);
  }
}
