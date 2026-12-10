import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as collectionWebhook } from '../functions/api/fapshi/webhook/collection.js';
import { onRequestPost as payoutWebhook } from '../functions/api/fapshi/webhook/payout.js';

const ORDER_ID = '123e4567-e89b-42d3-a456-426614174000';
const PAYOUT_ID = '223e4567-e89b-42d3-a456-426614174000';
const EXTERNAL_ID = 'JP_abc123';
const PAYOUT_EXTERNAL_ID = 'JPW_def456';
const SECRET = 'test-wh-secret';

function makeRequest(body, secret = SECRET) {
  return new Request('https://judmispark.example/api/fapshi/webhook/collection', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(secret === null ? {} : { 'x-wh-secret': secret })
    },
    body: JSON.stringify(body)
  });
}

function makeTopupDb(topup) {
  const executed = [];
  let ledgerInserts = 0;
  const db = {
    prepare(sql) {
      return {
        sql,
        values: [],
        bind(...values) { this.values = values; return this; },
        async first() { return sql.includes('FROM fapshi_topups') ? topup : null; },
        async run() {
          executed.push({ sql, values: this.values });
          if (sql.includes("status = 'REVIEW_REQUIRED'")) topup.status = 'REVIEW_REQUIRED';
          return { meta: { changes: 1 } };
        }
      };
    },
    async batch(statements) {
      for (const statement of statements) {
        executed.push({ sql: statement.sql, values: statement.values });
        if (statement.sql.includes('INSERT OR IGNORE INTO wallet_ledger')) ledgerInserts += 1;
        if (statement.sql.includes("status = 'SUCCESSFUL'")) topup.status = 'SUCCESSFUL';
      }
      return statements.map(() => ({ meta: { changes: 1 } }));
    },
    executed,
    get ledgerInserts() { return ledgerInserts; }
  };
  return db;
}

function makePayoutDb(payout) {
  const executed = [];
  return {
    prepare(sql) {
      return {
        sql,
        values: [],
        bind(...values) { this.values = values; return this; },
        async first() { return sql.includes('FROM fapshi_payouts') ? payout : null; },
        async run() {
          executed.push({ sql, values: this.values });
          if (sql.includes("status = 'SUCCESSFUL'")) payout.status = 'SUCCESSFUL';
          return { meta: { changes: 1 } };
        }
      };
    },
    executed
  };
}

function topupRow() {
  return {
    id: ORDER_ID,
    account_id: 'account-owner',
    app_user_id: 'app-user-owner',
    wallet_id: 'wallet-owner',
    external_id: EXTERNAL_ID,
    trans_id: null,
    amount_cfa: 2500,
    sparks: 5,
    status: 'CREATED',
    medium: null,
    financial_trans_id: null
  };
}

function payoutRow() {
  return {
    id: PAYOUT_ID,
    account_id: 'account-owner',
    external_id: PAYOUT_EXTERNAL_ID,
    trans_id: 'payout-trans-1',
    amount_cfa: 1000,
    fee_cfa: 50,
    net_cfa: 950,
    status: 'PENDING',
    financial_trans_id: null
  };
}

test('webhooks require a configured and matching secret', async () => {
  const request = makeRequest({ status: 'SUCCESSFUL' });
  const noSecret = await collectionWebhook({ request, env: { DB: {} } });
  assert.equal(noSecret.status, 503);

  const bad = await collectionWebhook({
    request: makeRequest({ status: 'SUCCESSFUL' }, 'wrong-secret'),
    env: { FAPSHI_WEBHOOK_SECRET: SECRET, DB: {} }
  });
  assert.equal(bad.status, 401);

  const missing = await collectionWebhook({
    request: makeRequest({ status: 'SUCCESSFUL' }, null),
    env: { FAPSHI_WEBHOOK_SECRET: SECRET, DB: {} }
  });
  assert.equal(missing.status, 401);
});

test('collection webhook credits a verified SUCCESSFUL top-up exactly once', async () => {
  const topup = topupRow();
  const db = makeTopupDb(topup);
  const payload = {
    transId: 'topup-trans-1',
    externalId: EXTERNAL_ID,
    userId: ORDER_ID,
    amount: 2500,
    status: 'SUCCESSFUL',
    medium: 'mobile money',
    financialTransId: 'financial-1'
  };
  const env = { FAPSHI_WEBHOOK_SECRET: SECRET, DB: db };

  const first = await collectionWebhook({ request: makeRequest(payload), env });
  assert.equal(first.status, 200);
  const firstBody = await first.json();
  assert.equal(firstBody.received, true);
  assert.equal(firstBody.applied, true);
  assert.equal(firstBody.status, 'SUCCESSFUL');
  assert.equal(topup.status, 'SUCCESSFUL');
  assert.equal(db.ledgerInserts, 1);

  const second = await collectionWebhook({ request: makeRequest(payload), env });
  const secondBody = await second.json();
  assert.equal(second.status, 200);
  assert.equal(secondBody.alreadyFinal, true);
  assert.equal(db.ledgerInserts, 1);
});

test('collection webhook flags mismatched details without crediting the wallet', async () => {
  const topup = topupRow();
  const db = makeTopupDb(topup);
  const response = await collectionWebhook({
    request: makeRequest({
      transId: 'topup-trans-1',
      externalId: EXTERNAL_ID,
      userId: ORDER_ID,
      amount: 999,
      status: 'SUCCESSFUL'
    }),
    env: { FAPSHI_WEBHOOK_SECRET: SECRET, DB: db }
  });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.reviewRequired, true);
  assert.equal(topup.status, 'REVIEW_REQUIRED');
  assert.equal(db.ledgerInserts, 0);
});

test('payout webhook marks a verified SUCCESSFUL withdrawal and ignores repeats', async () => {
  const payout = payoutRow();
  const db = makePayoutDb(payout);
  const payload = {
    transId: 'payout-trans-1',
    externalId: PAYOUT_EXTERNAL_ID,
    userId: PAYOUT_ID,
    amount: 950,
    status: 'SUCCESSFUL',
    financialTransId: 'financial-2'
  };
  const env = { FAPSHI_WEBHOOK_SECRET: SECRET, DB: db };

  const response = await payoutWebhook({ request: makeRequest(payload), env });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.applied, true);
  assert.equal(body.status, 'SUCCESSFUL');
  assert.equal(payout.status, 'SUCCESSFUL');
  assert.ok(db.executed.some(({ sql }) => sql.includes('confirmed_at = COALESCE(confirmed_at, ?)')));

  const repeat = await payoutWebhook({ request: makeRequest(payload), env });
  assert.equal((await repeat.json()).alreadyFinal, true);
});

test('provider EXPIRED outcomes are stored and reported as FAILED, never expired', async () => {
  const payout = payoutRow();
  const db = makePayoutDb(payout);
  const env = { FAPSHI_WEBHOOK_SECRET: SECRET, DB: db };

  const response = await payoutWebhook({
    request: makeRequest({
      transId: 'payout-trans-1',
      externalId: PAYOUT_EXTERNAL_ID,
      userId: PAYOUT_ID,
      amount: 950,
      status: 'EXPIRED'
    }),
    env
  });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.status, 'FAILED');
  const update = db.executed.find(({ sql }) => sql.includes("status = ?") && sql.includes('failed_at'));
  assert.ok(update);
  assert.ok(update.values.includes('FAILED'));
  assert.ok(!update.values.includes('EXPIRED'));
});
