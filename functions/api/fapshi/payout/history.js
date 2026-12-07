import { getWalletSession } from '../../../wallet/auth/_shared.js';
import { fapshiJson } from '../../_shared.js';

export async function onRequestGet({ request, env }) {
  try {
    const session = await getWalletSession(request, env);
    if (!session) return fapshiJson({ error: 'Sign in to view your withdrawal history.' }, 401);

    const rows = await env.DB.prepare(
      `SELECT id AS payoutId,
              trans_id AS transId,
              amount_cfa AS grossCfa,
              fee_cfa AS feeCfa,
              net_cfa AS netCfa,
              phone,
              medium,
              recipient_name AS recipientName,
              status,
              provider_message AS providerMessage,
              created_at AS createdAt,
              confirmed_at AS confirmedAt,
              failed_at AS failedAt
         FROM fapshi_payouts
        WHERE account_id = ?
        ORDER BY created_at DESC
        LIMIT 25`
    ).bind(session.account_id).all();

    const payouts = (rows?.results || []).map((row) => ({
      payoutId: row.payoutId,
      transId: row.transId || undefined,
      grossCfa: Number(row.grossCfa),
      feeCfa: Number(row.feeCfa),
      netCfa: Number(row.netCfa),
      phone: row.phone,
      medium: row.medium || undefined,
      recipientName: row.recipientName || undefined,
      status: row.status,
      providerMessage: row.providerMessage || undefined,
      createdAt: row.createdAt,
      confirmedAt: row.confirmedAt || undefined,
      failedAt: row.failedAt || undefined
    }));

    return fapshiJson({ payouts });
  } catch {
    return fapshiJson({ error: 'Unable to load withdrawal history.' }, 503);
  }
}
