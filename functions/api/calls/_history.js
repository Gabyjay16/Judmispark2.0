// Derives call history from server-side signaling. The client never writes the
// call log directly: caller/callee and outcome come from authenticated signal
// rows, so a device cannot fake a completed call or a missed call.

function formatDuration(totalSeconds) {
  const seconds = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes < 60) return `${minutes}m ${String(rest).padStart(2, '0')}s`;
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}

function previewForCall(row) {
  const kind = row.call_type === 'video' ? 'video call' : 'voice call';
  if (row.status === 'completed' || row.status === 'answered') {
    return `📞 ${kind} · ${formatDuration(row.duration_seconds)}`;
  }
  if (row.status === 'declined') return `📞 Declined ${kind}`;
  if (row.status === 'cancelled') return `📞 Cancelled ${kind}`;
  if (row.status === 'failed') return `📞 Failed ${kind}`;
  return `📞 Missed ${kind}`;
}

async function refreshConversationPreview(env, callId, now) {
  const row = await env.DB.prepare(
    `SELECT conversation_id, call_type, status, duration_seconds
       FROM call_history WHERE call_id = ? LIMIT 1`
  ).bind(callId).first();
  if (!row?.conversation_id) return;
  await env.DB.prepare(
    `UPDATE match_conversations
        SET last_message_at = ?, last_message_text = ?, updated_at = ?
      WHERE id = ?`
  ).bind(now, previewForCall(row), now, row.conversation_id).run();
}
export async function recordCallSignalHistory(env, {
  callId,
  type,
  fromUserId,
  toUserId,
  payload,
  at
}) {
  if (!env?.DB || !callId || !fromUserId || !toUserId) return;
  const now = at || new Date().toISOString();

  try {
    if (type === 'offer') {
      const callType = payload?.callType === 'video' ? 'video' : 'audio';
      const conversationId = typeof payload?.conversationId === 'string'
        ? payload.conversationId.slice(0, 200)
        : '';
      await env.DB.prepare(
        `INSERT INTO call_history
           (call_id, conversation_id, caller_app_user_id, callee_app_user_id,
            call_type, status, started_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'ringing', ?, ?, ?)
         ON CONFLICT(call_id) DO UPDATE SET
           conversation_id = CASE
             WHEN excluded.conversation_id != '' THEN excluded.conversation_id
             ELSE call_history.conversation_id
           END,
           call_type = excluded.call_type,
           updated_at = excluded.updated_at`
      ).bind(callId, conversationId, fromUserId, toUserId, callType, now, now, now).run();
      return;
    }

    if (type === 'answer') {
      await env.DB.prepare(
        `UPDATE call_history
            SET status = CASE
                  WHEN status IN ('completed', 'missed', 'declined', 'cancelled', 'failed') THEN status
                  ELSE 'answered'
                END,
                answered_at = COALESCE(answered_at, ?),
                updated_at = ?
          WHERE call_id = ?`
      ).bind(now, now, callId).run();
      return;
    }

    if (type === 'reject') {
      await env.DB.prepare(
        `UPDATE call_history
            SET status = CASE WHEN answered_at IS NULL THEN 'declined' ELSE status END,
                ended_at = COALESCE(ended_at, ?),
                updated_at = ?
          WHERE call_id = ?`
      ).bind(now, now, callId).run();
      await refreshConversationPreview(env, callId, now);
      return;
    }

    if (type === 'end') {
      await env.DB.prepare(
        `UPDATE call_history
            SET status = CASE
                  WHEN answered_at IS NOT NULL THEN 'completed'
                  WHEN status = 'declined' THEN 'declined'
                  WHEN (julianday(?) - julianday(started_at)) * 86400 < 6
                       AND ? = caller_app_user_id THEN 'cancelled'
                  ELSE 'missed'
                END,
                ended_at = COALESCE(ended_at, ?),
                duration_seconds = CASE
                  WHEN answered_at IS NOT NULL
                    THEN MAX(0, CAST((julianday(COALESCE(ended_at, ?)) - julianday(answered_at)) * 86400 AS INTEGER))
                  ELSE 0
                END,
                updated_at = ?
          WHERE call_id = ?`
      ).bind(now, fromUserId, now, now, now, callId).run();
      await refreshConversationPreview(env, callId, now);
    }
  } catch {
    // Call history is best-effort: signaling must keep working even if the
    // call_history table has not been migrated yet.
  }
}
