import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

test('travel request type supports any escrow choice chosen by the driver', () => {
  const types = read('src/types.ts');
  assert.ok(types.includes("export type TravelEscrowChoice = EscrowPlan | 'any';"),
    'travellers must be able to choose "any"');
  assert.ok(types.includes('export interface TravelRequest'));
  assert.ok(types.includes('hasSmallLuggage: boolean'));
  assert.ok(types.includes('preferredAmountCfa: number'));
  assert.ok(types.includes('escrowPlan: TravelEscrowChoice'));
});

test('server registers travel_requests and private access collections', () => {
  const shared = read('functions/api/collections/_shared.js');
  assert.ok(shared.includes('travel_requests: { ownerField: \'userId\' }'));
  assert.ok(shared.includes('travel_request_access: { ownerField: \'userId\', mineOnly: true }'),
    'the paid access pass must be private to its owner');
});

test('posting a travel request is free; only browsing costs 500 CFA weekly', () => {
  const storage = read('src/utils/storage.ts');
  const travel = read('src/components/TravelView.tsx');
  assert.ok(storage.includes('TRAVEL_REQUESTS:'));
  assert.ok(storage.includes('TRAVEL_REQUEST_ACCESS:'));
  assert.ok(storage.includes('purchaseTravelRequestAccess(userId: string'));
  assert.ok(storage.includes('calculateAvailableBalanceCfa(userId) < 500'),
    'weekly browsing access must require 500 CFA');
  assert.ok(storage.includes('7 * 24 * 60 * 60 * 1000'),
    'access must last 7 days');
  assert.ok(travel.includes('Post my travel request (Free)'),
    'posting must be clearly free in the UI');
  assert.ok(!travel.includes('Publier ma demande (500 CFA)'));
  assert.ok(!travel.includes('Post for 500 CFA'),
    'there must be no posting fee');
  assert.ok(storage.includes("name: 'travel_requests'") && storage.includes("name: 'travel_request_access'"),
    'both collections must hydrate across devices');
});

test('travel page offers post form with date, destination, luggage, amount and escrow incl any', () => {
  const travel = read('src/components/TravelView.tsx');
  assert.ok(travel.includes("useState<'find' | 'requests' | 'offer' | 'trips'>"),
    'a dedicated travel-requests tab must exist');
  assert.ok(travel.includes('handlePostTravelRequest'));
  assert.ok(travel.includes('CAMEROON_TOWN_NAMES.map'));
  assert.ok(travel.includes('type="date"'));
  assert.ok(travel.includes('hasSmallLuggage'));
  assert.ok(travel.includes('preferredAmountCfa'));
  assert.ok(travel.includes("(['any', 'full_hold', 'split_30_70', 'upfront_locked'] as TravelEscrowChoice[])"),
    'the escrow picker must include "any"');
  assert.ok(travel.includes('driver decides'));
  assert.ok(travel.includes('handleUnlockRequestAccess'));
  assert.ok(travel.includes('500 CFA'));
});

test('I Want to Travel tap lives inside Find a Ride beside the 500 CFA route alert', () => {
  const travel = read('src/components/TravelView.tsx');
  assert.ok(travel.includes('Post a travel date (Free)') || travel.includes('Je poste une date de voyage'),
    'there must be a button to post a travel date');
  assert.ok(travel.includes('showTravelPostForm'),
    'post form is revealed by the button');
  assert.ok(travel.includes('Weekly access — 500 CFA') || travel.includes('Accès hebdomadaire — 500 CFA'),
    'browse paywall shows the 500 CFA fee first');
  // the tap is rendered within the find tab (beside the route alert), before the requests view
  const findIdx = travel.indexOf("subTab === 'find'");
  const requestsIdx = travel.indexOf("subTab === 'requests'");
  const findSection = travel.slice(findIdx, requestsIdx);
  assert.ok(findSection.includes('Route Alert') || findSection.includes('Alerte Trajet'),
    'the 500 CFA route alert must be inside the Find a Ride tab');
  assert.ok(findSection.includes("'Je voyage' : 'I Want to Travel'"),
    'the I Want to Travel tap must be inside the Find a Ride tab, beside the route alert');
});

test('chat pins to the newest message through layout settling', () => {
  const chat = read('src/components/ChatModal.tsx');
  assert.ok(chat.includes('new ResizeObserver(pin)'),
    'must keep pinning while late-loading media grows the scroll height');
  assert.ok(chat.includes('requestAnimationFrame(() => requestAnimationFrame(pin))'));
  assert.ok(chat.includes('900)'), 'initial pin must settle over a longer window');
});

test('full registration voice script says happy to be on JudmiSpark', () => {
  const recorder = read('src/components/AudioRecorder.tsx');
  assert.ok(recorder.includes('I am happy to be on'),
    'the English script must not say "Welcome to JudmiSpark"');
  assert.ok(recorder.includes("Je suis heureux d'être sur"));
  assert.ok(!recorder.includes('Welcome to <span'));
});
