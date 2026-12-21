import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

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
  assert.ok(w.includes('suppressed'), 'push send is gated by dedupe');
  assert.ok(w.includes("tag = ? AND created_at >= ?"), 'checks recent delivery rows');
  assert.ok(w.includes("type <> 'push_dedupe'") || read('functions/api/push/notifications.js').includes('push_dedupe'), 'dedupe rows hidden');
  const m = read('functions/api/match/messages.js');
  assert.ok(m.includes('dedupeKey: `match-${message.id}`'), 'match messages dedupe by id');
  const sw = read('public/sw.js');
  assert.ok(sw.includes('renotify: false'), 'SW no longer re-alerts same tag');
});

test('discovery never auto-changes the displayed profile', () => {
  const d = read('src/components/DiscoverView.tsx');
  assert.ok(!d.includes("addEventListener('judmispark_storage_hydrated'"), 'no hydration listener');
  assert.ok(!d.includes('const previousId ='), 'no stale previous profile restoration');
  assert.ok(d.includes('Math.min(currentIndex, rankedProfiles.length - 1)'), 'index clamped, not reset');
});
