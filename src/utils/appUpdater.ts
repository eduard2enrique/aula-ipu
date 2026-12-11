import { APP_VERSION } from '../data/cybersecurityCourse';
import { STORAGE_NS } from '../config/appMode';

declare const __APP_BUILD_ID__: string;

declare global {
  interface Window {
    __AULA_MOUNTED__?: boolean;
    __AULA_MANUAL_RELOAD__?: boolean;
    __AULA_REPAIR_CACHE__?: () => void;
  }
}

export interface RemoteVersionInfo {
  version: string;
  buildId: string;
  timestamp?: number;
  mode?: string;
}

export interface UpdateCheckResult {
  status: 'up-to-date' | 'updated' | 'available' | 'offline' | 'error';
  version?: string;
  message: string;
}

const JUST_UPDATED_KEY = `${STORAGE_NS}just_updated_v1`;

export function getCurrentBuildId(): string {
  return typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : APP_VERSION;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([
    promise.catch(() => null),
    new Promise<null>((resolve) => window.setTimeout(() => resolve(null), ms)),
  ]);
}

async function fetchNoStoreText(url: string, timeoutMs = 4500): Promise<Response | null> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? window.setTimeout(() => controller.abort(), timeoutMs) : 0;
  try {
    return await fetch(url, {
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
      },
      signal: controller?.signal,
    });
  } catch {
    return null;
  } finally {
    if (timer) window.clearTimeout(timer);
  }
}

export async function fetchRemoteVersion(): Promise<RemoteVersionInfo | null> {
  const res = await fetchNoStoreText(`./version.json?t=${Date.now()}`, 4500);
  if (!res || !res.ok) return null;
  try {
    const data = (await res.json()) as Partial<RemoteVersionInfo>;
    if (!data || !data.version || !data.buildId) return null;
    return {
      version: String(data.version),
      buildId: String(data.buildId),
      timestamp: typeof data.timestamp === 'number' ? data.timestamp : undefined,
      mode: typeof data.mode === 'string' ? data.mode : undefined,
    };
  } catch {
    return null;
  }
}

async function checkServiceWorkerForUpdate(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return false;
  }
  const regs = await withTimeout(navigator.serviceWorker.getRegistrations(), 2500);
  if (!regs || regs.length === 0) return false;

  let hasWaiting = regs.some((r) => Boolean(r.waiting));
  await withTimeout(
    Promise.all(
      regs.map((r) =>
        r
          .update()
          .then(() => {
            if (r.waiting) hasWaiting = true;
          })
          .catch(() => {})
      )
    ),
    2500
  );
  return hasWaiting;
}

export async function checkUpdateSilently(): Promise<{
  hasUpdate: boolean;
  remoteVersion?: string;
}> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { hasUpdate: false };
  }
  const [remote, hasWaitingSw] = await Promise.all([
    fetchRemoteVersion(),
    checkServiceWorkerForUpdate(),
  ]);
  const currentBuild = getCurrentBuildId();
  if (remote && (remote.buildId !== currentBuild || remote.version !== APP_VERSION)) {
    return { hasUpdate: true, remoteVersion: remote.version };
  }
  if (hasWaitingSw) {
    return { hasUpdate: true, remoteVersion: remote?.version || APP_VERSION };
  }
  return { hasUpdate: false, remoteVersion: remote?.version };
}

