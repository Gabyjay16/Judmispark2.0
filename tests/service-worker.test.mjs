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
