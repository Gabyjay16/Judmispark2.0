import { getWalletSession, json } from '../wallet/auth/_shared.js';
import { contractReply, escrowDeadlines, parseMediaUrls, sweepAutoEscrow } from './_shared.js';

export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to view your escrow contracts.' }, 401);

  try {
    await sweepAutoEscrow(env).catch(() => undefined);
    const result = await env.DB.prepare(
      `SELECT c.*,
              u1.profile_json AS client_profile_json,
              u2.profile_json AS worker_profile_json,
              json_extract(u1.profile_json, '$.displayName') AS client_profile_name,
              json_extract(u2.profile_json, '$.displayName') AS worker_profile_name,
              u1.email AS client_display_name,
              u2.email AS worker_display_name
         FROM escrow_contracts c
         LEFT JOIN wallet_auth_users u1 ON u1.account_id = c.client_account_id
         LEFT JOIN wallet_auth_users u2 ON u2.account_id = c.worker_account_id
        WHERE c.client_account_id = ? OR c.worker_account_id = ?
        ORDER BY c.created_at DESC
        LIMIT 100`
    ).bind(session.account_id, session.account_id).all();

    const rows = result.results || [];
    const proofsByContract = new Map();
    const disputedContractIds = new Set();
    if (rows.length) {
      const [proofRows, disputeRows] = await Promise.all([
        env.DB.prepare(
          `SELECT contract_id, kind, note, media_urls, created_at
             FROM escrow_proofs
            WHERE contract_id IN (SELECT id FROM escrow_contracts WHERE client_account_id = ? OR worker_account_id = ?)
            ORDER BY created_at DESC
            LIMIT 500`
        ).bind(session.account_id, session.account_id).all(),
        env.DB.prepare(
          `SELECT DISTINCT contract_id FROM escrow_disputes
            WHERE status = 'open'
              AND contract_id IN (SELECT id FROM escrow_contracts WHERE client_account_id = ? OR worker_account_id = ?)`
        ).bind(session.account_id, session.account_id).all()
      ]);
      for (const proof of proofRows.results || []) {
        if (!proofsByContract.has(proof.contract_id)) {
          proofsByContract.set(proof.contract_id, {
            kind: proof.kind,
            note: proof.note || '',
            mediaUrls: parseMediaUrls(proof.media_urls),
            createdAt: proof.created_at
          });
        }
      }
      for (const dispute of disputeRows.results || []) disputedContractIds.add(dispute.contract_id);
    }

    return json({
      contracts: rows.map((row) => {
        const latestProof = proofsByContract.get(row.id) || null;
        const deadlines = escrowDeadlines(row, latestProof ? { ...latestProof, created_at: latestProof.createdAt } : null);
        return {
          ...contractReply(row, session),
          latestProof,
          hasOpenDispute: disputedContractIds.has(row.id),
          autoReleaseAt: deadlines.autoReleaseAt,
          autoRefundAt: deadlines.autoRefundAt
        };
      })
    });
  } catch {
    return json({ error: 'Escrow contracts are temporarily unavailable.' }, 503);
  }
}
