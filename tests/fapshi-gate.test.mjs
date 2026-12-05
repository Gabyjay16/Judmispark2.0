import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost } from '../functions/api/fapshi/initiate-pay.js';
import { fapshiCollectionEnabled } from '../functions/api/fapshi/_shared.js';

const TOKEN = 'test-session-token';
const USER_ID = 'app-user-owner';

function makeEnv() {
  return {
    FAPSHI_API_USER: 'test-user',
    FAPSHI_API_KEY: 'test-key',
    FAPSHI_TOPUPS_ENABLED: 'true',
    DB: {
      prepare(sql) {
        return {
          bind() { return this; },
          async first() {
            if (sql.includes('FROM wallet_sessions')) {
              return {
                account_id: 'account-owner',
                app_user_id: USER_ID,
                wallet_id: 'wallet-owner',
                email: 'owner@example.test',
                profile_json: JSON.stringify({ id: USER_ID })
              };
            }
            return null;
          },
          async run() { return { success: true }; }
        };
      }
    }
  };
}

test('Fapshi collection is enabled with credentials unless the emergency switch is explicitly false', () => {
  const env = makeEnv();
  assert.equal(fapshiCollectionEnabled(env), true);
  assert.equal(fapshiCollectionEnabled({ ...env, FAPSHI_TOPUPS_ENABLED: 'false' }), false);
  assert.equal(fapshiCollectionEnabled({ ...env, FAPSHI_API_KEY: '' }), false);
});

test('Fapshi initiation stops before provider contact when the emergency switch is off', async () => {
  const env = makeEnv();
  env.FAPSHI_TOPUPS_ENABLED = 'false';
  const request = new Request('https://judmispark.example/api/fapshi/initiate-pay', {
    method: 'POST',
    headers: {
      Origin: 'https://judmispark.example',
      'Content-Type': 'application/json',
      Cookie: `__Host-judmi_wallet_session=${TOKEN}`
    },
    body: JSON.stringify({ amount: 550, requestId: '123e4567-e89b-42d3-a456-426614174000' })
  });
  const originalFetch = globalThis.fetch;
  let fetchCalled = false;
  globalThis.fetch = async () => {
    fetchCalled = true;
    throw new Error('Fapshi must not be called while the emergency switch is off');
  };
  try {
    const response = await onRequestPost({ request, env });
    assert.equal(response.status, 503);
    assert.match((await response.json()).error, /collection is not configured or has been disabled/i);
    assert.equal(fetchCalled, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('enabled Fapshi creates a D1 checkout order but does not credit before status verification', async () => {
  const env = makeEnv();
  const executedSql = [];
  env.DB.prepare = (sql) => ({
    sql,
    bind() { return this; },
    async first() {
      if (sql.includes('FROM wallet_sessions')) {
        return {
          account_id: 'account-owner',
          app_user_id: USER_ID,
          wallet_id: 'wallet-owner',
          email: 'owner@example.test',
          profile_json: JSON.stringify({ id: USER_ID })
        };
      }
      if (sql.includes('SELECT attempts')) return { attempts: 1 };
      return null;
    },
    async run() { executedSql.push(sql); return { success: true }; }
  });
  const request = new Request('https://judmispark.example/api/fapshi/initiate-pay', {
    method: 'POST',
    headers: {
      Origin: 'https://judmispark.example',
      'Content-Type': 'application/json',
      Cookie: `__Host-judmi_wallet_session=${TOKEN}`
    },
    body: JSON.stringify({ amount: 550, requestId: '123e4567-e89b-42d3-a456-426614174000' })
  });
  const originalFetch = globalThis.fetch;
  let providerCalled = false;
  globalThis.fetch = async (url, options) => {
    providerCalled = true;
    assert.match(String(url), /sandbox\.fapshi\.com\/initiate-pay$/);
    assert.equal(options.method, 'POST');
    return {
      ok: true,
      async json() { return { transId: 'test-trans-id', link: 'https://sandbox.fapshi.com/payment/test' }; }
    };
  };
  try {
    const response = await onRequestPost({ request, env });
    const body = await response.json();
    assert.equal(response.status, 201);
    assert.equal(body.status, 'CREATED');
    assert.equal(body.amountCfa, 550);
    assert.equal(providerCalled, true);
    assert.ok(executedSql.some((sql) => sql.includes('INSERT INTO fapshi_topups')));
    assert.ok(!executedSql.some((sql) => sql.includes('wallet_ledger')));
  } finally {
    globalThis.fetch = originalFetch;
  }
});
