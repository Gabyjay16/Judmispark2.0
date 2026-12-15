import { getWalletSession, isSameOrigin, json, readJson } from './wallet/auth/_shared.js';
import { parseJsonObject, validatePayloadObject } from './community/_shared.js';
import { ITEM_ID_PATTERN } from './collections/_shared.js';

export function threadReply(row) {
  const payload = parseJsonObject(row.payload_json);
  return {
    ...payload,
    id: row.id,
    listingType: row.listing_type,
    listingId: row.listing_id,
    ownerId: row.owner_app_user_id,
    applicantId: row.applicant_app_user_id,
    lastMessageText: row.last_message_text || payload.lastMessageText || '',
    lastMessageAt: row.last_message_at || payload.lastMessageAt || row.created_at
  };
}

export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to view job inquiries.' }, 401);

  try {
    const result = await env.DB.prepare(
      `SELECT * FROM job_inquiry_threads
        WHERE owner_app_user_id = ? OR applicant_app_user_id = ?
        ORDER BY updated_at DESC
        LIMIT 200`
    ).bind(session.app_user_id, session.app_user_id).all();
    return json({ threads: (result.results || []).map(threadReply) });
  } catch {
    return json({ error: 'Job inquiries are temporarily unavailable.' }, 503);
  }
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to message about a listing.' }, 401);

  const parsed = await readJson(request, 16_384);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const thread = parsed.value?.thread;
  if (!validatePayloadObject(thread, 16_384)) return json({ error: 'Invalid inquiry thread.' }, 400);
  if (!ITEM_ID_PATTERN.test(String(thread.id || ''))) return json({ error: 'Invalid thread reference.' }, 400);
  const ownerId = typeof thread.ownerId === 'string' ? thread.ownerId.slice(0, 200) : '';
  const applicantId = typeof thread.applicantId === 'string' ? thread.applicantId.slice(0, 200) : '';
  if (!ownerId || !applicantId || ownerId === applicantId) return json({ error: 'Invalid inquiry participants.' }, 400);
  if (session.app_user_id !== ownerId && session.app_user_id !== applicantId) {
    return json({ error: 'You are not part of this conversation.' }, 403);
  }

  try {
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO job_inquiry_threads
       (id, listing_type, listing_id, owner_app_user_id, applicant_app_user_id, payload_json,
        last_message_text, last_message_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO NOTHING`
    ).bind(
      thread.id,
      thread.listingType === 'service' ? 'service' : 'job',
      typeof thread.listingId === 'string' ? thread.listingId.slice(0, 160) : '',
      ownerId,
      applicantId,
      JSON.stringify(thread),
      typeof thread.lastMessageText === 'string' ? thread.lastMessageText.slice(0, 500) : '',
      typeof thread.lastMessageAt === 'string' ? thread.lastMessageAt : now,
      now,
      now
    ).run();

    const row = await env.DB.prepare('SELECT * FROM job_inquiry_threads WHERE id = ? LIMIT 1').bind(thread.id).first();
    if (!row) return json({ error: 'Could not create this conversation.' }, 503);
    return json({ ok: true, thread: threadReply(row) }, 201);
  } catch {
    return json({ error: 'Could not start this inquiry.' }, 503);
  }
}
