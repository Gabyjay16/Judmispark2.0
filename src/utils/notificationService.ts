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

  public saveSettings(settings: Partial<NotificationSettings>): NotificationSettings {
    const current = this.getSettings();
    const updated = { ...current, ...settings };
    this.settings = updated;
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

    const notifOptions: NotificationOptions = {
      body,
      icon: options.icon || '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: options.tag || `judmispark-${Date.now()}`,
      data: options.data || { url: '/' },
      ...((('vibrate' in Notification.prototype) ? { vibrate: [200, 100, 200] } : {}) as Record<string, unknown>)
    };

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
