import { getWalletSession, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';
import { notifyUser } from '../push/_webpush.js';
import {
  MESSAGE_ID_PATTERN,
  canonicalPair,
  getConversationById,
  getConversationByPair,
  isParticipant,
  messageReply,
  otherParticipant,
  parseJsonObject,
  previewForMessage
} from './_shared.js';

function validMediaUrl(value) {
  if (typeof value !== 'string' || !value || value.length > 2048) return false;
  if (/^\/api\/media\/[A-Za-z0-9_-]{1,200}(?:\?.*)?$/.test(value)) return true;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

function sanitizeReplyTo(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const messageId = typeof value.messageId === 'string' ? value.messageId.slice(0, 140) : '';
  if (!messageId) return null;
  return {
    messageId,
    senderName: typeof value.senderName === 'string' ? value.senderName.slice(0, 100) : '',
    textPreview: typeof value.textPreview === 'string' ? value.textPreview.slice(0, 300) : ''
  };
}

async function stableFallbackMessageId(seed) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(seed || '')));
  const hex = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
  return `msg_fb_${hex.slice(0, 32)}`;
}

async function assertParticipant(env, session, conversationId) {
  const conversation = await getConversationById(env, conversationId);
  if (!conversation) return { status: 404, error: 'Conversation not found.' };
  if (!isParticipant(conversation, session.app_user_id)) {
    return { status: 403, error: 'You are not part of this conversation.' };
  }
  return { conversation };
}

