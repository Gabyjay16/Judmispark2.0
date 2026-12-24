import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { creditReferralForNewMember, isReferralProgramEnabled } from '../functions/api/referrals/_shared.js';
import { onRequestGet as referralGet } from '../functions/api/referrals/index.js';
import { onRequestPost as referralPayout } from '../functions/api/referrals/payout.js';
import { onRequestGet as adminGet, onRequestPost as adminPost } from '../functions/api/admin/referrals.js';

const REFERRER_ACCOUNT = 'acc-referrer';
const REFERRER_APP = 'usr_referrer';
const NEW_APP = 'usr_new';
const TOKEN = 'referral-test-token';
const REFERRER_SESSION = {
  account_id: REFERRER_ACCOUNT,
  app_user_id: REFERRER_APP,
  wallet_id: 'WLT-REF',
  email: 'ref@example.test',
  profile_json: JSON.stringify({
    id: REFERRER_APP, displayName: 'Referrer', referralCode: 'GABY123',
    registrationTier: 'simple', kycStatus: 'pending'
  })
};

function makeEnv({ enabled = 'true', earnings = 0, referralPaid = 0, session = REFERRER_SESSION, adminRows = null } = {}) {
  let insertChanges = 0;
  const inserted = [];
  return {
    get insertChanges() { return insertChanges; },
    inserted,
    DB: {
      prepare(sql) {
        return {
          sql,
          values: [],
          bind(...values) { this.values = values; return this; },
          async first() {
            if (sql.includes('FROM wallet_sessions')) return session;
            if (sql.includes('FROM admin_settings')) return { value: enabled };
            if (sql.includes('FROM wallet_auth_users')) return REFERRER_SESSION;
            if (sql.includes('FROM referral_earnings') && sql.includes('SUM')) return { total: earnings, count: Math.round(earnings / 150) };
            if (sql.includes('FROM fapshi_payouts') && sql.includes('SUM')) return { total: referralPaid };
            return null;
          },
          async all() { return { results: adminRows || [] }; },
          async run() {
            if (sql.includes('INSERT OR IGNORE INTO referral_earnings')) {
              if (!inserted.some((row) => row.referred === this.values[3])) {
                inserted.push({ referred: this.values[3], amount: this.values[5] });
                insertChanges = 1;
              } else insertChanges = 0;
            }
            return { success: true, meta: { changes: insertChanges } };
          }
        };
      }
    }
  };
}

function req(url, body, admin = false) {
  return new Request(url, {
    method: body ? 'POST' : 'GET',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://judmispark.example',
      Cookie: `__Host-judmi_wallet_session=${TOKEN}`
    },
    body: body ? JSON.stringify(body) : undefined
  });
}

test('referral program is enabled by default and credits 150 CFA once per new member', async () => {
  const env = makeEnv({ enabled: 'true' });
  assert.equal(await isReferralProgramEnabled(env), true);
  const first = await creditReferralForNewMember(env, 'gaby123', NEW_APP, 'New Member');
  assert.equal(first.credited, true);
  assert.equal(env.inserted[0].amount, 150);
  const duplicate = await creditReferralForNewMember(env, 'GABY123', NEW_APP, 'New Member');
  assert.equal(duplicate.credited, false);

  const off = makeEnv({ enabled: 'false' });
  assert.equal(await isReferralProgramEnabled(off), false);
  assert.equal((await creditReferralForNewMember(off, 'GABY123', 'usr_other', 'Other')).credited, false);
});

test('referral balance is separate from the main wallet and hidden eligibility unlocks at 5000 CFA', async () => {
  const below = makeEnv({ earnings: 150 });
  const status = await referralGet({ request: req('https://judmispark.example/api/referrals'), env: below });
  const body = await status.json();
  assert.equal(status.status, 200);
  assert.equal(body.enabled, true);
  assert.equal(body.availableCfa, 150);
  assert.equal(body.qualified, false);
  assert.equal('eligibilityRequired' in body, false, 'do not advertise KYC/full registration early');

  const attempt = await referralPayout({
    request: req('https://judmispark.example/api/referrals/payout', {
      amountCfa: 5000, phone: '671234567', medium: 'MTN', requestId: crypto.randomUUID()
    }),
    env: below
  });
  assert.equal(attempt.status, 400, 'below 5000 only mentions the amount threshold');
  const attemptBody = await attempt.json();
  assert.ok(!attemptBody.eligibilityRequired && !/kyc/i.test(attemptBody.error));

  const ready = makeEnv({ earnings: 5000, session: { ...REFERRER_SESSION, profile_json: JSON.stringify({
    id: REFERRER_APP, displayName: 'Referrer', referralCode: 'GABY123',
    registrationTier: 'simple', kycStatus: 'pending'
  }) } });
  const reveal = await referralPayout({
    request: req('https://judmispark.example/api/referrals/payout', {
      amountCfa: 5000, phone: '671234567', medium: 'MTN', requestId: crypto.randomUUID()
    }),
    env: ready
  });
  assert.equal(reveal.status, 403);
  const revealBody = await reveal.json();
  assert.equal(revealBody.eligibilityRequired, true);
  assert.match(revealBody.error, /full registration/i);
  assert.match(revealBody.error, /KYC/i);
});

test('admin finance stats report pending referrals and toggle the program', async () => {
  const env = makeEnv({
    earnings: 1500, referralPaid: 0,
    session: {
      ...REFERRER_SESSION,
      profile_json: JSON.stringify({ ...JSON.parse(REFERRER_SESSION.profile_json), role: 'admin' })
    },
    adminRows: [{
      account_id: REFERRER_ACCOUNT, app_user_id: REFERRER_APP,
      referral_count: 10, earned_cfa: 1500
    }]
  });
  const toggle = await adminPost({
    request: req('https://judmispark.example/api/admin/referrals', { enabled: false }),
    env
  });
  assert.equal(toggle.status, 200);
  assert.equal((await toggle.json()).enabled, false);
  const stats = await adminGet({ request: req('https://judmispark.example/api/admin/referrals'), env });
  assert.equal(stats.status, 200);
  const body = await stats.json();
  assert.equal(body.totalPendingCfa, 1500);
  assert.equal(body.minWithdrawCfa, 5000);
});

test('referral popup, finance desk stats, and main wallet separation are wired', () => {
  const modal = readFileSync(new URL('../src/components/ReferralPromoModal.tsx', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const admin = readFileSync(new URL('../src/components/AdminView.tsx', import.meta.url), 'utf8');
  const summary = readFileSync(new URL('../functions/api/wallet/summary.js', import.meta.url), 'utf8');
  const payout = readFileSync(new URL('../functions/api/fapshi/payout/index.js', import.meta.url), 'utf8');
  assert.ok(modal.includes('Earn 150 CFA per referral') && modal.includes('judmispark.com/?ref='),
    'new member popup shows 150 CFA and copyable link');
  assert.ok(modal.includes('Referral payment program has stopped'), 'stopped notice when admin turns it off');
  assert.ok(app.includes('if (data?.enabled === true) setIsReferralPromoOpen(true);'),
    'popup is hidden for new members when program is off');
  assert.ok(admin.includes('Total to pay out') && admin.includes('Users at 5,000+') && admin.includes('Qualified total'),
    'Finance Desk shows what to pay and how many qualified');
  assert.ok(admin.includes('toggleReferralProgram'), 'admin on/off switch');
  assert.ok(summary.includes("source IS NULL OR source = 'wallet'"),
    'referral payouts never reduce the main wallet balance');
  assert.ok(payout.includes("source IS NULL OR source = 'wallet'"),
    'main wallet balance check ignores referral payouts');
});
