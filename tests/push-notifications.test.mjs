import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { onRequestGet as pushConfig } from '../functions/api/push/config.js';
import { notifyUser, sourceLabelFor } from '../functions/api/push/_webpush.js';
import { onRequestPost as pushRead } from '../functions/api/push/read.js';

const vapid = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const vapidPubJwk = vapid.publicKey.export({ format: 'jwk' });
const vapidPrivJwk = vapid.privateKey.export({ format: 'jwk' });
const VAPID_PUBLIC_KEY = Buffer.concat([
  Buffer.from([4]),
  Buffer.from(vapidPubJwk.x, 'base64url'),
  Buffer.from(vapidPubJwk.y, 'base64url')
]).toString('base64url');
const VAPID_PRIVATE_KEY = JSON.stringify(vapidPrivJwk);

const receiver = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const receiverJwk = receiver.publicKey.export({ format: 'jwk' });
const P256DH = Buffer.concat([
  Buffer.from([4]),
  Buffer.from(receiverJwk.x, 'base64url'),
  Buffer.from(receiverJwk.y, 'base64url')
]).toString('base64url');
const AUTH = Buffer.from('0123456789abcdef').toString('base64url');

test('push config exposes only the VAPID public key', async () => {
  const response = await pushConfig({ env: { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY } });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.enabled, true);
  assert.equal(body.publicKey, VAPID_PUBLIC_KEY);
  assert.equal(body.privateKey, undefined);
});

