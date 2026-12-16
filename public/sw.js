// Service Worker for JudmiSpark PWA & background notifications

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

// Deliberately no fetch handler: page assets and API responses are network-only.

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
    data: {
      url: data.url || '/',
      fullBody: data.fullBody || data.body,
      senderName: data.senderName || data.title,
      conversationId: data.conversationId || '',
      type: data.type || 'general',
      source: data.source || ''
    }
  };

  event.waitUntil(self.registration.showNotification(data.title, options));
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
          // Actually navigate the open window to the conversation — merely
          // focusing it left users staring at whatever page was open.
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

// Browsers rotate push subscriptions (notably FCM). Without this handler the
// server keeps sending to a dead endpoint and alerts silently stop until
// the user next opens the app. Re-subscribe with the same VAPID key and
// hand the fresh endpoint to our server immediately.
self.addEventListener('pushsubscriptionchange', (event) => {
  const oldSubscription = event.oldSubscription;
  const applicationServerKey = oldSubscription && oldSubscription.options
    ? oldSubscription.options.applicationServerKey
    : null;
  event.waitUntil(
    (async () => {
      try {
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
    self.registration.showNotification(title, {
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      vibrate: [200, 100, 200],
      ...options
    });
  }
});
