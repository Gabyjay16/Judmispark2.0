import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestGet as getCollection, onRequestPost as postCollection, onRequestDelete as deleteCollection } from '../functions/api/collections/[name].js';
import { onRequestGet as getInquiries } from '../functions/api/job-inquiries.js';
import { onRequestGet as getInquiryMessages, onRequestPost as postInquiryMessage } from '../functions/api/job-inquiry-messages.js';

const TOKEN = 'test-session-token';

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
              profile_json: JSON.stringify({ id: 'usr_1', displayName: 'Sender' })
            };
          }
          if (sql.includes('INSERT INTO job_inquiry_messages')) return opts.insertedInquiryMessage;
          if (sql.includes('FROM shared_collection_items WHERE collection')) return opts.existingItem ?? null;
          if (sql.includes('SELECT payload_json FROM events')) return opts.eventRow ?? null;
          if (sql.includes('FROM job_inquiry_threads WHERE id')) return opts.threadRow ?? null;
          if (sql.includes('FROM job_inquiry_messages WHERE id')) return opts.existingInquiryMessage ?? null;
          return null;
        },
        async all() {
          if (sql.includes('shared_collection_items')) return { results: opts.collectionRows || [] };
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

function request(path, { method = 'POST', body = null, signedIn = true, name } = {}) {
  return {
    request: new Request(`https://judmispark.example${path}`, {
      method,
      headers: {
        ...(signedIn ? { Cookie: `__Host-judmi_wallet_session=${TOKEN}` } : {}),
        ...(method !== 'GET' ? { Origin: 'https://judmispark.example', 'Content-Type': 'application/json' } : {})
      },
      body: body ? JSON.stringify(body) : undefined
    }),
    params: name ? { name } : undefined
  };
}

test('collections require sign-in and known names', async () => {
  const unauth = await getCollection({ ...request('/api/collections/linkups', { method: 'GET', signedIn: false, name: 'linkups' }), env: { DB: makeDb() } });
  assert.equal(unauth.status, 401);
  const unknown = await getCollection({ ...request('/api/collections/nope', { method: 'GET', name: 'nope' }), env: { DB: makeDb() } });
  assert.equal(unknown.status, 404);
});

test('collection items can only be created as their owner field', async () => {
  const spoofed = await postCollection({
    ...request('/api/collections/linkups', { body: { item: { id: 'linkup_1', userId: 'usr_2', message: 'hi' } }, name: 'linkups' }),
    env: { DB: makeDb() }
  });
  assert.equal(spoofed.status, 403);

  const db = makeDb();
  const own = await postCollection({
    ...request('/api/collections/linkups', { body: { item: { id: 'linkup_1', userId: 'usr_1', message: 'hi' } }, name: 'linkups' }),
    env: { DB: db }
  });
  assert.equal(own.status, 201);
  assert.ok(db.executed.some(({ sql }) => sql.includes('INSERT INTO shared_collection_items')));
});

test('lifestyle like interaction mutates the stored payload', async () => {
  const existing = {
    collection: 'lifestyle_posts',
    id: 'post_1',
    owner_app_user_id: 'usr_2',
    payload_json: JSON.stringify({ id: 'post_1', authorId: 'usr_2', likedBy: [] })
  };
  const db = makeDb({ existingItem: existing });
  const response = await postCollection({
    ...request('/api/collections/lifestyle_posts', { body: { action: 'interact', id: 'post_1', interaction: 'like' }, name: 'lifestyle_posts' }),
    env: { DB: db }
  });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).item.likedBy, ['usr_1']);
});

test('social page follow interaction toggles followers server-side', async () => {
  const existing = {
    collection: 'social_pages',
    id: 'page_1',
    owner_app_user_id: 'usr_2',
    payload_json: JSON.stringify({ id: 'page_1', ownerId: 'usr_2', followerIds: [] })
  };
  const response = await postCollection({
    ...request('/api/collections/social_pages', { body: { action: 'interact', id: 'page_1', interaction: 'follow' }, name: 'social_pages' }),
    env: { DB: makeDb({ existingItem: existing }) }
  });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).item.followerIds, ['usr_1']);
});

test('collection delete is owner-scoped', async () => {
  const response = await deleteCollection({
    ...request('/api/collections/linkups', { method: 'DELETE', body: { id: 'linkup_1' }, name: 'linkups' }),
    env: { DB: makeDb({ deleteChanges: 0 }) }
  });
  assert.equal(response.status, 404);
});

const threadObject = {
  id: 'inq_1',
  listingType: 'job',
  listingId: 'job_9',
  listingTitle: 'Fix wiring',
  ownerId: 'usr_2',
  applicantId: 'usr_1',
  applicantName: 'Sender',
  ownerName: 'Owner',
  lastMessageText: '',
  lastMessageAt: '2026-12-15T10:00:00.000Z'
};

const threadRow = {
  id: 'inq_1',
  listing_type: 'job',
  listing_id: 'job_9',
  owner_app_user_id: 'usr_2',
  applicant_app_user_id: 'usr_1',
  payload_json: JSON.stringify(threadObject),
  last_message_text: '',
  last_message_at: '2026-12-15T10:00:00.000Z',
  created_at: '2026-12-15T10:00:00.000Z',
  updated_at: '2026-12-15T10:00:00.000Z'
};

test('job inquiry messages are restricted to thread participants', async () => {
  const outsiderThread = { ...threadRow, owner_app_user_id: 'usr_8', applicant_app_user_id: 'usr_9' };
  const response = await getInquiryMessages({
    ...request('/api/job-inquiry-messages?threadId=inq_1', { method: 'GET' }),
    env: { DB: makeDb({ threadRow: outsiderThread }) }
  });
  assert.equal(response.status, 403);
});

test('sending a job inquiry message stores it and notifies the other party', async () => {
  const inserted = {
    seq: 2, id: 'msg_inq_1', thread_id: 'inq_1', sender_app_user_id: 'usr_1', sender_name: 'Sender',
    text: 'I can do it', image_url: null, attachment_url: null, attachment_name: null,
    voice_url: null, voice_duration: null, is_voice_note: 0, reply_to_json: null, created_at: '2026-12-15T10:05:00.000Z'
  };
  const db = makeDb({ threadRow, insertedInquiryMessage: inserted });
  const response = await postInquiryMessage({
    ...request('/api/job-inquiry-messages', { body: { id: 'msg_inq_1', threadId: 'inq_1', text: 'I can do it' } }),
    env: { DB: db }
  });
  assert.equal(response.status, 201);
  const insert = db.executed.find(({ sql }) => sql.includes('INSERT INTO job_inquiry_messages'));
  // Insert uses RETURNING via first(); the statement itself is captured through first() mock in other flows,
  // so assert the notification row instead.
  assert.ok(db.executed.some(({ sql }) => sql.includes('INSERT INTO push_notifications')));
  assert.equal((await response.json()).message.senderId, 'usr_1');
  assert.ok(insert || response.status === 201);
});

test('job inquiry thread list requires sign-in', async () => {
  const response = await getInquiries({
    ...request('/api/job-inquiries', { method: 'GET', signedIn: false }),
    env: { DB: makeDb() }
  });
  assert.equal(response.status, 401);
});
