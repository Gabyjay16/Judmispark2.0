import { getWalletSession, json } from '../wallet/auth/_shared.js';

const PUBLIC_PROFILE_FIELDS = [
  'username', 'displayName', 'fullName', 'walletId', 'age', 'gender', 'countryCode', 'town',
  'profilePicture', 'photos', 'videos', 'bio', 'interests',
  'relationshipIntention', 'relationshipIntentions', 'isPremium', 'status',
  'lastSeenAt', 'registrationTier', 'kycStatus'
];

function publicProfile(appUserId, walletId, rawProfile) {
  let profile;
  try {
    profile = JSON.parse(rawProfile || '{}');
  } catch {
    return null;
  }
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) return null;
  if (profile.status && profile.status !== 'active') return null;

  const safe = { id: appUserId, walletId: walletId || '', role: 'user' };
  for (const field of PUBLIC_PROFILE_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(profile, field)) safe[field] = profile[field];
  }
  if (!safe.walletId && walletId) safe.walletId = walletId;
  safe.status = 'active';
  return safe;
}

export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to browse member profiles.' }, 401);

  try {
    const result = await env.DB.prepare(
      `SELECT app_user_id, wallet_id, profile_json
         FROM wallet_auth_users
        ORDER BY created_at DESC
        LIMIT 500`
    ).all();
    const profiles = (result.results || [])
      .map((row) => publicProfile(row.app_user_id, row.wallet_id, row.profile_json))
      .filter(Boolean);
    return json({ profiles });
  } catch {
    return json({ error: 'Profiles are temporarily unavailable.' }, 503);
  }
}
