import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  onRequestGet as getFollows,
  onRequestPost as postFollow,
  onRequestDelete as deleteFollow
} from '../functions/api/follows.js';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const TOKEN = 'test-session-token';

function makeDb(opts = {}) {
  const executed = [];
  const follows = new Set(opts.follows || []);
  const notifications = [];
  const db = {
    executed,
    follows,
    notifications,
    prepare(sql) {
      const stmt = {
        sql,
        values: [],
        bind(...values) { this.values = values; return stmt; },
        async first() {
          if (sql.includes('FROM wallet_sessions')) {
            return {
              account_id: 'account-1',
              app_user_id: 'usr_1',
              wallet_id: 'WLT-1',
              email: 'awa@example.test',
              profile_json: JSON.stringify({
                id: 'usr_1',
                displayName: 'Awa',
                profilePicture: '/api/media/awa.jpg'
              })
            };
          }
          if (sql.includes('FROM wallet_auth_users WHERE app_user_id')) {
            const id = this.values[0];
            return opts.members?.has(id) === false ? null : { app_user_id: id };
          }
          if (sql.includes('FROM wallet_auth_rate_limits')) {
            return { attempts: 1 };
          }
          if (sql.includes('FROM push_notifications') && sql.includes('tag = ?')) {
            const appUserId = this.values[0];
            const tag = this.values[1];
            const existing = notifications.find(
              (n) => n.app_user_id === appUserId && n.tag === tag && n.type !== 'push_dedupe' && !n.read_at
            );
            return existing ? { id: existing.id, full_body: existing.full_body } : null;
          }
          return null;
        },
        async all() {
          if (sql.includes('FROM user_follows WHERE follower_app_user_id')) {
            return {
              results: [...follows]
                .filter((pair) => pair.startsWith(`${this.values[0]}|`))
                .map((pair) => ({ followed_app_user_id: pair.split('|')[1] }))
            };
          }
          if (sql.includes('FROM user_follows WHERE followed_app_user_id')) {
            return {
              results: [...follows]
                .filter((pair) => pair.endsWith(`|${this.values[0]}`))
                .map((pair) => ({ follower_app_user_id: pair.split('|')[0] }))
            };
          }
          if (sql.includes('FROM push_subscriptions')) return { results: [] };
          if (sql.includes('FROM push_notifications')) return { results: [] };
          return { results: [] };
        },
        async run() {
          executed.push({ sql, values: this.values });
          if (sql.includes('INSERT INTO user_follows')) {
            const pair = `${this.values[0]}|${this.values[1]}`;
            if (follows.has(pair)) return { success: true, meta: { changes: 0 } };
            follows.add(pair);
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.includes('DELETE FROM user_follows')) {
            const pair = `${this.values[0]}|${this.values[1]}`;
            const had = follows.delete(pair);
            return { success: true, meta: { changes: had ? 1 : 0 } };
          }
          if (sql.includes('INSERT INTO push_notifications')) {
            const [id, app_user_id, title, body, url, type, created_at, delivered, sender_name, full_body, conversation_id, tag, source, read_at, sender_app_user_id] = this.values;
            notifications.push({
              id, app_user_id, title, body, url, type, created_at, delivered,
              sender_name, full_body, conversation_id, tag, source, read_at, sender_app_user_id
            });
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.includes('UPDATE push_notifications')) return { success: true, meta: { changes: 1 } };
          return { success: true, meta: { changes: 1 } };
        }
      };
      return stmt;
    }
  };
  return db;
}

