// Minimal RFC 8291 (aes128gcm) Web Push implementation using Web Crypto only,
// so it runs inside Cloudflare Pages Functions without Node dependencies.

import { isPushAllowedByPreferences } from './preferences.js';

const encoder = new TextEncoder();

function base64UrlToBytes(value) {
  if (typeof value !== 'string') return new Uint8Array();
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function bytesToBase64Url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function concatBytes(...arrays) {
  const total = arrays.reduce((sum, array) => sum + array.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const array of arrays) {
    result.set(array, offset);
    offset += array.length;
  }
  return result;
}

async function hkdf(salt, ikm, info, length) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt, info },
    key,
    length * 8
  );
  return new Uint8Array(bits);
}

async function importVapidPrivateKey(rawPrivate, rawPublic) {
  if (typeof rawPrivate !== 'string' || !rawPrivate.trim()) return null;
  const trimmed = rawPrivate.trim();

  // 1. JSON JWK format
  if (trimmed.startsWith('{')) {
    try {
      const privateJwk = JSON.parse(trimmed);
      return await crypto.subtle.importKey(
        'jwk',
        privateJwk,
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['sign']
      );
    } catch {
      return null;
    }
  }

  // 2. PKCS8 PEM format
  if (trimmed.includes('BEGIN PRIVATE KEY')) {
    try {
      const b64 = trimmed
        .replace(/-----BEGIN PRIVATE KEY-----/g, '')
        .replace(/-----END PRIVATE KEY-----/g, '')
        .replace(/\s+/g, '');
      const bin = atob(b64);
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      return await crypto.subtle.importKey(
        'pkcs8',
        bytes,
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['sign']
      );
    } catch {
      return null;
    }
  }

  // 3. Raw 32-byte base64url VAPID private scalar (standard web-push output)
  try {
    const privBytes = base64UrlToBytes(trimmed);
    const pubBytes = base64UrlToBytes(String(rawPublic || '').trim());
    if (privBytes.length === 32 && pubBytes.length === 65 && pubBytes[0] === 0x04) {
      const jwk = {
        kty: 'EC',
        crv: 'P-256',
        x: bytesToBase64Url(pubBytes.slice(1, 33)),
        y: bytesToBase64Url(pubBytes.slice(33, 65)),
        d: bytesToBase64Url(privBytes),
        ext: true
      };
      return await crypto.subtle.importKey(
        'jwk',
        jwk,
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['sign']
      );
    }
  } catch {
    return null;
  }

  return null;
}

async function vapidAuthorization(env, audience) {
  if (!env.VAPID_PRIVATE_KEY || !env.VAPID_PUBLIC_KEY) return null;
  const privateKey = await importVapidPrivateKey(env.VAPID_PRIVATE_KEY, env.VAPID_PUBLIC_KEY);
  if (!privateKey) return null;
  const header = bytesToBase64Url(encoder.encode(JSON.stringify({ alg: 'ES256', typ: 'JWT' })));
  const payload = bytesToBase64Url(encoder.encode(JSON.stringify({
    aud: audience,
    exp: Math.floor(Date.now() / 1000) + 43200,
    sub: env.VAPID_SUBJECT || 'mailto:support@judmispark.com'
  })));
  const signingInput = `${header}.${payload}`;
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privateKey,
    encoder.encode(signingInput)
  );
  return `vapid t=${signingInput}.${bytesToBase64Url(new Uint8Array(signature))}, k=${env.VAPID_PUBLIC_KEY.trim()}`;
}

