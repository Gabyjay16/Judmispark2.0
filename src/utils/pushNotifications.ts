interface PushConfig {
  enabled: boolean;
  publicKey: string;
}

interface ServerNotification {
  id: string;
  title: string;
  body: string;
  url: string;
  type: string;
  createdAt: string;
  delivered: number;
  senderName?: string | null;
  fullBody?: string | null;
  conversationId?: string | null;
  tag?: string | null;
}

function urlBase64ToUint8Array(value: string): Uint8Array<ArrayBuffer> {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  const result = new Uint8Array(new ArrayBuffer(bytes.length));
  result.set(bytes);
  return result;
}

export const pushNotifications = {
  isSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      typeof Notification !== 'undefined'
    );
  },

  // Make sure the service worker is registered before asking for a push
  // subscription. `navigator.serviceWorker.ready` never resolves if nothing
  // was ever registered, which silently broke subscriptions before.
  async getRegistration(): Promise<ServiceWorkerRegistration> {
    if (!('serviceWorker' in navigator)) throw new Error('Service workers are not supported.');
    const existing = await navigator.serviceWorker.getRegistration('/');
    if (!existing) {
      await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    }
    return navigator.serviceWorker.ready;
  },

  async getConfig(): Promise<PushConfig> {
    try {
      const response = await fetch('/api/push/config', { credentials: 'same-origin', cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      return { enabled: data?.enabled === true, publicKey: typeof data?.publicKey === 'string' ? data.publicKey : '' };
    } catch {
      return { enabled: false, publicKey: '' };
    }
  },

  async isEnabled(): Promise<boolean> {
    if (!this.isSupported()) return false;
    try {
      const registration = await this.getRegistration();
      return Boolean(await registration.pushManager.getSubscription());
    } catch {
      return false;
    }
  },

  // Silent recovery: if notification permission is already granted, make sure
  // this device has a browser subscription AND that the server knows about
  // it. This repairs the common case where the browser keeps its subscription
  // but the server row was never written or was pruned.
  async ensureSubscribed(): Promise<boolean> {
    if (!this.isSupported()) return false;
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false;
    const config = await this.getConfig();
    if (!config.enabled || !config.publicKey) return false;
    try {
      const registration = await this.getRegistration();
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(config.publicKey)
        });
      }
      const response = await fetch('/api/push/subscribe', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subscription: subscription.toJSON() })
      });
      return response.ok;
    } catch {
      return false;
    }
  },

  async enable(): Promise<{ success: boolean; message: string }> {
    if (!this.isSupported()) {
      return { success: false, message: 'This browser does not support background notifications.' };
    }
    const config = await this.getConfig();
    if (!config.enabled || !config.publicKey) {
      return { success: false, message: 'Background notifications are not configured yet.' };
    }
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        return { success: false, message: 'Notification permission is required.' };
      }
      const registration = await this.getRegistration();
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(config.publicKey)
        });
      }
      const response = await fetch('/api/push/subscribe', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subscription: subscription.toJSON() })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) return { success: false, message: data?.error || 'Could not enable background notifications.' };
      return { success: true, message: 'You will now receive notifications even when Judmi is closed.' };
    } catch {
      return { success: false, message: 'Could not enable background notifications in this browser.' };
    }
  },

  async disable(): Promise<{ success: boolean; message: string }> {
    if (!this.isSupported()) return { success: false, message: 'Not supported in this browser.' };
    try {
      const registration = await this.getRegistration();
      const subscription = await registration.pushManager.getSubscription();
      const endpoint = subscription?.endpoint;
      if (subscription) await subscription.unsubscribe();
      await fetch('/api/push/unsubscribe', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint })
      }).catch(() => undefined);
      return { success: true, message: 'Background notifications turned off.' };
    } catch {
      return { success: false, message: 'Could not turn off background notifications.' };
    }
  },

  async notifyMessage(params: {
    userId: string;
    senderName: string;
    text: string;
    conversationId: string;
    url?: string;
  }): Promise<void> {
    const full = String(params.text || '').slice(0, 2000);
    const preview = full.split('\n')[0].slice(0, 120) || '📷 Attachment';
    await fetch('/api/push/notify', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: params.userId,
        senderName: params.senderName,
        title: params.senderName,
        preview,
        body: preview,
        fullBody: full,
        conversationId: params.conversationId,
        tag: `msg-${params.conversationId}`,
        url: params.url || '/',
        type: 'message'
      })
    }).catch(() => undefined);
  },

  async getServerNotifications(): Promise<ServerNotification[]> {
    try {
      const response = await fetch('/api/push/notifications', { credentials: 'same-origin', cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      return response.ok && Array.isArray(data?.notifications) ? data.notifications : [];
    } catch {
      return [];
    }
  }
};
