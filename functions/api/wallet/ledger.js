import { getWalletSession, json } from './auth/_shared.js';

export async function onRequestGet({ request, env }) {
  try {
    const session = await getWalletSession(request, env);
    if (!session) return json({ error: 'Sign in to your wallet to view its ledger.' }, 401);
    const offset = Number(new URL(request.url).searchParams.get('offset') || 0);
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1_000_000_000) {
      return json({ error: 'Invalid ledger page.' }, 400);
    }
    const result = await env.DB.prepare(
      `SELECT provider_reference AS providerReference,
              amount_cfa AS amountCfa,
              sparks,
              created_at AS createdAt
         FROM wallet_ledger
        WHERE account_id = ?
        ORDER BY created_at ASC, id ASC
        LIMIT 200 OFFSET ?`
    ).bind(session.account_id, offset).all();
    const entries = result.results || [];
    const totals = await env.DB.prepare(
      `SELECT COUNT(*) AS totalCount, COALESCE(SUM(amount_cfa), 0) AS totalTopupsCfa
         FROM wallet_ledger WHERE account_id = ?`
    ).bind(session.account_id).first();
    const totalCount = Number(totals?.totalCount || 0);
    const nextOffset = offset + entries.length < totalCount ? offset + entries.length : null;
    return json({ entries, totalCount, totalTopupsCfa: Number(totals?.totalTopupsCfa || 0), nextOffset });
  } catch {
    return json({ error: 'Wallet ledger is temporarily unavailable.' }, 503);
  }
}
