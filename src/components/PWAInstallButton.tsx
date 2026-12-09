import React, { useState } from 'react';
import { Download, Share, MoreVertical, X, Smartphone, CheckCircle2 } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'primary' | 'header' | 'banner' | 'icon';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  const buttonClasses =
    variant === 'icon'
      ? 'inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#F0F2F5] text-[#1D2125] hover:bg-[#E4E6EB] active:scale-[0.96] transition shrink-0'
      : variant === 'primary'
      ? 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#0F6CBF] px-4 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-[#0B5699] active:scale-[0.98] transition whitespace-nowrap shrink-0'
      : variant === 'banner'
      ? 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#F98012] px-4 py-2 text-sm font-medium text-white hover:bg-[#E06D06] active:scale-[0.98] transition whitespace-nowrap shrink-0'
      : 'inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#B8DAFF] bg-[#EBF4FD] px-3.5 py-2 text-xs font-semibold text-[#0F6CBF] hover:bg-[#DCEBFA] active:scale-[0.98] transition whitespace-nowrap shrink-0';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label="Instalar aplicación"
        title="Instalar aplicación en tu dispositivo"
        className={buttonClasses}
      >
        <Download className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
        {variant !== 'icon' && <span>Instalar</span>}
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-4 backdrop-blur-xs sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EBF4FD] text-[#0F6CBF]">
                  <Smartphone className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 id="pwa-install-title" className="text-base font-bold text-[#1D2125]">
                    Instalar Aula Virtual en tu teléfono
                  </h3>
                  <p className="text-xs text-[#6A737B]">IPU Antonio López Fernández · App PWA</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Cerrar guía de instalación"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-5 space-y-3 text-sm text-slate-700">
                <li className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#0F6CBF] text-xs font-bold text-white">
                    1
                  </span>
                  <span>
                    Abre esta página en <strong>Safari</strong> y toca el botón{' '}
                    <strong className="inline-flex items-center gap-1">
                      Compartir <Share className="inline h-3.5 w-3.5" />
                    </strong>{' '}
                    en la barra inferior.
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
            ) : (
              <div className="mt-5 space-y-3 text-sm text-slate-700">
                <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#0F6CBF] text-xs font-bold text-white">
                    1
                  </span>
                  <span>
                    Abre el enlace en <strong>Google Chrome</strong> o <strong>Edge</strong> desde tu
                    teléfono (fuera de vistas previas integradas).
                  </span>
                </div>
                <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#0F6CBF] text-xs font-bold text-white">
                    2
                  </span>
                  <span>
                    Si no aparece el aviso automático, toca el menú{' '}
                    <strong className="inline-flex items-center gap-0.5">
                      <MoreVertical className="inline h-3.5 w-3.5" />
                    </strong>{' '}
                    arriba a la derecha y selecciona <strong>Instalar aplicación</strong> o{' '}
                    <strong>Añadir a pantalla de inicio</strong>.
                  </span>
                </div>
                <div className="flex items-center gap-2 pt-1 text-xs text-emerald-700">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Una vez instalada funciona como aplicación nativa y guarda clases sin conexión.</span>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full min-h-[44px] rounded-lg bg-slate-900 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
};
