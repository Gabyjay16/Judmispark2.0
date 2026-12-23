import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const swSource = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');

test('service worker never answers navigations with a 503 Offline page', () => {
  // The old handler did: fetch(req).catch(() => new Response('Offline', { status: 503 }))
  // which made installed-PWA cold starts show a bare "Offline" page whenever
  // the network hiccuped, while a browser tab (no SW interception) opened fine.
  assert.ok(!swSource.includes("status: 503"), 'sw.js must not synthesize 503 responses');
  assert.ok(!swSource.includes("'Offline'") && !swSource.includes('"Offline"'),
    'sw.js must not synthesize an Offline text page');
  assert.ok(swSource.includes("CACHE_VERSION"), 'sw.js must use a versioned cache');
  assert.ok(swSource.includes("req.mode === 'navigate'"), 'sw.js must special-case navigations');
  assert.ok(swSource.includes("cache.match('/index.html'"), 'navigations must fall back to the cached shell');
  assert.ok(swSource.includes("addEventListener('push'"), 'push handler must exist');
});

test('registrations bypass the HTTP cache so stale workers cannot persist', () => {
  const mainTsx = readFileSync(new URL('../src/main.tsx', import.meta.url), 'utf8');
  const pushTs = readFileSync(new URL('../src/utils/pushNotifications.ts', import.meta.url), 'utf8');
  assert.ok(mainTsx.includes("updateViaCache: 'none'"), 'main.tsx registration must use updateViaCache none');
  assert.ok(pushTs.includes("updateViaCache: 'none'"), 'push fallback registration must use updateViaCache none');
});

test('mobile dock stays inside the visual viewport and open tabs pick up new builds', () => {
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
  const discover = readFileSync(new URL('../src/components/DiscoverView.tsx', import.meta.url), 'utf8');
  // Chrome Android's bottom address/tool bar covers the lowest ~56px, and on
  // non-scrolling Discover it never collapses. The dock must clear that bar
  // plus the home indicator, while staying anchored to the visual viewport.
  assert.ok(css.includes('#bottom-navigation-bar') && css.includes('5.75rem'),
    'mobile dock clears Chrome Android bottom toolbar and gesture area');
  assert.ok(css.includes('100% - var(--app-vh, 100dvh)'),
    'bottom dock is anchored to the visual viewport, not the layout viewport');
  assert.ok(css.includes('env(safe-area-inset-bottom'),
    'bottom dock respects the phone home-indicator safe area');
  assert.ok(discover.includes('var(--app-vh,100dvh)-14rem'),
    'Discover card leaves room above the raised mobile dock');
  assert.ok(app.includes("event.data?.type !== 'JP_APP_UPDATED'"),
    'open tabs reload when a fresh service worker takes over');
  assert.ok(app.includes("type: 'JP_SW_VERSION'") && swSource.includes("type: 'JP_SW_VERSION'"),
    'stale service workers are detected and force-updated on startup');
  assert.ok(swSource.includes("const CACHE_VERSION = 'jp-v9'"),
    'bumped cache version invalidates stale cached bundles');
  assert.ok(swSource.includes("type: 'JP_APP_UPDATED'"),
    'activate tells open tabs that a new build is live');
  assert.ok(swSource.includes('client.navigate('),
    'activate force-navigates legacy bundles that have no message listener');
  assert.ok(discover.includes('pointer-events-none') && discover.includes('pointer-events-auto'),
    'Discover guide is display-only and never swallows card taps');
});

test('phone and PC share one canonical origin and one server-anchored wallet balance', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.ok(html.includes("location.hostname === 'www.judmispark.com'") && html.includes('location.replace('),
    'www redirects to the canonical origin so sessions/localStorage/SW caches are shared');
  assert.ok(app.includes('void syncWalletBalanceFromServer(currentUser);'),
    'wallet balance re-syncs from the server on the periodic/focus refresh');
});

test('message notifications offer an inline text Reply action', () => {
  assert.ok(swSource.includes("action: 'reply', title: 'Reply', placeholder:"),
    'message push notifications must offer an inline reply field');
  assert.ok(swSource.includes("type: 'text'"), 'reply action must be a text input where supported');
  assert.ok(swSource.includes("action: 'open', title: 'Open'"), 'an Open fallback action must be present');
});