async function encryptPayload(payload, subscription) {
  const recipientPublic = base64UrlToBytes(subscription.keys.p256dh);
  const authSecret = base64UrlToBytes(subscription.keys.auth);
  if (recipientPublic.length !== 65 || authSecret.length !== 16) throw new Error('Invalid subscription keys');

  const recipientKey = await crypto.subtle.importKey(
    'raw', recipientPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []
  );
  const ephemeral = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']
  );
  const senderPublic = new Uint8Array(
    await crypto.subtle.exportKey('raw', ephemeral.publicKey)
  );
  const sharedSecret = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: recipientKey }, ephemeral.privateKey, 256)
  );

  const info = concatBytes(
    encoder.encode('WebPush: info\0'),
    recipientPublic,
    senderPublic
  );
  const inputKey = await hkdf(authSecret, sharedSecret, info, 32);

  const salt = crypto.getRandomValues(new Uint8Array(16));
  // RFC 8188 derives the CEK and the nonce with TWO separate HKDF info
  // strings. Deriving one 32-byte value and slicing it produces the wrong
  // nonce, which browsers cannot decrypt (FCM accepts the bytes regardless),
  // so the push event never fires and no out-of-app alert is shown.
  const cek = await hkdf(salt, inputKey, encoder.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, inputKey, encoder.encode('Content-Encoding: nonce\0'), 12);

  const aesKey = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['encrypt']);
  const plaintext = concatBytes(encoder.encode(JSON.stringify(payload)), new Uint8Array([2]));
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, plaintext)
  );

  const recordSize = new Uint8Array(4);
  new DataView(recordSize.buffer).setUint32(0, 4096, false);

  return concatBytes(
    salt,
    recordSize,
    new Uint8Array([senderPublic.length]),
    senderPublic,
    ciphertext
  );
}

export async function sendWebPush(subscription, payload, env) {
  if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
    return { ok: false, status: 400 };
  }
  let audience;
  try {
    audience = new URL(subscription.endpoint).origin;
  } catch {
    return { ok: false, status: 400 };
  }
  const authorization = await vapidAuthorization(env, audience);
  if (!authorization) return { ok: false, status: 503, reason: 'VAPID keys missing or invalid' };

  const body = await encryptPayload(payload, subscription);
  try {
    const response = await fetch(subscription.endpoint, {
      method: 'POST',
      headers: {
        Authorization: authorization,
        'Content-Type': 'application/octet-stream',
        'Content-Encoding': 'aes128gcm',
        TTL: '86400',
        // 'high' ensures mobile FCM/APNs wakes the background service worker immediately.
        Urgency: 'high'
      },
      body
    });
    if (response.status === 404 || response.status === 410) return { ok: false, status: response.status, expired: true };
    return { ok: response.ok, status: response.status };
  } catch {
    return { ok: false, status: 502 };
  }
}

export function sourceLabelFor(type, conversationId) {
  const rel = String(conversationId || '');
  if (rel.startsWith('ride_') || String(type || '').startsWith('travel')) return 'Travel';
  if (rel.startsWith('event_') || type === 'event_join') return 'Event';
  if (type === 'job_inquiry' || type === 'job_alert' || type === 'saved_listing_alert') return 'Job';
  if (type === 'message' || type === 'match' || type === 'call') return 'Match';
  if (String(type || '').startsWith('wallet') || type === 'spark_received' || type === 'spark_gift') return 'Wallet';
  if (String(type || '').startsWith('djangi') || rel.startsWith('group_')) return 'Djangi';
  if (type === 'page_message' || type === 'follow') return 'Community';
  if (type === 'kyc_status') return 'KYC';
  if (type === 'escrow_update') return 'Escrow';
  if (type === 'admin_support') return 'Support';
  if (type === 'broadcast') return 'Broadcast';
  if (type === 'allowance_due' || type === 'allowance_request') return 'Wallet';
  return '';
}

