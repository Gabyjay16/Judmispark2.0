import { storage } from './storage';
import { pushNotifications } from './pushNotifications';

export interface NotificationSettings {
  enabled: boolean;
  notifyOnMatches: boolean;
  notifyOnMessages: boolean;
  notifyOnGifts: boolean;
  notifyOnReferrals: boolean;
}

const DEFAULT_SETTINGS: NotificationSettings = {
  enabled: true,
  notifyOnMatches: true,
  notifyOnMessages: true,
  notifyOnGifts: true,
  notifyOnReferrals: true
};

class NotificationService {
  private swRegistration: ServiceWorkerRegistration | null = null;
  private settings: NotificationSettings = { ...DEFAULT_SETTINGS };

  constructor() {
    this.init();
  }

  // Initialize service worker & background listeners
  public async init(): Promise<void> {
    if (typeof window === 'undefined') return;

    if ('serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
        this.swRegistration = reg;
      } catch (err) {
        console.warn('[NotificationService] Service Worker registration failed (likely iframe sandbox):', err);
      }
    }

    if (typeof navigator !== 'undefined' && 'permissions' in navigator && navigator.permissions?.query) {
      void navigator.permissions
        .query({ name: 'notifications' as PermissionName })
        .then((status) => {
          if (status.state === 'granted') {
            void pushNotifications.ensureSubscribed();
          }
          status.onchange = () => {
            if (status.state === 'granted') {
              void pushNotifications.ensureSubscribed();
            }
          };
        })
        .catch(() => undefined);
    }

