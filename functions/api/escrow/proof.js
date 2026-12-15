import { getWalletSession, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';
import { notifyUser } from '../push/_webpush.js';

function validMediaUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) return false;
  if (/^\/api\/media\/[A-Za-z0-9_-]{1,200}(?:\?.*)?$/.test(value)) return true;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to submit delivery proof.' }, 401);

  const parsed = await readJson(request, 16_384);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const body = parsed.value || {};
  const contractId = typeof body.contractId === 'string' ? body.contractId.trim().slice(0, 200) : '';
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 500) : '';
  const mediaUrls = Array.isArray(body.mediaUrls) ? body.mediaUrls.slice(0, 4) : [];
  if (!contractId) return json({ error: 'Missing escrow contract.' }, 400);
  if (mediaUrls.length > 4 || mediaUrls.some((url) => !validMediaUrl(url))) {
    return json({ error: 'Attach up to 4 valid photo or video links as proof.' }, 400);
  }

  try {
    const contract = await env.DB.prepare(
      `SELECT id, client_account_id, client_app_user_id, worker_account_id, title, status
         FROM escrow_contracts WHERE id = ? LIMIT 1`
    ).bind(contractId).first();
    if (!contract) return json({ error: 'Escrow contract not found.' }, 404);
    if (contract.worker_account_id !== session.account_id) {
      return json({ error: 'Only the service provider can submit delivery proof.' }, 403);
    }
    if (!['active', 'partially_released'].includes(contract.status)) {
      return json({ error: 'This escrow contract is no longer active.' }, 409);
    }
    const openDispute = await env.DB.prepare(
      "SELECT id FROM escrow_disputes WHERE contract_id = ? AND status = 'open' LIMIT 1"
    ).bind(contractId).first();
    if (openDispute) return json({ error: 'This escrow is disputed. Wait for the admin resolution.' }, 409);

    const proofId = crypto.randomUUID();
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO escrow_proofs (id, contract_id, uploader_account_id, kind, note, media_urls, created_at)
       VALUES (?, ?, ?, 'delivery', ?, ?, ?)`
    ).bind(proofId, contractId, session.account_id, note || null, JSON.stringify(mediaUrls), now).run();

    await notifyUser(env, contract.client_app_user_id, {
      title: session.user?.displayName || 'Service provider',
      senderName: session.user?.displayName || 'Service provider',
      preview: `submitted delivery proof for escrow "${contract.title}". Please review and release the funds.`,
      body: `submitted delivery proof for escrow "${contract.title}". Please review and release the funds.`,
      fullBody: `Delivery proof submitted for escrow "${contract.title}".${note ? ` Note: ${note}` : ''}`,
      conversationId: contractId,
      tag: `escrow-${contractId}`,
      type: 'escrow_update',
      url: '/?tab=wallet'
    }).catch(() => undefined);

    return json({ ok: true, proofId, createdAt: now }, 201);
  } catch {
    return json({ error: 'Unable to save this delivery proof.' }, 503);
  }
}
