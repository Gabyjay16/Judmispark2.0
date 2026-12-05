import { getWalletSession, json } from './auth/_shared.js';

export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to view your wallet ledger.' }, 401);

  try {
    const [totals, rows] = await Promise.all([
      env.DB.prepare(
        `SELECT COALESCE(SUM(amount_cfa), 0) AS confirmed_topups_cfa,
                COUNT(*) AS confirmed_topup_count
           FROM wallet_ledger
          WHERE account_id = ? AND entry_type = 'TOPUP'`
      ).bind(session.account_id).first(),
      env.DB.prepare(
        `SELECT id, provider, provider_reference, amount_cfa, created_at
           FROM wallet_ledger
          WHERE account_id = ? AND entry_type = 'TOPUP'
          ORDER BY created_at DESC
          LIMIT 50`
      ).bind(session.account_id).all()
    ]);

    return json({
      walletId: session.wallet_id,
      confirmedTopupsCfa: Number(totals?.confirmed_topups_cfa || 0),
      confirmedTopupCount: Number(totals?.confirmed_topup_count || 0),
      ledger: (rows?.results || []).map((row) => ({
        id: row.id,
        type: 'TOPUP',
        provider: row.provider,
        reference: row.provider_reference,
        amountCfa: Number(row.amount_cfa),
        createdAt: row.created_at
      }))
    });
  } catch {
    return json({ error: 'Wallet ledger is temporarily unavailable.' }, 503);
  }
}
