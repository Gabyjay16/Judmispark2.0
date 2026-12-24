import { getWalletSession, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';
import {
  PAYOUT_MIN_NET_CFA,
  PAYOUT_MAX_GROSS_CFA,
  checkPayoutInitiationLimit,
  fapshiJson,
  normalizePayoutMedium,
  normalizePayoutPhone,
  payoutFeeCfa
} from '../fapshi/_shared.js';
import { dispatchFapshiPayout } from '../fapshi/_dispatch_payout.js';
import {
  REFERRAL_MIN_WITHDRAW_CFA,
  getReferralBalance,
  isReferralProgramEnabled
} from './_shared.js';

const REQUEST_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Withdraw referral earnings (separate from the main wallet) at 5000+ CFA via
// Fapshi. Full registration + approved KYC are intentionally NOT advertised
// until a member reaches 5000 CFA and tries to withdraw — only then is the
// requirement revealed in the error message.
export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return fapshiJson({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return fapshiJson({ error: 'Sign in to withdraw referral earnings.' }, 401);
  const lang = session.user?.preferredLanguage === 'fr' ? 'fr' : 'en';

  if (!(await isReferralProgramEnabled(env))) {
    return fapshiJson({
      error: lang === 'fr'
        ? 'Le programme de paiement des parrainages est arrêté.'
        : 'The referral payment program has stopped.'
    }, 403);
  }

  const parsed = await readJson(request, 16_384);
  if (parsed.error) return fapshiJson({ error: parsed.error }, 400);
  const body = parsed.value || {};
  const grossCfa = Number(body.amountCfa);
  const requestId = typeof body.requestId === 'string' ? body.requestId.trim() : '';
  const phone = normalizePayoutPhone(body.phone);
  const medium = normalizePayoutMedium(body.medium);
  const recipientName = typeof body.recipientName === 'string' ? body.recipientName.trim().slice(0, 120) : '';

  const balance = await getReferralBalance(env, session.account_id).catch(() => null);
  if (!balance) return fapshiJson({ error: 'Referral earnings are temporarily unavailable.' }, 503);
  if (balance.availableCfa < REFERRAL_MIN_WITHDRAW_CFA) {
    return fapshiJson({
      error: lang === 'fr'
        ? `Vous devez atteindre au moins ${REFERRAL_MIN_WITHDRAW_CFA.toLocaleString()} CFA de parrainages pour retirer.`
        : `You need at least ${REFERRAL_MIN_WITHDRAW_CFA.toLocaleString()} CFA in referral earnings to withdraw.`,
      availableCfa: balance.availableCfa
    }, 400);
  }

  // Hidden requirement — only revealed once they have 5000+ and try to withdraw.
  const missing = [];
  if (session.user?.registrationTier !== 'full') missing.push(lang === 'fr' ? 'une inscription complète' : 'full registration');
  if (session.user?.kycStatus !== 'approved') missing.push(lang === 'fr' ? 'la vérification KYC approuvée' : 'approved KYC verification');
  if (missing.length) {
    return fapshiJson({
      error: lang === 'fr'
        ? `Pour retirer vos gains de parrainage, vous devez d'abord compléter : ${missing.join(' et ')}.`
        : `To withdraw your referral earnings, you must first complete: ${missing.join(' and ')}.`,
      eligibilityRequired: true
    }, 403);
  }

  if (!Number.isSafeInteger(grossCfa) || grossCfa < REFERRAL_MIN_WITHDRAW_CFA || grossCfa > Math.min(PAYOUT_MAX_GROSS_CFA, balance.availableCfa)) {
    return fapshiJson({
      error: `Withdrawal amount must be between ${REFERRAL_MIN_WITHDRAW_CFA.toLocaleString()} and ${Math.min(PAYOUT_MAX_GROSS_CFA, balance.availableCfa).toLocaleString()} CFA.`
    }, 400);
  }
  if (!REQUEST_ID_PATTERN.test(requestId)) return fapshiJson({ error: 'Invalid withdrawal request reference.' }, 400);
  if (!phone) return fapshiJson({ error: 'Enter a valid Cameroon mobile money number.' }, 400);
  if (body.medium !== undefined && body.medium !== null && body.medium !== '' && !medium) {
    return fapshiJson({ error: 'Unsupported mobile money network.' }, 400);
  }
  const feeCfa = payoutFeeCfa(grossCfa);
  const netCfa = grossCfa - feeCfa;
  if (netCfa < PAYOUT_MIN_NET_CFA) return fapshiJson({ error: `The amount after the 5% fee must be at least ${PAYOUT_MIN_NET_CFA} CFA.` }, 400);

  try {
    const existing = await env.DB.prepare(
      `SELECT id, trans_id, amount_cfa, fee_cfa, net_cfa, phone, medium, recipient_name, status, created_at
         FROM fapshi_payouts WHERE account_id = ? AND client_request_id = ? LIMIT 1`
    ).bind(session.account_id, requestId).first();
    if (existing) {
      if (Number(existing.amount_cfa) !== grossCfa) return fapshiJson({ error: 'This request is already tied to a different amount.' }, 409);
      return fapshiJson({ payoutId: existing.id, status: existing.status, alreadyProcessed: true });
    }
    if (!(await checkPayoutInitiationLimit(env, request, session.account_id))) {
      return fapshiJson({ error: 'Too many withdrawal attempts. Wait 15 minutes before trying again.' }, 429, { 'Retry-After': '900' });
    }

    const payoutId = crypto.randomUUID();
    const externalId = `JPR_${payoutId.replace(/-/g, '')}`;
    const now = new Date().toISOString();
    const inserted = await env.DB.prepare(
      `INSERT INTO fapshi_payouts (
         id, account_id, app_user_id, wallet_id, client_request_id, external_id,
         amount_cfa, fee_cfa, net_cfa, phone, medium, recipient_name, status,
         created_at, updated_at, source
       )
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CREATING', ?, ?, 'referral'
       WHERE (
         COALESCE((SELECT SUM(amount_cfa) FROM referral_earnings WHERE referrer_account_id = ?), 0)
         - COALESCE((SELECT SUM(amount_cfa) FROM fapshi_payouts
                      WHERE account_id = ? AND source = 'referral'
                        AND status NOT IN ('FAILED', 'CREATE_FAILED')), 0)
       ) >= ?`
    ).bind(
      payoutId, session.account_id, session.app_user_id, session.wallet_id,
      requestId, externalId, grossCfa, feeCfa, netCfa, phone, medium,
      recipientName || null, now, now,
      session.account_id, session.account_id, grossCfa
    ).run();

    if (!Number(inserted?.meta?.changes || 0)) {
      return fapshiJson({ error: 'Insufficient referral balance for this withdrawal.' }, 400);
    }
    return await dispatchFapshiPayout(env, {
      payoutId, externalId, accountId: session.account_id,
      grossCfa, feeCfa, netCfa, phone, medium, recipientName, lang
    });
  } catch {
    return fapshiJson({ error: 'Unable to save or create the referral withdrawal.' }, 503);
  }
}
