// Service Worker for JudmiSpark PWA & background notifications

const CACHE_VERSION = 'jp-v3'; // bump on every fetch-strategy change
const PRECACHE_URLS = ['/', '/index.html', '/manifest.json', '/sw.js',
  '/pwa-192x192.png', '/pwa-512x512.png', '/favicon.ico'];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) =>
      Promise.allSettled(
        PRECACHE_URLS.map((u) => cache.add(u).catch(() => undefined))
      )
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

// Network-first for navigations (fresh HTML from the server wins), falling
// back to the precached shell instead of an error page when the network
// hiccups during a cold start. Cache-first for same-origin statics;
// /api/ always goes straight to the network. NEVER answer with a 503.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const net = await fetch(req);
          if (net.ok) {
            const cache = await caches.open(CACHE_VERSION);
            void cache.put('/index.html', net.clone()).catch(() => undefined);
          }
          return net;
        } catch {
          const cache = await caches.open(CACHE_VERSION);
          const shell = await cache.match('/index.html', { ignoreSearch: true })
            || await cache.match('/', { ignoreSearch: true });
          return shell || Response.error();
        }
      })()
    );
    return;
  }

  if (url.pathname.startsWith('/assets/') || /\.(?:png|jpe?g|svg|ico|css|js|woff2?|txt|xml)$/i.test(url.pathname)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_VERSION);
        const cached = await cache.match(req, { ignoreSearch: true });
        const networkPromise = fetch(req).then((res) => {
          if (res.ok) void cache.put(req, res.clone()).catch(() => undefined);
          return res;
        });
        return cached || networkPromise;
      })()
    );
  }
});

// Handle incoming Web Push notifications from server
self.addEventListener('push', (event) => {
  let data = {
    title: 'JudmiSpark',
    body: 'You have a new activity on JudmiSpark!',
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    url: '/'
  };

  if (event.data) {
    try {
      data = { ...data, ...event.data.json() };
    } catch (e) {
      data.body = event.data.text();
    }
  }

  // Collapsed: first message + "+N other messages". Expanding the notification
  // reveals the remaining messages listed below.
  const extraMessages = Array.isArray(data.messages) ? data.messages.slice(1) : [];
  const fullBodyText = extraMessages.length
    ? `${data.body}\n${extraMessages.map((text) => `• ${text}`).join('\n')}`
    : data.body;

  const notifData = {
    url: data.url || '/',
    fullBody: data.fullBody || data.body,
    senderName: data.senderName || data.title,
    conversationId: data.conversationId || '',
    type: data.type || 'general',
    source: data.source || ''
  };

  const options = {
    body: fullBodyText,
    icon: data.icon || '/pwa-192x192.png',
    badge: data.badge || '/pwa-192x192.png',
    tag: data.tag || `judmi-${data.type || 'general'}`,
    renotify: true,
    vibrate: data.type === 'message' ? [120, 80, 120] : [200, 100, 200],
    actions: data.type === 'message' || data.type === 'job_inquiry'
      ? [
          { action: 'reply', title: 'Reply' },
          { action: 'open', title: 'Open' }
        ]
      : [{ action: 'open', title: 'View' }],
    data: notifData
  };

  event.waitUntil(
    self.registration.showNotification(data.title, options).catch(() =>
      self.registration.showNotification(data.title, {
        body: fullBodyText,
        icon: data.icon || '/pwa-192x192.png',
        tag: options.tag,
        data: notifData
      })
    )
  );
});

// Handle notification click to bring user back into the app
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const targetUrl = (event.notification.data && event.notification.data.url) ? event.notification.data.url : '/';
  const conversationId = event.notification.data?.conversationId || '';
  const finalUrl = conversationId ? `${targetUrl}${targetUrl.includes('?') ? '&' : '?'}conversation=${encodeURIComponent(conversationId)}` : targetUrl;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          try {
            if ('navigate' in client) await client.navigate(finalUrl);
          } catch (e) {
            // Cross-origin or already closed: focus/openWindow below covers it.
          }
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(finalUrl);
      }
    })
  );
});

function base64UrlToUint8(value) {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

// Browsers rotate push subscriptions (notably FCM). Re-subscribe and send
// the fresh endpoint to our server immediately.
self.addEventListener('pushsubscriptionchange', (event) => {
  const oldSubscription = event.oldSubscription;
  event.waitUntil(
    (async () => {
      try {
        let applicationServerKey = oldSubscription && oldSubscription.options
          ? oldSubscription.options.applicationServerKey
          : null;
        if (!applicationServerKey) {
          const cfgRes = await fetch('/api/push/config', { cache: 'no-store' });
          const cfg = await cfgRes.json().catch(() => ({}));
          if (cfg && cfg.publicKey) applicationServerKey = base64UrlToUint8(cfg.publicKey);
        }
        if (!applicationServerKey) return;
        const subscription = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey
        });
        await fetch('/api/push/subscribe', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            subscription: subscription.toJSON(),
            oldEndpoint: oldSubscription ? oldSubscription.endpoint : ''
          })
        });
      } catch (e) {
        // The app's foreground ensureSubscribed() repair path covers this.
      }
    })()
  );
});

// Handle direct message from client app to display a native system notification
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SHOW_NOTIFICATION') {
    const { title, options } = event.data;
    event.waitUntil(
      self.registration.showNotification(title, {
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        vibrate: [200, 100, 200],
        ...options
      }).catch(() =>
        self.registration.showNotification(title, {
          body: options?.body || '',
          icon: '/pwa-192x192.png'
        })
      )
    );
  }
});
