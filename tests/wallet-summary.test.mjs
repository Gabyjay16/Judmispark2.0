import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onRequestGet } from '../functions/api/wallet/summary.js';
import { onRequestPost as transferPost } from '../functions/api/wallet/transfer.js';
import { onRequestGet as topupHistoryGet } from '../functions/api/fapshi/orders/history.js';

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

test('wallet transfer debits confirmed top-ups atomically, rejects overdrafts, and supports idempotent retries', async () => {
  const users = [
    {
      account_id: ACCOUNT_ID,
      app_user_id: APP_USER_ID,
      wallet_id: 'WLT-SENDER01',
      email: 'sender@example.test',
      phone_number: '237670000001',
      username: 'sender',
      profile_json: JSON.stringify({ id: APP_USER_ID, displayName: 'Sender' })
    },
    {
      account_id: 'account-b',
      app_user_id: 'user-b',
      wallet_id: 'WLT-RECIP002',
      email: 'recip@example.test',
      phone_number: '237670000002',
      username: 'recip',
      profile_json: JSON.stringify({ id: 'user-b', displayName: 'Recipient' })
    }
  ];
  const ledgerTopups = [{ account_id: ACCOUNT_ID, amount_cfa: 2500 }];
  const transfers = [];

  const balanceFor = (accountId) => {
    const topups = ledgerTopups.filter((r) => r.account_id === accountId).reduce((s, r) => s + r.amount_cfa, 0);
    const recv = transfers.filter((t) => t.recipient_account_id === accountId).reduce((s, t) => s + t.amount_cfa, 0);
    const sent = transfers.filter((t) => t.sender_account_id === accountId).reduce((s, t) => s + t.amount_cfa, 0);
    return Math.max(0, topups + recv - sent);
  };

  const env = {
    DB: {
      prepare(sql) {
        return {
          values: [],
          bind(...values) { this.values = values; return this; },
          async first() {
            const v = this.values;
            if (sql.includes('FROM wallet_sessions')) {
              return { ...users[0] };
            }
            if (sql.includes('FROM wallet_transfers') && sql.includes('client_request_id = ?')) {
              return transfers.find((t) => t.sender_account_id === v[0] && t.client_request_id === v[1]) || null;
            }
            if (sql.includes('FROM wallet_auth_users') && sql.includes('WHERE app_user_id = ?')) {
              return users.find((u) => u.app_user_id === v[0]) || null;
            }
            if (sql.includes('FROM wallet_auth_users') && sql.includes('lower(wallet_id)')) {
              const q = String(v[1] || '').toLowerCase();
              return users.find((u) => u.wallet_id.toLowerCase() === String(v[0]).toLowerCase() || u.username.toLowerCase() === q) || null;
            }
            if (sql.includes('AS topups_cfa')) {
              return { topups_cfa: ledgerTopups.filter((r) => r.account_id === v[0]).reduce((s, r) => s + r.amount_cfa, 0) };
            }
            if (sql.includes('AS received_cfa')) {
              return {
                received_cfa: transfers.filter((t) => t.recipient_account_id === v[0]).reduce((s, t) => s + t.amount_cfa, 0),
                sent_cfa: transfers.filter((t) => t.sender_account_id === v[1]).reduce((s, t) => s + t.amount_cfa, 0)
              };
            }
            return null;
          },
          async all() {
            return { results: users };
          },
          async run() {
            const v = this.values;
            if (sql.includes('INSERT INTO wallet_transfers')) {
              const senderId = v[1];
              const amount = Number(v[8]);
              if (balanceFor(senderId) < amount) {
                return { success: true, meta: { changes: 0 } };
              }
              transfers.push({
                id: v[0],
                sender_account_id: v[1],
                sender_app_user_id: v[2],
                sender_wallet_id: v[3],
                recipient_account_id: v[4],
                recipient_app_user_id: v[5],
                recipient_wallet_id: v[6],
                kind: v[7],
                amount_cfa: amount,
                client_request_id: v[9],
                note: v[10],
                created_at: v[11]
              });
              return { success: true, meta: { changes: 1 } };
            }
            return { success: true, meta: { changes: 0 } };
          }
        };
      }
    }
  };

  const reqId = '123e4567-e89b-42d3-a456-426614174000';
  const makeReq = (payload) => new Request('https://judmispark.example/api/wallet/transfer', {
    method: 'POST',
    headers: {
      Origin: 'https://judmispark.example',
      'Content-Type': 'application/json',
      Cookie: `__Host-judmi_wallet_session=${TOKEN}`
    },
    body: JSON.stringify(payload)
  });

  // 1. Valid gift transfer of 1000 CFA from 2500 CFA balance
  const res1 = await transferPost({
    request: makeReq({ recipientQuery: '@recip', amountCfa: 1000, kind: 'GIFT', note: 'Cheers', requestId: reqId }),
    env
  });
  assert.equal(res1.status, 201);
  const body1 = await res1.json();
  assert.equal(body1.balanceCfa, 1500);
  assert.equal(body1.transfer.kind, 'GIFT');
  assert.equal(body1.transfer.amountCfa, 1000);

  // 2. Idempotent retry with same requestId does not debit twice
  const resRetry = await transferPost({
    request: makeReq({ recipientQuery: '@recip', amountCfa: 1000, kind: 'GIFT', note: 'Cheers', requestId: reqId }),
    env
  });
  assert.equal(resRetry.status, 200);
  const bodyRetry = await resRetry.json();
  assert.equal(bodyRetry.alreadyProcessed, true);
  assert.equal(bodyRetry.balanceCfa, 1500);

  // 3. Overdraft > 1500 CFA fails cleanly
  const resOverdraft = await transferPost({
    request: makeReq({ recipientQuery: '@recip', amountCfa: 2000, kind: 'TRANSFER', requestId: '123e4567-e89b-42d3-a456-426614174001' }),
    env
  });
  assert.equal(resOverdraft.status, 400);
  assert.equal(balanceFor(ACCOUNT_ID), 1500);

  // 4. Self-transfer fails
  const resSelf = await transferPost({
    request: makeReq({ recipientId: APP_USER_ID, amountCfa: 500, kind: 'TRANSFER', requestId: '123e4567-e89b-42d3-a456-426614174002' }),
    env
  });
  assert.equal(resSelf.status, 400);
});