// Push services reject payloads over 4096 bytes (FCM replies 413 and the
// alert silently never arrives). Grouped messages plus full bodies can grow
// past that, so shrink the wire payload progressively — title/body stay,
// expandedBody/messages/fullBody give way first.
function capPushPayload(payload) {
  const MAX_BYTES = 3000;
  const sizeOf = (p) => encoder.encode(JSON.stringify(p)).length;
  let p = { ...payload };
  if (sizeOf(p) <= MAX_BYTES) return p;
  p = { ...p, expandedBody: '', fullBody: String(p.fullBody || '').slice(0, 400) };
  if (sizeOf(p) <= MAX_BYTES) return p;
  p = {
    ...p,
    messages: (p.messages || []).slice(0, 3).map((m) => String(m).slice(0, 160))
  };
  if (sizeOf(p) <= MAX_BYTES) return p;
  return {
    ...p,
    messages: (p.messages || []).slice(0, 1),
    fullBody: String(p.fullBody || '').slice(0, 120),
    body: String(p.body || '').slice(0, 300)
  };
}

async function dedupeMarkerId(appUserId, dedupeKey) {
  const raw = `${appUserId}:${dedupeKey}`;
  try {
    const digest = await crypto.subtle.digest('SHA-256', encoder.encode(raw));
    const hex = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
    return `dedupe_${hex.slice(0, 48)}`;
  } catch {
    return `dedupe_${raw.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 160)}`;
  }
}

async function claimDedupeMarker(env, appUserId, dedupeKey, conversationId) {
  const markerId = await dedupeMarkerId(appUserId, dedupeKey);
  const result = await env.DB.prepare(
    `INSERT INTO push_notifications
       (id, app_user_id, title, body, url, type, created_at, delivered, sender_name, full_body, conversation_id, tag, source, read_at)
     VALUES (?, ?, '', '', '', 'push_dedupe', ?, 0, '', '', ?, ?, 'Dedupe', ?)
     ON CONFLICT(id) DO NOTHING`
  ).bind(
    markerId,
    appUserId,
    new Date().toISOString(),
    conversationId || null,
    `sent:${dedupeKey}`,
    new Date().toISOString()
  ).run();
  return Number(result?.meta?.changes ?? 1) > 0;
}

