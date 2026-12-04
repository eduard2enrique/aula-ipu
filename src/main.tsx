import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { AppErrorBoundary } from './components/AppErrorBoundary.tsx';
import { AuthProvider } from './context/AuthContext.tsx';
import { repairCachesAndReload } from './utils/appUpdater.ts';
import './index.css';

if ('serviceWorker' in navigator) {
  let hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (window.__AULA_MANUAL_RELOAD__) return;
    if (hadController) {
      window.location.reload();
    }
    hadController = true;
  });
}

window.addEventListener('vite:preloadError', () => {
  try {
    const last = Number(sessionStorage.getItem('aula_ipu_preload_rec') || '0');
    if (!last || Date.now() - last > 30000) {
      sessionStorage.setItem('aula_ipu_preload_rec', String(Date.now()));
      void repairCachesAndReload();
    }
  } catch {
    window.location.reload();
  }
});

const updateSW = registerSW({
  immediate: true,
  onRegisteredSW(_swUrl, registration) {
    if (!registration) return;
    if (registration.waiting && !window.__AULA_MANUAL_RELOAD__) {
      void updateSW(true);
    }
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && navigator.onLine !== false) {
        void registration.update().catch(() => {});
      }
    });
  },
  onNeedRefresh() {
    if (!window.__AULA_MANUAL_RELOAD__) {
      void updateSW(true);
    }
  },
});

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <AuthProvider>
      <App />
    </AuthProvider>
  </AppErrorBoundary>
);
window.__AULA_MOUNTED__ = true;
