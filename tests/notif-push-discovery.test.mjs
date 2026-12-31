import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onRequestPost as pushRead } from '../functions/api/push/read.js';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

test('all notification types from one peer fold under one group key', () => {
  const helper = read('src/utils/notificationGrouping.ts');
  assert.ok(helper.includes('export function notificationGroupKey'));
  assert.ok(helper.includes('n.groupKey'), 'uses stable groupKey when present');
  assert.ok(helper.includes('peer:${rel}'), 'falls back to peer id');
  assert.ok(!helper.includes('n.type'), 'grouping must not depend on type');
  const st = read('src/utils/storage.ts');
  assert.ok(st.includes('groupKey: peerKeyFromRow(row)'), 'hydration populates peer groupKey');
});

test('client uses shared grouping key in modal, badge and mark-read', () => {
  for (const f of ['src/components/NotificationsModal.tsx', 'src/App.tsx']) {
    const s = read(f);
    assert.ok(s.includes('notificationGroupKey'), `${f} uses shared helper`);
    assert.ok(!s.includes('${n.type}:${n.relatedId'), `${f} no old type-based key`);
  }
});

test('out-of-app push is deduped so refresh cannot re-alert', () => {
  const w = read('functions/api/push/_webpush.js');
  assert.ok(w.includes('dedupeKey'), 'callers supply a stable dedupe key');
  assert.ok(w.includes('deduped: true'), 'push send returns early when deduped');
  assert.ok(w.includes("WHERE app_user_id = ? AND tag = ? LIMIT 1"), 'permanent delivery dedupe');
  assert.ok(w.includes("type <> 'push_dedupe'") || read('functions/api/push/notifications.js').includes('push_dedupe'), 'dedupe rows hidden');
  const m = read('functions/api/match/messages.js');
  assert.ok(m.includes('dedupeKey: `match-${message.id}`'), 'match messages dedupe by id');
  const sw = read('public/sw.js');
  assert.ok(sw.includes('renotify: false'), 'SW no longer re-alerts same tag');
});

test('discovery never auto-changes the displayed profile', () => {
  const d = read('src/components/DiscoverView.tsx');
  assert.ok(!d.includes('setCurrentIndex(0);\n    } else'), 'no index reset on refresh');
  assert.ok(d.includes('const wantedId = displayedProfileIdRef.current'), 'profile pinned by id');
  assert.ok(d.includes('Math.min(currentIndex, rankedProfiles.length - 1)'), 'index clamped, not reset');
  assert.ok(d.includes('Math.min(prev, ranked.length - 1)'), 'out-of-range only clamps');
});

test('discovery refreshes the list on hydration and via the manual refresh button', () => {
  const d = read('src/components/DiscoverView.tsx');
  assert.ok(d.includes("window.addEventListener('judmispark_storage_hydrated', onHydrated)"),
    'list refreshes when server hydration delivers members');
  assert.ok(/loadProfiles\(\);\s+storage\.setSwipedIds\(\[\]\)/.test(d),
    'empty-state refresh forces a fresh ranking pass');
  assert.ok(d.includes('setFilters({ ...DEFAULT_DISCOVER_FILTERS })'),
    'new filter object always re-triggers the effect');
});

test('server stores the sender identity and returns it for in-app grouping', () => {
  const w = read('functions/api/push/_webpush.js');
  assert.ok(w.includes('sender_app_user_id'), 'push_notifications stores sender_app_user_id');
  assert.ok(w.includes('senderUserId: payload.senderUserId') || w.includes('payload.senderUserId || payload.fromUserId'), 'reads senderUserId');
  assert.ok(w.includes('senderUserId'), 'update/insert persist sender id');
  const get = read('functions/api/push/notifications.js');
  assert.ok(get.includes('sender_app_user_id AS senderAppUserId'), 'GET exposes sender id');
  assert.ok(get.includes("type <> 'push_dedupe'"), 'dedupe rows hidden');
  for (const f of [
    'functions/api/match/messages.js',
    'functions/api/community/messages.js',
    'functions/api/job-inquiry-messages.js',
    'functions/api/support.js',
    'functions/api/match/likes.js'
  ]) {
    assert.ok(read(f).includes('senderUserId: session.app_user_id'), `${f} passes the sender id`);
  }
});

test('hydration maps sender identity, latest preview and folded count per person', () => {
  const st = read('src/utils/storage.ts');
  assert.ok(st.includes('const senderId = String(row.senderAppUserId || \'\').trim()'), 'reads sender id');
  assert.ok(st.includes('senderId: senderId || undefined'), 'stores senderId on the notification');
  assert.ok(st.includes('if (senderId) return `peer:${senderId}`'), 'groups by sender id first');
  assert.ok(st.includes('extraCount = Math.max(0, parsed.length - 1)'), 'counts folded messages');
  assert.ok(st.includes('message = String(parsed[parsed.length - 1] || \'\').trim()'), 'latest message is the preview');
  assert.ok(st.includes('serverChatConvs'), 'local chat duplicates of server threads are dropped');
});

