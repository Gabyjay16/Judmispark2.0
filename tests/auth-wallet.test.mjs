import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as register } from '../functions/api/wallet/auth/register.js';
import { onRequestPost as login } from '../functions/api/wallet/auth/login.js';
import { onRequestGet as sessionGet } from '../functions/api/wallet/auth/session.js';
import { onRequestPut as updateProfile } from '../functions/api/auth/profile.js';

class MemoryD1 {
  constructor({ failRegistrationInsert = false } = {}) {
    this.account = null;
    this.sessions = new Map();
    this.failRegistrationInsert = failRegistrationInsert;
  }

  prepare(sql) {
    const db = this;
    return {
      values: [],
      bind(...values) { this.values = values; return this; },
      async run() {
        const values = this.values;
        if (sql.includes('INSERT INTO wallet_auth_users')) {
          if (db.failRegistrationInsert) throw new Error('Database insert failed for secret@example.test');
          db.account = {
            account_id: values[0], app_user_id: values[1], wallet_id: values[2], email: values[3],
            password_salt: values[4], password_hash: values[5], password_iterations: values[6],
            created_at: values[7], updated_at: values[8], profile_json: values[9],
            phone_number: values[10], username: values[11]
          };
        } else if (sql.includes('INSERT INTO wallet_sessions')) {
          db.sessions.set(values[0], { account_id: values[1], expires_at: values[3] });
        } else if (sql.includes('UPDATE wallet_auth_users')) {
          if (db.account && db.account.account_id === values[4]) {
            db.account.profile_json = values[0];
            db.account.username = values[1];
            db.account.phone_number = values[2];
            db.account.updated_at = values[3];
          }
        }
        return { success: true, meta: { changes: 1 } };
      },
      async first() {
        const values = this.values;
        if (sql.includes('SELECT attempts FROM wallet_auth_rate_limits')) return { attempts: 1 };
        if (sql.includes('FROM wallet_auth_users WHERE email')) {
          return db.account?.email.toLowerCase() === String(values[0]).toLowerCase() ? db.account : null;
        }
        if (sql.includes('FROM wallet_auth_users WHERE phone_number')) {
          return db.account?.phone_number === values[0] ? db.account : null;
        }
        if (sql.includes('FROM wallet_sessions')) {
          const active = db.sessions.get(values[0]);
          if (!active || active.expires_at <= values[1] || !db.account) return null;
          return {
            account_id: db.account.account_id,
            app_user_id: db.account.app_user_id,
            wallet_id: db.account.wallet_id,
            email: db.account.email,
            profile_json: db.account.profile_json
          };
        }
        return null;
      }
    };
  }
}

function requestJson(path, payload, { method = 'POST', cookie = '' } = {}) {
  const headers = {
    Origin: 'https://judmispark.example',
    'Content-Type': 'application/json'
  };
  if (cookie) headers.Cookie = cookie;
  return new Request(`https://judmispark.example${path}`, { method, headers, body: JSON.stringify(payload) });
}

function cookieFrom(response) {
  return (response.headers.get('Set-Cookie') || '').split(';')[0];
}

test('registration creates an authenticated account with an automatic wallet identity; email/password can re-authenticate', async () => {
  const env = { DB: new MemoryD1() };
  const registration = await register({
    request: requestJson('/api/wallet/auth/register', {
      password: 'SafePassphrase2026',
      profile: {
        email: 'gaby@example.test',
        fullName: 'Gaby Jay',
        displayName: 'Gaby',
        username: 'gaby_jay',
        registrationTier: 'simple',
        preferredLanguage: 'en',
        profilePicture: 'https://example.test/photo.jpg',
        photos: ['https://example.test/photo.jpg']
      }
    }),
    env
  });
  assert.equal(registration.status, 201);
  const created = await registration.json();
  assert.equal(created.authenticated, true);
  assert.ok(created.session.walletId);
  assert.equal(created.user.walletId, created.session.walletId);
  assert.equal(created.user.role, 'user');
  assert.equal(created.user.isPremium, false);
  assert.equal(env.DB.account.password_iterations, 100_000);
  assert.ok(cookieFrom(registration).startsWith('__Host-judmi_wallet_session='));

  const loginResponse = await login({
    request: requestJson('/api/wallet/auth/login', { identifier: 'GABY@example.test', password: 'SafePassphrase2026' }),
    env
  });
  assert.equal(loginResponse.status, 200);
  const loggedIn = await loginResponse.json();
  assert.equal(loggedIn.authenticated, true);
  assert.equal(loggedIn.session.walletId, created.session.walletId);

  const sessionResponse = await sessionGet({
    request: new Request('https://judmispark.example/api/auth/session', { headers: { Cookie: cookieFrom(loginResponse) } }),
    env
  });
  const recovered = await sessionResponse.json();
  assert.equal(recovered.authenticated, true);
  assert.equal(recovered.user.walletId, created.session.walletId);
});

