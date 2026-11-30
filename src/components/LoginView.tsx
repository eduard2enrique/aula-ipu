import React, { useEffect, useState } from 'react';
import {
  Shield,
  LogIn,
  Loader2,
  BookOpen,
  UserCheck,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import {
  APP_VERSION,
  GROUP_DEFAULT_PASSWORDS,
  INSTITUTION_NAME,
  PROFESSOR_NAME,
  STUDENT_GROUPS,
} from '../data/cybersecurityCourse';
import {
  authenticateStudentGroupWithSheets,
  loginWithSheets,
  verifyLocalProfessorPassword,
} from '../services/appsScriptApi';
import type { UserSession } from '../types/moodle';
import { PWAInstallButton } from './PWAInstallButton';
import { ProfessorLogo } from './ProfessorLogo';

interface LoginViewProps {
  onLoginSuccess: (user: UserSession) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ onLoginSuccess }) => {
  const [mode, setMode] = useState<'estudiante' | 'profesor'>('estudiante');
  const [nombreEstudiante, setNombreEstudiante] = useState('');
  const [grupo, setGrupo] = useState<string>(STUDENT_GROUPS[0]);
  const [usuarioProf, setUsuarioProf] = useState('profesor');
  const [clave, setClave] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setTimeout(() => {
      setCooldownSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [cooldownSeconds]);

  const registerFailure = (message: string) => {
    const nextCount = failedAttempts + 1;
    setFailedAttempts(nextCount);
    if (nextCount >= 5) {
      setCooldownSeconds(15);
      setFailedAttempts(0);
      setError('Demasiados intentos fallidos. Espera 15 segundos para volver a intentar.');
    } else {
      setError(message);
    }
  };

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    setUpdateMsg(null);
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          await reg.update();
        }
      }
      setUpdateMsg('Buscando la versión más reciente...');
      window.setTimeout(() => {
        window.location.reload();
      }, 450);
    } catch {
      window.location.reload();
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cooldownSeconds > 0) return;
    setError(null);

    if (mode === 'profesor') {
      if (!usuarioProf.trim() || !clave.trim()) {
        setError('Escribe tu usuario y contraseña docente.');
        return;
      }
      setLoading(true);
      try {
        const session = await loginWithSheets(usuarioProf, clave);
        setFailedAttempts(0);
        onLoginSuccess(session);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'No se pudo conectar con Google Sheets.';
        const normalized = msg
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();
        const sheetUninitialized =
          normalized.includes('no existe') ||
          normalized.includes('failed to fetch') ||
          normalized.includes('network') ||
          normalized.includes('aborted');

        if (
          sheetUninitialized &&
          usuarioProf.trim().toLowerCase() === 'profesor' &&
          (await verifyLocalProfessorPassword(clave))
        ) {
          setFailedAttempts(0);
          onLoginSuccess({
            id: 1,
            nombre: 'Eduardo Sanamé Durán',
            usuario: 'profesor',
            rol: 'profesor',
            source: 'local',
          });
          return;
        }

        if (normalized.includes('no existe')) {
          registerFailure(
            'Tu hoja de Google aún no tiene la pestaña "usuarios". Usa tu contraseña docente actual.'
          );
        } else {
          registerFailure(msg);
        }
      } finally {
        setLoading(false);
      }
      return;
    }

    // Modo Estudiante: Grupo (12mo 1 - 12mo 4) + Contraseña
    if (!clave.trim()) {
      setError('Escribe la contraseña de tu grupo para entrar.');
      return;
    }

    const displayName = nombreEstudiante.trim() || `Estudiante (${grupo})`;
    setLoading(true);

    try {
      let serverReason =
        'No se pudo contactar con el servidor de Google Sheets en este momento.';
      try {
        const session = await authenticateStudentGroupWithSheets(
          grupo,
          clave,
          nombreEstudiante
        );
        setFailedAttempts(0);
        onLoginSuccess(session);
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        const normalized = msg
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();
        if (normalized.includes('incorrect') || normalized.includes('no existe')) {
          serverReason =
            'El servidor respondió, pero este grupo aún no coincide en Google Sheets (ejecuta configurarDefinitivoIPU en Apps Script y publica una nueva versión, o revisa la contraseña).';
        } else if (msg) {
          serverReason = `Sin conexión verificada con Google Sheets (${msg}).`;
        }
      }

      const expected = GROUP_DEFAULT_PASSWORDS[grupo];
      if (clave.trim().toLowerCase() === expected) {
        setFailedAttempts(0);
        onLoginSuccess({
          id: `grp-${grupo.replace(/\s+/g, '').toLowerCase()}`,
          nombre: displayName,
          usuario: grupo,
          rol: 'estudiante',
          grupo,
          source: 'local',
          authNote: serverReason,
        });
        return;
      }

      registerFailure(
        `Contraseña incorrecta para ${grupo}. Verifica la clave que te dio el profesor.`
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      {/* Top Institutional Bar */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#1E3A8A] text-white">
              <Shield className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="truncate font-display text-base font-bold text-slate-900 sm:text-lg">
              {INSTITUTION_NAME}
            </span>
          </div>
          <PWAInstallButton variant="primary" />
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-8 sm:px-6 lg:py-10">
        <div className="grid w-full grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
          {/* Left Institutional Summary */}
          <section className="lg:col-span-7 space-y-5">
            <p className="text-xs font-semibold tracking-wide text-[#1E3A8A]">
              ENTORNO VIRTUAL DE APRENDIZAJE · SIMULADOR MOODLE
            </p>
            <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl text-balance">
              Aula Virtual del {INSTITUTION_NAME}
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-slate-600">
              Selecciona tu grupo (<strong>12mo 1 al 12mo 4</strong>) e ingresa con la contraseña
              entregada por el <strong>{PROFESSOR_NAME}</strong> para cursar{' '}
              <strong>Ciberseguridad</strong>, descargar guías en PDF y entregar tus actividades
              desde el teléfono.
            </p>

            <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2 max-w-xl">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <BookOpen className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
                  <span>Curso y Materiales PDF</span>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  Ciberseguridad · Clases interactivas, guías PDF, cuestionarios y laboratorio
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <UserCheck className="h-4 w-4 text-amber-600" aria-hidden="true" />
                  <span>Instalable en el móvil</span>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  Toca <strong>Instalar</strong> arriba para abrirla como aplicación desde tu pantalla
                </p>
              </div>
            </div>
          </section>

          {/* Right Login Card */}
          <section className="lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
              {/* Role Switcher */}
              <div className="grid grid-cols-2 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('estudiante');
                    setClave('');
                    setError(null);
                  }}
                  className={`min-h-[40px] rounded-md text-xs font-semibold transition ${
                    mode === 'estudiante'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Soy Estudiante
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('profesor');
                    setClave('');
                    setError(null);
                  }}
                  className={`min-h-[40px] rounded-md text-xs font-semibold transition ${
                    mode === 'profesor'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Soy Profesor
                </button>
              </div>

              <h2 className="mt-5 font-display text-xl font-bold text-slate-900">
                {mode === 'estudiante' ? 'Acceso por Grupo (12mo)' : 'Acceso Docente'}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {mode === 'estudiante'
                  ? 'Elige tu grupo y escribe la contraseña de la clase'
                  : 'Autenticación protegida con tu hoja de Google Sheets'}
              </p>

              <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                {mode === 'estudiante' ? (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">Grupo</label>
                      <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {STUDENT_GROUPS.map((g) => (
                          <button
                            key={g}
                            type="button"
                            onClick={() => {
                              setGrupo(g);
                              setError(null);
                            }}
                            className={`min-h-[42px] rounded-lg border px-2 py-2 text-xs font-semibold transition ${
                              grupo === g
                                ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white'
                                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {g}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="login-clave"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Contraseña del grupo ({grupo})
                      </label>
                      <input
                        id="login-clave"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={clave}
                        onChange={(e) => setClave(e.target.value)}
                        placeholder={`Ej. ${GROUP_DEFAULT_PASSWORDS[grupo]}`}
                        className="mt-1.5 w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-hidden"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="login-nombre"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Tu nombre y apellido (para tareas y foro)
                      </label>
                      <input
                        id="login-nombre"
                        type="text"
                        value={nombreEstudiante}
                        onChange={(e) => setNombreEstudiante(e.target.value)}
                        placeholder="Ej. Laura Martínez"
                        className="mt-1.5 w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-hidden"
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label
                        htmlFor="login-usuario"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Usuario docente
                      </label>
                      <input
                        id="login-usuario"
                        type="text"
                        autoComplete="username"
                        value={usuarioProf}
                        onChange={(e) => setUsuarioProf(e.target.value)}
                        placeholder="profesor"
                        className="mt-1.5 w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-hidden"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="login-clave-prof"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Contraseña docente
                      </label>
                      <input
                        id="login-clave-prof"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={clave}
                        onChange={(e) => setClave(e.target.value)}
                        placeholder="Contraseña de tu Google Sheet"
                        className="mt-1.5 w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-hidden"
                      />
                    </div>
                  </>
                )}

                <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 select-none">
                  <input
                    type="checkbox"
                    checked={showPassword}
                    onChange={(e) => setShowPassword(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 accent-[#1E3A8A]"
                  />
                  <span>Ver contraseña</span>
                </label>

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || cooldownSeconds > 0}
                  className="flex w-full min-h-[46px] items-center justify-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1E40AF] active:scale-[0.99] disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Verificando acceso...</span>
                    </>
                  ) : cooldownSeconds > 0 ? (
                    <span className="tabular-nums">Espera {cooldownSeconds}s...</span>
                  ) : (
                    <>
                      <LogIn className="h-4 w-4" aria-hidden="true" />
                      <span>Entrar al Aula Virtual</span>
                    </>
                  )}
                </button>
              </form>

              <div className="mt-5 border-t border-slate-200 pt-4 text-xs text-slate-500">
                {mode === 'estudiante' ? (
                  <p>
                    Solicita la clave de tu grupo (12mo 1 a 12mo 4) directamente al docente titular.
                  </p>
                ) : (
                  <p>
                    Acceso exclusivo para el docente titular ({PROFESSOR_NAME}). Puedes cambiar tu
                    contraseña dentro de <strong>Panel Docente</strong>.
                  </p>
                )}
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Initial Screen Footer: Professor Logo + Check for Updates */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <ProfessorLogo compact />

          <div className="flex flex-wrap items-center gap-3 text-xs">
            {updateMsg && <span className="text-[#1E3A8A] font-medium">{updateMsg}</span>}
            <span className="font-mono text-slate-400">{APP_VERSION}</span>
            <button
              type="button"
              onClick={() => void handleCheckUpdate()}
              disabled={checkingUpdate}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-100"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${checkingUpdate ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Buscar actualización</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
