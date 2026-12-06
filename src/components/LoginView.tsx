import React, { useEffect, useRef, useState } from 'react';
import {
  Shield,
  ShieldAlert,
  LogIn,
  Loader2,
  BookOpen,
  UserCheck,
  AlertCircle,
  RefreshCw,
  GraduationCap,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import {
  APP_VERSION,
  GRADE_LEVELS,
  INSTITUTION_NAME,
  PROFESSOR_NAME,
  STUDENT_GROUPS,
  TEAM_MAX_MEMBERS,
  TEAM_MIN_MEMBERS,
  TEAM_STANDARD_MEMBERS,
  parseAndValidateTeamRoster,
} from '../data/cybersecurityCourse';
import {
  ServerClosedError,
  authenticateProfessorWithGoogle,
  authenticateStudentGroupWithSheets,
  fetchServerStatus,
  getLocalServerClosedFlag,
  loginWithSheets,
  registerTeamSessionInSheets,
  resetLocalTeamLock,
  setLocalGroupPassword,
  setLocalProfessorPassword,
  verifyLocalGroupPassword,
  verifyLocalProfessorPassword,
  verifyOrLockLocalTeamRoster,
} from '../services/appsScriptApi';
import { useAuth } from '../context/AuthContext';
import type { GradeLevelId, UserSession } from '../types/moodle';
import { PWAInstallButton } from './PWAInstallButton';
import { ProfessorLogo } from './ProfessorLogo';
import { ModernSelect } from './ModernSelect';
import schoolHeroCover from '../assets/images/ipu_school_cover_1796249442790.jpg';
import { ALLOW_ADMIN_UI, IS_ADMIN_ONLY, IS_STUDENT_ONLY } from '../config/appMode';
import {
  checkUpdateSilently,
  consumeJustUpdatedBanner,
  performSafeUpdateCheck,
  type UpdateCheckResult,
} from '../utils/appUpdater';

interface LoginViewProps {
  onLoginSuccess: (user: UserSession) => void;
}

const TEAM_OPTIONS = [
  'Equipo 1',
  'Equipo 2',
  'Equipo 3',
  'Equipo 4',
  'Equipo 5',
  'Equipo 6',
  'Equipo 7',
  'Equipo 8',
] as const;

export const LoginView: React.FC<LoginViewProps> = ({ onLoginSuccess }) => {
  const [mode, setMode] = useState<'estudiante' | 'profesor'>(() => {
    if (IS_STUDENT_ONLY) return 'estudiante';
    if (IS_ADMIN_ONLY) return 'profesor';
    try {
      const sp = new URLSearchParams(window.location.search);
      return sp.get('docente') === '1' || sp.get('modo') === 'docente'
        ? 'profesor'
        : 'estudiante';
    } catch {
      return 'estudiante';
    }
  });
  const [gradeLevel, setGradeLevel] = useState<GradeLevelId>('12mo');
  const [grupo, setGrupo] = useState<string>(STUDENT_GROUPS[0]);
  const [equipo, setEquipo] = useState<string>(TEAM_OPTIONS[0]);
  const [jefeEquipo, setJefeEquipo] = useState('');
  const [integrantes, setIntegrantes] = useState('');
  const [usuarioProf, setUsuarioProf] = useState('');
  const [clave, setClave] = useState('');
  const usuarioProfRef = useRef<HTMLInputElement | null>(null);
  const claveProfRef = useRef<HTMLInputElement | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { signInWithGoogle } = useAuth();
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);
  const [updateTone, setUpdateTone] = useState<'info' | 'success' | 'warn' | 'error'>('info');
  const [updateAvailableVer, setUpdateAvailableVer] = useState<string | null>(null);
  const [showForceReload, setShowForceReload] = useState(false);
  const [adminTapCount, setAdminTapCount] = useState(0);
  const [coverImgError, setCoverImgError] = useState(false);
  const [serverClosedForStudents, setServerClosedForStudents] = useState<boolean>(() =>
    getLocalServerClosedFlag()
  );
  const [checkingServerStatus, setCheckingServerStatus] = useState(false);

  const refreshServerAvailability = async () => {
    setCheckingServerStatus(true);
    try {
      const status = await fetchServerStatus();
      if (status.ok) {
        setServerClosedForStudents(status.servidorActivo === false);
      } else {
        setServerClosedForStudents(getLocalServerClosedFlag());
      }
    } finally {
      setCheckingServerStatus(false);
    }
  };

  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('_r') || url.searchParams.has('_rec')) {
        url.searchParams.delete('_r');
        url.searchParams.delete('_rec');
        window.history.replaceState({}, '', url.toString());
      }
    } catch {
      // Ignore URL cleanup errors
    }

    const updatedVer = consumeJustUpdatedBanner();
    if (updatedVer) {
      setUpdateMsg(`App actualizada correctamente a ${updatedVer}.`);
      setUpdateTone('success');
    }

    void refreshServerAvailability();

    void checkUpdateSilently().then((res) => {
      if (res.hasUpdate) {
        setUpdateAvailableVer(res.remoteVersion || 'nueva');
        if (!updatedVer) {
          setUpdateMsg(`Nueva versión disponible (${res.remoteVersion || 'reciente'}).`);
          setUpdateTone('warn');
        }
      }
    });
  }, []);

  useEffect(() => {
    if (adminTapCount === 0) return;
    const t = window.setTimeout(() => setAdminTapCount(0), 2500);
    return () => window.clearTimeout(t);
  }, [adminTapCount]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setTimeout(() => {
      setCooldownSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [cooldownSeconds]);

  const handleCamouflagedAdminTap = () => {
    if (!ALLOW_ADMIN_UI || IS_ADMIN_ONLY) return;
    const next = adminTapCount + 1;
    if (next >= 4) {
      setAdminTapCount(0);
      setMode((prev) => (prev === 'estudiante' ? 'profesor' : 'estudiante'));
      setClave('');
      setError(null);
    } else {
      setAdminTapCount(next);
    }
  };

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

  const handleCheckUpdate = async (forceReload = false) => {
    setCheckingUpdate(true);
    setShowForceReload(false);
    setUpdateTone('info');
    setUpdateMsg(
      forceReload
        ? 'Verificando descarga limpia con el servidor...'
        : 'Comprobando versión en el servidor...'
    );

    try {
      const res: UpdateCheckResult = await performSafeUpdateCheck({ forceReload });
      setUpdateMsg(res.message);
      if (res.status === 'up-to-date') {
        setUpdateTone('success');
        setUpdateAvailableVer(null);
        setShowForceReload(true);
      } else if (res.status === 'offline' || res.status === 'error') {
        setUpdateTone('error');
      } else if (res.status === 'updated') {
        setUpdateTone('info');
      }
    } catch {
      setUpdateTone('error');
      setUpdateMsg('No se pudo verificar la actualización; intenta nuevamente.');
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleProfessorGoogleLogin = async () => {
    if (IS_STUDENT_ONLY || cooldownSeconds > 0) return;
    setError(null);
    setGoogleLoading(true);
    try {
      const { token } = await signInWithGoogle();
      const session = await authenticateProfessorWithGoogle(token);
      setFailedAttempts(0);
      onLoginSuccess(session);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo verificar tu cuenta de Google. Usa tu usuario del aula abajo.';
      setError(msg);
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cooldownSeconds > 0) return;
    setError(null);

    if (mode === 'profesor' && ALLOW_ADMIN_UI) {
      const loginUser = (usuarioProf || usuarioProfRef.current?.value || '').trim();
      const loginClave = (clave || claveProfRef.current?.value || '').trim();
      if (!loginUser || !loginClave) {
        setError('Escribe tu usuario y contraseña.');
        return;
      }
      setLoading(true);
      try {
        const session = await loginWithSheets(loginUser, loginClave);
        await setLocalProfessorPassword(loginClave);
        setFailedAttempts(0);
        onLoginSuccess(session);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'No se pudo conectar con el servidor del aula.';
        const normalized = msg
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();
        const serverUnreachable =
          normalized.includes('failed to fetch') ||
          normalized.includes('network') ||
          normalized.includes('aborted') ||
          normalized.includes('temporalmente');

        if (serverUnreachable && (await verifyLocalProfessorPassword(loginClave))) {
          setFailedAttempts(0);
          onLoginSuccess({
            id: 1,
            nombre: PROFESSOR_NAME,
            usuario: loginUser,
            rol: 'profesor',
            source: 'local',
          });
          return;
        }

        registerFailure(msg);
      } finally {
        setLoading(false);
      }
      return;
    }

    // Modo Estudiante: Grado (12mo activo) + Grupo + Equipo + Jefe (#1) + Integrantes (4-6 total)
    if (serverClosedForStudents || getLocalServerClosedFlag()) {
      setServerClosedForStudents(true);
      setError(
        'El profesor desconectó esta Aula Virtual del servidor. No se permiten inicios de sesión ni envíos.'
      );
      return;
    }

    if (gradeLevel !== '12mo') {
      setError(
        `Los cursos de ${gradeLevel} grado aún están vacíos para próximas etapas. Selecciona 12mo grado.`
      );
      return;
    }

    if (!clave.trim()) {
      setError('Escribe la contraseña de tu grupo para entrar.');
      return;
    }

    const parsedRoster = parseAndValidateTeamRoster(jefeEquipo, integrantes);
    if (!parsedRoster.ok) {
      setError(parsedRoster.error || 'Revisa los datos del Jefe de Equipo e integrantes.');
      return;
    }

    const displayName = `${parsedRoster.jefe} (${grupo} · ${equipo})`;
    setLoading(true);

    try {
      let serverReason =
        'No se pudo contactar con el servidor del Aula Virtual en este momento.';
      let serverRejectedCredentials = false;
      try {
        const session = await authenticateStudentGroupWithSheets(
          grupo,
          clave,
          `${parsedRoster.jefe} · ${equipo}`
        );
        await setLocalGroupPassword(grupo, clave);

        const regRes = await registerTeamSessionInSheets({
          token: session.token,
          grupo,
          equipo,
          jefeEquipo: parsedRoster.jefe,
          integrantes: parsedRoster.formattedIntegrantes,
        });

        if (regRes.registroBloqueado || (regRes.ok === false && !regRes.unsupportedAction && regRes.error)) {
          registerFailure(
            regRes.error ||
              `Registro bloqueado para ${grupo} · ${equipo}. Solo el profesor puede reiniciar un registro vigente.`
          );
          return;
        }

        if (regRes.ok && regRes.continuandoProgreso === false) {
          resetLocalTeamLock(grupo, equipo);
        }

        const localLock = verifyOrLockLocalTeamRoster({
          grupo,
          equipo,
          jefeEquipo: parsedRoster.jefe,
          integrantes: parsedRoster.formattedIntegrantes,
          fechaLimite: regRes.fechaLimite || session.fechaLimite,
        });

        if (!localLock.ok && !regRes.ok) {
          registerFailure(
            localLock.error ||
              `Registro bloqueado para ${grupo} · ${equipo}. Solo el profesor puede reiniciarlo.`
          );
          return;
        }

        setFailedAttempts(0);
        onLoginSuccess({
          ...session,
          nombre: displayName,
          grupo,
          equipo,
          jefeEquipo: parsedRoster.jefe,
          integrantes: parsedRoster.formattedIntegrantes,
          continuingProgress:
            regRes.continuandoProgreso ?? localLock.continuandoProgreso ?? false,
          fechaLimite: regRes.fechaLimite || localLock.fechaLimite || session.fechaLimite,
        });
        return;
      } catch (err) {
        if (err instanceof ServerClosedError) {
          setServerClosedForStudents(true);
          registerFailure(err.message);
          return;
        }
        const msg = err instanceof Error ? err.message : '';
        const normalized = msg
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();
        if (normalized.includes('incorrect')) {
          serverRejectedCredentials = true;
        } else if (msg) {
          serverReason = `Sin conexión verificada con el servidor (${msg}).`;
        }
      }

      if (getLocalServerClosedFlag()) {
        setServerClosedForStudents(true);
        registerFailure(
          'Esta Aula Virtual fue desconectada del servidor por el docente. Ningún dispositivo puede iniciar sesión o enviar trabajos.'
        );
        return;
      }

      if (!serverRejectedCredentials && (await verifyLocalGroupPassword(grupo, clave))) {
        const localLock = verifyOrLockLocalTeamRoster({
          grupo,
          equipo,
          jefeEquipo: parsedRoster.jefe,
          integrantes: parsedRoster.formattedIntegrantes,
        });
        if (!localLock.ok) {
          registerFailure(
            localLock.error ||
              `Registro bloqueado para ${grupo} · ${equipo}. Solo el profesor puede reiniciar un registro vigente.`
          );
          return;
        }

        setFailedAttempts(0);
        onLoginSuccess({
          id: `grp-${grupo.replace(/\s+/g, '').toLowerCase()}`,
          nombre: displayName,
          usuario: grupo,
          rol: 'estudiante',
          grupo,
          equipo,
          jefeEquipo: parsedRoster.jefe,
          integrantes: parsedRoster.formattedIntegrantes,
          continuingProgress: localLock.continuandoProgreso,
          fechaLimite: localLock.fechaLimite,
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

  const selectedGradeInfo = GRADE_LEVELS.find((g) => g.id === gradeLevel) || GRADE_LEVELS[0];
  const isGradeActive = mode === 'profesor' || (selectedGradeInfo.active && !serverClosedForStudents);
  const liveRosterPreview = parseAndValidateTeamRoster(jefeEquipo, integrantes);

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-col">
      {/* Top Institutional Moodle Bar */}
      <div className="h-1.5 w-full bg-[#F98012]" />
      <header className="border-b border-[#DEE2E6] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0 select-none">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F98012] text-white shadow-xs">
              <GraduationCap className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="block truncate font-display text-base font-bold text-[#1D2125] sm:text-lg">
                {INSTITUTION_NAME}
              </span>
              <span className="hidden sm:block text-[11px] font-medium text-[#6A737B]">
                {IS_ADMIN_ONLY
                  ? 'Consola Administrativa · Gestión Docente'
                  : 'Plataforma Moodle · Aula Virtual'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="primary" />
            {ALLOW_ADMIN_UI && !IS_ADMIN_ONLY && (
              <button
                type="button"
                aria-label="Opciones"
                onClick={handleCamouflagedAdminTap}
                className={`flex h-9 w-9 items-center justify-center rounded-lg border transition ${
                  mode === 'profesor'
                    ? 'border-[#CED4DA] bg-[#F1F3F5] text-[#495057]'
                    : 'border-transparent bg-transparent text-[#ADB5BD] hover:bg-[#F8F9FA] hover:text-[#6A737B]'
                }`}
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex flex-1 flex-col">
        {/* Full-Width Modern Teleformación Campus Hero Cover */}
        <section
          aria-label="Portada institucional"
          className="relative w-full overflow-hidden border-b border-[#DEE2E6] bg-[#08172C]"
        >
          {!coverImgError ? (
            <img
              src={schoolHeroCover}
              alt={`Fachada real del ${INSTITUTION_NAME}`}
              referrerPolicy="no-referrer"
              onError={() => setCoverImgError(true)}
              className="absolute inset-0 h-full w-full object-cover object-center sm:object-[center_30%]"
            />
          ) : (
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-br from-[#0B1F3A] via-[#133A6E] to-[#1D4E89]"
            />
          )}

          {/* Measured directional scrim: strong contrast behind left copy, transparent enough on right for real IPU sign */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#071529]/95 via-[#0A203E]/78 to-[#0A203E]/15"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#061224]/88 via-transparent to-[#071529]/25"
          />

          <div className="relative z-10 mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-11 lg:py-14">
            <div className="max-w-2xl">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#FFB870]">
                {IS_ADMIN_ONLY
                  ? 'Consola de Administración · Aula Virtual IPU'
                  : 'Plataforma de Teleformación · Moodle IPU'}
              </p>
              <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-white sm:text-4xl lg:text-[2.5rem] lg:leading-[1.12] text-balance">
                {IS_ADMIN_ONLY
                  ? `Gestión Docente del ${INSTITUTION_NAME}`
                  : `Aula Virtual del ${INSTITUTION_NAME}`}
              </h1>
              <p className="mt-3 max-w-xl text-xs leading-relaxed text-slate-100/95 sm:text-sm">
                {IS_ADMIN_ONLY ? (
                  <>
                    Panel privado de administración para el <strong>{PROFESSOR_NAME}</strong>.
                    Controla la apertura del aula estudiantil, contraseñas de grupos, contenidos,
                    calificaciones y proyectos finales sobre la misma base de datos compartida.
                  </>
                ) : (
                  <>
                    Entorno digital de aprendizaje dirigido por el <strong>{PROFESSOR_NAME}</strong>.
                    Accede a clases interactivas, guías PDF, cuestionarios evaluativos y gestión de
                    proyectos por equipo.
                  </>
                )}
              </p>

              {/* Quiet architectural metrics along top hairline rule */}
              <div className="mt-6 grid grid-cols-3 gap-4 border-t border-white/15 pt-4 max-w-xl">
                {IS_ADMIN_ONLY ? (
                  <>
                    <div>
                      <p className="font-display text-sm font-bold text-white sm:text-base">
                        Control Total
                      </p>
                      <p className="text-[11px] text-slate-300">Cierre y claves grupales</p>
                    </div>
                    <div>
                      <p className="font-display text-sm font-bold text-white sm:text-base">
                        Rúbrica /100
                      </p>
                      <p className="text-[11px] text-slate-300">Entregas y Proyecto Final</p>
                    </div>
                    <div>
                      <p className="font-display text-sm font-bold text-white sm:text-base">
                        BD Compartida
                      </p>
                      <p className="text-[11px] text-slate-300">Sincronizado con alumnos</p>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <p className="font-display text-sm font-bold text-white sm:text-base">
                        6 Clases
                      </p>
                      <p className="text-[11px] text-slate-300">Curso Ciberseguridad</p>
                    </div>
                    <div>
                      <p className="font-display text-sm font-bold text-white sm:text-base">
                        Evaluación Real
                      </p>
                      <p className="text-[11px] text-slate-300">Quizzes, Tareas y Foro</p>
                    </div>
                    <div>
                      <p className="font-display text-sm font-bold text-white sm:text-base">
                        Modo Offline
                      </p>
                      <p className="text-[11px] text-slate-300">Sincronización segura</p>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Workspace: Overview + Access Card */}
        <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:py-9">
          <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
            {/* Left Overview Card */}
            <section className="order-2 lg:order-1 lg:col-span-6 space-y-5">
              {IS_ADMIN_ONLY ? (
                <div className="rounded-2xl border border-[#DEE2E6] bg-white p-5 sm:p-6 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F6CBF]">
                        Estado del Sistema Compartido
                      </p>
                      <h2 className="mt-1 font-display text-lg font-bold text-[#1D2125] sm:text-xl">
                        Centro de dirección docente
                      </h2>
                    </div>
                    <button
                      type="button"
                      disabled={checkingServerStatus}
                      onClick={() => void refreshServerAvailability()}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#CED4DA] bg-[#F8F9FA] px-3 py-1.5 text-xs font-semibold text-[#1D2125] hover:bg-[#E9ECEF] disabled:opacity-60"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${checkingServerStatus ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>Comprobar estado</span>
                    </button>
                  </div>

                  <div
                    className={`rounded-xl border p-4 text-xs leading-relaxed ${
                      serverClosedForStudents
                        ? 'border-red-200 bg-red-50/80 text-red-950'
                        : 'border-emerald-200 bg-emerald-50/80 text-emerald-950'
                    }`}
                  >
                    <p className="font-bold">
                      {serverClosedForStudents
                        ? 'Aula Estudiantil desconectada (acceso de alumnos cerrado)'
                        : 'Aula Estudiantil activa (alumnos pueden iniciar sesión y entregar)'}
                    </p>
                    <p className="mt-1 opacity-90">
                      Esta consola administrativa permanece siempre disponible para ti aunque el aula
                      estudiantil esté cerrada.
                    </p>
                  </div>

                  <div className="border-t border-[#DEE2E6] pt-4 space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#6A737B]">
                      Funciones disponibles al iniciar sesión
                    </h3>
                    <ol className="space-y-2.5 text-xs text-[#495057]">
                      <li className="flex items-start gap-3">
                        <span className="font-mono text-xs font-bold text-[#0F6CBF] pt-0.5">01</span>
                        <span>
                          <strong className="text-[#1D2125]">Control de acceso y claves:</strong>{' '}
                          abre o cierra el aula estudiantil y actualiza contraseñas de `12mo 1` a `12mo 4`.
                        </span>
                      </li>
                      <li className="flex items-start gap-3">
                        <span className="font-mono text-xs font-bold text-[#0F6CBF] pt-0.5">02</span>
                        <span>
                          <strong className="text-[#1D2125]">Gestión académica:</strong> publica
                          clases, guías PDF, tareas y modera el foro compartido del curso.
                        </span>
                      </li>
                      <li className="flex items-start gap-3">
                        <span className="font-mono text-xs font-bold text-[#0F6CBF] pt-0.5">03</span>
                        <span>
                          <strong className="text-[#1D2125]">Calificación y Proyectos Finales:</strong>{' '}
                          revisa entregas, reinicia equipos registrados y evalúa informes sobre 100 pts.
                        </span>
                      </li>
                    </ol>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-[#DEE2E6] bg-white p-5 sm:p-6 space-y-5">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F6CBF]">
                      Ecosistema Académico
                    </p>
                    <h2 className="mt-1 font-display text-lg font-bold text-[#1D2125] sm:text-xl">
                      Oferta formativa y dinámica del aula
                    </h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#495057]">
                      Organización modular diseñada para trabajar en equipo desde cualquier teléfono o
                      computadora dentro y fuera del centro.
                    </p>
                  </div>

                  {/* Grade Offerings */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-[#DEE2E6] bg-[#F8F9FA] p-4">
                      <div className="flex items-center gap-2 text-sm font-bold text-[#1D2125]">
                        <BookOpen className="h-4 w-4 text-[#0F6CBF]" aria-hidden="true" />
                        <span>12mo Grado Activo</span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#6A737B]">
                        Ciberseguridad · 6 clases ampliadas, guías PDF, quizzes evaluados y Proyecto
                        Final.
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#DEE2E6] bg-[#F8F9FA] p-4">
                      <div className="flex items-center gap-2 text-sm font-bold text-[#1D2125]">
                        <UserCheck className="h-4 w-4 text-[#F98012]" aria-hidden="true" />
                        <span>10mo y 11no Grado</span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#6A737B]">
                        Estructura preparada para sumar nuevas asignaturas y grupos en próximas etapas.
                      </p>
                    </div>
                  </div>

                  {/* 3-Step Teleformación Workflow */}
                  <div className="border-t border-[#DEE2E6] pt-4 space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#6A737B]">
                      Cómo funciona la plataforma
                    </h3>
                    <ol className="space-y-2.5 text-xs text-[#495057]">
                      <li className="flex items-start gap-3">
                        <span className="font-mono text-xs font-bold text-[#0F6CBF] pt-0.5">01</span>
                        <span>
                          <strong className="text-[#1D2125]">Identifica tu equipo:</strong> elige tu
                          grado, grupo, equipo e integrantes con la clave entregada en clase.
                        </span>
                      </li>
                      <li className="flex items-start gap-3">
                        <span className="font-mono text-xs font-bold text-[#0F6CBF] pt-0.5">02</span>
                        <span>
                          <strong className="text-[#1D2125]">Estudia y debate:</strong> consulta las
                          clases y guías PDF, y participa en el foro compartido del curso.
                        </span>
                      </li>
                      <li className="flex items-start gap-3">
                        <span className="font-mono text-xs font-bold text-[#0F6CBF] pt-0.5">03</span>
                        <span>
                          <strong className="text-[#1D2125]">Acumula tu evaluación:</strong> los
                          quizzes, tareas y aportes al foro suman automáticamente hasta 20 puntos en
                          la Pregunta 4 del Proyecto Final.
                        </span>
                      </li>
                    </ol>
                  </div>
                </div>
              )}
            </section>

            {/* Right Login Card */}
            <section className="order-1 lg:order-2 lg:col-span-6">
              <div className="rounded-2xl border border-[#DEE2E6] bg-white p-6 shadow-xs sm:p-7">
                <h2 className="font-display text-xl font-bold text-[#1D2125]">
                  {mode === 'estudiante' || IS_STUDENT_ONLY
                    ? 'Acceso Estudiantil'
                    : 'Acceso Administrativo'}
                </h2>
                <p className="mt-1 text-xs text-[#6A737B]">
                  {mode === 'estudiante' || IS_STUDENT_ONLY
                    ? 'Identifica a tu grado, grupo y equipo de trabajo antes de iniciar'
                    : 'Acceso protegido sin VPN con credenciales del docente o cuenta Google'}
                </p>

              <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                {mode === 'estudiante' || IS_STUDENT_ONLY ? (
                  serverClosedForStudents ? (
                    <div className="rounded-xl border border-red-200 bg-red-50/90 p-5 space-y-3">
                      <div className="flex items-start gap-3">
                        <ShieldAlert className="h-5 w-5 shrink-0 text-red-700 mt-0.5" aria-hidden="true" />
                        <div>
                          <p className="text-sm font-bold text-red-950">
                            Aula Virtual desconectada del servidor
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-red-900">
                            El docente cerró este curso y anuló todas las sesiones estudiantiles en
                            cualquier dispositivo. No es posible iniciar sesión ni subir tareas o
                            proyectos con credenciales anteriores.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={checkingServerStatus}
                        onClick={() => void refreshServerAvailability()}
                        className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-red-300 bg-white px-3.5 py-2 text-xs font-semibold text-red-800 hover:bg-red-100 disabled:opacity-60"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${checkingServerStatus ? 'animate-spin' : ''}`}
                          aria-hidden="true"
                        />
                        <span>
                          {checkingServerStatus
                            ? 'Verificando estado...'
                            : 'Comprobar si el profesor abrió un nuevo curso'}
                        </span>
                      </button>
                    </div>
                  ) : (
                  <>
                    <div>
                      <label
                        htmlFor="login-grado"
                        className="block text-xs font-semibold text-[#1D2125]"
                      >
                        Grado escolar
                      </label>
                      <ModernSelect
                        id="login-grado"
                        ariaLabel="Grado escolar"
                        value={gradeLevel}
                        onChange={(val) => {
                          setGradeLevel(val as GradeLevelId);
                          setError(null);
                        }}
                        options={GRADE_LEVELS.map((g) => ({
                          value: g.id,
                          label: g.label,
                        }))}
                        className="mt-1.5"
                      />
                    </div>

                    {!selectedGradeInfo.active ? (
                      <div className="rounded-xl border border-[#FFE3C2] bg-[#FFF8F0] p-4 space-y-3">
                        <div className="flex items-start gap-2.5">
                          <Shield className="h-5 w-5 shrink-0 text-[#F98012] mt-0.5" />
                          <div>
                            <p className="text-sm font-bold text-[#1D2125]">
                              {gradeLevel} grado aún no tiene cursos activos
                            </p>
                            <p className="mt-1 text-xs leading-relaxed text-[#495057]">
                              {selectedGradeInfo.description} Mientras tanto, puedes ingresar en{' '}
                              <strong>12mo grado</strong> para usar el curso activo de{' '}
                              <strong>Ciberseguridad</strong>.
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setGradeLevel('12mo');
                            setError(null);
                          }}
                          className="inline-flex min-h-[38px] items-center justify-center rounded-lg bg-[#0F6CBF] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0B5699]"
                        >
                          Cambiar a 12mo grado
                        </button>
                      </div>
                    ) : (
                      <>
                        <div>
                          <label
                            htmlFor="login-grupo"
                            className="block text-xs font-semibold text-[#1D2125]"
                          >
                            Grupo de 12mo grado
                          </label>
                          <ModernSelect
                            id="login-grupo"
                            ariaLabel="Grupo de 12mo grado"
                            value={grupo}
                            onChange={(val) => {
                              setGrupo(val);
                              setError(null);
                            }}
                            options={STUDENT_GROUPS.map((g) => ({
                              value: g,
                              label: g,
                            }))}
                            className="mt-1.5"
                          />
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor="login-equipo"
                              className="block text-xs font-semibold text-[#1D2125]"
                            >
                              Equipo
                            </label>
                            <ModernSelect
                              id="login-equipo"
                              ariaLabel="Equipo"
                              value={equipo}
                              onChange={setEquipo}
                              options={TEAM_OPTIONS.map((eq) => ({
                                value: eq,
                                label: eq,
                              }))}
                              className="mt-1.5"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="login-clave"
                              className="block text-xs font-semibold text-[#1D2125]"
                            >
                              Contraseña ({grupo})
                            </label>
                            <input
                              id="login-clave"
                              type={showPassword ? 'text' : 'password'}
                              autoComplete="current-password"
                              value={clave}
                              onChange={(e) => setClave(e.target.value)}
                              placeholder="Clave de clase"
                              className="mt-1.5 w-full min-h-[44px] rounded-lg border border-[#CED4DA] bg-white px-3 text-sm text-[#1D2125] focus:border-[#0F6CBF] focus:outline-hidden"
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="login-jefe"
                            className="block text-xs font-semibold text-[#1D2125]"
                          >
                            Jefe de Equipo (cuenta como integrante #1) *
                          </label>
                          <input
                            id="login-jefe"
                            type="text"
                            value={jefeEquipo}
                            onChange={(e) => setJefeEquipo(e.target.value)}
                            placeholder="Nombre y apellidos completos (Ej. Laura Martínez Pérez)"
                            className="mt-1.5 w-full min-h-[44px] rounded-lg border border-[#CED4DA] bg-white px-3.5 text-sm text-[#1D2125] focus:border-[#0F6CBF] focus:outline-hidden"
                          />
                        </div>

                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label
                              htmlFor="login-integrantes"
                              className="flex items-center gap-1.5 text-xs font-semibold text-[#1D2125]"
                            >
                              <Users className="h-3.5 w-3.5 text-[#0F6CBF]" aria-hidden="true" />
                              <span>Compañeros del equipo (separados por coma) *</span>
                            </label>
                            <span
                              className={`text-[11px] font-semibold tabular-nums ${
                                liveRosterPreview.ok
                                  ? 'text-emerald-700'
                                  : liveRosterPreview.totalCount > TEAM_MAX_MEMBERS
                                  ? 'text-red-700'
                                  : 'text-[#6A737B]'
                              }`}
                            >
                              {liveRosterPreview.totalCount}/{TEAM_STANDARD_MEMBERS} (mín.{' '}
                              {TEAM_MIN_MEMBERS} · máx. {TEAM_MAX_MEMBERS})
                            </span>
                          </div>
                          <textarea
                            id="login-integrantes"
                            rows={2}
                            value={integrantes}
                            onChange={(e) => setIntegrantes(e.target.value)}
                            placeholder="Ej. Carlos Pérez Ruiz, Ana Gómez Díaz, Luis Morales Sosa, Sofía Ruiz León"
                            className="mt-1.5 w-full rounded-lg border border-[#CED4DA] bg-white px-3.5 py-2 text-xs text-[#1D2125] focus:border-[#0F6CBF] focus:outline-hidden"
                          />
                          <p className="mt-1 text-[11px] text-[#6A737B]">
                            El Jefe ya cuenta como #1. Equipos de {TEAM_STANDARD_MEMBERS}{' '}
                            estudiantes (mínimo {TEAM_MIN_MEMBERS}, o hasta {TEAM_MAX_MEMBERS} si
                            queda alguien sin equipo). Al registrarse queda bloqueado hasta el cierre
                            del curso.
                          </p>
                        </div>

                        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/80 p-3 text-[11px] leading-relaxed text-amber-950">
                          <ShieldAlert
                            className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                            aria-hidden="true"
                          />
                          <p>
                            <strong>Evaluación oficial activa (20 pts de Pregunta 4):</strong> no
                            abras cuestionarios solo por curiosear. En el 1.er intento cada error
                            pierde <strong>1 pt</strong> y solo existe <strong>1 reintento</strong>{' '}
                            con penalización de <strong>-0.5 pts</strong>. Únicamente el profesor
                            puede reiniciar un registro o avance.
                          </p>
                        </div>
                      </>
                    )}
                  </>
                  )
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleProfessorGoogleLogin()}
                      disabled={googleLoading || loading || cooldownSeconds > 0}
                      className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#CED4DA] bg-white px-4 py-2 text-xs font-semibold text-[#1D2125] transition hover:bg-[#F8F9FA] disabled:opacity-60"
                    >
                      {googleLoading ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin text-[#0F6CBF]" aria-hidden="true" />
                          <span>Verificando cuenta Google...</span>
                        </>
                      ) : (
                        <>
                          <Shield className="h-4 w-4 text-[#0F6CBF]" aria-hidden="true" />
                          <span>Entrar con Google (Docente)</span>
                        </>
                      )}
                    </button>

                    <p className="text-[11px] leading-relaxed text-[#6A737B]">
                      Si la ventana emergente de Google no abre (sin VPN o dentro de vista previa), entra directo abajo sin VPN con usuario{' '}
                      <strong className="text-[#1D2125]">enrique</strong> o{' '}
                      <strong className="text-[#1D2125]">profesor</strong>.
                    </p>

                    <div className="relative flex items-center py-1">
                      <div className="flex-grow border-t border-[#DEE2E6]" />
                      <span className="mx-3 shrink-0 text-[11px] font-medium text-[#6A737B]">
                        o con tu usuario del aula
                      </span>
                      <div className="flex-grow border-t border-[#DEE2E6]" />
                    </div>

                    <div>
                      <label
                        htmlFor="login-usuario"
                        className="block text-xs font-semibold text-[#1D2125]"
                      >
                        Usuario
                      </label>
                      <input
                        ref={usuarioProfRef}
                        id="login-usuario"
                        type="text"
                        autoComplete="username"
                        value={usuarioProf}
                        onChange={(e) => setUsuarioProf(e.target.value)}
                        placeholder="Ej. enrique o profesor"
                        className="mt-1.5 w-full min-h-[44px] rounded-lg border border-[#CED4DA] bg-white px-3.5 text-sm text-[#1D2125] focus:border-[#0F6CBF] focus:outline-hidden"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="login-clave-prof"
                        className="block text-xs font-semibold text-[#1D2125]"
                      >
                        Contraseña
                      </label>
                      <input
                        ref={claveProfRef}
                        id="login-clave-prof"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={clave}
                        onChange={(e) => setClave(e.target.value)}
                        placeholder="Contraseña"
                        className="mt-1.5 w-full min-h-[44px] rounded-lg border border-[#CED4DA] bg-white px-3.5 text-sm text-[#1D2125] focus:border-[#0F6CBF] focus:outline-hidden"
                      />
                    </div>
                  </>
                )}

                {isGradeActive && (
                  <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 text-xs font-medium text-[#495057] select-none">
                    <input
                      type="checkbox"
                      checked={showPassword}
                      onChange={(e) => setShowPassword(e.target.checked)}
                      className="h-4 w-4 rounded border-[#CED4DA] accent-[#0F6CBF]"
                    />
                    <span>Ver contraseña</span>
                  </label>
                )}

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                    <span>{error}</span>
                  </div>
                )}

                {isGradeActive && (
                  <button
                    type="submit"
                    disabled={loading || cooldownSeconds > 0}
                    className="flex w-full min-h-[46px] items-center justify-center gap-2 rounded-lg bg-[#0F6CBF] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0B5699] active:scale-[0.99] disabled:opacity-60"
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
                )}
              </form>

              <div className="mt-5 border-t border-[#DEE2E6] pt-4 text-xs text-[#6A737B]">
                {mode === 'estudiante' || IS_STUDENT_ONLY ? (
                  <p>
                    {selectedGradeInfo.active
                      ? 'Solo un teléfono por equipo registra al Jefe de Equipo y sus integrantes. Solicita la clave de tu grupo al docente.'
                      : `Espacio reservado para ${gradeLevel} grado. El profesor publicará aquí las asignaturas futuras.`}
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>Acceso restringido ({PROFESSOR_NAME}).</span>
                    {!IS_ADMIN_ONLY && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('estudiante');
                          setClave('');
                          setError(null);
                        }}
                        className="font-semibold text-[#0F6CBF] hover:underline"
                      >
                        ← Volver a acceso estudiantil
                      </button>
                    )}
                  </div>
                )}
              </div>
              </div>
            </section>
          </div>
        </div>
      </main>

      {/* Initial Screen Footer: Professor Logo + Check for Updates */}
      <footer className="border-t border-[#DEE2E6] bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <ProfessorLogo compact />

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            {updateMsg && (
              <span
                className={`font-medium ${
                  updateTone === 'success'
                    ? 'text-emerald-700'
                    : updateTone === 'warn'
                    ? 'text-[#C85A00]'
                    : updateTone === 'error'
                    ? 'text-red-700'
                    : 'text-[#0F6CBF]'
                }`}
              >
                {updateMsg}
              </span>
            )}
            {showForceReload && !checkingUpdate && (
              <button
                type="button"
                onClick={() => void handleCheckUpdate(true)}
                className="font-semibold text-[#0F6CBF] underline hover:text-[#0B5699]"
              >
                Forzar recarga
              </button>
            )}
            <span className="font-mono text-[#6A737B]">{APP_VERSION}</span>
            <button
              type="button"
              onClick={() => void handleCheckUpdate(false)}
              disabled={checkingUpdate}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 font-semibold transition disabled:opacity-60 ${
                updateAvailableVer
                  ? 'border-[#F98012] bg-[#FFF8F0] text-[#C85A00] hover:bg-[#FFEBD6]'
                  : 'border-[#CED4DA] bg-[#F8F9FA] text-[#1D2125] hover:bg-[#E9ECEF]'
              }`}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${checkingUpdate ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>
                {checkingUpdate
                  ? 'Comprobando...'
                  : updateAvailableVer
                  ? `Actualizar (${updateAvailableVer})`
                  : 'Buscar actualización'}
              </span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};

