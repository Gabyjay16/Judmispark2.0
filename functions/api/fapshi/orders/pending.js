import { getWalletSession } from '../../wallet/auth/_shared.js';
import { fapshiJson } from '../_shared.js';

export async function onRequestGet({ request, env }) {
  try {
    const session = await getWalletSession(request, env);
    if (!session) return fapshiJson({ error: 'Sign in to view your pending payments.' }, 401);

    const order = await env.DB.prepare(
      `SELECT id AS orderId, trans_id AS transId, amount_cfa AS amountCfa,
              status, payment_link AS link, created_at AS createdAt
         FROM fapshi_topups
        WHERE account_id = ?
          AND status IN ('CREATING', 'CREATED', 'PENDING', 'UNKNOWN', 'REVIEW_REQUIRED')
        ORDER BY created_at DESC
        LIMIT 1`
    ).bind(session.account_id).first();

    if (!order) return fapshiJson({ order: null });
    return fapshiJson({
      order: {
        orderId: order.orderId,
        transId: order.transId || undefined,
        amountCfa: Number(order.amountCfa),
        status: order.status,
        link: order.link || undefined,
        createdAt: order.createdAt || undefined
      }
    });
  } catch {
    return fapshiJson({ error: 'Unable to load pending payment.' }, 503);
  }
}