test('notification Reply posts to the Match API and does not open the app', () => {
  assert.ok(swSource.includes("fetch('/api/match/messages'"), 'reply must go through the app message API');
  assert.ok(swSource.includes("action: 'send', id, conversationId, text"),
    'reply must post action=send with a dedupe id and the conversation');
  assert.ok(swSource.includes("credentials: 'same-origin'"), 'reply must carry the session cookie');
  assert.ok(swSource.includes("typeof event.reply === 'string'"), 'inline reply text must be read from the click event');
  assert.ok(swSource.includes("fetch('/api/push/read'"), 'reply should clear the conversation unread count');
  assert.ok(swSource.includes('if (result.ok) return;'), 'successful reply must not focus/open a window');
  assert.ok(swSource.includes("'Reply not sent'"), 'failed reply must surface a notification explaining why');
});

test('call notifications expose Answer and Reject actions', () => {
  assert.ok(swSource.includes("data.type === 'call'"), 'call notifications must be special-cased');
  assert.ok(swSource.includes("action: 'answer', title: 'Answer'"), 'Answer action must be present');
  assert.ok(swSource.includes("action: 'reject', title: 'Reject'"), 'Reject action must be present');
  assert.ok(swSource.includes("action === 'answer' && data.callId"),
    'Answer must deep-link into the app with the call id');
  assert.ok(swSource.includes("type: 'reject',"), 'Reject must post a call:reject signal from the worker');
  assert.ok(swSource.includes("fetch('/api/calls/signals'"), 'reject must go through call signaling');
});

test('push forwards a lightweight refresh so the in-app list updates immediately', () => {
  assert.ok(swSource.includes("type: 'JP_NOTIFICATIONS_CHANGED'"),
    'push must signal open tabs to refresh their notification list');
  assert.ok(swSource.includes('client.postMessage({ type:'), 'refresh signal must be posted to window clients');
  const appTsx = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.ok(appTsx.includes("JP_NOTIFICATIONS_CHANGED"), 'app must listen for the refresh signal');
  assert.ok(appTsx.includes('hydrateNotifications();'), 'app must re-hydrate on the refresh signal');
});

test('match page labels incoming likes as "Liked You" and does not VIP-lock them', () => {
  const src = readFileSync(new URL('../src/components/MatchView.tsx', import.meta.url), 'utf8');
  assert.ok(src.includes("type === 'liked_you' ? txText('Liked You'"),
    'incoming likes must say "Liked You", not just "Liked"');
  assert.ok(!src.includes('isLockedLikedYou'), 'the VIP lock on incoming likes must be fully removed');

  const promo = readFileSync(new URL('../src/components/ReferralPromoModal.tsx', import.meta.url), 'utf8');
  assert.ok(!promo.includes("txText('See Who Liked You'"),
    'premium upsell must no longer claim seeing likes is locked');
});

test('profile picture changes propagate to visitor views on hydration', () => {
  const storage = readFileSync(new URL('../src/utils/storage.ts', import.meta.url), 'utf8');
  const modal = readFileSync(new URL('../src/components/ProfileDetailModal.tsx', import.meta.url), 'utf8');
  const discover = readFileSync(new URL('../src/components/DiscoverView.tsx', import.meta.url), 'utf8');
  assert.ok(storage.includes('const serverMe = payload.profiles.find'),
    'hydrateProfiles must sync the signed-in user copy from the server');
  assert.ok(storage.includes('profilePicture: serverMe.profilePicture || me.profilePicture'),
    'the fresh profile picture must be merged into CURRENT_USER');
  assert.ok(storage.includes('window.dispatchEvent(new CustomEvent(\'judmispark_storage_hydrated\'))'),
    'updateUser must notify views after the server confirms a change');
  assert.ok(modal.includes('storage.getUsers().find((u) => u.id === initialUser.id)'),
    'visitor modal must re-read the freshest profile instead of a stale prop');
  assert.ok(discover.includes("addEventListener('judmispark_storage_hydrated', onHydrated)"),
    'discover refreshes the member list when hydration finishes');
  assert.ok(discover.includes('displayedProfileIdRef'),
    'discover pins the displayed profile across refreshes (never auto-changes it)');
});

test('app deep-links Answer into an auto-answering call modal', () => {
  const appTsx = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const modal = readFileSync(new URL('../src/components/WebRTCCallModal.tsx', import.meta.url), 'utf8');
  assert.ok(appTsx.includes("params.get('action') !== 'answer'"), 'app must detect the answer deep link');
  assert.ok(appTsx.includes('autoAnswer: true'), 'app must pass autoAnswer to the call modal');
  assert.ok(modal.includes('autoAnswer?: boolean'), 'call modal must accept autoAnswer');
  assert.ok(modal.includes('autoAnsweredRef.current = true'), 'auto-answer must only fire once');
});

