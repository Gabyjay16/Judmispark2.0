import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestGet as configGet } from '../functions/api/auth/config.js';
import { onRequestPost as googlePost } from '../functions/api/auth/google.js';
import { onRequestGet as usernameAvailable } from '../functions/api/auth/username-available.js';

const CLIENT_ID = 'test-client-id.apps.googleusercontent.com';
const TOKEN = 'fake-google-id-token';

function makeRequest(credential = TOKEN, language = 'en') {
  return new Request('https://judmispark.example/api/auth/google', {
    method: 'POST',
    headers: {
      Origin: 'https://judmispark.example',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ credential, language })
  });
}

function makeDb(existing = null) {
  const executed = [];
  return {
    prepare(sql) {
      return {
        sql,
        values: [],
        bind(...values) { this.values = values; return this; },
        async first() {
          if (sql.includes('SELECT attempts')) return { attempts: 1 };
          if (sql.includes('FROM wallet_auth_users')) return existing;
          return null;
        },
        async run() {
          executed.push({ sql, values: this.values });
          return { success: true, meta: { changes: 1 } };
        }
      };
    },
    executed
  };
}

function tokenInfo(overrides = {}) {
  return {
    aud: CLIENT_ID,
    iss: 'https://accounts.google.com',
    email_verified: 'true',
    exp: Math.floor(Date.now() / 1000) + 600,
    email: 'newuser@gmail.com',
    sub: 'google-sub-1',
    name: 'New User',
    picture: 'https://lh3.googleusercontent.com/a/photo',
    ...overrides
  };
}

function mockGoogleToken(data) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    assert.match(String(url), /oauth2\.googleapis\.com\/tokeninfo/);
    return { ok: true, async json() { return data; } };
  };
  return () => { globalThis.fetch = originalFetch; };
}

test('username availability endpoint offers alternatives when a nickname is taken', async () => {
  let calls = 0;
  const env = {
    DB: {
      prepare() {
        return {
          bind() { return this; },
          async first() {
            calls += 1;
            return calls === 1 ? { account_id: 'taken' } : null;
          }
        };
      }
    }
  };
  const response = await usernameAvailable({
    request: new Request('https://judmispark.example/api/auth/username-available?username=Sparky237'),
    env
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.available, false);
  assert.equal(body.suggestions.length, 2);
  assert.ok(body.suggestions.every((value) => value.startsWith('sparky237')));
});

test('auth config exposes the public Google client id', async () => {
  const response = await configGet({ env: { GOOGLE_CLIENT_ID: CLIENT_ID } });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).googleClientId, CLIENT_ID);
});

test('Google sign-in is unavailable without a configured client id', async () => {
  const response = await googlePost({ request: makeRequest(), env: { DB: makeDb() } });
  assert.equal(response.status, 503);
});

test('Google sign-in rejects tokens with a wrong audience or unverified email', async () => {
  for (const overrides of [{ aud: 'wrong-client' }, { email_verified: 'false' }]) {
    const restore = mockGoogleToken(tokenInfo(overrides));
    try {
      const response = await googlePost({
        request: makeRequest(),
        env: { GOOGLE_CLIENT_ID: CLIENT_ID, DB: makeDb() }
      });
      assert.equal(response.status, 401);
    } finally {
      restore();
    }
  }
});

test('Google sign-in creates a simple account and a wallet session', async () => {
  const db = makeDb(null);
  const restore = mockGoogleToken(tokenInfo());
  try {
    const response = await googlePost({
      request: makeRequest(),
      env: { GOOGLE_CLIENT_ID: CLIENT_ID, DB: db }
    });
    assert.equal(response.status, 201);
    const body = await response.json();
    assert.equal(body.authenticated, true);
    assert.equal(body.isNewUser, true);
    assert.equal(body.user.registrationTier, 'simple');
    assert.equal(body.user.email, 'newuser@gmail.com');
    assert.equal(body.user.googleSub, 'google-sub-1');
    assert.match(body.session.walletId, /^WLT-/);
    assert.match(response.headers.get('Set-Cookie') || '', /judmi_wallet_session=/);
    assert.ok(db.executed.some(({ sql }) => sql.includes('INSERT INTO wallet_auth_users')));
    assert.ok(db.executed.some(({ sql }) => sql.includes('INSERT INTO wallet_sessions')));
  } finally {
    restore();
  }
});

test('Google sign-in reuses an existing account by verified email', async () => {
  const existing = {
    account_id: 'account-existing',
    app_user_id: 'usr_existing',
    wallet_id: 'WLT-EXISTING',
    email: 'newuser@gmail.com',
    profile_json: JSON.stringify({ id: 'usr_existing', email: 'newuser@gmail.com', displayName: 'Existing', registrationTier: 'simple' })
  };
  const db = makeDb(existing);
  const restore = mockGoogleToken(tokenInfo());
  try {
    const response = await googlePost({
      request: makeRequest(),
      env: { GOOGLE_CLIENT_ID: CLIENT_ID, DB: db }
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.isNewUser, false);
    assert.equal(body.user.displayName, 'Existing');
    assert.equal(body.session.walletId, 'WLT-EXISTING');
    assert.ok(!db.executed.some(({ sql }) => sql.includes('INSERT INTO wallet_auth_users')));
  } finally {
    restore();
  }
});
