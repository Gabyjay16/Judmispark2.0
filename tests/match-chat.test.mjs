import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestGet as listConversations, onRequestPost as createConversation } from '../functions/api/match/conversations.js';
import { onRequestGet as getMessages, onRequestPost as postMessage } from '../functions/api/match/messages.js';
import { onRequestPost as postLike } from '../functions/api/match/likes.js';

const TOKEN = 'test-session-token';

const convRow = {
  id: 'match_1',
  user_a_app_user_id: 'usr_1',
  user_b_app_user_id: 'usr_2',
  match_source: 'like',
  status: 'active',
  blocked_by_app_user_id: null,
  identity_revealed_json: '{}',
  identity_reveal_requested_by: null,
  last_message_at: null,
  last_message_text: '',
  last_message_sender_id: null,
  created_at: '2026-12-15T10:00:00.000Z',
  updated_at: '2026-12-15T10:00:00.000Z'
};

const insertedRow = {
  seq: 5,
  id: 'msg_1',
  conversation_id: 'match_1',
  sender_app_user_id: 'usr_1',
  receiver_app_user_id: 'usr_2',
  text: 'Hello there',
  voice_url: null,
  voice_duration: null,
  image_url: null,
  is_voice_note: 0,
  reply_to_json: null,
  is_system_message: 0,
  read_at: null,
  created_at: '2026-12-15T10:05:00.000Z'
};

