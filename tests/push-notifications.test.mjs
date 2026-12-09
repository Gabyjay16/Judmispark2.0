import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { onRequestGet as pushConfig } from '../functions/api/push/config.js';
import { notifyUser } from '../functions/api/push/_webpush.js';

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
  } finally {
    globalThis.fetch = originalFetch;
  }
});
