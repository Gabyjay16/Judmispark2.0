import { getWalletSession, isSameOrigin, json, readJson } from '../wallet/auth/_shared.js';
import { notifyUser } from '../push/_webpush.js';
import { SIGNAL_RETENTION_MS, parsePayload, sanitizeCallSignal } from './_shared.js';

function retentionCutoff() {
  return new Date(Date.now() - SIGNAL_RETENTION_MS).toISOString();
}

async function pruneOldSignals(env) {
  try {
    await env.DB.prepare('DELETE FROM call_signals WHERE created_at < ?').bind(retentionCutoff()).run();
  } catch {
    // Pruning is best-effort; reads are still windowed by created_at.
  }
}

// GET /api/calls/signals?after=<id> — poll for signals addressed to the
// signed-in user (call offers, answers, ICE candidates, end/reject).
export async function onRequestGet({ request, env }) {
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to receive call signals.' }, 401);

  const rawAfter = Number(new URL(request.url).searchParams.get('after') || 0);
  const after = Number.isSafeInteger(rawAfter) && rawAfter > 0 ? rawAfter : 0;

  try {
    const result = await env.DB.prepare(
      `SELECT id, call_id, type, from_app_user_id, to_app_user_id, payload_json, created_at
         FROM call_signals
        WHERE to_app_user_id = ? AND id > ? AND created_at >= ?
        ORDER BY id ASC
        LIMIT 100`
    ).bind(session.app_user_id, after, retentionCutoff()).all();

    const signals = (result.results || []).map((row) => ({
      id: Number(row.id),
      type: row.type,
      callId: row.call_id,
      fromUserId: row.from_app_user_id,
      toUserId: row.to_app_user_id,
      payload: parsePayload(row.payload_json),
      createdAt: row.created_at
    }));

    return json({ signals, latestId: signals.length ? signals[signals.length - 1].id : after });
  } catch {
    return json({ error: 'Call signals are temporarily unavailable.' }, 503);
  }
}

// POST /api/calls/signals — store one signal for the other party. The sender
// is taken from the server session; offers also trigger a Web Push ring when
// the recipient does not appear to have the app open.
export async function onRequestPost({ request, env }) {
  if (!request.headers.get('Origin') || !isSameOrigin(request)) {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }
  const session = await getWalletSession(request, env).catch(() => null);
  if (!session) return json({ error: 'Sign in to send a call signal.' }, 401);

  const parsed = await readJson(request, 32_768);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const sanitized = sanitizeCallSignal(parsed.value || {});
  if (sanitized.error) return json({ error: sanitized.error }, 400);
  const { callId, toUserId, type, payload } = sanitized;

  if (toUserId === session.app_user_id) {
    return json({ error: 'You cannot call yourself.' }, 400);
  }

  try {
    const recipient = await env.DB.prepare(
      'SELECT app_user_id, profile_json FROM wallet_auth_users WHERE app_user_id = ? LIMIT 1'
    ).bind(toUserId).first();
    if (!recipient) return json({ error: 'That member was not found.' }, 404);

    const now = new Date().toISOString();
    const storedPayload = type === 'offer'
      ? {
          ...payload,
          fromUserName: session.user?.displayName || 'JudmiSpark Member',
          fromUserPhoto: session.user?.profilePicture || ''
        }
      : payload;
    await env.DB.prepare(
      `INSERT INTO call_signals (call_id, type, from_app_user_id, to_app_user_id, payload_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).bind(callId, type, session.app_user_id, toUserId, JSON.stringify(storedPayload), now).run();

    void pruneOldSignals(env);

    if (type === 'offer') {
      let recipientProfile = {};
      try {
        recipientProfile = JSON.parse(recipient.profile_json || '{}');
      } catch {
        recipientProfile = {};
      }
      const lastSeenMs = recipientProfile.lastSeenAt ? new Date(recipientProfile.lastSeenAt).getTime() : NaN;
      const recipientOnline = Number.isFinite(lastSeenMs) && Date.now() - lastSeenMs < 90_000;
      if (!recipientOnline) {
        const senderName = session.user?.displayName || 'JudmiSpark Member';
        await notifyUser(env, toUserId, {
          title: senderName,
          senderName,
          preview: payload.callType === 'video'
            ? 'is calling you on video. Open JudmiSpark to answer.'
            : 'is calling you. Open JudmiSpark to answer.',
          body: payload.callType === 'video'
            ? 'is calling you on video. Open JudmiSpark to answer.'
            : 'is calling you. Open JudmiSpark to answer.',
          fullBody: `${senderName} started a ${payload.callType} call with you.`,
          conversationId: payload.conversationId || callId,
          tag: `call-${callId}`,
          type: 'call',
          url: '/?tab=match'
        }).catch(() => undefined);
      }
    }

    return json({ ok: true }, 201);
  } catch {
    return json({ error: 'This call signal could not be sent.' }, 503);
  }
}
