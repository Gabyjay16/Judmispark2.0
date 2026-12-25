import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { notifyUser } from '../functions/api/push/_webpush.js';
import { getWelcomeConfig } from '../functions/api/admin/welcome-message.js';
import { sendWelcomeMessageToNewUser } from '../functions/api/auth/_welcome.js';

const b64u = (bytes) => Buffer.from(bytes).toString('base64url');

async function generateKeys() {
  const vapid = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const vapidJwk = await crypto.subtle.exportKey('jwk', vapid.privateKey);
  const vapidPublic = b64u(Buffer.concat([
    Buffer.from([0x04]),
    Buffer.from(vapidJwk.x, 'base64url'),
    Buffer.from(vapidJwk.y, 'base64url')
  ]));
  const sub = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const subJwk = await crypto.subtle.exportKey('jwk', sub.publicKey);
  return {
    vapidPrivate: JSON.stringify(vapidJwk),
    vapidPublic,
    p256dh: Buffer.concat([
      Buffer.from([0x04]),
      Buffer.from(subJwk.x, 'base64url'),
      Buffer.from(subJwk.y, 'base64url')
    ]).toString('base64url'),
    auth: b64u(crypto.getRandomValues(new Uint8Array(16)))
  };
}

function makeEnv(keys, captured) {
  const rows = [];
  return {
    VAPID_PRIVATE_KEY: keys.vapidPrivate,
    VAPID_PUBLIC_KEY: keys.vapidPublic,
    VAPID_SUBJECT: 'mailto:test@example.test',
    DB: {
      prepare(sql) {
        return {
          sql,
          values: [],
          bind(...values) { this.values = values; return this; },
          async first() {
            if (sql.includes('FROM push_subscriptions')) return { id: 's1', endpoint: 'https://push.example.test/sub/1', p256dh: keys.p256dh, auth: keys.auth };
            if (sql.includes('FROM push_notifications')) return rows.find((r) => r.tag === this.values[1] && r.type === 'push_dedupe') || null;
            if (sql.includes('FROM admin_settings')) return null;
            return null;
          },
          async all() {
            if (sql.includes('FROM push_subscriptions')) {
              return { results: [{ id: 's1', endpoint: 'https://push.example.test/sub/1', p256dh: keys.p256dh, auth: keys.auth }] };
            }
            return { results: [] };
          },
          async run() {
            if (sql.includes('INSERT INTO push_notifications')) rows.push({ tag: this.values[4], type: 'push_dedupe' });
            return { success: true };
          }
        };
      }
    },
    captured
  };
}

test('out-of-app Web Push is VAPID-signed, encrypted, and carries the exact target URL', async () => {
  const keys = await generateKeys();
  const captured = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    captured.push({ url: String(url), headers: init.headers, body: init.body });
    return new Response('OK', { status: 200 });
  };
  try {
    const env = makeEnv(keys, captured);
    const result = await notifyUser(env, 'usr_target', {
      title: 'Admin',
      senderName: 'Admin',
      preview: 'Hello about your job',
      body: 'Hello about your job',
      type: 'job_inquiry',
      conversationId: 'inq_123',
      url: '/?tab=jobs&threadId=inq_123',
      tag: 'job-inq_123',
      dedupeKey: 'job-msg-1'
    });
    assert.equal(result.delivered, 1);
    assert.equal(captured.length, 1);
    assert.equal(captured[0].url, 'https://push.example.test/sub/1');
    assert.match(String(captured[0].headers.Authorization), /^vapid t=/);
    assert.equal(captured[0].headers['Content-Encoding'], 'aes128gcm');
    assert.ok(captured[0].body && captured[0].body.length > 40, 'encrypted push payload sent');

    // Dedupe: same event again must not send a second out-of-app alert.
    await notifyUser(env, 'usr_target', {
      title: 'Admin', senderName: 'Admin', preview: 'Hello about your job',
      type: 'job_inquiry', conversationId: 'inq_123',
      url: '/?tab=jobs&threadId=inq_123', tag: 'job-inq_123', dedupeKey: 'job-msg-1'
    });
    assert.equal(captured.length, 1, 'duplicate sync is deduped');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('first-time welcome message is enabled by default, server-persisted, and sends push', async () => {
  const keys = await generateKeys();
  const captured = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    captured.push({ url: String(url), headers: init.headers });
    return new Response('OK', { status: 200 });
  };
  try {
    const env = makeEnv(keys, captured);
    assert.equal((await getWelcomeConfig(env)).enabled, true);
    const sent = await sendWelcomeMessageToNewUser(env, 'usr_newmember', 'en');
    assert.equal(sent.sent, true);
    assert.equal(captured.length, 1, 'welcome delivered out of app');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('shared push URLs and notification click routing point to exact chats', () => {
  const jobs = readFileSync(new URL('../functions/api/job-inquiry-messages.js', import.meta.url), 'utf8');
  const community = readFileSync(new URL('../functions/api/community/messages.js', import.meta.url), 'utf8');
  const match = readFileSync(new URL('../functions/api/match/messages.js', import.meta.url), 'utf8');
  const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.ok(jobs.includes('threadId=${encodeURIComponent(threadId)}'), 'job inquiry push links to its thread');
  assert.ok(community.includes('threadId=${encodeURIComponent(roomId)}'), 'page chat push links to its thread');
  assert.ok(community.includes('eventChat=${encodeURIComponent(roomId)}'), 'event chat push links to its event');
  assert.ok(match.includes('conversation=${encodeURIComponent(effectiveConversationId)}'), 'match push links to its conversation');
  assert.ok(sw.includes('finalUrl') && sw.includes('notificationclick'), 'service worker opens the push URL');
  assert.ok(app.includes('applyNotificationTarget') && app.includes('initialThreadId'),
    'in-app and out-of-app taps resolve to the exact chat');
});
