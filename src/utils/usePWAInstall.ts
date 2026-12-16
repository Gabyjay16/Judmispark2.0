import { useState, useEffect, useCallback } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    setIsInstalled(standalone);

    // The event may already have fired (captured inline in index.html before
    // React mounted) — adopt it instead of missing it forever.
    const earlyPrompt = (window as unknown as { __jpInstallPrompt?: BeforeInstallPromptEvent | null }).__jpInstallPrompt;
    if (earlyPrompt) setDeferredPrompt(earlyPrompt);

    const ua = navigator.userAgent;
    const iosDevice = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    setIsIOS(iosDevice);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      (window as unknown as { __jpInstallPrompt?: BeforeInstallPromptEvent | null }).__jpInstallPrompt = e as BeforeInstallPromptEvent;
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      (window as unknown as { __jpInstallPrompt?: BeforeInstallPromptEvent | null }).__jpInstallPrompt = null;
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const installApp = useCallback(async (): Promise<'accepted' | 'dismissed' | 'ios' | 'manual'> => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
      }
      setDeferredPrompt(null);
      (window as unknown as { __jpInstallPrompt?: BeforeInstallPromptEvent | null }).__jpInstallPrompt = null;
      return outcome;
    }
    if (isIOS) return 'ios';
    return 'manual';
  }, [deferredPrompt, isIOS]);

  const dismissBanner = useCallback(() => {
    setIsDismissed(true);
  }, []);

  return {
    isInstalled,
    isIOS,
    isDismissed,
    canDirectInstall: Boolean(deferredPrompt),
    installApp,
    dismissBanner,
  };
}
