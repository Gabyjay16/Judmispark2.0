import { useState, useEffect, useCallback } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type InstallWindow = Window & {
  __jpInstallPrompt?: BeforeInstallPromptEvent | null;
};

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() =>
    typeof window !== 'undefined' ? (window as InstallWindow).__jpInstallPrompt || null : null
  );
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    setIsInstalled(standalone);

    const earlyPrompt = (window as InstallWindow).__jpInstallPrompt;
    if (earlyPrompt) setDeferredPrompt(earlyPrompt);

    const ua = navigator.userAgent;
    const iosDevice = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    setIsIOS(iosDevice);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      (window as InstallWindow).__jpInstallPrompt = e as BeforeInstallPromptEvent;
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handlePromptChanged = () => {
      const next = (window as InstallWindow).__jpInstallPrompt || null;
      setDeferredPrompt(next);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      (window as InstallWindow).__jpInstallPrompt = null;
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('jp-install-prompt-changed', handlePromptChanged);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('jp-install-prompt-changed', handlePromptChanged);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const waitForNativePrompt = useCallback(async (timeoutMs = 1200): Promise<BeforeInstallPromptEvent | null> => {
    const win = window as InstallWindow;
    if (win.__jpInstallPrompt) return win.__jpInstallPrompt;

    // Ensure Service Worker is registered & ready so Chromium fires beforeinstallprompt
    if ('serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.getRegistration('/');
        if (!reg) {
          await navigator.serviceWorker.register('/sw.js', { scope: '/' });
        }
        await navigator.serviceWorker.ready;
      } catch {
        // Ignore registration errors in restricted contexts
      }
    }
    if (win.__jpInstallPrompt) return win.__jpInstallPrompt;

    return await new Promise<BeforeInstallPromptEvent | null>((resolve) => {
      let settled = false;
      const done = (promptObj: BeforeInstallPromptEvent | null) => {
        if (settled) return;
        settled = true;
        window.removeEventListener('beforeinstallprompt', onPrompt);
        window.removeEventListener('jp-install-prompt-changed', onChanged);
        resolve(promptObj);
      };
      const onPrompt = (e: Event) => {
        e.preventDefault();
        win.__jpInstallPrompt = e as BeforeInstallPromptEvent;
        setDeferredPrompt(e as BeforeInstallPromptEvent);
        done(e as BeforeInstallPromptEvent);
      };
      const onChanged = () => {
        if (win.__jpInstallPrompt) done(win.__jpInstallPrompt);
      };
      window.addEventListener('beforeinstallprompt', onPrompt);
      window.addEventListener('jp-install-prompt-changed', onChanged);
      setTimeout(() => done(win.__jpInstallPrompt || null), timeoutMs);
    });
  }, []);

  const installApp = useCallback(async (): Promise<'accepted' | 'dismissed' | 'ios' | 'manual'> => {
    const win = window as InstallWindow;
    let promptEvent = deferredPrompt || win.__jpInstallPrompt || null;
    if (!promptEvent && !isIOS) {
      promptEvent = await waitForNativePrompt(1200);
    }
    if (promptEvent) {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
      }
      setDeferredPrompt(null);
      win.__jpInstallPrompt = null;
      return outcome;
    }
    if (isIOS) return 'ios';
    return 'manual';
  }, [deferredPrompt, isIOS, waitForNativePrompt]);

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
