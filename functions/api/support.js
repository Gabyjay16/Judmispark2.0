import { getWalletSession, isSameOrigin, json, readJson } from './wallet/auth/_shared.js';
import { notifyUser } from './push/_webpush.js';
import { parseJsonObject, sanitizeReplyTo, validMediaUrl } from './community/_shared.js';

const MESSAGE_ID_PATTERN = /^[A-Za-z0-9_-]{1,160}$/;

export function isSupportAgent(session) {
  return session?.user?.role === 'admin' || session?.user?.canSendBroadcasts === true;
}

function messageReply(row) {
  const replyTo = row.reply_to_json ? parseJsonObject(row.reply_to_json) : null;
  return {
    id: row.id,
    threadUserId: row.thread_user_id,
    senderId: row.sender_app_user_id,
    senderName: row.sender_name || '',
    senderRole: row.sender_role,
    isAdminSender: row.sender_role === 'admin',
    text: row.text || undefined,
    imageUrl: row.image_url || undefined,
    voiceUrl: row.voice_url || undefined,
    voiceDuration: row.voice_duration != null ? Number(row.voice_duration) : undefined,
    isVoiceNote: Boolean(row.voice_url),
    replyTo: replyTo && replyTo.messageId ? replyTo : undefined,
    readByAdmin: Boolean(row.read_by_admin_at),
    readByUser: Boolean(row.read_by_user_at),
    createdAt: row.created_at
  };
}

async function markThreadRead(env, threadUserId, asAdmin) {
  const now = new Date().toISOString();
  if (asAdmin) {
    await env.DB.prepare(
      `UPDATE support_messages SET read_by_admin_at = ?
        WHERE thread_user_id = ? AND sender_role = 'user' AND read_by_admin_at IS NULL`
    ).bind(now, threadUserId).run().catch(() => undefined);
  } else {
    await env.DB.prepare(
      `UPDATE support_messages SET read_by_user_at = ?
        WHERE thread_user_id = ? AND sender_role = 'admin' AND read_by_user_at IS NULL`
    ).bind(now, threadUserId).run().catch(() => undefined);
  }
}

