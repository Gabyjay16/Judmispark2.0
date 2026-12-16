import { getWalletSession, json } from '../wallet/auth/_shared.js';
import { getConversationById, isParticipant } from '../match/_shared.js';

function mapCall(row, currentUserId) {
  return {
    id: row.call_id,
    callId: row.call_id,
    conversationId: row.conversation_id || '',
    direction: row.caller_app_user_id === currentUserId ? 'outgoing' : 'incoming',
    callType: row.call_type === 'video' ? 'video' : 'audio',
    status: row.status,
    startedAt: row.started_at,
    answeredAt: row.answered_at || null,
    endedAt: row.ended_at || null,
    durationSeconds: Number(row.duration_seconds || 0)
  };
}

// Calls whose signaling was interrupted (caller closed the app, network loss)
// never receive their terminal signal. Finalize them on read so the chat log
// does not show a call that "rang" forever.
async function finalizeStaleCalls(env) {
  const nowIso = new Date().toISOString();
  const ringCutoff = new Date(Date.now() - 2 * 60 * 1000).toISOString();
  try {
    await env.DB.prepare(
      `UPDATE call_history
          SET status = 'missed',
              ended_at = COALESCE(ended_at, started_at),
              updated_at = ?
        WHERE status = 'ringing' AND started_at < ?`
    ).bind(nowIso, ringCutoff).run();
  } catch {
    // Best-effort.
  }
  const answerCutoff = new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString();
  try {
    await env.DB.prepare(
      `UPDATE call_history
          SET status = 'completed',
              ended_at = COALESCE(ended_at, started_at),
              duration_seconds = CASE
                WHEN answered_at IS NULL THEN 0
                ELSE MAX(0, CAST((julianday(COALESCE(ended_at, started_at)) - julianday(answered_at)) * 86400 AS INTEGER))
              END,
              updated_at = ?
        WHERE status = 'answered' AND started_at < ?`
    ).bind(nowIso, answerCutoff).run();
  } catch {
    // Best-effort.
  }
}

// GET /api/calls/history?conversationId=match_... — shared call log for one
// match conversation, oldest first so the chat can merge it with messages.
export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to view call history.' }, 401);

  const conversationId = (new URL(request.url).searchParams.get('conversationId') || '').slice(0, 200);
  if (!conversationId) return json({ error: 'Missing conversation.' }, 400);

  try {
    const conversation = await getConversationById(env, conversationId);
    if (!conversation) return json({ error: 'Conversation not found.' }, 404);
    if (!isParticipant(conversation, session.app_user_id)) {
      return json({ error: 'You are not part of this conversation.' }, 403);
    }

    await finalizeStaleCalls(env);

    const result = await env.DB.prepare(
      `SELECT call_id, conversation_id, caller_app_user_id, callee_app_user_id,
              call_type, status, started_at, answered_at, ended_at, duration_seconds
         FROM call_history
        WHERE conversation_id = ?
        ORDER BY started_at ASC
        LIMIT 300`
    ).bind(conversationId).all();

    return json({
      calls: (result.results || []).map((row) => mapCall(row, session.app_user_id))
    });
  } catch {
    return json({ error: 'Call history is temporarily unavailable.' }, 503);
  }
}
