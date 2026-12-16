export const SIGNAL_TYPES = new Set(['offer', 'answer', 'ice', 'end', 'reject', 'add-peer']);
export const SIGNAL_RETENTION_MS = 10 * 60 * 1000;

const CALL_ID_PATTERN = /^call_[A-Za-z0-9_-]{8,80}$/;

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function sanitizeSdp(value) {
  if (!isPlainObject(value)) return null;
  if (value.type !== 'offer' && value.type !== 'answer') return null;
  if (typeof value.sdp !== 'string' || !value.sdp || value.sdp.length > 16384) return null;
  return { type: value.type, sdp: value.sdp };
}

function sanitizeCandidate(value) {
  if (!isPlainObject(value)) return null;
  if (JSON.stringify(value).length > 2048) return null;
  if (typeof value.candidate !== 'string' && value.candidate !== null && value.candidate !== undefined) return null;
  return {
    candidate: typeof value.candidate === 'string' ? value.candidate.slice(0, 1024) : '',
    sdpMid: typeof value.sdpMid === 'string' ? value.sdpMid.slice(0, 64) : null,
    sdpMLineIndex: Number.isInteger(value.sdpMLineIndex) ? value.sdpMLineIndex : null,
    usernameFragment: typeof value.usernameFragment === 'string' ? value.usernameFragment.slice(0, 256) : null
  };
}

// Validates a client-submitted call signal and returns the payload to store.
// The sender identity is always derived from the server session, never from
// the request body, on the endpoint side.
export function sanitizeCallSignal(body) {
  const callId = typeof body?.callId === 'string' ? body.callId.trim() : '';
  const toUserId = typeof body?.toUserId === 'string' ? body.toUserId.trim().slice(0, 200) : '';
  const rawType = typeof body?.type === 'string' ? body.type.trim() : '';
  const type = rawType.startsWith('call:') ? rawType.slice('call:'.length) : rawType;
  if (!CALL_ID_PATTERN.test(callId)) return { error: 'Invalid call reference.' };
  if (!toUserId) return { error: 'Choose who to call.' };
  if (!SIGNAL_TYPES.has(type)) return { error: 'Invalid call signal type.' };

  if (type === 'offer') {
    const sdp = sanitizeSdp(body.sdp);
    if (!sdp) return { error: 'Invalid call offer.' };
    if (body.callType !== 'audio' && body.callType !== 'video') {
      return { error: 'Choose whether this is an audio or video call.' };
    }
    return {
      callId,
      toUserId,
      type,
      payload: {
        callType: body.callType,
        conversationId: typeof body.conversationId === 'string' ? body.conversationId.slice(0, 200) : '',
        sdp
      }
    };
  }

  if (type === 'answer') {
    const sdp = sanitizeSdp(body.sdp);
    if (!sdp) return { error: 'Invalid call answer.' };
    return { callId, toUserId, type, payload: { sdp } };
  }

  if (type === 'ice') {
    const candidate = sanitizeCandidate(body.candidate);
    if (!candidate) return { error: 'Invalid ICE candidate.' };
    return { callId, toUserId, type, payload: { candidate } };
  }

  if (type === 'add-peer') {
    // Mid-call "add someone": tells an existing participant which new person
    // to also connect to (mesh). callId carries the group (original) call.
    const newPeerId = typeof body.newPeerId === 'string' ? body.newPeerId.trim().slice(0, 200) : '';
    if (!newPeerId) return { error: 'Choose who to add.' };
    return {
      callId,
      toUserId,
      type,
      payload: {
        newPeerId,
        newPeerName: typeof body.newPeerName === 'string' ? body.newPeerName.slice(0, 100) : '',
        newPeerPhoto: typeof body.newPeerPhoto === 'string' ? body.newPeerPhoto.slice(0, 500) : ''
      }
    };
  }

  return { callId, toUserId, type, payload: {} };
}

export function parsePayload(raw) {
  try {
    const parsed = JSON.parse(raw || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}