export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to view support messages.' }, 401);
  const agent = isSupportAgent(session);
  const params = new URL(request.url).searchParams;
  const threadUserId = (params.get('threadUserId') || '').slice(0, 200);

  try {
    if (agent && !threadUserId) {
      const result = await env.DB.prepare(
        'SELECT * FROM support_messages ORDER BY seq DESC LIMIT 500'
      ).all();
      const messages = (result.results || []).map(messageReply);
      return json({ messages });
    }

    const ownerId = agent && threadUserId ? threadUserId : session.app_user_id;
    await markThreadRead(env, ownerId, agent);
    const result = await env.DB.prepare(
      'SELECT * FROM support_messages WHERE thread_user_id = ? ORDER BY seq DESC LIMIT 100'
    ).bind(ownerId).all();
    return json({ messages: (result.results || []).reverse().map(messageReply) });
  } catch {
    return json({ error: 'Support messages are temporarily unavailable.' }, 503);
  }
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to contact support.' }, 401);

  const parsedBody = await readJson(request, 32_768);
  if (parsedBody.error) return json({ error: parsedBody.error }, 400);
  const body = parsedBody.value || {};
  const action = typeof body.action === 'string' ? body.action : 'send';
  const agent = isSupportAgent(session);

  try {
    if (action === 'delete') {
      const messageId = typeof body.messageId === 'string' ? body.messageId.slice(0, 160) : '';
      const target = await env.DB.prepare('SELECT * FROM support_messages WHERE id = ? LIMIT 1').bind(messageId).first();
      if (!target) return json({ error: 'Message not found.' }, 404);
      if (target.sender_app_user_id !== session.app_user_id) {
        return json({ error: 'Only the sender can delete this message.' }, 403);
      }
      await env.DB.prepare('DELETE FROM support_messages WHERE id = ?').bind(messageId).run();
      return json({ ok: true });
    }

    const requestedThread = typeof body.threadUserId === 'string' ? body.threadUserId.trim().slice(0, 200) : '';
    const threadUserId = agent && requestedThread && requestedThread !== session.app_user_id
      ? requestedThread
      : session.app_user_id;
    const senderRole = agent && threadUserId !== session.app_user_id ? 'admin' : 'user';

    const threadUser = await env.DB.prepare(
      'SELECT app_user_id FROM wallet_auth_users WHERE app_user_id = ? LIMIT 1'
    ).bind(threadUserId).first();
    if (!threadUser) return json({ error: 'Member not found.' }, 404);

    const requestedId = typeof body.id === 'string' ? body.id.trim() : '';
    const messageId = MESSAGE_ID_PATTERN.test(requestedId) ? requestedId : `sup_${crypto.randomUUID()}`;
    const existing = await env.DB.prepare('SELECT * FROM support_messages WHERE id = ? LIMIT 1').bind(messageId).first();
    if (existing) {
      if (existing.sender_app_user_id !== session.app_user_id) {
        return json({ error: 'Message id already in use.' }, 409);
      }
      return json({ ok: true, alreadyProcessed: true, message: messageReply(existing) });
    }

    const text = typeof body.text === 'string' ? body.text.trim().slice(0, 4000) : '';
    const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl : '';
    const voiceUrl = typeof body.voiceUrl === 'string' ? body.voiceUrl : '';
    if (imageUrl && !validMediaUrl(imageUrl)) return json({ error: 'Attach a valid photo.' }, 400);
    if (voiceUrl && !validMediaUrl(voiceUrl)) return json({ error: 'Voice note could not be uploaded. Please try again.' }, 400);
    if (!text && !imageUrl && !voiceUrl) return json({ error: 'Write a message first.' }, 400);

    const now = new Date().toISOString();
    const replyTo = sanitizeReplyTo(body.replyTo);
    const inserted = await env.DB.prepare(
      `INSERT INTO support_messages
       (id, thread_user_id, sender_app_user_id, sender_name, sender_role, text, image_url,
        voice_url, voice_duration, reply_to_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING seq, id, thread_user_id, sender_app_user_id, sender_name, sender_role, text,
                 image_url, voice_url, voice_duration, reply_to_json, read_by_admin_at,
                 read_by_user_at, created_at`
    ).bind(
      messageId,
      threadUserId,
      session.app_user_id,
      senderRole === 'admin' ? 'Platform Admin' : (session.user?.displayName || 'Member'),
      senderRole,
      text || null,
      imageUrl || null,
      voiceUrl || null,
      Number.isFinite(Number(body.voiceDuration)) && Number(body.voiceDuration) > 0 ? Math.min(600, Math.round(Number(body.voiceDuration))) : null,
      replyTo ? JSON.stringify(replyTo) : null,
      typeof body.createdAt === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(body.createdAt) ? body.createdAt : now
    ).first();
    if (!inserted) return json({ error: 'Could not send this message.' }, 503);
    const message = messageReply(inserted);
    const preview = message.text || (message.voiceUrl ? '🎙️ Voice note' : '📷 Photo');

    if (senderRole === 'admin') {
      await notifyUser(env, threadUserId, {
        title: 'Platform Admin',
        senderName: 'Platform Admin',
        senderUserId: session.app_user_id,
        preview: `💬 ${preview}`,
        body: `💬 ${preview}`,
        fullBody: preview,
        conversationId: threadUserId,
        tag: `support-${threadUserId}`,
        type: 'admin_support',
        url: '/?tab=support',
        dedupeKey: `support-${message.id}-${threadUserId}`
      }).catch(() => undefined);
    } else {
      const agents = await env.DB.prepare(
        `SELECT app_user_id FROM wallet_auth_users
          WHERE json_extract(profile_json, '$.role') = 'admin'
             OR json_extract(profile_json, '$.canSendBroadcasts') = 1
          LIMIT 20`
      ).all().catch(() => ({ results: [] }));
      for (const agentRow of agents.results || []) {
        if (agentRow.app_user_id === session.app_user_id) continue;
        const senderName = session.user?.displayName || 'A user';
        await notifyUser(env, agentRow.app_user_id, {
          title: `Support message from ${senderName}`,
          senderName,
          senderUserId: session.app_user_id,
          preview: `A user is messaging platform admin: ${preview}`,
          body: `A user is messaging platform admin: ${preview}`,
          fullBody: `A user (${senderName}) sent a support message: ${preview}`,
          conversationId: threadUserId,
          tag: `support-${threadUserId}`,
          type: 'admin_support',
          url: '/?tab=admin&supportThread=' + encodeURIComponent(threadUserId),
          dedupeKey: `support-${message.id}-${agentRow.app_user_id}`
        }).catch(() => undefined);
      }
    }

    return json({ ok: true, message }, 201);
  } catch {
    return json({ error: 'Could not send this support message.' }, 503);
  }
}
