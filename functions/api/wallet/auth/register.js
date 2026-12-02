import {
  checkRateLimit,
  createWalletSession,
  hashPassword,
  isSameOrigin,
  json,
  randomSalt,
  readJson
} from './_shared.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ID_PATTERN = /^[A-Za-z0-9_-]{3,100}$/;
const PASSWORD_ITERATIONS = 310_000;

export async function onRequestPost({ request, env }) {
  if (!isSameOrigin(request)) return json({ error: 'Cross-origin request rejected.' }, 403);
  const parsed = await readJson(request);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const body = parsed.value || {};
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const appUserId = typeof body.appUserId === 'string' ? body.appUserId : '';
  const walletId = typeof body.walletId === 'string' ? body.walletId : '';

  if (!EMAIL_PATTERN.test(email) || email.length > 254) return json({ error: 'Enter a valid email address.' }, 400);
  if (password.length < 10 || password.length > 128) return json({ error: 'Wallet password must be 10–128 characters.' }, 400);
  if (!ID_PATTERN.test(appUserId) || !ID_PATTERN.test(walletId)) return json({ error: 'Unable to link this wallet to the current account.' }, 400);

  try {
    if (!(await checkRateLimit(env, request, `register:${email}`, 5, 900))) {
      return json({ error: 'Too many wallet account attempts. Please try again in 15 minutes.' }, 429);
    }
    const salt = randomSalt();
    const passwordHash = await hashPassword(password, salt, PASSWORD_ITERATIONS);
    const accountId = crypto.randomUUID();
    const now = new Date().toISOString();
    const inserted = await env.DB.prepare(
      `INSERT INTO wallet_auth_users
       (account_id, app_user_id, wallet_id, email, password_salt, password_hash, password_iterations, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(accountId, appUserId, walletId, email, salt, passwordHash, PASSWORD_ITERATIONS, now, now).run();

    if (!inserted.success) return json({ error: 'Unable to create wallet account.' }, 503);
    const cookie = await createWalletSession(request, env, accountId);
    return json({
      authenticated: true,
      session: { appUserId, walletId, email }
    }, 201, { 'Set-Cookie': cookie });
  } catch (error) {
    const message = String(error?.message || '').toLowerCase();
    if (message.includes('unique') || message.includes('constraint')) {
      return json({ error: 'A wallet account already exists for this email or profile. Sign in instead, or use the wallet account already linked to this profile.' }, 409);
    }
    return json({ error: 'Wallet account registration is temporarily unavailable.' }, 503);
  }
}
