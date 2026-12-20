import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { onRequestGet as pushConfig } from '../functions/api/push/config.js';
import { notifyUser, sourceLabelFor, sendWebPush } from '../functions/api/push/_webpush.js';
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
          async first() { return null; },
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
          async first() { return null; },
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
          async first() {
            if (sql.includes('full_body') && sql.includes('push_notifications')) {
              return { full_body: Array.from({ length: 10 }, () => 'a'.repeat(500)).join('\n') };
            }
            return null;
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

test('push ciphertext is decryptable with the real RFC 8188 key schedule', async () => {
  // Regression: the old code derived one 32-byte value with the
  // "Content-Encoding: aes128gcm" info string and sliced it into CEK+nonce.
  // Browsers derive the nonce with a SEPARATE "Content-Encoding: nonce" info
  // string, so they could not decrypt our payload — FCM still accepted it,
  // which is why delivered=1 yet no out-of-app alert ever appeared.
  const receiver = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const rPub = receiver.publicKey.export({ format: 'jwk' });
  const rPriv = receiver.privateKey.export({ format: 'jwk' });
  const recipientPublic = Buffer.concat([
    Buffer.from([4]),
    Buffer.from(rPub.x, 'base64url'),
    Buffer.from(rPub.y, 'base64url')
  ]);
  const authSecret = Buffer.from('0123456789abcdef');
  const p256dh = recipientPublic.toString('base64url');
  const auth = authSecret.toString('base64url');

  const env = { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY: vapidPrivJwk.d };
  const payload = { title: 'Real', body: 'decryptable by a browser', conversationId: 'conv_x' };
  const originalFetch = globalThis.fetch;
  let body = null;
  globalThis.fetch = async (url, options) => { body = new Uint8Array(options.body); return { ok: true, status: 201 }; };
  try {
    const result = await sendWebPush(
      { endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys: { p256dh, auth } },
      payload,
      env
    );
    assert.equal(result.ok, true);
  } finally {
    globalThis.fetch = originalFetch;
  }

  const te = new TextEncoder();
  async function hkdf(salt, ikm, info, length) {
    const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
    return new Uint8Array(
      await crypto.subtle.deriveBits(
        { name: 'HKDF', hash: 'SHA-256', salt, info },
        key,
        length * 8
      )
    );
  }
  function concat(...arrays) {
    const total = arrays.reduce((s, a) => s + a.length, 0);
    const out = new Uint8Array(total);
    let o = 0;
    for (const a of arrays) { out.set(a, o); o += a.length; }
    return out;
  }

  const salt = body.slice(0, 16);
  const idlen = body[20];
  const senderPublic = body.slice(21, 21 + idlen);
  const ciphertext = body.slice(21 + idlen);

  const privKey = await crypto.subtle.importKey(
    'jwk',
    { kty: 'EC', crv: 'P-256', x: rPub.x, y: rPub.y, d: rPriv.d, ext: true },
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    ['deriveBits']
  );
  const senderKey = await crypto.subtle.importKey('raw', senderPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: senderKey }, privKey, 256)
  );
  const info = concat(te.encode('WebPush: info\0'), recipientPublic, senderPublic);
  const ikm = await hkdf(authSecret, shared, info, 32);
  // Separate info strings — exactly what a browser does.
  const cek = await hkdf(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['decrypt']);
  const plain = new Uint8Array(
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, aes, ciphertext)
  );
  let end = plain.length;
  while (end > 0 && plain[end - 1] !== 2) end -= 1; // strip delimiter
  const decoded = JSON.parse(new TextDecoder().decode(plain.slice(0, end - 1)));
  assert.deepEqual(decoded, payload);
});

test('repeated non-message events update one notification row instead of stacking duplicates', async () => {
  const inserted = [];
  const updated = [];
  let existingRow = { id: 'existing-notif' };
  const env = {
    VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY,
    DB: {
      prepare(sql) {
        return {
          values: [],
          bind(...values) { this.values = values; return this; },
          async all() {
            if (sql.includes('FROM push_subscriptions')) return { results: [] };
            return { results: [] };
          },
          async first() {
            if (sql.includes('SELECT id FROM push_notifications')) return existingRow;
            return null;
          },
          async run() {
            if (sql.includes('INSERT INTO push_notifications')) inserted.push(this.values);
            if (sql.includes('UPDATE push_notifications')) updated.push(this.values);
            return { success: true, meta: { changes: 1 } };
          }
        };
      }
    }
  };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, status: 201 });
  try {
    await notifyUser(env, 'user-recipient', {
      title: 'Someone', senderName: 'Someone', body: 'liked your profile', type: 'match',
      tag: 'like-a-b'
    });
    assert.equal(inserted.length, 0, 'an unread row with the same tag must be updated, not inserted again');
    assert.equal(updated.length, 1, 'the existing row must be refreshed');
    assert.equal(updated[0][updated[0].length - 1], 'existing-notif');

    existingRow = null;
    await notifyUser(env, 'user-recipient', {
      title: 'Someone', senderName: 'Someone', body: 'liked your profile', type: 'match',
      tag: 'like-a-b'
    });
    assert.equal(inserted.length, 1, 'a fresh event still creates a row');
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
  assert.ok(executed.some(({ sql, values }) =>
    sql.includes('DELETE FROM push_notifications') && sql.includes('conversation_id') && values[1] === 'conv_123'));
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
  // Mark-all-read deletes all the signed-in user's rows so none resurrect.
  assert.ok(executed.some(({ sql, values }) =>
    sql.includes('DELETE FROM push_notifications') && !sql.includes('conversation_id') && values[0] === 'usr_1'));
});
