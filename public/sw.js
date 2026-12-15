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
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(finalUrl);
      }
    })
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
