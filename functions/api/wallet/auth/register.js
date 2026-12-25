import {
  MAX_PASSWORD_ITERATIONS,
  checkRateLimit,
  createWalletSession,
  hashPassword,
  isSameOrigin,
  isAcceptedProfilePicture,
  json,
  randomSalt,
  readJson,
  sha256Hex
} from './_shared.js';
import { creditReferralForNewMember } from '../../referrals/_shared.js';
import { sendWelcomeMessageToNewUser } from '../../auth/_welcome.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_ITERATIONS = MAX_PASSWORD_ITERATIONS;
const MAX_BODY_BYTES = 32_768;
const RELATIONSHIP_INTENTIONS = new Set([
  'Relationship', 'Marriage', 'Friendship', 'Casual social connection',
  'Networking', 'Just meeting people'
]);
const GENDERS = new Set(['male', 'female', 'non-binary', 'other']);
const PREFERENCES = new Set(['everyone', 'women', 'men']);

function cleanText(value, max = 500) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function safeHttpsUrl(value, max = 2048) {
  const raw = cleanText(value, max);
  if (!raw) return '';
  // Media uploaded through this app is served from a private /api/media route.
  if (/^\/api\/media\/[A-Za-z0-9_-]{1,200}(?:\?.*)?$/.test(raw)) return raw;
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' ? url.toString() : '';
  } catch {
    return '';
  }
}

function parseAge(dateOfBirth) {
  const date = new Date(`${dateOfBirth}T00:00:00Z`);
  if (!Number.isFinite(date.getTime())) return 0;
  const now = new Date();
  let age = now.getUTCFullYear() - date.getUTCFullYear();
  const monthDelta = now.getUTCMonth() - date.getUTCMonth();
  if (monthDelta < 0 || (monthDelta === 0 && now.getUTCDate() < date.getUTCDate())) age -= 1;
  return age >= 13 && age <= 120 ? age : 0;
}

