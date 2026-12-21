import { getWalletSession, isSameOrigin, isAcceptedProfilePicture, json, readJson } from '../wallet/auth/_shared.js';

const RELATIONSHIP_INTENTIONS = new Set([
  'Relationship', 'Marriage', 'Friendship', 'Casual social connection',
  'Networking', 'Just meeting people'
]);
const GENDERS = new Set(['male', 'female', 'non-binary', 'other']);
const PREFERENCES = new Set(['everyone', 'women', 'men']);

function cleanText(value, max = 500) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function safeHttpsUrl(value) {
  const raw = cleanText(value, 2048);
  if (!raw) return '';
  if (/^\/api\/media\/[A-Za-z0-9_-]{1,200}(?:\?.*)?$/.test(raw)) return raw;
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' ? url.toString() : '';
  } catch {
    return '';
  }
}

function cleanProfileVideo(video) {
  const url = safeHttpsUrl(video?.url);
  if (!url) return null;
  return {
    id: crypto.randomUUID(),
    url,
    duration: Math.min(60, Math.max(0, Number(video?.duration) || 0)),
    title: cleanText(video?.title, 100),
    thumbnail: safeHttpsUrl(video?.thumbnail),
    createdAt: new Date().toISOString()
  };
}

function calculateAge(dateOfBirth) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) return 0;
  const date = new Date(`${dateOfBirth}T00:00:00Z`);
  if (!Number.isFinite(date.getTime())) return 0;
  const now = new Date();
  let age = now.getUTCFullYear() - date.getUTCFullYear();
  if (now.getUTCMonth() < date.getUTCMonth() ||
      (now.getUTCMonth() === date.getUTCMonth() && now.getUTCDate() < date.getUTCDate())) age -= 1;
  return age >= 13 && age <= 120 ? age : 0;
}

export async function onRequestPut({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin updates are not allowed.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to update your profile.' }, 401);

  const parsed = await readJson(request, 32_768);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const body = parsed.value || {};
  const input = body.profile && typeof body.profile === 'object' && !Array.isArray(body.profile)
    ? body.profile
    : null;
  if (!input) return json({ error: 'Profile details are required.' }, 400);

  const oldProfile = session.user;
  const fullName = cleanText(input.fullName, 120);
  const displayName = cleanText(input.displayName, 80);
  const username = cleanText(input.username, 24).toLowerCase().replace(/^@/, '');
  const phoneDisplay = cleanText(input.phoneNumber ?? oldProfile.phoneNumber, 40);
  const phoneNumber = phoneDisplay.replace(/\D/g, '').slice(0, 20);
  const dateOfBirth = /^\d{4}-\d{2}-\d{2}$/.test(cleanText(input.dateOfBirth, 10))
    ? cleanText(input.dateOfBirth, 10)
    : '';

  if (fullName.length < 2 || !displayName) return json({ error: 'Enter your name and display name.' }, 400);
  if (!/^[a-z0-9_]{3,24}$/.test(username)) return json({ error: 'Choose a valid username (3–24 letters, numbers, or underscores).' }, 400);
  if (phoneDisplay && phoneNumber.length < 6) return json({ error: 'Enter a valid phone number.' }, 400);

  const photos = Array.isArray(input.photos)
    ? input.photos.map(safeHttpsUrl).filter(Boolean).slice(0, 7)
    : (Array.isArray(oldProfile.photos) ? oldProfile.photos : []);
  const interests = Array.isArray(input.interests)
    ? input.interests.map((value) => cleanText(value, 40)).filter(Boolean).slice(0, 6)
    : (Array.isArray(oldProfile.interests) ? oldProfile.interests : []);
  const intentions = Array.isArray(input.relationshipIntentions)
    ? input.relationshipIntentions.filter((value) => RELATIONSHIP_INTENTIONS.has(value)).slice(0, 2)
    : (Array.isArray(oldProfile.relationshipIntentions) ? oldProfile.relationshipIntentions : []);
  const videos = Array.isArray(input.videos)
    ? input.videos.slice(0, 2).map(cleanProfileVideo).filter(Boolean)
    : (Array.isArray(oldProfile.videos) ? oldProfile.videos : []);

  const registrationVoiceUrl =
    safeHttpsUrl(input.registrationVoiceUrl) || oldProfile.registrationVoiceUrl || '';

  const profile = {
    ...oldProfile,
    fullName,
    displayName,
    username,
    phoneNumber: phoneDisplay,
    dateOfBirth,
    age: calculateAge(dateOfBirth),
    gender: GENDERS.has(input.gender) ? input.gender : oldProfile.gender,
    genderPreference: PREFERENCES.has(input.genderPreference) ? input.genderPreference : oldProfile.genderPreference,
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
    // Full registration requires a saved voice recording AND a real uploaded
    // photo. A stock/Google/default avatar can never grant the full tier, and
    // an existing full user whose picture is a default is downgraded here too.
    registrationTier:
      isAcceptedProfilePicture(input.profilePicture) &&
      (oldProfile.registrationTier === 'full' ||
        (input.registrationTier === 'full' && Boolean(registrationVoiceUrl)))
        ? 'full'
        : 'simple',
    registrationVoiceUrl,
    registrationVoiceDuration: Math.min(
      60,
      Math.max(0, Number(input.registrationVoiceDuration) || Number(oldProfile.registrationVoiceDuration) || 0)
    ),
    registrationVoiceDate: new Date().toISOString(),
    hasSeenDiscoverHints: input.hasSeenDiscoverHints === true ? true : oldProfile.hasSeenDiscoverHints
  };

  const now = new Date().toISOString();
  try {
    await env.DB.prepare(
      `UPDATE wallet_auth_users
          SET profile_json = ?, username = ?, phone_number = ?, updated_at = ?
        WHERE account_id = ?`
    ).bind(JSON.stringify(profile), username, phoneNumber || null, now, session.account_id).run();
    return json({ authenticated: true, user: profile });
  } catch (error) {
    const message = String(error?.message || '').toLowerCase();
    if (message.includes('unique') || message.includes('constraint')) {
      return json({ error: 'That username or phone number is already in use.' }, 409);
    }
    return json({ error: 'Profile update is temporarily unavailable.' }, 503);
  }
}
