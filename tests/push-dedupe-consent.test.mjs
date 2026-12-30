import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  getPushPreferences,
  isPushAllowedByPreferences,
  onRequestGet as prefsGet,
  onRequestPost as prefsPost
} from '../functions/api/push/preferences.js';
import { notifyUser } from '../functions/api/push/_webpush.js';

const APP_USER = 'usr_prefs';
const SESSION = { account_id: 'acc_prefs', app_user_id: APP_USER, wallet_id: 'WLT-P', email: 'p@example.test', profile_json: JSON.stringify({ id: APP_USER }) };

function makeEnv(savedPrefs = null, dedupeRows = []) {
  const writes = [];
  return {
    writes,
    DB: {
      prepare(sql) {
        return {
          sql,
          values: [],
          bind(...values) { this.values = values; return this; },
          async first() {
            if (sql.includes('FROM wallet_sessions')) return SESSION;
            if (sql.includes('FROM push_preferences')) return savedPrefs;
            if (sql.includes('FROM push_subscriptions')) return null;
            if (sql.includes('FROM push_notifications') && sql.includes('tag = ?') && !sql.includes('read_at IS NULL')) {
              return dedupeRows.find((r) => r.tag === this.values[1]) || null;
            }
            return null;
          },
          async all() {
            if (sql.includes('FROM push_subscriptions')) return { results: [] };
            return { results: [] };
          },
          async run() { writes.push({ sql, values: this.values }); return { success: true }; }
        };
      }
    }
  };
}

function request(body) {
  return new Request('https://judmispark.example/api/push/preferences', {
    method: body ? 'POST' : 'GET',
    headers: { Origin: 'https://judmispark.example', Cookie: '__Host-judmi_wallet_session=tok', 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  });
}

test('notification preferences default on, persist server-side, and mute Web Push by category', async () => {
  const env = makeEnv(null);
  assert.deepEqual(await getPushPreferences(env, APP_USER), {
    enabled: true, notifyOnMatches: true, notifyOnMessages: true, notifyOnGifts: true, notifyOnReferrals: true
  });
  const saved = await prefsPost({ request: request({ enabled: true, notifyOnMessages: false }), env });
  assert.equal(saved.status, 200);
  assert.ok(env.writes.some((w) => w.sql.includes('INSERT INTO push_preferences')));
  const disabled = makeEnv({ enabled: 1, notify_on_matches: 1, notify_on_messages: 0, notify_on_gifts: 1, notify_on_referrals: 1 });
  assert.equal(await isPushAllowedByPreferences(disabled, APP_USER, 'job_inquiry'), false);
  assert.equal(await isPushAllowedByPreferences(disabled, APP_USER, 'match'), true);
  const get = await prefsGet({ request: request(), env: disabled });
  assert.equal((await get.json()).notifyOnMessages, false);
});

test('push dedupe is permanent, so an old event never re-alerts on refresh', async () => {
  const originalFetch = globalThis.fetch;
  let pushCalls = 0;
  globalThis.fetch = async () => { pushCalls += 1; return new Response('OK', { status: 200 }); };
  try {
    const oldRow = { tag: 'sent:job-old-1', created_at: '2026-01-01T00:00:00.000Z' };
    const env = makeEnv(null, [oldRow]);
    const res = await notifyUser(env, APP_USER, {
      title: 'Old', senderName: 'Old', body: 'Old message', type: 'job_inquiry',
      tag: 'job-old', dedupeKey: 'job-old-1'
    });
    assert.equal(res.delivered, 0);
    assert.equal(res.suppressed, true);
    assert.equal(pushCalls, 0, 'even a months-old dedupe row suppresses a re-alert');
    assert.equal(env.writes.length, 0, 'suppressed deduped event must not insert a new unread row');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('consent one-tap, stale OS notification cleanup, and no forced vibrate', () => {
  const banner = readFileSync(new URL('../src/components/NotificationConsentBanner.tsx', import.meta.url), 'utf8');
  const service = readFileSync(new URL('../src/utils/notificationService.ts', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  const notify = readFileSync(new URL('../functions/api/push/notify.js', import.meta.url), 'utf8');
  const readEndpoint = readFileSync(new URL('../functions/api/push/read.js', import.meta.url), 'utf8');
  assert.ok(banner.includes('saveConsent(true)') && banner.includes('requestPermission()'),
    'one tap saves cookie consent and asks browser permission');
  assert.ok(service.includes('clearStaleDeviceNotifications') && service.includes('getNotifications'),
    'stale OS notifications are closed');
  assert.ok(service.includes('judmispark_alerted_os') && service.includes('renotify: false'),
    'client dedupes OS alerts and never renotifies');
  assert.ok(!sw.includes('vibrate:'), 'no forced vibrate that Firefox treats as silent');
  assert.ok(app.includes('clearStaleDeviceNotifications()'), 'clears stale shade entries on login/visible');
  assert.ok(notify.includes('dedupeKey'), 'client mirror forwards a stable dedupe key');
  const deleteQueries = readEndpoint.match(/DELETE FROM push_notifications[^\n;]*/gi) || [];
  assert.ok(deleteQueries.length > 0 && deleteQueries.every((q) => q.includes("type <> 'push_dedupe'")),
    'read/clear endpoints must never delete permanent push_dedupe rows');
});
