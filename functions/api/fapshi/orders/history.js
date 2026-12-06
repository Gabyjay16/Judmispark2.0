import { getWalletSession } from '../../wallet/auth/_shared.js';
import { fapshiJson } from '../_shared.js';

export async function onRequestGet({ request, env }) {
  try {
    const session = await getWalletSession(request, env);
    if (!session) return fapshiJson({ error: 'Sign in to view your top-up history.' }, 401);

    const rows = await env.DB.prepare(
      `SELECT id AS orderId,
              trans_id AS transId,
              amount_cfa AS amountCfa,
              status,
              medium,
              payment_link AS link,
              created_at AS createdAt,
              confirmed_at AS confirmedAt
         FROM fapshi_topups
        WHERE account_id = ?
        ORDER BY created_at DESC
        LIMIT 25`
    ).bind(session.account_id).all();

    const orders = (rows?.results || []).map((row) => ({
      orderId: row.orderId,
      transId: row.transId || undefined,
      amountCfa: Number(row.amountCfa),
      status: row.status,
      medium: row.medium || undefined,
      link: row.link || undefined,
      createdAt: row.createdAt,
      confirmedAt: row.confirmedAt || undefined
    }));

    return fapshiJson({ orders });
  } catch {
    return fapshiJson({ error: 'Unable to load top-up history.' }, 503);
  }
}
