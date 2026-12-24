import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onRequestPost as chargePost } from '../functions/api/wallet/charges.js';
import { onRequestGet as summaryGet } from '../functions/api/wallet/summary.js';

const ACCOUNT_ID = 'account-gaby';
const APP_USER_ID = 'usr_gaby';
const TOKEN = 'test-session-token';
const SESSION_ROW = {
  account_id: ACCOUNT_ID,
  app_user_id: APP_USER_ID,
  wallet_id: 'WLT-2A589EA0',
  email: 'gaby@example.test',
  profile_json: JSON.stringify({ id: APP_USER_ID })
};

function makeEnv(charges = []) {
  return {
    DB: {
      prepare(sql) {
        return {
          sql,
          values: [],
          bind(...values) { this.values = values; return this; },
          async first() {
            if (sql.includes('FROM wallet_sessions')) return SESSION_ROW;
            if (sql.includes('confirmed_topups_cfa')) return { confirmed_topups_cfa: 3060, confirmed_topup_count: 2 };
            if (sql.includes('received_cfa')) return { received_cfa: 0, sent_cfa: 1900 };
            if (sql.includes('withdrawn_cfa')) return { withdrawn_cfa: 560, withdrawn_today_cfa: 0 };
            if (sql.includes('credits_cfa')) return { credits_cfa: 0, locked_cfa: 0 };
            if (sql.includes('held_cfa')) return { held_cfa: 0 };
            if (sql.includes('charges_cfa')) {
              return { charges_cfa: charges.reduce((sum, c) => sum + c.amount_cfa, 0) };
            }
            return null;
          },
          async all() { return { results: [] }; },
          async run() { return { success: true }; }
        };
      }
    }
  };
}

function request(body) {
  return new Request('https://judmispark.example/api/wallet/charges', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `__Host-judmi_wallet_session=${TOKEN}`
    },
    body: JSON.stringify(body)
  });
}

test('in-app charges are deducted in the server summary so phone and PC converge on 75 CFA', async () => {
  // Real ledger: 560 + 2500 top-ups, -1000 -900 gifts, -560 payout = 600 CFA.
  const before = await summaryGet({ request: new Request('https://judmispark.example/api/wallet/summary', {
    headers: { Cookie: `__Host-judmi_wallet_session=${TOKEN}` }
  }), env: makeEnv([]) });
  assert.equal((await before.json()).balanceCfa, 600);

  const after = await summaryGet({ request: new Request('https://judmispark.example/api/wallet/summary', {
    headers: { Cookie: `__Host-judmi_wallet_session=${TOKEN}` }
  }), env: makeEnv([{ amount_cfa: 500 }, { amount_cfa: 25 }]) });
  const body = await after.json();
  assert.equal(body.chargesCfa, 525);
  assert.equal(body.balanceCfa, 75);
});

test('charge endpoint rejects unauthenticated, unknown, and mispriced purchases', async () => {
  const unauth = await chargePost({
    request: new Request('https://judmispark.example/api/wallet/charges', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'online_alert', amountCfa: 25, reference: 'ONLINEALERT-2026-12-20' })
    }),
    env: makeEnv()
  });
  assert.equal(unauth.status, 401);

  const unknown = await chargePost({ request: request({ kind: 'bogus', amountCfa: 25, reference: 'X-1' }), env: makeEnv() });
  assert.equal(unknown.status, 400);

  const cheap = await chargePost({ request: request({ kind: 'travel_request_access', amountCfa: 1, reference: 'TRAVACCESS-1' }), env: makeEnv() });
  assert.equal(cheap.status, 400);
});

test('charge endpoint stores fixed-price passes idempotently by reference', async () => {
  const stored = [];
  const env = {
    DB: {
      prepare(sql) {
        return {
          sql,
          values: [],
          bind(...values) { this.values = values; return this; },
          async first() {
            if (sql.includes('FROM wallet_sessions')) return SESSION_ROW;
            if (sql.includes('charges_cfa')) return { charges_cfa: stored.reduce((s, c) => s + c.amount, 0) };
            return null;
          },
          async run() {
            const [, accountId, , kind, amount, reference] = this.values;
            if (!stored.some((c) => c.accountId === accountId && c.reference === reference)) {
              stored.push({ accountId, kind, amount, reference });
            }
            return { success: true };
          }
        };
      }
    }
  };
  const first = await chargePost({
    request: request({ kind: 'travel_request_access', amountCfa: 500, reference: 'TRAVACCESS-2026-12-20' }),
    env
  });
  assert.equal(first.status, 200);
  assert.equal((await first.json()).chargesCfa, 500);

  const retry = await chargePost({
    request: request({ kind: 'travel_request_access', amountCfa: 500, reference: 'TRAVACCESS-2026-12-20' }),
    env
  });
  assert.equal(retry.status, 200);
  assert.equal((await retry.json()).chargesCfa, 500);
  assert.equal(stored.length, 1);

  const alert = await chargePost({
    request: request({ kind: 'online_alert', amountCfa: 25, reference: 'ONLINEALERT-2026-12-20' }),
    env
  });
  assert.equal(alert.status, 200);
  assert.equal((await alert.json()).chargesCfa, 525);
});

test('client never applies local mirrors on top of a loaded server balance', () => {
  const storage = readFileSync(new URL('../src/utils/storage.ts', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.ok(storage.includes('if (serverSnapshot) return Math.max(0, serverSnapshot.balanceCfa);'),
    'the server balance is returned verbatim once loaded');
  assert.ok(storage.includes('const lockedEscrowCfa = serverSnapshot ? 0 : this.calculateLockedEscrowCfa(userId);'),
    'local escrow locks are not deducted twice');
  assert.ok(storage.includes('async syncLocalWalletCharges()'),
    'legacy device-only charges are uploaded to the server');
  assert.ok(app.includes('await storage.syncLocalWalletCharges();'),
    'charges are synced before every server balance fetch');
});
