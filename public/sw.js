// Service Worker for JudmiSpark PWA & background notifications

const CACHE_VERSION = 'jp-v25'; // bump on every fetch-strategy change or release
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
      const stale = keys.filter((k) => k !== CACHE_VERSION);
      await Promise.all(stale.map((k) => caches.delete(k)));
      await self.clients.claim();
      // An already-open PWA tab keeps executing its old JS bundle until it is
      // reloaded, which makes freshly deployed fixes look like they "still
      // don't work". Old bundles have no message listener, so also force a
      // navigate() â€” Chrome/Android PWA honors it even for legacy code.
      if (stale.length > 0) {
        const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const client of tabs) {
          try {
            client.postMessage({ type: 'JP_APP_UPDATED' });
            const url = new URL(client.url);
            if (url.origin === self.location.origin) {
              url.searchParams.set('jp_reload', CACHE_VERSION);
              await client.navigate(url.toString());
            }
          } catch {
            // postMessage is the fallback where WindowClient.navigate is unsupported.
          }
        }
      }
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

  // body is already the folded WhatsApp-style preview (first 3 messages +
  // "+N other messages"). Do not append the full message list here â€” that is
  // what made the OS notification show "+N" AND every message underneath.
  const fullBodyText = data.body;

  const notifData = {
    url: data.url || '/',
    fullBody: data.fullBody || data.body,
    senderName: data.senderName || data.title,
    conversationId: data.conversationId || '',
    type: data.type || 'general',
    source: data.source || '',
    callId: data.callId || '',
    callType: data.callType || '',
    fromUserId: data.fromUserId || '',
    fromUserPhoto: data.fromUserPhoto || '',
    timestamp: data.timestamp || new Date().toISOString()
  };

  const options = {
    body: fullBodyText,
    icon: data.icon || '/pwa-192x192.png',
    badge: data.badge || '/pwa-192x192.png',
    tag: data.tag || `judmi-${data.type || 'general'}`,
    // Grouped chat updates reuse the same tag; renotify would re-alert loudly on
    // every grouped update, so keep the OS notification calm.
    renotify: false,
    actions: data.type === 'call'
      ? [
          { action: 'answer', title: 'Answer' },
          { action: 'reject', title: 'Reject' },
          { action: 'open', title: 'Open' }
        ]
      : data.type === 'message'
        ? [
            // Chrome/Android render a text input inline in the notification;
            // browsers without inline-reply support show "Reply" as a button
            // that opens the chat instead.
            { action: 'reply', title: 'Reply', placeholder: 'Type a replyâ€¦', type: 'text' },
            { action: 'open', title: 'Open' }
          ]
        : data.type === 'job_inquiry'
          ? [
              { action: 'reply', title: 'Reply' },
              { action: 'open', title: 'Open' }
            ]
          : [{ action: 'open', title: 'View' }],
    data: notifData
  };

  event.waitUntil((async () => {
    // Ask open tabs to refresh their in-app notification list right away so a
    // new message shows up without waiting for the 20s polling cycle.
    try {
      const windowClients = await clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windowClients) {
        client.postMessage({ type: 'JP_NOTIFICATIONS_CHANGED' });
      }
    } catch {
      // No open clients â€” the OS notification still covers this case.
    }

    await self.registration.showNotification(data.title, options).catch(() =>
      self.registration.showNotification(data.title, {
        body: fullBodyText,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        tag: options.tag,
        data: notifData
      })
    );
  })());
});

// Bring the user back into the app at the right conversation.
async function focusApp(finalUrl) {
  const absoluteUrl = new URL(finalUrl, self.location.origin).toString();
  const clientList = await clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const client of clientList) {
    if (new URL(client.url).origin === self.location.origin) {
      try {
        if ('navigate' in client) await client.navigate(absoluteUrl);
      } catch (e) {
        // Fall back to postMessage when navigation is unavailable.
      }
      try { client.postMessage({ type: 'JP_NOTIFICATION_CLICK', url: absoluteUrl }); } catch (e) {}
      if ('focus' in client) await client.focus();
      return client;
    }
  }
  if (clients.openWindow) return clients.openWindow(absoluteUrl);
}

// Post a reply straight to the Match messages API using the signed-in
// session cookie. The chat fetches from the server when opened, so the reply
// shows up there with no app UI needing to run in the background.
async function sendNotificationReply(conversationId, text) {
  const id = `msg_reply_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const response = await fetch('/api/match/messages', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'send', id, conversationId, text: text.slice(0, 4000) })
  });
  if (response.ok) {
    // Clear this conversation's unread group count server-side too.
    await fetch('/api/push/read', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationId })
    }).catch(() => undefined);
    return { ok: true };
  }
  const data = await response.json().catch(() => ({}));
  return { ok: false, error: data.error || 'Could not send your reply.' };
}

// Handle notification click to bring user back into the app, or send an
// inline reply without opening it (WhatsApp-style).
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const data = event.notification.data || {};
  const targetUrl = data.url || '/';
  const conversationId = data.conversationId || '';
  const finalUrl = (() => {
    try {
      const url = new URL(targetUrl || '/', self.location.origin);
      if (url.origin !== self.location.origin) {
        url.pathname = '/';
        url.search = '';
        url.hash = '';
      }
      if (conversationId && !url.searchParams.has('conversation')) {
        url.searchParams.set('conversation', conversationId);
      }
      return url.toString();
    } catch {
      return new URL('/', self.location.origin).toString();
    }
  })();
  const action = event.action || '';

  event.waitUntil((async () => {
    if (data.type === 'call') {
      if (action === 'reject' && data.callId && data.fromUserId) {
        // Decline straight from the notification without waking the app.
        await fetch('/api/calls/signals', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            callId: data.callId,
            toUserId: data.fromUserId,
            type: 'reject',
            payload: {}
          })
        }).catch(() => undefined);
        return;
      }
      if (action === 'answer' && data.callId) {
        // WebRTC needs a live page for media: open the app at a URL that
        // auto-answers when the incoming offer is picked up.
        const params = new URLSearchParams({
          call: data.callId,
          action: 'answer',
          callType: data.callType || 'audio',
          from: data.fromUserId || '',
          conv: conversationId || ''
        });
        return focusApp(`/?${params.toString()}`);
      }
      // Tap body / Open: let the app's normal incoming-call screen take over.
      return focusApp(finalUrl);
    }

    if (action === 'reply' && data.type === 'message' && conversationId) {
      const text = typeof event.reply === 'string' ? event.reply.trim() : '';
      if (text) {
        let result;
        try {
          result = await sendNotificationReply(conversationId, text);
        } catch {
          result = { ok: false, error: 'You appear to be offline. Open the app to try again.' };
        }
        if (result.ok) return; // reply sent; no window opened
        // Surface the server rule (e.g. the 5-message voice requirement) so
        // the user knows why the reply did not go through.
        await self.registration.showNotification('Reply not sent', {
          body: result.error,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: 'reply-failed',
          data: { url: finalUrl, conversationId, type: 'message' }
        }).catch(() => undefined);
        return;
      }
      // A plain "Reply" button (browser has no inline text input) or a
      // cancelled inline reply: open the chat so the user can type there.
      return focusApp(finalUrl);
    }
    return focusApp(finalUrl);
  })());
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
  if (event.data && event.data.type === 'JP_SW_VERSION' && event.source) {
    event.source.postMessage({ type: 'JP_SW_VERSION', version: CACHE_VERSION });
    return;
  }
  if (event.data && event.data.type === 'SHOW_NOTIFICATION') {
    const { title, options } = event.data;
    event.waitUntil(
      self.registration.showNotification(title, {
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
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
