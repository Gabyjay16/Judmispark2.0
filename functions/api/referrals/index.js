import { getWalletSession, json } from '../wallet/auth/_shared.js';
import {
  REFERRAL_MIN_WITHDRAW_CFA,
  REFERRAL_REWARD_CFA,
  getReferralBalance,
  isReferralProgramEnabled
} from './_shared.js';

export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to view your referral balance.' }, 401);
  try {
    const enabled = await isReferralProgramEnabled(env);
    const balance = await getReferralBalance(env, session.account_id);
    const profile = session.user || {};
    const code = String(profile.referralCode || '').trim().toUpperCase();
    return json({
      enabled,
      referralCode: code,
      rewardCfa: REFERRAL_REWARD_CFA,
      minWithdrawCfa: REFERRAL_MIN_WITHDRAW_CFA,
      ...balance,
      qualified: balance.availableCfa >= REFERRAL_MIN_WITHDRAW_CFA
    });
  } catch {
    return json({ error: 'Referral information is temporarily unavailable.' }, 503);
  }
}
