import { getWalletSession, json } from './auth/_shared.js';
import { getRoommateAccessExpiry } from './_roommate_access.js';

function parseDisplayName(profileJson, fallback) {
  try {
    const parsed = JSON.parse(profileJson || '{}');
    return parsed?.displayName || parsed?.fullName || fallback;
  } catch {
    return fallback;
  }
}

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

    const confirmedTopupsCfa = Number(totals?.confirmed_topups_cfa || 0);

    let receivedTransfersCfa = 0;
    let sentTransfersCfa = 0;
    let transfers = [];
    try {
      const [transferTotals, transferRows] = await Promise.all([
        env.DB.prepare(
          `SELECT COALESCE(SUM(CASE WHEN recipient_account_id = ? THEN amount_cfa ELSE 0 END), 0) AS received_cfa,
                  COALESCE(SUM(CASE WHEN sender_account_id = ? THEN amount_cfa ELSE 0 END), 0) AS sent_cfa
             FROM wallet_transfers
            WHERE sender_account_id = ? OR recipient_account_id = ?`
        ).bind(session.account_id, session.account_id, session.account_id, session.account_id).first(),
        env.DB.prepare(
          `SELECT t.id, t.sender_account_id, t.sender_app_user_id, t.sender_wallet_id,
                  t.recipient_account_id, t.recipient_app_user_id, t.recipient_wallet_id,
                  t.kind, t.amount_cfa, t.note, t.created_at,
                  su.profile_json AS sender_profile_json,
                  ru.profile_json AS recipient_profile_json
             FROM wallet_transfers t
             LEFT JOIN wallet_auth_users su ON su.account_id = t.sender_account_id
             LEFT JOIN wallet_auth_users ru ON ru.account_id = t.recipient_account_id
            WHERE t.sender_account_id = ? OR t.recipient_account_id = ?
            ORDER BY t.created_at DESC
            LIMIT 50`
        ).bind(session.account_id, session.account_id).all()
      ]);

      receivedTransfersCfa = Number(transferTotals?.received_cfa || 0);
      sentTransfersCfa = Number(transferTotals?.sent_cfa || 0);
      transfers = (transferRows?.results || [])
        .filter((row) => row && typeof row.sender_account_id === 'string' && typeof row.recipient_account_id === 'string')
        .map((row) => ({
          id: row.id,
          kind: row.kind === 'GIFT' ? 'GIFT' : 'TRANSFER',
          direction: row.recipient_account_id === session.account_id ? 'in' : 'out',
          amountCfa: Number(row.amount_cfa),
          senderId: row.sender_app_user_id,
          senderWalletId: row.sender_wallet_id,
          senderName: parseDisplayName(row.sender_profile_json, row.sender_wallet_id),
          recipientId: row.recipient_app_user_id,
          recipientWalletId: row.recipient_wallet_id,
          recipientName: parseDisplayName(row.recipient_profile_json, row.recipient_wallet_id),
          note: row.note || '',
          createdAt: row.created_at
        }));
    } catch {
      // Keep summary available if wallet_transfers is not present in minimal test stubs.
    }

    let withdrawnCfa = 0;
    let withdrawnTodayCfa = 0;
    let payouts = [];
    try {
      const dayStart = new Date();
      dayStart.setUTCHours(0, 0, 0, 0);
      const [payoutTotals, payoutRows] = await Promise.all([
        env.DB.prepare(
          `SELECT COALESCE(SUM(amount_cfa), 0) AS withdrawn_cfa,
                  COALESCE(SUM(CASE WHEN created_at >= ? THEN amount_cfa ELSE 0 END), 0) AS withdrawn_today_cfa
             FROM fapshi_payouts
            WHERE account_id = ? AND status NOT IN ('FAILED', 'CREATE_FAILED')
              AND (source IS NULL OR source = 'wallet')`
        ).bind(dayStart.toISOString(), session.account_id).first(),
        env.DB.prepare(
          `SELECT id, trans_id, amount_cfa, fee_cfa, net_cfa, phone, medium,
                  recipient_name, status, created_at, confirmed_at, failed_at
             FROM fapshi_payouts
            WHERE account_id = ? AND (source IS NULL OR source = 'wallet')
            ORDER BY created_at DESC
            LIMIT 25`
        ).bind(session.account_id).all()
      ]);

      withdrawnCfa = Number(payoutTotals?.withdrawn_cfa || 0);
      withdrawnTodayCfa = Number(payoutTotals?.withdrawn_today_cfa || 0);
      payouts = (payoutRows?.results || [])
        .filter((row) => row && typeof row.id === 'string')
        .map((row) => ({
          payoutId: row.id,
          transId: row.trans_id || undefined,
          grossCfa: Number(row.amount_cfa),
          feeCfa: Number(row.fee_cfa),
          netCfa: Number(row.net_cfa),
          phone: row.phone,
          medium: row.medium || undefined,
          recipientName: row.recipient_name || undefined,
          status: row.status,
          createdAt: row.created_at,
          confirmedAt: row.confirmed_at || undefined,
          failedAt: row.failed_at || undefined
        }));
    } catch {
      // Keep the summary available when the payouts table has not been migrated yet.
    }

    let escrowCreditsCfa = 0;
    let escrowLockedCfa = 0;
    let escrowHeldCfa = 0;
    try {
      const [creditTotals, heldTotals] = await Promise.all([
        env.DB.prepare(
          `SELECT COALESCE(SUM(CASE WHEN kind = 'release' THEN amount_cfa ELSE 0 END), 0) AS credits_cfa,
                  COALESCE(SUM(CASE WHEN kind = 'locked' THEN amount_cfa ELSE 0 END), 0) AS locked_cfa
             FROM escrow_credits WHERE account_id = ?`
        ).bind(session.account_id).first(),
        env.DB.prepare(
          `SELECT COALESCE(SUM(total_cfa - released_cfa), 0) AS held_cfa
             FROM escrow_contracts
            WHERE client_account_id = ? AND status IN ('active', 'partially_released')`
        ).bind(session.account_id).first()
      ]);
      escrowCreditsCfa = Number(creditTotals?.credits_cfa || 0);
      escrowLockedCfa = Number(creditTotals?.locked_cfa || 0);
      escrowHeldCfa = Number(heldTotals?.held_cfa || 0);
    } catch {
      // Keep the summary available when escrow tables have not been migrated yet.
    }

    let chargesCfa = 0;
    try {
      const chargeTotals = await env.DB.prepare(
        'SELECT COALESCE(SUM(amount_cfa), 0) AS charges_cfa FROM wallet_charges WHERE account_id = ?'
      ).bind(session.account_id).first();
      chargesCfa = Number(chargeTotals?.charges_cfa || 0);
    } catch {
      // Keep summary available when wallet_charges has not been migrated yet.
    }

    const balanceCfa = Math.max(
      0,
      confirmedTopupsCfa + escrowCreditsCfa + receivedTransfersCfa - sentTransfersCfa - withdrawnCfa - escrowHeldCfa - chargesCfa
    );

    const roommateAccessExpiresAt = await getRoommateAccessExpiry(env, session.account_id);

    return json({
      walletId: session.wallet_id,
      roommateAccessExpiresAt,
      confirmedTopupsCfa,
      confirmedTopupCount: Number(totals?.confirmed_topup_count || 0),
      receivedTransfersCfa,
      sentTransfersCfa,
      withdrawnCfa,
      chargesCfa,
      withdrawnTodayCfa,
      escrowCreditsCfa,
      escrowLockedCfa,
      escrowHeldCfa,
      balanceCfa,
      payouts,
      ledger: (rows?.results || []).map((row) => ({
        id: row.id,
        type: 'TOPUP',
        provider: row.provider,
        reference: row.provider_reference,
        amountCfa: Number(row.amount_cfa),
        createdAt: row.created_at
      })),
      transfers
    });
  } catch {
    return json({ error: 'Wallet ledger is temporarily unavailable.' }, 503);
  }
}