export function profileForStorage(input, account) {
  const displayName = cleanText(input.displayName, 80) || cleanText(input.fullName, 120) || 'Member';
  const fullName = cleanText(input.fullName, 120) || displayName;
  const baseUsername = cleanText(input.username, 24).toLowerCase().replace(/^@/, '');
  const username = /^[a-z0-9_]{3,24}$/.test(baseUsername)
    ? baseUsername
    : `member_${account.appUserId.slice(-8).replace(/-/g, '')}`;
  const dateOfBirth = /^\d{4}-\d{2}-\d{2}$/.test(cleanText(input.dateOfBirth, 10))
    ? cleanText(input.dateOfBirth, 10)
    : '';
  const intentions = Array.isArray(input.relationshipIntentions)
    ? input.relationshipIntentions.filter((value) => RELATIONSHIP_INTENTIONS.has(value)).slice(0, 2)
    : [];
  const interests = Array.isArray(input.interests)
    ? input.interests.map((value) => cleanText(value, 40)).filter(Boolean).slice(0, 6)
    : [];
  const photos = Array.isArray(input.photos)
    ? input.photos.map((value) => safeHttpsUrl(value)).filter(Boolean).slice(0, 7)
    : [];
  const videos = Array.isArray(input.videos)
    ? input.videos.slice(0, 2).map((video) => ({
        id: crypto.randomUUID(),
        url: safeHttpsUrl(video?.url),
        duration: Math.min(60, Math.max(0, Number(video?.duration) || 0)),
        title: cleanText(video?.title, 100),
        thumbnail: safeHttpsUrl(video?.thumbnail),
        createdAt: new Date().toISOString()
      })).filter((video) => video.url)
    : [];
  // Full registration requires a real uploaded photo AND a saved voice note.
  // A stock/Google/empty avatar can never grant the full tier.
  const registrationTier =
    input.registrationTier === 'full' &&
    isAcceptedProfilePicture(input.profilePicture) &&
    Boolean(safeHttpsUrl(input.registrationVoiceUrl))
      ? 'full'
      : 'simple';
  const profile = {
    id: account.appUserId,
    username,
    fullName,
    displayName,
    email: account.publicEmail,
    phoneNumber: account.phoneDisplay,
    role: 'user',
    dateOfBirth,
    age: parseAge(dateOfBirth),
    gender: GENDERS.has(input.gender) ? input.gender : 'other',
    genderPreference: PREFERENCES.has(input.genderPreference) ? input.genderPreference : 'everyone',
    nationality: cleanText(input.nationality, 100),
    countryCode: cleanText(input.countryCode, 3).toUpperCase(),
    currency: cleanText(input.currency, 8).toUpperCase() || 'XAF',
    preferredLanguage: input.preferredLanguage === 'fr' ? 'fr' : 'en',
    town: cleanText(input.town, 100),
    neighborhood: cleanText(input.neighborhood, 100),
    profilePicture: safeHttpsUrl(input.profilePicture),
    photos,
    videos,
    bio: cleanText(input.bio, 1000),
    interests,
    relationshipIntention: cleanText(input.relationshipIntention, 100),
    relationshipIntentions: intentions,
    isVerified: false,
    kycStatus: 'unverified',
    status: 'active',
    registrationVoiceUrl: safeHttpsUrl(input.registrationVoiceUrl),
    registrationVoiceDuration: Math.min(60, Math.max(0, Number(input.registrationVoiceDuration) || 0)),
    registrationVoiceDate: new Date().toISOString(),
    isPremium: false,
    referralCode: `JUDMI${account.appUserId.slice(-8).replace(/-/g, '').toUpperCase()}`,
    walletId: account.walletId,
    canApproveWallets: false,
    canSendBroadcasts: false,
    discreteTalkNotifications: true,
    registrationTier,
    hasSeenDiscoverHints: false,
    lastSeenAt: new Date().toISOString(),
    createdAt: new Date().toISOString()
  };
  return profile;
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) return json({ error: 'Cross-origin request rejected.' }, 403);
  const parsed = await readJson(request, MAX_BODY_BYTES);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const body = parsed.value || {};
  const source = body.profile && typeof body.profile === 'object' && !Array.isArray(body.profile)
    ? body.profile
    : null;
  const password = typeof body.password === 'string' ? body.password : '';
  if (!source) return json({ error: 'Profile details are required.' }, 400);
  if (password.length < 10 || password.length > 128) {
    return json({ error: 'Password must be 10–128 characters.' }, 400);
  }

  const emailInput = cleanText(source.email ?? body.email, 254).toLowerCase();
  const publicEmail = emailInput && EMAIL_PATTERN.test(emailInput) ? emailInput : '';
  const phoneDisplay = cleanText(source.phoneNumber ?? body.phoneNumber, 40);
  const phoneNumber = phoneDisplay.replace(/\D/g, '').slice(0, 20);
  if (!publicEmail && phoneNumber.length < 6) {
    return json({ error: 'Enter a valid email address or phone number.' }, 400);
  }
  if (publicEmail && !EMAIL_PATTERN.test(publicEmail)) return json({ error: 'Enter a valid email address.' }, 400);
  const submittedName = cleanText(source.displayName, 80) || cleanText(source.fullName, 120);
  if (submittedName.length < 2) return json({ error: 'Enter your nickname or name.' }, 400);

  // Simple registration must include a real uploaded photo so the member can
  // appear on Discover. A stock/default/Google avatar is not accepted here.
  if (!isAcceptedProfilePicture(source.profilePicture)) {
    return json({ error: 'Upload a real profile photo to continue.' }, 400);
  }

  const failureId = crypto.randomUUID();
  let stage = 'rate_limit';
  try {
    const identity = publicEmail || phoneNumber;
    if (!(await checkRateLimit(env, request, `register:${identity}`, 5, 900))) {
      return json({ error: 'Too many registration attempts. Please try again in 15 minutes.' }, 429);
    }

    const internalEmail = publicEmail || `phone-${await sha256Hex(phoneNumber)}@phone.judmi.invalid`;
    stage = 'password_hash';
    const salt = randomSalt();
    const passwordHash = await hashPassword(password, salt, PASSWORD_ITERATIONS);
    const accountId = crypto.randomUUID();
    const appUserId = `usr_${crypto.randomUUID()}`;
    const walletId = `WLT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const now = new Date().toISOString();
    stage = 'profile_build';
    const profile = profileForStorage(source, {
      appUserId,
      walletId,
      publicEmail,
      phoneDisplay
    });
    stage = 'account_insert';
    const inserted = await env.DB.prepare(
      `INSERT INTO wallet_auth_users
       (account_id, app_user_id, wallet_id, email, password_salt, password_hash,
        password_iterations, created_at, updated_at, profile_json, phone_number, username)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      accountId,
      appUserId,
      walletId,
      internalEmail,
      salt,
      passwordHash,
      PASSWORD_ITERATIONS,
      now,
      now,
      JSON.stringify(profile),
      phoneNumber || null,
      profile.username
    ).run();
    if (!inserted.success) return json({ error: 'Unable to create your account.' }, 503);

    // Credit the referrer 150 CFA in their separate referral balance.
    await creditReferralForNewMember(
      env, source.referralCode ?? body.referralCode, appUserId, submittedName
    ).catch(() => undefined);
    await sendWelcomeMessageToNewUser(env, appUserId, profile.preferredLanguage).catch(() => undefined);

    stage = 'session_insert';
    const cookie = await createWalletSession(request, env, accountId);
    return json({
      authenticated: true,
      session: { appUserId, walletId, email: publicEmail },
      user: profile
    }, 201, { 'Set-Cookie': cookie });
  } catch (error) {
    const message = String(error?.message || '').toLowerCase();
    if (message.includes('unique') || message.includes('constraint')) {
      return json({ error: 'An account already exists with this email, phone number, or username.' }, 409);
    }
    const safeMessage = String(error?.message || 'Unknown error')
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
      .replace(/\b\+?\d[\d ()-]{5,}\d\b/g, '[number]')
      .slice(0, 240);
    console.error('[wallet-registration-failure]', { failureId, stage, name: error?.name || 'Error', message: safeMessage });
    return json({ error: 'Registration is temporarily unavailable.', reference: failureId }, 503);
  }
}