test('message pushes carry sender, preview, full body and conversation grouping', async () => {
  const inserted = [];
  const env = {
    VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY,
    DB: {
      prepare(sql) {
        return {
          values: [],
          bind(...values) { this.values = values; return this; },
          async all() {
            if (sql.includes('FROM push_subscriptions')) {
              return {
                results: [{
                  id: 'sub-1',
                  endpoint: 'https://fcm.googleapis.com/fcm/send/test-push-endpoint',
                  p256dh: P256DH,
                  auth: AUTH
                }]
              };
            }
            return { results: [] };
          },
          async run() {
            inserted.push({ sql, values: this.values });
            return { success: true, meta: { changes: 1 } };
          }
        };
      }
    }
  };

  const originalFetch = globalThis.fetch;
  let requestHeaders = null;
  globalThis.fetch = async (url, options) => {
    requestHeaders = options.headers;
    assert.match(String(url), /fcm\.googleapis\.com/);
    assert.match(options.headers.Authorization, /^vapid t=/);
    assert.equal(options.headers['Content-Encoding'], 'aes128gcm');
    assert.equal(options.headers['Content-Type'], 'application/octet-stream');
    assert.ok(options.body.length > 100);
    return { ok: true, status: 201 };
  };

  try {
    const result = await notifyUser(env, 'user-recipient', {
      title: 'Sarah',
      senderName: 'Sarah Nfor',
      preview: 'Hey, are we still on for tomorrow?',
      body: 'Hey, are we still on for tomorrow?',
      fullBody: 'Hey, are we still on for tomorrow?\nI can bring the documents too.',
      conversationId: 'conv_123',
      tag: 'msg-conv_123',
      type: 'message',
      url: '/'
    });
    assert.equal(result.delivered, 1);
    assert.ok(requestHeaders);

    const notificationInsert = inserted.find(({ sql }) => sql.includes('INSERT INTO push_notifications'));
    assert.ok(notificationInsert);
    const values = notificationInsert.values;
    assert.equal(values[2], 'Sarah Nfor');
    assert.equal(values[3], 'Hey, are we still on for tomorrow?');
    assert.match(values[9], /documents too/);
    assert.equal(values[10], 'conv_123');
    assert.equal(values[11], 'msg-conv_123');
    assert.equal(values[12], 'Match');
    assert.equal(values[13], null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('raw 32-byte base64url VAPID private keys are supported for Web Push', async () => {
  const rawPrivateKey = vapidPrivJwk.d;
  const env = {
    VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY: rawPrivateKey,
    DB: {
      prepare(sql) {
        return {
          values: [],
          bind(...values) { this.values = values; return this; },
          async all() {
            if (sql.includes('FROM push_subscriptions')) {
              return {
                results: [{
                  id: 'sub-raw',
                  endpoint: 'https://fcm.googleapis.com/fcm/send/raw-vapid-endpoint',
                  p256dh: P256DH,
                  auth: AUTH
                }]
              };
            }
            return { results: [] };
          },
          async run() {
            return { success: true, meta: { changes: 1 } };
          }
        };
      }
    }
  };

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, status: 201 });
  try {
    const result = await notifyUser(env, 'user-recipient', {
      title: 'Ping',
      senderName: 'Alex',
      body: 'Background test',
      type: 'message'
    });
    assert.equal(result.delivered, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('oversized grouped payloads are capped under the 4096-byte push limit', async () => {
  const env = {
    VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY,
    DB: {
      prepare(sql) {
        return {
          values: [],
          bind(...values) { this.values = values; return this; },
          async all() {
            if (sql.includes('FROM push_subscriptions')) {
              return {
                results: [{
                  id: 'sub-big',
                  endpoint: 'https://fcm.googleapis.com/fcm/send/big-endpoint',
                  p256dh: P256DH,
                  auth: AUTH
                }]
              };
            }
            if (sql.includes('SELECT body')) {
              // Ten prior unread messages of 500 chars each: uncapped JSON
              // would be ~7.5KB and FCM would reject it with 413.
              return {
                results: Array.from({ length: 10 }, () => ({ body: 'a'.repeat(500) }))
              };
            }
            return { results: [] };
          },
          async run() {
            return { success: true, meta: { changes: 1 } };
          }
        };
      }
    }
  };

  const originalFetch = globalThis.fetch;
  let capturedLength = 0;
  globalThis.fetch = async (url, options) => {
    capturedLength = options.body.length;
    return { ok: true, status: 201 };
  };
  try {
    const result = await notifyUser(env, 'user-recipient', {
      title: 'Bob',
      senderName: 'Bob',
      preview: 'b'.repeat(500),
      body: 'b'.repeat(500),
      fullBody: 'y'.repeat(2000),
      conversationId: 'conv_big',
      tag: 'msg-conv_big',
      type: 'message',
      url: '/'
    });
    assert.equal(result.delivered, 1);
    assert.ok(capturedLength <= 4096, `encrypted body of ${capturedLength} bytes exceeds the push limit`);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('notification source labels identify Match, Travel, Job and Event', () => {
  assert.equal(sourceLabelFor('message', 'conv_1'), 'Match');
  assert.equal(sourceLabelFor('message', 'ride_123_private'), 'Travel');
  assert.equal(sourceLabelFor('message', 'event_987'), 'Event');
  assert.equal(sourceLabelFor('job_inquiry', 'inq_1'), 'Job');
  assert.equal(sourceLabelFor('travel_update', ''), 'Travel');
  assert.equal(sourceLabelFor('system', ''), '');
});

test('push read endpoint marks only the signed-in user notifications read', async () => {
  const executed = [];
  const env = {
    DB: {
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
                profile_json: JSON.stringify({ id: 'usr_1' })
              };
            }
            return null;
          },
          async run() {
            executed.push({ sql, values: this.values });
            return { success: true, meta: { changes: 3 } };
          }
        };
      }
    }
  };
  const response = await pushRead({
    request: new Request('https://judmispark.example/api/push/read', {
      method: 'POST',
      headers: {
        Origin: 'https://judmispark.example',
        'Content-Type': 'application/json',
        Cookie: '__Host-judmi_wallet_session=test-token'
      },
      body: JSON.stringify({ conversationId: 'conv_123' })
    }),
    env
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).marked, 3);
  assert.ok(executed.some(({ sql }) => sql.includes('read_at IS NULL')));
});

test('push read endpoint clear action deletes the signed-in user rows so they cannot resurrect', async () => {
  const executed = [];
  const env = {
    DB: {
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
                profile_json: JSON.stringify({ id: 'usr_1' })
              };
            }
            return null;
          },
          async run() {
            executed.push({ sql, values: this.values });
            return { success: true, meta: { changes: 5 } };
          }
        };
      }
    }
  };
  const post = (body) => pushRead({
    request: new Request('https://judmispark.example/api/push/read', {
      method: 'POST',
      headers: {
        Origin: 'https://judmispark.example',
        'Content-Type': 'application/json',
        Cookie: '__Host-judmi_wallet_session=test-token'
      },
      body: JSON.stringify(body)
    }),
    env
  });

  const cleared = await post({ action: 'clear' });
  assert.equal(cleared.status, 200);
  assert.equal((await cleared.json()).marked, 5);
  assert.ok(executed.some(({ sql, values }) => sql.includes('DELETE FROM push_notifications') && values[0] === 'usr_1'));

  executed.length = 0;
  const allRead = await post({});
  assert.equal(allRead.status, 200);
  // Mark-all-read (no conversationId, not clear) updates every unread row
  // for the signed-in user without deleting anything.
  assert.ok(executed.some(({ sql }) => sql.includes('UPDATE push_notifications') && sql.includes('read_at IS NULL') && !sql.includes('conversation_id')));
});
