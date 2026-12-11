import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  MoreVertical,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { IS_ADMIN_ONLY } from '../config/appMode';
import { type PWABrowserEnv, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'primary' | 'header' | 'banner' | 'icon' | 'hero';
}

interface PWAInstallGuideModalProps {
  open: boolean;
  onClose: () => void;
  appShortName: string;
  browserEnv: PWABrowserEnv;
  inAppName: string | null;
  canOpenInChrome: boolean;
  openInChromeUrl: string | null;
  onCopyLink: () => Promise<boolean>;
}

const PWAInstallGuideModal: React.FC<PWAInstallGuideModalProps> = ({
  open,
  onClose,
  appShortName,
  browserEnv,
  inAppName,
  canOpenInChrome,
  openInChromeUrl,
  onCopyLink,
}) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) setCopied(false);
  }, [open]);

  if (!open) return null;

  const handleCopy = async () => {
    const ok = await onCopyLink();
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    }
  };

  const renderChromeActionButtons = () => (
    <div className="mt-4 flex flex-col gap-2 sm:flex-row">
      {canOpenInChrome && openInChromeUrl && (
        <a
          href={openInChromeUrl}
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#0F6CBF] px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#0B5699] active:scale-[0.98]"
        >
          <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Abrir en Google Chrome</span>
        </a>
      )}
      <button
        type="button"
        onClick={() => void handleCopy()}
        className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 active:scale-[0.98]"
      >
        {copied ? (
          <>
            <Check className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            <span className="text-emerald-700">¡Enlace copiado!</span>
          </>
        ) : (
          <>
            <Copy className="h-4 w-4 shrink-0 text-slate-600" aria-hidden="true" />
            <span>Copiar enlace</span>
          </>
        )}
      </button>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 p-4 backdrop-blur-xs sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EBF4FD] text-[#0F6CBF]">
              <Smartphone className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 id="pwa-install-title" className="text-base font-bold text-[#1D2125]">
                Instalar {appShortName} en tu teléfono
              </h3>
              <p className="text-xs text-[#6A737B]">IPU Antonio López Fernández · App PWA</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar guía de instalación"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {browserEnv === 'in-app-webview' ? (
          <div className="mt-4 space-y-3 text-sm text-slate-700">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-950">
              <p className="font-bold">
                Abriste el enlace dentro de {inAppName || 'otra aplicación'}
              </p>
              <p className="mt-1">
                Los visores internos de mensajería bloquean la instalación de aplicaciones. Ábrelo en{' '}
                <strong>Google Chrome</strong> (Android) o <strong>Safari</strong> (iPhone) para
                instalarlo sin problemas.
              </p>
            </div>
            {renderChromeActionButtons()}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              Si no abre directo en Chrome, toca <strong>Copiar enlace</strong>, abre{' '}
              <strong>Google Chrome</strong> (o <strong>Safari</strong> en iPhone), pega el enlace y
              pulsa <strong>Instalar</strong>.
            </div>
          </div>
        ) : browserEnv === 'android-mi-or-vendor' ? (
          <div className="mt-4 space-y-3 text-sm text-slate-700">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-950">
              <p className="font-bold">Navegador del teléfono limitado para PWAs</p>
              <p className="mt-1">
                Este navegador (Xiaomi Mi Browser, Huawei u otro integrado) suele crear solo un acceso
                web básico. Con <strong>Google Chrome</strong> se instala como app completa y guarda tus
                clases sin conexión.
              </p>
            </div>
            {renderChromeActionButtons()}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              Cuando estés en Chrome, toca el botón <strong>Instalar</strong> o el menú{' '}
              <MoreVertical className="inline h-3.5 w-3.5" aria-hidden="true" /> →{' '}
              <strong>Instalar aplicación</strong>.
            </div>
          </div>
        ) : browserEnv === 'ios-safari' || browserEnv === 'ios-other' ? (
          <ol className="mt-4 space-y-3 text-sm text-slate-700">
            {browserEnv === 'ios-other' && (
              <li className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                En iPhone/iPad la instalación más fiable es desde <strong>Safari</strong>. Si no ves la
                opción aquí, copia el enlace y ábrelo en Safari.
              </li>
            )}
            <li className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#0F6CBF] text-xs font-bold text-white">
                1
              </span>
              <span>
                Toca el botón{' '}
                <strong className="inline-flex items-center gap-1">
                  Compartir <Share className="inline h-3.5 w-3.5" aria-hidden="true" />
                </strong>{' '}
                en la barra de {browserEnv === 'ios-safari' ? 'Safari' : 'tu navegador'}.
              </span>
            </li>
            <li className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#0F6CBF] text-xs font-bold text-white">
                2
              </span>
              <span>
                Desliza hacia abajo y toca <strong>Añadir a pantalla de inicio</strong>, luego
                confirma en <strong>Añadir</strong>.
              </span>
            </li>
          </ol>
        ) : browserEnv === 'android-samsung' ? (
          <ol className="mt-4 space-y-3 text-sm text-slate-700">
            <li className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#0F6CBF] text-xs font-bold text-white">
                1
              </span>
              <span>
                En <strong>Samsung Internet</strong>, toca el ícono de descarga{' '}
                <Download className="inline h-3.5 w-3.5" aria-hidden="true" /> en la barra o abre el
                menú inferior (<strong>≡</strong>).
              </span>
            </li>
            <li className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#0F6CBF] text-xs font-bold text-white">
                2
              </span>
              <span>
                Selecciona <strong>Añadir página a</strong> → <strong>Pantalla de inicio</strong> (o{' '}
                <strong>Aplicaciones</strong>).
              </span>
            </li>
          </ol>
        ) : browserEnv === 'android-firefox' ? (
          <div className="mt-4 space-y-3 text-sm text-slate-700">
            <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#0F6CBF] text-xs font-bold text-white">
                1
              </span>
              <span>
                Toca el menú{' '}
                <MoreVertical className="inline h-3.5 w-3.5" aria-hidden="true" /> de Firefox y
                selecciona <strong>Instalar</strong> (o <strong>Añadir a pantalla de inicio</strong>).
              </span>
            </div>
            {renderChromeActionButtons()}
          </div>
        ) : (
          <div className="mt-4 space-y-3 text-sm text-slate-700">
            <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#0F6CBF] text-xs font-bold text-white">
                1
              </span>
              <span>
                En <strong>Google Chrome</strong> o <strong>Edge</strong>, toca el menú{' '}
                <strong className="inline-flex items-center gap-0.5">
                  <MoreVertical className="inline h-3.5 w-3.5" aria-hidden="true" />
                </strong>{' '}
                arriba a la derecha.
              </span>
            </div>
            <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#0F6CBF] text-xs font-bold text-white">
                2
              </span>
              <span>
                Pulsa <strong>Instalar aplicación</strong> (o{' '}
                <strong>Añadir a pantalla de inicio</strong> → <strong>Instalar</strong>).
              </span>
            </div>
            <p className="text-[11px] text-slate-500 px-1">
              Nota: si descartaste el aviso automático antes, Chrome no lo muestra de nuevo por unos días,
              pero siempre puedes instalar desde los tres puntos <strong>⋮</strong>.
            </p>
          </div>
        )}

        <div className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-50/70 px-3 py-2 text-xs text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>Funciona como app independiente en tu pantalla y conserva tus clases sin conexión.</span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full min-h-[44px] rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 transition"
        >
          Entendido
        </button>
      </div>
    </div>
  );
};

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const {
    isInstallable,
    isInstalled,
    browserEnv,
    inAppName,
    canOpenInChrome,
    openInChromeUrl,
    copyAppLink,
    install,
  } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const appShortName = IS_ADMIN_ONLY ? 'Admin IPU' : 'Aula IPU';

  const handleClick = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome !== 'accepted') {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  const buttonClasses =
    variant === 'icon'
      ? 'inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#F0F2F5] text-[#1D2125] hover:bg-[#E4E6EB] active:scale-[0.96] transition shrink-0'
      : variant === 'hero'
      ? 'inline-flex min-h-[40px] sm:min-h-[42px] items-center justify-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3.5 py-2 text-xs font-bold text-white backdrop-blur-xs hover:bg-white/25 active:scale-[0.97] transition whitespace-nowrap shrink-0'
      : variant === 'primary'
      ? 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0F6CBF] px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#0B5699] active:scale-[0.98] transition whitespace-nowrap shrink-0'
      : variant === 'banner'
      ? 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#F98012] px-4 py-2 text-sm font-bold text-white hover:bg-[#E06D06] active:scale-[0.98] transition whitespace-nowrap shrink-0'
      : 'inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-[#B8DAFF] bg-[#EBF4FD] px-3.5 py-2 text-xs font-bold text-[#0F6CBF] hover:bg-[#DCEBFA] active:scale-[0.98] transition whitespace-nowrap shrink-0';

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        aria-label={`Instalar ${appShortName} en tu dispositivo`}
        title={`Instalar ${appShortName} como aplicación`}
        className={buttonClasses}
      >
        <Download className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
        {variant !== 'icon' && (
          <span>
            {variant === 'hero' || variant === 'header' ? (
              <>
                <span className="sm:hidden">Instalar</span>
                <span className="hidden sm:inline">Instalar App</span>
              </>
            ) : (
              'Instalar App'
            )}
          </span>
        )}
      </button>

      <PWAInstallGuideModal
        open={showGuide}
        onClose={() => setShowGuide(false)}
        appShortName={appShortName}
        browserEnv={browserEnv}
        inAppName={inAppName}
        canOpenInChrome={canOpenInChrome}
        openInChromeUrl={openInChromeUrl}
        onCopyLink={copyAppLink}
      />
    </>
  );
};

