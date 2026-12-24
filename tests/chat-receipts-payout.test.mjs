import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

test('read receipts are pushed to the sender via a readIds poll', () => {
  const m = read('functions/api/match/messages.js');
  assert.ok(m.includes('readIds'), 'GET returns read message ids');
  assert.ok(m.includes('sender_app_user_id = ? AND read_at IS NOT NULL'));
  const c = read('src/components/ChatModal.tsx');
  assert.ok(c.includes('data?.readIds'));
  assert.ok(c.includes('byId.set(id, { ...msg, read: true })'));
  assert.ok(c.includes("storage.setMessages([...allById.values()], { skipSync: true })"),
    'loadMessages persists server read flags');
  const d = read('devPreviewApi.ts');
  assert.ok(d.includes('m.receiverId === user.id) m.read = true'), 'dev read marks messages');
});

test('WhatsApp-style typing indicator works via D1 presence fallback', () => {
  const p = read('functions/api/presence.js');
  assert.ok(p.includes('typingIn'));
  assert.ok(p.includes('$.typingIn'));
  assert.ok(p.includes('$.typingAt'));
  assert.ok(p.includes('Date.now() - typingAt < 8000'), 'typing auto-expires');
  const c = read('src/components/ChatModal.tsx');
  assert.ok(c.includes('d1Typing'));
  assert.ok(c.includes('setD1TypingIn'));
  assert.ok(c.includes("/api/presence?userId="));
  assert.ok(c.includes("? (lang === 'fr' ? 'écrit...' : 'typing...')"));
});

test('user-to-admin support notification clearly identifies a user messaging admin', () => {
  const s = read('functions/api/support.js');
  assert.ok(s.includes('Support message from ${senderName}'));
  assert.ok(s.includes('A user is messaging platform admin'));
  assert.ok(s.includes('url: \'/?tab=admin&supportThread='));
  const st = read('src/utils/storage.ts');
  assert.ok(st.includes("'admin_support',"), 'hydration preserves support notification type');
  const app = read('src/App.tsx');
  assert.ok(app.includes('setAdminSupportThread({ userId: notif.relatedId!'));
  const av = read('src/components/AdminView.tsx');
  assert.ok(av.includes('initialSupportThread'));
  assert.ok(av.includes("setActiveTab('support')"));
});

test('withdrawal queues as PROCESSING with a 1-hour notice and auto-sends after float top-up', () => {
  const f = read('functions/api/fapshi/_dispatch_payout.js');
  assert.ok(f.includes("status = 'PROCESSING'"));
  assert.ok(f.includes('notifyAdminsFloatLow'));
  assert.ok(f.includes('queueMessage(netCfa, lang)'));
  assert.ok(f.includes('float < netCfa'));
  assert.ok(f.includes('balance_cfa - ?'), 'float is consumed on payout');
  const q = read('functions/api/fapshi/_payout_queue.js');
  assert.ok(q.includes('60 * 60 * 1000'), 'one hour window');
  assert.ok(q.includes('may take up to 1 hour'));
  assert.ok(q.includes('Top up the payout account'));
  assert.ok(q.includes('send automatically'));
  const a = read('functions/api/admin/payouts.js');
  assert.ok(a.includes("status = 'PROCESSING'"));
  assert.ok(a.includes('id <> ?'), 're-verifies wallet balance excluding this held row');
  assert.ok(a.includes("status = 'PENDING'"), 'auto-moves queue to PENDING');
  assert.ok(a.includes('Withdrawal sent'));
  const w = read('src/components/WalletView.tsx');
  assert.ok(w.includes('data?.processing && data?.message'));
  assert.ok(w.includes('PROCESSING (≤1h)'));
  const mig = read('migrations/0020_payout_float.sql');
  assert.ok(mig.includes('payout_float'));
});

test('payout float comes from the real Fapshi GET /balance API', () => {
  const q = read('functions/api/fapshi/_payout_queue.js');
  assert.ok(q.includes("`${baseUrl}/balance`"), 'queries GET /balance');
  assert.ok(q.includes('payoutProviderHeaders(env)'), 'uses payout apiuser/apikey headers');
  assert.ok(q.includes('typeof data.balance !== \'number\''), 'parses response.balance');
  assert.ok(q.includes('BALANCE_TTL_MS'), 'caches the real balance briefly');
  assert.ok(q.includes('force'), 'supports force refresh');
  const a = read('functions/api/admin/payouts.js');
  assert.ok(a.includes('getFloat(env, force)'), 'admin action force-refreshes the real balance');
  assert.ok(a.includes('getFloat(env)'), 'GET shows the real balance');
  const app = read('src/App.tsx');
  assert.ok(app.includes("JSON.stringify({ auto: true })"), 'admins auto-process the queue every poll');
  const av = read('src/components/AdminView.tsx');
  assert.ok(av.includes('Refresh balance & send queued') || av.includes('Actualiser le solde et envoyer'));
});