test('chat notifications are not mirrored twice (no duplicate rows/pushes)', () => {
  const st = read('src/utils/storage.ts');
  const addIdx = st.indexOf('addNotification(notif: InAppNotification)');
  const block = st.slice(addIdx, addIdx + 2400);
  assert.ok(block.includes('!CHAT_NOTIFICATION_TYPES.has(notif.type)'), 'chat types are not mirrored to /api/push/notify');
  assert.ok(block.includes("notif.type !== 'call'"), 'calls are not mirrored either');
  assert.ok(block.includes('senderUserId: notif.senderId'), 'mirror passes the sender identity');
});

test('tapping a notification deletes only that group server-side (never the whole inbox)', async () => {
  const app = read('src/App.tsx');
  assert.ok(app.includes('ids: groupIds,'), 'sends the group ids');
  assert.ok(!app.includes("markReadReliable({ conversationId: notif.relatedId || '' })"),
    'no empty conversationId that used to wipe every notification');
  assert.ok(!/markReadReliable\(\{\s*conversationId: notif\.relatedId \|\| ''/.test(app),
    'no empty conversationId that used to wipe every notification');
  const readSrc = read('functions/api/push/read.js');
  assert.ok(readSrc.includes('body.ids'), 'read API accepts explicit ids');
  assert.ok(readSrc.includes('senderId'), 'read API sweeps one sender');

  const executed = [];
  const env = {
    DB: {
      prepare(sql) {
        return {
          values: [],
          bind(...values) { this.values = values; return this; },
          async first() {
            if (sql.includes('FROM wallet_sessions')) {
              return {
                account_id: 'account-1',
                app_user_id: 'usr_me',
                wallet_id: 'WLT-1',
                email: 'member@example.test',
                profile_json: JSON.stringify({ id: 'usr_me' })
              };
            }
            return null;
          },
          async run() {
            executed.push({ sql, values: this.values });
            return { success: true, meta: { changes: 1 } };
          }
        };
      }
    }
  };
  const res = await pushRead({
    request: new Request('https://judmispark.example/api/push/read', {
      method: 'POST',
      headers: {
        Origin: 'https://judmispark.example',
        'Content-Type': 'application/json',
        Cookie: '__Host-judmi_wallet_session=test-token'
      },
      body: JSON.stringify({ ids: ['notif-1', 'notif-2'], senderId: 'usr_sarah' })
    }),
    env
  });
  assert.equal(res.status, 200);
  assert.ok(executed.some(({ sql, values }) => sql.includes('id IN (?, ?)') && values.includes('notif-1') && values.includes('notif-2')),
    'deletes only the tapped group ids');
  assert.ok(executed.some(({ sql, values }) => sql.includes('sender_app_user_id') && values.includes('usr_sarah')),
    'also sweeps other notifications from the same peer');
  assert.ok(!executed.some(({ sql, values }) => sql.includes('WHERE app_user_id = ?') && values.length === 1),
    'never deletes the entire inbox');
});

test('notification rows render like the Match page chat list (avatar, name, latest message, +N)', () => {
  const modal = read('src/components/NotificationsModal.tsx');
  assert.ok(modal.includes('storage.getUsers()'), 'looks up the sender profile');
  assert.ok(modal.includes('peerUser?.profilePicture'), 'shows the sender photo');
  assert.ok(modal.includes('peerUser?.displayName || notif.title'), 'shows the sender name');
  assert.ok(modal.includes('previewLines[previewLines.length - 1]'), 'latest message is the preview');
  assert.ok(modal.includes('extraMessages > 0'), 'shows +N for folded messages');
  const app = read('src/App.tsx');
  assert.ok(app.includes("case 'call':"), 'tapping a missed call opens the chat');
  assert.ok(app.includes('case \'djangi\':'), 'tapping a Djangi notification opens Djangi');
});

test('full-screen modals can never trap the user (backdrop tap and Escape both close)', () => {
  // A modal backdrop sits at z-50 — above the Discover card AND the bottom
  // dock (z-40) — so if a modal cannot be closed, every later tap looks dead:
  // "the discovery page doesn't change by clicking". Both modals therefore
  // need two independent escape hatches beyond their header buttons.
  const notif = read('src/components/NotificationsModal.tsx');
  assert.ok(notif.includes("e.key === 'Escape'"), 'notifications sheet closes on Escape');
  assert.ok(notif.includes('e.target === e.currentTarget'), 'notifications sheet closes on backdrop tap');
  const profile = read('src/components/ProfileDetailModal.tsx');
  assert.ok(profile.includes("e.key !== 'Escape'"), 'profile view closes on Escape');
  assert.ok(profile.includes('e.target === e.currentTarget'), 'profile view closes on backdrop tap');
  assert.ok(profile.includes('z-20'), 'Back/Close render above the action rail (the rail used to swallow their taps)');
});
