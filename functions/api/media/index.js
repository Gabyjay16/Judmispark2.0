import { getWalletSession, isSameOrigin, json } from '../wallet/auth/_shared.js';

const MAX_MEDIA_BYTES = 25 * 1024 * 1024;
const MAX_DATA_URL_CHARS = 35_000_000;
const MAX_UPLOADS_PER_HOUR = 40;
const MAX_BYTES_PER_HOUR = 100 * 1024 * 1024;
const PUBLIC_MEDIA_TYPES = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif',
  'video/mp4', 'video/webm', 'video/quicktime', 'video/x-m4v',
  'audio/webm', 'audio/wav', 'audio/x-wav', 'audio/mpeg', 'audio/mp3', 'audio/ogg',
  'audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/aac', 'audio/3gpp', 'audio/amr',
  'application/pdf'
]);
const INLINE_MEDIA_TYPE = /^(image\/(jpeg|png|webp|gif|avif)|video\/(mp4|webm|quicktime|x-m4v)|audio\/(webm|wav|x-wav|mpeg|mp3|ogg|mp4|m4a|x-m4a|aac|3gpp|amr))$/i;

async function makeRateKey(ip, windowStart) {
  const bytes = new TextEncoder().encode(`${ip}:${windowStart}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function onRequestPost({ request, env, waitUntil }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin uploads are not allowed.' }, 403);
  }
  if (!/^application\/json\b/i.test(request.headers.get('Content-Type') || '')) {
    return json({ error: 'Content-Type must be application/json.' }, 415);
  }
  if (Number(request.headers.get('content-length') || 0) > 36_000_000) {
    return json({ error: 'Media request is too large.' }, 413);
  }

  let payload;
  try {
    const text = await request.text();
    if (new TextEncoder().encode(text).byteLength > 36_000_000) return json({ error: 'Media request is too large.' }, 413);
    payload = JSON.parse(text);
  } catch {
    return json({ error: 'Invalid JSON body.' }, 400);
  }
  const dataUrl = typeof payload?.dataUrl === 'string' ? payload.dataUrl : '';
  if (!dataUrl || dataUrl.length > MAX_DATA_URL_CHARS) {
    return json({ error: 'Media request is empty or too large.' }, 413);
  }
  // Data URLs from MediaRecorder can carry codec parameters, e.g.
  // "data:audio/webm;codecs=opus;base64,...". Accept and normalise those.
  const match = dataUrl.match(/^data:([^;,]+)(?:;[^;,]+)*;base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match) return json({ error: 'Invalid media data URL.' }, 400);

  const contentType = match[1].trim().toLowerCase();
  if (!PUBLIC_MEDIA_TYPES.has(contentType)) {
    return json({ error: 'This file type is not accepted for public media storage.' }, 415);
  }
  let binary;
  try {
    binary = atob(match[2]);
  } catch {
    return json({ error: 'Invalid base64 media data.' }, 400);
  }
  if (!binary.length || binary.length > MAX_MEDIA_BYTES) {
    return json({ error: 'Media must be between 1 byte and 25 MiB.' }, 413);
  }

  const session = await getWalletSession(request, env).catch(() => null);
  const windowStart = Math.floor(Date.now() / 3_600_000) * 3_600;
  const clientIp = request.headers.get('cf-connecting-ip') || 'unknown-client';
  const rateKey = await makeRateKey(clientIp, windowStart);
  let quota;
  try {
    quota = await env.DB.prepare(`
      INSERT INTO media_upload_limits (rate_key, window_start, uploads, bytes_uploaded)
      VALUES (?, ?, 1, ?)
      ON CONFLICT(rate_key, window_start) DO UPDATE SET
        uploads = uploads + 1,
        bytes_uploaded = bytes_uploaded + excluded.bytes_uploaded
      WHERE uploads < ? AND bytes_uploaded + excluded.bytes_uploaded <= ?
      RETURNING uploads
    `).bind(rateKey, windowStart, binary.length, MAX_UPLOADS_PER_HOUR, MAX_BYTES_PER_HOUR).first();
  } catch {
    return json({ error: 'Media storage is temporarily unavailable.' }, 503);
  }
  if (!quota) return json({ error: 'Upload limit reached. Please try again later.' }, 429);

  const id = crypto.randomUUID();
  const objectKey = `public/${id}`;
  const objectBytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) objectBytes[index] = binary.charCodeAt(index);
  const isAttachment = !INLINE_MEDIA_TYPE.test(contentType);

  try {
    await env.MEDIA.put(objectKey, objectBytes, {
      httpMetadata: {
        contentType,
        cacheControl: 'public, max-age=31536000, immutable'
      },
      customMetadata: {
        purpose: 'public_content',
        visibility: 'public',
        ...(session ? { ownerAccountId: session.account_id } : {})
      }
    });
    await env.DB.prepare(`
      INSERT INTO media
       (id, object_key, content_type, is_attachment, size_bytes, created_at, owner_account_id, purpose, visibility)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'public_content', 'public')
    `).bind(id, objectKey, contentType, isAttachment ? 1 : 0, objectBytes.byteLength,
      new Date().toISOString(), session?.account_id || null).run();
  } catch {
    try { await env.MEDIA.delete(objectKey); } catch { /* best-effort cleanup */ }
    return json({ error: 'Failed to save media.' }, 503);
  }

  if (typeof waitUntil === 'function') {
    waitUntil(env.DB.prepare('DELETE FROM media_upload_limits WHERE window_start < ?').bind(windowStart - 86_400).run().catch(() => undefined));
  }
  return json({ id, url: `/api/media/${id}` }, 201);
}
