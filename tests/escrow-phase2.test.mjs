import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as submitProof } from '../functions/api/escrow/proof.js';
import { onRequestPost as requestChanges } from '../functions/api/escrow/request-changes.js';
import { onRequestPost as openDispute } from '../functions/api/escrow/dispute.js';
import { sweepAutoEscrow } from '../functions/api/escrow/_shared.js';

const TOKEN = 'test-session-token';

function makeDb({ accountId = 'account-worker', appUserId = 'usr_worker', contract = null, latestProof = null, candidates = [] } = {}) {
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
              account_id: accountId,
              app_user_id: appUserId,
              wallet_id: 'WLT-1',
              email: 'user@example.test',
              profile_json: JSON.stringify({ id: appUserId, displayName: 'User' })
            };
          }
          if (sql.includes('FROM escrow_proofs')) return latestProof;
          if (sql.includes('FROM escrow_contracts')) return contract;
          return null;
        },
        async all() {
          if (sql.includes('proof_kind')) return { results: candidates };
          if (sql.includes('FROM push_subscriptions')) return { results: [] };
          return { results: [] };
        },
        async run() {
          executed.push({ sql, values: this.values });
          return { success: true, meta: { changes: 1 } };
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

const contractRow = {
  id: 'esc-1',
  client_account_id: 'account-client',
  client_app_user_id: 'usr_client',
  worker_account_id: 'account-worker',
  worker_app_user_id: 'usr_worker',
  title: 'Fix my laptop',
  plan: 'full_hold',
  total_cfa: 10000,
  released_cfa: 0,
  status: 'active'
};

test('delivery proof can only be submitted by the provider', async () => {
  const workerDb = makeDb({ contract: contractRow });
  const ok = await submitProof({
    request: post('/api/escrow/proof', { contractId: 'esc-1', note: 'Done', mediaUrls: ['https://example.test/proof.jpg'] }),
    env: { DB: workerDb }
  });
  assert.equal(ok.status, 201);
  assert.ok(workerDb.executed.some(({ sql }) => sql.includes('INSERT INTO escrow_proofs')));

  const clientDb = makeDb({ accountId: 'account-client', appUserId: 'usr_client', contract: contractRow });
  const denied = await submitProof({
    request: post('/api/escrow/proof', { contractId: 'esc-1', note: 'Done', mediaUrls: [] }),
    env: { DB: clientDb }
  });
  assert.equal(denied.status, 403);
});

test('change requests require an existing delivery proof', async () => {
  const noProofDb = makeDb({ accountId: 'account-client', appUserId: 'usr_client', contract: contractRow, latestProof: null });
  const blocked = await requestChanges({
    request: post('/api/escrow/request-changes', { contractId: 'esc-1', note: 'Please fix colours' }),
    env: { DB: noProofDb }
  });
  assert.equal(blocked.status, 409);

  const proofDb = makeDb({
    accountId: 'account-client',
    appUserId: 'usr_client',
    contract: contractRow,
    latestProof: { kind: 'delivery' }
  });
  const ok = await requestChanges({
    request: post('/api/escrow/request-changes', { contractId: 'esc-1', note: 'Please fix colours' }),
    env: { DB: proofDb }
  });
  assert.equal(ok.status, 200);
});

test('sweep auto-releases a contract 72h after delivery proof', async () => {
  const old = new Date(Date.now() - 73 * 60 * 60 * 1000).toISOString();
  const db = makeDb({
    candidates: [{
      ...contractRow,
      created_at: old,
      proof_kind: 'delivery',
      proof_at: old
    }]
  });
  await sweepAutoEscrow({ DB: db });
  assert.ok(db.executed.some(({ sql }) => sql.includes("status = 'released'")));
  assert.ok(db.executed.some(({ sql }) => sql.includes('INSERT INTO escrow_credits')));
});

test('sweep does not auto-release fresh proofs or changes-requested contracts', async () => {
  const fresh = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const db = makeDb({
    candidates: [
      { ...contractRow, created_at: fresh, proof_kind: 'delivery', proof_at: fresh },
      { ...contractRow, id: 'esc-2', created_at: fresh, proof_kind: 'changes_requested', proof_at: fresh }
    ]
  });
  await sweepAutoEscrow({ DB: db });
  assert.equal(db.executed.filter(({ sql }) => sql.includes("status = 'released'")).length, 0);
});

test('only the client who created the escrow can open a dispute', async () => {
  const workerDb = makeDb({ contract: contractRow });
  const workerAttempt = await openDispute({
    request: post('/api/escrow/dispute', { contractId: 'esc-1', reason: 'Not delivered' }),
    env: { DB: workerDb }
  });
  assert.equal(workerAttempt.status, 403);

  const clientDb = makeDb({ accountId: 'account-client', appUserId: 'usr_client', contract: contractRow });
  const clientAttempt = await openDispute({
    request: post('/api/escrow/dispute', { contractId: 'esc-1', reason: 'Not delivered' }),
    env: { DB: clientDb }
  });
  assert.equal(clientAttempt.status, 201);
});
