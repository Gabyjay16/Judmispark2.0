import { getWalletSession, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';
import {
  CONVERSATION_ID_PATTERN,
  MATCH_SOURCES,
  canonicalPair,
  conversationReply,
  getConversationByPair,
  loadConversationAggregates
} from './_shared.js';

async function replyFor(env, row, currentUserId) {
  const aggregates = await loadConversationAggregates(env, currentUserId);
  return conversationReply(row, currentUserId, aggregates.get(row.id));
}

export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to view your Match conversations.' }, 401);

  try {
    const result = await env.DB.prepare(
      `SELECT * FROM match_conversations
        WHERE user_a_app_user_id = ? OR user_b_app_user_id = ?
        ORDER BY updated_at DESC
        LIMIT 200`
    ).bind(session.app_user_id, session.app_user_id).all();

    const aggregates = await loadConversationAggregates(env, session.app_user_id);
    return json({
      conversations: (result.results || []).map((row) =>
        conversationReply(row, session.app_user_id, aggregates.get(row.id))
      )
    });
  } catch {
    return json({ error: 'Match conversations are temporarily unavailable.' }, 503);
  }
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to start a Match conversation.' }, 401);

  const parsed = await readJson(request, 8_192);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const body = parsed.value || {};
  const withUserId = typeof body.withUserId === 'string' ? body.withUserId.trim().slice(0, 200) : '';
  const requestedId = typeof body.conversationId === 'string' ? body.conversationId.trim() : '';
  const action = typeof body.action === 'string' ? body.action : '';

  if (!withUserId) return json({ error: 'Choose who to match with.' }, 400);
  if (withUserId === session.app_user_id) return json({ error: 'You cannot match with yourself.' }, 400);

  try {
    const other = await env.DB.prepare(
      'SELECT app_user_id FROM wallet_auth_users WHERE app_user_id = ? LIMIT 1'
    ).bind(withUserId).first();
    if (!other) return json({ error: 'That member was not found.' }, 404);

    const [userA, userB] = canonicalPair(session.app_user_id, withUserId);
    const existing = await getConversationByPair(env, userA, userB);

    if (action === 'block') {
      if (!existing) return json({ error: 'Conversation not found.' }, 404);
      const now = new Date().toISOString();
      await env.DB.prepare(
        `UPDATE match_conversations
            SET status = 'blocked', blocked_by_app_user_id = ?, updated_at = ?
          WHERE id = ?`
      ).bind(session.app_user_id, now, existing.id).run();
      return json({ ok: true, conversation: await replyFor(env, { ...existing, status: 'blocked', blocked_by_app_user_id: session.app_user_id }, session.app_user_id) });
    }

    if (existing) {
      return json({ ok: true, alreadyExists: true, conversation: await replyFor(env, existing, session.app_user_id) });
    }

    const matchSource = MATCH_SOURCES.has(body.matchSource) ? body.matchSource : 'match';
    const conversationId = CONVERSATION_ID_PATTERN.test(requestedId)
      ? requestedId
      : `match_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const lastSenderId = typeof body.lastMessageSenderId === 'string' && body.lastMessageSenderId === session.app_user_id
      ? session.app_user_id
      : matchSource === 'like' ? session.app_user_id : null;
    const lastMessageText = typeof body.lastMessageText === 'string' && body.lastMessageText
      ? body.lastMessageText.slice(0, 200)
      : matchSource === 'like' ? 'Liked profile ❤️' : '';

    const inserted = await env.DB.prepare(
      `INSERT INTO match_conversations
       (id, user_a_app_user_id, user_b_app_user_id, match_source, status,
        last_message_at, last_message_text, last_message_sender_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'active', ?, ?, ?, ?, ?)
       ON CONFLICT(user_a_app_user_id, user_b_app_user_id) DO NOTHING
       RETURNING *`
    ).bind(
      conversationId, userA, userB, matchSource,
      lastSenderId ? now : null, lastMessageText, lastSenderId, now, now
    ).first();

    const row = inserted || await getConversationByPair(env, userA, userB);
    if (!row) return json({ error: 'Could not create this conversation.' }, 503);
    return json({ ok: true, conversation: await replyFor(env, row, session.app_user_id) }, 201);
  } catch {
    return json({ error: 'Could not start this Match conversation.' }, 503);
  }
}
