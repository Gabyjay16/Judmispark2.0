import { getWalletSession, isSameOrigin, json, readJson } from './wallet/auth/_shared.js';
import { notifyUser } from './push/_webpush.js';
import { parseJsonObject, validatePayloadObject } from './community/_shared.js';
import { ITEM_ID_PATTERN } from './collections/_shared.js';

function canBroadcast(session) {
  return session?.user?.role === 'admin' || session?.user?.canSendBroadcasts === true;
}

export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to view announcements.' }, 401);

  try {
    const now = new Date().toISOString();
    const result = await env.DB.prepare(
      `SELECT payload_json FROM broadcasts
        WHERE expires_at IS NULL OR expires_at > ?
        ORDER BY created_at DESC LIMIT 50`
    ).bind(now).all();
    return json({ broadcasts: (result.results || []).map((row) => parseJsonObject(row.payload_json)) });
  } catch {
    return json({ error: 'Announcements are temporarily unavailable.' }, 503);
  }
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to manage announcements.' }, 401);

  const parsed = await readJson(request, 16_384);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const body = parsed.value || {};
  const action = typeof body.action === 'string' ? body.action : 'create';

  try {
    if (action === 'read') {
      const id = typeof body.id === 'string' ? body.id.trim() : '';
      if (!ITEM_ID_PATTERN.test(id)) return json({ error: 'Invalid announcement reference.' }, 400);
      const row = await env.DB.prepare('SELECT payload_json FROM broadcasts WHERE id = ? LIMIT 1').bind(id).first();
      if (!row) return json({ error: 'Announcement not found.' }, 404);
      const broadcast = parseJsonObject(row.payload_json);
      broadcast.readByUserIds = Array.from(new Set([
        ...(Array.isArray(broadcast.readByUserIds) ? broadcast.readByUserIds : []),
        session.app_user_id
      ]));
      await env.DB.prepare('UPDATE broadcasts SET payload_json = ? WHERE id = ?')
        .bind(JSON.stringify(broadcast), id).run();
      return json({ ok: true, broadcast });
    }

    if (!canBroadcast(session)) {
      return json({ error: 'Only admins and broadcast delegates can send announcements.' }, 403);
    }
    const broadcast = body.broadcast;
    if (!validatePayloadObject(broadcast, 16_384)) return json({ error: 'Invalid announcement.' }, 400);
    if (!ITEM_ID_PATTERN.test(String(broadcast.id || ''))) return json({ error: 'Invalid announcement reference.' }, 400);
    const stored = {
      ...broadcast,
      senderId: session.app_user_id,
      senderName: session.user?.displayName || broadcast.senderName || 'Admin',
      readByUserIds: Array.from(new Set([...(Array.isArray(broadcast.readByUserIds) ? broadcast.readByUserIds : []), session.app_user_id]))
    };
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO broadcasts (id, sender_app_user_id, payload_json, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(id) DO NOTHING`
    ).bind(
      stored.id,
      session.app_user_id,
      JSON.stringify(stored),
      typeof stored.expiresAt === 'string' ? stored.expiresAt : null,
      typeof stored.createdAt === 'string' ? stored.createdAt : now
    ).run();

    const users = await env.DB.prepare('SELECT app_user_id FROM wallet_auth_users LIMIT 1000').all().catch(() => ({ results: [] }));
    for (const user of users.results || []) {
      if (user.app_user_id === session.app_user_id) continue;
      await notifyUser(env, user.app_user_id, {
        title: stored.title || 'Announcement',
        senderName: stored.senderName,
        preview: stored.message || '',
        body: stored.message || '',
        fullBody: stored.message || '',
        conversationId: stored.id,
        tag: `broadcast-${stored.id}`,
        type: 'broadcast',
        source: 'Broadcast',
        url: '/'
      }).catch(() => undefined);
    }

    return json({ ok: true, broadcast: stored }, 201);
  } catch {
    return json({ error: 'Could not publish this announcement.' }, 503);
  }
}
