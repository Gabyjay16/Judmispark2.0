import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestGet } from '../functions/api/wallet/summary.js';

const ACCOUNT_ID = 'account-a';
const APP_USER_ID = 'user-a';
const TOKEN = 'test-session-token';

test('wallet summary derives confirmed top-up credits from D1 for the authenticated account only', async () => {
  const binds = [];
  const env = {
    DB: {
      prepare(sql) {
        return {
          sql,
          values: [],
          bind(...values) { this.values = values; binds.push({ sql, values }); return this; },
          async first() {
            if (sql.includes('FROM wallet_sessions')) {
              return {
                account_id: ACCOUNT_ID,
                app_user_id: APP_USER_ID,
                wallet_id: 'wallet-a',
                email: 'a@example.test',
                profile_json: JSON.stringify({ id: APP_USER_ID })
              };
            }
            if (sql.includes('confirmed_topups_cfa')) return { confirmed_topups_cfa: 550, confirmed_topup_count: 1 };
            return null;
          },
          async all() {
            return { results: [{ id: 'ledger-a', provider: 'FAPSHI', provider_reference: 'trans-a', amount_cfa: 550, created_at: '2026-12-05T00:00:00.000Z' }] };
          }
        };
      }
    }
  };
  const response = await onRequestGet({
    request: new Request('https://judmispark.example/api/wallet/summary', {
      headers: { Cookie: `__Host-judmi_wallet_session=${TOKEN}` }
    }),
    env
  });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.walletId, 'wallet-a');
  assert.equal(body.confirmedTopupsCfa, 550);
  assert.equal(body.confirmedTopupCount, 1);
  assert.equal(body.ledger[0].amountCfa, 550);
  const accountQueries = binds.filter(({ sql }) => sql.includes('FROM wallet_ledger'));
  assert.equal(accountQueries.length, 2);
  assert.ok(accountQueries.every(({ values }) => values[0] === ACCOUNT_ID));
});

test('wallet summary rejects requests without an authenticated D1 session', async () => {
  const response = await onRequestGet({
    request: new Request('https://judmispark.example/api/wallet/summary'),
    env: { DB: { prepare() { throw new Error('DB should not be queried without a session cookie'); } } }
  });
  assert.equal(response.status, 401);
});
