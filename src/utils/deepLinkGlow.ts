import { useCallback, useState } from 'react';

const HIGHLIGHT_KEYS = [
  'job', 'listing', 'event', 'ticket', 'group',
  'post', 'ride', 'trip', 'room', 'page', 'invite'
];

// Reads the shared-link identifier from the current URL so the exact card the
// sender shared can glow until the recipient taps it.
export function readDeepLinkTarget(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  for (const key of HIGHLIGHT_KEYS) {
    const value = params.get(key);
    if (value) return value;
  }
  const match = window.location.pathname.match(/^\/(?:event|ticket)\/([A-Za-z0-9_-]+)/);
  return match ? match[1] : null;
}

export function useDeepLinkGlow() {
  const [target, setTarget] = useState<string | null>(() => readDeepLinkTarget());
  const dismissGlow = useCallback(() => setTarget(null), []);
  const glowProps = (ids: string | Array<string | undefined | null> | undefined | null) => {
    const candidates = Array.isArray(ids) ? ids : [ids];
    const match = Boolean(target) && candidates.some(
      (id) => id && String(id).toLowerCase() === String(target).toLowerCase()
    );
    return {
      className: match ? 'jp-link-highlight' : '',
      onClickCapture: match ? dismissGlow : undefined
    };
  };
  return { target, glowProps, dismissGlow };
}
