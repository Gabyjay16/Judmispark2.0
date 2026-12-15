import { getWalletSession, json } from '../wallet/auth/_shared.js';
import { contractReply } from './_shared.js';

export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to view your escrow contracts.' }, 401);

  try {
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

    return json({ contracts: (result.results || []).map((row) => contractReply(row, session)) });
  } catch {
    return json({ error: 'Escrow contracts are temporarily unavailable.' }, 503);
  }
}
