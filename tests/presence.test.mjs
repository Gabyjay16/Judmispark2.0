import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestGet, onRequestPost } from '../functions/api/presence.js';

const TOKEN = 'test-session-token';
const LAST_SEEN = '2026-12-14T10:30:00.000Z';

function makeDb() {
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
              account_id: 'account-1',
              app_user_id: 'usr_1',
              wallet_id: 'WLT-1',
              email: 'member@example.test',
              profile_json: JSON.stringify({ id: 'usr_1', displayName: 'Member' })
            };
          }
          if (sql.includes('FROM wallet_auth_users')) {
            return { profile_json: JSON.stringify({ lastSeenAt: LAST_SEEN }) };
          }
          return null;
        },
        async run() {
          executed.push({ sql, values: this.values });
          return { success: true, meta: { changes: 1 } };
        }
      };
    }
  };
}

test('presence requires sign-in', async () => {
  const response = await onRequestGet({
    request: new Request('https://judmispark.example/api/presence?userId=usr_1'),
    env: { DB: makeDb() }
  });
  assert.equal(response.status, 401);
});

test('presence returns the exact server last-seen time for a user', async () => {
  const response = await onRequestGet({
    request: new Request('https://judmispark.example/api/presence?userId=usr_1', {
      headers: { Cookie: `__Host-judmi_wallet_session=${TOKEN}` }
    }),
    env: { DB: makeDb() }
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.lastSeenAt, LAST_SEEN);
  assert.equal(body.isOnline, false);
});

test('presence heartbeat stamps the signed-in user lastSeenAt', async () => {
  const db = makeDb();
  const response = await onRequestPost({
    request: new Request('https://judmispark.example/api/presence', {
      method: 'POST',
      headers: {
        Origin: 'https://judmispark.example',
        'Content-Type': 'application/json',
        Cookie: `__Host-judmi_wallet_session=${TOKEN}`
      },
      body: '{}'
    }),
    env: { DB: db }
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.ok(Math.abs(Date.now() - new Date(body.lastSeenAt).getTime()) < 10_000);
  assert.ok(db.executed.some(({ sql }) => sql.includes("json_set") && sql.includes("'$.lastSeenAt'")));
});
