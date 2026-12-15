import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestGet as getCommunity, onRequestPost as postCommunity } from '../functions/api/community/messages.js';
import { onRequestGet as getMoments, onRequestPost as postMoment, onRequestDelete as deleteMoment } from '../functions/api/moments.js';
import { onRequestPost as postEvent } from '../functions/api/events.js';

const TOKEN = 'test-session-token';

const insertedRow = {
  seq: 3,
  id: 'evtm_1',
  kind: 'event',
  room_id: 'evt_1',
  sender_app_user_id: 'usr_1',
  sender_name: 'Sender',
  sender_photo: '',
  receiver_app_user_id: null,
  channel: null,
  text: 'Hello event',
  image_url: null,
  voice_url: null,
  voice_duration: null,
  reply_to_json: null,
  created_at: '2026-12-15T10:00:00.000Z'
};

function makeDb(opts = {}) {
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
              profile_json: JSON.stringify({ id: 'usr_1', displayName: 'Sender', profilePicture: '' })
            };
          }
          if (sql.includes('INSERT INTO community_messages')) return insertedRow;
          if (sql.includes('INSERT INTO moments')) return { id: 'mom_1' };
          if (sql.includes('SELECT creator_app_user_id')) return opts.existingCreator ?? null;
          if (sql.includes('SELECT payload_json FROM events')) return opts.eventPayloadRow ?? null;
          if (sql.includes('SELECT payload_json FROM moments')) return opts.momentPayloadRow ?? null;
          if (sql.includes('FROM page_chat_threads WHERE id')) return opts.thread ?? null;
          if (sql.includes('FROM community_messages WHERE id')) return opts.existingMessage ?? null;
          return null;
        },
        async all() {
          if (sql.includes('FROM community_messages')) return { results: opts.communityRows || [] };
          if (sql.includes('FROM push_subscriptions')) return { results: [] };
          return { results: [] };
        },
        async run() {
          executed.push({ sql, values: this.values });
          return { success: true, meta: { changes: opts.deleteChanges ?? 1 } };
        }
      };
    }
  };
}

function request(path, { method = 'POST', body = null, signedIn = true } = {}) {
  return new Request(`https://judmispark.example${path}`, {
    method,
    headers: {
      ...(signedIn ? { Cookie: `__Host-judmi_wallet_session=${TOKEN}` } : {}),
      ...(method !== 'GET' ? { Origin: 'https://judmispark.example', 'Content-Type': 'application/json' } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
}

test('community chat requires sign-in', async () => {
  const response = await getCommunity({
    request: request('/api/community/messages?kind=event&roomId=evt_1', { method: 'GET', signedIn: false }),
    env: { DB: makeDb() }
  });
  assert.equal(response.status, 401);
});

test('event message is stored and joined members are push-notified', async () => {
  const db = makeDb({
    eventPayloadRow: { payload_json: JSON.stringify({ joinedUserIds: ['usr_1', 'usr_2'] }) }
  });
  const response = await postCommunity({
    request: request('/api/community/messages', {
      body: { kind: 'event', roomId: 'evt_1', id: 'evtm_1', text: 'Hello event' }
    }),
    env: { DB: db }
  });
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.equal(body.message.senderId, 'usr_1');
  assert.ok(db.executed.some(({ sql }) => sql.includes('INSERT INTO push_notifications')));
});

test('page chat is restricted to its participants', async () => {
  const thread = {
    id: 'pg_thr_1', page_id: 'page_1', page_name: 'Page', page_avatar: '',
    visitor_app_user_id: 'usr_8', visitor_name: 'V', owner_app_user_id: 'usr_9',
    last_message_text: '', last_message_at: null, created_at: '2026-12-15T10:00:00.000Z', updated_at: '2026-12-15T10:00:00.000Z'
  };
  const response = await getCommunity({
    request: request('/api/community/messages?kind=page&roomId=pg_thr_1', { method: 'GET' }),
    env: { DB: makeDb({ thread }) }
  });
  assert.equal(response.status, 403);
});

test('private trip messages are only returned to their participants', async () => {
  const rows = [
    { ...insertedRow, kind: 'trip', room_id: 'ride_1', channel: 'forum', text: 'forum hi' },
    { ...insertedRow, seq: 4, id: 'trip_2', kind: 'trip', room_id: 'ride_1', channel: 'private', sender_app_user_id: 'usr_2', receiver_app_user_id: 'usr_9', text: 'secret' }
  ];
  const response = await getCommunity({
    request: request('/api/community/messages?kind=trip&roomId=ride_1', { method: 'GET' }),
    env: { DB: makeDb({ communityRows: rows }) }
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.messages.length, 1);
  assert.equal(body.messages[0].text, 'forum hi');
});

test('only the sender can delete a community message', async () => {
  const response = await postCommunity({
    request: request('/api/community/messages', {
      body: { action: 'delete', kind: 'event', roomId: 'evt_1', messageId: 'evtm_9' }
    }),
    env: { DB: makeDb({ existingMessage: { ...insertedRow, sender_app_user_id: 'usr_2' } }) }
  });
  assert.equal(response.status, 403);
});

test('moments can only be posted as yourself and likes apply server-side', async () => {
  const spoofed = await postMoment({
    request: request('/api/moments', {
      body: { moment: { id: 'mom_1', userId: 'usr_2', mediaUrl: 'https://images.example.test/a.jpg', viewedBy: [], likedBy: [], comments: [], createdAt: '2026-12-15T10:00:00.000Z', expiresAt: '2026-12-16T10:00:00.000Z' } }
    }),
    env: { DB: makeDb() }
  });
  assert.equal(spoofed.status, 403);

  const stored = {
    id: 'mom_1', userId: 'usr_2', mediaUrl: 'https://images.example.test/a.jpg',
    viewedBy: [], likedBy: [], comments: []
  };
  const liked = await postMoment({
    request: request('/api/moments', { body: { action: 'interact', momentId: 'mom_1', interaction: 'like' } }),
    env: { DB: makeDb({ momentPayloadRow: { payload_json: JSON.stringify(stored) } }) }
  });
  assert.equal(liked.status, 200);
  assert.deepEqual((await liked.json()).moment.likedBy, ['usr_1']);
});

test('moment deletion is owner-scoped', async () => {
  const response = await deleteMoment({
    request: request('/api/moments', { method: 'DELETE', body: { id: 'mom_1' } }),
    env: { DB: makeDb({ deleteChanges: 0 }) }
  });
  assert.equal(response.status, 404);
});

test('events can only be created as yourself; joining updates the stored list', async () => {
  const spoofed = await postEvent({
    request: request('/api/events', {
      body: { event: { id: 'evt_1', creatorId: 'usr_2', title: 'Party', joinedUserIds: [], createdAt: '2026-12-15T10:00:00.000Z' } }
    }),
    env: { DB: makeDb() }
  });
  assert.equal(spoofed.status, 403);

  const joined = await postEvent({
    request: request('/api/events', { body: { action: 'join', eventId: 'evt_1' } }),
    env: { DB: makeDb({ eventPayloadRow: { payload_json: JSON.stringify({ id: 'evt_1', creatorId: 'usr_2', joinedUserIds: [] }) } }) }
  });
  assert.equal(joined.status, 200);
  assert.deepEqual((await joined.json()).event.joinedUserIds, ['usr_1']);
});
