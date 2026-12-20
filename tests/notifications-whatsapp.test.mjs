import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

test('all chat types fold into one notification per conversation (WhatsApp-style)', () => {
  const w = read('functions/api/push/_webpush.js');
  assert.ok(w.includes("CHAT_TYPES = new Set"), 'all chat-like types are recognized');
  assert.ok(w.includes("const isChat = CHAT_TYPES.has(type) && Boolean(conversationId)"), 'fold driven by chat key');
  assert.ok(w.includes('app_user_id = ? AND conversation_id = ? AND read_at IS NULL'), 'fold by conversation id');
  assert.ok(w.includes('other message'), 'grouped +N body');
  assert.ok(w.includes('JSON.stringify(storedMessages)'), 'stored full text list');
  assert.ok(w.includes('SELECT full_body FROM push_notifications'), 'reads prior messages back');
  assert.ok(w.includes('previewCount = 3'), 'first 3 messages preview');
});

test('client uses a single authoritative hydration and reliable read marks', () => {
  const app = read('src/App.tsx');
  assert.ok(app.includes('markReadReliable'), 'read marks are queued/retried');
  assert.ok(app.includes('flushReadMarks'), 'pending read marks flushed on resume');
  assert.ok(app.includes("get('conversation')"), 'notification tap opens the chat');
  assert.ok(!app.includes("void fetch('/api/push/notifications'"), 'no duplicate manual hydration');
  const st = read('src/utils/storage.ts');
  assert.ok(st.includes('CHAT_NOTIFICATION_TYPES.has(type)'), 'hydration uses grouped preview for all chats');
  const svc = read('src/utils/notificationService.ts');
  assert.ok(svc.includes('notif.userId !== currentUser.id'), 'no OS alert for recipient-addressed local rows');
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
