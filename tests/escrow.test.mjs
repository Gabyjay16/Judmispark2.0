import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as createEscrow } from '../functions/api/escrow/create.js';
import { onRequestPost as releaseEscrow } from '../functions/api/escrow/release.js';
import { onRequestPost as cancelEscrow } from '../functions/api/escrow/cancel.js';

const TOKEN = 'test-session-token';
const REQUEST_ID = '123e4567-e89b-42d3-a456-426614174001';
const RELEASE_REQUEST_ID = '123e4567-e89b-42d3-a456-426614174002';

function makeDb({ contract = null, insertChanges = 1, updateChanges = 1 } = {}) {
  const executed = [];
  return {
    executed,
    prepare(sql) {
      return {
        sql,
        values: [],
        bind(...values) { this.values = values; return this; },
        async first() {
          if (sql.includes('FROM wallet_sessions')) {
            return {
              account_id: 'account-client',
              app_user_id: 'usr_client',
              wallet_id: 'WLT-CLIENT',
              email: 'client@example.test',
              profile_json: JSON.stringify({ id: 'usr_client', displayName: 'Client' })
            };
          }
          if (sql.includes('FROM wallet_auth_users')) {
            return { account_id: 'account-worker', app_user_id: 'usr_worker', wallet_id: 'WLT-WORKER' };
          }
          if (sql.includes('FROM escrow_releases')) return null;
          if (sql.includes('FROM escrow_contracts')) return contract;
          return null;
        },
        async all() {
          if (sql.includes('FROM push_subscriptions')) return { results: [] };
          return { results: [] };
        },
        async run() {
          executed.push({ sql, values: this.values });
          if (sql.includes('INSERT INTO escrow_contracts')) {
            return { success: true, meta: { changes: insertChanges } };
          }
          return { success: true, meta: { changes: updateChanges } };
        }
      };
    },
    async batch(statements) {
      for (const statement of statements) executed.push({ sql: statement.sql, values: statement.values });
      return statements.map(() => ({ success: true, meta: { changes: 1 } }));
    }
  };
}

function post(path, body) {
  return new Request(`https://judmispark.example${path}`, {
    method: 'POST',
    headers: {
      Origin: 'https://judmispark.example',
      'Content-Type': 'application/json',
      Cookie: `__Host-judmi_wallet_session=${TOKEN}`
    },
    body: JSON.stringify(body)
  });
}

test('escrow create holds funds atomically and advances 30% on split plan', async () => {
  const db = makeDb();
  const response = await createEscrow({
    request: post('/api/escrow/create', {
      workerId: 'usr_worker',
      title: 'Fix my laptop',
      amountCfa: 10000,
      plan: 'split_30_70',
      requestId: REQUEST_ID
    }),
    env: { DB: db }
  });
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.equal(body.status, 'partially_released');
  assert.equal(body.advancedCfa, 3000);
  assert.ok(db.executed.some(({ sql }) => sql.includes('INSERT INTO escrow_contracts') && sql.includes('escrow_contracts')));
  assert.ok(db.executed.some(({ sql }) => sql.includes('INSERT INTO escrow_credits')));
});

test('escrow create refuses when confirmed balance cannot cover the hold', async () => {
  const response = await createEscrow({
    request: post('/api/escrow/create', {
      workerId: 'usr_worker',
      title: 'Fix my laptop',
      amountCfa: 10000,
      plan: 'full_hold',
      requestId: REQUEST_ID
    }),
    env: { DB: makeDb({ insertChanges: 0 }) }
  });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /insufficient confirmed wallet balance/i);
});

test('escrow release credits the worker and settles the contract', async () => {
  const contract = {
    id: 'esc-1',
    client_account_id: 'account-client',
    worker_account_id: 'account-worker',
    worker_app_user_id: 'usr_worker',
    title: 'Fix my laptop',
    plan: 'split_30_70',
    total_cfa: 10000,
    released_cfa: 3000,
    status: 'partially_released'
  };
  const db = makeDb({ contract });
  const response = await releaseEscrow({
    request: post('/api/escrow/release', {
      contractId: 'esc-1',
      completeAll: true,
      requestId: RELEASE_REQUEST_ID
    }),
    env: { DB: db }
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.releasedCfa, 10000);
  assert.equal(body.status, 'released');
  assert.ok(db.executed.some(({ sql }) => sql.includes('INSERT INTO escrow_credits')));
});

test('escrow cancel is refused once funds have been released', async () => {
  const contract = {
    id: 'esc-1',
    client_account_id: 'account-client',
    worker_account_id: 'account-worker',
    worker_app_user_id: 'usr_worker',
    title: 'Fix my laptop',
    plan: 'split_30_70',
    total_cfa: 10000,
    released_cfa: 3000,
    status: 'partially_released'
  };
  const response = await cancelEscrow({
    request: post('/api/escrow/cancel', { contractId: 'esc-1' }),
    env: { DB: makeDb({ contract }) }
  });
  assert.equal(response.status, 409);
});
