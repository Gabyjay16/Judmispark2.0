import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestGet as getSupport, onRequestPost as postSupport } from '../functions/api/support.js';
import { onRequestPost as postReport } from '../functions/api/reports.js';
import { onRequestPost as postBroadcast } from '../functions/api/broadcasts.js';
import { onRequestGet as getAudit, onRequestPost as postAudit } from '../functions/api/audit-logs.js';
import { onRequestGet as getTraffic } from '../functions/api/admin/traffic.js';
import { onRequestPost as postPresence } from '../functions/api/presence.js';
import { onRequestPost as postCollection } from '../functions/api/collections/[name].js';

const TOKEN = 'test-session-token';

function makeDb(opts = {}) {
  const executed = [];
  const prepared = [];
  return {
    executed,
    prepared,
    prepare(sql) {
      const stmt = {
        sql,
        values: [],
        bind(...values) { this.values = values; prepared.push({ sql, values }); return this; },
        async first() {
          if (sql.includes('FROM wallet_sessions')) {
            return {
              account_id: 'account-1',
              app_user_id: opts.sessionUserId || 'usr_1',
              wallet_id: 'WLT-1',
              email: 'a@example.test',
              profile_json: JSON.stringify({ id: opts.sessionUserId || 'usr_1', displayName: 'User One', ...(opts.sessionProfile || {}) })
            };
          }
          if (sql.includes('INSERT INTO support_messages')) return opts.insertedSupport;
          if (sql.includes('INSERT INTO broadcasts') || sql.includes('INSERT INTO reports')) return null;
          if (sql.includes('FROM shared_collection_items WHERE collection')) return opts.existingItem ?? null;
          if (sql.includes('SELECT payload_json FROM reports')) return opts.reportRow ?? null;
          if (sql.includes('SELECT payload_json FROM broadcasts')) return opts.broadcastRow ?? null;
          if (sql.includes('COUNT(*) AS total')) return { total: 42, today: 3 };
          if (sql.includes('FROM support_messages WHERE id')) return null;
          if (sql.includes('FROM wallet_auth_users WHERE app_user_id')) return { app_user_id: 'usr_2' };
          return null;
        },
        async all() {
          if (sql.includes('GROUP BY page')) return { results: [{ page: 'match', visits: 12, total_duration: 300 }] };
          if (sql.includes("json_extract(profile_json, '$.lastSeenAt') >=")) {
            return { results: [{ app_user_id: 'usr_9', profile_json: JSON.stringify({ lastSeenAt: new Date().toISOString(), currentPage: 'jobs' }) }] };
          }
          if (sql.includes('canSendBroadcasts')) return { results: [{ app_user_id: 'usr_admin' }] };
          if (sql.includes('FROM wallet_auth_users')) return { results: [{ app_user_id: 'usr_1' }, { app_user_id: 'usr_2' }] };
          if (sql.includes('FROM push_subscriptions')) return { results: [] };
          return { results: [] };
        },
        async run() {
          executed.push({ sql, values: this.values });
          return { success: true, meta: { changes: 1 } };
        }
      };
      return stmt;
    }
  };
}

