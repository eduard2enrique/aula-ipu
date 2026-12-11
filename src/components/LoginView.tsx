import React, { useEffect, useRef, useState } from 'react';
import {
  Shield,
  ShieldAlert,
  ShieldCheck,
  LogIn,
  Loader2,
  BookOpen,
  AlertCircle,
  RefreshCw,
  GraduationCap,
  SlidersHorizontal,
  Users,
  X,
  ArrowRight,
  Clock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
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
  consumeTeamResetNotice,
  fetchServerStatus,
  getLocalServerClosedFlag,
  getPrimaryLocalTeamLock,
  getServerWakeStatus,
  loginWithSheets,
  registerTeamSessionInSheets,
  resetLocalTeamLock,
  resumeRegisteredTeamSessionInSheets,
  setLocalGroupPassword,
  setLocalProfessorPassword,
  subscribeServerWakeStatus,
  verifyLocalGroupPassword,
  verifyLocalProfessorPassword,
  verifyOrLockLocalTeamRoster,
  warmUpClassroomServer,
  type ServerWakeState,
} from '../services/appsScriptApi';
import { useAuth } from '../context/AuthContext';
import type { GradeLevelId, UserSession } from '../types/moodle';
import { PWAInstallBanner, PWAInstallButton } from './PWAInstallButton';
import { ProfessorLogo } from './ProfessorLogo';
import { ModernSelect } from './ModernSelect';
import schoolHeroCover from '../assets/images/ipu_school_cover_1796249442790.jpg';
import appBadgeIcon from '../assets/images/aula_ipu_badge.png';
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

const TELEFORMACION_SLIDES = [
  {
    step: '01',
    shortLabel: 'Grados',
    tag: 'Oferta Escolar',
    title: 'Plataforma modular para todo el centro (10mo, 11no y 12mo)',
    description:
      'El preuniversitario centraliza sus aulas virtuales en un solo portal. Actualmente está abierto 12mo grado con Ciberseguridad, mientras 10mo y 11no conservan sus espacios listos.',
    highlight: 'Cada grado muestra únicamente los cursos y evaluaciones vigentes de su etapa.',
    icon: GraduationCap,
    accentBg: 'bg-[#FFF4E8]',
    accentText: 'text-[#C85A00]',
  },
  {
    step: '02',
    shortLabel: 'Equipos',
    tag: 'Registro Único',
    title: 'Identifica a tu equipo de trabajo en segundos',
    description:
      'Pulsa Acceder, elige tu grado, grupo y equipo (4 a 6 integrantes con el Jefe como #1) usando la clave entregada por tu profesor en el aula.',
    highlight: 'Solo un teléfono gestiona el registro oficial del equipo hasta el cierre del curso.',
    icon: Users,
    accentBg: 'bg-[#EBF4FD]',
    accentText: 'text-[#0F6CBF]',
  },
  {
    step: '03',
    shortLabel: 'Offline',
    tag: 'Ahorro de Datos',
    title: 'Clases, guías PDF y práctica sin conexión',
    description:
      'Descarga las guías y resuelve cuestionarios o tareas en cualquier momento. La app nunca consume datos en segundo plano cuando sales o apagas la red.',
    highlight: 'Sincronización automática únicamente cuando abres el aula con conexión.',
    icon: BookOpen,
    accentBg: 'bg-emerald-50',
    accentText: 'text-emerald-700',
  },
  {
    step: '04',
    shortLabel: 'Foro y Entrega',
    tag: 'Evaluación Segura',
    title: 'Foro tipo chat con hilos y entrega protegida',
    description:
      'Debate con tu equipo mediante hilos y respuestas en el foro moderado, y sube tu Proyecto Final original desde el dispositivo del Jefe de Equipo.',
    highlight: 'Verificación antiduplicados integrada para proteger el trabajo original de cada grupo.',
    icon: ShieldCheck,
    accentBg: 'bg-slate-100',
    accentText: 'text-[#1D2125]',
  },
] as const;

