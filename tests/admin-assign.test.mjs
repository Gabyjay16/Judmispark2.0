import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost } from '../functions/api/admin/assign.js';

const TOKEN = 'test-session-token';

function makeRequest(body) {
  return new Request('https://judmispark.example/api/admin/assign', {
    method: 'POST',
    headers: {
      Origin: 'https://judmispark.example',
      'Content-Type': 'application/json',
      Cookie: `__Host-judmi_wallet_session=${TOKEN}`
    },
    body: JSON.stringify(body)
  });
}

function makeDb({ role = 'admin', target = null } = {}) {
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
              account_id: 'account-admin',
              app_user_id: 'usr_admin',
              wallet_id: 'WLT-ADMIN',
              email: 'admin@example.test',
              profile_json: JSON.stringify({ id: 'usr_admin', role })
            };
          }
          if (sql.includes('FROM wallet_auth_users')) return target;
          return null;
        },
        async all() {
          if (sql.includes('FROM push_subscriptions')) return { results: [] };
          return { results: [] };
        },
        async run() {
          executed.push({ sql, values: this.values });
          return { success: true, meta: { changes: 1 } };
        }
      };
    }
  };
}

const targetRow = {
  account_id: 'account-target',
  app_user_id: 'usr_target',
  profile_json: JSON.stringify({ id: 'usr_target', canSendBroadcasts: true })
};

test('admin service assignment requires a super admin session', async () => {
  const response = await onRequestPost({
    request: makeRequest({ userId: 'usr_target', canReviewKyc: true }),
    env: { DB: makeDb({ role: 'user', target: targetRow }) }
  });
  assert.equal(response.status, 403);
});

test('admin can assign KYC review and revoke broadcast for a user', async () => {
  const db = makeDb({ target: targetRow });
  const response = await onRequestPost({
    request: makeRequest({ userId: 'usr_target', canReviewKyc: true, canSendBroadcasts: false }),
    env: { DB: db }
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.flags.canReviewKyc, true);
  assert.equal(body.flags.canSendBroadcasts, false);
  assert.equal(body.flags.canApproveWallets, false);

  const update = db.executed.find(({ sql }) => sql.includes('UPDATE wallet_auth_users'));
  assert.ok(update);
  assert.ok(update.values.includes('$.canReviewKyc'));
  assert.ok(update.values.includes(1));
  assert.ok(update.values.includes('$.canSendBroadcasts'));
  assert.ok(update.values.includes(0));
});

test('admin assignment rejects unknown users and empty assignments', async () => {
  const missing = await onRequestPost({
    request: makeRequest({ userId: 'usr_missing', canReviewKyc: true }),
    env: { DB: makeDb({ target: null }) }
  });
  assert.equal(missing.status, 404);

  const empty = await onRequestPost({
    request: makeRequest({ userId: 'usr_target' }),
    env: { DB: makeDb({ target: targetRow }) }
  });
  assert.equal(empty.status, 400);
});
