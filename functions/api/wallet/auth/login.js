import {
  MAX_PASSWORD_ITERATIONS,
  checkRateLimit,
  constantTimeEqual,
  createWalletSession,
  hashPassword,
  isSameOrigin,
  json,
  randomSalt,
  readJson
} from './_shared.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DUMMY_ITERATIONS = MAX_PASSWORD_ITERATIONS;

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) return json({ error: 'Cross-origin request rejected.' }, 403);
  const parsed = await readJson(request);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const body = parsed.value || {};
  const identifier = typeof body.identifier === 'string'
    ? body.identifier.trim()
    : typeof body.email === 'string' ? body.email.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!identifier || identifier.length > 254 || password.length > 128) {
    return json({ error: 'Email/phone or password is incorrect.' }, 401);
  }

  const email = identifier.toLowerCase();
  const phone = identifier.replace(/\D/g, '');
  if ((!EMAIL_PATTERN.test(email) && phone.length < 6) || password.length < 1) {
    return json({ error: 'Email/phone or password is incorrect.' }, 401);
  }

  try {
    if (!(await checkRateLimit(env, request, `login:${EMAIL_PATTERN.test(email) ? email : phone}`, 10, 900))) {
      return json({ error: 'Too many sign-in attempts. Please try again in 15 minutes.' }, 429);
    }

    const account = EMAIL_PATTERN.test(email)
      ? await env.DB.prepare(
          `SELECT account_id, app_user_id, wallet_id, email, password_salt,
                  password_hash, password_iterations, profile_json
             FROM wallet_auth_users WHERE email = ? COLLATE NOCASE LIMIT 1`
        ).bind(email).first()
      : await env.DB.prepare(
          `SELECT account_id, app_user_id, wallet_id, email, password_salt,
                  password_hash, password_iterations, profile_json
             FROM wallet_auth_users WHERE phone_number = ? LIMIT 1`
        ).bind(phone).first();

    const salt = account?.password_salt || randomSalt();
    const storedIterations = Number(account?.password_iterations);
    const supportsStoredIterations = Number.isInteger(storedIterations) &&
      storedIterations >= 1 && storedIterations <= MAX_PASSWORD_ITERATIONS;
    const iterations = account && supportsStoredIterations ? storedIterations : DUMMY_ITERATIONS;
    const candidateHash = await hashPassword(password, salt, iterations);
    let profile = null;
    try {
      profile = account?.profile_json ? JSON.parse(account.profile_json) : null;
    } catch {
      profile = null;
    }
    if (!account || !supportsStoredIterations || !constantTimeEqual(candidateHash, account.password_hash) ||
        !profile || profile.id !== account.app_user_id) {
      return json({ error: 'Email/phone or password is incorrect.' }, 401);
    }
    if (profile.status === 'suspended' || profile.status === 'banned') {
      return json({ error: 'This account is not currently active.' }, 403);
    }

    const cookie = await createWalletSession(request, env, account.account_id);
    return json({
      authenticated: true,
      session: {
        appUserId: account.app_user_id,
        walletId: account.wallet_id,
        email: profile.email || ''
      },
      user: profile
    }, 200, { 'Set-Cookie': cookie });
  } catch {
    return json({ error: 'Sign-in is temporarily unavailable.' }, 503);
  }
}
