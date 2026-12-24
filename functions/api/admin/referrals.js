import { getWalletSession, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';
import { REFERRAL_MIN_WITHDRAW_CFA, isReferralProgramEnabled } from '../referrals/_shared.js';

function isAdmin(session) {
  return session?.user?.role === 'admin' || session?.user?.canApproveWallets === true;
}

export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session || !isAdmin(session)) return json({ error: 'Admin access required.' }, 403);
  try {
    const [enabled, earningRows, payoutRows, usersRows] = await Promise.all([
      isReferralProgramEnabled(env),
      env.DB.prepare(
        `SELECT referrer_account_id AS account_id, referrer_app_user_id AS app_user_id,
                COUNT(*) AS referral_count, COALESCE(SUM(amount_cfa), 0) AS earned_cfa
           FROM referral_earnings GROUP BY referrer_account_id`
      ).all(),
      env.DB.prepare(
        `SELECT account_id, COALESCE(SUM(amount_cfa), 0) AS paid_cfa
           FROM fapshi_payouts
          WHERE source = 'referral' AND status NOT IN ('FAILED', 'CREATE_FAILED')
          GROUP BY account_id`
      ).all(),
      env.DB.prepare('SELECT account_id, app_user_id, profile_json FROM wallet_auth_users').all()
    ]);
    const profiles = new Map((usersRows.results || []).map((u) => [u.account_id, u]));
    const paidByAccount = new Map((payoutRows.results || []).map((p) => [p.account_id, Number(p.paid_cfa || 0)]));
    let totalEarningsCfa = 0;
    let totalPaidCfa = 0;
    let qualifiedUsers = 0;
    let qualifiedTotalCfa = 0;
    const users = (earningRows.results || []).map((row) => {
      const earned = Number(row.earned_cfa || 0);
      const paid = paidByAccount.get(row.account_id) || 0;
      const available = Math.max(0, earned - paid);
      const u = profiles.get(row.account_id);
      let profile = {};
      try { profile = JSON.parse(u?.profile_json || '{}') || {}; } catch { profile = {}; }
      const qualified = available >= REFERRAL_MIN_WITHDRAW_CFA;
      totalEarningsCfa += earned;
      totalPaidCfa += paid;
      if (qualified) { qualifiedUsers += 1; qualifiedTotalCfa += available; }
      return {
        appUserId: row.app_user_id,
        name: profile.displayName || profile.fullName || '',
        referralCount: Number(row.referral_count || 0),
        earnedCfa: earned,
        paidCfa: paid,
        availableCfa: available,
        qualified,
        fullRegistration: profile.registrationTier === 'full',
        kycApproved: profile.kycStatus === 'approved'
      };
    }).sort((a, b) => b.availableCfa - a.availableCfa);

    return json({
      enabled,
      rewardCfa: 150,
      minWithdrawCfa: REFERRAL_MIN_WITHDRAW_CFA,
      totalEarningsCfa,
      totalPaidCfa,
      totalPendingCfa: Math.max(0, totalEarningsCfa - totalPaidCfa),
      qualifiedUsers,
      qualifiedTotalCfa,
      users
    });
  } catch {
    return json({ error: 'Referral statistics are temporarily unavailable.' }, 503);
  }
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session || !isAdmin(session)) return json({ error: 'Admin access required.' }, 403);
  const parsed = await readJson(request, 8_192);
  if (parsed.error) return json({ error: parsed.error }, 400);
  if (typeof parsed.value?.enabled !== 'boolean') {
    return json({ error: 'Specify enabled as true or false.' }, 400);
  }
  try {
    await env.DB.prepare(
      `INSERT INTO admin_settings (key, value, updated_at)
       VALUES ('referral_program_enabled', ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    ).bind(String(parsed.value.enabled), new Date().toISOString()).run();
    return json({ ok: true, enabled: parsed.value.enabled });
  } catch {
    return json({ error: 'Could not update the referral program setting.' }, 503);
  }
}
