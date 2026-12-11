import { useCallback, useEffect, useMemo, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type PWABrowserEnv =
  | 'in-app-webview'
  | 'ios-safari'
  | 'ios-other'
  | 'android-mi-or-vendor'
  | 'android-samsung'
  | 'android-firefox'
  | 'android-chromium'
  | 'desktop';

declare global {
  interface Window {
    __AULA_DEFERRED_PWA_PROMPT__?: BeforeInstallPromptEvent | null;
    __AULA_PWA_INSTALLED__?: boolean;
  }
}

const BANNER_DISMISSED_KEY = 'aula_pwa_banner_dismissed_v1';

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.__AULA_PWA_INSTALLED__ === true ||
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
    (typeof document !== 'undefined' && document.referrer.startsWith('android-app://'))
  );
}

function detectBrowserProfile(): {
  isIOS: boolean;
  isAndroid: boolean;
  browserEnv: PWABrowserEnv;
  inAppName: string | null;
} {
  if (typeof window === 'undefined') {
    return { isIOS: false, isAndroid: false, browserEnv: 'desktop', inAppName: null };
  }

  const ua = window.navigator.userAgent || '';
  const uaLower = ua.toLowerCase();

  const isIOS =
    /iphone|ipad|ipod/.test(uaLower) ||
    (/macintosh/.test(uaLower) && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1);
  const isAndroid = /android/.test(uaLower);

  let inAppName: string | null = null;
  if (/whatsapp/i.test(ua)) inAppName = 'WhatsApp';
  else if (/telegram/i.test(ua)) inAppName = 'Telegram';
  else if (/fban|fbav|fb_iab|messenger/i.test(ua)) inAppName = 'Facebook / Messenger';
  else if (/instagram/i.test(ua)) inAppName = 'Instagram';
  else if (/micromessenger|snapchat|bytedance|musical_ly|\bline\//i.test(ua)) inAppName = 'otra aplicación';
  else if (isAndroid && (/; wv\)/i.test(ua) || /\bwv\b/.test(uaLower))) inAppName = 'un visor interno';

  if (inAppName) {
    return { isIOS, isAndroid, browserEnv: 'in-app-webview', inAppName };
  }

  if (isIOS) {
    const isThirdPartyIOS = /crios|fxios|edgios|opios|duckduckgo/i.test(ua);
    return {
      isIOS: true,
      isAndroid: false,
      browserEnv: isThirdPartyIOS ? 'ios-other' : 'ios-safari',
      inAppName: null,
    };
  }

  if (isAndroid) {
    if (/samsungbrowser/i.test(ua)) {
      return { isIOS: false, isAndroid: true, browserEnv: 'android-samsung', inAppName: null };
    }
    if (
      /miuibrowser|xiaomi|mint\/|huaweibrowser|heytapbrowser|vivobrowser|ucbrowser|opera mini|opr\//i.test(
        ua
      )
    ) {
      return { isIOS: false, isAndroid: true, browserEnv: 'android-mi-or-vendor', inAppName: null };
    }
    if (/firefox|fxios/i.test(ua)) {
      return { isIOS: false, isAndroid: true, browserEnv: 'android-firefox', inAppName: null };
    }
    return { isIOS: false, isAndroid: true, browserEnv: 'android-chromium', inAppName: null };
  }

  return { isIOS: false, isAndroid: false, browserEnv: 'desktop', inAppName: null };
}

function buildOpenInChromeUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const { protocol, host, pathname, search, href } = window.location;
  if (protocol !== 'https:' && protocol !== 'http:') return null;
  const scheme = protocol.replace(':', '');
  return `intent://${host}${pathname}${search}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(
    href
  )};end`;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() =>
    typeof window !== 'undefined' ? window.__AULA_DEFERRED_PWA_PROMPT__ || null : null
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(() => detectStandalone());
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(() => {
    try {
      return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(BANNER_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });

  const profile = useMemo(() => detectBrowserProfile(), []);
  const openInChromeUrl = useMemo(
    () => (profile.isAndroid ? buildOpenInChromeUrl() : null),
    [profile.isAndroid]
  );

  useEffect(() => {
    setIsInstalled(detectStandalone());
    if (window.__AULA_DEFERRED_PWA_PROMPT__) {
      setDeferredPrompt(window.__AULA_DEFERRED_PWA_PROMPT__);
    }

    const syncFromWindow = () => {
      setDeferredPrompt(window.__AULA_DEFERRED_PWA_PROMPT__ || null);
    };

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      const promptEv = e as BeforeInstallPromptEvent;
      window.__AULA_DEFERRED_PWA_PROMPT__ = promptEv;
      setDeferredPrompt(promptEv);
    };

    const handleAppInstalled = () => {
      window.__AULA_PWA_INSTALLED__ = true;
      window.__AULA_DEFERRED_PWA_PROMPT__ = null;
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    const handleBannerDismissed = () => {
      setBannerDismissed(true);
    };

    const displayMedia =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(display-mode: standalone)')
        : null;
    const handleDisplayChange = (ev: MediaQueryListEvent) => {
      if (ev.matches) {
        handleAppInstalled();
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('aula:pwa-prompt-ready', syncFromWindow);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('aula:pwa-installed', handleAppInstalled);
    window.addEventListener('aula:pwa-banner-dismissed', handleBannerDismissed);
    displayMedia?.addEventListener?.('change', handleDisplayChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('aula:pwa-prompt-ready', syncFromWindow);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('aula:pwa-installed', handleAppInstalled);
      window.removeEventListener('aula:pwa-banner-dismissed', handleBannerDismissed);
      displayMedia?.removeEventListener?.('change', handleDisplayChange);
    };
  }, []);

  const install = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    const activePrompt = deferredPrompt || window.__AULA_DEFERRED_PWA_PROMPT__ || null;
    if (!activePrompt) return 'unavailable';
    try {
      await activePrompt.prompt();
      const { outcome } = await activePrompt.userChoice;
      window.__AULA_DEFERRED_PWA_PROMPT__ = null;
      setDeferredPrompt(null);
      if (outcome === 'accepted') {
        window.__AULA_PWA_INSTALLED__ = true;
        setIsInstalled(true);
        return 'accepted';
      }
      return 'dismissed';
    } catch {
      return 'unavailable';
    }
  }, [deferredPrompt]);

  const dismissBanner = useCallback(() => {
    setBannerDismissed(true);
    try {
      sessionStorage.setItem(BANNER_DISMISSED_KEY, '1');
    } catch {
      // Ignore private browsing storage error
    }
    try {
      window.dispatchEvent(new CustomEvent('aula:pwa-banner-dismissed'));
    } catch {
      // Ignore event dispatch failure
    }
  }, []);

  const copyAppLink = useCallback(async (): Promise<boolean> => {
    if (typeof window === 'undefined') return false;
    const cleanUrl = `${window.location.origin}${window.location.pathname}`;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(cleanUrl);
        return true;
      }
    } catch {
      // Fallback below
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = cleanUrl;
      textarea.setAttribute('readonly', 'true');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  }, []);

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS: profile.isIOS,
    isAndroid: profile.isAndroid,
    browserEnv: profile.browserEnv,
    inAppName: profile.inAppName,
    canOpenInChrome:
      profile.isAndroid &&
      (profile.browserEnv === 'in-app-webview' ||
        profile.browserEnv === 'android-mi-or-vendor' ||
        profile.browserEnv === 'android-firefox') &&
      Boolean(openInChromeUrl),
    openInChromeUrl,
    bannerDismissed,
    dismissBanner,
    copyAppLink,
    install,
  };
}
