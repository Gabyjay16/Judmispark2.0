import { getWalletSession, isSameOrigin, json, readJson } from './wallet/auth/_shared.js';
import { notifyUser } from './push/_webpush.js';
import { parseJsonObject, sanitizeReplyTo, validMediaUrl } from './community/_shared.js';
import { ITEM_ID_PATTERN } from './collections/_shared.js';
import { threadReply } from './job-inquiries.js';

function messageReply(row) {
  const replyTo = row.reply_to_json ? parseJsonObject(row.reply_to_json) : null;
  return {
    id: row.id,
    seq: Number(row.seq),
    threadId: row.thread_id,
    senderId: row.sender_app_user_id,
    senderName: row.sender_name || '',
    text: row.text || undefined,
    imageUrl: row.image_url || undefined,
    attachmentUrl: row.attachment_url || undefined,
    attachmentName: row.attachment_name || undefined,
    voiceUrl: row.voice_url || undefined,
    voiceDuration: row.voice_duration != null ? Number(row.voice_duration) : undefined,
    isVoiceNote: Boolean(row.is_voice_note),
    replyTo: replyTo && replyTo.messageId ? replyTo : undefined,
    read: Boolean(row.read_at),
    createdAt: row.created_at
  };
}

async function getThread(env, threadId) {
  return env.DB.prepare('SELECT * FROM job_inquiry_threads WHERE id = ? LIMIT 1').bind(threadId).first();
}

function isParticipant(thread, appUserId) {
  return thread.owner_app_user_id === appUserId || thread.applicant_app_user_id === appUserId;
}

