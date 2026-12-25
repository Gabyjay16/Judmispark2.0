import { getWalletSession, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';
import { notifyUser } from '../push/_webpush.js';
import {
  CHAT_KINDS,
  MESSAGE_ID_PATTERN,
  ROOM_ID_PATTERN,
  messageReply,
  parseJsonObject,
  previewFor,
  sanitizeReplyTo,
  validMediaUrl
} from './_shared.js';

function parseChatTarget(body) {
  const kind = typeof body?.kind === 'string' ? body.kind : '';
  const roomId = typeof body?.roomId === 'string' ? body.roomId.trim().slice(0, 160) : '';
  if (!CHAT_KINDS.has(kind)) return { error: 'Invalid chat type.' };
  if (!ROOM_ID_PATTERN.test(roomId)) return { error: 'Invalid chat room.' };
  return { kind, roomId };
}

async function getPageThread(env, threadId) {
  return env.DB.prepare('SELECT * FROM page_chat_threads WHERE id = ? LIMIT 1').bind(threadId).first();
}

function isPageParticipant(thread, appUserId) {
  return thread.visitor_app_user_id === appUserId || thread.owner_app_user_id === appUserId;
}

export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to view chat messages.' }, 401);

  const params = new URL(request.url).searchParams;
  const kind = params.get('kind') || '';
  const roomId = params.get('roomId') || '';
  if (!CHAT_KINDS.has(kind) || !ROOM_ID_PATTERN.test(roomId)) {
    return json({ error: 'Invalid chat room.' }, 400);
  }
  const afterSeqRaw = Number(params.get('afterSeq') || 0);
  const afterSeq = Number.isSafeInteger(afterSeqRaw) && afterSeqRaw > 0 ? afterSeqRaw : 0;

  try {
    if (kind === 'page') {
      const thread = await getPageThread(env, roomId);
      if (!thread) return json({ error: 'Conversation not found.' }, 404);
      if (!isPageParticipant(thread, session.app_user_id)) {
        return json({ error: 'You are not part of this conversation.' }, 403);
      }
    }

    let rows;
    if (afterSeq > 0) {
      const result = await env.DB.prepare(
        `SELECT * FROM community_messages
          WHERE kind = ? AND room_id = ? AND seq > ?
          ORDER BY seq ASC LIMIT 200`
      ).bind(kind, roomId, afterSeq).all();
      rows = result.results || [];
    } else {
      const result = await env.DB.prepare(
        `SELECT * FROM community_messages
          WHERE kind = ? AND room_id = ?
          ORDER BY seq DESC LIMIT 100`
      ).bind(kind, roomId).all();
      rows = (result.results || []).reverse();
    }

    if (kind === 'trip') {
      rows = rows.filter((row) =>
        row.channel !== 'private' ||
        row.sender_app_user_id === session.app_user_id ||
        row.receiver_app_user_id === session.app_user_id
      );
    }

    const messages = rows.map(messageReply);
    return json({ messages, latestSeq: messages.length ? messages[messages.length - 1].seq : afterSeq });
  } catch {
    return json({ error: 'Chat messages are temporarily unavailable.' }, 503);
  }
}

