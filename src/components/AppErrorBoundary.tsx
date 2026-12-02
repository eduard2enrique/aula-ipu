import React from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import { repairCachesAndReload } from '../utils/appUpdater';
import { APP_VERSION } from '../data/cybersecurityCourse';

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  AppErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Error inesperado al renderizar la aplicación.',
    };
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8F9FA] p-5">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900">
                Se detectó un problema al cargar la pantalla
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Esto puede ocurrir si quedó un archivo antiguo en caché tras una actualización. Puedes reparar la caché de forma segura sin borrar tus notas guardadas.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => void repairCachesAndReload(APP_VERSION)}
              className="inline-flex flex-1 min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#0F6CBF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B5699]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Reparar caché y recargar</span>
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Reintentar
            </button>
          </div>
        </div>
      </div>
    );
  }
}