export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to view Match messages.' }, 401);

  const params = new URL(request.url).searchParams;
  const conversationId = (params.get('conversationId') || '').slice(0, 200);
  if (!conversationId) return json({ error: 'Missing conversation.' }, 400);
  const afterSeqRaw = Number(params.get('afterSeq') || 0);
  const afterSeq = Number.isSafeInteger(afterSeqRaw) && afterSeqRaw > 0 ? afterSeqRaw : 0;

  try {
    const check = await assertParticipant(env, session, conversationId);
    if (check.error) return json({ error: check.error }, check.status);

    let rows;
    if (afterSeq > 0) {
      const result = await env.DB.prepare(
        `SELECT * FROM match_messages
          WHERE conversation_id = ? AND seq > ?
          ORDER BY seq ASC LIMIT 200`
      ).bind(conversationId, afterSeq).all();
      rows = result.results || [];
    } else {
      const result = await env.DB.prepare(
        `SELECT * FROM match_messages
          WHERE conversation_id = ?
          ORDER BY seq DESC LIMIT 100`
      ).bind(conversationId).all();
      rows = (result.results || []).reverse();
    }

    const messages = rows.map(messageReply);

    // Read receipts: marking messages as read (read_at) does not change seq, so
    // an afterSeq-only poll never sees the update. Return the ids of every read
    // message sent by the other party so the sender can flip single ticks to
    // double ticks live, without waiting for a full remount.
    let readIds = [];
    try {
      const readResult = await env.DB.prepare(
        `SELECT id FROM match_messages
          WHERE conversation_id = ? AND sender_app_user_id = ? AND read_at IS NOT NULL
          ORDER BY seq DESC LIMIT 300`
      ).bind(conversationId, session.app_user_id).all();
      readIds = (readResult.results || []).map((r) => r.id);
    } catch {
      // Read receipts are best-effort.
    }

    return json({
      messages,
      readIds,
      latestSeq: messages.length ? messages[messages.length - 1].seq : afterSeq
    });
  } catch {
    return json({ error: 'Match messages are temporarily unavailable.' }, 503);
  }
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to use Match chat.' }, 401);

  const parsedBody = await readJson(request, 32_768);
  if (parsedBody.error) return json({ error: parsedBody.error }, 400);
  const body = parsedBody.value || {};
  const conversationId = typeof body.conversationId === 'string' ? body.conversationId.trim().slice(0, 200) : '';
  const action = typeof body.action === 'string' ? body.action : 'send';
  if (!conversationId) return json({ error: 'Missing conversation.' }, 400);

  try {
    let check = await assertParticipant(env, session, conversationId);

    // Create-if-missing path used by offline-queued local messages and
    // greeting flows: the other participant is named and the pair is known.
    if (check.status === 404 && typeof body.withUserId === 'string' && body.withUserId) {
      const withUserId = body.withUserId.trim().slice(0, 200);
      if (withUserId !== session.app_user_id) {
        const [userA, userB] = canonicalPair(session.app_user_id, withUserId);
        const existingPair = await getConversationByPair(env, userA, userB);
        if (existingPair) {
          check = isParticipant(existingPair, session.app_user_id)
            ? { conversation: existingPair }
            : { status: 403, error: 'You are not part of this conversation.' };
        } else {
          const other = await env.DB.prepare(
            'SELECT app_user_id FROM wallet_auth_users WHERE app_user_id = ? LIMIT 1'
          ).bind(withUserId).first();
          if (other) {
            const now = new Date().toISOString();
            await env.DB.prepare(
              `INSERT INTO match_conversations
               (id, user_a_app_user_id, user_b_app_user_id, match_source, status, created_at, updated_at)
               VALUES (?, ?, ?, 'match', 'active', ?, ?)
               ON CONFLICT DO NOTHING`
            ).bind(conversationId, userA, userB, now, now).run();
            const resolved = (await getConversationById(env, conversationId)) || (await getConversationByPair(env, userA, userB));
            if (resolved) {
              check = isParticipant(resolved, session.app_user_id)
                ? { conversation: resolved }
                : { status: 403, error: 'You are not part of this conversation.' };
            }
          }
        }
      }
    }
    if (check.error) return json({ error: check.error }, check.status);
    const conversation = check.conversation;
    const effectiveConversationId = conversation.id;
    const receiverId = otherParticipant(conversation, session.app_user_id);

    if (action === 'read') {
      const now = new Date().toISOString();
      await env.DB.prepare(
        `UPDATE match_messages SET read_at = ?
          WHERE conversation_id = ? AND receiver_app_user_id = ? AND read_at IS NULL`
      ).bind(now, effectiveConversationId, session.app_user_id).run();
      return json({ ok: true });
    }

    if (action === 'delete') {
      const messageId = typeof body.messageId === 'string' ? body.messageId.slice(0, 200) : '';
      const target = await env.DB.prepare(
        'SELECT * FROM match_messages WHERE id = ? AND conversation_id = ? LIMIT 1'
      ).bind(messageId, effectiveConversationId).first();
      if (!target) return json({ error: 'Message not found.' }, 404);
      if (target.sender_app_user_id !== session.app_user_id) {
        return json({ error: 'Only the sender can delete this message.' }, 403);
      }
      await env.DB.prepare('DELETE FROM match_messages WHERE id = ?').bind(messageId).run();
      const latest = await env.DB.prepare(
        'SELECT * FROM match_messages WHERE conversation_id = ? ORDER BY seq DESC LIMIT 1'
      ).bind(effectiveConversationId).first();
      const now = new Date().toISOString();
      await env.DB.prepare(
        `UPDATE match_conversations
            SET last_message_at = ?, last_message_text = ?, last_message_sender_id = ?, updated_at = ?
          WHERE id = ?`
      ).bind(
        latest ? latest.created_at : now,
        latest ? previewForMessage(messageReply(latest)) : 'Message deleted',
        latest ? latest.sender_app_user_id : null,
        now,
        effectiveConversationId
      ).run();
      return json({ ok: true });
    }

    // Only fully registered members may reply/send in Match. Incomplete simple-
    // registration users may view a received double-tap / like message, but cannot
    // use text, photo or voice reply controls until profile completion is finished.
    if (action === 'send' || action === 'sendVoice') {
      const senderRow = await env.DB.prepare(
        'SELECT profile_json FROM wallet_auth_users WHERE app_user_id = ? LIMIT 1'
      ).bind(session.app_user_id).first();
      let senderProfile = {};
      try { senderProfile = JSON.parse(senderRow?.profile_json || '{}') || {}; } catch { senderProfile = {}; }
      const senderFull = senderProfile.registrationTier === 'full' || senderProfile.profileCompleted === true;
      if (!senderFull) {
        return json({ error: 'Complete full registration before replying in Match.' }, 403);
      }
    }

    // ---- send ----
    if (conversation.status === 'blocked') {
      return json({ error: 'Messaging is disabled because this user is blocked.' }, 409);
    }

    const requestedId = typeof body.id === 'string' ? body.id.trim() : '';
    // Deterministic fallback: replaying the same payload after a refresh must
    // map to the SAME server id (and hit the already-processed guard below),
    // never mint a fresh UUID that would insert and notify again.
    const messageId = MESSAGE_ID_PATTERN.test(requestedId)
      ? requestedId
      : await stableFallbackMessageId([
          session.app_user_id, effectiveConversationId, requestedId,
          body.createdAt || '', body.text || '', body.imageUrl || '', body.voiceUrl || ''
        ].join('|'));

    const existing = await env.DB.prepare(
      'SELECT * FROM match_messages WHERE id = ? LIMIT 1'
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
    const isVoiceNote = body.isVoiceNote === true;
    const voiceDuration = Number.isFinite(Number(body.voiceDuration)) && Number(body.voiceDuration) > 0
      ? Math.min(600, Math.round(Number(body.voiceDuration)))
      : null;

    if (imageUrl && !validMediaUrl(imageUrl)) return json({ error: 'Attach a valid photo.' }, 400);
    if (isVoiceNote && !validMediaUrl(voiceUrl)) {
      return json({ error: 'Voice note could not be uploaded. Please try again.' }, 400);
    }
    if (!text && !imageUrl && !voiceUrl) return json({ error: 'Write a message first.' }, 400);

    // 5-message voice rule, enforced server-side per sender: after sending
    // 5 messages, only that sender must send a voice note to keep texting.
    // The other participant's quota is completely separate.
    const counts = await env.DB.prepare(
      `SELECT sender_app_user_id, COUNT(*) AS cnt, MAX(is_voice_note) AS voice
         FROM match_messages WHERE conversation_id = ? GROUP BY sender_app_user_id`
    ).bind(effectiveConversationId).all();
    const bySender = new Map((counts.results || []).map((row) => [row.sender_app_user_id, row]));
    const myCount = Number(bySender.get(session.app_user_id)?.cnt || 0);
    const myVoice = Number(bySender.get(session.app_user_id)?.voice || 0) === 1;
    if (myCount >= 5 && !myVoice && !isVoiceNote) {
      return json({ error: 'You have sent 5 messages. Send a voice note to continue texting.' }, 409);
    }

    const replyTo = sanitizeReplyTo(body.replyTo);
    const now = new Date().toISOString();
    const inserted = await env.DB.prepare(
      `INSERT INTO match_messages
       (id, conversation_id, sender_app_user_id, receiver_app_user_id, text, voice_url,
        voice_duration, image_url, is_voice_note, reply_to_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING seq, id, conversation_id, sender_app_user_id, receiver_app_user_id, text,
                 voice_url, voice_duration, image_url, is_voice_note, reply_to_json,
                 is_system_message, read_at, created_at`
    ).bind(
      messageId,
      effectiveConversationId,
      session.app_user_id,
      receiverId,
      text || null,
      isVoiceNote ? voiceUrl : (voiceUrl || null),
      isVoiceNote ? voiceDuration : null,
      imageUrl || null,
      isVoiceNote ? 1 : 0,
      replyTo ? JSON.stringify(replyTo) : null,
      typeof body.createdAt === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(body.createdAt) ? body.createdAt : now
    ).first();
    if (!inserted) return json({ error: 'Could not send this message.' }, 503);

    const message = messageReply(inserted);
    await env.DB.prepare(
      `UPDATE match_conversations
          SET last_message_at = ?, last_message_text = ?, last_message_sender_id = ?, updated_at = ?
        WHERE id = ?`
    ).bind(message.createdAt, previewForMessage(message), session.app_user_id, now, effectiveConversationId).run();

    const senderName = session.user?.displayName || 'JudmiSpark Member';
    const preview = message.isVoiceNote
      ? '🎙️ Voice note'
      : message.imageUrl
        ? (message.text ? `📷 ${message.text}` : '📷 Photo')
        : (message.text || 'New message');
    await notifyUser(env, receiverId, {
      title: senderName,
      senderName,
      senderUserId: session.app_user_id,
      preview,
      body: preview,
      fullBody: preview,
      conversationId: effectiveConversationId,
      tag: `match-${effectiveConversationId}`,
      type: 'message',
      url: `/?tab=match&conversation=${encodeURIComponent(effectiveConversationId)}`,
      // A refresh/hydration re-sync of this same message id must not re-alert.
      dedupeKey: `match-${message.id}`
    }).catch(() => undefined);

    return json({ ok: true, message }, 201);
  } catch {
    return json({ error: 'Could not send this message.' }, 503);
  }
}