test('login uses a supported dummy hash and fails closed for stored iteration counts above the Worker limit', async () => {
  const env = { DB: new MemoryD1() };
  const unknown = await login({
    request: requestJson('/api/auth/login', { identifier: 'missing@example.test', password: 'SafePassphrase2026' }),
    env
  });
  assert.equal(unknown.status, 401);

  const registration = await register({
    request: requestJson('/api/auth/register', {
      password: 'SafePassphrase2026',
      profile: {
        email: 'over-limit@example.test',
        fullName: 'Over Limit',
        profilePicture: 'https://example.test/photo.jpg',
        photos: ['https://example.test/photo.jpg']
      }
    }),
    env
  });
  assert.equal(registration.status, 201);
  env.DB.account.password_iterations = 310_000;
  const unsupported = await login({
    request: requestJson('/api/auth/login', { identifier: 'over-limit@example.test', password: 'SafePassphrase2026' }),
    env
  });
  assert.equal(unsupported.status, 401);
});

test('registration backend errors return a support reference and log a scrubbed failure stage', async () => {
  const email = 'secret@example.test';
  const env = { DB: new MemoryD1({ failRegistrationInsert: true }) };
  const originalConsoleError = console.error;
  const logged = [];
  console.error = (...args) => logged.push(args);
  let response;
  try {
    response = await register({
      request: requestJson('/api/auth/register', {
        password: 'SafePassphrase2026',
        profile: {
          email,
          fullName: 'Diagnostic Member',
          profilePicture: 'https://example.test/photo.jpg',
          photos: ['https://example.test/photo.jpg']
        }
      }),
      env
    });
  } finally {
    console.error = originalConsoleError;
  }
  const body = await response.json();
  assert.equal(response.status, 503);
  assert.equal(body.error, 'Registration is temporarily unavailable.');
  assert.match(body.reference, /^[0-9a-f-]{36}$/i);
  assert.equal(body.failureStage, undefined);
  assert.equal(body.failureKind, undefined);
  assert.equal(body.failureOperation, undefined);
  assert.equal(logged.length, 1);
  assert.equal(logged[0][1].stage, 'account_insert');
  assert.ok(!JSON.stringify(logged).includes(email));
});

test('profile updates cannot self-assign admin, wallet-approval, or premium access', async () => {
  const env = { DB: new MemoryD1() };
  const registerResponse = await register({
    request: requestJson('/api/wallet/auth/register', {
      password: 'SafePassphrase2026',
      profile: {
        email: 'member@example.test', fullName: 'Member One', displayName: 'Member', username: 'member_one', registrationTier: 'simple',
        profilePicture: 'https://example.test/photo.jpg',
        photos: ['https://example.test/photo.jpg']
      }
    }),
    env
  });
  const cookie = cookieFrom(registerResponse);
  const body = await registerResponse.json();
  const result = await updateProfile({
    request: requestJson('/api/auth/profile', {
      profile: {
        ...body.user,
        fullName: 'Member Updated',
        displayName: 'Member Updated',
        username: 'member_updated',
        role: 'admin',
        canApproveWallets: true,
        canSendBroadcasts: true,
        isPremium: true,
        registrationTier: 'full'
      }
    }, { method: 'PUT', cookie }),
    env
  });
  assert.equal(result.status, 200);
  const updated = await result.json();
  assert.equal(updated.user.role, 'user');
  assert.equal(updated.user.canApproveWallets, false);
  assert.equal(updated.user.canSendBroadcasts, false);
  assert.equal(updated.user.isPremium, false);
  assert.equal(updated.user.registrationTier, 'simple');
  assert.equal(updated.user.walletId, body.user.walletId);
});

test('simple registration requires a real uploaded profile photo', async () => {
  const env = { DB: new MemoryD1() };
  const noPhoto = await register({
    request: requestJson('/api/wallet/auth/register', {
      password: 'SafePassphrase2026',
      profile: {
        email: 'nophoto@example.test',
        displayName: 'NoPhoto',
        registrationTier: 'simple',
        preferredLanguage: 'en'
      }
    }),
    env
  });
  assert.equal(noPhoto.status, 400);
  const body = await noPhoto.json();
  assert.match(String(body.error || ''), /photo/i);
});

test('simple registration accepts nickname-only displayName without requiring separate full name', async () => {
  const env = { DB: new MemoryD1() };
  const registration = await register({
    request: requestJson('/api/wallet/auth/register', {
      password: 'SafePassphrase2026',
      profile: {
        email: 'sparky@example.test',
        displayName: 'Sparky 237',
        registrationTier: 'simple',
        preferredLanguage: 'en',
        profilePicture: 'https://example.test/photo.jpg',
        photos: ['https://example.test/photo.jpg']
      }
    }),
    env
  });
  assert.equal(registration.status, 201);
  const created = await registration.json();
  assert.equal(created.user.displayName, 'Sparky 237');
  assert.equal(created.user.fullName, 'Sparky 237');
});
