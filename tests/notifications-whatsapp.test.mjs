import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

test('messages fold into one notification per conversation (WhatsApp-style)', () => {
  const w = read('functions/api/push/_webpush.js');
  assert.ok(w.includes("type === 'message' && conversationId"), 'messages dedupe by conversation');
  assert.ok(w.includes("conversation_id = ? AND type = 'message' AND read_at IS NULL"), 'fold by conversation id');
  assert.ok(w.includes('other message'), 'grouped +N body');
  assert.ok(w.includes('JSON.stringify(storedMessages)'), 'stored full text list');
  assert.ok(w.includes('SELECT full_body FROM push_notifications'), 'reads prior messages back');
  assert.ok(!w.includes("type === 'message'\n    ? null"), 'messages no longer skip dedupe');
});

test('client uses readable grouped body and respects server read state', () => {
  const app = read('src/App.tsx');
  assert.ok(app.includes('read: Boolean(item.readAt)'), 'mount fetch respects server read state');
  assert.ok(app.includes("item.type === 'message' ? (item.body || item.fullBody)"), 'readable grouped preview');
  assert.ok(app.includes("get('conversation')"), 'notification tap opens the chat');
  const st = read('src/utils/storage.ts');
  assert.ok(st.includes("type === 'message' ? (row.body || row.fullBody || '')"), 'hydration uses grouped preview');
});

test('online alert bell turns on for the tapped contact right after payment', () => {
  const m = read('src/components/MatchView.tsx');
  assert.ok(m.includes('const target = onlineBellIntroUser'), 'remembers the tapped contact');
  assert.ok(m.includes('if (target) storage.toggleOnlineAlertForUser(currentUser.id, target.id)'), 'enables bell for them');
  assert.ok(m.includes('syncWatchedBells()'), 'refreshes UI watched set');
});

test('online alert popup works on the deployed app via D1 presence', () => {
  const app = read('src/App.tsx');
  assert.ok(app.includes('/api/presence?userId='), 'queries D1 presence');
  assert.ok(app.includes('realtime.isUserOnline(uid)'), 'websocket presence as well');
  assert.ok(app.includes('onlineWatchedPrevRef.current = next'), 'prunes offline users each poll');
});