export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to view listing messages.' }, 401);

  const threadId = (new URL(request.url).searchParams.get('threadId') || '').slice(0, 160);
  if (!ITEM_ID_PATTERN.test(threadId)) return json({ error: 'Invalid conversation.' }, 400);

  try {
    const thread = await getThread(env, threadId);
    if (!thread) return json({ error: 'Conversation not found.' }, 404);
    if (!isParticipant(thread, session.app_user_id)) {
      return json({ error: 'You are not part of this conversation.' }, 403);
    }
    const result = await env.DB.prepare(
      'SELECT * FROM job_inquiry_messages WHERE thread_id = ? ORDER BY seq DESC LIMIT 100'
    ).bind(threadId).all();
    return json({ messages: (result.results || []).reverse().map(messageReply), thread: threadReply(thread) });
  } catch {
    return json({ error: 'Listing messages are temporarily unavailable.' }, 503);
  }
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to message about a listing.' }, 401);

  const parsedBody = await readJson(request, 32_768);
  if (parsedBody.error) return json({ error: parsedBody.error }, 400);
  const body = parsedBody.value || {};
  const threadId = typeof body.threadId === 'string' ? body.threadId.trim().slice(0, 160) : '';
  if (!ITEM_ID_PATTERN.test(threadId)) return json({ error: 'Invalid conversation.' }, 400);
  const action = typeof body.action === 'string' ? body.action : 'send';

  try {
    let thread = await getThread(env, threadId);

    if (!thread && action === 'send' && body.thread && typeof body.thread === 'object') {
      const t = body.thread;
      const ownerId = typeof t.ownerId === 'string' ? t.ownerId.slice(0, 200) : '';
      const applicantId = typeof t.applicantId === 'string' ? t.applicantId.slice(0, 200) : '';
      if (!ownerId || !applicantId || ownerId === applicantId) {
        return json({ error: 'Invalid inquiry participants.' }, 400);
      }
      if (session.app_user_id !== ownerId && session.app_user_id !== applicantId) {
        return json({ error: 'You are not part of this conversation.' }, 403);
      }
      const now = new Date().toISOString();
      await env.DB.prepare(
        `INSERT INTO job_inquiry_threads
         (id, listing_type, listing_id, owner_app_user_id, applicant_app_user_id, payload_json,
          last_message_text, last_message_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO NOTHING`
      ).bind(
        threadId,
        t.listingType === 'service' ? 'service' : 'job',
        typeof t.listingId === 'string' ? t.listingId.slice(0, 160) : '',
        ownerId,
        applicantId,
        JSON.stringify(t),
        '',
        now,
        now,
        now
      ).run();
      thread = await getThread(env, threadId);
    }

    if (!thread) return json({ error: 'Conversation not found.' }, 404);
    if (!isParticipant(thread, session.app_user_id)) {
      return json({ error: 'You are not part of this conversation.' }, 403);
    }

    if (action === 'read') {
      const now = new Date().toISOString();
      await env.DB.prepare(
        `UPDATE job_inquiry_messages SET read_at = ?
          WHERE thread_id = ? AND sender_app_user_id <> ? AND read_at IS NULL`
      ).bind(now, threadId, session.app_user_id).run();
      return json({ ok: true });
    }

    if (action === 'delete') {
      const messageId = typeof body.messageId === 'string' ? body.messageId.slice(0, 160) : '';
      const target = await env.DB.prepare(
        'SELECT * FROM job_inquiry_messages WHERE id = ? AND thread_id = ? LIMIT 1'
      ).bind(messageId, threadId).first();
      if (!target) return json({ error: 'Message not found.' }, 404);
      if (target.sender_app_user_id !== session.app_user_id) {
        return json({ error: 'Only the sender can delete this message.' }, 403);
      }
      await env.DB.prepare('DELETE FROM job_inquiry_messages WHERE id = ?').bind(messageId).run();
      const latest = await env.DB.prepare(
        'SELECT * FROM job_inquiry_messages WHERE thread_id = ? ORDER BY seq DESC LIMIT 1'
      ).bind(threadId).first();
      await env.DB.prepare(
        'UPDATE job_inquiry_threads SET last_message_text = ?, last_message_at = ?, updated_at = ? WHERE id = ?'
      ).bind(
        latest ? (latest.text || 'Message deleted') : 'Message deleted',
        latest ? latest.created_at : thread.last_message_at,
        new Date().toISOString(),
        threadId
      ).run();
      return json({ ok: true });
    }

    const requestedId = typeof body.id === 'string' ? body.id.trim() : '';
    const messageId = ITEM_ID_PATTERN.test(requestedId) && requestedId.startsWith('msg')
      ? requestedId
      : `msg_${crypto.randomUUID()}`;
    const existing = await env.DB.prepare(
      'SELECT * FROM job_inquiry_messages WHERE id = ? LIMIT 1'
    ).bind(messageId).first();
    if (existing) {
      if (existing.sender_app_user_id !== session.app_user_id) {
        return json({ error: 'Message id already in use.' }, 409);
      }
      return json({ ok: true, alreadyProcessed: true, message: messageReply(existing) });
    }

    const text = typeof body.text === 'string' ? body.text.trim().slice(0, 4000) : '';
    const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl : '';
    const attachmentUrl = typeof body.attachmentUrl === 'string' ? body.attachmentUrl : '';
    const voiceUrl = typeof body.voiceUrl === 'string' ? body.voiceUrl : '';
    if (imageUrl && !validMediaUrl(imageUrl)) return json({ error: 'Attach a valid photo.' }, 400);
    if (attachmentUrl && !validMediaUrl(attachmentUrl)) return json({ error: 'Attach a valid file.' }, 400);
    if (voiceUrl && !validMediaUrl(voiceUrl)) return json({ error: 'Voice note could not be uploaded. Please try again.' }, 400);
    if (!text && !imageUrl && !attachmentUrl && !voiceUrl) return json({ error: 'Write a message first.' }, 400);

    const senderName = session.user?.displayName || 'JudmiSpark Member';
    const now = new Date().toISOString();
    const inserted = await env.DB.prepare(
      `INSERT INTO job_inquiry_messages
       (id, thread_id, sender_app_user_id, sender_name, text, image_url, attachment_url,
        attachment_name, voice_url, voice_duration, is_voice_note, reply_to_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING seq, id, thread_id, sender_app_user_id, sender_name, text, image_url,
                 attachment_url, attachment_name, voice_url, voice_duration, is_voice_note,
                 reply_to_json, created_at`
    ).bind(
      messageId,
      threadId,
      session.app_user_id,
      senderName,
      text || null,
      imageUrl || null,
      attachmentUrl || null,
      typeof body.attachmentName === 'string' ? body.attachmentName.slice(0, 200) : null,
      voiceUrl || null,
      Number.isFinite(Number(body.voiceDuration)) && Number(body.voiceDuration) > 0 ? Math.min(600, Math.round(Number(body.voiceDuration))) : null,
      voiceUrl ? 1 : 0,
      sanitizeReplyTo(body.replyTo) ? JSON.stringify(sanitizeReplyTo(body.replyTo)) : null,
      typeof body.createdAt === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(body.createdAt) ? body.createdAt : now
    ).first();
    if (!inserted) return json({ error: 'Could not send this message.' }, 503);
    const message = messageReply(inserted);

    const preview = message.text || (message.voiceUrl ? '🎙️ Voice note' : message.imageUrl ? '📷 Photo' : '📎 Attachment');
    await env.DB.prepare(
      'UPDATE job_inquiry_threads SET last_message_text = ?, last_message_at = ?, updated_at = ? WHERE id = ?'
    ).bind(preview, message.createdAt, now, threadId).run();

    const recipientId = thread.owner_app_user_id === session.app_user_id
      ? thread.applicant_app_user_id
      : thread.owner_app_user_id;
    await notifyUser(env, recipientId, {
      title: senderName,
      senderName,
      senderUserId: session.app_user_id,
      preview,
      body: preview,
      fullBody: preview,
      conversationId: threadId,
      tag: `job-${threadId}`,
      type: 'job_inquiry',
      dedupeKey: `job-${message.id}`,
      url: `/?tab=jobs&threadId=${encodeURIComponent(threadId)}`
    }).catch(() => undefined);

    return json({ ok: true, message }, 201);
  } catch {
    return json({ error: 'Could not send this message.' }, 503);
  }
}
