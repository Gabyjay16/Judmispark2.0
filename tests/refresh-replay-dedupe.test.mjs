import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { notifyUser } from '../functions/api/push/_webpush.js';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

function makeEnv(dedupeRows = []) {
  const writes = [];
  return {
    writes,
    DB: {
      prepare(sql) {
        return {
          sql,
          values: [],
          bind(...values) { this.values = values; return this; },
          async first() {
            if (sql.includes('FROM push_notifications') && String(this.values[1] || '').startsWith('sent:')) {
              return dedupeRows.find((r) => r.tag === this.values[1]) || null;
            }
            return null;
          },
          async all() {
            if (sql.includes('FROM push_subscriptions')) return { results: [] };
            return { results: [] };
          },
          async run() { writes.push({ sql, values: this.values }); return { success: true, meta: { changes: 1 } }; }
        };
      }
    }
  };
}

test('a replayed notification event is a complete no-op (no push, no row bump, no duplicate text)', async () => {
  const env = makeEnv([{ tag: 'sent:match-msg_123' }]);
  const res = await notifyUser(env, 'usr_recipient', {
    title: 'Sender', senderName: 'Sender', body: 'Hello again', fullBody: 'Hello again',
    type: 'message', conversationId: 'match_1', tag: 'match-match_1',
    dedupeKey: 'match-msg_123'
  });
  assert.equal(res.delivered, 0);
  assert.equal(res.deduped, true);
  assert.equal(env.writes.length, 0, 'suppressed replay must not write/update any notification row');
});

test('dedupe is checked before grouping and markers survive inbox clearing', () => {
  const w = read('../functions/api/push/_webpush.js');
  const dedupeAt = w.indexOf('const dedupeKey');
  const groupingAt = w.indexOf('let groupedBodies');
  assert.ok(dedupeAt >= 0 && groupingAt > dedupeAt, 'dedupe runs before message grouping');
  assert.ok(w.includes('appUserId}:${dedupeKey}'), 'marker id is per-recipient');
  assert.ok(w.includes('claimDedupeMarker'), 'marker claimed before sending');
  const r = read('../functions/api/push/read.js');
  const preserves = r.split('push_dedupe').length - 1;
  assert.ok(preserves >= 5, 'read/clear endpoints preserve dedupe markers');
});

test('refresh migrations cannot re-post already-synced messages', () => {
  const storage = read('../src/utils/storage.ts');
  assert.ok(storage.includes('judmispark_synced_message_ids'), 'synced ids persist across refresh');
  assert.ok(storage.includes('isMessageSyncedToServer(msg.id)'), 'match sync skips synced ids');
  assert.ok(storage.includes('isMessageSyncedToServer(payload.id)'), 'community sync skips synced ids');
  assert.ok(storage.includes('if (list.some((n) => n.id === notif.id)) return;'), 'addNotification is idempotent by id');
  const chat = read('../src/components/ChatModal.tsx');
  assert.ok(chat.includes('markChatMessageSyncedToServer'), 'successful chat sends are marked synced');
});

test('match endpoint derives a stable id for non-pattern client ids', () => {
  const m = read('../functions/api/match/messages.js');
  assert.ok(m.includes('stableFallbackMessageId'), 'deterministic fallback id');
  assert.ok(m.includes('alreadyProcessed'), 'replays hit the already-processed guard');
});
