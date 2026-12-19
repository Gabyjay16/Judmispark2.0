import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost } from '../functions/api/fapshi/payout/index.js';
import { onRequestGet as payoutStatusGet } from '../functions/api/fapshi/payout/status/[payoutId].js';
import {
  fapshiPayoutEnabled,
  normalizePayoutMedium,
  normalizePayoutPhone,
  payoutFeeCfa
} from '../functions/api/fapshi/_shared.js';

const TOKEN = 'test-session-token';
const ACCOUNT_ID = 'account-owner';
const APP_USER_ID = 'app-user-owner';
const PAYOUT_ID = '123e4567-e89b-42d3-a456-426614174000';
const REQUEST_ID = '223e4567-e89b-42d3-a456-426614174000';

function sessionRow() {
  return {
    account_id: ACCOUNT_ID,
    app_user_id: APP_USER_ID,
    wallet_id: 'wallet-owner',
    email: 'owner@example.test',
    profile_json: JSON.stringify({ id: APP_USER_ID })
  };
}

function makeEnv(overrides = {}) {
  return {
    FAPSHI_PAYOUT_API_USER: 'payout-user',
    FAPSHI_PAYOUT_API_KEY: 'payout-key',
    FAPSHI_PAYOUTS_ENABLED: 'true',
    ...overrides
  };
}

function makeRequest(payload) {
  return new Request('https://judmispark.example/api/fapshi/payout', {
    method: 'POST',
    headers: {
      Origin: 'https://judmispark.example',
      'Content-Type': 'application/json',
      Cookie: `__Host-judmi_wallet_session=${TOKEN}`
    },
    body: JSON.stringify(payload)
  });
}

test('payout helpers gate on dedicated credentials and normalise inputs', () => {
  const env = makeEnv();
  assert.equal(fapshiPayoutEnabled(env), true);
  assert.equal(fapshiPayoutEnabled({ ...env, FAPSHI_PAYOUTS_ENABLED: 'false' }), false);
  assert.equal(fapshiPayoutEnabled({ ...env, FAPSHI_PAYOUT_API_KEY: '' }), false);

  assert.equal(normalizePayoutPhone('671234567'), '671234567');
  assert.equal(normalizePayoutPhone('+237 671 234 567'), '671234567');
  assert.equal(normalizePayoutPhone('00237671234567'), '671234567');
  assert.equal(normalizePayoutPhone('12345'), null);

  assert.equal(normalizePayoutMedium('MTN'), null);
  assert.equal(normalizePayoutMedium('mobile money'), 'mobile money');
  assert.equal(normalizePayoutMedium('ORANGE MONEY'), 'orange money');

  assert.equal(payoutFeeCfa(1000), 50);
  assert.equal(payoutFeeCfa(550), 28);
});

