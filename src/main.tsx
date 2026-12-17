import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((registration) => {
        registration.update().catch(() => undefined);
        // When a newer worker takes over mid-session, reload once so the
        // page runs the matching bundle instead of a stale shell. The
        // controller check skips the first-install activation (no prior
        // controller), which would otherwise reload a brand-new visitor.
        let refreshing = false;
        registration.addEventListener('controllerchange', () => {
          if (refreshing || !navigator.serviceWorker.controller) return;
          refreshing = true;
          window.location.reload();
        });
      })
      .catch(() => undefined);
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
