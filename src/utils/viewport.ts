import { useEffect } from 'react';

// Keeps --app-vh equal to the *visual* viewport height (the area not covered
// by the on-screen keyboard). Pages/overlays that size themselves with
// `height: var(--app-vh, 100dvh)` therefore shrink above the keyboard on
// mobile — the chat composer, form modals, etc. stay reachable instead of
// hiding behind the keyboard (the classic iOS Safari fixed-element trap).
export function useVisualViewportVar() {
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const height = window.visualViewport?.height ?? window.innerHeight;
      root.style.setProperty('--app-vh', `${Math.round(height)}px`);
    };
    apply();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', apply);
    vv?.addEventListener('scroll', apply);
    window.addEventListener('orientationchange', apply);
    window.addEventListener('resize', apply);
    return () => {
      vv?.removeEventListener('resize', apply);
      vv?.removeEventListener('scroll', apply);
      window.removeEventListener('orientationchange', apply);
      window.removeEventListener('resize', apply);
    };
  }, []);
}
