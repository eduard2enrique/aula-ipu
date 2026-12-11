import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { AppErrorBoundary } from './components/AppErrorBoundary.tsx';
import { AuthProvider } from './context/AuthContext.tsx';
import { repairCachesAndReload } from './utils/appUpdater.ts';
import './index.css';

export type OfflineCacheState = 'caching' | 'ready' | 'dev';

declare global {
  interface Window {
    __AULA_OFFLINE_CACHE_STATE__?: OfflineCacheState;
  }
}

function setOfflineCacheState(state: OfflineCacheState): void {
  window.__AULA_OFFLINE_CACHE_STATE__ = state;
  try {
    window.dispatchEvent(new CustomEvent('aula:pwa-offline-state', { detail: state }));
  } catch {
    // Ignore custom event errors
  }
}

if (import.meta.env.PROD) {
  let reloadingForSw = false;
  if ('serviceWorker' in navigator) {
    let hadController = !!navigator.serviceWorker.controller;
    if (hadController) {
      setOfflineCacheState('ready');
    } else {
      setOfflineCacheState('caching');
    }

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      setOfflineCacheState('ready');
      if (window.__AULA_MANUAL_RELOAD__ || reloadingForSw) return;
      if (hadController) {
        reloadingForSw = true;
        window.location.reload();
      }
      hadController = true;
    });
  }

  const updateSW = registerSW({
    immediate: true,
    onOfflineReady() {
      setOfflineCacheState('ready');
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      if (registration.active && navigator.serviceWorker.controller) {
        setOfflineCacheState('ready');
      }
      if (registration.waiting && !window.__AULA_MANUAL_RELOAD__) {
        void updateSW(true).catch(() => {});
      }
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && navigator.onLine !== false) {
          void registration.update().catch(() => {});
        }
      });
    },
    onNeedRefresh() {
      if (!window.__AULA_MANUAL_RELOAD__) {
        void updateSW(true).catch(() => {});
      }
    },
    onRegisterError() {
      setOfflineCacheState('dev');
    },
  });
} else {
  setOfflineCacheState('dev');
  if ('serviceWorker' in navigator) {
    void navigator.serviceWorker
      .getRegistrations()
      .then((regs) => {
        regs.forEach((r) => {
          void r.unregister().catch(() => {});
        });
      })
      .catch(() => {});
  }
}

window.addEventListener('vite:preloadError', () => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  try {
    const last = Number(sessionStorage.getItem('aula_ipu_preload_rec') || '0');
    if (!last || Date.now() - last > 60000) {
      sessionStorage.setItem('aula_ipu_preload_rec', String(Date.now()));
      void repairCachesAndReload();
    }
  } catch {
    window.location.reload();
  }
});

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <AuthProvider>
      <App />
    </AuthProvider>
  </AppErrorBoundary>
);
window.__AULA_MOUNTED__ = true;
try {
  sessionStorage.removeItem('aula_ipu_boot_recovery');
  sessionStorage.removeItem('aula_ipu_preload_rec');
} catch {
  // Ignore sessionStorage errors
}
