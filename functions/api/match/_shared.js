export const MATCH_SOURCES = new Set(['double_tap_greeting', 'like', 'match']);
export const LIKE_TYPES = new Set(['single_tap_like', 'greeting', 'super_like']);
export const CONVERSATION_ID_PATTERN = /^match_[A-Za-z0-9_-]{1,140}$/;
export const MESSAGE_ID_PATTERN = /^msg_[A-Za-z0-9_-]{1,140}$/;

export function canonicalPair(a, b) {
  return a < b ? [a, b] : [b, a];
}

export function parseJsonObject(raw) {
  try {
    const parsed = JSON.parse(raw || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function previewForMessage(message) {
  if (message.isVoiceNote || message.is_voice_note) return '🎙️ Voice note';
  if (message.imageUrl || message.image_url) {
    return message.text ? `📷 ${message.text}` : '📷 Photo';
  }
  return String(message.text || '').slice(0, 200);
}

export function messageReply(row) {
  const replyTo = row.reply_to_json ? parseJsonObject(row.reply_to_json) : null;
  return {
    id: row.id,
    seq: Number(row.seq),
    conversationId: row.conversation_id,
    senderId: row.sender_app_user_id,
    receiverId: row.receiver_app_user_id,
    text: row.text || undefined,
    voiceUrl: row.voice_url || undefined,
    voiceDuration: row.voice_duration != null ? Number(row.voice_duration) : undefined,
    imageUrl: row.image_url || undefined,
    isVoiceNote: Boolean(row.is_voice_note),
    replyTo: replyTo && replyTo.messageId ? replyTo : undefined,
    createdAt: row.created_at,
    read: Boolean(row.read_at),
    isSystemMessage: Boolean(row.is_system_message)
  };
}

export function conversationReply(row, currentUserId, aggregate) {
  const counts = aggregate?.counts || {};
  const voices = aggregate?.voices || {};
  const a = row.user_a_app_user_id;
  const b = row.user_b_app_user_id;
  const revealed = parseJsonObject(row.identity_revealed_json);
  const lastMessageAt = row.last_message_at || row.created_at;
  return {
    id: row.id,
    participants: [a, b],
    matchedAt: row.created_at,
    lastMessageAt,
    lastMessageText: row.last_message_text || '',
    lastMessageSenderId: row.last_message_sender_id || '',
    userMessageCounts: { [a]: counts[a] || 0, [b]: counts[b] || 0 },
    userHasSentVoiceNote: { [a]: Boolean(voices[a]), [b]: Boolean(voices[b]) },
    isVoiceVerified: Boolean(voices[a] && voices[b]),
    isIdentityRevealed: { [a]: Boolean(revealed[a]), [b]: Boolean(revealed[b]) },
    identityRevealRequestedBy: row.identity_reveal_requested_by || undefined,
    unreadCountByUser: {
      [a]: a === currentUserId ? aggregate?.unread || 0 : 0,
      [b]: b === currentUserId ? aggregate?.unread || 0 : 0
    },
    status: row.status === 'blocked' ? 'blocked' : 'active',
    blockedBy: row.blocked_by_app_user_id || undefined,
    matchSource: MATCH_SOURCES.has(row.match_source) ? row.match_source : undefined,
    updatedAt: row.updated_at
  };
}

// One aggregate pass for counts/voice flags/unread across all of the user's
// conversations. Returns Map<conversationId, {counts, voices, unread}>.
export async function loadConversationAggregates(env, currentUserId) {
  const [countRows, unreadRows] = await Promise.all([
    env.DB.prepare(
      `SELECT conversation_id, sender_app_user_id, COUNT(*) AS cnt, MAX(is_voice_note) AS voice
         FROM match_messages
        WHERE conversation_id IN (
          SELECT id FROM match_conversations WHERE user_a_app_user_id = ? OR user_b_app_user_id = ?
        )
        GROUP BY conversation_id, sender_app_user_id`
    ).bind(currentUserId, currentUserId).all(),
    env.DB.prepare(
      `SELECT conversation_id, COUNT(*) AS cnt
         FROM match_messages
        WHERE receiver_app_user_id = ? AND read_at IS NULL
          AND conversation_id IN (
            SELECT id FROM match_conversations WHERE user_a_app_user_id = ? OR user_b_app_user_id = ?
          )
        GROUP BY conversation_id`
    ).bind(currentUserId, currentUserId, currentUserId).all()
  ]);

  const aggregates = new Map();
  const ensure = (conversationId) => {
    if (!aggregates.has(conversationId)) aggregates.set(conversationId, { counts: {}, voices: {}, unread: 0 });
    return aggregates.get(conversationId);
  };
  for (const row of countRows.results || []) {
    const aggregate = ensure(row.conversation_id);
    aggregate.counts[row.sender_app_user_id] = Number(row.cnt || 0);
    if (Number(row.voice || 0) === 1) aggregate.voices[row.sender_app_user_id] = true;
  }
  for (const row of unreadRows.results || []) {
    ensure(row.conversation_id).unread = Number(row.cnt || 0);
  }
  return aggregates;
}

export async function getConversationById(env, conversationId) {
  return env.DB.prepare('SELECT * FROM match_conversations WHERE id = ? LIMIT 1')
    .bind(conversationId).first();
}

export async function getConversationByPair(env, userA, userB) {
  const [a, b] = canonicalPair(userA, userB);
  return env.DB.prepare(
    'SELECT * FROM match_conversations WHERE user_a_app_user_id = ? AND user_b_app_user_id = ? LIMIT 1'
  ).bind(a, b).first();
}

export function isParticipant(row, appUserId) {
  return row.user_a_app_user_id === appUserId || row.user_b_app_user_id === appUserId;
}

export function otherParticipant(row, appUserId) {
  return row.user_a_app_user_id === appUserId ? row.user_b_app_user_id : row.user_a_app_user_id;
}