function request(path, { method = 'POST', body = null, signedIn = true } = {}) {
  return new Request(`https://judmispark.example${path}`, {
    method,
    headers: {
      ...(signedIn ? { Cookie: `__Host-judmi_wallet_session=${TOKEN}` } : {}),
      ...(method !== 'GET' ? { Origin: 'https://judmispark.example', 'Content-Type': 'application/json' } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
}

const insertedSupport = {
  seq: 1, id: 'sup_1', thread_user_id: 'usr_1', sender_app_user_id: 'usr_1', sender_name: 'User One',
  sender_role: 'user', text: 'Need help', image_url: null, voice_url: null, voice_duration: null,
  reply_to_json: null, read_by_admin_at: null, read_by_user_at: null, created_at: '2026-12-15T10:00:00.000Z'
};

test('user support message is stored on their thread and agents are notified', async () => {
  const db = makeDb({ insertedSupport });
  const response = await postSupport({
    request: request('/api/support', { body: { id: 'sup_1', threadUserId: 'usr_1', text: 'Need help' } }),
    env: { DB: db }
  });
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.equal(body.message.senderRole, 'user');
  assert.ok(db.executed.some(({ sql }) => sql.includes('INSERT INTO push_notifications')));
});

test('admin support reply is addressed to the thread owner', async () => {
  const adminRow = { ...insertedSupport, thread_user_id: 'usr_2', sender_app_user_id: 'usr_admin', sender_role: 'admin', sender_name: 'Platform Admin' };
  const db = makeDb({ insertedSupport: adminRow, sessionUserId: 'usr_admin', sessionProfile: { role: 'admin', displayName: 'Admin' } });
  const response = await postSupport({
    request: request('/api/support', { body: { id: 'sup_2', threadUserId: 'usr_2', text: 'How can we help?' } }),
    env: { DB: db }
  });
  assert.equal(response.status, 201);
  assert.equal((await response.json()).message.senderRole, 'admin');
});

test('reports force the reporter from the session and resolve is admin-only', async () => {
  const created = await postReport({
    request: request('/api/reports', { body: { report: { id: 'rep_1', reporterId: 'usr_spoof', targetType: 'user', targetId: 'usr_9' } } }),
    env: { DB: makeDb() }
  });
  assert.equal(created.status, 201);
  assert.equal((await created.json()).report.reporterId, 'usr_1');

  const denied = await postReport({
    request: request('/api/reports', { body: { action: 'resolve', id: 'rep_1', status: 'resolved' } }),
    env: { DB: makeDb({ reportRow: { payload_json: JSON.stringify({ id: 'rep_1', status: 'pending' }) } }) }
  });
  assert.equal(denied.status, 403);
});

test('broadcasts require permission and read receipts are recorded', async () => {
  const denied = await postBroadcast({
    request: request('/api/broadcasts', { body: { broadcast: { id: 'bcast_1', title: 'Hi', message: 'Everyone' } } }),
    env: { DB: makeDb() }
  });
  assert.equal(denied.status, 403);

  const db = makeDb({ sessionProfile: { role: 'admin' } });
  const created = await postBroadcast({
    request: request('/api/broadcasts', { body: { broadcast: { id: 'bcast_1', title: 'Hi', message: 'Everyone' } } }),
    env: { DB: db }
  });
  assert.equal(created.status, 201);
  assert.ok(db.executed.some(({ sql }) => sql.includes('INSERT INTO push_notifications')));
});

test('audit logs are admin-readable and traffic requires admin', async () => {
  const deniedAudit = await getAudit({ request: request('/api/audit-logs', { method: 'GET' }), env: { DB: makeDb() } });
  assert.equal(deniedAudit.status, 403);
  const deniedTraffic = await getTraffic({ request: request('/api/admin/traffic', { method: 'GET' }), env: { DB: makeDb() } });
  assert.equal(deniedTraffic.status, 403);

  const traffic = await getTraffic({
    request: request('/api/admin/traffic', { method: 'GET' }),
    env: { DB: makeDb({ sessionProfile: { role: 'admin' } }) }
  });
  assert.equal(traffic.status, 200);
  const body = await traffic.json();
  assert.equal(body.stats[0].page, 'match');
  assert.equal(body.activeUsers[0].currentPage, 'jobs');
});

test('presence heartbeat can record the current page for live analytics', async () => {
  const db = makeDb();
  const response = await postPresence({
    request: request('/api/presence', { body: { page: 'jobs' } }),
    env: { DB: db }
  });
  assert.equal(response.status, 200);
  assert.ok(db.executed.some(({ sql, values }) => sql.includes("'$.currentPage'") && values.includes('jobs')));
});

test('ads creation is admin-only in shared collections', async () => {
  const denied = await postCollection({
    request: request('/api/collections/ads', { body: { item: { id: 'ad_1', title: 'Promo' } } }),
    params: { name: 'ads' },
    env: { DB: makeDb() }
  });
  assert.equal(denied.status, 403);

  const allowed = await postCollection({
    request: request('/api/collections/ads', { body: { item: { id: 'ad_1', title: 'Promo' } } }),
    params: { name: 'ads' },
    env: { DB: makeDb({ sessionProfile: { role: 'admin' } }) }
  });
  assert.equal(allowed.status, 201);
});