const SLIDE_TRANSLATE_CLASSES = [
  'translate-x-0',
  '-translate-x-full',
  '-translate-x-[200%]',
  '-translate-x-[300%]',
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
  const [isAccessModalOpen, setIsAccessModalOpen] = useState<boolean>(() => {
    if (IS_ADMIN_ONLY || IS_STUDENT_ONLY) return false;
    try {
      const sp = new URLSearchParams(window.location.search);
      return sp.get('docente') === '1' || sp.get('modo') === 'docente';
    } catch {
      return false;
    }
  });
  const initialSavedTeamLock = !IS_ADMIN_ONLY ? getPrimaryLocalTeamLock() : null;
  const [savedTeamLock, setSavedTeamLock] = useState(initialSavedTeamLock);
  const [studentAccessKind, setStudentAccessKind] = useState<'device' | 'resume' | 'register'>(() =>
    initialSavedTeamLock ? 'device' : 'register'
  );
  const [gradeLevel, setGradeLevel] = useState<GradeLevelId>('12mo');
  const [grupo, setGrupo] = useState<string>(
    () => initialSavedTeamLock?.grupo || STUDENT_GROUPS[0]
  );
  const [equipo, setEquipo] = useState<string>(
    () => initialSavedTeamLock?.equipo || TEAM_OPTIONS[0]
  );
  const [jefeEquipo, setJefeEquipo] = useState(() => initialSavedTeamLock?.jefeEquipo || '');
  const [integrantes, setIntegrantes] = useState(() => initialSavedTeamLock?.integrantes || '');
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
  const [serverWakeState, setServerWakeState] = useState<ServerWakeState>(() => getServerWakeStatus());
  const [teamResetNotice, setTeamResetNotice] = useState<string | null>(() => consumeTeamResetNotice());
  const [activeSlide, setActiveSlide] = useState(0);
  const [carouselPaused, setCarouselPaused] = useState(false);
  const touchStartXRef = useRef<number | null>(null);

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

  const handleRetryWakeServer = async () => {
    setError(null);
    await warmUpClassroomServer(true);
    await refreshServerAvailability();
  };

  useEffect(() => {
    return subscribeServerWakeStatus(setServerWakeState);
  }, []);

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

  useEffect(() => {
    if (!isAccessModalOpen || IS_ADMIN_ONLY) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsAccessModalOpen(false);
      }
    };
    document.addEventListener('keydown', handleEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isAccessModalOpen]);

  useEffect(() => {
    if (IS_ADMIN_ONLY || carouselPaused) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % TELEFORMACION_SLIDES.length);
    }, 4800);
    return () => window.clearInterval(timer);
  }, [carouselPaused]);

  const goToSlide = (nextIdx: number) => {
    const total = TELEFORMACION_SLIDES.length;
    setActiveSlide(((nextIdx % total) + total) % total);
  };

  const openStudentModal = (targetGrade?: GradeLevelId) => {
    const latestLock = !IS_ADMIN_ONLY ? getPrimaryLocalTeamLock() : null;
    setSavedTeamLock(latestLock);
    if (latestLock && (!targetGrade || targetGrade === '12mo')) {
      setStudentAccessKind('device');
      setGradeLevel('12mo');
      setGrupo(latestLock.grupo);
      setEquipo(latestLock.equipo);
      setJefeEquipo(latestLock.jefeEquipo);
      setIntegrantes(latestLock.integrantes);
    } else if (!latestLock) {
      setStudentAccessKind((prev) => (prev === 'device' ? 'register' : prev));
    }
    if (targetGrade) {
      setGradeLevel(targetGrade);
      if (targetGrade !== '12mo' && studentAccessKind === 'device') {
        setStudentAccessKind('register');
      }
    }
    if (!IS_ADMIN_ONLY) {
      setMode('estudiante');
    }
    setError(null);
    setIsAccessModalOpen(true);
  };

  const handleCamouflagedAdminTap = () => {
    if (!ALLOW_ADMIN_UI || IS_ADMIN_ONLY) return;
    const next = adminTapCount + 1;
    if (next >= 4) {
      setAdminTapCount(0);
      setMode((prev) => {
        const nextMode = prev === 'estudiante' ? 'profesor' : 'estudiante';
        if (nextMode === 'profesor') {
          setIsAccessModalOpen(true);
        }
        return nextMode;
      });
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

    // Modo Estudiante: 1) Reingreso rápido en este teléfono ('device'), 2) Equipo ya registrado desde otro teléfono ('resume'), o 3) Nuevo registro ('register')
    if (serverClosedForStudents || getLocalServerClosedFlag()) {
      setServerClosedForStudents(true);
      setError(
        'El profesor desconectó esta Aula Virtual del servidor. No se permiten inicios de sesión ni envíos.'
      );
      return;
    }

    const activeKind =
      studentAccessKind === 'device' && savedTeamLock ? 'device' : studentAccessKind === 'resume' ? 'resume' : 'register';
    const effectiveGrupo = activeKind === 'device' && savedTeamLock ? savedTeamLock.grupo : grupo;
    const effectiveEquipo = activeKind === 'device' && savedTeamLock ? savedTeamLock.equipo : equipo;

    if (activeKind !== 'device' && gradeLevel !== '12mo') {
      setError(
        `Los cursos de ${gradeLevel} grado aún están vacíos para próximas etapas. Selecciona 12mo grado.`
      );
      return;
    }

    if (!clave.trim()) {
      setError(`Escribe la contraseña de ${effectiveGrupo} para entrar.`);
      return;
    }

    let resolvedJefe = '';
    let resolvedIntegrantes = '';

    if (activeKind === 'device' && savedTeamLock) {
      resolvedJefe = savedTeamLock.jefeEquipo;
      resolvedIntegrantes = savedTeamLock.integrantes;
    } else if (activeKind === 'resume') {
      const cleanLeader = jefeEquipo.trim().replace(/\s+/g, ' ');
      if (cleanLeader.split(' ').filter((p) => p.length >= 2).length < 2) {
        setError('Escribe nombre y apellidos del Jefe de Equipo registrado para confirmar tu equipo.');
        return;
      }
      resolvedJefe = cleanLeader;
    } else {
      const parsedRoster = parseAndValidateTeamRoster(jefeEquipo, integrantes);
      if (!parsedRoster.ok) {
        setError(parsedRoster.error || 'Revisa los datos del Jefe de Equipo e integrantes.');
        return;
      }
      resolvedJefe = parsedRoster.jefe;
      resolvedIntegrantes = parsedRoster.formattedIntegrantes;
    }

    setLoading(true);

    try {
      let serverReason =
        'No se pudo contactar con el servidor del Aula Virtual en este momento.';
      let serverRejectedCredentials = false;
      try {
        const session = await authenticateStudentGroupWithSheets(
          effectiveGrupo,
          clave,
          `${resolvedJefe} · ${effectiveEquipo}`
        );
        await setLocalGroupPassword(effectiveGrupo, clave);

        if (activeKind === 'resume') {
          const resumeRes = await resumeRegisteredTeamSessionInSheets({
            token: session.token,
            grupo: effectiveGrupo,
            equipo: effectiveEquipo,
            jefeEquipo: resolvedJefe,
          });

          if (!resumeRes.ok) {
            registerFailure(
              resumeRes.error ||
                `No se pudo reanudar ${effectiveGrupo} · ${effectiveEquipo}. Verifica el equipo o el Jefe de Equipo.`
            );
            return;
          }

          const syncedJefe = resumeRes.jefeEquipo || resolvedJefe;
          const syncedIntegrantes = resumeRes.integrantes || syncedJefe;
          resetLocalTeamLock(effectiveGrupo, effectiveEquipo);
          verifyOrLockLocalTeamRoster({
            grupo: effectiveGrupo,
            equipo: effectiveEquipo,
            jefeEquipo: syncedJefe,
            integrantes: syncedIntegrantes,
            fechaLimite: resumeRes.fechaLimite || session.fechaLimite,
          });

          setFailedAttempts(0);
          onLoginSuccess({
            ...session,
            nombre: `${syncedJefe} (${effectiveGrupo} · ${effectiveEquipo})`,
            grupo: effectiveGrupo,
            equipo: effectiveEquipo,
            jefeEquipo: syncedJefe,
            integrantes: syncedIntegrantes,
            continuingProgress: true,
            fechaLimite: resumeRes.fechaLimite || session.fechaLimite,
            penalizacionPts:
              typeof resumeRes.penalizacionPts === 'number'
                ? resumeRes.penalizacionPts
                : session.penalizacionPts,
            teamReinicios:
              typeof resumeRes.reinicios === 'number' ? resumeRes.reinicios : undefined,
          });
          return;
        }

        const regRes = await registerTeamSessionInSheets({
          token: session.token,
          grupo: effectiveGrupo,
          equipo: effectiveEquipo,
          jefeEquipo: resolvedJefe,
          integrantes: resolvedIntegrantes,
        });

        if (regRes.registroBloqueado || (regRes.ok === false && !regRes.unsupportedAction && regRes.error)) {
          if (activeKind === 'device' && regRes.registroBloqueado) {
            resetLocalTeamLock(effectiveGrupo, effectiveEquipo);
            setSavedTeamLock(null);
            setStudentAccessKind('resume');
          }
          registerFailure(
            regRes.error ||
              `Registro bloqueado para ${effectiveGrupo} · ${effectiveEquipo}. Solo el profesor puede reiniciar un registro vigente.`
          );
          return;
        }

        if (regRes.ok && regRes.continuandoProgreso === false) {
          resetLocalTeamLock(effectiveGrupo, effectiveEquipo);
        }

        const localLock = verifyOrLockLocalTeamRoster({
          grupo: effectiveGrupo,
          equipo: effectiveEquipo,
          jefeEquipo: resolvedJefe,
          integrantes: resolvedIntegrantes,
          fechaLimite: regRes.fechaLimite || session.fechaLimite,
        });

        if (!localLock.ok && !regRes.ok) {
          registerFailure(
            localLock.error ||
              `Registro bloqueado para ${effectiveGrupo} · ${effectiveEquipo}. Solo el profesor puede reiniciarlo.`
          );
          return;
        }

        setFailedAttempts(0);
        onLoginSuccess({
          ...session,
          nombre: `${resolvedJefe} (${effectiveGrupo} · ${effectiveEquipo})`,
          grupo: effectiveGrupo,
          equipo: effectiveEquipo,
          jefeEquipo: resolvedJefe,
          integrantes: resolvedIntegrantes,
          continuingProgress:
            regRes.continuandoProgreso ?? localLock.continuandoProgreso ?? false,
          fechaLimite: regRes.fechaLimite || localLock.fechaLimite || session.fechaLimite,
          penalizacionPts:
            typeof regRes.penalizacionPts === 'number'
              ? regRes.penalizacionPts
              : session.penalizacionPts,
          teamReinicios:
            typeof regRes.reinicios === 'number' ? regRes.reinicios : undefined,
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

      if (!serverRejectedCredentials && (await verifyLocalGroupPassword(effectiveGrupo, clave))) {
        if (activeKind === 'resume') {
          const remembered =
            savedTeamLock &&
            savedTeamLock.grupo.toLowerCase() === effectiveGrupo.toLowerCase() &&
            savedTeamLock.equipo.toLowerCase() === effectiveEquipo.toLowerCase()
              ? savedTeamLock
              : null;
          if (!remembered) {
            registerFailure(
              'No hay conexión con el servidor para validar un equipo registrado desde otro dispositivo.'
            );
            return;
          }
          resolvedJefe = remembered.jefeEquipo;
          resolvedIntegrantes = remembered.integrantes;
        }

        const localLock = verifyOrLockLocalTeamRoster({
          grupo: effectiveGrupo,
          equipo: effectiveEquipo,
          jefeEquipo: resolvedJefe,
          integrantes: resolvedIntegrantes,
        });
        if (!localLock.ok) {
          registerFailure(
            localLock.error ||
              `Registro bloqueado para ${effectiveGrupo} · ${effectiveEquipo}. Solo el profesor puede reiniciar un registro vigente.`
          );
          return;
        }

        setFailedAttempts(0);
        onLoginSuccess({
          id: `grp-${effectiveGrupo.replace(/\s+/g, '').toLowerCase()}`,
          nombre: `${resolvedJefe} (${effectiveGrupo} · ${effectiveEquipo})`,
          usuario: effectiveGrupo,
          rol: 'estudiante',
          grupo: effectiveGrupo,
          equipo: effectiveEquipo,
          jefeEquipo: resolvedJefe,
          integrantes: resolvedIntegrantes,
          continuingProgress: localLock.continuandoProgreso,
          fechaLimite: localLock.fechaLimite,
          source: 'local',
          authNote: serverReason,
        });
        return;
      }

      registerFailure(
        `Contraseña incorrecta para ${effectiveGrupo}. Verifica la clave que te dio el profesor.`
      );
    } finally {
      setLoading(false);
    }
  };

  const selectedGradeInfo = GRADE_LEVELS.find((g) => g.id === gradeLevel) || GRADE_LEVELS[0];
  const isGradeActive = mode === 'profesor' || (selectedGradeInfo.active && !serverClosedForStudents);
  const liveRosterPreview = parseAndValidateTeamRoster(jefeEquipo, integrantes);

  const renderServerWakeNotice = (compact = false) => {
    if (serverWakeState.phase === 'idle') return null;

    if (serverWakeState.phase === 'ready') {
      return (
        <div
          role="status"
          aria-live="polite"
          className={`flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/95 text-emerald-950 ${
            compact ? 'p-3 text-xs' : 'p-4 text-xs sm:text-sm'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
          <p className="font-semibold">
            Servidor conectado · El aula ya está lista para iniciar sesión.
          </p>
        </div>
      );
    }

    if (serverWakeState.phase === 'timeout') {
      return (
        <div
          role="status"
          aria-live="polite"
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50/95 text-amber-950 ${
            compact ? 'p-3 text-xs' : 'p-4 sm:p-5 text-xs'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-bold">El servidor aún está despertando</p>
              <p className="mt-0.5 leading-relaxed opacity-90">
                Tras varios minutos sin uso puede tardar hasta 1 minuto en arrancar (especialmente
                con datos móviles o VPN). Toca reintentar para completar la conexión.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={checkingServerStatus}
            onClick={() => void handleRetryWakeServer()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${checkingServerStatus ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Reintentar conexión</span>
          </button>
        </div>
      );
    }

    return (
      <div
        role="status"
        aria-live="polite"
        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#B8D7F4] bg-[#F5F9FE] text-[#0B4A85] ${
          compact ? 'p-3 text-xs' : 'p-4 sm:p-5 text-xs'
        }`}
      >
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <Loader2
            className="h-4 w-4 shrink-0 animate-spin text-[#0F6CBF] mt-0.5"
            aria-hidden="true"
          />
          <div>
            <p className="font-bold tabular-nums">
              Despertando servidor del aula ({serverWakeState.elapsedSeconds}s)...
            </p>
            <p className="mt-0.5 leading-relaxed text-[#2C4E73]">
              El servidor estaba en reposo tras unos minutos sin actividad. Este arranque suele
              tardar entre 30 y 60 segundos; se conectará automáticamente sin recargar.
            </p>
          </div>
        </div>
      </div>
    );
  };

  const renderAccessFormBody = () => (
    <>
      <form onSubmit={handleSubmit} className="space-y-5">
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
                    cualquier dispositivo. No es posible iniciar sesión ni subir tareas o proyectos
                    con credenciales anteriores.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={checkingServerStatus}
                onClick={() => void refreshServerAvailability()}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-red-300 bg-white px-3.5 py-2 text-xs font-semibold text-red-800 hover:bg-red-100 disabled:opacity-60 whitespace-nowrap"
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
              {/* Selector rápido: Mi equipo (si ya está guardado en este teléfono) / Ya registré mi equipo / Registrar nuevo */}
              <div className="flex items-center gap-1 rounded-xl border border-[#DEE2E6] bg-[#F8F9FA] p-1">
                {savedTeamLock && (
                  <button
                    type="button"
                    onClick={() => {
                      setStudentAccessKind('device');
                      setGradeLevel('12mo');
                      setError(null);
                    }}
                    className={`flex-1 min-h-[38px] rounded-lg px-2.5 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                      studentAccessKind === 'device'
                        ? 'bg-white text-[#0F6CBF] shadow-xs'
                        : 'text-[#6A737B] hover:text-[#1D2125]'
                    }`}
                  >
                    Mi equipo
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setStudentAccessKind('resume');
                    setGradeLevel('12mo');
                    setError(null);
                  }}
                  className={`flex-1 min-h-[38px] rounded-lg px-2.5 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                    studentAccessKind === 'resume'
                      ? 'bg-white text-[#0F6CBF] shadow-xs'
                      : 'text-[#6A737B] hover:text-[#1D2125]'
                  }`}
                >
                  Ya tengo equipo
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStudentAccessKind('register');
                    setError(null);
                  }}
                  className={`flex-1 min-h-[38px] rounded-lg px-2.5 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                    studentAccessKind === 'register'
                      ? 'bg-white text-[#0F6CBF] shadow-xs'
                      : 'text-[#6A737B] hover:text-[#1D2125]'
                  }`}
                >
                  Registrar nuevo
                </button>
              </div>

              {studentAccessKind === 'device' && savedTeamLock ? (
                <div className="rounded-xl border border-[#B8D7F4] bg-[#F5F9FE] p-4 space-y-4">
                  <div className="space-y-1 border-b border-[#DCEBFA] pb-3">
                    <p className="text-[11px] font-bold tracking-[0.06em] text-[#0F6CBF]">
                      Equipo registrado en este teléfono
                    </p>
                    <p className="font-display text-base font-bold text-[#1D2125]">
                      {savedTeamLock.grupo} · {savedTeamLock.equipo}
                    </p>
                    <p className="text-xs text-[#495057]">
                      Jefe: <strong className="text-[#1D2125]">{savedTeamLock.jefeEquipo}</strong>
                      {savedTeamLock.fechaLimite ? (
                        <>
                          {' '}
                          <span aria-hidden="true">·</span> Límite: {savedTeamLock.fechaLimite}
                        </>
                      ) : null}
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="login-clave-rapida"
                      className="block text-xs font-semibold text-[#1D2125]"
                    >
                      Clave del grupo ({savedTeamLock.grupo})
                    </label>
                    <input
                      id="login-clave-rapida"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={clave}
                      onChange={(e) => setClave(e.target.value)}
                      placeholder="Escribe la clave para continuar"
                      className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CED4DA] bg-white px-3.5 text-sm text-[#1D2125] focus:border-[#0F6CBF] focus:outline-hidden"
                    />
                    <p className="mt-1.5 text-[11px] text-[#6A737B]">
                      No necesitas volver a escribir a tus compañeros; tu avance se mantiene intacto.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {/* Bloque 1: Grado, grupo y credencial */}
                  <div className="rounded-xl border border-[#DEE2E6] bg-[#F8F9FA] p-4 space-y-3.5">
                    <div className="flex items-center justify-between gap-2 border-b border-[#DEE2E6] pb-2.5">
                      <span className="text-xs font-bold text-[#0F6CBF]">
                        {studentAccessKind === 'resume'
                          ? 'Reanudar equipo registrado'
                          : '1. Ubicación escolar y clave'}
                      </span>
                      <span className="text-[11px] text-[#6A737B]">
                        {selectedGradeInfo.active ? 'Curso abierto' : 'Espacio reservado'}
                      </span>
                    </div>

                    {studentAccessKind === 'register' && (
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
                    )}

                    {!selectedGradeInfo.active && studentAccessKind === 'register' ? (
                      <div className="rounded-xl border border-[#FFE3C2] bg-[#FFF8F0] p-4 space-y-3">
                        <div className="flex items-start gap-2.5">
                          <Clock className="h-5 w-5 shrink-0 text-[#F98012] mt-0.5" aria-hidden="true" />
                          <div>
                            <p className="text-sm font-bold text-[#1D2125]">
                              {gradeLevel} grado aún no tiene cursos activos
                            </p>
                            <p className="mt-1 text-xs leading-relaxed text-[#495057]">
                              {selectedGradeInfo.description} Mientras tanto, puedes ingresar en{' '}
                              <strong>12mo grado</strong> para participar en el curso activo de{' '}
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
                          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[#0F6CBF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B5699] whitespace-nowrap"
                        >
                          <span>Cambiar a 12mo grado</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div>
                          <label
                            htmlFor="login-grupo"
                            className="block text-xs font-semibold text-[#1D2125]"
                          >
                            Grupo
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
                            Clave ({grupo})
                          </label>
                          <input
                            id="login-clave"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="current-password"
                            value={clave}
                            onChange={(e) => setClave(e.target.value)}
                            placeholder="Clave de clase"
                            className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CED4DA] bg-white px-3 text-sm text-[#1D2125] focus:border-[#0F6CBF] focus:outline-hidden"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {studentAccessKind === 'resume' ? (
                    <div className="rounded-xl border border-[#DEE2E6] bg-white p-4 space-y-3">
                      <div>
                        <label
                          htmlFor="login-jefe-resume"
                          className="block text-xs font-semibold text-[#1D2125]"
                        >
                          Nombre y apellidos del Jefe de Equipo *
                        </label>
                        <input
                          id="login-jefe-resume"
                          type="text"
                          value={jefeEquipo}
                          onChange={(e) => setJefeEquipo(e.target.value)}
                          placeholder="Ej. Laura Martínez Pérez"
                          className="mt-1.5 w-full min-h-[44px] rounded-lg border border-[#CED4DA] bg-white px-3.5 text-sm text-[#1D2125] focus:border-[#0F6CBF] focus:outline-hidden"
                        />
                        <p className="mt-1.5 text-[11px] leading-relaxed text-[#6A737B]">
                          Confirma quién lidera {grupo} · {equipo}. Recuperaremos automáticamente a tus compañeros y calificaciones sin volver a escribirlos.
                        </p>
                      </div>
                    </div>
                  ) : (
                    selectedGradeInfo.active && (
                      <div className="rounded-xl border border-[#DEE2E6] bg-white p-4 space-y-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DEE2E6] pb-2.5">
                          <span className="text-xs font-bold text-[#0F6CBF]">
                            2. Integrantes del equipo
                          </span>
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
                          <label
                            htmlFor="login-integrantes"
                            className="flex items-center gap-1.5 text-xs font-semibold text-[#1D2125]"
                          >
                            <Users className="h-3.5 w-3.5 text-[#0F6CBF]" aria-hidden="true" />
                            <span>Compañeros del equipo (separados por coma) *</span>
                          </label>
                          <textarea
                            id="login-integrantes"
                            rows={2}
                            value={integrantes}
                            onChange={(e) => setIntegrantes(e.target.value)}
                            placeholder="Ej. Carlos Pérez Ruiz, Ana Gómez Díaz, Luis Morales Sosa, Sofía Ruiz León"
                            className="mt-1.5 w-full rounded-lg border border-[#CED4DA] bg-white px-3.5 py-2 text-xs text-[#1D2125] focus:border-[#0F6CBF] focus:outline-hidden"
                          />
                          <p className="mt-1.5 text-[11px] leading-relaxed text-[#6A737B]">
                            El Jefe ya cuenta como #1. Equipos de {TEAM_STANDARD_MEMBERS} estudiantes
                            (mínimo {TEAM_MIN_MEMBERS}, o hasta {TEAM_MAX_MEMBERS} si queda alguien sin
                            equipo). Al registrarse queda bloqueado hasta el cierre del curso.
                          </p>
                        </div>

                        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/80 p-3 text-[11px] leading-relaxed text-amber-950">
                          <ShieldAlert
                            className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                            aria-hidden="true"
                          />
                          <p>
                            <strong>Evaluación oficial activa (20 pts de Pregunta 4):</strong> no abras
                            cuestionarios solo por curiosear. En el 1.er intento cada error pierde{' '}
                            <strong>1 pt</strong> y solo existe <strong>1 reintento</strong> con
                            penalización de <strong>-0.5 pts</strong>. Únicamente el profesor puede
                            reiniciar un registro o avance.
                          </p>
                        </div>
                      </div>
                    )
                  )}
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
              Si la ventana emergente de Google no abre (sin VPN o dentro de vista previa), entra
              directo abajo sin VPN con usuario{' '}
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

        {renderServerWakeNotice(true)}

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
                <span className="tabular-nums">
                  {serverWakeState.phase === 'waking'
                    ? `Despertando servidor (${serverWakeState.elapsedSeconds}s)...`
                    : 'Verificando acceso...'}
                </span>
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

      {/* Bloque Modular de Novedades de Evaluación Final (solo visible al elegir 12mo grado) */}
      {(mode === 'estudiante' || IS_STUDENT_ONLY) && selectedGradeInfo.active && !serverClosedForStudents && (
        <div className="mt-5 rounded-xl border border-[#B8D7F4] bg-[#F5F9FE] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCEBFA] pb-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#0F6CBF]">
                Novedades · 12mo Grado
              </p>
              <h3 className="font-display text-sm font-bold text-[#1D2125]">
                Evaluación Final sobre 100 pts
              </h3>
            </div>
            <span className="font-mono text-xs font-bold text-[#0F6CBF] tabular-nums">
              Ciberseguridad
            </span>
          </div>

          <dl className="divide-y divide-[#DCEBFA] text-xs">
            <div className="flex items-center justify-between gap-3 py-1.5">
              <dt className="text-[#495057]">Teoría y desarrollo del proyecto</dt>
              <dd className="font-mono font-bold text-[#1D2125] tabular-nums">40 pts</dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-1.5">
              <dt className="text-[#495057]">Defensa oral del equipo</dt>
              <dd className="font-mono font-bold text-[#1D2125] tabular-nums">60 pts</dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-1.5">
              <dt className="text-[#495057]">Pregunta 4 integrada (Quizzes, Tareas y Foro)</dt>
              <dd className="font-mono font-bold text-[#0F6CBF] tabular-nums">hasta 20 pts</dd>
            </div>
          </dl>

          <p className="text-[11px] leading-relaxed text-[#495057]">
            Incluye foro tipo chat con hilos moderados, laboratorio de phishing, sincronización al
            reconectar sin consumo de datos de fondo y verificación antiduplicados al subir el
            Proyecto Final.
          </p>
        </div>
      )}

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
    </>
  );

  const grade12 = GRADE_LEVELS.find((g) => g.id === '12mo') || GRADE_LEVELS[0];
  const grade11 = GRADE_LEVELS.find((g) => g.id === '11no') || GRADE_LEVELS[1];
  const grade10 = GRADE_LEVELS.find((g) => g.id === '10mo') || GRADE_LEVELS[2];

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-col">
      {IS_ADMIN_ONLY && (
        <header className="sticky top-0 z-30 border-b border-[#E4E6EB] bg-white pt-safe shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
            <div className="flex items-center gap-2.5 min-w-0 select-none">
              <img
                src={appBadgeIcon}
                alt="Logo Admin IPU"
                referrerPolicy="no-referrer"
                className="h-9 w-9 shrink-0 rounded-full object-cover shadow-xs ring-1 ring-slate-200/80"
              />
              <div className="min-w-0">
                <span className="block truncate font-display text-lg font-extrabold tracking-tight text-[#0F6CBF] whitespace-nowrap">
                  Admin IPU
                </span>
                <span className="hidden sm:block text-[11px] font-medium text-[#65676B] whitespace-nowrap">
                  {INSTITUTION_NAME} · Gestión Docente
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <PWAInstallButton variant="header" />
            </div>
          </div>
        </header>
      )}

      {/* Main Content */}
      <main className="flex flex-1 flex-col">
        {/* Full-Width School-Wide Teleformación Hero Cover */}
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

          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#071529]/95 via-[#0A203E]/80 to-[#0A203E]/20"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-[#061326]/75 via-transparent to-[#061224]/92"
          />

          {/* Integrated Top Bar Inside Hero Image for Aula IPU */}
          {!IS_ADMIN_ONLY && (
            <div className="relative z-10 pt-safe">
              <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 pt-3.5 sm:gap-3 sm:px-6 sm:pt-5">
                <div className="flex items-center gap-2.5 select-none shrink-0">
                  <img
                    src={appBadgeIcon}
                    alt="Icono Aula IPU"
                    referrerPolicy="no-referrer"
                    className="h-9 w-9 sm:h-10 sm:w-10 shrink-0 rounded-full object-cover shadow-md ring-1 ring-white/30"
                  />
                  <span className="font-display text-base font-extrabold tracking-tight text-white whitespace-nowrap drop-shadow-xs">
                    Aula IPU
                  </span>
                </div>

                <nav
                  aria-label="Secciones de la plataforma"
                  className="hidden md:flex items-center gap-6 rounded-full border border-white/15 bg-[#081A36]/55 px-5 py-2 text-xs font-semibold text-slate-100 backdrop-blur-md"
                >
                  <a
                    href="#como-funciona"
                    className="whitespace-nowrap shrink-0 transition-colors hover:text-[#FFB870]"
                  >
                    Cómo funciona
                  </a>
                  <a
                    href="#grados"
                    className="whitespace-nowrap shrink-0 transition-colors hover:text-[#FFB870]"
                  >
                    Grados
                  </a>
                </nav>

                <div className="flex items-center gap-2 shrink-0">
                  <PWAInstallButton variant="hero" />
                  <button
                    type="button"
                    onClick={() => openStudentModal()}
                    className="inline-flex min-h-[40px] sm:min-h-[42px] items-center gap-1.5 rounded-full bg-[#F98012] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#DF6D08] active:scale-[0.98] whitespace-nowrap shrink-0 sm:text-sm"
                  >
                    <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Acceder</span>
                  </button>
                  {ALLOW_ADMIN_UI && (
                    <button
                      type="button"
                      aria-label="Opciones"
                      onClick={handleCamouflagedAdminTap}
                      className={`flex h-10 w-10 items-center justify-center rounded-full border transition backdrop-blur-xs shrink-0 ${
                        mode === 'profesor'
                          ? 'border-white/40 bg-white/25 text-white'
                          : 'border-white/20 bg-white/15 text-white/85 hover:bg-white/25 hover:text-white'
                      }`}
                    >
                      <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          <div
            className={`relative z-10 mx-auto max-w-6xl px-4 sm:px-6 ${
              IS_ADMIN_ONLY ? 'py-10 sm:py-14 lg:py-16' : 'pt-8 pb-10 sm:pt-10 sm:pb-14 lg:pt-12 lg:pb-16'
            }`}
          >
            <div className="max-w-2xl">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#FFB870]">
                {IS_ADMIN_ONLY
                  ? 'Consola de Administración · Aula Virtual IPU'
                  : 'Plataforma de Teleformación Escolar'}
              </p>
              <h1 className="mt-2.5 font-display text-2xl font-bold tracking-tight text-white sm:text-4xl lg:text-[2.65rem] lg:leading-[1.12] text-balance">
                {IS_ADMIN_ONLY
                  ? `Gestión Docente del ${INSTITUTION_NAME}`
                  : 'Campus Digital de Aprendizaje'}
              </h1>
              <p className="mt-3.5 max-w-xl text-sm leading-relaxed text-slate-100/95 sm:text-[15px]">
                {IS_ADMIN_ONLY ? (
                  <>
                    Panel privado de administración para el <strong>{PROFESSOR_NAME}</strong>.
                    Controla la apertura del aula estudiantil, contraseñas de grupos, contenidos,
                    calificaciones y proyectos finales sobre la misma base de datos compartida.
                  </>
                ) : (
                  <>
                    Entorno virtual del preuniversitario para cursos por grado, guías descargables,
                    evaluaciones prácticas, foro colaborativo y entrega de proyectos por equipo,
                    online y sin conexión.
                  </>
                )}
              </p>

              {!IS_ADMIN_ONLY && (
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => openStudentModal('12mo')}
                    className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#F98012] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#DF6D08] active:scale-[0.98] whitespace-nowrap shrink-0"
                  >
                    <span>
                      {savedTeamLock
                        ? `Continuar (${savedTeamLock.grupo} · ${savedTeamLock.equipo})`
                        : 'Registrarse y entrar al Aula'}
                    </span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <a
                    href="#grados"
                    className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-4 py-3 text-xs font-semibold text-white backdrop-blur-xs transition hover:bg-white/20 whitespace-nowrap shrink-0"
                  >
                    <span>Explorar grados del centro</span>
                  </a>
                </div>
              )}

              {/* Quiet architectural metrics along hairline rule */}
              <div className="mt-8 grid grid-cols-3 gap-4 border-t border-white/15 pt-4 max-w-xl">
                {IS_ADMIN_ONLY ? (
                  <>
                    <div>
                      <p className="font-display text-sm font-bold text-white sm:text-base">
                        Control Total
                      </p>
                      <p className="text-[11px] text-slate-300">Cierre y claves grupales</p>
                    </div>
                    <div>
                      <p className="font-display text-sm font-bold text-white sm:text-base tabular-nums">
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
                      <p className="font-display text-sm font-bold text-white sm:text-base tabular-nums">
                        3 Grados
                      </p>
                      <p className="text-[11px] text-slate-300">10mo · 11no · 12mo grado</p>
                    </div>
                    <div>
                      <p className="font-display text-sm font-bold text-white sm:text-base">
                        Modo Offline
                      </p>
                      <p className="text-[11px] text-slate-300">Sincroniza al reconectar</p>
                    </div>
                    <div>
                      <p className="font-display text-sm font-bold text-white sm:text-base">
                        Por Equipos
                      </p>
                      <p className="text-[11px] text-slate-300">Quizzes, Tareas y Foro</p>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>

        {IS_ADMIN_ONLY ? (
          /* Admin Console Direct Workspace (unchanged direct access for teacher) */
          <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:py-9 space-y-5">
            {renderServerWakeNotice(false)}
            <PWAInstallBanner compact />
            <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
              <section className="order-2 lg:order-1 lg:col-span-6 space-y-5">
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
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#CED4DA] bg-[#F8F9FA] px-3 py-1.5 text-xs font-semibold text-[#1D2125] hover:bg-[#E9ECEF] disabled:opacity-60 whitespace-nowrap"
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
              </section>

              <section className="order-1 lg:order-2 lg:col-span-6">
                <div className="rounded-2xl border border-[#DEE2E6] bg-white p-6 sm:p-7">
                  <h2 className="font-display text-xl font-bold text-[#1D2125]">
                    Acceso Administrativo
                  </h2>
                  <p className="mt-1 mb-5 text-xs text-[#6A737B]">
                    Acceso protegido sin VPN con credenciales del docente o cuenta Google
                  </p>
                  {renderAccessFormBody()}
                </div>
              </section>
            </div>
          </div>
        ) : (
          /* Clean, Modern School-Wide Public Landing for Aula IPU */
          <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10 space-y-10">
            {renderServerWakeNotice(false)}
            {teamResetNotice && (
              <div
                role="status"
                className="rounded-2xl border border-[#B8DAFF] bg-[#EBF4FD] p-4 sm:p-5 flex items-start justify-between gap-3 text-xs text-[#0B4A85]"
              >
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[#0F6CBF]">
                    Registro del equipo reiniciado por el docente
                  </p>
                  <p className="leading-relaxed">{teamResetNotice}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setTeamResetNotice(null)}
                  aria-label="Cerrar aviso"
                  className="rounded-lg p-1.5 text-[#0F6CBF] hover:bg-white/70 shrink-0"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
            <PWAInstallBanner />
            {/* Server Closed Banner when the teacher closed student access */}
            {serverClosedForStudents && (
              <div
                role="status"
                className="rounded-2xl border border-red-200 bg-red-50/90 p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3">
                  <ShieldAlert className="h-5 w-5 shrink-0 text-red-700 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-bold text-red-950">
                      El Aula Virtual está cerrada temporalmente por el docente
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-red-900">
                      No se admiten registros ni entregas hasta que el profesor habilite un nuevo
                      período de trabajo.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={checkingServerStatus}
                  onClick={() => void refreshServerAvailability()}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-red-300 bg-white px-3.5 py-2 text-xs font-semibold text-red-800 hover:bg-red-100 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${checkingServerStatus ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>
                    {checkingServerStatus
                      ? 'Verificando...'
                      : 'Comprobar si el profesor abrió un nuevo curso'}
                  </span>
                </button>
              </div>
            )}

            {/* Section 1 (Centerpiece): Autonomous Teleformación Carousel */}
            <section
              id="como-funciona"
              aria-labelledby="como-funciona-heading"
              onMouseEnter={() => setCarouselPaused(true)}
              onMouseLeave={() => setCarouselPaused(false)}
              onTouchStart={(e) => {
                setCarouselPaused(true);
                touchStartXRef.current = e.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(e) => {
                const startX = touchStartXRef.current;
                const endX = e.changedTouches[0]?.clientX;
                touchStartXRef.current = null;
                setCarouselPaused(false);
                if (startX === null || endX === undefined) return;
                const delta = endX - startX;
                if (Math.abs(delta) > 40) {
                  goToSlide(delta < 0 ? activeSlide + 1 : activeSlide - 1);
                }
              }}
              className="scroll-mt-20 rounded-2xl border border-[#DEE2E6] bg-white p-5 sm:p-7 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F6CBF]">
                    Dinámica del Campus Virtual
                  </p>
                  <h2
                    id="como-funciona-heading"
                    className="mt-1 font-display text-xl font-bold text-[#1D2125] sm:text-2xl text-balance"
                  >
                    Cómo funciona la teleformación en el IPU
                  </h2>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-xs font-semibold text-[#6A737B] tabular-nums mr-1">
                    0{activeSlide + 1} / 0{TELEFORMACION_SLIDES.length}
                  </span>
                  <button
                    type="button"
                    aria-label="Paso anterior"
                    onClick={() => goToSlide(activeSlide - 1)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#DEE2E6] bg-[#F8F9FA] text-[#495057] transition hover:bg-[#E9ECEF] hover:text-[#1D2125]"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Siguiente paso"
                    onClick={() => goToSlide(activeSlide + 1)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#DEE2E6] bg-[#F8F9FA] text-[#495057] transition hover:bg-[#E9ECEF] hover:text-[#1D2125]"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Autonomous Sliding Carousel Track */}
              <div
                role="region"
                aria-roledescription="carousel"
                aria-label="Funcionamiento de la teleformación en el IPU"
                className="overflow-hidden rounded-xl border border-[#E9ECEF] bg-[#F8F9FA]"
              >
                <div
                  className={`flex transition-transform duration-500 ease-out ${
                    SLIDE_TRANSLATE_CLASSES[activeSlide] || 'translate-x-0'
                  }`}
                >
                  {TELEFORMACION_SLIDES.map((slide) => {
                    const SlideIcon = slide.icon;
                    return (
                      <article
                        key={slide.step}
                        className="w-full shrink-0 p-5 sm:p-7 flex flex-col justify-between gap-4"
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex items-start gap-3.5">
                            <div
                              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${slide.accentBg} ${slide.accentText}`}
                            >
                              <SlideIcon className="h-6 w-6" aria-hidden="true" />
                            </div>
                            <div>
                              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#6A737B]">
                                Paso {slide.step} · {slide.tag}
                              </p>
                              <h3 className="mt-0.5 font-display text-base font-bold text-[#1D2125] sm:text-xl">
                                {slide.title}
                              </h3>
                            </div>
                          </div>
                          <span className="hidden sm:block font-mono text-3xl font-bold text-[#DEE2E6] select-none tabular-nums">
                            {slide.step}
                          </span>
                        </div>

                        <p className="max-w-3xl text-xs leading-relaxed text-[#495057] sm:text-sm">
                          {slide.description}
                        </p>

                        <div className="flex items-center gap-2 border-t border-[#E9ECEF] pt-3.5 text-xs font-medium text-[#0F6CBF]">
                          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{slide.highlight}</span>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>

              {/* Interactive Carousel Step Tabs */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {TELEFORMACION_SLIDES.map((slide, idx) => {
                  const isCurrent = idx === activeSlide;
                  return (
                    <button
                      key={slide.step}
                      type="button"
                      aria-current={isCurrent ? 'step' : undefined}
                      onClick={() => goToSlide(idx)}
                      className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-xs transition whitespace-nowrap ${
                        isCurrent
                          ? 'border-[#0F6CBF] bg-[#EBF4FD] font-bold text-[#0F6CBF]'
                          : 'border-[#DEE2E6] bg-white font-medium text-[#6A737B] hover:border-[#CED4DA] hover:text-[#1D2125]'
                      }`}
                    >
                      <span className="font-mono text-[11px] tabular-nums">{slide.step}</span>
                      <span className="truncate">{slide.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Section 2: Compact School Grade Access Strip */}
            <section id="grados" aria-labelledby="grados-heading" className="scroll-mt-20 space-y-4">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F6CBF]">
                    Acceso Modular por Grados
                  </p>
                  <h2
                    id="grados-heading"
                    className="mt-0.5 font-display text-lg font-bold text-[#1D2125] sm:text-xl"
                  >
                    Elige tu año escolar para ingresar
                  </h2>
                </div>
                <p className="text-xs text-[#6A737B]">
                  Al seleccionar <strong className="text-[#1D2125]">12mo grado</strong> verás el
                  detalle de la Evaluación Final dentro del acceso estudiantil.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                {/* 12mo Grado */}
                <article className="rounded-2xl border border-[#B8D7F4] bg-white p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-emerald-700 flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>12mo Grado · Activo</span>
                    </p>
                    <h3 className="font-display text-base font-bold text-[#1D2125]">
                      Ciberseguridad y Evaluación Final
                    </h3>
                    <p className="text-xs leading-relaxed text-[#6A737B]">
                      Grupos 12mo 1 – 12mo 4 · {PROFESSOR_NAME}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openStudentModal('12mo')}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F6CBF] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#0B5699] whitespace-nowrap"
                  >
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Entrar a 12mo grado</span>
                  </button>
                </article>

                {/* 11no Grado */}
                <article className="rounded-2xl border border-[#DEE2E6] bg-white p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#C85A00] flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>11no Grado · En preparación</span>
                    </p>
                    <h3 className="font-display text-base font-bold text-[#1D2125]">
                      Espacio reservado
                    </h3>
                    <p className="text-xs leading-relaxed text-[#6A737B]">{grade11.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openStudentModal('11no')}
                    className="inline-flex min-h-[40px] w-full items-center justify-center rounded-lg border border-[#CED4DA] bg-[#F8F9FA] px-3 py-2 text-xs font-semibold text-[#1D2125] transition hover:bg-[#E9ECEF] whitespace-nowrap"
                  >
                    Ver estado
                  </button>
                </article>

                {/* 10mo Grado */}
                <article className="rounded-2xl border border-[#DEE2E6] bg-white p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#C85A00] flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>10mo Grado · En preparación</span>
                    </p>
                    <h3 className="font-display text-base font-bold text-[#1D2125]">
                      Espacio reservado
                    </h3>
                    <p className="text-xs leading-relaxed text-[#6A737B]">{grade10.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openStudentModal('10mo')}
                    className="inline-flex min-h-[40px] w-full items-center justify-center rounded-lg border border-[#CED4DA] bg-[#F8F9FA] px-3 py-2 text-xs font-semibold text-[#1D2125] transition hover:bg-[#E9ECEF] whitespace-nowrap"
                  >
                    Ver estado
                  </button>
                </article>
              </div>
            </section>
          </div>
        )}
      </main>

      {/* Ventana Emergente (Modal) de Acceso Estudiantil / Docente camuflado */}
      {!IS_ADMIN_ONLY && isAccessModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="access-modal-title"
          onClick={() => setIsAccessModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#071529]/70 p-3 sm:p-5 backdrop-blur-[2px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[#DEE2E6] bg-white shadow-2xl"
          >
            <div className="sticky top-0 z-20 flex items-start justify-between gap-4 border-b border-[#DEE2E6] bg-white px-5 py-4 sm:px-6">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F6CBF]">
                  {mode === 'estudiante' || IS_STUDENT_ONLY
                    ? INSTITUTION_NAME
                    : 'Acceso Privado'}
                </p>
                <h2
                  id="access-modal-title"
                  className="mt-0.5 font-display text-lg font-bold text-[#1D2125] sm:text-xl"
                >
                  {mode === 'estudiante' || IS_STUDENT_ONLY
                    ? 'Acceso Estudiantil'
                    : 'Acceso Administrativo'}
                </h2>
                <p className="mt-0.5 text-xs text-[#6A737B]">
                  {mode === 'estudiante' || IS_STUDENT_ONLY
                    ? 'Registra o identifica tu grado, grupo y equipo de trabajo'
                    : 'Acceso protegido sin VPN con credenciales del docente o cuenta Google'}
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar ventana de acceso"
                onClick={() => setIsAccessModalOpen(false)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#DEE2E6] bg-[#F8F9FA] text-[#495057] transition hover:bg-[#E9ECEF] hover:text-[#1D2125]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="px-5 py-5 sm:px-6">{renderAccessFormBody()}</div>
          </div>
        </div>
      )}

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
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 font-semibold transition disabled:opacity-60 whitespace-nowrap ${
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
