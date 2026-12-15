import { getWalletSession, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';
import { notifyUser } from '../push/_webpush.js';

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to request escrow changes.' }, 401);

  const parsed = await readJson(request, 8_192);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const contractId = typeof parsed.value?.contractId === 'string'
    ? parsed.value.contractId.trim().slice(0, 200)
    : '';
  const note = typeof parsed.value?.note === 'string' ? parsed.value.note.trim().slice(0, 500) : '';
  if (!contractId) return json({ error: 'Missing escrow contract.' }, 400);
  if (!note) return json({ error: 'Describe the changes you need.' }, 400);

  try {
    const contract = await env.DB.prepare(
      `SELECT id, client_account_id, worker_account_id, worker_app_user_id, title, status
         FROM escrow_contracts WHERE id = ? LIMIT 1`
    ).bind(contractId).first();
    if (!contract) return json({ error: 'Escrow contract not found.' }, 404);
    if (contract.client_account_id !== session.account_id) {
      return json({ error: 'Only the client can request changes.' }, 403);
    }
    if (!['active', 'partially_released'].includes(contract.status)) {
      return json({ error: 'This escrow contract is no longer active.' }, 409);
    }
    const latestProof = await env.DB.prepare(
      `SELECT kind FROM escrow_proofs WHERE contract_id = ?
        ORDER BY created_at DESC LIMIT 1`
    ).bind(contractId).first();
    if (latestProof?.kind !== 'delivery') {
      return json({ error: 'Changes can only be requested after delivery proof is submitted.' }, 409);
    }

    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO escrow_proofs (id, contract_id, uploader_account_id, kind, note, media_urls, created_at)
       VALUES (?, ?, ?, 'changes_requested', ?, '[]', ?)`
    ).bind(crypto.randomUUID(), contractId, session.account_id, note, now).run();

    await notifyUser(env, contract.worker_app_user_id, {
      title: session.user?.displayName || 'JudmiSpark Client',
      senderName: session.user?.displayName || 'JudmiSpark Client',
      preview: `requested changes on escrow "${contract.title}": ${note}`,
      body: `requested changes on escrow "${contract.title}": ${note}`,
      fullBody: `Changes requested on escrow "${contract.title}": ${note}`,
      conversationId: contractId,
      tag: `escrow-${contractId}`,
      type: 'escrow_update',
      url: '/?tab=wallet'
    }).catch(() => undefined);

    return json({ ok: true, createdAt: now });
  } catch {
    return json({ error: 'Unable to send this change request.' }, 503);
  }
}
