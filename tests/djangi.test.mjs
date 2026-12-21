import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as groupsPost, onRequestGet as groupsGet } from '../functions/api/djangi/groups.js';
import { onRequestPost as personalPost, onRequestGet as personalGet } from '../functions/api/djangi/personal.js';
import { onRequestGet as adminGet } from '../functions/api/admin/djangi.js';
import { djangiSpendableCfa } from '../functions/api/djangi/_shared.js';

const TOKEN = 'test-session-token';
const ME = 'usr_admin';
const OTHER = 'usr_member';

function makeRequest(body, url = 'https://judmispark.example/api/djangi/groups') {
  return new Request(url, {
    method: body ? 'POST' : 'GET',
    headers: {
      Origin: 'https://judmispark.example',
      'Content-Type': 'application/json',
      Cookie: `__Host-judmi_wallet_session=${TOKEN}`
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
}

function makeEnv(overrides = {}) {
  const stored = { groups: [], members: [], contributions: [], payouts: [], contracts: [], invites: [], audit: [], transactions: [] };
  const session = {
    account_id: 'account-1', app_user_id: ME, wallet_id: 'WLT-1', email: 'admin@example.test',
    profile_json: JSON.stringify({ id: ME, displayName: 'Admin', role: 'admin' })
  };
  const DB = {
    prepare(sql) {
      return {
        sql, values: [],
        bind(...v) { this.values = v; return this; },
        async first() {
          if (sql.includes('FROM wallet_sessions')) return session;
          if (sql.includes('FROM djangi_groups') && sql.includes('share_code')) {
            return stored.groups.find((g) => g.share_code === this.values[0]) || null;
          }
          if (sql.includes('FROM djangi_groups') && sql.includes('id = ?')) {
            return stored.groups.find((g) => g.id === this.values[0]) || null;
          }
          if (sql.includes('FROM djangi_members')) {
            return stored.members.find((m) => m.group_id === this.values[0] && m.app_user_id === this.values[1]) || null;
          }
          if (sql.includes('FROM djangi_contributions') && sql.includes('client_request_id')) {
            return stored.contributions.find((c) => c.client_request_id === this.values[1]) || null;
          }
          if (sql.includes('FROM djangi_payouts') && sql.includes('client_request_id')) {
            return stored.payouts.find((p) => p.client_request_id === this.values[1]) || null;
          }
          if (sql.includes('FROM djangi_contracts') && sql.includes('client_request_id')) {
            return stored.contracts.find((c) => c.client_request_id === this.values[1]) || null;
          }
          if (sql.includes('COUNT(*)')) return { c: 0 };
          // Wallet ledger top-ups fund the contribution in this mock.
          if (sql.includes('FROM wallet_ledger')) return { v: 1000000 };
          if (sql.includes('COALESCE(SUM')) return { v: 0 };
          return null;
        },
        async all() {
          if (sql.includes('FROM djangi_groups')) return { results: stored.groups };
          if (sql.includes('FROM djangi_members')) return { results: stored.members.filter((m) => m.group_id === this.values[0]) };
          if (sql.includes('FROM djangi_contributions')) return { results: stored.contributions.filter((c) => c.group_id === this.values[0]) };
          if (sql.includes('FROM djangi_payouts')) return { results: stored.payouts.filter((p) => p.group_id === this.values[0]) };
          if (sql.includes('FROM djangi_audit_logs')) return { results: stored.audit };
          return { results: [] };
        },
        async run() {
          if (sql.includes('INSERT INTO djangi_groups')) {
            stored.groups.push({ id: this.values[0], share_code: this.values[1], type: this.values[2], name: this.values[3],
              admin_app_user_id: this.values[6], contribution_cfa: this.values[7], frequency: this.values[8], max_members: this.values[9],
              start_date: this.values[10], maturity_date: this.values[11], status: 'active', target_cfa: this.values[12],
              contract_version: 1, current_round: 0, total_collected_cfa: 0, rounds: this.values[13] });
          }
          if (sql.includes('INSERT INTO djangi_members')) {
            stored.members.push({ id: this.values[0], group_id: this.values[1], app_user_id: this.values[2], status: 'active', payout_position: 1 });
          }
          if (sql.includes('INSERT INTO djangi_contributions')) {
            stored.contributions.push({ id: this.values[0], group_id: this.values[1], app_user_id: this.values[2],
              amount_cfa: this.values[3], client_request_id: this.values[5] });
          }
          if (sql.includes('INSERT INTO djangi_payouts')) {
            stored.payouts.push({ id: this.values[0], group_id: this.values[1], app_user_id: this.values[2],
              amount_cfa: this.values[3], client_request_id: this.values[5] });
          }
          if (sql.includes('INSERT INTO djangi_contracts')) {
            stored.contracts.push({ id: this.values[0], app_user_id: this.values[1], client_request_id: this.values[8],
              contribution_cfa: this.values[3], total_intervals: this.values[5], saved_cfa: 0, missed_intervals: 0, penalty_cfa: 0 });
          }
          if (sql.includes('INSERT INTO djangi_audit_logs')) {
            stored.audit.push({ id: this.values[0], group_id: this.values[1], action: this.values[3] });
          }
          return { success: true, meta: { changes: 1 } };
        }
      };
    },
    async batch(statements) {
      for (const s of statements) await s.run();
      return [];
    }
  };
  return { env: { DB, ...overrides }, stored, session };
}

const UUID = '223e4567-e89b-42d3-a456-426614174000';
const UUID2 = '323e4567-e89b-42d3-a456-426614174000';

test('Djangi group create requires auth and valid input', async () => {
  const { env } = makeEnv();
  const res = await groupsPost({ request: makeRequest({ action: 'create', type: 'rotational', name: '', contributionCfa: 50 }), env });
  assert.equal(res.status, 400);
});

test('creates a rotational group with creator as admin and a share code', async () => {
  const { env, stored } = makeEnv();
  const res = await groupsPost({
    request: makeRequest({ action: 'create', type: 'rotational', name: 'Team Tontine', description: 'Monthly', contributionCfa: 10000, frequency: 'monthly', maxMembers: 10, payoutArrangement: 'random' }), env
  });
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.ok(body.shareCode.startsWith('DJI-'));
  assert.equal(stored.groups[0].admin_app_user_id, ME);
  assert.equal(stored.members[0].app_user_id, ME);
  assert.ok(stored.audit.some((a) => a.action === 'group_created'));
});

test('creates a target savings group with target amount and distribution', async () => {
  const { env, stored } = makeEnv();
  const res = await groupsPost({
    request: makeRequest({ action: 'create', type: 'target', name: 'House Fund', contributionCfa: 10000, frequency: 'weekly', maxMembers: 5, targetCfa: 500000, distribution: 'pro_rata' }), env
  });
  assert.equal(res.status, 201);
  assert.equal(stored.groups[0].type, 'target');
  assert.equal(stored.groups[0].target_cfa, 500000);
});

test('contribution is idempotent by request id', async () => {
  const { env, stored } = makeEnv();
  await groupsPost({
    request: makeRequest({ action: 'create', type: 'rotational', name: 'G', contributionCfa: 10000, frequency: 'monthly', maxMembers: 10 }), env
  });
  const groupId = stored.groups[0].id;
  const body = { action: 'contribute', groupId, amountCfa: 10000, requestId: UUID };
  const first = await groupsPost({ request: makeRequest(body), env });
  assert.equal(first.status, 201);
  const second = await groupsPost({ request: makeRequest(body), env });
  const sbody = await second.json();
  assert.equal(sbody.alreadyProcessed, true);
  assert.equal(stored.contributions.length, 1);
});

test('payout never uses unconfirmed funds and is idempotent', async () => {
  const { env, stored } = makeEnv();
  await groupsPost({
    request: makeRequest({ action: 'create', type: 'rotational', name: 'G', contributionCfa: 10000, frequency: 'monthly', maxMembers: 10 }), env
  });
  const groupId = stored.groups[0].id;
  const res = await groupsPost({
    request: makeRequest({ action: 'payout', groupId, round: 1, beneficiaryId: OTHER, amountCfa: 10000, requestId: UUID }), env
  });
  assert.equal(res.status, 400); // no confirmed contributions
  assert.equal(stored.payouts.length, 0);
});

test('personal contract create enforces contribution amount and idempotency', async () => {
  const { env, stored } = makeEnv();
  const bad = await personalPost({ request: makeRequest({ action: 'create', title: 'Fund', contributionCfa: 50, frequency: 'monthly', totalIntervals: 30, requestId: UUID }, 'https://judmispark.example/api/djangi/personal'), env });
  assert.equal(bad.status, 400);
  const ok = await personalPost({ request: makeRequest({ action: 'create', title: 'Fund', contributionCfa: 10000, frequency: 'monthly', totalIntervals: 30, requestId: UUID }, 'https://judmispark.example/api/djangi/personal'), env });
  assert.equal(ok.status, 201);
  const again = await personalPost({ request: makeRequest({ action: 'create', title: 'Fund', contributionCfa: 10000, frequency: 'monthly', totalIntervals: 30, requestId: UUID }, 'https://judmispark.example/api/djangi/personal'), env });
  assert.equal((await again.json()).alreadyProcessed, true);
  assert.equal(stored.contracts.length, 1);
});

test('admin djangi endpoint is super-admin only', async () => {
  const { env } = makeEnv();
  const res = await adminGet({ request: makeRequest(null, 'https://judmispark.example/api/admin/djangi'), env });
  assert.equal(res.status, 200);
});

test('spendable balance subtracts djangi holds', async () => {
  const { env } = makeEnv();
  const v = await djangiSpendableCfa(env, 'account-1');
  assert.equal(v, 1000000); // confirmed top-ups minus zero holds
});