async function ensurePageThread(env, session, roomId, threadInput) {
  const existing = await getPageThread(env, roomId);
  if (existing) return { thread: existing };
  if (!threadInput || typeof threadInput !== 'object') return { status: 404, error: 'Conversation not found.' };
  const visitorId = typeof threadInput.visitorId === 'string' ? threadInput.visitorId.slice(0, 200) : '';
  const ownerId = typeof threadInput.ownerId === 'string' ? threadInput.ownerId.slice(0, 200) : '';
  if (!visitorId || !ownerId || visitorId === ownerId) return { status: 400, error: 'Invalid page conversation.' };
  if (session.app_user_id !== visitorId && session.app_user_id !== ownerId) {
    return { status: 403, error: 'You are not part of this conversation.' };
  }
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO page_chat_threads
     (id, page_id, page_name, page_avatar, visitor_app_user_id, visitor_name, owner_app_user_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO NOTHING`
  ).bind(
    roomId,
    typeof threadInput.pageId === 'string' ? threadInput.pageId.slice(0, 160) : '',
    typeof threadInput.pageName === 'string' ? threadInput.pageName.slice(0, 200) : '',
    typeof threadInput.pageAvatar === 'string' ? threadInput.pageAvatar.slice(0, 2048) : '',
    visitorId,
    typeof threadInput.visitorName === 'string' ? threadInput.visitorName.slice(0, 200) : '',
    ownerId,
    now,
    now
  ).run();
  return { thread: await getPageThread(env, roomId) };
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to use chat.' }, 401);

  const parsedBody = await readJson(request, 32_768);
  if (parsedBody.error) return json({ error: parsedBody.error }, 400);
  const body = parsedBody.value || {};
  const target = parseChatTarget(body);
  if (target.error) return json({ error: target.error }, 400);
  const { kind, roomId } = target;
  const action = typeof body.action === 'string' ? body.action : 'send';

  try {
    let thread = null;
    if (kind === 'page') {
      const ensured = await ensurePageThread(env, session, roomId, body.thread);
      if (ensured.error) return json({ error: ensured.error }, ensured.status);
      thread = ensured.thread;
      if (!thread || !isPageParticipant(thread, session.app_user_id)) {
        return json({ error: 'You are not part of this conversation.' }, 403);
      }
    }

    if (action === 'read') {
      const now = new Date().toISOString();
      if (kind === 'trip') {
        await env.DB.prepare(
          `UPDATE community_messages SET read_at = ?
            WHERE kind = ? AND room_id = ? AND sender_app_user_id <> ?
              AND (channel IS NULL OR channel <> 'private' OR receiver_app_user_id = ?)
              AND read_at IS NULL`
        ).bind(now, kind, roomId, session.app_user_id, session.app_user_id).run();
      } else {
        await env.DB.prepare(
          `UPDATE community_messages SET read_at = ?
            WHERE kind = ? AND room_id = ? AND sender_app_user_id <> ? AND read_at IS NULL`
        ).bind(now, kind, roomId, session.app_user_id).run();
      }
      return json({ ok: true });
    }

    if (action === 'delete') {
      const messageId = typeof body.messageId === 'string' ? body.messageId.slice(0, 160) : '';
      const targetRow = await env.DB.prepare(
        'SELECT * FROM community_messages WHERE id = ? AND kind = ? AND room_id = ? LIMIT 1'
      ).bind(messageId, kind, roomId).first();
      if (!targetRow) return json({ error: 'Message not found.' }, 404);
      if (targetRow.sender_app_user_id !== session.app_user_id) {
        return json({ error: 'Only the sender can delete this message.' }, 403);
      }
      await env.DB.prepare('DELETE FROM community_messages WHERE id = ?').bind(messageId).run();
      if (kind === 'page' && thread) {
        const latest = await env.DB.prepare(
          'SELECT * FROM community_messages WHERE kind = ? AND room_id = ? ORDER BY seq DESC LIMIT 1'
        ).bind(kind, roomId).first();
        await env.DB.prepare(
          'UPDATE page_chat_threads SET last_message_text = ?, last_message_at = ?, updated_at = ? WHERE id = ?'
        ).bind(
          latest ? (latest.text || 'Message deleted') : 'Message deleted',
          latest ? latest.created_at : thread.last_message_at,
          new Date().toISOString(),
          roomId
        ).run();
      }
      return json({ ok: true });
    }

    // ---- send ----
    const requestedId = typeof body.id === 'string' ? body.id.trim() : '';
    const messageId = MESSAGE_ID_PATTERN.test(requestedId) ? requestedId : `msg_${crypto.randomUUID()}`;
    const existing = await env.DB.prepare(
      'SELECT * FROM community_messages WHERE id = ? LIMIT 1'
    ).bind(messageId).first();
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

    const channel = kind === 'trip'
      ? (body.channel === 'private' ? 'private' : 'forum')
      : null;
    const receiverId = typeof body.receiverId === 'string' && body.receiverId ? body.receiverId.slice(0, 200) : null;
    const voiceDuration = Number.isFinite(Number(body.voiceDuration)) && Number(body.voiceDuration) > 0
      ? Math.min(600, Math.round(Number(body.voiceDuration)))
      : null;
    const senderName = session.user?.displayName || 'JudmiSpark Member';
    const senderPhoto = session.user?.profilePicture || '';
    const replyTo = sanitizeReplyTo(body.replyTo);
    const now = new Date().toISOString();
    const createdAt = typeof body.createdAt === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(body.createdAt)
      ? body.createdAt
      : now;

    const inserted = await env.DB.prepare(
      `INSERT INTO community_messages
       (id, kind, room_id, sender_app_user_id, sender_name, sender_photo, receiver_app_user_id,
        channel, text, image_url, voice_url, voice_duration, reply_to_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING seq, id, kind, room_id, sender_app_user_id, sender_name, sender_photo,
                 receiver_app_user_id, channel, text, image_url, voice_url, voice_duration,
                 reply_to_json, created_at`
    ).bind(
      messageId, kind, roomId, session.app_user_id, senderName, senderPhoto,
      receiverId, channel, text || null, imageUrl || null, voiceUrl || null,
      voiceDuration, replyTo ? JSON.stringify(replyTo) : null, createdAt
    ).first();
    if (!inserted) return json({ error: 'Could not send this message.' }, 503);
    const message = messageReply(inserted);
    const preview = previewFor(message.text, message.imageUrl, message.voiceUrl);

    if (kind === 'page' && thread) {
      await env.DB.prepare(
        'UPDATE page_chat_threads SET last_message_text = ?, last_message_at = ?, updated_at = ? WHERE id = ?'
      ).bind(message.text || preview, message.createdAt, now, roomId).run();
      const recipientId = thread.visitor_app_user_id === session.app_user_id
        ? thread.owner_app_user_id
        : thread.visitor_app_user_id;
      await notifyUser(env, recipientId, {
        title: senderName,
        senderName,
        senderUserId: session.app_user_id,
        preview: `${senderName}: ${preview}`,
        body: `${senderName}: ${preview}`,
        fullBody: preview,
        conversationId: roomId,
        tag: `page-${roomId}`,
        type: 'page_message',
        dedupeKey: `page-${message.id}`,
        url: `/?tab=lifestyle&threadId=${encodeURIComponent(roomId)}`
      }).catch(() => undefined);
    } else if (kind === 'event') {
      const eventRow = await env.DB.prepare(
        'SELECT payload_json FROM events WHERE id = ? LIMIT 1'
      ).bind(roomId).first().catch(() => null);
      const joined = eventRow ? parseJsonObject(eventRow.payload_json).joinedUserIds : [];
      const recipients = (Array.isArray(joined) ? joined : [])
        .filter((id) => typeof id === 'string' && id !== session.app_user_id)
        .slice(0, 50);
      for (const recipientId of recipients) {
        await notifyUser(env, recipientId, {
          title: senderName,
          senderName,
          senderUserId: session.app_user_id,
          preview,
          body: preview,
          fullBody: preview,
          conversationId: `event_${roomId}`,
          tag: `event-${roomId}`,
          type: 'message',
          dedupeKey: `event-${message.id}`,
          url: `/?tab=events&eventChat=${encodeURIComponent(roomId)}`
        }).catch(() => undefined);
      }
    }
    // Trip chats keep their existing per-participant push mirroring on the
    // sender's device (storage.addTripChatMessage), so no server push here.

    return json({ ok: true, message }, 201);
  } catch {
    return json({ error: 'Could not send this message.' }, 503);
  }
}
