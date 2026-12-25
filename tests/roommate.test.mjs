import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getRoommateAccessExpiry } from '../functions/api/wallet/_roommate_access.js';
import { onRequestPost as chargePost } from '../functions/api/wallet/charges.js';
import { onRequestGet as collectionGet, onRequestPost as collectionPost } from '../functions/api/collections/[name].js';

const ACCOUNT_ID = 'account-room';
const APP_USER_ID = 'usr_room';
const TOKEN = 'roommate-session-token';
const SESSION_ROW = {
  account_id: ACCOUNT_ID,
  app_user_id: APP_USER_ID,
  wallet_id: 'WLT-ROOM',
  email: 'room@example.test',
  profile_json: JSON.stringify({ id: APP_USER_ID, displayName: 'Room Owner' })
};

function makeEnv(chargeDates = []) {
  return {
    DB: {
      prepare(sql) {
        return {
          sql,
          values: [],
          bind(...values) { this.values = values; return this; },
          async first() {
            if (sql.includes('FROM wallet_sessions')) return SESSION_ROW;
            if (sql.includes('MAX(created_at)')) {
              return { latest_at: chargeDates.length ? chargeDates[chargeDates.length - 1] : null };
            }
            if (sql.includes('charges_cfa')) return { charges_cfa: chargeDates.length * 500 };
            return null;
          },
          async all() { return { results: [] }; },
          async run() { return { success: true }; }
        };
      }
    }
  };
}

function sessionHeaders() {
  return {
    Origin: 'https://judmispark.example',
    Cookie: `__Host-judmi_wallet_session=${TOKEN}`,
    'Content-Type': 'application/json'
  };
}

test('roommate pass is active for 30 days from the latest server charge', async () => {
  assert.equal(await getRoommateAccessExpiry(makeEnv([]), ACCOUNT_ID), null);
  const fresh = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
  assert.ok(await getRoommateAccessExpiry(makeEnv([fresh]), ACCOUNT_ID));
  const stale = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000).toISOString();
  assert.equal(await getRoommateAccessExpiry(makeEnv([stale]), ACCOUNT_ID), null);
});

test('roommate_access charge is fixed at 500 CFA', async () => {
  const env = makeEnv([]);
  const bad = await chargePost({
    request: new Request('https://judmispark.example/api/wallet/charges', {
      method: 'POST', headers: sessionHeaders(),
      body: JSON.stringify({ kind: 'roommate_access', amountCfa: 25, reference: 'ROOMACCESS-1' })
    }),
    env
  });
  assert.equal(bad.status, 400);

  const ok = await chargePost({
    request: new Request('https://judmispark.example/api/wallet/charges', {
      method: 'POST', headers: sessionHeaders(),
      body: JSON.stringify({ kind: 'roommate_access', amountCfa: 500, reference: 'ROOMACCESS-1' })
    }),
    env
  });
  assert.equal(ok.status, 200);
});

test('roommate_listings collection is gated by the server pass', async () => {
  const locked = makeEnv([]);
  const getLocked = await collectionGet({
    request: new Request('https://judmispark.example/api/collections/roommate_listings', { headers: sessionHeaders() }),
    env: locked,
    params: { name: 'roommate_listings' }
  });
  assert.equal(getLocked.status, 402);
  assert.equal((await getLocked.json()).code, 'ROOMMATE_PASS_REQUIRED');

  const postLocked = await collectionPost({
    request: new Request('https://judmispark.example/api/collections/roommate_listings', {
      method: 'POST', headers: sessionHeaders(),
      body: JSON.stringify({ item: { id: 'room_1', ownerId: APP_USER_ID } })
    }),
    env: locked,
    params: { name: 'roommate_listings' }
  });
  assert.equal(postLocked.status, 402);

  const active = makeEnv([new Date().toISOString()]);
  const getActive = await collectionGet({
    request: new Request('https://judmispark.example/api/collections/roommate_listings', { headers: sessionHeaders() }),
    env: active,
    params: { name: 'roommate_listings' }
  });
  assert.equal(getActive.status, 200);

  const item = {
    id: 'room_1',
    ownerId: APP_USER_ID,
    seekingGender: 'female',
    photos: ['/api/media/photo-1'],
    waterSupply: 'constant',
    motorable: true,
    fenced: true,
    hasLight: true,
    yearlyRentCfa: 120000,
    roommateYearlyCfa: 60000,
    town: 'Bamenda',
    quarter: 'Up Station',
    status: 'open',
    createdAt: new Date().toISOString()
  };
  const postActive = await collectionPost({
    request: new Request('https://judmispark.example/api/collections/roommate_listings', {
      method: 'POST', headers: sessionHeaders(), body: JSON.stringify({ item })
    }),
    env: active,
    params: { name: 'roommate_listings' }
  });
  assert.equal(postActive.status, 201);
});

test('Roommate UI includes photo upload, amenity controls, prices, filters, chat and paywall', () => {
  const view = readFileSync(new URL('../src/components/RoommateView.tsx', import.meta.url), 'utf8');
  const lifestyle = readFileSync(new URL('../src/components/LifestylePagesView.tsx', import.meta.url), 'utf8');
  const types = readFileSync(new URL('../src/types.ts', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.ok(!lifestyle.includes('Your circle'), 'Your circle heading is removed so top pills fit');
  const linkUpAt = lifestyle.indexOf("onNavigate('linkup')");
  const roommateAt = lifestyle.indexOf('onOpenRoommate?.()');
  const travelAt = lifestyle.indexOf("onNavigate('travel')");
  assert.ok(linkUpAt > 0 && roommateAt > linkUpAt && travelAt > roommateAt,
    'Roommate pill sits between Link Up and Travel');
  assert.ok(app.includes("activeTab === 'roommate' &&") && app.includes("| 'roommate'"),
    'Roommate opens its own top-level page');
  assert.ok(view.includes('Unlock for 500 CFA / 30 days') && view.includes('Renew 500'),
    '500 CFA manual 30-day paywall and renewal');
  assert.ok(view.includes('waterSupply') && view.includes('Constant water') && view.includes('Inconsistent water'),
    'mutually exclusive water supply choice');
  assert.ok(view.includes('motorable') && view.includes('fenced') && view.includes('hasLight'),
    'amenity checkboxes');
  assert.ok(view.includes('yearlyRentCfa') && view.includes('roommateYearlyCfa') && view.includes('/ 12'),
    'yearly total plus both yearly and monthly roommate shares');
  assert.ok(view.includes('openCardChat') && view.includes('onOpenChatWithUser'),
    'each card chats with the owner via the full ChatModal');
  assert.ok(types.includes('export interface RoommateListing'), 'shared listing type');
});
