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

test('push forwards message data to open clients for the in-app heads-up banner', () => {
  assert.ok(swSource.includes("type: 'JP_MESSAGE_BANNER'"), 'push must forward a tagged banner message');
  assert.ok(swSource.includes('client.postMessage(bannerPayload)'),
    'the banner data must be posted to every open window client');
  assert.ok(swSource.includes('clients.matchAll({ type: \'window\''),
    'banner forwarding must target window clients');
});

test('app renders the drop-down banner and opens the matching conversation', () => {
  const appTsx = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const banner = readFileSync(new URL('../src/components/MessageBanner.tsx', import.meta.url), 'utf8');
  assert.ok(appTsx.includes('JP_MESSAGE_BANNER'), 'App must listen for the SW banner message');
  assert.ok(appTsx.includes('<MessageBanner'), 'App must render the banner');
  assert.ok(banner.includes("transform: visible ? 'translate(-50%, 0)' : 'translate(-50%, -140%)'"),
    'banner must slide down from above the viewport');
  assert.ok(banner.includes('5200'), 'banner must auto-dismiss after a few seconds');
});
