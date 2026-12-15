import { getWalletSession, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';
import { ROOM_ID_PATTERN } from './_shared.js';

function threadReply(row) {
  return {
    id: row.id,
    pageId: row.page_id,
    pageName: row.page_name || '',
    pageAvatar: row.page_avatar || '',
    visitorId: row.visitor_app_user_id,
    visitorName: row.visitor_name || '',
    ownerId: row.owner_app_user_id,
    lastMessageText: row.last_message_text || '',
    lastMessageAt: row.last_message_at || row.created_at
  };
}

export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to view page conversations.' }, 401);

  try {
    const result = await env.DB.prepare(
      `SELECT * FROM page_chat_threads
        WHERE visitor_app_user_id = ? OR owner_app_user_id = ?
        ORDER BY updated_at DESC
        LIMIT 200`
    ).bind(session.app_user_id, session.app_user_id).all();
    return json({ threads: (result.results || []).map(threadReply) });
  } catch {
    return json({ error: 'Page conversations are temporarily unavailable.' }, 503);
  }
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to start a page conversation.' }, 401);

  const parsed = await readJson(request, 8_192);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const thread = parsed.value?.thread || {};
  const id = typeof thread.id === 'string' ? thread.id.trim() : '';
  const visitorId = typeof thread.visitorId === 'string' ? thread.visitorId.slice(0, 200) : '';
  const ownerId = typeof thread.ownerId === 'string' ? thread.ownerId.slice(0, 200) : '';
  if (!ROOM_ID_PATTERN.test(id)) return json({ error: 'Invalid conversation reference.' }, 400);
  if (!visitorId || !ownerId || visitorId === ownerId) return json({ error: 'Invalid page conversation.' }, 400);
  if (session.app_user_id !== visitorId && session.app_user_id !== ownerId) {
    return json({ error: 'You are not part of this conversation.' }, 403);
  }

  try {
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO page_chat_threads
       (id, page_id, page_name, page_avatar, visitor_app_user_id, visitor_name, owner_app_user_id,
        last_message_text, last_message_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO NOTHING`
    ).bind(
      id,
      typeof thread.pageId === 'string' ? thread.pageId.slice(0, 160) : '',
      typeof thread.pageName === 'string' ? thread.pageName.slice(0, 200) : '',
      typeof thread.pageAvatar === 'string' ? thread.pageAvatar.slice(0, 2048) : '',
      visitorId,
      typeof thread.visitorName === 'string' ? thread.visitorName.slice(0, 200) : '',
      ownerId,
      typeof thread.lastMessageText === 'string' ? thread.lastMessageText.slice(0, 500) : '',
      typeof thread.lastMessageAt === 'string' ? thread.lastMessageAt : now,
      now,
      now
    ).run();

    const row = await env.DB.prepare('SELECT * FROM page_chat_threads WHERE id = ? LIMIT 1').bind(id).first();
    if (!row) return json({ error: 'Could not create this conversation.' }, 503);
    return json({ ok: true, thread: threadReply(row) }, 201);
  } catch {
    return json({ error: 'Could not start this page conversation.' }, 503);
  }
}
