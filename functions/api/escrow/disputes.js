import { getWalletSession, json } from '../wallet/auth/_shared.js';
import { parseProfile } from './_shared.js';

export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to view escrow disputes.' }, 401);
  if (session.user?.role !== 'admin') return json({ error: 'Super admin access is required.' }, 403);

  try {
    const result = await env.DB.prepare(
      `SELECT d.id AS dispute_id, d.contract_id, d.reason, d.status, d.created_at,
              c.title, c.plan, c.total_cfa, c.released_cfa, c.status AS contract_status,
              c.client_app_user_id, c.worker_app_user_id,
              cu.profile_json AS client_profile_json,
              wu.profile_json AS worker_profile_json,
              ou.profile_json AS opener_profile_json
         FROM escrow_disputes d
         JOIN escrow_contracts c ON c.id = d.contract_id
         LEFT JOIN wallet_auth_users cu ON cu.account_id = c.client_account_id
         LEFT JOIN wallet_auth_users wu ON wu.account_id = c.worker_account_id
         LEFT JOIN wallet_auth_users ou ON ou.account_id = d.opened_by_account_id
        WHERE d.status = 'open'
        ORDER BY d.created_at ASC
        LIMIT 100`
    ).all();

    const disputes = (result.results || []).map((row) => {
      const client = parseProfile(row.client_profile_json);
      const worker = parseProfile(row.worker_profile_json);
      const opener = parseProfile(row.opener_profile_json);
      return {
        id: row.dispute_id,
        contractId: row.contract_id,
        title: row.title,
        plan: row.plan,
        totalCfa: Number(row.total_cfa),
        releasedCfa: Number(row.released_cfa || 0),
        remainingCfa: Math.max(0, Number(row.total_cfa) - Number(row.released_cfa || 0)),
        contractStatus: row.contract_status,
        reason: row.reason,
        createdAt: row.created_at,
        clientName: client.displayName || client.fullName || 'Client',
        workerName: worker.displayName || worker.fullName || 'Worker',
        openedByName: opener.displayName || opener.fullName || 'User'
      };
    });

    return json({ disputes });
  } catch {
    return json({ error: 'Escrow disputes are temporarily unavailable.' }, 503);
  }
}