    // Listen to in-app notifications and broadcast out-of-app system alerts
    storage.onNotificationAdded((notif) => {
      const currentUser = storage.getCurrentUser();
      // Only alert for notifications addressed to the signed-in user. A like
      // creates a recipient-addressed row locally to mirror it to the server;
      // without this guard the liker's own device would also show a notification.
      if (!currentUser || notif.userId !== currentUser.id) return;
      const settings = this.getSettings();
      if (!settings.enabled) return;
      if (notif.type === 'match' && !settings.notifyOnMatches) return;
      if (notif.type === 'message' && !settings.notifyOnMessages) return;
      if (notif.type === 'spark_received' && !settings.notifyOnGifts) return;
      if (notif.type === 'premium_unlocked' && !settings.notifyOnReferrals) return;

      const useDiscreteTalk = notif.type === 'talk_reply' && (currentUser.discreteTalkNotifications ?? true);
      const sourceLabel = (() => {
        const rel = String(notif.relatedId || '');
        if (rel.startsWith('ride_') || notif.type.startsWith('travel')) return 'Travel';
        if (rel.startsWith('event_') || notif.type === 'event_join') return 'Event';
        if (notif.type === 'job_inquiry' || notif.type === 'job_alert') return 'Job';
        if (notif.type === 'message' || notif.type === 'match') return 'Match';
        if (notif.type.startsWith('wallet') || notif.type === 'spark_received' || notif.type === 'spark_gift') return 'Wallet';
        return '';
      })();
      const pushTitle = useDiscreteTalk
        ? 'Judmi Support Update'
        : sourceLabel && (notif.type === 'message' || notif.type === 'match')
          ? `${notif.title} · ${sourceLabel}`
          : notif.title;
      const pushBody = useDiscreteTalk
        ? 'You have a new private reply in your support community.'
        : notif.message;
      const threadTag = `thread_${notif.type}_${notif.relatedId || notif.id}`;

      this.sendSystemNotification(pushTitle, pushBody, {
        tag: threadTag,
        icon: '/pwa-192x192.png',
        data: { url: '/', notificationId: notif.id, type: notif.type, relatedId: notif.relatedId }
      });
    });
  }

  public isSupported(): boolean {
    if (typeof window === 'undefined') return false;
    return 'Notification' in window;
  }

  public isInsideIframe(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  }

  public getPermission(): NotificationPermission | 'unsupported' {
    if (!this.isSupported()) return 'unsupported';
    return Notification.permission;
  }

  public getSettings(): NotificationSettings {
    return { ...this.settings };
  }

  public async loadSettings(): Promise<NotificationSettings> {
    try {
      const res = await fetch('/api/push/preferences', { credentials: 'same-origin', cache: 'no-store' });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        this.settings = {
          enabled: data?.enabled !== false,
          notifyOnMatches: data?.notifyOnMatches !== false,
          notifyOnMessages: data?.notifyOnMessages !== false,
          notifyOnGifts: data?.notifyOnGifts !== false,
          notifyOnReferrals: data?.notifyOnReferrals !== false
        };
      }
    } catch { /* keep current settings */ }
    return this.getSettings();
  }

  public saveSettings(settings: Partial<NotificationSettings>): NotificationSettings {
    const current = this.getSettings();
    const updated = { ...current, ...settings };
    this.settings = updated;
    void fetch('/api/push/preferences', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated)
    }).catch(() => undefined);
    return updated;
  }

  // Request native browser permission
  public async requestPermission(): Promise<NotificationPermission | 'unsupported'> {
    if (!this.isSupported()) return 'unsupported';

    try {
      const permission = await Notification.requestPermission();
      if (permission === 'granted') {
        void pushNotifications.ensureSubscribed();
        this.sendSystemNotification(
          '🔔 Notifications Activated!',
          'You will now receive alerts for new matches, voice messages, and gifts even when out of the app.',
          { tag: 'welcome-notification' }
        );
      }
      return permission;
    } catch (err) {
      console.error('Failed to request notification permission:', err);
      return 'denied';
    }
  }

  // Core trigger for Out-Of-App / System OS Notification
  public async sendSystemNotification(
    title: string,
    body: string,
    options: {
      tag?: string;
      icon?: string;
      data?: Record<string, unknown>;
      force?: boolean;
    } = {}
  ): Promise<boolean> {
    if (!this.isSupported()) return false;

    const settings = this.getSettings();
    if (!settings.enabled && !options.force) {
      return false;
    }

    if (Notification.permission !== 'granted') {
      return false;
    }

    const tag = options.tag || `judmispark-${Date.now()}`;
    const data: Record<string, unknown> = { timestamp: new Date().toISOString(), ...(options.data || { url: '/' }) };
    // Never re-alert an event we already showed on this device (hydration,
    // refresh, or a mirrored row replaying). Key permanently by notificationId
    // when available, otherwise by the stable tag + body.
    const notifIdKey = typeof data.notificationId === 'string' && data.notificationId ? `id:${data.notificationId}` : '';
    const alertKey = `${tag}|${body}`.slice(0, 400);
    try {
      const seen = JSON.parse(localStorage.getItem('judmispark_alerted_os') || '{}') as Record<string, number>;
      if ((notifIdKey && seen[notifIdKey]) || seen[alertKey]) return false;
      const now = Date.now();
      seen[alertKey] = now;
      if (notifIdKey) seen[notifIdKey] = now;
      const keys = Object.keys(seen);
      if (keys.length > 500) keys.slice(0, keys.length - 500).forEach((k) => delete seen[k]);
      localStorage.setItem('judmispark_alerted_os', JSON.stringify(seen));
    } catch { /* if storage unavailable, still avoid renotify below */ }

    const notifOptions = {
      body,
      icon: options.icon || '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag,
      renotify: false,
      data
    } as NotificationOptions & { renotify?: boolean };

    // 1. Try Service Worker registration first (standard for PWA & background tabs)
    try {
      if (this.swRegistration && 'showNotification' in this.swRegistration) {
        await this.swRegistration.showNotification(title, notifOptions);
        return true;
      }
      if ('serviceWorker' in navigator) {
        const readyReg = await navigator.serviceWorker.ready;
        if (readyReg && readyReg.showNotification) {
          await readyReg.showNotification(title, notifOptions);
          return true;
        }
      }
    } catch (swErr) {
      console.warn('Service worker notification failed, falling back to Notification constructor:', swErr);
    }

    // 2. Fallback to standard Notification constructor
    try {
      const notif = new Notification(title, notifOptions);
      notif.onclick = () => {
        window.focus();
        notif.close();
      };
      return true;
    } catch (err) {
      console.warn('Notification constructor failed (e.g. mobile Safari requires ServiceWorker):', err);
      return false;
    }
  }

  // Close persistent OS notifications from this origin. Used on app open,
  // notification tap, and when a conversation is opened so old messages never
  // linger in the shade or get replaced/re-alerted on refresh.
  public async clearDeviceNotifications(filter?: (n: Notification) => boolean): Promise<number> {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return 0;
    try {
      const reg = await navigator.serviceWorker.ready;
      if (!reg || typeof reg.getNotifications !== 'function') return 0;
      const list = await reg.getNotifications();
      let closed = 0;
      for (const n of list) {
        if (filter && !filter(n)) continue;
        n.close();
        closed += 1;
      }
      return closed;
    } catch {
      return 0;
    }
  }

  public clearStaleDeviceNotifications(maxAgeMs = 60_000): Promise<number> {
    const cutoff = Date.now() - maxAgeMs;
    return this.clearDeviceNotifications((n) => {
      const stamp = Date.parse(String((n.data as any)?.timestamp || '')) || Number((n as any).timestamp || 0);
      return !stamp || stamp < cutoff;
    });
  }

  public clearConversationNotifications(conversationId: string): Promise<number> {
    if (!conversationId) return Promise.resolve(0);
    return this.clearDeviceNotifications((n) => {
      const d = n.data as any;
      return d?.conversationId === conversationId || String(n.tag || '').includes(conversationId);
    });
  }

  public hasConsent(): boolean {
    try { return document.cookie.includes('judmispark_consent=accepted'); } catch { return false; }
  }

  public saveConsent(accepted: boolean): void {
    try {
      document.cookie = `judmispark_consent=${accepted ? 'accepted' : 'declined'}; Max-Age=31536000; Path=/; SameSite=Lax`;
    } catch { /* ignore */ }
  }

  // Schedules a test notification after a delay so the user can minimize / switch tabs
  public scheduleTestNotification(delaySeconds: number = 5): void {
    setTimeout(() => {
      this.sendSystemNotification(
        '🔥 Test Out-of-App Notification',
        'Success! Judmi can reach you on your phone or desktop even when you are on another tab or app.',
        { tag: 'test-notification', force: true }
      );

    }, delaySeconds * 1000);
  }
}

export const notificationService = new NotificationService();
