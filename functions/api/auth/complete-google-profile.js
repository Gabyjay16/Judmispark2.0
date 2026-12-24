import { getWalletSession, isAcceptedProfilePicture, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';

// Mandatory onboarding for Google sign-ups: a real uploaded profile photo and
// town are required before the member can enter the app or appear on Discover.
export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to complete your profile.' }, 401);

  const parsed = await readJson(request, 2_000_000);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const profilePicture = String(parsed.value?.profilePicture || '').trim();
  const town = String(parsed.value?.town || '').trim().slice(0, 100);

  if (!isAcceptedProfilePicture(profilePicture)) {
    return json({ error: 'Upload a real profile photo (no Google or stock avatar).' }, 400);
  }
  if (town.length < 2) {
    return json({ error: 'Select your town to continue.' }, 400);
  }

  try {
    const row = await env.DB.prepare('SELECT profile_json FROM wallet_auth_users WHERE account_id = ? LIMIT 1')
      .bind(session.account_id).first();
    let profile = {};
    try { profile = JSON.parse(row?.profile_json || '{}') || {}; } catch { profile = {}; }
    profile.id = session.app_user_id;
    profile.email = session.email;
    profile.profilePicture = profilePicture;
    profile.photos = Array.isArray(profile.photos) && profile.photos.length
      ? Array.from(new Set([profilePicture, ...profile.photos])).slice(0, 7)
      : [profilePicture];
    profile.town = town;
    profile.profileCompleted = true;
    profile.googleSub = profile.googleSub || '';

    await env.DB.prepare(
      'UPDATE wallet_auth_users SET profile_json = ?, updated_at = ? WHERE account_id = ?'
    ).bind(JSON.stringify(profile), new Date().toISOString(), session.account_id).run();

    return json({ ok: true, user: profile });
  } catch {
    return json({ error: 'Could not save your profile right now.' }, 503);
  }
}
