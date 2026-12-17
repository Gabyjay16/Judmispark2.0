import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestGet as getSignals, onRequestPost as postSignal } from '../functions/api/calls/signals.js';
import { onRequestGet as getIce } from '../functions/api/calls/ice.js';
import { onRequestGet as getCallHistory } from '../functions/api/calls/history.js';

const TOKEN = 'test-session-token';
const CALL_ID = 'call_1730000000000_abc12';
const SDP = { type: 'offer', sdp: 'v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=-\r\n' };

function makeDb({ recipient = null, signals = [], conversation = null, historyRows = [], sessionUserId = 'usr_1', existingHistory = null } = {}) {
  const executed = [];
  const prepared = [];
  return {
    executed,
    prepared,
    prepare(sql) {
      prepared.push(sql);
      return {
        sql,
        values: [],
        bind(...values) { this.values = values; return this; },
        async first() {
          if (sql.includes('FROM wallet_sessions')) {
            return {
              account_id: 'account-1',
              app_user_id: sessionUserId,
              wallet_id: 'WLT-1',
              email: 'caller@example.test',
              profile_json: JSON.stringify({ id: sessionUserId, displayName: 'Caller' })
            };
          }
          if (sql.includes('FROM wallet_auth_users')) return recipient;
          if (sql.includes('FROM match_conversations')) return conversation;
          if (sql.includes('SELECT call_id, status FROM call_history')) return existingHistory;
          if (sql.includes('FROM call_history')) {
            return historyRows[0] || {
              conversation_id: 'conv_1',
              call_type: 'audio',
              status: 'completed',
              duration_seconds: 65
            };
          }
          return null;
        },
        async all() {
          if (sql.includes('FROM call_signals')) return { results: signals };
          if (sql.includes('FROM call_history')) return { results: historyRows };
          if (sql.includes('FROM push_subscriptions')) return { results: [] };
          return { results: [] };
        },
        async run() {
          executed.push({ sql, values: this.values });
          return { success: true, meta: { changes: 1 } };
        }
      };
    }
  };
}

function post(body) {
  return new Request('https://judmispark.example/api/calls/signals', {
    method: 'POST',
    headers: {
      Origin: 'https://judmispark.example',
      'Content-Type': 'application/json',
      Cookie: `__Host-judmi_wallet_session=${TOKEN}`
    },
    body: JSON.stringify(body)
  });
}

function get(url) {
  return new Request(`https://judmispark.example${url}`, {
    headers: { Cookie: `__Host-judmi_wallet_session=${TOKEN}` }
  });
}

const recipientRow = {
  app_user_id: 'usr_2',
  profile_json: JSON.stringify({ id: 'usr_2', displayName: 'Callee', lastSeenAt: '2026-12-14T10:00:00.000Z' })
};

test('call signals require sign-in', async () => {
  const response = await getSignals({
    request: new Request('https://judmispark.example/api/calls/signals?after=0'),
    env: { DB: makeDb({ recipient: recipientRow }) }
  });
  assert.equal(response.status, 401);
});

test('offer is stored for the recipient with the sender taken from the session', async () => {
  const db = makeDb({ recipient: recipientRow });
  const response = await postSignal({
    request: post({
      type: 'call:offer',
      callId: CALL_ID,
      conversationId: 'conv_1',
      fromUserId: 'usr_spoofed',
      toUserId: 'usr_2',
      callType: 'video',
      sdp: SDP
    }),
    env: { DB: db }
  });
  // Client sends "call:offer"; server type set uses "offer" — see next test for wire type.
  assert.equal(response.status, 201);
  const insert = db.executed.find(({ sql }) => sql.includes('INSERT INTO call_signals'));
  assert.ok(insert);
  assert.equal(insert.values[2], 'usr_1'); // from = signed-in caller, not the spoofed body value
  assert.equal(insert.values[3], 'usr_2');
});

test('offer push is sent even when the recipient heartbeat looks online', async () => {
  const onlineRecipient = {
    app_user_id: 'usr_2',
    profile_json: JSON.stringify({ id: 'usr_2', displayName: 'Callee', lastSeenAt: new Date().toISOString() })
  };
  const db = makeDb({ recipient: onlineRecipient });
  const response = await postSignal({
    request: post({ type: 'call:offer', callId: CALL_ID, toUserId: 'usr_2', callType: 'audio', sdp: SDP }),
    env: { DB: db }
  });
  assert.equal(response.status, 201);
  assert.ok(db.executed.some(({ sql }) => sql.includes('INSERT INTO push_notifications')));
});

