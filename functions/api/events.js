import { getWalletSession, isSameOrigin, json, readJson } from './wallet/auth/_shared.js';
import { ROOM_ID_PATTERN, parseJsonObject, validatePayloadObject } from './community/_shared.js';

export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to view events.' }, 401);

  try {
    const result = await env.DB.prepare(
      'SELECT payload_json FROM events ORDER BY created_at DESC LIMIT 200'
    ).all();
    return json({ events: (result.results || []).map((row) => parseJsonObject(row.payload_json)) });
  } catch {
    return json({ error: 'Events are temporarily unavailable.' }, 503);
  }
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to manage events.' }, 401);

  const parsed = await readJson(request, 65_536);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const body = parsed.value || {};
  const action = typeof body.action === 'string' ? body.action : 'upsert';

  try {
    if (action === 'join') {
      const eventId = typeof body.eventId === 'string' ? body.eventId.trim() : '';
      if (!ROOM_ID_PATTERN.test(eventId)) return json({ error: 'Invalid event.' }, 400);
      const row = await env.DB.prepare('SELECT payload_json FROM events WHERE id = ? LIMIT 1').bind(eventId).first();
      if (!row) return json({ error: 'Event not found on the server.' }, 404);
      const event = parseJsonObject(row.payload_json);
      event.joinedUserIds = Array.from(new Set([
        ...(Array.isArray(event.joinedUserIds) ? event.joinedUserIds : []),
        session.app_user_id
      ]));
      await env.DB.prepare('UPDATE events SET payload_json = ? WHERE id = ?')
        .bind(JSON.stringify(event), eventId).run();
      return json({ ok: true, event });
    }

    const event = body.event;
    if (!validatePayloadObject(event)) return json({ error: 'Invalid event.' }, 400);
    if (!ROOM_ID_PATTERN.test(String(event.id || ''))) return json({ error: 'Invalid event reference.' }, 400);
    const existing = await env.DB.prepare(
      'SELECT creator_app_user_id FROM events WHERE id = ? LIMIT 1'
    ).bind(event.id).first();
    if (existing && existing.creator_app_user_id !== session.app_user_id) {
      return json({ error: 'Only the event creator can update this event.' }, 403);
    }
    if (!existing && event.creatorId !== session.app_user_id) {
      return json({ error: 'Events can only be created as yourself.' }, 403);
    }
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO events (id, creator_app_user_id, payload_json, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json, expires_at = excluded.expires_at`
    ).bind(
      event.id,
      session.app_user_id,
      JSON.stringify(event),
      typeof event.createdAt === 'string' ? event.createdAt : now,
      typeof event.expiresAt === 'string' ? event.expiresAt : null
    ).run();
    return json({ ok: true, event }, 201);
  } catch {
    return json({ error: 'Could not save this event.' }, 503);
  }
}