test('top-up history endpoint returns authenticated user orders and rejects anonymous callers', async () => {
  const anon = await topupHistoryGet({
    request: new Request('https://judmispark.example/api/fapshi/orders/history'),
    env: { DB: { prepare() { throw new Error('Should not query without session'); } } }
  });
  assert.equal(anon.status, 401);

  const env = {
    DB: {
      prepare(sql) {
        return {
          bind() { return this; },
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
            return null;
          },
          async all() {
            return {
              results: [
                {
                  orderId: 'ord-1',
                  transId: 'tr-1',
                  amountCfa: 2500,
                  status: 'SUCCESSFUL',
                  medium: 'MTN',
                  link: 'https://checkout.fapshi.com/pay/tr-1',
                  createdAt: '2026-12-06T20:00:00.000Z',
                  confirmedAt: '2026-12-06T20:01:00.000Z'
                }
              ]
            };
          }
        };
      }
    }
  };
  const res = await topupHistoryGet({
    request: new Request('https://judmispark.example/api/fapshi/orders/history', {
      headers: { Cookie: `__Host-judmi_wallet_session=${TOKEN}` }
    }),
    env
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.orders.length, 1);
  assert.equal(body.orders[0].amountCfa, 2500);
  assert.equal(body.orders[0].status, 'SUCCESSFUL');
});

test('phone and PC converge on the server wallet ledger instead of local mirrors', () => {
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const storage = readFileSync(new URL('../src/utils/storage.ts', import.meta.url), 'utf8');
  assert.ok(!app.includes('if (!summary || summary.walletId !== user.walletId) return;'),
    'a stale local walletId must never discard the server summary');
  assert.ok(app.includes('storage.setCurrentUser({ ...user, walletId: summary.walletId })'),
    'the local walletId is adopted from the server instead of blocking sync');
  assert.ok(app.includes('void syncWalletBalanceFromServer(currentUser);'),
    'wallet summary is re-fetched on the periodic/focus refresh');
  assert.ok(storage.includes("tx.transactionType === 'WITHDRAWAL'"),
    'local withdrawal mirrors are deduped against the server payout ledger');
});
