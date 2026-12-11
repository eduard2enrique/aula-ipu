import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, HardDriveDownload, Loader2, RefreshCw, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  getServerWakeStatus,
  subscribeServerWakeStatus,
  warmUpClassroomServer,
  type ServerWakeState,
} from '../services/appsScriptApi';

interface OfflineIndicatorProps {
  showServerWakeToast?: boolean;
}

type CacheSyncNotice = 'none' | 'caching' | 'ready';

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({
  showServerWakeToast = true,
}) => {
  const isOnline = useOnlineStatus();
  const [wakeState, setWakeState] = useState<ServerWakeState>(() => getServerWakeStatus());
  const [cacheNotice, setCacheNotice] = useState<CacheSyncNotice>(() => {
    if (typeof window === 'undefined') return 'none';
    const current = (window as unknown as { __AULA_OFFLINE_CACHE_STATE__?: string })
      .__AULA_OFFLINE_CACHE_STATE__;
    return current === 'caching' ? 'caching' : 'none';
  });
  const sawCachingRef = useRef(cacheNotice === 'caching');

  useEffect(() => {
    return subscribeServerWakeStatus(setWakeState);
  }, []);

  useEffect(() => {
    let hideTimer: number | null = null;
    const handleCacheEvent = (ev: Event) => {
      const state = (ev as CustomEvent<string>).detail;
      if (state === 'caching') {
        sawCachingRef.current = true;
        setCacheNotice('caching');
      } else if (state === 'ready' && sawCachingRef.current) {
        setCacheNotice('ready');
        if (hideTimer) window.clearTimeout(hideTimer);
        hideTimer = window.setTimeout(() => {
          setCacheNotice('none');
        }, 3500);
      }
    };
    window.addEventListener('aula:pwa-offline-state', handleCacheEvent);
    return () => {
      window.removeEventListener('aula:pwa-offline-state', handleCacheEvent);
      if (hideTimer) window.clearTimeout(hideTimer);
    };
  }, []);

  if (!isOnline) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 shadow-sm"
      >
        <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
        <span>Modo sin conexión · Usando datos guardados en el dispositivo</span>
      </div>
    );
  }

  if (showServerWakeToast && wakeState.phase !== 'idle') {
    if (wakeState.phase === 'ready') {
      return (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900 shadow-sm"
        >
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
          <span>Servidor conectado · Datos listos para sincronizar</span>
        </div>
      );
    }

    if (wakeState.phase === 'timeout') {
      return (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-4 z-50 flex max-w-sm items-center gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-950 shadow-sm"
        >
          <RefreshCw className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
          <span>El servidor tardó en despertar.</span>
          <button
            type="button"
            onClick={() => void warmUpClassroomServer(true)}
            className="ml-auto rounded border border-amber-400 bg-white px-2 py-0.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 whitespace-nowrap"
          >
            Reintentar
          </button>
        </div>
      );
    }

    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-4 left-4 z-50 flex max-w-sm items-center gap-2 rounded-lg border border-[#B8D7F4] bg-[#F5F9FE] px-3 py-2 text-xs font-medium text-[#0B4A85] shadow-sm"
      >
        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#0F6CBF]" aria-hidden="true" />
        <span className="tabular-nums">
          Despertando servidor del aula ({wakeState.elapsedSeconds}s · 30–60 s)...
        </span>
      </div>
    );
  }

  if (cacheNotice === 'caching') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border border-[#B8D7F4] bg-[#F5F9FE] px-3 py-2 text-xs font-medium text-[#0B4A85] shadow-sm"
      >
        <HardDriveDownload className="h-3.5 w-3.5 shrink-0 text-[#0F6CBF]" aria-hidden="true" />
        <span>Guardando interfaz para usar sin conexión...</span>
      </div>
    );
  }

  if (cacheNotice === 'ready') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900 shadow-sm"
      >
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
        <span>Interfaz guardada · Ya funciona sin conexión</span>
      </div>
    );
  }

  return null;
};
