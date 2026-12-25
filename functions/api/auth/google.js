import {
  MAX_PASSWORD_ITERATIONS,
  checkRateLimit,
  createWalletSession,
  hashPassword,
  isSameOrigin,
  json,
  randomSalt,
  readJson
} from '../wallet/auth/_shared.js';
import { profileForStorage } from '../wallet/auth/register.js';
import { isAcceptedProfilePicture } from '../wallet/auth/_shared.js';
import { creditReferralForNewMember } from '../referrals/_shared.js';
import { sendWelcomeMessageToNewUser } from './_welcome.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);

function safeGooglePicture(value) {
  if (typeof value !== 'string' || value.length > 2048) return '';
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return '';
    if (!(url.hostname === 'googleusercontent.com' || url.hostname.endsWith('.googleusercontent.com'))) return '';
    return url.toString();
  } catch {
    return '';
  }
}

async function verifyCredential(credential, clientId) {
  if (typeof credential !== 'string' || credential.length < 10 || credential.length > 8192) return null;
  let response;
  try {
    response = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`,
      { method: 'GET', headers: { Accept: 'application/json' } }
    );
  } catch {
    return null;
  }
  if (!response.ok) return null;

  const data = await response.json().catch(() => null);
  if (!data || data.aud !== clientId) return null;
  if (!ISSUERS.has(data.iss)) return null;
  if (data.email_verified !== 'true' && data.email_verified !== true) return null;
  if (!Number.isFinite(Number(data.exp)) || Number(data.exp) <= Math.floor(Date.now() / 1000)) return null;

  const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
  if (!email || email.length > 254 || !EMAIL_PATTERN.test(email)) return null;
  const sub = typeof data.sub === 'string' ? data.sub.slice(0, 200) : '';
  if (!sub) return null;

  const name = typeof data.name === 'string' ? data.name.trim().slice(0, 120) : '';
  const given = name.split(/\s+/)[0] || email.split('@')[0];
  const displayName = (given || 'Member').replace(/[^\p{L}\p{N}._ -]/gu, '').trim().slice(0, 80) || 'Member';
  return {
    email,
    sub,
    displayName,
    fullName: name || displayName,
    picture: safeGooglePicture(data.picture)
  };
}

function sessionReply(session, user, isNewUser) {
  return {
    authenticated: true,
    session: {
      appUserId: session.appUserId,
      walletId: session.walletId,
      email: session.publicEmail
    },
    user,
    isNewUser
  };
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  if (!env.GOOGLE_CLIENT_ID) {
    return json({ error: 'Google sign-in is not configured yet.' }, 503);
  }

  const parsed = await readJson(request, 16_384);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const body = parsed.value || {};
  const identity = await verifyCredential(body.credential, env.GOOGLE_CLIENT_ID);
  if (!identity) return json({ error: 'Google sign-in could not be verified. Please try again.' }, 401);

  try {
    if (!(await checkRateLimit(env, request, `google:${identity.email}`, 5, 900))) {
      return json({ error: 'Too many Google sign-in attempts. Please try again in 15 minutes.' }, 429);
    }

    const existing = await env.DB.prepare(
      `SELECT account_id, app_user_id, wallet_id, email, profile_json
         FROM wallet_auth_users WHERE lower(email) = ? LIMIT 1`
    ).bind(identity.email).first();

    if (existing) {
      let profile = null;
      try {
        profile = JSON.parse(existing.profile_json || '{}');
      } catch {
        profile = null;
      }
      if (!profile || typeof profile !== 'object') profile = {};
      profile.id = existing.app_user_id;
      profile.email = existing.email;
      profile.registrationTier = profile.registrationTier === 'full' ? 'full' : 'simple';
      if (!profile.googleSub) profile.googleSub = identity.sub;
      // Google accounts must finish onboarding with an uploaded photo + town.
      // Accounts that already satisfy this never see the gate again.
      if (profile.profileCompleted !== true) {
        const ready = isAcceptedProfilePicture(profile.profilePicture) &&
          typeof profile.town === 'string' && profile.town.trim().length > 0;
        profile.profileCompleted = ready;
      }

      await env.DB.prepare(
        'UPDATE wallet_auth_users SET profile_json = ?, updated_at = ? WHERE account_id = ?'
      ).bind(JSON.stringify(profile), new Date().toISOString(), existing.account_id).run();

      const cookie = await createWalletSession(request, env, existing.account_id);
      const reply = sessionReply(
        { appUserId: existing.app_user_id, walletId: existing.wallet_id, publicEmail: existing.email },
        profile,
        false
      );
      reply.needsProfileCompletion = profile.profileCompleted !== true;
      return json(reply, 200, { 'Set-Cookie': cookie });
    }

    const accountId = crypto.randomUUID();
    const appUserId = `usr_${crypto.randomUUID()}`;
    const walletId = `WLT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const salt = randomSalt();
    // Google accounts authenticate with their Google identity; the password is
    // an unreachable random value so this account can never be password-logged-in.
    const passwordHash = await hashPassword(
      `${crypto.randomUUID()}${crypto.randomUUID()}`,
      salt,
      MAX_PASSWORD_ITERATIONS
    );
    const now = new Date().toISOString();
    const profile = profileForStorage(
      {
        displayName: identity.displayName,
        fullName: identity.fullName,
        email: identity.email,
        preferredLanguage: body.language === 'fr' ? 'fr' : 'en',
        profilePicture: '',
        photos: [],
        nationality: 'Cameroon',
        countryCode: 'CM',
        currency: 'XAF',
        town: '',
        bio: body.language === 'fr' ? 'Nouveau membre sur la plateforme.' : 'New community member.',
        interests: ['Networking', 'Travel'],
        relationshipIntention: 'Networking',
        relationshipIntentions: ['Networking'],
        registrationTier: 'simple'
      },
      { appUserId, walletId, publicEmail: identity.email, phoneDisplay: '' }
    );
    const referralCode = String(body.referralCode || '').trim().toUpperCase();
    if (/^[A-Z0-9_-]{3,24}$/.test(referralCode)) profile.referralCode = referralCode;
    profile.googleSub = identity.sub;
    profile.profileCompleted = false;

    const inserted = await env.DB.prepare(
      `INSERT INTO wallet_auth_users
       (account_id, app_user_id, wallet_id, email, password_salt, password_hash,
        password_iterations, created_at, updated_at, profile_json, phone_number, username)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      accountId,
      appUserId,
      walletId,
      identity.email,
      salt,
      passwordHash,
      MAX_PASSWORD_ITERATIONS,
      now,
      now,
      JSON.stringify(profile),
      null,
      profile.username
    ).run();
    if (!inserted.success) return json({ error: 'Unable to create your account.' }, 503);

    await creditReferralForNewMember(
      env, body.referralCode, appUserId, profile.displayName
    ).catch(() => undefined);
    await sendWelcomeMessageToNewUser(env, appUserId, profile.preferredLanguage).catch(() => undefined);

    const cookie = await createWalletSession(request, env, accountId);
    return json(
      {
        ...sessionReply({ appUserId, walletId, publicEmail: identity.email }, profile, true),
        needsProfileCompletion: true
      },
      201,
      { 'Set-Cookie': cookie }
    );
  } catch (error) {
    const message = String(error?.message || '').toLowerCase();
    if (message.includes('unique') || message.includes('constraint')) {
      return json({ error: 'An account already exists with this email. Try signing in instead.' }, 409);
    }
    return json({ error: 'Google sign-in is temporarily unavailable.' }, 503);
  }
}
