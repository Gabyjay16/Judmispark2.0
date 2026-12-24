import { notifyUser } from '../push/_webpush.js';

export const REFERRAL_REWARD_CFA = 150;
export const REFERRAL_MIN_WITHDRAW_CFA = 5000;

export async function isReferralProgramEnabled(env) {
  try {
    const row = await env.DB.prepare(
      "SELECT value FROM admin_settings WHERE key = 'referral_program_enabled' LIMIT 1"
    ).first();
    return !row || String(row.value) !== 'false';
  } catch {
    return true; // enabled by default
  }
}

export async function getReferralBalance(env, accountId) {
  const [earnings, withdrawn] = await Promise.all([
    env.DB.prepare(
      'SELECT COALESCE(SUM(amount_cfa), 0) AS total, COUNT(*) AS count FROM referral_earnings WHERE referrer_account_id = ?'
    ).bind(accountId).first(),
    env.DB.prepare(
      `SELECT COALESCE(SUM(amount_cfa), 0) AS total FROM fapshi_payouts
        WHERE account_id = ? AND source = 'referral' AND status NOT IN ('FAILED', 'CREATE_FAILED')`
    ).bind(accountId).first()
  ]);
  const earningsCfa = Number(earnings?.total || 0);
  const withdrawnCfa = Number(withdrawn?.total || 0);
  return {
    earningsCfa,
    withdrawnCfa,
    availableCfa: Math.max(0, earningsCfa - withdrawnCfa),
    referralCount: Number(earnings?.count || 0)
  };
}

// Idempotent by referred_app_user_id: a member can only ever earn 150 CFA once
// per referred account, regardless of retries.
export async function creditReferralForNewMember(env, referralCode, referredAppUserId, referredName) {
  const code = String(referralCode || '').trim().toUpperCase();
  if (!code || !referredAppUserId) return { credited: false };
  if (!(await isReferralProgramEnabled(env))) return { credited: false, disabled: true };

  const referrer = await env.DB.prepare(
    `SELECT account_id, app_user_id, profile_json
       FROM wallet_auth_users
      WHERE upper(json_extract(profile_json, '$.referralCode')) = ?
      LIMIT 1`
  ).bind(code).first();
  if (!referrer || referrer.app_user_id === referredAppUserId) return { credited: false };

  const inserted = await env.DB.prepare(
    `INSERT OR IGNORE INTO referral_earnings
     (id, referrer_account_id, referrer_app_user_id, referred_app_user_id, referral_code, amount_cfa, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    crypto.randomUUID(), referrer.account_id, referrer.app_user_id,
    referredAppUserId, code, REFERRAL_REWARD_CFA, new Date().toISOString()
  ).run();

  if (!Number(inserted?.meta?.changes || 0)) return { credited: false };

  let referrerName = 'Member';
  try { referrerName = JSON.parse(referrer.profile_json || '{}').displayName || referrerName; } catch { /* ignore */ }
  await notifyUser(env, referrer.app_user_id, {
    title: 'Referral reward',
    senderName: 'JudmiSpark',
    preview: `+${REFERRAL_REWARD_CFA} CFA! ${referredName || 'A new member'} joined with your link.`,
    body: `+${REFERRAL_REWARD_CFA} CFA! ${referredName || 'A new member'} joined with your link.`,
    fullBody: `+${REFERRAL_REWARD_CFA} CFA! ${referredName || 'A new member'} joined with your link.`,
    type: 'referral_reward',
    url: '/?tab=profile',
    tag: `referral-${referredAppUserId}`,
    dedupeKey: `referral-credit-${referredAppUserId}`
  }).catch(() => undefined);
  return { credited: true, referrerAppUserId: referrer.app_user_id };
}