function makeDb({ conv = convRow, countsRows = [], messageRows = [], existingMessage = null } = {}) {
  const executed = [];
  return {
    executed,
    prepare(sql) {
      return {
        sql,
        values: [],
        bind(...values) { this.values = values; return this; },
        async first() {
          if (sql.includes('FROM wallet_sessions')) {
            return {
              account_id: 'account-1',
              app_user_id: 'usr_1',
              wallet_id: 'WLT-1',
              email: 'a@example.test',
              profile_json: JSON.stringify({ id: 'usr_1', displayName: 'Sender', registrationTier: 'full', profileCompleted: true })
            };
          }
          if (sql.includes('SELECT profile_json FROM wallet_auth_users')) return { profile_json: JSON.stringify({ id: 'usr_1', displayName: 'Sender', registrationTier: 'full', profileCompleted: true }) };
          if (sql.includes('INSERT INTO match_messages')) return insertedRow;
          if (sql.includes('INSERT INTO match_conversations')) return conv;
          if (sql.includes('INSERT INTO match_likes')) {
            return { id: 'like_1', from_app_user_id: 'usr_1', to_app_user_id: 'usr_2', type: 'single_tap_like', created_at: '2026-12-15T10:00:00.000Z' };
          }
          if (sql.includes('SELECT * FROM match_messages WHERE id')) return existingMessage;
          if (sql.includes('FROM match_conversations WHERE id')) return conv;
          if (sql.includes('user_a_app_user_id = ? AND user_b_app_user_id')) return null;
          if (sql.includes('FROM wallet_auth_users')) return { app_user_id: 'usr_2', profile_json: JSON.stringify({ id: 'usr_1', displayName: 'Sender', registrationTier: 'full', profileCompleted: true }) };
          return null;
        },
        async all() {
          if (sql.includes('WHERE conversation_id = ? GROUP BY')) return { results: countsRows };
          if (sql.includes('FROM match_messages')) return { results: messageRows };
          if (sql.includes('FROM match_conversations')) return { results: [conv] };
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

function req(signedIn, overrides = {}) {
  const method = overrides.method || 'POST';
  return new Request('https://judmispark.example/api/match/messages', {
    method,
    headers: {
      ...(signedIn ? { Cookie: `__Host-judmi_wallet_session=${TOKEN}` } : {}),
      ...(method === 'POST' ? { Origin: 'https://judmispark.example', 'Content-Type': 'application/json' } : {})
    },
    body: overrides.body ? JSON.stringify(overrides.body) : undefined
  });
}

test('match endpoints require sign-in', async () => {
  const list = await listConversations({ request: req(false, { method: 'GET' }), env: { DB: makeDb() } });
  assert.equal(list.status, 401);
  const msgs = await getMessages({ request: req(false, { method: 'GET' }), env: { DB: makeDb() } });
  assert.equal(msgs.status, 401);
});

test('creating a conversation stores the canonical pair and returns client shape', async () => {
  const db = makeDb();
  const response = await createConversation({
    request: req(true, { body: { conversationId: 'match_1', withUserId: 'usr_2', matchSource: 'like' } }),
    env: { DB: db }
  });
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.equal(body.conversation.id, 'match_1');
  assert.deepEqual(body.conversation.participants, ['usr_1', 'usr_2']);
  assert.equal(body.conversation.userMessageCounts.usr_1, 0);
});

test('sending a message stores it for the receiver and pushes a notification', async () => {
  const db = makeDb();
  const response = await postMessage({
    request: req(true, { body: { id: 'msg_1', conversationId: 'match_1', text: 'Hello there' } }),
    env: { DB: db }
  });
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.equal(body.message.text, 'Hello there');
  assert.equal(body.message.receiverId, 'usr_2');
  assert.ok(db.executed.some(({ sql }) => sql.includes('UPDATE match_conversations')));
  assert.ok(db.executed.some(({ sql }) => sql.includes('INSERT INTO push_notifications')));
});

test('resending the same client message id is idempotent and does not re-notify', async () => {
  const db = makeDb({ existingMessage: insertedRow });
  const response = await postMessage({
    request: req(true, { body: { id: 'msg_1', conversationId: 'match_1', text: 'Hello there' } }),
    env: { DB: db }
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.alreadyProcessed, true);
  assert.ok(!db.executed.some(({ sql }) => sql.includes('INSERT INTO push_notifications')));
});

test('blocked conversations and voice-locked senders cannot send text', async () => {
  const blocked = await postMessage({
    request: req(true, { body: { id: 'msg_2', conversationId: 'match_1', text: 'Hi' } }),
    env: { DB: makeDb({ conv: { ...convRow, status: 'blocked' } }) }
  });
  assert.equal(blocked.status, 409);

  const locked = await postMessage({
    request: req(true, { body: { id: 'msg_3', conversationId: 'match_1', text: 'Hi again' } }),
    env: { DB: makeDb({ countsRows: [{ sender_app_user_id: 'usr_1', cnt: 5, voice: 0 }] }) }
  });
  assert.equal(locked.status, 409);
  assert.match((await locked.json()).error, /voice note/i);
});

test('5-message voice lock is per-user: sender who already sent a voice note can keep texting', async () => {
  const unlocked = await postMessage({
    request: req(true, { body: { id: 'msg_4', conversationId: 'match_1', text: 'Back to texting' } }),
    env: {
      DB: makeDb({
        countsRows: [
          { sender_app_user_id: 'usr_1', cnt: 12, voice: 1 },
          { sender_app_user_id: 'usr_2', cnt: 0, voice: 0 }
        ]
      })
    }
  });
  assert.equal(unlocked.status, 201);
});

test('non-participants cannot read a conversation', async () => {
  const response = await getMessages({
    request: new Request('https://judmispark.example/api/match/messages?conversationId=match_1', {
      headers: { Cookie: `__Host-judmi_wallet_session=${TOKEN}` }
    }),
    env: { DB: makeDb({ conv: { ...convRow, user_a_app_user_id: 'usr_8', user_b_app_user_id: 'usr_9' } }) }
  });
  assert.equal(response.status, 403);
});

test('marking read updates only messages addressed to the signed-in user', async () => {
  const db = makeDb();
  const response = await postMessage({
    request: req(true, { body: { action: 'read', conversationId: 'match_1' } }),
    env: { DB: db }
  });
  assert.equal(response.status, 200);
  const update = db.executed.find(({ sql }) => sql.includes('UPDATE match_messages SET read_at'));
  assert.ok(update);
  assert.equal(update.values[2], 'usr_1');
});

test('likes are stored server-side from the session user', async () => {
  const db = makeDb();
  const response = await postLike({
    request: req(true, { body: { id: 'like_1', toUserId: 'usr_2', type: 'single_tap_like' } }),
    env: { DB: db }
  });
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.equal(body.like.fromUserId, 'usr_1');
  assert.equal(body.like.toUserId, 'usr_2');
});

test('re-posting an existing like does not notify again', async () => {
  const executed = [];
  const db = {
    executed,
    prepare(sql) {
      return {
        sql,
        values: [],
        bind(...values) { this.values = values; return this; },
        async first() {
          if (sql.includes('FROM wallet_sessions')) {
            return {
              account_id: 'account-1', app_user_id: 'usr_1', wallet_id: 'WLT-1',
              email: 'a@example.test', profile_json: JSON.stringify({ id: 'usr_1', displayName: 'Sender', registrationTier: 'full', profileCompleted: true })
            };
          }
          if (sql.includes('SELECT type FROM match_likes')) {
            return { type: 'single_tap_like' }; // already liked
          }
          if (sql.includes('INSERT INTO match_likes')) {
            return { id: 'like_1', from_app_user_id: 'usr_1', to_app_user_id: 'usr_2', type: 'single_tap_like', created_at: '2026-12-15T10:00:00.000Z' };
          }
          if (sql.includes('FROM wallet_auth_users')) return { app_user_id: 'usr_2', profile_json: JSON.stringify({ id: 'usr_1', displayName: 'Sender', registrationTier: 'full', profileCompleted: true }) };
          return null;
        },
        async all() { return { results: [] }; },
        async run() { executed.push({ sql, values: this.values }); return { success: true, meta: { changes: 1 } }; }
      };
    }
  };
  const originalFetch = globalThis.fetch;
  let pushCalls = 0;
  globalThis.fetch = async () => { pushCalls += 1; return { ok: true, status: 201 }; };
  try {
    const response = await postLike({
      request: req(true, { body: { id: 'like_1', toUserId: 'usr_2', type: 'single_tap_like' } }),
      env: { DB: db }
    });
    assert.equal(response.status, 201);
    assert.equal(pushCalls, 0, 'a repeat like POST must not send another push notification');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('sending a message resolves an existing canonical pair conversation even when client conversationId differs', async () => {
  const executed = [];
  const db = {
    executed,
    prepare(sql) {
      return {
        sql,
        values: [],
        bind(...values) { this.values = values; return this; },
        async first() {
          if (sql.includes('FROM wallet_sessions')) {
            return {
              account_id: 'account-1',
              app_user_id: 'usr_1',
              wallet_id: 'WLT-1',
              email: 'a@example.test',
              profile_json: JSON.stringify({ id: 'usr_1', displayName: 'Sender', registrationTier: 'full', profileCompleted: true })
            };
          }
          if (sql.includes('FROM match_conversations WHERE id')) return null;
          if (sql.includes('user_a_app_user_id = ? AND user_b_app_user_id')) return convRow;
          if (sql.includes('SELECT profile_json FROM wallet_auth_users')) return { profile_json: JSON.stringify({ id: 'usr_1', displayName: 'Sender', registrationTier: 'full', profileCompleted: true }) };
          if (sql.includes('INSERT INTO match_messages')) return insertedRow;
          return null;
        },
        async all() {
          if (sql.includes('WHERE conversation_id = ? GROUP BY')) return { results: [] };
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
  const response = await postMessage({
    request: req(true, { body: { id: 'msg_1', conversationId: 'local_temp_conv', withUserId: 'usr_2', text: 'Hello there' } }),
    env: { DB: db }
  });
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.equal(body.message.conversationId, 'match_1');
});