function request(path, { method = 'GET', body = null, signedIn = true, origin = 'https://judmispark.example' } = {}) {
  return new Request(`https://judmispark.example${path}`, {
    method,
    headers: {
      ...(signedIn ? { Cookie: `__Host-judmi_wallet_session=${TOKEN}` } : {}),
      ...(method !== 'GET' ? { Origin: origin, 'Content-Type': 'application/json' } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
}

test('follows GET requires sign-in and lists following + followers from the server', async () => {
  const unauth = await getFollows({ request: request('/api/follows', { signedIn: false }), env: { DB: makeDb() } });
  assert.equal(unauth.status, 401);

  const db = makeDb({ follows: ['usr_1|usr_2', 'usr_3|usr_1'] });
  const res = await getFollows({ request: request('/api/follows'), env: { DB: db } });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.deepEqual(data.following, ['usr_2']);
  assert.deepEqual(data.followers, ['usr_3']);
});

test('following a member stores the pair and sends them a follow notification (in-app row + Web Push payload)', async () => {
  const db = makeDb();
  const res = await postFollow({
    request: request('/api/follows', { method: 'POST', body: { userId: 'usr_2' } }),
    env: { DB: db }
  });
  assert.equal(res.status, 201);
  const data = await res.json();
  assert.equal(data.following, true);
  assert.equal(data.notified, true);
  assert.ok(db.follows.has('usr_1|usr_2'), 'follow pair persisted');

  assert.equal(db.notifications.length, 1);
  const notif = db.notifications[0];
  assert.equal(notif.app_user_id, 'usr_2', 'notification addressed to the followed member');
  assert.equal(notif.type, 'follow');
  assert.equal(notif.sender_app_user_id, 'usr_1', 'grouped under the follower');
  assert.equal(notif.sender_name, 'Awa');
  assert.equal(notif.title, 'Awa', 'row leads with the follower name like a Match row');
  assert.equal(notif.body, 'Started following you', 'body carries the action only, no name repeat');
  assert.equal(notif.tag, 'follow-usr_1-usr_2');
  assert.equal(notif.url, '/?tab=lifestyle');
  assert.equal(notif.source, 'Community');
});

test('silent sync of a pre-existing follow stores it without notifying anyone', async () => {
  const db = makeDb();
  const res = await postFollow({
    request: request('/api/follows', { method: 'POST', body: { userId: 'usr_2', silent: true } }),
    env: { DB: db }
  });
  assert.equal(res.status, 201);
  const data = await res.json();
  assert.equal(data.following, true);
  assert.equal(data.notified, false, 'a synced legacy follow never notifies');
  assert.ok(db.follows.has('usr_1|usr_2'), 'pair still stored');
  assert.equal(db.notifications.length, 0, 'no notification row for the silent sync');
});

test('repeating the same follow is idempotent and never notifies twice', async () => {
  const db = makeDb();
  const first = await postFollow({
    request: request('/api/follows', { method: 'POST', body: { userId: 'usr_2' } }),
    env: { DB: db }
  });
  assert.equal(first.status, 201);
  const second = await postFollow({
    request: request('/api/follows', { method: 'POST', body: { userId: 'usr_2' } }),
    env: { DB: db }
  });
  assert.equal(second.status, 200);
  assert.equal((await second.json()).notified, false);
  assert.equal(db.notifications.length, 1, 'no duplicate follow notification');
});

test('follow validation: self, unknown member, malformed id and cross-origin are rejected', async () => {
  const db = makeDb();
  const self = await postFollow({
    request: request('/api/follows', { method: 'POST', body: { userId: 'usr_1' } }),
    env: { DB: db }
  });
  assert.equal(self.status, 400);

  // A fresh db whose member lookup misses for this check.
  const missDb = makeDb();
  const origPrepare = missDb.prepare.bind(missDb);
  missDb.prepare = (sql) => {
    const stmt = origPrepare(sql);
    if (sql.includes('FROM wallet_auth_users')) {
      stmt.first = async () => null;
    }
    return stmt;
  };
  const notFound = await postFollow({
    request: request('/api/follows', { method: 'POST', body: { userId: 'usr_404' } }),
    env: { DB: missDb }
  });
  assert.equal(notFound.status, 404);

  const bad = await postFollow({
    request: request('/api/follows', { method: 'POST', body: { userId: 'x' } }),
    env: { DB: makeDb() }
  });
  assert.equal(bad.status, 400);

  const cross = await postFollow({
    request: request('/api/follows', { method: 'POST', body: { userId: 'usr_2' }, origin: 'https://evil.example' }),
    env: { DB: makeDb() }
  });
  assert.equal(cross.status, 403);
  assert.equal(db.notifications.length, 0);
});

test('unfollowing removes the pair silently and a later re-follow notifies again', async () => {
  const db = makeDb({ follows: ['usr_1|usr_2'] });
  const del = await deleteFollow({
    request: request('/api/follows', { method: 'DELETE', body: { userId: 'usr_2' } }),
    env: { DB: db }
  });
  assert.equal(del.status, 200);
  const delData = await del.json();
  assert.equal(delData.following, false);
  assert.equal(delData.removed, true);
  assert.ok(!db.follows.has('usr_1|usr_2'));
  assert.equal(db.notifications.length, 0, 'unfollow never notifies');

  const again = await postFollow({
    request: request('/api/follows', { method: 'POST', body: { userId: 'usr_2' } }),
    env: { DB: db }
  });
  assert.equal(again.status, 201);
  assert.equal(db.notifications.length, 1, 're-follow notifies the member again');
});

test('discover has a Follow button wired to the server-synced follow action', () => {
  const d = read('src/components/DiscoverView.tsx');
  assert.ok(d.includes('discover-follow-btn'), 'follow button on the discovery card');
  assert.ok(d.includes('UserPlus') && d.includes('UserCheck'), 'follow/unfollow icons');
  assert.ok(d.includes('storage.setFollowUser(currentUser.id, profile.id, next)'), 'uses the server-synced follow action');
  assert.ok(d.includes('const handleToggleFollow = async'), 'async follow handler');
  assert.ok(d.includes('window.addEventListener(\'judmispark_storage_hydrated\', onHydrated)'), 'still refreshes without changing profile');
  assert.ok(!d.includes('setCurrentIndex(0);\n  };'), 'follow must not reset discovery position');
});

test('lifestyle feed and 24h moments only show followed members, and the all-users strip is replaced', () => {
  const l = read('src/components/LifestylePagesView.tsx');
  assert.ok(!l.includes('People You Can Follow'), 'old all-users follow strip removed');
  assert.ok(!l.includes('allUsers.map'), 'no all-users rendering');
  assert.ok(l.includes('isPostVisibleToViewer'), 'feed visibility helper still exists');
  assert.ok(l.includes('return followedIds.includes(p.authorId);'), 'user posts restricted to followed members');
  assert.ok(!l.includes("if (p.visibility === 'public') return true;"), 'non-followed public posts are no longer shown in the feed');
  assert.ok(l.includes("(m.userId === currentUser.id || followedIds.includes(m.userId))"), '24h moments restricted to self + followed');
  assert.ok(l.includes('Following · 24h feed'), 'new 24h feed of followed users');
  assert.ok(l.includes('followingFeed'), 'renders followed members with their active 24h moments');
  assert.ok(l.includes('Find people in Discover'), 'empty state routes to Discover to follow people');
  assert.ok(l.includes('storage.setFollowUser(currentUser.id, targetId, next)'), 'follow toggles server-synced');
  assert.ok(l.includes("window.addEventListener('judmispark_storage_hydrated', onHydrated)"), 'refreshes when follows hydrate');
});

test('follow notifications are hydrated, rendered and routed like other notifications', () => {
  const types = read('src/types.ts');
  assert.ok(types.includes("| 'follow'"), 'InAppNotification includes follow');
  const st = read('src/utils/storage.ts');
  assert.ok(st.includes("'follow'"), 'hydration knows the follow type');
  assert.ok(st.includes('async hydrateFollows()'), 'follows hydrate from the server');
  assert.ok(st.includes('silent: true'), 'legacy follows sync silently (never re-notify anyone)');
  assert.ok(st.includes('async setFollowUser('), 'follow changes sync to the server');
  assert.ok(st.includes('const follow = tag.match(/^follow-'), 'legacy follow rows fold under the follower');
  const modal = read('src/components/NotificationsModal.tsx');
  assert.ok(modal.includes("case 'follow':"), 'follow icon in notifications modal');
  assert.ok(modal.includes('UserPlus'), 'uses a person-plus icon');
  const app = read('src/App.tsx');
  assert.ok(app.includes('void storage.hydrateFollows();'), 'follows hydrate on login + refresh');
  assert.ok(app.includes("case 'follow':"), 'tapping a follow notification opens the follower');
  const webpush = read('functions/api/push/_webpush.js');
  assert.ok(webpush.includes("type === 'follow'"), 'push source label for follows');
  const profile = read('src/components/ProfileDetailModal.tsx');
  assert.ok(profile.includes('storage.setFollowUser(current.id, user.id, next)'), 'profile modal uses the server follow');
  assert.ok(!profile.includes('notif_follow_'), 'no client-side follow notification mirror');
});