test('hanging up deletes the still-undelivered offer for that call', async () => {
  const db = makeDb({ recipient: recipientRow });
  const response = await postSignal({
    request: post({ type: 'call:end', callId: CALL_ID, toUserId: 'usr_2' }),
    env: { DB: db }
  });
  assert.equal(response.status, 201);
  const deletion = db.executed.find(
    ({ sql }) => sql.includes('DELETE FROM call_signals') && sql.includes("type NOT IN ('end', 'reject')")
  );
  assert.ok(deletion);
  assert.equal(deletion.values[0], CALL_ID);
  assert.equal(deletion.values[1], 'usr_2');
});

test('polling returns signals addressed to the signed-in user', async () => {
  const signals = [{
    id: 7,
    call_id: CALL_ID,
    type: 'offer',
    from_app_user_id: 'usr_2',
    to_app_user_id: 'usr_1',
    payload_json: JSON.stringify({ callType: 'audio', conversationId: 'conv_1', sdp: SDP }),
    created_at: '2026-12-15T10:00:00.000Z'
  }];
  const db = makeDb({ signals });
  const response = await getSignals({
    request: get('/api/calls/signals?after=3'),
    env: { DB: db }
  });
  assert.equal(response.status, 200);
  // Offers superseded by a later end/reject for the same call are filtered out.
  assert.ok(db.prepared.some((sql) => sql.includes('NOT EXISTS') && sql.includes('term')));
  const body = await response.json();
  assert.equal(body.latestId, 7);
  assert.equal(body.signals[0].type, 'offer');
  assert.equal(body.signals[0].fromUserId, 'usr_2');
  assert.equal(body.signals[0].payload.callType, 'audio');
});

test('self-calls and unknown recipients are rejected', async () => {
  const self = await postSignal({
    request: post({ type: 'call:offer', callId: CALL_ID, toUserId: 'usr_1', callType: 'audio', sdp: SDP }),
    env: { DB: makeDb({ recipient: recipientRow }) }
  });
  assert.equal(self.status, 400);

  const unknown = await postSignal({
    request: post({ type: 'call:offer', callId: CALL_ID, toUserId: 'usr_missing', callType: 'audio', sdp: SDP }),
    env: { DB: makeDb({ recipient: null }) }
  });
  assert.equal(unknown.status, 404);
});

test('invalid signal types and SDP are rejected', async () => {
  const badType = await postSignal({
    request: post({ type: 'call:hack', callId: CALL_ID, toUserId: 'usr_2' }),
    env: { DB: makeDb({ recipient: recipientRow }) }
  });
  assert.equal(badType.status, 400);

  const badSdp = await postSignal({
    request: post({ type: 'call:offer', callId: CALL_ID, toUserId: 'usr_2', callType: 'audio', sdp: { type: 'offer', sdp: '' } }),
    env: { DB: makeDb({ recipient: recipientRow }) }
  });
  assert.equal(badSdp.status, 400);
});

test('ICE endpoint returns STUN by default and TURN when configured', async () => {
  const plain = await getIce({ request: get('/api/calls/ice'), env: { DB: makeDb() } });
  assert.equal(plain.status, 200);
  const plainBody = await plain.json();
  assert.ok(plainBody.iceServers.some((s) => String(s.urls).startsWith('stun:')));
  // Without configured TURN, the public relay fallback is included so calls
  // between CGNAT phones can connect at all.
  assert.ok(plainBody.iceServers.some((s) => JSON.stringify(s.urls).includes('openrelay')));

  const turned = await getIce({
    request: get('/api/calls/ice'),
    env: { DB: makeDb(), TURN_URLS: 'turn:turn.example.test:3478', TURN_USERNAME: 'user', TURN_CREDENTIAL: 'secret' }
  });
  const turnedBody = await turned.json();
  assert.ok(turnedBody.iceServers.some((s) => Array.isArray(s.urls) && s.urls[0].startsWith('turn:')));
  // Dedicated TURN configured: the public fallback is not added.
  assert.ok(!turnedBody.iceServers.some((s) => JSON.stringify(s.urls).includes('openrelay')));
});