interface PWAInstallBannerProps {
  compact?: boolean;
}

export const PWAInstallBanner: React.FC<PWAInstallBannerProps> = ({ compact = false }) => {
  const {
    isInstallable,
    isInstalled,
    isAndroid,
    isIOS,
    browserEnv,
    inAppName,
    canOpenInChrome,
    openInChromeUrl,
    bannerDismissed,
    dismissBanner,
    copyAppLink,
    install,
  } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  if (isInstalled || bannerDismissed) {
    return null;
  }

  // Only surface the prominent banner if native prompt is ready or the user is on a mobile device
  if (!isInstallable && !isAndroid && !isIOS) {
    return null;
  }

  const appShortName = IS_ADMIN_ONLY ? 'Admin IPU' : 'Aula IPU';
  const isBlockedEnv = browserEnv === 'in-app-webview' || browserEnv === 'android-mi-or-vendor';

  const handlePrimaryAction = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome !== 'accepted') {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  const handleCopy = async () => {
    const ok = await copyAppLink();
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    }
  };

  const title =
    browserEnv === 'in-app-webview'
      ? `Abre en Chrome o Safari para instalar ${appShortName}`
      : browserEnv === 'android-mi-or-vendor'
      ? `Usa Chrome para instalar ${appShortName} completa`
      : isInstallable
      ? `Instala ${appShortName} en tu dispositivo (1 toque)`
      : `Instala ${appShortName} como aplicación`;

  const description =
    browserEnv === 'in-app-webview'
      ? `Están viendo esta web desde ${inAppName || 'una app externa'}, donde Android bloquea la instalación. Ábrela en Chrome para instalarla en tu pantalla de inicio.`
      : browserEnv === 'android-mi-or-vendor'
      ? 'Este navegador integrado no instala aplicaciones web completas. Abre el enlace en Google Chrome para tener acceso directo y clases sin conexión.'
      : isInstallable
      ? 'Acceso directo desde tu pantalla de inicio, apertura rápida y clases guardadas para estudiar sin conexión.'
      : isIOS
      ? 'Añádela a tu pantalla de inicio desde Safari en 2 pasos para abrirla como aplicación y conservar tus clases offline.'
      : 'Instálala en 2 pasos desde el menú del navegador para entrar rápido y conservar tus clases sin conexión.';

  return (
    <>
      <section
        aria-label={`Instalar ${appShortName}`}
        className={`rounded-2xl border ${
          isBlockedEnv
            ? 'border-amber-200 bg-amber-50/85'
            : 'border-[#B8DAFF] bg-gradient-to-r from-[#EBF4FD] via-white to-[#FFF8F0]'
        } ${compact ? 'mb-4 p-4' : 'p-4 sm:p-5'}`}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                isBlockedEnv ? 'bg-amber-100 text-amber-800' : 'bg-[#0F6CBF] text-white'
              }`}
            >
              <Smartphone className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p
                className={`text-sm font-bold leading-snug ${
                  isBlockedEnv ? 'text-amber-950' : 'text-[#1D2125]'
                }`}
              >
                {title}
              </p>
              <p
                className={`mt-1 text-xs leading-relaxed ${
                  isBlockedEnv ? 'text-amber-900' : 'text-[#495057]'
                }`}
              >
                {description}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 sm:pl-3">
            {isBlockedEnv && canOpenInChrome && openInChromeUrl ? (
              <>
                <a
                  href={openInChromeUrl}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#0F6CBF] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#0B5699] active:scale-[0.98] whitespace-nowrap"
                >
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Abrir en Chrome</span>
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-xs font-semibold text-amber-950 transition hover:bg-amber-100 whitespace-nowrap"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      <span className="text-emerald-700">¡Copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copiar enlace</span>
                    </>
                  )}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void handlePrimaryAction()}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#0F6CBF] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#0B5699] active:scale-[0.98] whitespace-nowrap"
              >
                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{isInstallable ? 'Instalar ahora' : 'Ver cómo instalar'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={dismissBanner}
              aria-label="Ocultar aviso de instalación"
              className="inline-flex min-h-[40px] items-center justify-center rounded-xl px-2.5 py-2 text-xs font-medium text-slate-500 transition hover:bg-slate-200/60 hover:text-slate-800 whitespace-nowrap"
            >
              Ahora no
            </button>
          </div>
        </div>
      </section>

      <PWAInstallGuideModal
        open={showGuide}
        onClose={() => setShowGuide(false)}
        appShortName={appShortName}
        browserEnv={browserEnv}
        inAppName={inAppName}
        canOpenInChrome={canOpenInChrome}
        openInChromeUrl={openInChromeUrl}
        onCopyLink={copyAppLink}
      />
    </>
  );
};
