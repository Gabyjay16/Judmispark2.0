import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onRequestGet } from '../functions/api/admin/finance.js';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

function makeRequest(role, params = '') {
  return new Request(`https://judmispark.example/api/admin/finance${params}`, {
    method: 'GET',
    headers: { Origin: 'https://judmispark.example', Cookie: '__Host-judmi_wallet_session=test-token' }
  });
}

function makeEnv(role, totals = {}) {
  return {
    DB: {
      prepare(sql) {
        return {
          sql,
          values: [],
          bind(...v) { this.values = v; return this; },
          async first() {
            if (sql.includes('FROM wallet_sessions')) {
              return {
                account_id: 'account-1', app_user_id: 'usr_admin', wallet_id: 'WLT-1',
                email: 'admin@example.test',
                profile_json: JSON.stringify({ id: 'usr_admin', displayName: 'Admin', role })
              };
            }
            const s = sql;
            if (s.includes('fapshi_payouts') && s.includes('fee_cfa')) return { total: 250, count: 5 };
            if (s.includes('push_job_alert_subs')) return { total: 1000, count: 2 };
            if (s.includes("collection = 'travel_route_alerts'")) return { count: 3 };
            if (s.includes("collection = 'travel_request_access'")) return { count: 2 };
            if (s.includes("collection = 'online_alert_access'")) return { count: 10 };
            if (s.includes("entry_type = 'TOPUP'") && s.includes('SUM(amount_cfa)') && s.includes('COUNT(*)')) return { total: 500000, count: 100 };
            if (s.includes("entry_type = 'TOPUP'") && s.includes('SUM(amount_cfa)')) return { total: 500000 };
            if (s.includes('escrow_credits')) return { total: 0 };
            if (s.includes('fapshi_payouts')) return { total: 50000 };
            if (s.includes('escrow_contracts')) return { total: 0 };
            return null;
          },
          async all() {
            if (this.sql.includes('wallet_ledger')) return { results: [] };
            return { results: [] };
          }
        };
      }
    }
  };
}

test('finance desk is admin-only', async () => {
  const res = await onRequestGet({ request: makeRequest('user'), env: makeEnv('user') });
  assert.equal(res.status, 403);
});

test('finance desk labels all platform payments as revenue and shows the total', async () => {
  const res = await onRequestGet({ request: makeRequest('admin'), env: makeEnv('admin') });
  assert.equal(res.status, 200);
  const data = await res.json();
  // 5 withdrawal fees (250) + 3 route alerts (1500) + 2 travel access (1000)
  // + 2 job alerts (1000) + 10 online alerts (250) = 4000
  assert.equal(data.totalRevenueCfa, 4000);
  assert.equal(data.revenue.length, 5);
  for (const r of data.revenue) assert.ok(r.label, 'every revenue item has a label');
  const online = data.revenue.find((r) => r.source === 'online_alert');
  assert.equal(online.amountCfa, 250);
  assert.equal(online.count, 10);
  assert.ok(data.totalWalletMoneyCfa >= 0);
  assert.ok('thisWeekCfa' in data.topups);
  assert.ok('lastWeekCfa' in data.topups);
  assert.ok('customCfa' in data.topups);
});

test('finance desk honours a custom date range', async () => {
  const res = await onRequestGet({
    request: makeRequest('admin', '?from=2026-12-01&to=2026-12-15'),
    env: makeEnv('admin')
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.topups.from, '2026-12-01');
  assert.equal(data.topups.to, '2026-12-15');
});

test('online alert access is a paid 25 CFA / 7-day weekly pass', () => {
  const types = read('src/types.ts');
  assert.ok(types.includes('export interface OnlineAlertAccess'));
  assert.ok(types.includes('feePaidCfa: number'));
  assert.ok(types.includes('watchedUserIds: string[]'));
  assert.ok(types.includes("'online_alert_expiry'"));
  const storage = read('src/utils/storage.ts');
  assert.ok(storage.includes('ONLINE_ALERT_ACCESS:'));
  assert.ok(storage.includes('purchaseOnlineAlertAccess(userId: string'));
  assert.ok(storage.includes('calculateAvailableBalanceCfa(userId) < 25'));
  assert.ok(storage.includes('cfaAmount: 25'));
  assert.ok(storage.includes('7 * 24 * 60 * 60 * 1000'));
  assert.ok(storage.includes('toggleOnlineAlertForUser(userId: string'));
  assert.ok(storage.includes('setOnlineAlertExpiryWarned(userId: string)'));
  assert.ok(storage.includes("{ name: 'online_alert_access'"));
  const shared = read('functions/api/collections/_shared.js');
  assert.ok(shared.includes('online_alert_access: { ownerField: \'userId\', mineOnly: true }'));
});

test('chat rows have a bell toggle with a first-time explanation box', () => {
  const m = read('src/components/MatchView.tsx');
  assert.ok(m.includes('BellRing') && m.includes('Bell,'));
  assert.ok(m.includes('handleToggleOnlineBell'));
  assert.ok(m.includes('toggleOnlineAlertForUser(currentUser.id, user.id)'));
  assert.ok(m.includes('watchedBells.has(otherUser.id)'));
  assert.ok(m.includes('e.stopPropagation()'));
  // first ever tap opens an explanation box, not a direct charge
  assert.ok(m.includes('onlineBellIntroUser'));
  assert.ok(m.includes('judmispark_online_bell_intro_seen_'));
  assert.ok(m.includes('handlePayOnlineBellIntro'));
  assert.ok(m.includes('Pay 25 CFA & continue') || m.includes('Payer 25 CFA et continuer'));
  assert.ok(m.includes('purchaseOnlineAlertAccess(currentUser.id, currentUser.walletId)'));
});

test('server notifies online watchers and warns 6h before expiry', () => {
  const p = read('functions/api/presence.js');
  assert.ok(p.includes('notifyOnlineWatchers'));
  assert.ok(p.includes('notifyExpiringAccesses'));
  const mod = read('functions/api/presence/_online_alerts.js');
  assert.ok(mod.includes('6 * 60 * 60 * 1000'), 'six-hour warning window');
  assert.ok(mod.includes('watchedUserIds.includes(userId)'));
  assert.ok(mod.includes("type: 'online_alert'"));
  assert.ok(mod.includes("type: 'online_alert_expiry'"));
  assert.ok(mod.includes('expiryWarnedAt'), 'expiry warning is deduped');
  assert.ok(mod.includes('online-alert-') || mod.includes('tag:'), 'push tag dedupes alerts');
});

test('app shows in-app popup when a watched contact comes online', () => {
  const app = read('src/App.tsx');
  assert.ok(app.includes('realtime.subscribe(checkOnline)'));
  assert.ok(app.includes('realtime.isUserOnline(uid)'));
  assert.ok(app.includes('onlineWatchedPrevRef'));
  assert.ok(app.includes("type: 'online_alert'"));
  assert.ok(app.includes("type: 'online_alert_expiry'"));
  assert.ok(app.includes('6 * 60 * 60 * 1000'));
});