test('ICE endpoint mints Cloudflare TURN credentials when key secrets are set', async () => {
  const originalFetch = globalThis.fetch;
  let seenUrl = '';
  let seenAuth = '';
  globalThis.fetch = async (url, init) => {
    seenUrl = String(url);
    seenAuth = init?.headers?.Authorization || '';
    return {
      ok: true,
      json: async () => ({
        iceServers: [{
          urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turns:turn.cloudflare.com:5349?transport=tcp'],
          username: 'ephemeral-user',
          credential: 'ephemeral-cred'
        }]
      })
    };
  };
  try {
    const response = await getIce({
      request: get('/api/calls/ice'),
      env: { DB: makeDb(), TURN_KEY_ID: 'key123', TURN_API_TOKEN: 'tok456' }
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.ok(seenUrl.includes('/v1/turn/keys/key123/credentials/generate-ice-servers'));
    assert.equal(seenAuth, 'Bearer tok456');
    assert.ok(body.iceServers.some((s) => s.username === 'ephemeral-user'));
    assert.ok(!body.iceServers.some((s) => JSON.stringify(s.urls).includes('openrelay')));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('renegotiation offer for an existing call does not push-ring again', async () => {
  const db = makeDb({ recipient: recipientRow, existingHistory: { call_id: CALL_ID, status: 'answered' } });
  const response = await postSignal({
    request: post({ type: 'call:offer', callId: CALL_ID, conversationId: 'conv_1', toUserId: 'usr_2', callType: 'audio', sdp: SDP }),
    env: { DB: db }
  });
  assert.equal(response.status, 201);
  assert.ok(!db.executed.some(({ sql }) => sql.includes('INSERT INTO push_notifications')));
});

test('add-peer signal is stored for the existing participant without push-ringing', async () => {
  const db = makeDb({ recipient: recipientRow });
  const response = await postSignal({
    request: post({
      type: 'call:add-peer',
      callId: CALL_ID,
      toUserId: 'usr_2',
      newPeerId: 'usr_3',
      newPeerName: 'Third Person',
      newPeerPhoto: 'https://example.test/p.jpg'
    }),
    env: { DB: db }
  });
  assert.equal(response.status, 201);
  const insert = db.executed.find(({ sql }) => sql.includes('INSERT INTO call_signals'));
  assert.ok(insert);
  assert.equal(insert.values[1], 'add-peer');
  const payload = JSON.parse(insert.values[4]);
  assert.equal(payload.newPeerId, 'usr_3');
  assert.equal(payload.newPeerName, 'Third Person');
  assert.ok(!db.executed.some(({ sql }) => sql.includes('INSERT INTO push_notifications')));

  const missingPeer = await postSignal({
    request: post({ type: 'call:add-peer', callId: CALL_ID, toUserId: 'usr_2' }),
    env: { DB: makeDb({ recipient: recipientRow }) }
  });
  assert.equal(missingPeer.status, 400);
});

test('offer creates a ringing call-history row from the authenticated caller', async () => {
  const db = makeDb({ recipient: recipientRow });
  const response = await postSignal({
    request: post({ type: 'call:offer', callId: CALL_ID, conversationId: 'conv_1', toUserId: 'usr_2', callType: 'audio', sdp: SDP }),
    env: { DB: db }
  });
  assert.equal(response.status, 201);
  const insert = db.executed.find(({ sql }) => sql.includes('INSERT INTO call_history'));
  assert.ok(insert);
  assert.equal(insert.values[0], CALL_ID);
  assert.equal(insert.values[1], 'conv_1');
  assert.equal(insert.values[2], 'usr_1'); // caller from session, not body
  assert.equal(insert.values[3], 'usr_2');
  assert.equal(insert.values[4], 'audio');
  assert.ok(insert.sql.includes("'ringing'"));
});

test('answer and end signals finalize history and refresh the conversation preview', async () => {
  const callerRow = { app_user_id: 'usr_1', profile_json: JSON.stringify({ id: 'usr_1', displayName: 'Caller' }) };
  const calleeDb = makeDb({ recipient: callerRow, sessionUserId: 'usr_2' });
  const answer = await postSignal({
    request: post({ type: 'call:answer', callId: CALL_ID, fromUserId: 'usr_2', toUserId: 'usr_1', sdp: { type: 'answer', sdp: SDP.sdp } }),
    env: { DB: calleeDb }
  });
  assert.equal(answer.status, 201);
  assert.ok(calleeDb.executed.some(({ sql }) => sql.includes('UPDATE call_history') && sql.includes("'answered'") && sql.includes('answered_at')));

  const db = makeDb({ recipient: recipientRow });
  const end = await postSignal({
    request: post({ type: 'call:end', callId: CALL_ID, toUserId: 'usr_2' }),
    env: { DB: db }
  });
  assert.equal(end.status, 201);
  assert.ok(db.executed.some(({ sql }) => sql.includes('UPDATE call_history') && sql.includes("'completed'")));
  // Duration must come from the stored ended_at, not a later repeat 'end'
  // signal (which previously inflated a 16s call to 748s).
  assert.ok(db.executed.some(({ sql }) => sql.includes('julianday(COALESCE(ended_at, ?))')));
  const preview = db.executed.find(({ sql }) => sql.includes('UPDATE match_conversations'));
  assert.ok(preview);
  assert.match(String(preview.values[1]), /video call|voice call/);
});

test('reject marks the call declined in history', async () => {
  const callerRow = { app_user_id: 'usr_1', profile_json: JSON.stringify({ id: 'usr_1', displayName: 'Caller' }) };
  const db = makeDb({ recipient: callerRow, sessionUserId: 'usr_2' });
  const response = await postSignal({
    request: post({ type: 'call:reject', callId: CALL_ID, toUserId: 'usr_1' }),
    env: { DB: db }
  });
  assert.equal(response.status, 201);
  assert.ok(db.executed.some(({ sql }) => sql.includes('UPDATE call_history') && sql.includes("'declined'")));
});

test('missed and declined calls leave a final notification behind', async () => {
  const missedRows = [{
    call_id: CALL_ID,
    conversation_id: 'conv_1',
    caller_app_user_id: 'usr_1',
    callee_app_user_id: 'usr_2',
    call_type: 'audio',
    status: 'missed',
    started_at: '2026-12-16T10:00:00.000Z',
    ended_at: '2026-12-16T10:00:45.000Z',
    duration_seconds: 0
  }];
  const db = makeDb({ recipient: recipientRow, historyRows: missedRows });
  const response = await postSignal({
    request: post({ type: 'call:end', callId: CALL_ID, toUserId: 'usr_2' }),
    env: { DB: db }
  });
  assert.equal(response.status, 201);
  assert.ok(db.executed.some(({ sql }) => sql.includes('DELETE FROM push_notifications') && sql.includes('tag')),
    'the ringing notification row must be replaced, not duplicated');
  const insert = db.executed.find(({ sql }) => sql.includes('INSERT INTO push_notifications'));
  assert.ok(insert, 'missed call must insert a notification row');
  assert.equal(insert.values[5], 'call_missed');
  assert.equal(insert.values[11], `call-${CALL_ID}`);
});

test('call history endpoint requires participation and maps direction', async () => {
  const conversation = { id: 'conv_1', user_a_app_user_id: 'usr_1', user_b_app_user_id: 'usr_2' };
  const historyRows = [{
    call_id: CALL_ID,
    conversation_id: 'conv_1',
    caller_app_user_id: 'usr_1',
    callee_app_user_id: 'usr_2',
    call_type: 'video',
    status: 'missed',
    started_at: '2026-12-15T10:00:00.000Z',
    answered_at: null,
    ended_at: '2026-12-15T10:00:45.000Z',
    duration_seconds: 0
  }];
  const db = makeDb({ conversation, historyRows });
  const response = await getCallHistory({
    request: get('/api/calls/history?conversationId=conv_1'),
    env: { DB: db }
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.calls.length, 1);
  assert.equal(body.calls[0].direction, 'outgoing');
  assert.equal(body.calls[0].status, 'missed');
  assert.equal(body.calls[0].callType, 'video');

  const outsiderDb = makeDb({
    conversation: { id: 'conv_9', user_a_app_user_id: 'usr_8', user_b_app_user_id: 'usr_9' },
    historyRows
  });
  const outsider = await getCallHistory({
    request: get('/api/calls/history?conversationId=conv_9'),
    env: { DB: outsiderDb }
  });
  assert.equal(outsider.status, 403);

  const anon = await getCallHistory({
    request: new Request('https://judmispark.example/api/calls/history?conversationId=conv_1'),
    env: { DB: makeDb({ conversation, historyRows }) }
  });
  assert.equal(anon.status, 401);
});
