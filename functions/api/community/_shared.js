export const CHAT_KINDS = new Set(['event', 'page', 'trip']);
export const ROOM_ID_PATTERN = /^[A-Za-z0-9_-]{1,160}$/;
export const MESSAGE_ID_PATTERN = /^[A-Za-z0-9_-]{1,160}$/;

export function parseJsonObject(raw) {
  try {
    const parsed = JSON.parse(raw || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function validMediaUrl(value) {
  if (typeof value !== 'string' || !value || value.length > 2048) return false;
  if (/^\/api\/media\/[A-Za-z0-9_-]{1,200}(?:\?.*)?$/.test(value)) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname !== 'example.com';
  } catch {
    return false;
  }
}

export function sanitizeReplyTo(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const messageId = typeof value.messageId === 'string' ? value.messageId.slice(0, 160) : '';
  if (!messageId) return null;
  return {
    messageId,
    senderName: typeof value.senderName === 'string' ? value.senderName.slice(0, 100) : '',
    textPreview: typeof value.textPreview === 'string' ? value.textPreview.slice(0, 300) : ''
  };
}

export function messageReply(row) {
  const replyTo = row.reply_to_json ? parseJsonObject(row.reply_to_json) : null;
  return {
    id: row.id,
    seq: Number(row.seq),
    kind: row.kind,
    roomId: row.room_id,
    senderId: row.sender_app_user_id,
    senderName: row.sender_name || '',
    senderPhoto: row.sender_photo || '',
    receiverId: row.receiver_app_user_id || undefined,
    channel: row.channel || undefined,
    text: row.text || undefined,
    imageUrl: row.image_url || undefined,
    voiceUrl: row.voice_url || undefined,
    voiceDuration: row.voice_duration != null ? Number(row.voice_duration) : undefined,
    isVoiceNote: Boolean(row.voice_url),
    replyTo: replyTo && replyTo.messageId ? replyTo : undefined,
    read: Boolean(row.read_at),
    createdAt: row.created_at
  };
}

export function previewFor(text, imageUrl, voiceUrl) {
  if (voiceUrl) return '🎙️ Voice note';
  if (imageUrl) return text ? `📷 ${text}` : '📷 Photo';
  return String(text || 'New message').slice(0, 200);
}

// Bounded validation for whole-client-object payloads (moments/events).
export function validatePayloadObject(value, maxBytes = 32_768) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  let serialized;
  try {
    serialized = JSON.stringify(value);
  } catch {
    return false;
  }
  if (!serialized || new TextEncoder().encode(serialized).byteLength > maxBytes) return false;
  let nodes = 0;
  const visit = (entry, depth) => {
    nodes += 1;
    if (nodes > 2000 || depth > 8) return false;
    if (typeof entry === 'string') return entry.length <= 4096 && !entry.startsWith('data:');
    if (Array.isArray(entry)) return entry.every((item) => visit(item, depth + 1));
    if (entry && typeof entry === 'object') {
      return Object.entries(entry).every(([key, item]) =>
        key !== '__proto__' && key !== 'constructor' && key !== 'prototype' && visit(item, depth + 1));
    }
    return entry === null || typeof entry === 'number' || typeof entry === 'boolean';
  };
  return visit(value, 0);
}