export function consumeJustUpdatedBanner(): string | null {
  try {
    const raw = sessionStorage.getItem(JUST_UPDATED_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(JUST_UPDATED_KEY);
    const parsed = JSON.parse(raw) as { version?: string; at?: number };
    if (parsed.at && Date.now() - parsed.at < 120000) {
      return parsed.version || APP_VERSION;
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizeCorruptLocalStorage(): void {
  try {
    const keysToDelete: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (!key.startsWith('aula_ipu_') && !key.startsWith('aula_admin_')) continue;
      if (!key.includes('_v1')) continue;
      const raw = localStorage.getItem(key);
      if (!raw || raw === 'null' || raw === 'undefined') {
        keysToDelete.push(key);
        continue;
      }
      try {
        const parsed: unknown = JSON.parse(raw);
        if (parsed === null || parsed === undefined) {
          keysToDelete.push(key);
        }
      } catch {
        keysToDelete.push(key);
      }
    }
    keysToDelete.forEach((k) => {
      try {
        localStorage.removeItem(k);
      } catch {
        // Ignore individual removal failure
      }
    });
  } catch {
    // Ignore localStorage access errors
  }
}

export async function repairCachesAndReload(targetVersion?: string): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  window.__AULA_MANUAL_RELOAD__ = true;
  sanitizeCorruptLocalStorage();
  try {
    sessionStorage.setItem(
      JUST_UPDATED_KEY,
      JSON.stringify({ version: targetVersion || APP_VERSION, at: Date.now() })
    );
    sessionStorage.removeItem('aula_ipu_boot_recovery');
    sessionStorage.removeItem('aula_ipu_preload_rec');
  } catch {
    // Ignore sessionStorage errors
  }

  const tasks: Promise<unknown>[] = [];
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    tasks.push(
      navigator.serviceWorker.getRegistrations().then((regs) =>
        Promise.all(
          regs.map(async (r) => {
            if (r.waiting) {
              try {
                r.waiting.postMessage({ type: 'SKIP_WAITING' });
              } catch {
                // Ignore
              }
            }
            await r.unregister().catch(() => {});
          })
        )
      )
    );
  }

  if (typeof caches !== 'undefined') {
    tasks.push(
      caches.keys().then((keys) =>
        Promise.all(keys.map((k) => caches.delete(k).catch(() => {})))
      )
    );
  }

  await withTimeout(Promise.all(tasks), 3000);

  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('_rec');
    url.searchParams.set('_r', String(Date.now()));
    window.location.replace(url.toString());
  } catch {
    window.location.reload();
  }
}

async function verifyHtmlBeforeReload(): Promise<boolean> {
  const res = await fetchNoStoreText(`./index.html?t=${Date.now()}`, 4500);
  if (!res || !res.ok) return false;
  try {
    const html = await res.text();
    return html.includes('id="root"') || html.includes("id='root'");
  } catch {
    return false;
  }
}

export async function performSafeUpdateCheck(options?: {
  forceReload?: boolean;
}): Promise<UpdateCheckResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      status: 'offline',
      message: 'Sin conexión a internet; conecta tus datos o Wi-Fi para comprobar actualizaciones.',
    };
  }

  const [remote, hasWaitingSw] = await Promise.all([
    fetchRemoteVersion(),
    checkServiceWorkerForUpdate(),
  ]);

  const currentBuild = getCurrentBuildId();
  const serverHasNewer = Boolean(
    remote && (remote.buildId !== currentBuild || remote.version !== APP_VERSION)
  );

  if (!remote && !hasWaitingSw && !options?.forceReload) {
    return {
      status: 'error',
      message:
        'No se pudo comprobar la versión con el servidor. Verifica tu señal e intenta de nuevo.',
    };
  }

  if (!serverHasNewer && !hasWaitingSw && !options?.forceReload) {
    return {
      status: 'up-to-date',
      version: remote?.version || APP_VERSION,
      message: `Ya tienes la última versión (${remote?.version || APP_VERSION}).`,
    };
  }

  // Pre-verificar que el servidor responde con un index.html válido antes de limpiar caché
  const htmlOk = await verifyHtmlBeforeReload();
  if (!htmlOk) {
    return {
      status: 'error',
      message:
        'El servidor tardó en entregar la nueva página; se canceló la recarga para evitar pantalla en blanco. Intenta en unos segundos.',
    };
  }

  const nextVer = remote?.version || APP_VERSION;
  await repairCachesAndReload(nextVer);
  return {
    status: 'updated',
    version: nextVer,
    message: `Actualizando a ${nextVer}...`,
  };
}