export async function notifyUser(env, appUserId, payload) {
  const subs = await env.DB.prepare(
    'SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE app_user_id = ?'
  ).bind(appUserId).all();

  const type = String(payload.type || 'general').slice(0, 60);
  const senderName = String(payload.senderName || payload.title || 'JudmiSpark').slice(0, 200);
  const senderUserId = String(payload.senderUserId || payload.fromUserId || '').slice(0, 200) || null;
  const displayTitle = senderName;
  const displayBody = String(payload.preview || payload.body || '').slice(0, 500);
  const conversationId = String(payload.conversationId || '').slice(0, 200);
  const source = String(payload.source || sourceLabelFor(type, conversationId)).slice(0, 60);
  const pushTitle = source && payload.senderName ? `${senderName} · ${source}` : displayTitle;

  // Permanent dedupe, checked BEFORE any grouping/update: a refresh or
  // hydration replay of an event that was already notified must be a complete
  // no-op: no Web Push, no visible-row bump, and no duplicated message text.
  // The marker is claimed first (per recipient) so concurrent replays cannot
  // both alert, and it lives in rows the inbox-clearing endpoint preserves.
  const dedupeKey = String(payload.dedupeKey || '').slice(0, 240);
  if (dedupeKey) {
    const deliveredBefore = await env.DB.prepare(
      `SELECT id FROM push_notifications
        WHERE app_user_id = ? AND tag = ? LIMIT 1`
    ).bind(appUserId, `sent:${dedupeKey}`).first().catch(() => null);
    if (deliveredBefore) {
      return { delivered: 0, subscriptions: (subs.results || []).length, deduped: true, suppressed: true };
    }
    const claimed = await claimDedupeMarker(env, appUserId, dedupeKey, conversationId).catch(() => true);
    if (!claimed) {
      return { delivered: 0, subscriptions: (subs.results || []).length, deduped: true, suppressed: true };
    }
  }

  // Every chat-like notification (match, page/event, job inquiry, support,
  // trip, talk) carries a stable conversation id. Fold them all WhatsApp-style
  // into one row per conversation regardless of their notification type.
  const CHAT_TYPES = new Set([
    'message', 'page_message', 'job_inquiry', 'admin_support', 'travel_update', 'talk_reply'
  ]);
  const isChat = CHAT_TYPES.has(type) && Boolean(conversationId);

  // Group unread messages from the same conversation (WhatsApp-style):
  // headline is the first 3 messages, plus "+N other messages".
  let groupedBodies = [];
  if (isChat) {
    try {
      // One stored row per conversation holds the full message list in
      // full_body (newline separated) — read it back so a new message appends
      // to the same notification instead of creating a new one (WhatsApp-style).
      const prev = await env.DB.prepare(
        `SELECT full_body FROM push_notifications
          WHERE app_user_id = ? AND conversation_id = ? AND read_at IS NULL AND type <> 'push_dedupe'
          ORDER BY created_at DESC
          LIMIT 1`
      ).bind(appUserId, conversationId).first().catch(() => null);
      const raw = String(prev?.full_body || '');
      let parsed = null;
      try { parsed = JSON.parse(raw); } catch { parsed = null; }
      groupedBodies = (Array.isArray(parsed) ? parsed : raw.split('\n'))
        .map((s) => String(s).trim()).filter(Boolean);
    } catch {
      groupedBodies = [];
    }
  }
  const messages = [...groupedBodies, displayBody].filter(Boolean).slice(0, 20);
  // WhatsApp-style preview: show the first 3 messages, then "+N other messages"
  // for the rest. The full list is kept in full_body for the in-app detail view.
  const previewCount = 3;
  const shown = messages.slice(0, previewCount);
  const otherCount = Math.max(0, messages.length - previewCount);
  const groupedBody = [
    ...shown,
    ...(otherCount > 0 ? [`+${otherCount} other message${otherCount === 1 ? '' : 's'}`] : [])
  ].join('\n');
  // Stored history keeps the FULL text of each message (not just the preview),
  // so the in-app list can show complete content when the chat is opened later.
  const storedMessages = [...groupedBodies, String(payload.fullBody || payload.body || displayBody)].filter(Boolean).slice(0, 20);

  const pushPayload = {
    title: pushTitle,
    body: groupedBody,
    expandedBody: messages.map((text, i) => `${i + 1}. ${text}`).join('\n'),
    messages,
    count: messages.length,
    source,
    senderName: displayTitle,
    fullBody: String(payload.fullBody || payload.body || '').slice(0, 2000),
    conversationId,
    tag: String(payload.tag || `judmi-${type}`).slice(0, 200),
    url: String(payload.url || '/').slice(0, 500),
    timestamp: new Date().toISOString(),
    type,
    // Call notifications need these to offer Answer/Reject actions and to
    // route the answer back into the right conversation on the phone.
    callId: String(payload.callId || '').slice(0, 200),
    callType: String(payload.callType || '').slice(0, 20),
    fromUserId: String(payload.fromUserId || '').slice(0, 200),
    fromUserPhoto: String(payload.fromUserPhoto || '').slice(0, 500)
  };

  // Only the wire payload is capped; the stored notification row keeps the
  // full text for in-app display.
  const wirePayload = capPushPayload(pushPayload);

  // Respect the recipient's saved per-category preferences across browsers
  // (including Firefox). In-app rows still display; only Web Push is muted.
  // (The dedupe marker was already claimed above, before any re-alert path.)
  const allowedByPrefs = await isPushAllowedByPreferences(env, appUserId, type);

  let delivered = 0;
  if (allowedByPrefs) {
    for (const sub of subs.results || []) {
      const result = await sendWebPush(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        wirePayload,
        env
      );
      if (result.ok) delivered += 1;
      if (result.expired) {
        await env.DB.prepare('DELETE FROM push_subscriptions WHERE id = ?').bind(sub.id).run();
      }
    }
  }

  const createdAt = new Date().toISOString();
  // WhatsApp-style: all unread messages in one conversation fold into a single
  // notification row that is updated as new messages arrive (with a +N count),
  // rather than stacking one row per message. Non-message events fold by tag.
  const existing = isChat
    ? await env.DB.prepare(
        `SELECT id FROM push_notifications
          WHERE app_user_id = ? AND conversation_id = ? AND read_at IS NULL AND type <> 'push_dedupe'
          ORDER BY created_at DESC LIMIT 1`
      ).bind(appUserId, conversationId).first().catch(() => null)
    : await env.DB.prepare(
        `SELECT id FROM push_notifications
          WHERE app_user_id = ? AND tag = ? AND read_at IS NULL AND type <> 'push_dedupe'
          ORDER BY created_at DESC LIMIT 1`
      ).bind(appUserId, pushPayload.tag).first().catch(() => null);

  const isMissingSenderCol = (err) => /no such column:\s*sender_app_user_id/i.test(String(err?.message || err || ''));

  if (existing) {
    // Folded messages store the full list in full_body and the grouped preview
    // (first message + "+N") in body, so the in-app list shows one row per chat.
    const storedFullBody = isChat ? JSON.stringify(storedMessages) : pushPayload.fullBody;
    const storedBody = isChat ? groupedBody : displayBody;
    try {
      await env.DB.prepare(
        `UPDATE push_notifications SET title = ?, body = ?, url = ?, type = ?, created_at = ?,
           delivered = ?, sender_name = ?, full_body = ?, conversation_id = ?, source = ?,
           sender_app_user_id = ?
         WHERE id = ?`
      ).bind(
        displayTitle,
        storedBody,
        pushPayload.url,
        type,
        createdAt,
        delivered > 0 ? 1 : 0,
        pushPayload.senderName,
        storedFullBody,
        pushPayload.conversationId || null,
        source || null,
        senderUserId,
        existing.id
      ).run();
    } catch (err) {
      if (!isMissingSenderCol(err)) throw err;
      await env.DB.prepare(
        `UPDATE push_notifications SET title = ?, body = ?, url = ?, type = ?, created_at = ?,
           delivered = ?, sender_name = ?, full_body = ?, conversation_id = ?, source = ?
         WHERE id = ?`
      ).bind(
        displayTitle,
        storedBody,
        pushPayload.url,
        type,
        createdAt,
        delivered > 0 ? 1 : 0,
        pushPayload.senderName,
        storedFullBody,
        pushPayload.conversationId || null,
        source || null,
        existing.id
      ).run();
    }
  } else {
    const newId = crypto.randomUUID();
    const storedFullBody = isChat ? JSON.stringify(storedMessages) : pushPayload.fullBody;
    const storedBody = isChat ? groupedBody : displayBody;
    try {
      await env.DB.prepare(
        `INSERT INTO push_notifications
         (id, app_user_id, title, body, url, type, created_at, delivered, sender_name, full_body, conversation_id, tag, source, read_at, sender_app_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        newId,
        appUserId,
        displayTitle,
        storedBody,
        pushPayload.url,
        type,
        createdAt,
        delivered > 0 ? 1 : 0,
        pushPayload.senderName,
        storedFullBody,
        pushPayload.conversationId || null,
        pushPayload.tag,
        source || null,
        null,
        senderUserId
      ).run();
    } catch (err) {
      if (!isMissingSenderCol(err)) throw err;
      await env.DB.prepare(
        `INSERT INTO push_notifications
         (id, app_user_id, title, body, url, type, created_at, delivered, sender_name, full_body, conversation_id, tag, source, read_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        newId,
        appUserId,
        displayTitle,
        storedBody,
        pushPayload.url,
        type,
        createdAt,
        delivered > 0 ? 1 : 0,
        pushPayload.senderName,
        storedFullBody,
        pushPayload.conversationId || null,
        pushPayload.tag,
        source || null,
        null
      ).run();
    }
  }

  return { delivered, subscriptions: (subs.results || []).length };
}
