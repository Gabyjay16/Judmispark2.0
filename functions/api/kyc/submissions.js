import { getWalletSession, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';

const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
const DOCUMENT_TYPES = new Set(['national_id', 'passport', 'drivers_license']);

function parseImageDataUrl(value) {
  if (typeof value !== 'string' || value.length > 8_500_000) return null;
  const match = value.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/i);
  if (!match) return null;
  let binary;
  try {
    binary = atob(match[2]);
  } catch {
    return null;
  }
  if (!binary.length || binary.length > MAX_IMAGE_BYTES) return null;
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  const declaredType = `image/${match[1].toLowerCase()}`;
  if (!matchesImageSignature(bytes, declaredType)) return null;
  return { bytes, contentType: declaredType };
}

function matchesImageSignature(bytes, contentType) {
  if (contentType === 'image/jpeg') return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (contentType === 'image/png') {
    return bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
      && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
  }
  if (contentType === 'image/webp') {
    return bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF'
      && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
  }
  return false;
}

function statusRecord(row) {
  if (!row) return null;
  return {
    id: row.id,
    documentType: row.document_type,
    status: row.status,
    submittedAt: row.submitted_at,
    reviewedAt: row.reviewed_at || undefined,
    rejectionReason: row.rejection_reason || undefined
  };
}

export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to view your verification status.' }, 401);
  try {
    const row = await env.DB.prepare(
      `SELECT id, document_type, status, submitted_at, reviewed_at, rejection_reason
         FROM kyc_submissions
        WHERE account_id = ?
        ORDER BY submitted_at DESC
        LIMIT 1`
    ).bind(session.account_id).first();
    return json({ submission: statusRecord(row) });
  } catch {
    return json({ error: 'Verification status is temporarily unavailable.' }, 503);
  }
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin submission rejected.' }, 403);
  }
  if (!/^application\/json\b/i.test(request.headers.get('Content-Type') || '')) {
    return json({ error: 'Content-Type must be application/json.' }, 415);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in before submitting verification documents.' }, 401);

  const parsed = await readJson(request, 26 * 1024 * 1024);
  if (parsed.error) return json({ error: parsed.error }, parsed.error.includes('too large') ? 413 : 400);
  const body = parsed.value;
  const expectedKeys = ['documentType', 'frontPhotoDataUrl', 'backPhotoDataUrl', 'selfiePhotoDataUrl'];
  if (!body || typeof body !== 'object' || Array.isArray(body)
      || Object.keys(body).length !== expectedKeys.length
      || expectedKeys.some((key) => !Object.prototype.hasOwnProperty.call(body, key))) {
    return json({ error: 'Provide the document type and all three image files.' }, 400);
  }
  if (!DOCUMENT_TYPES.has(body.documentType)) return json({ error: 'Choose a supported identity document.' }, 400);
  const images = [
    parseImageDataUrl(body.frontPhotoDataUrl),
    parseImageDataUrl(body.backPhotoDataUrl),
    parseImageDataUrl(body.selfiePhotoDataUrl)
  ];
  if (images.some((image) => !image)) {
    return json({ error: 'Each image must be a valid JPEG, PNG, or WebP file no larger than 6 MiB.' }, 400);
  }

  try {
    const active = await env.DB.prepare(
      `SELECT status FROM kyc_submissions
        WHERE account_id = ? AND status IN ('pending', 'approved')
        ORDER BY submitted_at DESC LIMIT 1`
    ).bind(session.account_id).first();
    if (active?.status === 'pending') return json({ error: 'A verification submission is already under review.' }, 409);
    if (active?.status === 'approved') return json({ error: 'Your identity is already verified.' }, 409);
  } catch {
    return json({ error: 'Verification service is temporarily unavailable.' }, 503);
  }

  const submissionId = crypto.randomUUID();
  const now = new Date().toISOString();
  const mediaRecords = images.map((image) => ({ id: crypto.randomUUID(), objectKey: `private/kyc/${session.account_id}/${crypto.randomUUID()}`, ...image }));
  const createdObjects = [];
  try {
    for (const media of mediaRecords) {
      await env.MEDIA.put(media.objectKey, media.bytes, {
        httpMetadata: { contentType: media.contentType, cacheControl: 'private, no-store' },
        customMetadata: { accountId: session.account_id, purpose: 'kyc' }
      });
      createdObjects.push(media.objectKey);
    }

    const statements = mediaRecords.map((media) => env.DB.prepare(
      `INSERT INTO media
       (id, object_key, content_type, is_attachment, size_bytes, created_at, owner_account_id, purpose, visibility)
       VALUES (?, ?, ?, 1, ?, ?, ?, 'kyc', 'private')`
    ).bind(media.id, media.objectKey, media.contentType, media.bytes.byteLength, now, session.account_id));
    statements.push(env.DB.prepare(
      `INSERT INTO kyc_submissions
       (id, account_id, app_user_id, document_type, front_media_id, back_media_id, selfie_media_id, status, submitted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
    ).bind(submissionId, session.account_id, session.app_user_id, body.documentType,
      mediaRecords[0].id, mediaRecords[1].id, mediaRecords[2].id, now));
    statements.push(env.DB.prepare(
      `UPDATE wallet_auth_users
          SET profile_json = json_set(COALESCE(profile_json, '{}'), '$.kycStatus', 'pending'), updated_at = ?
        WHERE account_id = ?`
    ).bind(now, session.account_id));
    const results = await env.DB.batch(statements);
    if (results.some((result) => result.success === false)) throw new Error('D1 batch failed.');
    return json({
      ok: true,
      submission: { id: submissionId, documentType: body.documentType, status: 'pending', submittedAt: now }
    }, 201);
  } catch (error) {
    await Promise.all(createdObjects.map((key) => env.MEDIA.delete(key).catch(() => undefined)));
    const message = String(error?.message || '').toLowerCase();
    if (message.includes('unique') || message.includes('constraint')) {
      return json({ error: 'A verification request is already active. Refresh your status and try again later.' }, 409);
    }
    return json({ error: 'Verification documents could not be saved securely.' }, 503);
  }
}