test('payout rejects anonymous callers before touching the provider', async () => {
  const originalFetch = globalThis.fetch;
  let fetchCalled = false;
  globalThis.fetch = async () => {
    fetchCalled = true;
    throw new Error('Provider must not be called');
  };
  try {
    const response = await onRequestPost({
      request: makeRequest({ amountCfa: 1000, requestId: REQUEST_ID, phone: '671234567' }),
      env: { ...makeEnv(), DB: { prepare() { return { bind() { return this; }, async first() { return null; }, async run() { return {}; } }; } } }
    });
    assert.equal(response.status, 401);
    assert.equal(fetchCalled, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('payout holds D1 funds and sends the net amount to Fapshi', async () => {
  const executed = [];
  let insertChanges = 1;
  const env = {
    ...makeEnv(),
    DB: {
      prepare(sql) {
        return {
          values: [],
          bind(...values) { this.values = values; return this; },
          async first() {
            if (sql.includes('FROM wallet_sessions')) return sessionRow();
            if (sql.includes('SELECT attempts')) return { attempts: 1 };
            if (sql.includes('FROM payout_float')) return { balance_cfa: 100000 };
            if (sql.includes('FROM fapshi_payouts') && sql.includes('client_request_id = ?')) return null;
            return null;
          },
          async run() {
            executed.push({ sql, values: this.values });
            if (sql.includes('INSERT INTO fapshi_payouts')) return { meta: { changes: insertChanges } };
            return { meta: { changes: 1 } };
          }
        };
      }
    }
  };

  const originalFetch = globalThis.fetch;
  let providerBody = null;
  globalThis.fetch = async (url, options) => {
    const u = String(url);
    if (u.endsWith('/balance')) {
      return { ok: true, async json() { return { service: 'payout', balance: 100000, currency: 'XAF' }; } };
    }
    assert.match(u, /sandbox\.fapshi\.com\/payout$/);
    assert.equal(options.method, 'POST');
    providerBody = JSON.parse(options.body);
    return {
      ok: true,
      async json() { return { message: 'Payout accepted', transId: 'payout-trans-1' }; }
    };
  };
  try {
    const response = await onRequestPost({
      request: makeRequest({
        amountCfa: 1000,
        requestId: REQUEST_ID,
        phone: '671234567',
        medium: 'mobile money',
        recipientName: 'Test User'
      }),
      env
    });
    const body = await response.json();

    assert.equal(response.status, 201);
    assert.equal(body.status, 'PENDING');
    assert.equal(body.grossCfa, 1000);
    assert.equal(body.feeCfa, 50);
    assert.equal(body.netCfa, 950);
    assert.equal(providerBody.amount, 950);
    assert.equal(providerBody.phone, '671234567');
    assert.equal(providerBody.medium, 'mobile money');
    assert.match(providerBody.externalId, /^JPW_[0-9a-f]{32}$/);

    assert.ok(executed.some(({ sql }) => sql.includes('INSERT INTO fapshi_payouts')));
    assert.ok(!executed.some(({ sql }) => sql.includes('INSERT INTO wallet_ledger')));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('payout refuses to create a request when the confirmed balance is insufficient', async () => {
  const env = {
    ...makeEnv(),
    DB: {
      prepare(sql) {
        return {
          values: [],
          bind(...values) { this.values = values; return this; },
          async first() {
            if (sql.includes('FROM wallet_sessions')) return sessionRow();
            if (sql.includes('SELECT attempts')) return { attempts: 1 };
            return null;
          },
          async run() {
            if (sql.includes('INSERT INTO fapshi_payouts')) return { meta: { changes: 0 } };
            return { meta: { changes: 1 } };
          }
        };
      }
    }
  };

  const originalFetch = globalThis.fetch;
  let fetchCalled = false;
  globalThis.fetch = async () => {
    fetchCalled = true;
    throw new Error('Provider must not be called');
  };
  try {
    const response = await onRequestPost({
      request: makeRequest({ amountCfa: 1000, requestId: REQUEST_ID, phone: '671234567' }),
      env
    });
    const body = await response.json();
    assert.equal(response.status, 400);
    assert.match(body.error, /insufficient confirmed wallet balance/i);
    assert.equal(fetchCalled, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('payout retries with the same request reference are idempotent', async () => {
  const existing = {
    id: PAYOUT_ID,
    trans_id: 'payout-trans-1',
    amount_cfa: 1000,
    fee_cfa: 50,
    net_cfa: 950,
    phone: '671234567',
    medium: 'mobile money',
    recipient_name: 'Test User',
    status: 'PENDING',
    created_at: '2026-12-07T10:00:00.000Z'
  };
  const env = {
    ...makeEnv(),
    DB: {
      prepare(sql) {
        return {
          bind() { return this; },
          async first() {
            if (sql.includes('FROM wallet_sessions')) return sessionRow();
            if (sql.includes('FROM fapshi_payouts') && sql.includes('client_request_id = ?')) return existing;
            return null;
          },
          async run() { return { meta: { changes: 1 } }; }
        };
      }
    }
  };

  const originalFetch = globalThis.fetch;
  let fetchCalled = false;
  globalThis.fetch = async () => {
    fetchCalled = true;
    throw new Error('Provider must not be called');
  };
  try {
    const response = await onRequestPost({
      request: makeRequest({ amountCfa: 1000, requestId: REQUEST_ID, phone: '671234567' }),
      env
    });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.alreadyProcessed, true);
    assert.equal(body.payoutId, PAYOUT_ID);
    assert.equal(fetchCalled, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('payout status reconciles SUCCESSFUL from the provider transaction list', async () => {
  let payout = {
    id: PAYOUT_ID,
    account_id: ACCOUNT_ID,
    external_id: 'JPW_123e4567e89b42d3a456426614174000',
    trans_id: 'payout-trans-1',
    amount_cfa: 1000,
    fee_cfa: 50,
    net_cfa: 950,
    phone: '671234567',
    medium: 'mobile money',
    recipient_name: null,
    status: 'PENDING',
    financial_trans_id: null,
    last_status_check_ms: null,
    created_at: '2026-12-07T10:00:00.000Z',
    confirmed_at: null,
    failed_at: null
  };

  const env = {
    ...makeEnv(),
    DB: {
      prepare(sql) {
        return {
          values: [],
          bind(...values) { this.values = values; return this; },
          async first() {
            if (sql.includes('FROM wallet_sessions')) return sessionRow();
            if (sql.includes('FROM fapshi_payouts WHERE id = ?')) return payout;
            return null;
          },
          async run() {
            if (sql.includes('SET last_status_check_ms')) return { meta: { changes: 1 } };
            if (sql.includes("SET trans_id = ?, status = 'SUCCESSFUL'")) {
              payout = {
                ...payout,
                trans_id: 'payout-trans-1',
                status: 'SUCCESSFUL',
                financial_trans_id: 'financial-1',
                confirmed_at: '2026-12-07T10:01:00.000Z'
              };
            }
            return { meta: { changes: 1 } };
          }
        };
      }
    }
  };

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    assert.match(String(url), new RegExp(`/transaction/${PAYOUT_ID}$`));
    assert.equal(options.method, 'GET');
    return {
      ok: true,
      async json() {
        return [{
          transId: 'payout-trans-1',
          externalId: payout.external_id,
          amount: 950,
          status: 'SUCCESSFUL',
          transType: 'Payout',
          financialTransId: 'financial-1'
        }];
      }
    };
  };
  try {
    const response = await payoutStatusGet({
      request: new Request(`https://judmispark.example/api/fapshi/payout/status/${PAYOUT_ID}`, {
        headers: { Cookie: `__Host-judmi_wallet_session=${TOKEN}` }
      }),
      env,
      params: { payoutId: PAYOUT_ID }
    });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.status, 'SUCCESSFUL');
    assert.equal(body.netCfa, 950);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
