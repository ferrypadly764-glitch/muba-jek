import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {ErrorBoundary} from './components/ErrorBoundary.tsx';
import {FINAL_CANONICAL_APP_URL} from './services/firebaseService';
import './index.css';

// Redirect top-level legacy / temporary origins to the locked canonical domain
if (typeof window !== 'undefined') {
  try {
    const isTopWindow = window.self === window.top;
    const host = window.location.hostname;
    const isLocalHost =
      host === 'localhost' || host === '127.0.0.1' || host === '';
    const finalOrigin = new URL(FINAL_CANONICAL_APP_URL).origin;
    if (isTopWindow && !isLocalHost && window.location.origin !== finalOrigin) {
      const targetUrl = `${finalOrigin}${window.location.pathname}${window.location.search}${window.location.hash}`;
      window.location.replace(targetUrl);
    }
  } catch {
    // Keep rendering if URL check fails
  }
}

// Auto-update Service Worker + auto-reload on new republished admin version
let isSwRefreshing = false;
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (isSwRefreshing) return;
    if (sessionStorage.getItem('muba_sw_reloaded_once')) return;
    isSwRefreshing = true;
    sessionStorage.setItem('muba_sw_reloaded_once', '1');
    window.location.reload();
  });
}

const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    void updateSW(true).then(() => {
      if (!isSwRefreshing && !sessionStorage.getItem('muba_sw_reloaded_once')) {
        isSwRefreshing = true;
        sessionStorage.setItem('muba_sw_reloaded_once', '1');
        window.location.reload();
      }
    });
  },
  onRegisteredSW(_swUrl, registration) {
    if (!registration) return;
    window.setTimeout(() => {
      sessionStorage.removeItem('muba_sw_reloaded_once');
    }, 4000);
    const checkForUpdate = () => {
      if (navigator.onLine) {
        void registration.update().catch(() => {});
      }
    };
    window.setInterval(checkForUpdate, 60 * 1000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        checkForUpdate();
      }
    });
  },
});

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);
