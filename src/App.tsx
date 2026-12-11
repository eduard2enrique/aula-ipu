import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ClipboardList,
  GraduationCap,
  Home,
  LogOut,
  MessageSquare,
  RefreshCw,
  Shield,
  Users,
  Award,
  ChevronRight,
  ChevronDown,
  SlidersHorizontal,
  FileText,
  Download,
  ExternalLink,
  Eye,
  X,
  Undo2,
} from 'lucide-react';
import {
  APP_VERSION,
  calculatePregunta4Base20,
  CYBERSECURITY_COURSE,
  evaluateForumTeamScore,
  evaluateTaskAutoScore,
  extractMemberSet,
  getPregunta4Breakdown,
  INITIAL_FORUM_POSTS,
  INITIAL_PARTICIPANTS,
  INITIAL_SUBMISSIONS,
  INSTITUTION_NAME,
  PREGUNTA4_FORUM_MAX_PTS,
  PREGUNTA4_FORUM_UNIT_PTS,
  PREGUNTA4_QUIZ_TOTAL,
  PREGUNTA4_TASK_TOTAL,
  PROFESSOR_NAME,
  TASK_LMS_CRITERIA,
} from './data/cybersecurityCourse';
import { TELEFORMACION_COURSE } from './data/teleformacionCourse';
import appBadgeIcon from './assets/images/aula_ipu_badge.png';
import {
  addLocalTeamPenalty,
  buildForumWebSocketUrl,
  clearAllLocalTeamLocks,
  clearAllLocalTeamPenalties,
  clearAllRecordsInSheets,
  deleteForumPostFromSheets,
  fetchCourseDetailsFromSheets,
  fetchCoursesFromSheets,
  fetchFinalProjectsFromSheets,
  fetchForumPostsFromSheets,
  fetchServerStatus,
  fetchSubmissionsFromSheets,
  fetchTeamRegistryFromSheets,
  getLocalServerClosedFlag,
  getLocalTeamPenalty,
  getPrimaryLocalTeamLock,
  getSessionTokenInMemory,
  isSafePdfReference,
  logoutFromClassroom,
  markManualLogout,
  moderateForumPost,
  reactForumPost,
  registerTeamSessionInSheets,
  resetLocalTeamLock,
  resetTeamProgressInSheets,
  restoreSessionFromServer,
  setLocalTeamPenalty,
  storeTeamResetNotice,
  tryExtendedAction,
  warmUpClassroomServer,
  wasManualLogout,
  type RemoteForumRow,
  type ServerTeamResetState,
} from './services/appsScriptApi';
import { useAuth } from './context/AuthContext';
import type {
  Assignment,
  Course,
  FinalProjectSubmission,
  ForumPost,
  ForumPostEstado,
  ForumReactionKey,
  Lesson,
  MoodleEvidenceSnapshot,
  PdfResource,
  PendingSyncItem,
  ProjectRubricCriterion,
  QuizAttempt,
  QuizQuestion,
  Submission,
  TeamResetMode,
  TeamResetRecordIds,
  TeamSessionRecord,
  UploadControlConfig,
  UserSession,
} from './types/moodle';
import { ALLOW_ADMIN_UI, IS_ADMIN_ONLY, IS_STUDENT_ONLY, STORAGE_NS } from './config/appMode';
import { LoginView } from './components/LoginView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallBanner, PWAInstallButton } from './components/PWAInstallButton';
import { ProfessorLogo } from './components/ProfessorLogo';
import { LessonDiagram } from './components/LessonDiagram';
import { QuizPlayer } from './components/QuizPlayer';
import { ModernSelect } from './components/ModernSelect';
import type { ForumSubmitPayload, ForumSubmitResult } from './components/ForumSection';
import {
  checkUpdateSilently,
  consumeJustUpdatedBanner,
  performSafeUpdateCheck,
} from './utils/appUpdater';

declare const __APP_MODE__: 'student' | 'admin' | 'full' | undefined;

const FinalProjectSection = React.lazy(() =>
  import('./components/FinalProjectSection').then((m) => ({ default: m.FinalProjectSection }))
);
const ForumSection = React.lazy(() =>
  import('./components/ForumSection').then((m) => ({ default: m.ForumSection }))
);
const PasswordLab = React.lazy(() =>
  import('./components/PasswordLab').then((m) => ({ default: m.PasswordLab }))
);
const TeacherPanel =
  typeof __APP_MODE__ !== 'undefined' && __APP_MODE__ === 'student'
    ? null
    : React.lazy(() => import('./components/TeacherPanel').then((m) => ({ default: m.TeacherPanel })));

type MainView = 'inicio' | 'curso' | 'foro' | 'notas' | 'docente';
type CourseTab =
  | 'contenido'
  | 'tareas'
  | 'proyecto'
  | 'foro'
  | 'calificaciones'
  | 'participantes';

const STORAGE_KEYS = {
  session: `${STORAGE_NS}session_v1`,
  completedLessons: `${STORAGE_NS}completed_lessons_v1`,
  quizAttempts: `${STORAGE_NS}quiz_attempts_v1`,
  labDone: `${STORAGE_NS}lab_done_v1`,
  submissions: `${STORAGE_NS}submissions_v1`,
  forum: `${STORAGE_NS}forum_v1`,
  seenForumIds: `${STORAGE_NS}forum_seen_v1`,
  deletedForum: `${STORAGE_NS}deleted_forum_v1`,
  extraCourses: `${STORAGE_NS}extra_courses_v1`,
  customPdfs: `${STORAGE_NS}custom_pdfs_v1`,
  customTasks: `${STORAGE_NS}custom_tasks_v1`,
  customQuizzes: `${STORAGE_NS}custom_quizzes_v1`,
  finalProjects: `${STORAGE_NS}final_projects_v1`,
  uploadConfig: `${STORAGE_NS}upload_config_v1`,
  studentTeam: `${STORAGE_NS}student_team_v1`,
  studentMember: `${STORAGE_NS}student_member_v1`,
  pendingSyncQueue: `${STORAGE_NS}pending_sync_v1`,
  profReturnSession: `${STORAGE_NS}prof_return_session_v1`,
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null || parsed === undefined) return fallback;
    if (Array.isArray(fallback)) {
      if (!Array.isArray(parsed)) return fallback;
      return parsed.filter((item) => item !== null && item !== undefined) as unknown as T;
    }
    if (typeof fallback === 'object' && fallback !== null) {
      if (typeof parsed !== 'object' || Array.isArray(parsed)) return fallback;
      return parsed as T;
    }
    if (typeof fallback === 'boolean' && typeof parsed !== 'boolean') return fallback;
    if (typeof fallback === 'string' && typeof parsed !== 'string') return fallback;
    if (typeof fallback === 'number' && (typeof parsed !== 'number' || Number.isNaN(parsed))) {
      return fallback;
    }
    return parsed as T;
  } catch {
    return fallback;
  }
}

function sanitizeSessionForStorage(session: UserSession): UserSession {
  const { token: _omitToken, ...rest } = session;
  return rest;
}

function readProfReturnSession(): UserSession | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEYS.profReturnSession);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserSession;
    return parsed && parsed.rol === 'profesor' ? sanitizeSessionForStorage(parsed) : null;
  } catch {
    return null;
  }
}

function encodeForumReplyMessage(text: string, parentId?: string): string {
  const clean = text.trim();
  return parentId ? `[[reply:${parentId}]] ${clean}` : clean;
}

function decodeForumReplyMessage(raw: string): { parentId?: string; mensaje: string } {
  const match = raw.match(/^\[\[reply:([^\]]+)\]\]\s*([\s\S]*)$/);
  if (match && match[1]) {
    return {
      parentId: match[1].trim(),
      mensaje: match[2].trim(),
    };
  }
  return { mensaje: raw };
}

function toEmbeddablePdfUrl(url: string): string {
  if (url.startsWith('data:application/pdf')) return url;
  // Convert Google Drive /file/d/<ID>/view to /file/d/<ID>/preview for inline viewer
  const driveMatch = url.match(/https:\/\/drive\.google\.com\/file\/d\/([^/]+)/i);
  if (driveMatch && driveMatch[1]) {
    return `https://drive.google.com/file/d/${driveMatch[1]}/preview`;
  }
  return url;
}

function formatDeadlineInfo(
  uploadConfig: UploadControlConfig,
  userDeadline?: string,
  studentGroup?: string
): { label: string; statusText: string; urgent: boolean; closed: boolean } {
  const candidate = uploadConfig.fechaLimite || userDeadline || '';
  const ms = candidate ? Date.parse(candidate) : NaN;
  const formatted = !candidate
    ? 'Fin del período académico'
    : Number.isNaN(ms)
    ? candidate
    : new Date(ms).toLocaleString('es-ES', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

  const groupNorm = (studentGroup || '').trim().toLowerCase().replace(/\s+/g, '');
  const isGroupClosed = Boolean(
    groupNorm &&
      (uploadConfig.gruposCerrados || []).some(
        (g) => g.trim().toLowerCase().replace(/\s+/g, '') === groupNorm
      )
  );
  if (!uploadConfig.abierta || isGroupClosed) {
    return {
      label: formatted,
      statusText: isGroupClosed
        ? `Subidas cerradas para ${studentGroup}`
        : 'Recepción cerrada por el docente',
      urgent: true,
      closed: true,
    };
  }
  if (!Number.isNaN(ms)) {
    const diffMs = ms - Date.now();
    if (diffMs <= 0) {
      return {
        label: formatted,
        statusText: 'Plazo vencido · Subidas bloqueadas',
        urgent: true,
        closed: true,
      };
    }
    const diffHours = Math.ceil(diffMs / (1000 * 60 * 60));
    if (diffHours <= 48) {
      return {
        label: formatted,
        statusText: `Quedan ${diffHours} h · Entrega próxima`,
        urgent: true,
        closed: false,
      };
    }
    const diffDays = Math.ceil(diffHours / 24);
    return {
      label: formatted,
      statusText: `Recepción abierta · Quedan ${diffDays} días`,
      urgent: false,
      closed: false,
    };
  }
  return {
    label: formatted,
    statusText: 'Recepción abierta para tu grupo',
    urgent: false,
    closed: false,
  };
}

export default function App() {
  const { signOutFirebase } = useAuth();
  const [returnableProfSession, setReturnableProfSession] = useState<UserSession | null>(() =>
    readProfReturnSession()
  );
  const [user, setUser] = useState<UserSession | null>(() => {
    const saved = readStorage<UserSession | null>(STORAGE_KEYS.session, null);
    if (saved && IS_STUDENT_ONLY && saved.rol === 'profesor') {
      try {
        localStorage.removeItem(STORAGE_KEYS.session);
      } catch {
        // Ignore storage error
      }
      return null;
    }
    if (saved && IS_ADMIN_ONLY && saved.rol !== 'profesor' && !readProfReturnSession()) {
      try {
        localStorage.removeItem(STORAGE_KEYS.session);
      } catch {
        // Ignore storage error
      }
      return null;
    }
    if (saved && saved.rol === 'estudiante' && getLocalServerClosedFlag() && !readProfReturnSession()) {
      try {
        localStorage.removeItem(STORAGE_KEYS.session);
        localStorage.removeItem(STORAGE_KEYS.pendingSyncQueue);
      } catch {
        // Ignore storage error
      }
      return null;
    }
    return saved ? sanitizeSessionForStorage(saved) : null;
  });
  const [mainView, setMainView] = useState<MainView>(() =>
    IS_ADMIN_ONLY ? 'docente' : 'inicio'
  );
  const [courseTab, setCourseTab] = useState<CourseTab>('contenido');
  const [sheetsCourses, setSheetsCourses] = useState<Course[]>([]);
  const [extraCourses, setExtraCourses] = useState<Course[]>(() =>
    readStorage<Course[]>(STORAGE_KEYS.extraCourses, [])
  );
  const [customPdfs, setCustomPdfs] = useState<PdfResource[]>(() =>
    readStorage<PdfResource[]>(STORAGE_KEYS.customPdfs, [])
  );
  const [customTasks, setCustomTasks] = useState<Assignment[]>(() =>
    readStorage<Assignment[]>(STORAGE_KEYS.customTasks, [])
  );
  const [customQuizzes, setCustomQuizzes] = useState<Record<string, QuizQuestion[]>>(() =>
    readStorage<Record<string, QuizQuestion[]>>(STORAGE_KEYS.customQuizzes, {})
  );
  const [remoteLessons, setRemoteLessons] = useState<Lesson[]>([]);
  const [remotePdfs, setRemotePdfs] = useState<PdfResource[]>([]);
  const [remoteTasks, setRemoteTasks] = useState<Assignment[]>([]);
  const [remoteQuizzes, setRemoteQuizzes] = useState<Record<string, QuizQuestion[]>>({});

  const [selectedCourseId, setSelectedCourseId] = useState<string | number>(
    CYBERSECURITY_COURSE.id
  );
  const [selectedLessonId, setSelectedLessonId] = useState<string>('clase-1');
  const [activePdfPreview, setActivePdfPreview] = useState<PdfResource | null>(null);
  const [collapsedTopics, setCollapsedTopics] = useState<Record<string, boolean>>({});
  const [expandedTaskIds, setExpandedTaskIds] = useState<Record<string, boolean>>({});
  const [lessonCheckState, setLessonCheckState] = useState<Record<string, Record<number, boolean>>>({});
  const [syncing, setSyncing] = useState(false);
  const [gradesRefreshToast, setGradesRefreshToast] = useState<string | null>(null);
  const [syncWarningMsg, setSyncWarningMsg] = useState<string | null>(null);

  const [completedLessons, setCompletedLessons] = useState<string[]>(() =>
    readStorage<string[]>(STORAGE_KEYS.completedLessons, [])
  );
  const [quizAttempts, setQuizAttempts] = useState<Record<string, QuizAttempt>>(() =>
    readStorage<Record<string, QuizAttempt>>(STORAGE_KEYS.quizAttempts, {})
  );
  const [labCompleted, setLabCompleted] = useState<boolean>(() =>
    readStorage<boolean>(STORAGE_KEYS.labDone, false)
  );
  const [submissions, setSubmissions] = useState<Submission[]>(() =>
    readStorage<Submission[]>(STORAGE_KEYS.submissions, INITIAL_SUBMISSIONS)
  );
  const [forumPosts, setForumPosts] = useState<ForumPost[]>(() =>
    readStorage<ForumPost[]>(STORAGE_KEYS.forum, INITIAL_FORUM_POSTS)
  );
  const [seenForumIds, setSeenForumIds] = useState<string[]>(() =>
    readStorage<string[]>(
      STORAGE_KEYS.seenForumIds,
      INITIAL_FORUM_POSTS.map((p) => p.id)
    )
  );
  const [deletedForumIds, setDeletedForumIds] = useState<string[]>(() =>
    readStorage<string[]>(STORAGE_KEYS.deletedForum, [])
  );
  const deletedForumRef = useRef<string[]>(deletedForumIds);
  deletedForumRef.current = deletedForumIds;
  const [finalProjects, setFinalProjects] = useState<FinalProjectSubmission[]>(() =>
    readStorage<FinalProjectSubmission[]>(STORAGE_KEYS.finalProjects, [])
  );
  const [teamRegistry, setTeamRegistry] = useState<TeamSessionRecord[]>([]);
  const [uploadConfig, setUploadConfig] = useState<UploadControlConfig>(() => {
    const saved = readStorage<Partial<UploadControlConfig>>(STORAGE_KEYS.uploadConfig, {});
    return {
      abierta: saved.abierta !== false,
      fechaLimite: saved.fechaLimite || '',
      maxPorGrupo: saved.maxPorGrupo !== undefined ? Number(saved.maxPorGrupo) : 8,
      gruposCerrados: Array.isArray(saved.gruposCerrados) ? saved.gruposCerrados : [],
    };
  });
  const [studentTeam, setStudentTeam] = useState<string>(() =>
    readStorage<string>(STORAGE_KEYS.studentTeam, 'Equipo 1')
  );
  const [studentMemberName, setStudentMemberName] = useState<string>(() =>
    readStorage<string>(STORAGE_KEYS.studentMember, '')
  );

  const [assignmentDrafts, setAssignmentDrafts] = useState<Record<string, string>>({});
  const [assignmentNotices, setAssignmentNotices] = useState<Record<string, string>>({});
  const [taskPasteAlerts, setTaskPasteAlerts] = useState<Record<string, string>>({});
  const [forumDraft, setForumDraft] = useState('');
  const [forumNotice, setForumNotice] = useState<string | null>(null);
  const [forumError, setForumError] = useState<string | null>(null);
  const [courseFilter, setCourseFilter] = useState<'todos' | 'ciberseguridad' | 'teleformacion'>('todos');
  const [pendingSyncQueue, setPendingSyncQueue] = useState<PendingSyncItem[]>(() =>
    readStorage<PendingSyncItem[]>(STORAGE_KEYS.pendingSyncQueue, [])
  );

  const pendingSyncRef = useRef<PendingSyncItem[]>(pendingSyncQueue);
  pendingSyncRef.current = pendingSyncQueue;
  const flushInFlightRef = useRef(false);
  const needsReconnectSyncRef = useRef(
    typeof navigator !== 'undefined' && navigator.onLine === false
  );

  const [justUpdatedVer, setJustUpdatedVer] = useState<string | null>(() =>
    consumeJustUpdatedBanner()
  );
  const [newVersionAvailable, setNewVersionAvailable] = useState<string | null>(null);
  const [applyingInAppUpdate, setApplyingInAppUpdate] = useState(false);

  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('_r') || url.searchParams.has('_rec')) {
        url.searchParams.delete('_r');
        url.searchParams.delete('_rec');
        window.history.replaceState({}, '', url.toString());
      }
    } catch {
      // Ignore URL cleanup
    }
    void checkUpdateSilently().then((res) => {
      if (res.hasUpdate) {
        setNewVersionAvailable(res.remoteVersion || 'nueva');
      }
    });
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const targetColor = !user && !IS_ADMIN_ONLY ? '#07162B' : '#FFFFFF';
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'theme-color');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', targetColor);
  }, [user]);

  const enqueuePendingSync = useCallback((item: PendingSyncItem) => {
    setPendingSyncQueue((prev) => {
      const next = [...prev.filter((p) => p.id !== item.id), item];
      pendingSyncRef.current = next;
      try {
        localStorage.setItem(STORAGE_KEYS.pendingSyncQueue, JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  }, []);

  useEffect(() => {
    try {
      if (user) {
        localStorage.setItem(STORAGE_KEYS.session, JSON.stringify(sanitizeSessionForStorage(user)));
      } else {
        localStorage.removeItem(STORAGE_KEYS.session);
      }
    } catch {
      // Ignore storage error
    }
  }, [user]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.completedLessons, JSON.stringify(completedLessons));
      localStorage.setItem(STORAGE_KEYS.quizAttempts, JSON.stringify(quizAttempts));
      localStorage.setItem(STORAGE_KEYS.labDone, JSON.stringify(labCompleted));
      localStorage.setItem(STORAGE_KEYS.submissions, JSON.stringify(submissions));
      localStorage.setItem(STORAGE_KEYS.forum, JSON.stringify(forumPosts));
      localStorage.setItem(STORAGE_KEYS.seenForumIds, JSON.stringify(seenForumIds));
      localStorage.setItem(STORAGE_KEYS.deletedForum, JSON.stringify(deletedForumIds));
      localStorage.setItem(STORAGE_KEYS.extraCourses, JSON.stringify(extraCourses));
      localStorage.setItem(STORAGE_KEYS.customPdfs, JSON.stringify(customPdfs));
      localStorage.setItem(STORAGE_KEYS.customTasks, JSON.stringify(customTasks));
      localStorage.setItem(STORAGE_KEYS.customQuizzes, JSON.stringify(customQuizzes));
      localStorage.setItem(STORAGE_KEYS.finalProjects, JSON.stringify(finalProjects));
      localStorage.setItem(STORAGE_KEYS.uploadConfig, JSON.stringify(uploadConfig));
      localStorage.setItem(STORAGE_KEYS.studentTeam, JSON.stringify(studentTeam));
      localStorage.setItem(STORAGE_KEYS.studentMember, JSON.stringify(studentMemberName));
      localStorage.setItem(STORAGE_KEYS.pendingSyncQueue, JSON.stringify(pendingSyncQueue));
    } catch {
      // Ignore storage error
    }
  }, [
    completedLessons,
    quizAttempts,
    labCompleted,
    submissions,
    forumPosts,
    seenForumIds,
    deletedForumIds,
    extraCourses,
    customPdfs,
    customTasks,
    customQuizzes,
    finalProjects,
    uploadConfig,
    studentTeam,
    studentMemberName,
    pendingSyncQueue,
  ]);

  const studentSubmitterName = useMemo(() => {
    if (!user) return '';
    if (user.rol === 'profesor') return user.nombre;
    const baseGroup = (user.grupo || user.nombre || '').trim();
    return `${baseGroup} · ${studentTeam}`;
  }, [user, studentTeam]);

  const teamQuizPrefix = useMemo(() => {
    if (!user) return '';
    if (user.rol === 'profesor') return 'profesor';
    const baseGroup = (user.grupo || user.nombre || '').trim();
    return `${baseGroup} · ${studentTeam}`;
  }, [user, studentTeam]);

  const getQuizAttempt = useCallback(
    (lessonId: string): QuizAttempt | undefined => {
      if (teamQuizPrefix && quizAttempts[`${teamQuizPrefix}::${lessonId}`]) {
        return quizAttempts[`${teamQuizPrefix}::${lessonId}`];
      }
      return user?.rol === 'profesor' ? quizAttempts[lessonId] : undefined;
    },
    [quizAttempts, teamQuizPrefix, user]
  );

  const activeTeamQuizAttempts = useMemo(() => {
    const out: Record<string, QuizAttempt> = {};
    const prefix = teamQuizPrefix ? `${teamQuizPrefix}::` : '';
    Object.entries(quizAttempts).forEach(([k, v]) => {
      if (prefix && k.startsWith(prefix)) {
        out[k.slice(prefix.length)] = v;
      } else if (user?.rol === 'profesor' && !k.includes('::')) {
        out[k] = v;
      }
    });
    return out;
  }, [quizAttempts, teamQuizPrefix, user]);

  const flushPendingSyncQueue = useCallback(async () => {
    if (flushInFlightRef.current) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const queue = [...pendingSyncRef.current];
    if (queue.length === 0) return;

    flushInFlightRef.current = true;
    const stillPending: PendingSyncItem[] = [];
    const subIdUpdates: Record<string, string> = {};

    try {
      for (const item of queue) {
        if (item.kind === 'teamSession') {
          const p = item.payload as {
            grupo: string;
            equipo: string;
            jefeEquipo: string;
            integrantes: string;
            token?: string;
          };
          const res = await registerTeamSessionInSheets(p);
          if (!res.ok && !res.unsupportedAction) {
            stillPending.push(item);
          }
        } else if (item.kind === 'extendedAction') {
          const p = item.payload as Record<string, string | number | undefined>;
          let res = await tryExtendedAction({
            ...p,
            token: p.token || getSessionTokenInMemory() || undefined,
          });
          if (!res.synced && res.httpStatus === 401) {
            const refreshed = await restoreSessionFromServer();
            if (refreshed.ok && refreshed.token) {
              res = await tryExtendedAction({ ...p, token: refreshed.token });
            }
          }
          const isPermanentClientReject =
            typeof res.httpStatus === 'number' &&
            res.httpStatus >= 400 &&
            res.httpStatus < 500 &&
            res.httpStatus !== 401 &&
            res.httpStatus !== 408 &&
            res.httpStatus !== 429;
          if (!res.synced && !res.unsupportedAction && !isPermanentClientReject) {
            stillPending.push(item);
          } else if (res.synced && item.localRefId && res.data?.id) {
            subIdUpdates[item.localRefId] = String(res.data.id);
          }
        }
      }

      if (Object.keys(subIdUpdates).length > 0) {
        setSubmissions((prev) =>
          prev.map((s) => (subIdUpdates[s.id] ? { ...s, id: subIdUpdates[s.id] } : s))
        );
      }

      pendingSyncRef.current = stillPending;
      setPendingSyncQueue(stillPending);
      try {
        localStorage.setItem(STORAGE_KEYS.pendingSyncQueue, JSON.stringify(stillPending));
      } catch {
        // Ignore storage error
      }
    } finally {
      flushInFlightRef.current = false;
    }
  }, []);

  const destroyInvalidatedStudentSession = useCallback(() => {
    setUser(null);
    pendingSyncRef.current = [];
    setPendingSyncQueue([]);
    clearAllLocalTeamLocks();
    try {
      localStorage.removeItem(STORAGE_KEYS.session);
      localStorage.removeItem(STORAGE_KEYS.pendingSyncQueue);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const hasTeacherResetTeam = useCallback(
    (
      teamState: ServerTeamResetState | undefined,
      sessionReinicios: number | undefined,
      queue: PendingSyncItem[],
      grupo: string | undefined,
      equipo: string | undefined
    ): boolean => {
      if (!teamState || !grupo || !equipo) return false;
      if (typeof sessionReinicios === 'number' && teamState.reinicios > sessionReinicios) {
        return true;
      }
      if (!teamState.registered) {
        const compact = (s: string) => s.trim().toLowerCase().replace(/\s+/g, '');
        const gNorm = compact(grupo);
        const eNorm = compact(equipo);
        const hasUnsyncedTeamReg = queue.some(
          (item) =>
            item.kind === 'teamSession' &&
            compact(String((item.payload as { grupo?: string }).grupo || '')) === gNorm &&
            compact(String((item.payload as { equipo?: string }).equipo || '')) === eNorm
        );
        if (teamState.reinicios > 0 || !hasUnsyncedTeamReg) {
          return true;
        }
      }
      return false;
    },
    []
  );

  const resetLocalTeamAfterTeacherReset = useCallback(
    (grupo: string, equipo: string, teamState: ServerTeamResetState) => {
      const compact = (s: string) => s.trim().toLowerCase().replace(/\s+/g, '');
      const gNorm = compact(grupo);
      const eNorm = compact(equipo);
      const teamLabelNorm = compact(`${grupo}·${equipo}`);

      resetLocalTeamLock(grupo, equipo);
      setLocalTeamPenalty(grupo, equipo, teamState.penalizacionPts || 0);

      setQuizAttempts((prev) => {
        const next: Record<string, QuizAttempt> = {};
        Object.entries(prev).forEach(([k, v]) => {
          const prefix = k.includes('::') ? compact(k.split('::')[0] || '') : '';
          if (prefix && prefix === teamLabelNorm) {
            return;
          }
          next[k] = v;
        });
        return next;
      });

      setCompletedLessons([]);
      setLabCompleted(false);
      setAssignmentDrafts({});
      setAssignmentNotices({});

      setSubmissions((prev) =>
        prev.filter((s) => compact(s.estudiante_nombre) !== teamLabelNorm)
      );

      setForumPosts((prev) =>
        prev.filter((p) => compact(p.autor) !== teamLabelNorm)
      );

      const nextQueue = pendingSyncRef.current.filter((item) => {
        if (item.kind === 'teamSession') {
          const p = item.payload as { grupo?: string; equipo?: string };
          return !(
            compact(String(p.grupo || '')) === gNorm &&
            compact(String(p.equipo || '')) === eNorm
          );
        }
        if (item.kind === 'extendedAction') {
          const p = item.payload as Record<string, unknown>;
          const accion = String(p.accion || '');
          if (accion === 'entregarTarea' || accion === 'enviarProyectoFinal') {
            const pEquipo = compact(String(p.equipo || ''));
            const pEst = compact(String(p.estudianteNombre || ''));
            if (pEst === teamLabelNorm || pEquipo === eNorm || item.id.includes(`:${grupo} · ${equipo}:`)) {
              return false;
            }
          }
        }
        return true;
      });
      pendingSyncRef.current = nextQueue;
      setPendingSyncQueue(nextQueue);
      try {
        localStorage.setItem(STORAGE_KEYS.pendingSyncQueue, JSON.stringify(nextQueue));
        localStorage.removeItem(STORAGE_KEYS.session);
      } catch {
        // Ignore storage errors
      }

      if (teamState.ultimoMotivoReinicio === 'injustificado' || teamState.penalizacionPts > 0) {
        storeTeamResetNotice(
          `El docente reinició el registro de ${grupo} · ${equipo} (penalización vigente: -${teamState.penalizacionPts} pts). Debes volver a registrar el equipo.`
        );
      } else if (teamState.ultimoMotivoReinicio === 'probando') {
        storeTeamResetNotice(
          `El docente reinició la prueba de ${grupo} · ${equipo} sin penalización. Vuelve a registrar el equipo para continuar.`
        );
      } else {
        storeTeamResetNotice(
          `El docente reinició el registro de ${grupo} · ${equipo} (Justificado · 0 pts de penalización). Vuelve a registrar el equipo para iniciar de nuevo.`
        );
      }

      setUser(null);
      void logoutFromClassroom();
    },
    []
  );

  const applyRemoteForumRows = useCallback((rows: RemoteForumRow[]) => {
    const deletedSet = new Set(deletedForumRef.current);
    const remoteForoPosts: ForumPost[] = rows
      .map((f) => {
        const decoded = decodeForumReplyMessage(String(f.mensaje || ''));
        return {
          id: `remote-${f.id}`,
          curso_id: f.curso_id,
          autor: f.autor,
          rol: f.rol,
          fecha: f.fecha,
          mensaje: decoded.mensaje,
          ...(decoded.parentId ? { parentId: decoded.parentId } : {}),
          ...(f.titulo ? { titulo: f.titulo } : {}),
          ...(f.estado ? { estado: f.estado } : {}),
          ...(typeof f.fijado === 'boolean' ? { fijado: f.fijado } : {}),
          ...(f.reacciones ? { reacciones: f.reacciones } : {}),
          ...(f.createdAtMs ? { createdAtMs: f.createdAtMs } : {}),
        };
      })
      .filter((rp) => !deletedSet.has(rp.id));
    setForumPosts((prevLocal) => {
      const prevById = new Map(prevLocal.map((lp) => [lp.id, lp]));
      const pendingForumMsgs = new Set(
        pendingSyncRef.current
          .filter(
            (item) =>
              item.kind === 'extendedAction' && item.payload.accion === 'publicarForo'
          )
          .map((item) => decodeForumReplyMessage(String(item.payload.mensaje || '')).mensaje)
      );
      const unsyncedForum = prevLocal.filter(
        (lp) =>
          !deletedSet.has(lp.id) &&
          pendingForumMsgs.has(lp.mensaje) &&
          !remoteForoPosts.some((rp) => rp.mensaje === lp.mensaje && rp.autor === lp.autor)
      );
      const visibleInitial = INITIAL_FORUM_POSTS.filter((ip) => !deletedSet.has(ip.id)).map(
        (ip) => {
          const prevMatch = prevById.get(ip.id);
          return prevMatch?.reacciones ? { ...ip, reacciones: prevMatch.reacciones } : ip;
        }
      );
      return [...visibleInitial, ...remoteForoPosts, ...unsyncedForum];
    });
  }, []);

  const lastForumSyncAtRef = useRef(0);
  const forumWsConnectedRef = useRef(false);

  const syncForumOnly = useCallback(
    async (force = false) => {
      if (!user) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const now = Date.now();
      if (!force && now - lastForumSyncAtRef.current < 1500) return;
      lastForumSyncAtRef.current = now;
      const rows = await fetchForumPostsFromSheets('ciberseguridad-ipu');
      if (rows) {
        applyRemoteForumRows(rows);
      }
    },
    [user, applyRemoteForumRows]
  );

  const syncFromSheets = useCallback(async () => {
    if (!user) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      needsReconnectSyncRef.current = true;
      return;
    }
    setSyncing(true);
    try {
      if (user.rol === 'estudiante' && !returnableProfSession) {
        if (getLocalServerClosedFlag()) {
          destroyInvalidatedStudentSession();
          return;
        }
        const activeTeam = (user.equipo || studentTeam || '').trim();
        const activeGroup = (user.grupo || user.usuario || '').trim();
        const srv = await fetchServerStatus(
          activeGroup && activeTeam ? { grupo: activeGroup, equipo: activeTeam } : undefined
        );
        if (
          srv.ok &&
          (srv.servidorActivo === false ||
            (user.serverEpoch && srv.serverEpoch && srv.serverEpoch !== user.serverEpoch))
        ) {
          destroyInvalidatedStudentSession();
          return;
        }
        if (
          srv.ok &&
          srv.teamState &&
          hasTeacherResetTeam(
            srv.teamState,
            user.teamReinicios,
            pendingSyncRef.current,
            activeGroup,
            activeTeam
          )
        ) {
          resetLocalTeamAfterTeacherReset(activeGroup, activeTeam, srv.teamState);
          return;
        }
        if (srv.ok && srv.teamState && activeGroup && activeTeam) {
          const srvReinicios = srv.teamState.reinicios;
          const srvPen = srv.teamState.penalizacionPts;
          setLocalTeamPenalty(activeGroup, activeTeam, srvPen);
          setUser((prev) => {
            if (!prev) return prev;
            if (prev.teamReinicios === srvReinicios && (prev.penalizacionPts || 0) === srvPen) {
              return prev;
            }
            return {
              ...prev,
              teamReinicios: srvReinicios,
              penalizacionPts: srvPen,
            };
          });
        }
      }

      // Enviar primero cualquier progreso guardado sin conexión antes de leer el servidor
      await flushPendingSyncQueue();

      if (user.source === 'sheets') {
        const remote = await fetchCoursesFromSheets(user.id, user.rol);
        setSheetsCourses(remote);
      }

      const remoteSubs = await fetchSubmissionsFromSheets(
        'ciberseguridad-ipu',
        user.token,
        user.rol === 'profesor' ? user.nombre : studentSubmitterName
      );
      if (remoteSubs) {
        const mappedSubs: Submission[] = remoteSubs.map((r) => ({
          id: String(r.id),
          tarea_id: r.tarea_id,
          curso_id: 'ciberseguridad-ipu',
          estudiante_id: r.estudiante_id,
          estudiante_nombre: r.estudiante_nombre,
          texto: r.texto,
          fecha: r.fecha,
          estado: r.estado,
          puntos: r.puntos !== null && r.puntos !== undefined ? Number(r.puntos) : undefined,
          retroalimentacion: r.retroalimentacion || undefined,
          autoEvaluada: Boolean(r.autoEvaluada),
        }));
        const orderedRemoteSubs = [...mappedSubs].reverse();

        // Conservar entregas locales que sigan pendientes en la cola offline
        const pendingLocalIds = new Set(
          pendingSyncRef.current
            .filter((item) => item.kind === 'extendedAction' && item.localRefId)
            .map((item) => String(item.localRefId))
        );

        setSubmissions((prevLocal) => {
          const unsyncedLocals = prevLocal.filter(
            (s) =>
              pendingLocalIds.has(s.id) &&
              !orderedRemoteSubs.some(
                (r) =>
                  String(r.tarea_id) === String(s.tarea_id) &&
                  r.estudiante_nombre.trim().toLowerCase() ===
                    s.estudiante_nombre.trim().toLowerCase() &&
                  r.texto === s.texto
              )
          );
          return [...unsyncedLocals, ...orderedRemoteSubs];
        });

        if (user.rol === 'estudiante') {
          const pendingQuizLessons = new Set(
            pendingSyncRef.current
              .filter(
                (item) =>
                  item.kind === 'extendedAction' &&
                  item.payload.accion === 'entregarTarea' &&
                  String(item.payload.tareaId || '').startsWith('quiz-')
              )
              .map((item) => String(item.payload.tareaId).replace(/^quiz-/, ''))
          );

          const remoteQuizRows = mappedSubs.filter((r) => String(r.tarea_id).startsWith('quiz-'));
          const remoteLessonIds = new Set(
            remoteQuizRows.map((r) => String(r.tarea_id).replace(/^quiz-/, ''))
          );
          setQuizAttempts((prev) => {
            const next = { ...prev };
            const prefixWithSep = `${teamQuizPrefix}::`;
            Object.keys(next).forEach((storageKey) => {
              if (storageKey.startsWith(prefixWithSep)) {
                const lessonId = storageKey.slice(prefixWithSep.length);
                if (!remoteLessonIds.has(lessonId) && !pendingQuizLessons.has(lessonId)) {
                  delete next[storageKey];
                }
              }
            });
            remoteQuizRows.forEach((row) => {
              const lessonId = String(row.tarea_id).replace(/^quiz-/, '');
              const storageKey = `${teamQuizPrefix}::${lessonId}`;
              const prevAttempt = next[storageKey];
              // No sobrescribir un intento local más avanzado pendiente de sincronizar sin conexión
              if (pendingQuizLessons.has(lessonId) && prevAttempt) {
                return;
              }
              let parsed: {
                score?: number;
                effectiveScore?: number;
                penalizedPoints?: number;
                total?: number;
                attemptNumber?: number;
                locked?: boolean;
                fecha?: string;
                answers?: Record<string, number>;
                questionScores?: Record<string, number>;
                firstAttemptWrongIds?: string[];
                timedOutQuestionIds?: string[];
              } = {};
              if (row.texto.startsWith('QUIZ_V2:')) {
                try {
                  parsed = JSON.parse(row.texto.slice('QUIZ_V2:'.length));
                } catch {
                  parsed = {};
                }
              } else if (row.texto.startsWith('QUIZ_V1:')) {
                try {
                  parsed = JSON.parse(row.texto.slice('QUIZ_V1:'.length));
                } catch {
                  parsed = {};
                }
              }
              next[storageKey] = {
                lessonId,
                teamKey: teamQuizPrefix,
                score: parsed.score ?? prevAttempt?.score ?? 0,
                effectiveScore:
                  parsed.effectiveScore ??
                  prevAttempt?.effectiveScore ??
                  parsed.score ??
                  prevAttempt?.score ??
                  0,
                penalizedPoints:
                  parsed.penalizedPoints ?? prevAttempt?.penalizedPoints ?? 0,
                total: parsed.total ?? prevAttempt?.total ?? 1,
                attemptNumber: parsed.attemptNumber ?? prevAttempt?.attemptNumber ?? 1,
                locked: parsed.locked ?? prevAttempt?.locked ?? false,
                fecha: parsed.fecha || row.fecha,
                answers: parsed.answers || prevAttempt?.answers || {},
                questionScores: parsed.questionScores || prevAttempt?.questionScores,
                firstAttemptWrongIds:
                  parsed.firstAttemptWrongIds || prevAttempt?.firstAttemptWrongIds,
                timedOutQuestionIds:
                  parsed.timedOutQuestionIds || prevAttempt?.timedOutQuestionIds,
                ...(row.estado === 'Calificado' && row.puntos !== undefined
                  ? {
                      teacherScore: row.puntos,
                      teacherFeedback: row.retroalimentacion || '',
                      gradedByTeacher: true,
                    }
                  : prevAttempt?.gradedByTeacher
                  ? {
                      teacherScore: prevAttempt.teacherScore,
                      teacherFeedback: prevAttempt.teacherFeedback,
                      gradedByTeacher: true,
                    }
                  : {}),
              };
            });
            return next;
          });
        }
      }

      const details = await fetchCourseDetailsFromSheets('ciberseguridad-ipu');
      if (details) {
        lastForumSyncAtRef.current = Date.now();
        applyRemoteForumRows(details.foro);
        setRemotePdfs(details.pdfs);
        setRemoteLessons(details.lessons);
        setRemoteQuizzes(details.quizzesByLesson);
        setRemoteTasks(details.tasks);
      }

      const remoteProjectsRes = await fetchFinalProjectsFromSheets(user.token, user.grupo);
      if (remoteProjectsRes) {
        setFinalProjects(remoteProjectsRes.proyectos);
        setUploadConfig(remoteProjectsRes.configSubidas);
      }

      if (user.rol === 'profesor') {
        const regEquipos = await fetchTeamRegistryFromSheets(user.token);
        if (regEquipos) {
          setTeamRegistry(regEquipos);
        }
      }
    } catch {
      // Keep cached data silently when offline and retry upon reconnect
      needsReconnectSyncRef.current = true;
    } finally {
      setSyncing(false);
    }
  }, [
    user,
    returnableProfSession,
    studentTeam,
    studentSubmitterName,
    teamQuizPrefix,
    flushPendingSyncQueue,
    destroyInvalidatedStudentSession,
    hasTeacherResetTeam,
    resetLocalTeamAfterTeacherReset,
    applyRemoteForumRows,
  ]);

  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    let cancelled = false;

    if (!user) {
      if (IS_ADMIN_ONLY || wasManualLogout() || getLocalServerClosedFlag()) {
        void warmUpClassroomServer();
        return;
      }
      const savedLock = getPrimaryLocalTeamLock();
      if (!savedLock) {
        void warmUpClassroomServer();
        return;
      }

      void Promise.all([
        restoreSessionFromServer(),
        fetchServerStatus({ grupo: savedLock.grupo, equipo: savedLock.equipo }),
      ]).then(([res, srv]) => {
        if (cancelled) return;
        if (srv.ok && srv.teamState && !srv.teamState.registered) {
          resetLocalTeamAfterTeacherReset(savedLock.grupo, savedLock.equipo, srv.teamState);
          return;
        }
        if (res.ok && res.usuario && res.usuario.rol === 'estudiante') {
          const compact = (s: string) => s.trim().toLowerCase().replace(/\s+/g, '');
          if (compact(res.usuario.usuario) === compact(savedLock.grupo)) {
            markManualLogout(false);
            setStudentTeam(savedLock.equipo);
            setStudentMemberName(savedLock.jefeEquipo);
            const serverPen = srv.ok && srv.teamState ? srv.teamState.penalizacionPts : undefined;
            if (typeof serverPen === 'number') {
              setLocalTeamPenalty(savedLock.grupo, savedLock.equipo, serverPen);
            }
            setUser({
              id: res.usuario.id,
              nombre: `${savedLock.jefeEquipo} (${savedLock.grupo} · ${savedLock.equipo})`,
              usuario: savedLock.grupo,
              rol: 'estudiante',
              grupo: savedLock.grupo,
              equipo: savedLock.equipo,
              jefeEquipo: savedLock.jefeEquipo,
              integrantes: savedLock.integrantes,
              continuingProgress: true,
              fechaLimite: res.fechaLimite || savedLock.fechaLimite,
              serverEpoch: res.serverEpoch,
              penalizacionPts:
                typeof serverPen === 'number'
                  ? serverPen
                  : getLocalTeamPenalty(savedLock.grupo, savedLock.equipo),
              teamReinicios: srv.ok && srv.teamState ? srv.teamState.reinicios : undefined,
              source: 'sheets',
            });
          }
        }
      });
      return () => {
        cancelled = true;
      };
    }

    if (user.source !== 'sheets') return;
    void restoreSessionFromServer().then((res) => {
      if (cancelled) return;
      if (res.ok && res.usuario) {
        if (IS_STUDENT_ONLY && res.usuario.rol === 'profesor') {
          destroyInvalidatedStudentSession();
          return;
        }
        if (IS_ADMIN_ONLY && res.usuario.rol !== 'profesor' && !returnableProfSession) {
          setUser(null);
          return;
        }
        setUser((prev) => {
          if (!prev) return prev;
          const nextEpoch = res.serverEpoch || prev.serverEpoch;
          const nextDeadline = res.fechaLimite || prev.fechaLimite;
          const nextNeedsPwd =
            typeof res.needsPasswordChange === 'boolean'
              ? res.needsPasswordChange
              : prev.needsPasswordChange;
          if (
            nextEpoch === prev.serverEpoch &&
            nextDeadline === prev.fechaLimite &&
            nextNeedsPwd === prev.needsPasswordChange
          ) {
            return prev;
          }
          return {
            ...prev,
            serverEpoch: nextEpoch,
            fechaLimite: nextDeadline,
            needsPasswordChange: nextNeedsPwd,
          };
        });
      } else if (user.rol === 'estudiante' && !returnableProfSession && getLocalServerClosedFlag()) {
        destroyInvalidatedStudentSession();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [
    user?.id,
    user?.rol,
    user?.source,
    returnableProfSession,
    destroyInvalidatedStudentSession,
    resetLocalTeamAfterTeacherReset,
  ]);

  const syncFromSheetsRef = useRef(syncFromSheets);
  syncFromSheetsRef.current = syncFromSheets;

  useEffect(() => {
    if (user?.id) {
      void syncFromSheetsRef.current();
    }
  }, [user?.id, user?.rol, user?.usuario, studentTeam]);

  useEffect(() => {
    if (!user) return;
    const handleOffline = () => {
      needsReconnectSyncRef.current = true;
    };
    const triggerReconnectSync = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      needsReconnectSyncRef.current = false;
      void syncFromSheets();
      void checkUpdateSilently().then((res) => {
        if (res.hasUpdate) {
          setNewVersionAvailable(res.remoteVersion || 'nueva');
        }
      });
    };
    const handleForegroundReturn = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        needsReconnectSyncRef.current = true;
        return;
      }
      if (needsReconnectSyncRef.current || pendingSyncRef.current.length > 0) {
        triggerReconnectSync();
      } else {
        void syncForumOnly();
      }
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', triggerReconnectSync);
    document.addEventListener('visibilitychange', handleForegroundReturn);
    window.addEventListener('focus', handleForegroundReturn);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', triggerReconnectSync);
      document.removeEventListener('visibilitychange', handleForegroundReturn);
      window.removeEventListener('focus', handleForegroundReturn);
    };
  }, [user, syncFromSheets, syncForumOnly]);

  useEffect(() => {
    if (!user || user.rol !== 'estudiante' || returnableProfSession) return;
    const verifyEpochOrShutdown = async () => {
      if (getLocalServerClosedFlag()) {
        destroyInvalidatedStudentSession();
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      try {
        const activeTeam = (user.equipo || studentTeam || '').trim();
        const activeGroup = (user.grupo || user.usuario || '').trim();
        const srv = await fetchServerStatus(
          activeGroup && activeTeam ? { grupo: activeGroup, equipo: activeTeam } : undefined
        );
        if (
          srv.ok &&
          (srv.servidorActivo === false ||
            (user.serverEpoch && srv.serverEpoch && srv.serverEpoch !== user.serverEpoch))
        ) {
          destroyInvalidatedStudentSession();
          return;
        }
        if (
          srv.ok &&
          srv.teamState &&
          hasTeacherResetTeam(
            srv.teamState,
            user.teamReinicios,
            pendingSyncRef.current,
            activeGroup,
            activeTeam
          )
        ) {
          resetLocalTeamAfterTeacherReset(activeGroup, activeTeam, srv.teamState);
          return;
        }
        if (srv.ok && srv.uploadConfig) {
          setUploadConfig(srv.uploadConfig);
        }
        if (srv.ok && srv.fechaLimite) {
          setUser((prev) =>
            prev && prev.fechaLimite !== srv.fechaLimite
              ? { ...prev, fechaLimite: srv.fechaLimite }
              : prev
          );
        }
      } catch {
        // Ignore transient network failures
      }
    };
    const interval = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      void verifyEpochOrShutdown();
    }, 30000);
    const onFocus = () => {
      void verifyEpochOrShutdown();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [
    user,
    studentTeam,
    returnableProfSession,
    destroyInvalidatedStudentSession,
    hasTeacherResetTeam,
    resetLocalTeamAfterTeacherReset,
  ]);

  // Real-time WebSocket stream for instant forum threads, replies, reactions & moderation
  useEffect(() => {
    if (!user || user.source !== 'sheets') {
      forumWsConnectedRef.current = false;
      return;
    }
    const wsUrl = buildForumWebSocketUrl();
    if (!wsUrl || typeof WebSocket === 'undefined') return;

    let closedByCleanup = false;
    let activeSocket: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let keepAliveTimer: number | null = null;
    let reconnectDelayMs = 2000;
    let hasConnectedOnce = false;

    const connect = () => {
      if (closedByCleanup) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        reconnectTimer = window.setTimeout(connect, 4000);
        return;
      }

      try {
        const ws = new WebSocket(wsUrl);
        activeSocket = ws;

        ws.onopen = () => {
          if (closedByCleanup) {
            ws.close();
            return;
          }
          const tok = user.token || getSessionTokenInMemory();
          if (tok) {
            try {
              ws.send(JSON.stringify({ type: 'auth', token: tok }));
            } catch {
              // Cookie auth still covers same-origin sessions
            }
          }
          forumWsConnectedRef.current = true;
          reconnectDelayMs = 2000;
          if (hasConnectedOnce) {
            void syncForumOnly(true);
          }
          hasConnectedOnce = true;

          if (keepAliveTimer) window.clearInterval(keepAliveTimer);
          keepAliveTimer = window.setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
              try {
                ws.send(JSON.stringify({ type: 'ping' }));
              } catch {
                // Ignore
              }
            }
          }, 25000);
        };

        ws.onmessage = (event) => {
          try {
            const payload = JSON.parse(String(event.data || '{}')) as
              | {
                  type: 'forum:created';
                  post: {
                    id: string;
                    curso_id: string | number;
                    autor: string;
                    rol: 'profesor' | 'estudiante';
                    fecha: string;
                    mensaje: string;
                    titulo?: string;
                    estado?: ForumPostEstado;
                    fijado?: boolean;
                    reacciones?: Record<ForumReactionKey, string[]>;
                    createdAtMs?: number;
                  };
                }
              | {
                  type: 'forum:reacted';
                  id: string;
                  reacciones: Record<ForumReactionKey, string[]>;
                }
              | {
                  type: 'forum:moderated';
                  id: string;
                  fijado: boolean;
                  estado: ForumPostEstado;
                }
              | { type: 'forum:deleted'; id: string }
              | { type: 'forum:refresh' };

            if (payload.type === 'forum:created' && payload.post) {
              const remoteId = `remote-${payload.post.id}`;
              if (deletedForumRef.current.includes(remoteId)) return;
              const decoded = decodeForumReplyMessage(String(payload.post.mensaje || ''));
              const nextPost: ForumPost = {
                id: remoteId,
                curso_id: payload.post.curso_id,
                autor: payload.post.autor,
                rol: payload.post.rol === 'profesor' ? 'profesor' : 'estudiante',
                fecha: payload.post.fecha,
                mensaje: decoded.mensaje,
                ...(decoded.parentId ? { parentId: decoded.parentId } : {}),
                ...(payload.post.titulo ? { titulo: payload.post.titulo } : {}),
                ...(payload.post.estado ? { estado: payload.post.estado } : {}),
                ...(typeof payload.post.fijado === 'boolean' ? { fijado: payload.post.fijado } : {}),
                ...(payload.post.reacciones ? { reacciones: payload.post.reacciones } : {}),
                ...(payload.post.createdAtMs ? { createdAtMs: payload.post.createdAtMs } : {}),
              };
              setForumPosts((prev) => {
                if (prev.some((p) => p.id === remoteId)) return prev;
                const withoutOptimisticDup = prev.filter(
                  (p) =>
                    !(
                      p.id.startsWith('foro-') &&
                      p.autor === nextPost.autor &&
                      p.mensaje === nextPost.mensaje
                    )
                );
                return [...withoutOptimisticDup, nextPost];
              });
            } else if (payload.type === 'forum:reacted' && payload.id) {
              const targetId = `remote-${payload.id}`;
              setForumPosts((prev) =>
                prev.map((p) =>
                  p.id === targetId ? { ...p, reacciones: payload.reacciones } : p
                )
              );
            } else if (payload.type === 'forum:moderated' && payload.id) {
              const targetId = `remote-${payload.id}`;
              setForumPosts((prev) =>
                prev.map((p) =>
                  p.id === targetId
                    ? { ...p, fijado: payload.fijado, estado: payload.estado }
                    : p
                )
              );
            } else if (payload.type === 'forum:deleted' && payload.id) {
              const targetId = `remote-${payload.id}`;
              setForumPosts((prev) =>
                prev.filter((p) => p.id !== targetId && p.parentId !== targetId)
              );
            } else if (payload.type === 'forum:refresh') {
              void syncForumOnly(true);
            }
          } catch {
            // Ignore malformed socket frames
          }
        };

        ws.onclose = () => {
          forumWsConnectedRef.current = false;
          if (keepAliveTimer) {
            window.clearInterval(keepAliveTimer);
            keepAliveTimer = null;
          }
          if (!closedByCleanup) {
            const delay = reconnectDelayMs;
            reconnectDelayMs = Math.min(15000, reconnectDelayMs * 2);
            reconnectTimer = window.setTimeout(connect, delay);
          }
        };

        ws.onerror = () => {
          // onclose handles reconnect cleanly
        };
      } catch {
        if (!closedByCleanup) {
          reconnectTimer = window.setTimeout(connect, reconnectDelayMs);
        }
      }
    };

    connect();

    return () => {
      closedByCleanup = true;
      forumWsConnectedRef.current = false;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (keepAliveTimer) window.clearInterval(keepAliveTimer);
      if (activeSocket && activeSocket.readyState <= WebSocket.OPEN) {
        try {
          activeSocket.close();
        } catch {
          // Ignore close error
        }
      }
    };
  }, [user?.id, user?.source, user?.token, syncForumOnly]);

  // Instant sync when entering Forum or Admin IPU, plus gentle fallback if WS is disconnected
  useEffect(() => {
    const viewingForumOrAdmin =
      Boolean(user) &&
      (mainView === 'foro' ||
        (mainView === 'curso' && courseTab === 'foro') ||
        mainView === 'docente');
    if (!viewingForumOrAdmin) return;

    void syncForumOnly();

    const timer = window.setInterval(() => {
      if (forumWsConnectedRef.current) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      void syncForumOnly();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [user, mainView, courseTab, syncForumOnly]);

  const allCourses = useMemo(() => {
    const mergeCourseExtras = (course: Course): Course => {
      const isCyber =
        String(course.id) === String(CYBERSECURITY_COURSE.id) ||
        course.titulo.toLowerCase().includes('ciberseguridad');

      const matchingRemoteLessons = isCyber ? remoteLessons : [];
      const mergedLessons = [...course.clases];
      matchingRemoteLessons.forEach((rl) => {
        if (!mergedLessons.some((l) => l.titulo === rl.titulo)) {
          mergedLessons.push(rl);
        }
      });

      const lessonsWithQuizzes = mergedLessons.map((lesson) => {
        const extraLocalQs = customQuizzes[lesson.id] || [];
        const extraRemoteQs = isCyber ? remoteQuizzes[lesson.id] || [] : [];
        const baseQs = lesson.quiz || [];
        const seenQ = new Set(baseQs.map((q) => q.pregunta.toLowerCase()));
        const combinedQs = [...baseQs];
        [...extraLocalQs, ...extraRemoteQs].forEach((q) => {
          if (!seenQ.has(q.pregunta.toLowerCase())) {
            combinedQs.push(q);
            seenQ.add(q.pregunta.toLowerCase());
          }
        });
        return { ...lesson, quiz: combinedQs };
      });

      const pdfsForCourse = [
        ...(course.recursosPdf || []),
        ...customPdfs.filter(
          (p) =>
            String(p.curso_id) === String(course.id) ||
            (isCyber && String(p.curso_id) === 'ciberseguridad-ipu')
        ),
        ...(isCyber ? remotePdfs : []),
      ];
      const uniquePdfs: PdfResource[] = [];
      const seenPdfTitles = new Set<string>();
      pdfsForCourse.forEach((p) => {
        const key = `${p.titulo.toLowerCase()}|${p.url}`;
        if (!seenPdfTitles.has(key) && isSafePdfReference(p.url)) {
          uniquePdfs.push(p);
          seenPdfTitles.add(key);
        }
      });

      const tasksForCourse = [
        ...course.tareas,
        ...customTasks.filter(
          (t) =>
            String(t.curso_id) === String(course.id) ||
            (isCyber && String(t.curso_id) === 'ciberseguridad-ipu')
        ),
        ...remoteTasks.filter(
          (t) =>
            String(t.curso_id) === String(course.id) ||
            (isCyber &&
              (String(t.curso_id) === 'ciberseguridad-ipu' || String(t.curso_id) === '1'))
        ),
      ];
      const uniqueTasks: Assignment[] = [];
      const seenTaskTitles = new Set<string>();
      tasksForCourse.forEach((t) => {
        const key = t.titulo.toLowerCase();
        if (!seenTaskTitles.has(key)) {
          uniqueTasks.push(t);
          seenTaskTitles.add(key);
        }
      });

      return {
        ...course,
        clases: lessonsWithQuizzes,
        tareas: uniqueTasks,
        recursosPdf: uniquePdfs,
      };
    };

    const merged: Course[] = [CYBERSECURITY_COURSE, TELEFORMACION_COURSE];
    const seenTitles = new Set<string>([
      CYBERSECURITY_COURSE.titulo.toLowerCase(),
      TELEFORMACION_COURSE.titulo.toLowerCase(),
    ]);

    extraCourses.forEach((ec) => {
      if (ec.id === CYBERSECURITY_COURSE.id) {
        merged[0] = ec;
      } else if (ec.id === TELEFORMACION_COURSE.id) {
        merged[1] = ec;
      } else if (!seenTitles.has(ec.titulo.toLowerCase())) {
        merged.push(ec);
        seenTitles.add(ec.titulo.toLowerCase());
      }
    });

    sheetsCourses.forEach((sc) => {
      const key = sc.titulo.toLowerCase();
      if (key.includes('ciberseguridad')) {
        merged[0] = {
          ...merged[0],
          origen: 'sheets',
          codigo: sc.codigo,
        };
      } else if (key.includes('teleformación') || key.includes('teleformacion')) {
        merged[1] = {
          ...merged[1],
          origen: 'sheets',
        };
      } else if (!seenTitles.has(key)) {
        merged.push(sc);
        seenTitles.add(key);
      }
    });

    return merged.map(mergeCourseExtras);
  }, [
    sheetsCourses,
    extraCourses,
    customPdfs,
    customTasks,
    customQuizzes,
    remoteLessons,
    remotePdfs,
    remoteTasks,
    remoteQuizzes,
  ]);

  const activeCourse = useMemo(
    () => allCourses.find((c) => String(c.id) === String(selectedCourseId)) || allCourses[0],
    [allCourses, selectedCourseId]
  );

  const activeLesson = useMemo(() => {
    if (!activeCourse.clases.length) return null;
    return (
      activeCourse.clases.find((l) => l.id === selectedLessonId) || activeCourse.clases[0]
    );
  }, [activeCourse, selectedLessonId]);

  const cyberCourse = allCourses[0];

  const getCourseProgress = useCallback(
    (course: Course): number => {
      const lessonsTotal = course.clases.length;
      const doneLessons = course.clases.filter((c) => completedLessons.includes(c.id)).length;
      const quizLessons = course.clases.filter((c) => c.quiz && c.quiz.length > 0);
      const quizzesDone = quizLessons.filter((c) => getQuizAttempt(c.id)).length;
      const tasksTotal = course.tareas.length;
      const tasksDone = course.tareas.filter((t) =>
        submissions.some(
          (s) =>
            user &&
            String(s.tarea_id) === String(t.id) &&
            s.estudiante_nombre.trim().toLowerCase() === studentSubmitterName.trim().toLowerCase()
        )
      ).length;

      const totalSteps = Math.max(1, lessonsTotal + quizLessons.length + tasksTotal);
      const completedSteps = doneLessons + quizzesDone + tasksDone;
      return Math.round((completedSteps / totalSteps) * 100);
    },
    [completedLessons, getQuizAttempt, submissions, user, studentSubmitterName]
  );

  const cyberProgress = useMemo(
    () => getCourseProgress(cyberCourse),
    [getCourseProgress, cyberCourse]
  );

  const visibleForumPosts = useMemo(() => {
    const deletedSet = new Set(deletedForumIds);
    return forumPosts
      .filter((p) => !deletedSet.has(p.id))
      .map((p) => {
        if (p.parentId) return p;
        const decoded = decodeForumReplyMessage(p.mensaje);
        return decoded.parentId
          ? { ...p, parentId: decoded.parentId, mensaje: decoded.mensaje }
          : p;
      });
  }, [forumPosts, deletedForumIds]);

  const unreadForumIds = useMemo(() => {
    const seen = new Set(seenForumIds);
    return new Set(visibleForumPosts.filter((p) => !seen.has(p.id)).map((p) => p.id));
  }, [visibleForumPosts, seenForumIds]);

  const unreadForumCount = unreadForumIds.size;

  const currentActorKey = useMemo(() => {
    if (!user) return '';
    return user.rol === 'profesor'
      ? `prof:${user.usuario}`
      : `${user.usuario}:${studentTeam}`;
  }, [user, studentTeam]);

  const allUniqueQuizLessons = useMemo(() => {
    const seen = new Set<string>();
    const list: Lesson[] = [];
    allCourses.forEach((c) => {
      c.clases.forEach((l) => {
        if (l.quiz && l.quiz.length > 0 && !seen.has(l.id)) {
          seen.add(l.id);
          list.push(l);
        }
      });
    });
    return list;
  }, [allCourses]);

  const allUniqueTasks = useMemo(() => {
    const seen = new Set<string>();
    const list: Assignment[] = [];
    allCourses.forEach((c) => {
      c.tareas.forEach((t) => {
        const key = String(t.id);
        if (!seen.has(key)) {
          seen.add(key);
          list.push(t);
        }
      });
    });
    return list;
  }, [allCourses]);

  const isMyForumPost = useCallback(
    (p: ForumPost): boolean => {
      if (!user) return false;
      if (user.rol === 'profesor') return p.rol === 'profesor';
      if (p.rol === 'profesor') return false;
      const authRaw = p.autor || '';
      const authLower = authRaw.trim().toLowerCase();
      const teamTagLower = studentSubmitterName.trim().toLowerCase();
      const userLower = (user.nombre || '').trim().toLowerCase();
      if (
        (Boolean(teamTagLower) && authLower.includes(teamTagLower)) ||
        (Boolean(userLower) && authLower === userLower)
      ) {
        return true;
      }
      const compact = (v: string) => v.trim().toLowerCase().replace(/\s+/g, '');
      const gPost = authRaw.match(/12mo\s*[1-4]/i)?.[0];
      const tPost = authRaw.match(/Equipo\s*[1-8]/i)?.[0];
      const gMine = (user.grupo || user.usuario || '').match(/12mo\s*[1-4]/i)?.[0];
      const tMine = studentTeam.match(/Equipo\s*[1-8]/i)?.[0];
      if (gPost && tPost && gMine && tMine) {
        return compact(gPost) === compact(gMine) && compact(tPost) === compact(tMine);
      }
      return false;
    },
    [user?.rol, user?.nombre, user?.grupo, user?.usuario, studentTeam, studentSubmitterName]
  );

  const myForumPosts = visibleForumPosts.filter(isMyForumPost);
  const myForumCount = myForumPosts.length;

  const myForumGradeOverride = useMemo(() => {
    const compact = (v: string) => v.trim().toLowerCase().replace(/\s+/g, '');
    const target = compact(studentSubmitterName);
    if (!target) return undefined;
    return submissions.find(
      (s) =>
        String(s.tarea_id) === 'foro-evaluacion' &&
        compact(s.estudiante_nombre) === target
    );
  }, [submissions, studentSubmitterName]);

  const myForumEvaluation = useMemo(
    () =>
      evaluateForumTeamScore(
        myForumPosts,
        myForumGradeOverride && typeof myForumGradeOverride.puntos === 'number'
          ? {
              puntos100: myForumGradeOverride.puntos,
              retroalimentacion: myForumGradeOverride.retroalimentacion,
            }
          : undefined,
        visibleForumPosts
      ),
    [myForumPosts, myForumGradeOverride, visibleForumPosts]
  );

  if (!user) {
    return (
      <>
        <LoginView
          onLoginSuccess={(loggedUser) => {
            if (IS_STUDENT_ONLY && loggedUser.rol === 'profesor') return;
            if (IS_ADMIN_ONLY && loggedUser.rol !== 'profesor') return;
            markManualLogout(false);
            setUser(loggedUser);
            if (loggedUser.equipo) setStudentTeam(loggedUser.equipo);
            if (loggedUser.jefeEquipo) setStudentMemberName(loggedUser.jefeEquipo);
            setMainView(IS_ADMIN_ONLY && loggedUser.rol === 'profesor' ? 'docente' : 'inicio');
            if (
              loggedUser.rol === 'estudiante' &&
              (loggedUser.source !== 'sheets' || loggedUser.continuingProgress === undefined) &&
              loggedUser.grupo &&
              loggedUser.equipo &&
              loggedUser.jefeEquipo
            ) {
              const teamPayload = {
                grupo: loggedUser.grupo,
                equipo: loggedUser.equipo,
                jefeEquipo: loggedUser.jefeEquipo,
                integrantes: loggedUser.integrantes || loggedUser.jefeEquipo,
                token: loggedUser.token,
              };
              if (loggedUser.source !== 'sheets') {
                enqueuePendingSync({
                  id: `team:${loggedUser.grupo}:${loggedUser.equipo}`,
                  kind: 'teamSession',
                  payload: teamPayload,
                  createdAt: Date.now(),
                });
                return;
              }
              void registerTeamSessionInSheets(teamPayload).then((res) => {
                if (res.ok) {
                  setUser((prev) =>
                    prev
                      ? {
                          ...prev,
                          continuingProgress: res.continuandoProgreso ?? prev.continuingProgress,
                          fechaLimite: res.fechaLimite || prev.fechaLimite,
                          penalizacionPts:
                            typeof res.penalizacionPts === 'number'
                              ? res.penalizacionPts
                              : prev.penalizacionPts,
                          teamReinicios:
                            typeof res.reinicios === 'number'
                              ? res.reinicios
                              : prev.teamReinicios,
                        }
                      : prev
                  );
                } else if (!res.unsupportedAction) {
                  enqueuePendingSync({
                    id: `team:${loggedUser.grupo}:${loggedUser.equipo}`,
                    kind: 'teamSession',
                    payload: teamPayload,
                    createdAt: Date.now(),
                  });
                }
              });
            }
          }}
        />
        <OfflineIndicator showServerWakeToast={false} />
      </>
    );
  }

  const toggleLessonComplete = (lessonId: string) => {
    setCompletedLessons((prev) =>
      prev.includes(lessonId) ? prev.filter((id) => id !== lessonId) : [...prev, lessonId]
    );
  };

  const handleOpenCourse = (course: Course) => {
    setSelectedCourseId(course.id);
    if (course.clases.length > 0) {
      setSelectedLessonId(course.clases[0].id);
    }
    setActivePdfPreview(null);
    setCourseTab('contenido');
    setMainView('curso');
  };

  const handleSaveQuizAttempt = async (attempt: QuizAttempt) => {
    const storageKey = `${teamQuizPrefix}::${attempt.lessonId}`;
    const storedAttempt: QuizAttempt = {
      ...attempt,
      teamKey: teamQuizPrefix,
    };

    setQuizAttempts((prev) => ({
      ...prev,
      [storageKey]: storedAttempt,
    }));

    const effective = attempt.effectiveScore ?? attempt.score;
    const pct = attempt.total > 0 ? Math.round((effective / attempt.total) * 100) : 0;
    const payloadText = `QUIZ_V2:${JSON.stringify({
      lessonId: attempt.lessonId,
      score: attempt.score,
      effectiveScore: effective,
      penalizedPoints: attempt.penalizedPoints ?? 0,
      total: attempt.total,
      attemptNumber: attempt.attemptNumber ?? 1,
      locked: attempt.locked ?? false,
      pct,
      fecha: attempt.fecha,
      answers: attempt.answers,
      questionScores: attempt.questionScores,
      firstAttemptWrongIds: attempt.firstAttemptWrongIds,
      timedOutQuestionIds: attempt.timedOutQuestionIds,
      responsable: (studentMemberName || user.jefeEquipo || '').trim() || undefined,
      integrantes: user.integrantes || undefined,
    })}`;

    const actionPayload = {
      accion: 'entregarTarea',
      tareaId: `quiz-${attempt.lessonId}`,
      estudianteId: user.id,
      estudianteNombre: studentSubmitterName,
      grupo: user.grupo || '',
      texto: payloadText,
      token: user.token || getSessionTokenInMemory() || undefined,
    };

    let syncRes = await tryExtendedAction(actionPayload);
    if (!syncRes.synced && syncRes.httpStatus === 401) {
      const refreshed = await restoreSessionFromServer();
      if (refreshed.ok && refreshed.token) {
        syncRes = await tryExtendedAction({ ...actionPayload, token: refreshed.token });
      }
    }

    if (syncRes.synced) {
      setSyncWarningMsg(null);
    } else if (!syncRes.unsupportedAction) {
      const isPermanentReject =
        typeof syncRes.httpStatus === 'number' &&
        syncRes.httpStatus >= 400 &&
        syncRes.httpStatus < 500 &&
        syncRes.httpStatus !== 408 &&
        syncRes.httpStatus !== 429;
      if (syncRes.httpStatus === 401) {
        setSyncWarningMsg(
          'Tu sesión verificada caducó al guardar el cuestionario. Inicia sesión nuevamente para sincronizar con el profesor.'
        );
      } else if (isPermanentReject) {
        setSyncWarningMsg(
          typeof syncRes.data?.error === 'string'
            ? syncRes.data.error
            : 'El servidor no aceptó el envío del cuestionario.'
        );
      } else {
        enqueuePendingSync({
          id: `quiz:${studentSubmitterName}:${attempt.lessonId}`,
          kind: 'extendedAction',
          payload: actionPayload,
          createdAt: Date.now(),
        });
      }
    }
  };

  const handleSubmitAssignment = async (e: React.FormEvent, tareaId: string | number) => {
    e.preventDefault();
    const key = String(tareaId);
    const draft = (assignmentDrafts[key] || '').trim();
    if (!draft) return;

    const finalText = studentMemberName.trim()
      ? `[Responsable: ${studentMemberName.trim()}] ${draft}`
      : draft;

    const targetTask = activeCourse.tareas.find((t) => String(t.id) === String(tareaId));
    const autoEval = evaluateTaskAutoScore(tareaId, finalText, targetTask?.instrucciones);

    const newSub: Submission = {
      id: `sub-${Date.now()}`,
      tarea_id: tareaId,
      curso_id: activeCourse.id,
      estudiante_id: user.id,
      estudiante_nombre: studentSubmitterName,
      texto: finalText,
      fecha: new Date().toLocaleDateString('es-ES', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }),
      estado: 'Calificado',
      puntos: autoEval.puntos,
      retroalimentacion: autoEval.retroalimentacion,
      autoEvaluada: true,
    };

    setSubmissions((prev) => [newSub, ...prev]);
    setAssignmentDrafts((prev) => ({ ...prev, [key]: '' }));

    const taskPayload = {
      accion: 'entregarTarea',
      cursoId: activeCourse.id,
      tareaId,
      estudianteId: user.id,
      estudianteNombre: studentSubmitterName,
      grupo: user.grupo || '',
      texto: newSub.texto,
      token: user.token || getSessionTokenInMemory() || undefined,
    };

    let syncRes = await tryExtendedAction(taskPayload);
    if (!syncRes.synced && syncRes.httpStatus === 401) {
      const refreshed = await restoreSessionFromServer();
      if (refreshed.ok && refreshed.token) {
        syncRes = await tryExtendedAction({ ...taskPayload, token: refreshed.token });
      }
    }

    const serverPts =
      syncRes.synced && typeof syncRes.data?.puntos === 'number'
        ? syncRes.data.puntos
        : autoEval.puntos;
    const serverRetro =
      syncRes.synced && typeof syncRes.data?.retroalimentacion === 'string' && syncRes.data.retroalimentacion
        ? syncRes.data.retroalimentacion
        : autoEval.retroalimentacion;

    const isPermanentReject =
      !syncRes.synced &&
      typeof syncRes.httpStatus === 'number' &&
      syncRes.httpStatus >= 400 &&
      syncRes.httpStatus < 500 &&
      syncRes.httpStatus !== 408 &&
      syncRes.httpStatus !== 429;

    if (syncRes.synced) {
      setSyncWarningMsg(null);
      if (syncRes.data?.id || typeof syncRes.data?.puntos === 'number') {
        const remoteId = syncRes.data?.id ? String(syncRes.data.id) : newSub.id;
        setSubmissions((prev) =>
          prev.map((s) =>
            s.id === newSub.id
              ? { ...s, id: remoteId, puntos: serverPts, retroalimentacion: serverRetro }
              : s
          )
        );
      }
    } else if (!syncRes.unsupportedAction && !isPermanentReject) {
      enqueuePendingSync({
        id: `task:${studentSubmitterName}:${key}`,
        kind: 'extendedAction',
        payload: taskPayload,
        createdAt: Date.now(),
        localRefId: newSub.id,
      });
    } else if (isPermanentReject) {
      setSubmissions((prev) => prev.filter((s) => s.id !== newSub.id));
      setAssignmentDrafts((prev) => ({
        ...prev,
        [key]: prev[key] ? prev[key] : draft,
      }));
      const serverErr =
        typeof syncRes.data?.error === 'string'
          ? syncRes.data.error
          : 'No se pudo sincronizar la entrega con el servidor.';
      setSyncWarningMsg(serverErr);
    }

    setAssignmentNotices((prev) => ({
      ...prev,
      [key]: syncRes.synced
        ? `Tarea entregada (${studentSubmitterName}) · Nota: ${serverPts}/100 (recalificable por el profesor).`
        : isPermanentReject
        ? `Aviso de sincronización: ${
            typeof syncRes.data?.error === 'string'
              ? syncRes.data.error
              : 'Vuelve a iniciar sesión para enviar esta tarea al profesor.'
          }`
        : `Guardado sin conexión (${autoEval.puntos}/100) para ${studentSubmitterName}. Se enviará automáticamente al volver la señal.`,
    }));
  };

  const handleRefreshGrades = async () => {
    setGradesRefreshToast(null);
    await syncFromSheets();
    setGradesRefreshToast('Notas actualizadas desde el servidor.');
    window.setTimeout(() => {
      setGradesRefreshToast(null);
    }, 3500);
  };

  const handleMarkAllForumRead = () => {
    setSeenForumIds((prev) => {
      const merged = new Set(prev);
      visibleForumPosts.forEach((p) => merged.add(p.id));
      return Array.from(merged);
    });
  };

  const handleMarkForumPostsRead = (ids: string[]) => {
    if (ids.length === 0) return;
    setSeenForumIds((prev) => {
      const merged = new Set(prev);
      let changed = false;
      ids.forEach((id) => {
        if (!merged.has(id)) {
          merged.add(id);
          changed = true;
        }
      });
      return changed ? Array.from(merged) : prev;
    });
  };

  const handlePostForum = async (
    payload: ForumSubmitPayload
  ): Promise<ForumSubmitResult> => {
    const text = payload.mensaje.trim();
    if (!text) {
      return { ok: false, error: 'El mensaje del foro no puede estar vacío.' };
    }
    setForumNotice(null);
    setForumError(null);

    const forumAuthor =
      user.rol === 'profesor'
        ? user.nombre
        : studentMemberName.trim()
        ? `${studentMemberName.trim()} (${studentSubmitterName})`
        : studentSubmitterName;

    const foroPayload = {
      accion: 'publicarForo',
      cursoId: CYBERSECURITY_COURSE.id,
      autor: forumAuthor,
      equipo: user.rol === 'profesor' ? undefined : studentTeam,
      rol: user.rol,
      token: user.token || getSessionTokenInMemory() || undefined,
      titulo: payload.titulo || '',
      estado: payload.estado || 'debate',
      mensaje: encodeForumReplyMessage(text, payload.parentId),
    };

    let syncRes = await tryExtendedAction(foroPayload);
    if (!syncRes.synced && syncRes.httpStatus === 401) {
      const refreshed = await restoreSessionFromServer();
      if (refreshed.ok && refreshed.token) {
        syncRes = await tryExtendedAction({ ...foroPayload, token: refreshed.token });
      }
    }
    if (!syncRes.synced && syncRes.data && typeof syncRes.data.error === 'string') {
      setForumError(syncRes.data.error);
      return { ok: false, error: syncRes.data.error };
    }

    const resolvedId =
      syncRes.synced && syncRes.data?.id ? `remote-${String(syncRes.data.id)}` : `foro-${Date.now()}`;

    const post: ForumPost = {
      id: resolvedId,
      curso_id: CYBERSECURITY_COURSE.id,
      autor:
        syncRes.synced && typeof syncRes.data?.autor === 'string'
          ? syncRes.data.autor
          : forumAuthor,
      rol: user.rol,
      fecha:
        syncRes.synced && typeof syncRes.data?.fecha === 'string'
          ? syncRes.data.fecha
          : 'Ahora mismo',
      mensaje: text,
      ...(payload.parentId ? { parentId: payload.parentId } : {}),
      ...(payload.titulo ? { titulo: payload.titulo } : {}),
      estado: payload.estado || 'debate',
      fijado: false,
      reacciones: { duda: [], suspenso: [], entendi: [], util: [] },
      createdAtMs: Date.now(),
    };

    setForumPosts((prev) => (prev.some((p) => p.id === resolvedId) ? prev : [...prev, post]));
    setSeenForumIds((prev) => (prev.includes(resolvedId) ? prev : [...prev, resolvedId]));
    if (!payload.parentId) {
      setForumDraft('');
    }

    if (!syncRes.synced && !syncRes.unsupportedAction) {
      enqueuePendingSync({
        id: `foro:${post.id}`,
        kind: 'extendedAction',
        payload: foroPayload,
        createdAt: Date.now(),
      });
    }
    setForumNotice(
      syncRes.synced
        ? 'Tu intervención ya es visible en los hilos compartidos y suma en la Pregunta 4.'
        : 'Guardado localmente sin conexión; se publicará automáticamente al reconectarse.'
    );
    return { ok: true };
  };

  const handleReactForumPost = async (postId: string, reaction: ForumReactionKey) => {
    if (!currentActorKey) return;
    setForumPosts((prev) =>
      prev.map((p) => {
        if (p.id !== postId) return p;
        const base = p.reacciones || { duda: [], suspenso: [], entendi: [], util: [] };
        const current = Array.isArray(base[reaction]) ? base[reaction] : [];
        const exists = current.includes(currentActorKey);
        return {
          ...p,
          reacciones: {
            ...base,
            [reaction]: exists
              ? current.filter((k) => k !== currentActorKey)
              : [...current, currentActorKey],
          },
        };
      })
    );

    if (postId.startsWith('remote-')) {
      try {
        const res = await reactForumPost({
          postId,
          reaction,
          actor: user.rol === 'profesor' ? undefined : studentTeam,
          token: user.token,
        });
        if (res.ok && res.reacciones) {
          setForumPosts((prev) =>
            prev.map((p) => (p.id === postId ? { ...p, reacciones: res.reacciones } : p))
          );
        }
      } catch {
        // Keep optimistic state if temporarily offline
      }
    }
  };

  const handleModerateForumPost = async (
    postId: string,
    patch: { fijado?: boolean; estado?: ForumPostEstado }
  ) => {
    if (user.rol !== 'profesor') return;
    setForumPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              ...(patch.fijado !== undefined ? { fijado: patch.fijado } : {}),
              ...(patch.estado !== undefined ? { estado: patch.estado } : {}),
            }
          : p
      )
    );
    if (postId.startsWith('remote-')) {
      try {
        const res = await moderateForumPost({
          postId,
          fijado: patch.fijado,
          estado: patch.estado,
          token: user.token,
        });
        if (res.ok) {
          setForumNotice(
            patch.fijado !== undefined
              ? patch.fijado
                ? 'Hilo fijado en la parte superior del foro.'
                : 'Hilo desfijado.'
              : patch.estado === 'resuelta'
              ? 'Duda marcada como resuelta.'
              : 'Duda reabierta para seguimiento.'
          );
        }
      } catch {
        // Keep local optimistic update
      }
    }
  };

  const handleDeleteForumPost = async (postId: string) => {
    if (user.rol !== 'profesor') return;
    setForumNotice(null);
    setDeletedForumIds((prev) => (prev.includes(postId) ? prev : [...prev, postId]));
    setForumPosts((prev) => prev.filter((p) => p.id !== postId && p.parentId !== postId));

    if (postId.startsWith('remote-')) {
      const ok = await deleteForumPostFromSheets(postId, user.token);
      if (!ok && typeof navigator !== 'undefined' && navigator.onLine === false) {
        enqueuePendingSync({
          id: `del-foro:${postId}`,
          kind: 'extendedAction',
          payload: {
            accion: 'eliminarForo',
            postId: postId.slice(7),
            token: user.token,
          },
          createdAt: Date.now(),
        });
      }
      setForumNotice(
        ok
          ? 'Mensaje eliminado del foro compartido.'
          : 'Eliminado en esta vista; se sincronizará con el servidor al reconectarse.'
      );
    } else {
      setForumNotice('Mensaje eliminado del foro.');
    }
  };

  const handleAddLesson = (
    courseId: string | number,
    titulo: string,
    resumen: string,
    contenidoTexto: string
  ) => {
    if (String(courseId) === String(CYBERSECURITY_COURSE.id)) {
      const baseCourse =
        extraCourses.find((c) => String(c.id) === String(CYBERSECURITY_COURSE.id)) ||
        CYBERSECURITY_COURSE;
      const nextNum = baseCourse.clases.length + 1;
      const updated: Course = {
        ...baseCourse,
        clases: [
          ...baseCourse.clases,
          {
            id: `clase-${Date.now()}`,
            numero: nextNum,
            titulo,
            resumen,
            duracion: '20 min',
            contenido: [{ subtitulo: 'Contenido de la clase', texto: contenidoTexto }],
          },
        ],
      };
      setExtraCourses((prev) => [
        ...prev.filter((c) => String(c.id) !== String(CYBERSECURITY_COURSE.id)),
        updated,
      ]);
    } else {
      setExtraCourses((prev) =>
        prev.map((c) =>
          String(c.id) === String(courseId)
            ? {
                ...c,
                clases: [
                  ...c.clases,
                  {
                    id: `clase-${Date.now()}`,
                    numero: c.clases.length + 1,
                    titulo,
                    resumen,
                    duracion: '20 min',
                    contenido: [{ subtitulo: 'Contenido de la clase', texto: contenidoTexto }],
                  },
                ],
              }
            : c
        )
      );
    }
  };

  const handleAddPdfResource = (pdf: PdfResource) => {
    setCustomPdfs((prev) => [pdf, ...prev]);
  };

  const handleAddAssignment = (assignment: Assignment) => {
    setCustomTasks((prev) => [...prev, assignment]);
  };

  const handleAddQuizQuestion = (
    _courseId: string | number,
    lessonId: string,
    question: QuizQuestion
  ) => {
    setCustomQuizzes((prev) => ({
      ...prev,
      [lessonId]: [...(prev[lessonId] || []), question],
    }));
  };

  const handleGradeSubmission = (
    submissionId: string,
    puntos: number,
    retroalimentacion: string,
    questionScores?: Record<string, number>
  ) => {
    setSubmissions((prev) =>
      prev.map((s) => {
        if (s.id !== submissionId) return s;
        let nextTexto = s.texto;
        if (questionScores && (s.texto.startsWith('QUIZ_V2:') || s.texto.startsWith('QUIZ_V1:'))) {
          const prefix = s.texto.startsWith('QUIZ_V2:') ? 'QUIZ_V2:' : 'QUIZ_V1:';
          try {
            const parsed = JSON.parse(s.texto.slice(prefix.length)) as Record<string, unknown>;
            nextTexto = `${prefix}${JSON.stringify({
              ...parsed,
              questionScores,
              teacherScore: puntos,
              teacherFeedback: retroalimentacion,
              gradedByTeacher: true,
            })}`;
          } catch {
            // keep original payload
          }
        }
        return {
          ...s,
          texto: nextTexto,
          estado: 'Calificado',
          puntos,
          retroalimentacion,
          autoEvaluada: false,
        };
      })
    );
  };

  const handleGradeForumTeam = (payload: {
    grupo: string;
    equipo: string;
    puntos: number;
    retroalimentacion: string;
    criterios: {
      participacion: number;
      argumentacion: number;
      interaccion: number;
      ejemplos: number;
    };
    postsCount: number;
    id?: string;
    fecha?: string;
  }) => {
    const label = `${payload.grupo.trim()} · ${payload.equipo.trim()}`;
    const compact = (v: string) => v.trim().toLowerCase().replace(/\s+/g, '');
    const puntosBase4 = Math.round(((payload.puntos / 100) * 4) * 10) / 10;
    const texto = `FORO_GRADE_V1:${JSON.stringify({
      puntosBase4,
      criterios: payload.criterios,
      postsCount: payload.postsCount,
    })}`;
    const fecha =
      payload.fecha ||
      new Date().toLocaleString('es-ES', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

    setSubmissions((prev) => {
      const idx = prev.findIndex(
        (s) =>
          String(s.tarea_id) === 'foro-evaluacion' &&
          compact(s.estudiante_nombre) === compact(label)
      );
      if (idx >= 0) {
        return prev.map((s, i) =>
          i === idx
            ? {
                ...s,
                texto,
                fecha,
                estado: 'Calificado',
                puntos: payload.puntos,
                retroalimentacion: payload.retroalimentacion,
                autoEvaluada: false,
              }
            : s
        );
      }
      return [
        {
          id: payload.id || `foro-grade-${Date.now()}`,
          tarea_id: 'foro-evaluacion',
          curso_id: 'ciberseguridad-ipu',
          estudiante_id: 'foro',
          estudiante_nombre: label,
          texto,
          fecha,
          estado: 'Calificado',
          puntos: payload.puntos,
          retroalimentacion: payload.retroalimentacion,
          autoEvaluada: false,
        },
        ...prev,
      ];
    });
  };

  const handleGradeFinalProject = (
    proyectoId: string,
    notaTeoria: number,
    notaPractica: number,
    clave: ProjectRubricCriterion[],
    retroalimentacion: string
  ) => {
    setFinalProjects((prev) =>
      prev.map((p) =>
        p.id === proyectoId
          ? {
              ...p,
              estado: 'Calificado',
              nota_teoria: notaTeoria,
              nota_practica: notaPractica,
              nota_total: Math.round((notaTeoria + notaPractica) * 10) / 10,
              clave,
              retroalimentacion,
            }
          : p
      )
    );
  };

  const handleModerateQuizAttempt = (
    lessonId: string,
    teacherScore: number,
    teacherFeedback: string,
    questionScores?: Record<string, number>
  ) => {
    const storageKey = teamQuizPrefix ? `${teamQuizPrefix}::${lessonId}` : lessonId;
    setQuizAttempts((prev) => {
      const existing = prev[storageKey] || prev[lessonId];
      const lesson = allCourses.flatMap((c) => c.clases).find((l) => l.id === lessonId);
      const totalQ = lesson?.quiz?.length || existing?.total || 1;
      const baseAttempt: QuizAttempt = existing || {
        lessonId,
        score: Math.round((teacherScore / 100) * totalQ),
        total: totalQ,
        fecha: new Date().toLocaleDateString('es-ES', {
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        }),
        answers: {},
      };
      return {
        ...prev,
        [storageKey]: {
          ...baseAttempt,
          teacherScore,
          teacherFeedback,
          gradedByTeacher: true,
          questionScores: questionScores || baseAttempt.questionScores,
        },
      };
    });
  };

  const handleResetTeamProgress = async (
    grupo: string,
    equipo: string,
    modo: TeamResetMode,
    recordIds?: TeamResetRecordIds
  ) => {
    const res = await resetTeamProgressInSheets({
      rol: user.rol,
      token: user.token,
      grupo,
      equipo,
      modo,
      recordIds,
    });
    resetLocalTeamLock(grupo, equipo);
    if (modo === 'probando') {
      setLocalTeamPenalty(grupo, equipo, 0);
    } else if (res.ok && typeof res.penalizacionPts === 'number') {
      setLocalTeamPenalty(grupo, equipo, res.penalizacionPts);
    } else if (modo === 'injustificado' && !res.ok) {
      addLocalTeamPenalty(grupo, equipo, 2);
    }

    const regIdSet = new Set((recordIds?.registryIds || []).map((id) => String(id).trim()).filter(Boolean));
    const subIdSet = new Set((recordIds?.submissionIds || []).map((id) => String(id).trim()).filter(Boolean));
    const forumIdSet = new Set<string>();
    (recordIds?.forumIds || []).forEach((id) => {
      const clean = String(id).trim();
      if (!clean) return;
      forumIdSet.add(clean);
      forumIdSet.add(clean.replace(/^remote-/, ''));
      if (!clean.startsWith('remote-')) forumIdSet.add(`remote-${clean}`);
    });
    const projIdSet = new Set((recordIds?.projectIds || []).map((id) => String(id).trim()).filter(Boolean));

    const compact = (s: string) => s.trim().toLowerCase().replace(/\s+/g, '');
    const grupoCompact = compact(grupo);
    const equipoCompact = compact(equipo);
    const isSinGrupo = !grupoCompact || grupoCompact === 'singrupo';
    const isSinEquipo = !equipoCompact || equipoCompact === 'sinequipo';
    const etiquetaCompact = compact(`${grupo}·${equipo}`);
    const etiquetaAltCompact = compact(`${grupo}${equipo}`);
    const matchesTeamLabel = (rawText: string) => {
      const txt = compact(rawText);
      if (!txt || isSinGrupo) return false;
      if (isSinEquipo) {
        const idxG = txt.indexOf(grupoCompact);
        if (idxG < 0) return false;
        const nextG = txt.charAt(idxG + grupoCompact.length);
        if (nextG && /[0-9]/.test(nextG)) return false;
        return !/equipo[1-8]/.test(txt);
      }
      for (const pat of [etiquetaCompact, etiquetaAltCompact]) {
        const idx = txt.indexOf(pat);
        if (idx >= 0) {
          const nextCh = txt.charAt(idx + pat.length);
          if (!nextCh || !/[0-9]/.test(nextCh)) return true;
        }
      }
      const idxE = txt.indexOf(equipoCompact);
      if (txt.includes(grupoCompact) && idxE >= 0) {
        const nextCh = txt.charAt(idxE + equipoCompact.length);
        if (!nextCh || !/[0-9]/.test(nextCh)) return true;
      }
      return false;
    };
    const matchesGroupTeamCols = (gVal: string, eVal: string) => {
      if (isSinGrupo) return false;
      if (compact(gVal) !== grupoCompact) return false;
      const eN = compact(eVal);
      if (eN === equipoCompact) return true;
      if (isSinEquipo) return !eN || eN === 'sinequipo' || !/equipo[1-8]/.test(eN);
      const idxE = eN.indexOf(equipoCompact);
      if (idxE >= 0) {
        const nextCh = eN.charAt(idxE + equipoCompact.length);
        if (!nextCh || !/[0-9]/.test(nextCh)) return true;
      }
      return false;
    };

    const teamLabelLower = `${grupo.trim()} · ${equipo.trim()}`.toLowerCase();
    setSubmissions((prev) =>
      prev.filter(
        (s) => !subIdSet.has(String(s.id).trim()) && !matchesTeamLabel(s.estudiante_nombre)
      )
    );
    setQuizAttempts((prev) => {
      const next: Record<string, QuizAttempt> = {};
      const prefix = `${teamLabelLower}::`;
      Object.entries(prev).forEach(([k, v]) => {
        const [kTeam] = k.split('::');
        if (!k.toLowerCase().startsWith(prefix) && !matchesTeamLabel(kTeam || '')) {
          next[k] = v;
        }
      });
      return next;
    });
    if (modo === 'probando') {
      const removedPostIds = Array.from(
        new Set([
          ...forumPosts
            .filter((fp) => forumIdSet.has(fp.id) || matchesTeamLabel(fp.autor || ''))
            .map((fp) => fp.id),
          ...Array.from(forumIdSet),
        ])
      );
      if (removedPostIds.length > 0) {
        const mergedDeleted = Array.from(new Set([...deletedForumRef.current, ...removedPostIds]));
        deletedForumRef.current = mergedDeleted;
        setDeletedForumIds(mergedDeleted);
      }
      setForumPosts((prev) =>
        prev.filter((fp) => !forumIdSet.has(fp.id) && !matchesTeamLabel(fp.autor || ''))
      );
      setFinalProjects((prev) =>
        prev.filter(
          (fp) => !projIdSet.has(String(fp.id).trim()) && !matchesGroupTeamCols(fp.grupo, fp.equipo)
        )
      );
      setTeamRegistry((prev) =>
        prev.filter(
          (row) =>
            !regIdSet.has(String(row.id).trim()) && !matchesGroupTeamCols(row.grupo, row.equipo)
        )
      );
    } else {
      const nextPenalty =
        res.ok && typeof res.penalizacionPts === 'number'
          ? res.penalizacionPts
          : modo === 'injustificado'
          ? getLocalTeamPenalty(grupo, equipo)
          : undefined;
      setTeamRegistry((prev) =>
        prev
          .map((row) =>
            !regIdSet.has(String(row.id).trim()) && !matchesGroupTeamCols(row.grupo, row.equipo)
              ? row
              : {
                  ...row,
                  jefeEquipo: '',
                  integrantes: '',
                  totalIntegrantes: 0,
                  reinicios: (row.reinicios || 0) + 1,
                  penalizacionPts: nextPenalty ?? row.penalizacionPts ?? 0,
                  ultimoMotivoReinicio: modo,
                }
          )
          .filter(
            (row) =>
              Boolean(row.jefeEquipo?.trim()) || (Number(row.penalizacionPts) || 0) > 0
          )
      );
    }
    setPendingSyncQueue((prev) => {
      const next = prev.filter((item) => {
        if (
          item.kind === 'teamSession' &&
          matchesGroupTeamCols(
            String(item.payload.grupo || ''),
            String(item.payload.equipo || '')
          )
        ) {
          return false;
        }
        if (
          item.localRefId &&
          subIdSet.has(String(item.localRefId).trim())
        ) {
          return false;
        }
        if (matchesTeamLabel(String(item.payload.estudianteNombre || ''))) {
          return false;
        }
        if (
          modo === 'probando' &&
          item.kind === 'extendedAction' &&
          item.payload.accion === 'publicarForo' &&
          matchesTeamLabel(String(item.payload.autor || ''))
        ) {
          return false;
        }
        return true;
      });
      pendingSyncRef.current = next;
      return next;
    });
    return res;
  };

  const handleClearAllRecords = async () => {
    const res = await clearAllRecordsInSheets({
      rol: user.rol,
      token: user.token,
    });
    clearAllLocalTeamLocks();
    clearAllLocalTeamPenalties();
    setTeamRegistry([]);
    setSubmissions([]);
    setQuizAttempts({});
    setFinalProjects([]);

    const studentPostIds = forumPosts
      .filter((fp) => fp.rol !== 'profesor')
      .map((fp) => fp.id);
    const initialStudentIds = INITIAL_FORUM_POSTS
      .filter((fp) => fp.rol !== 'profesor')
      .map((fp) => fp.id);
    const toMarkDeleted = Array.from(
      new Set([...deletedForumRef.current, ...studentPostIds, ...initialStudentIds])
    );
    deletedForumRef.current = toMarkDeleted;
    setDeletedForumIds(toMarkDeleted);
    setForumPosts((prev) => prev.filter((fp) => fp.rol === 'profesor'));

    setPendingSyncQueue([]);
    pendingSyncRef.current = [];
    return res;
  };

  const handleEnterProfessorTestPreview = (grupo: string, equipo: string) => {
    if (user.rol !== 'profesor') return;
    const sanitizedProf = sanitizeSessionForStorage(user);
    try {
      sessionStorage.setItem(STORAGE_KEYS.profReturnSession, JSON.stringify(sanitizedProf));
    } catch {
      // Ignore storage error
    }
    setReturnableProfSession(sanitizedProf);
    setStudentTeam(equipo);
    setStudentMemberName('Prueba Docente');
    setUser({
      id: user.id,
      nombre: `Prueba Docente (${grupo})`,
      usuario: grupo,
      rol: 'estudiante',
      grupo,
      equipo,
      jefeEquipo: 'Prueba Docente',
      integrantes: 'Prueba Docente (Sesión de verificación)',
      source: user.source,
      serverEpoch: user.serverEpoch,
      penalizacionPts: getLocalTeamPenalty(grupo, equipo),
    });
    setMainView('inicio');
  };

  const handleReturnProfessorWithoutLoss = () => {
    if (returnableProfSession) {
      const restored = returnableProfSession;
      try {
        sessionStorage.removeItem(STORAGE_KEYS.profReturnSession);
      } catch {
        // Ignore storage error
      }
      setReturnableProfSession(null);
      setUser(restored);
      setMainView('docente');
      return;
    }
    if (user.rol === 'profesor') {
      setMainView('docente');
    }
  };

  const handleLogout = () => {
    try {
      sessionStorage.removeItem(STORAGE_KEYS.profReturnSession);
    } catch {
      // Ignore storage error
    }
    markManualLogout(true);
    setReturnableProfSession(null);
    setUser(null);
    void logoutFromClassroom();
    void signOutFirebase();
  };

  const getMySubmissionForTask = (tareaId: string | number) =>
    submissions.find(
      (s) =>
        String(s.tarea_id) === String(tareaId) &&
        s.estudiante_nombre.trim().toLowerCase() === studentSubmitterName.trim().toLowerCase()
    );

  const visibleCourses =
    courseFilter === 'ciberseguridad'
      ? allCourses.filter((c) => c.titulo.toLowerCase().includes('ciberseguridad'))
      : courseFilter === 'teleformacion'
      ? allCourses.filter(
          (c) =>
            c.titulo.toLowerCase().includes('teleformación') ||
            c.titulo.toLowerCase().includes('teleformacion')
        )
      : allCourses;

  const myQuizzesCompleted = allUniqueQuizLessons.filter((l) => getQuizAttempt(l.id)).length;
  const totalQuizzes = allUniqueQuizLessons.length;
  const myTaskSubmissions = allUniqueTasks
    .map((t) => getMySubmissionForTask(t.id))
    .filter((s): s is Submission => Boolean(s));
  const mySubmissionsCount = myTaskSubmissions.length;
  const myGradedTaskScores = myTaskSubmissions
    .map((s) => s.puntos)
    .filter((p): p is number => typeof p === 'number' && !Number.isNaN(p));
  const promedioTareas = myGradedTaskScores.length
    ? Math.round(myGradedTaskScores.reduce((a, b) => a + b, 0) / myGradedTaskScores.length)
    : null;

  const quizPercentages = allUniqueQuizLessons
    .map((l) => getQuizAttempt(l.id))
    .filter((a): a is QuizAttempt => Boolean(a))
    .map((a) =>
      a.gradedByTeacher && a.teacherScore !== undefined
        ? a.teacherScore
        : Math.round(((a.effectiveScore ?? a.score) / Math.max(1, a.total)) * 100)
    );

  const activeTeamPenaltyPts =
    user.rol === 'estudiante' && user.grupo
      ? Math.max(user.penalizacionPts || 0, getLocalTeamPenalty(user.grupo, studentTeam))
      : 0;

  const baseEvidence: MoodleEvidenceSnapshot = {
    clasesCompletadas: completedLessons.length,
    totalClases: cyberCourse.clases.length,
    cuestionariosHechos: myQuizzesCompleted,
    promedioCuestionarios: quizPercentages.length
      ? Math.round(quizPercentages.reduce((a, b) => a + b, 0) / quizPercentages.length)
      : null,
    laboratorioPhishing: labCompleted,
    mensajesForo: myForumCount,
    foroPuntosBase4: myForumEvaluation.puntosBase4,
    foroCalificadoPorDocente: Boolean(myForumEvaluation.gradedByTeacher),
    foroRetroalimentacion:
      myForumEvaluation.teacherFeedback || myForumEvaluation.resumen,
    tareasEntregadas: mySubmissionsCount,
    promedioTareas,
    penalizacionReiniciosPts: activeTeamPenaltyPts,
  };
  const moodleEvidence: MoodleEvidenceSnapshot = {
    ...baseEvidence,
    notaPregunta4Base20: calculatePregunta4Base20(baseEvidence),
  };

  const myGroupFinalProjects = finalProjects.filter(
    (p) =>
      !user.grupo ||
      p.grupo.replace(/\s+/g, '').toLowerCase() === user.grupo.replace(/\s+/g, '').toLowerCase()
  );

  const courseTabLabels: Record<CourseTab, string> = {
    contenido: 'Curso y Recursos',
    tareas: 'Tareas',
    proyecto: 'Proyecto Final',
    foro: 'Foro',
    calificaciones: 'Calificaciones',
    participantes: 'Participantes',
  };

  const navItems: Array<{
    id: MainView;
    label: string;
    mobileLabel: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    ...(!IS_ADMIN_ONLY || user.rol !== 'profesor'
      ? [
          {
            id: 'inicio' as const,
            label: 'Inicio',
            mobileLabel: 'Inicio',
            icon: <Home className="h-[22px] w-[22px]" aria-hidden="true" />,
          },
        ]
      : []),
    {
      id: 'curso' as const,
      label: 'Curso',
      mobileLabel: 'Curso',
      icon: <GraduationCap className="h-[22px] w-[22px]" aria-hidden="true" />,
    },
    {
      id: 'foro' as const,
      label: 'Foro',
      mobileLabel: 'Foro',
      icon: <MessageSquare className="h-[22px] w-[22px]" aria-hidden="true" />,
      badge: unreadForumCount > 0 ? unreadForumCount : undefined,
    },
    ...(ALLOW_ADMIN_UI && user.rol === 'profesor'
      ? [
          {
            id: 'docente' as const,
            label: 'Docente',
            mobileLabel: 'Docente',
            icon: <Users className="h-[22px] w-[22px]" aria-hidden="true" />,
          },
        ]
      : [
          {
            id: 'notas' as const,
            label: 'Notas',
            mobileLabel: 'Notas',
            icon: <Award className="h-[22px] w-[22px]" aria-hidden="true" />,
          },
        ]),
  ];

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-col pb-8">
      {/* Facebook-style Integrated Header synced with Phone Status Bar */}
      <header className="sticky top-0 z-30 border-b border-[#E4E6EB] bg-white pt-safe shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
        {/* Top Row: Brand Wordmark + Centered Desktop Tabs + Circular Action Icons */}
        <div className="mx-auto flex h-[52px] max-w-6xl items-center justify-between gap-3 px-3.5 sm:px-6 md:h-14">
          <button
            type="button"
            onClick={() => setMainView(IS_ADMIN_ONLY && user.rol === 'profesor' ? 'docente' : 'inicio')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 min-w-0"
          >
            <img
              src={appBadgeIcon}
              alt="Logo Aula IPU"
              referrerPolicy="no-referrer"
              className="h-9 w-9 shrink-0 rounded-full object-cover shadow-xs ring-1 ring-slate-200/80"
            />
            <span className="font-display text-lg font-extrabold tracking-tight text-[#0F6CBF] truncate max-w-[175px] sm:max-w-none">
              <span className="lg:hidden">{IS_ADMIN_ONLY ? 'Admin IPU' : 'Aula IPU'}</span>
              <span className="hidden lg:inline">{INSTITUTION_NAME}</span>
            </span>
          </button>

          {/* Desktop Centered Icon + Label Navigation Tabs */}
          <nav
            aria-label="Navegación principal"
            className="hidden md:flex h-full items-stretch justify-center gap-1"
          >
            {navItems.map((item) => {
              const active = mainView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMainView(item.id)}
                  title={item.label}
                  aria-label={item.label}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex items-center gap-2 px-4 lg:px-6 my-1 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-[#0F6CBF]'
                      : 'text-[#65676B] hover:bg-[#F0F2F5] hover:text-[#1D2125]'
                  }`}
                >
                  <span className="relative inline-flex items-center justify-center">
                    {item.icon}
                    {item.badge !== undefined && (
                      <span className="absolute -top-1.5 -right-2 inline-flex min-w-[16px] h-4 items-center justify-center rounded-full bg-[#E41E3F] px-1 font-mono text-[10px] font-bold leading-none text-white tabular-nums">
                        {item.badge > 99 ? '99+' : item.badge}
                      </span>
                    )}
                  </span>
                  <span className="hidden lg:inline">{item.label}</span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-2 -bottom-1 h-[3px] rounded-t-full bg-[#0F6CBF]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Action Cluster (Facebook-style 40px circular icon buttons) */}
          <div className="flex items-center gap-2 shrink-0">
            {ALLOW_ADMIN_UI &&
              (returnableProfSession || (user.rol === 'profesor' && mainView !== 'docente')) && (
                <button
                  type="button"
                  onClick={handleReturnProfessorWithoutLoss}
                  aria-label="Retornar al Panel Docente"
                  title="Retornar sin pérdidas al Panel Docente"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#EBF4FD] text-[#0F6CBF] hover:bg-[#DCEBFA] active:scale-[0.96] transition shrink-0"
                >
                  <Undo2 className="h-[18px] w-[18px]" aria-hidden="true" />
                </button>
              )}
            {user.source === 'sheets' && (
              <button
                type="button"
                onClick={() => void syncFromSheets()}
                disabled={syncing}
                aria-label="Sincronizar aula"
                title={syncing ? 'Sincronizando...' : 'Sincronizar aula'}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#F0F2F5] text-[#1D2125] hover:bg-[#E4E6EB] active:scale-[0.96] transition disabled:opacity-60 shrink-0"
              >
                <RefreshCw
                  className={`h-[18px] w-[18px] ${syncing ? 'animate-spin text-[#0F6CBF]' : ''}`}
                  aria-hidden="true"
                />
              </button>
            )}
            <PWAInstallButton variant="icon" />
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Cerrar sesión"
              title="Cerrar sesión"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#F0F2F5] text-[#1D2125] hover:bg-red-50 hover:text-red-700 active:scale-[0.96] transition shrink-0"
            >
              <LogOut className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Mobile Second Row: Facebook-style Integrated Top Icon Navigation Strip */}
        <nav
          aria-label="Navegación principal móvil"
          className="grid border-t border-[#F0F2F5] md:hidden"
          style={{ gridTemplateColumns: `repeat(${navItems.length}, minmax(0, 1fr))` }}
        >
          {navItems.map((item) => {
            const active = mainView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setMainView(item.id)}
                aria-label={item.mobileLabel}
                aria-current={active ? 'page' : undefined}
                className={`relative flex h-11 min-h-[44px] items-center justify-center transition-colors active:bg-[#F0F2F5] ${
                  active ? 'text-[#0F6CBF]' : 'text-[#65676B]'
                }`}
              >
                <span className="relative inline-flex items-center justify-center">
                  {item.icon}
                  {item.badge !== undefined && (
                    <span className="absolute -top-1.5 -right-2.5 inline-flex min-w-[17px] h-[17px] items-center justify-center rounded-full bg-[#E41E3F] px-1 font-mono text-[10px] font-bold leading-none text-white ring-2 ring-white tabular-nums">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-1/2 h-[3px] w-12 -translate-x-1/2 rounded-t-full bg-[#0F6CBF]"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Container */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-6 lg:py-8">
        <PWAInstallBanner compact />
        {justUpdatedVer && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
            <span>
              Aplicación actualizada correctamente a <strong>{justUpdatedVer}</strong>.
            </span>
            <button
              type="button"
              onClick={() => setJustUpdatedVer(null)}
              aria-label="Cerrar aviso"
              className="rounded p-1 text-emerald-700 hover:bg-emerald-100"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
        {newVersionAvailable && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FFE3C2] bg-[#FFF8F0] px-4 py-2.5 text-xs text-[#8A3D00]">
            <span>
              Hay una nueva versión disponible (<strong>{newVersionAvailable}</strong>). Tus datos guardados no se pierden al actualizar.
            </span>
            <button
              type="button"
              disabled={applyingInAppUpdate}
              onClick={async () => {
                setApplyingInAppUpdate(true);
                await performSafeUpdateCheck({ forceReload: true });
                setApplyingInAppUpdate(false);
              }}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#0F6CBF] px-3 py-1 text-xs font-semibold text-white hover:bg-[#0B5699] disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${applyingInAppUpdate ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{applyingInAppUpdate ? 'Actualizando...' : 'Actualizar ahora'}</span>
            </button>
          </div>
        )}
        {syncWarningMsg && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-950">
            <span>{syncWarningMsg}</span>
            <button
              type="button"
              onClick={() => setSyncWarningMsg(null)}
              aria-label="Cerrar advertencia"
              className="rounded p-1 text-amber-800 hover:bg-amber-100"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
        {/* VIEW: INICIO / ÁREA PERSONAL */}
        {mainView === 'inicio' && (
          <div className="space-y-8">
            <section className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  {INSTITUTION_NAME} · {user.rol === 'profesor' ? 'Docente Titular' : 'Estudiante'} ·{' '}
                  {user.source === 'sheets' ? 'Conectado al Aula Virtual' : 'Modo Práctica Local'}
                </p>
                <h1 className="mt-1 font-display text-2xl font-bold text-slate-900 sm:text-3xl">
                  Hola, {user.nombre}
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCourseId(CYBERSECURITY_COURSE.id);
                    setCourseTab('proyecto');
                    setMainView('curso');
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  <Award className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                  <span>Proyecto Final (100 pts)</span>
                </button>
                {user.source === 'sheets' && (
                  <button
                    type="button"
                    onClick={() => void syncFromSheets()}
                    disabled={syncing}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                    <span>Sincronizar aula</span>
                  </button>
                )}
                {ALLOW_ADMIN_UI && user.rol === 'profesor' && (
                  <button
                    type="button"
                    onClick={() => setMainView('docente')}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#0F6CBF] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0B5699]"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>Panel Docente</span>
                  </button>
                )}
              </div>
            </section>

            {/* Summary KPI Row */}
            <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">Cursos activos</p>
                <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
                  {allCourses.length}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">Avance Ciberseguridad</p>
                <p className="mt-1 font-display text-2xl font-bold text-[#0F6CBF] tabular-nums">
                  {cyberProgress}%
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">Evaluaciones</p>
                <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
                  {myQuizzesCompleted} / {totalQuizzes}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">Tareas entregadas</p>
                <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
                  {user.rol === 'profesor'
                    ? submissions.length
                    : `${mySubmissionsCount} / ${cyberCourse.tareas.length}`}
                </p>
              </div>
            </section>

            {user.rol === 'estudiante' && (
              <section className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#0F6CBF]">
                      {user.continuingProgress
                        ? 'Continúa tu progreso · Registro vigente bloqueado'
                        : 'Registro vigente activado'}
                    </p>
                    <p className="text-sm font-bold text-slate-900">
                      {studentSubmitterName} · Jefe: {user.jefeEquipo || studentMemberName || '—'} (
                      {extractMemberSet(user.jefeEquipo || '', user.integrantes || '').length} integrantes)
                    </p>
                    {user.integrantes && (
                      <p className="text-xs text-slate-700">
                        Integrantes registrados: {user.integrantes}
                      </p>
                    )}
                    <p className="text-[11px] text-slate-600">
                      Progreso actual: {myQuizzesCompleted}/6 quizzes · {mySubmissionsCount}/6
                      tareas · {myForumCount} aportes en foro ({moodleEvidence.notaPregunta4Base20 ?? 0}
                      /20 pts Preg. 4
                      {activeTeamPenaltyPts > 0
                        ? ` · incluye -${activeTeamPenaltyPts} pts por reinicio injustificado`
                        : ''}
                      ). Solo el profesor puede reiniciar un registro.
                    </p>
                  </div>
                  {(() => {
                    const deadlineInfo = formatDeadlineInfo(
                      uploadConfig,
                      user.fechaLimite,
                      user.grupo
                    );
                    return (
                      <div
                        className={`shrink-0 rounded-xl border bg-white px-3.5 py-2.5 text-left sm:text-right ${
                          deadlineInfo.closed
                            ? 'border-red-200'
                            : deadlineInfo.urgent
                            ? 'border-amber-300'
                            : 'border-blue-200'
                        }`}
                      >
                        <p className="text-[11px] font-medium text-slate-500">
                          Entrega del Proyecto Final
                        </p>
                        <p
                          className={`font-mono text-xs font-bold ${
                            deadlineInfo.closed
                              ? 'text-red-700'
                              : deadlineInfo.urgent
                              ? 'text-amber-800'
                              : 'text-[#0F6CBF]'
                          }`}
                        >
                          {deadlineInfo.label}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-600">
                          {deadlineInfo.statusText} ·{' '}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCourseId(CYBERSECURITY_COURSE.id);
                              setCourseTab('proyecto');
                              setMainView('curso');
                            }}
                            className="font-semibold text-[#0F6CBF] hover:underline"
                          >
                            Ver entrega
                          </button>
                        </p>
                      </div>
                    );
                  })()}
                </div>
              </section>
            )}

            {/* Courses Grid */}
            <section className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Vista general de cursos
                </h2>
                <div className="inline-flex flex-wrap rounded-lg bg-slate-100 p-1 self-start">
                  <button
                    type="button"
                    onClick={() => setCourseFilter('todos')}
                    className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-semibold transition ${
                      courseFilter === 'todos'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Todos ({allCourses.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCourseFilter('ciberseguridad')}
                    className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-semibold transition ${
                      courseFilter === 'ciberseguridad'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Ciberseguridad
                  </button>
                  <button
                    type="button"
                    onClick={() => setCourseFilter('teleformacion')}
                    className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-semibold transition ${
                      courseFilter === 'teleformacion'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Teleformación
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {visibleCourses.map((course) => {
                  const progress = getCourseProgress(course);
                  const pdfCount = course.recursosPdf?.length || 0;

                  return (
                    <article
                      key={String(course.id)}
                      className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-slate-300 sm:p-6"
                    >
                      <div>
                        <p className="text-xs font-medium text-slate-500">
                          {course.codigo} · {course.profesor} · {course.clases.length} clases
                          {course.cargaHoraria ? ` · ${course.cargaHoraria}` : ''}
                          {pdfCount > 0 ? ` · ${pdfCount} PDF` : ''}
                        </p>
                        <h3 className="mt-2 font-display text-xl font-bold text-slate-900">
                          {course.titulo}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-slate-600">
                          {course.descripcion}
                        </p>
                      </div>

                      <div className="mt-5 space-y-4">
                        <div>
                          <div className="flex items-center justify-between text-xs text-slate-600">
                            <span>Progreso del curso</span>
                            <span className="font-mono font-semibold text-slate-900 tabular-nums">
                              {progress}%
                            </span>
                          </div>
                          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full bg-[#0F6CBF] transition-all duration-300"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleOpenCourse(course)}
                          className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#0F6CBF] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0B5699] active:scale-[0.99] transition"
                        >
                          <span>Entrar al curso</span>
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* VIEW: CURSO (MOODLE 4.X) */}
        {mainView === 'curso' && (
          <div className="space-y-5">
            {/* Moodle Breadcrumb Trail */}
            <nav
              aria-label="Ruta de navegación"
              className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500"
            >
              <button
                type="button"
                onClick={() => setMainView('inicio')}
                className="font-medium hover:text-[#0F6CBF] hover:underline"
              >
                Área personal
              </button>
              <span aria-hidden="true">/</span>
              <button
                type="button"
                onClick={() => setCourseTab('contenido')}
                className="font-medium hover:text-[#0F6CBF] hover:underline"
              >
                {activeCourse.titulo}
              </button>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-slate-800">{courseTabLabels[courseTab]}</span>
            </nav>

            {/* Course Header */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
              <p className="text-xs font-medium text-slate-500">
                {INSTITUTION_NAME} · {activeCourse.codigo} · {activeCourse.profesor}
                {activeCourse.cargaHoraria ? ` · ${activeCourse.cargaHoraria}` : ''}
                {activeCourse.nivel ? ` · ${activeCourse.nivel}` : ''}
              </p>
              <div className="mt-1 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h1 className="font-display text-2xl font-bold text-slate-900">
                  {activeCourse.titulo}
                </h1>
                <span className="font-mono text-xs font-semibold text-[#0F6CBF] tabular-nums">
                  Avance general: {getCourseProgress(activeCourse)}%
                </span>
              </div>
              {activeCourse.modalidad && (
                <p className="mt-1 text-xs text-slate-500">
                  Modalidad: {activeCourse.modalidad}
                </p>
              )}

              {user.rol === 'estudiante' && (
                <div className="mt-4 flex flex-col gap-2.5 rounded-xl border border-blue-200 bg-blue-50/60 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0F6CBF]">
                      Equipo autenticado: {studentSubmitterName} · Jefe: {studentMemberName || user.jefeEquipo || '—'}
                    </p>
                    <p className="text-[11px] text-slate-600">
                      {user.integrantes
                        ? `Integrantes: ${user.integrantes}`
                        : 'Las notas de quizzes, tareas, foro y proyecto se acumulan en esta sesión.'}
                    </p>
                  </div>
                  {user.equipo ? (
                    <span className="inline-flex items-center rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-[#0F6CBF] shrink-0">
                      Equipo bloqueado en sesión (cierra sesión para cambiar)
                    </span>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <ModernSelect
                        ariaLabel="Seleccionar equipo de trabajo"
                        size="sm"
                        value={studentTeam}
                        onChange={setStudentTeam}
                        options={[
                          'Equipo 1',
                          'Equipo 2',
                          'Equipo 3',
                          'Equipo 4',
                          'Equipo 5',
                          'Equipo 6',
                          'Equipo 7',
                          'Equipo 8',
                        ].map((eq) => ({ value: eq, label: eq }))}
                        className="w-36"
                      />
                      <input
                        type="text"
                        value={studentMemberName}
                        onChange={(e) => setStudentMemberName(e.target.value)}
                        placeholder="Nombre jefe de equipo"
                        className="w-44 min-h-[38px] rounded-lg border border-blue-200 bg-white px-2.5 text-xs text-slate-900"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Moodle Secondary Navigation Tabs */}
              <div className="mt-5 flex gap-1 overflow-x-auto border-b border-slate-200 pb-0">
                {(
                  [
                    { id: 'contenido', label: 'Curso' },
                    { id: 'tareas', label: `Tareas (${activeCourse.tareas.length})` },
                    { id: 'proyecto', label: 'Proyecto Final (100 pts)' },
                    {
                      id: 'foro',
                      label:
                        unreadForumCount > 0
                          ? `Foro (${visibleForumPosts.length} · ${unreadForumCount} nuevos)`
                          : `Foro (${visibleForumPosts.length})`,
                    },
                    { id: 'calificaciones', label: 'Calificaciones' },
                    { id: 'participantes', label: 'Participantes' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setCourseTab(t.id)}
                    className={`min-h-[42px] border-b-2 px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition ${
                      courseTab === t.id
                        ? 'border-[#0F6CBF] text-[#0F6CBF]'
                        : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Course Tab: Contenido, Secciones y PDFs */}
            {courseTab === 'contenido' && (
              <div className="space-y-6">
                {/* Inline PDF Viewer Modal/Card when previewing a PDF */}
                {activePdfPreview && isSafePdfReference(activePdfPreview.url) && (
                  <div className="rounded-2xl border border-slate-300 bg-white overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900">
                          {activePdfPreview.titulo}
                        </p>
                        <p className="text-xs text-slate-500">Visor PDF integrado</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <a
                          href={activePdfPreview.url}
                          download={`${activePdfPreview.titulo}.pdf`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Descargar</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => setActivePdfPreview(null)}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-slate-900 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-800"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Cerrar</span>
                        </button>
                      </div>
                    </div>
                    <iframe
                      title={activePdfPreview.titulo}
                      src={toEmbeddablePdfUrl(activePdfPreview.url)}
                      className="h-[460px] w-full bg-slate-100"
                    />
                  </div>
                )}

                {/* Moodle Collapsible Topic: PDF Resources (shown whenever PDFs exist or for professor quick hint) */}
                {((activeCourse.recursosPdf && activeCourse.recursosPdf.length > 0) ||
                  user.rol === 'profesor') && (
                  <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedTopics((prev) => ({ ...prev, pdfs: !prev.pdfs }))
                      }
                      className="flex w-full items-center justify-between gap-3 bg-slate-50 px-5 py-3.5 text-left"
                    >
                      <div className="flex items-center gap-2.5">
                        <ChevronDown
                          className={`h-4 w-4 text-slate-500 transition-transform ${
                            collapsedTopics.pdfs ? '-rotate-90' : ''
                          }`}
                        />
                        <span className="font-display text-sm font-bold text-slate-900">
                          Materiales y Libros en PDF ({activeCourse.recursosPdf?.length || 0})
                        </span>
                      </div>
                      <span className="text-xs text-slate-500">Recursos descargables</span>
                    </button>

                    {!collapsedTopics.pdfs && (
                      <div className="divide-y divide-slate-200 p-4 sm:px-5">
                        {!activeCourse.recursosPdf || activeCourse.recursosPdf.length === 0 ? (
                          <div className="flex flex-wrap items-center justify-between gap-3 py-2 text-xs text-slate-500">
                            <span>
                              {ALLOW_ADMIN_UI && user.rol === 'profesor'
                                ? 'Aún no has subido guías PDF a este curso.'
                                : 'El profesor aún no ha publicado guías PDF adicionales aquí.'}
                            </span>
                            {ALLOW_ADMIN_UI && user.rol === 'profesor' && (
                              <button
                                type="button"
                                onClick={() => setMainView('docente')}
                                className="font-semibold text-[#0F6CBF] hover:underline"
                              >
                                Subir primer PDF en Panel Docente →
                              </button>
                            )}
                          </div>
                        ) : (
                          activeCourse.recursosPdf.map((pdf) => (
                            <div
                              key={pdf.id}
                              className="flex flex-col gap-3 py-3 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="flex items-start gap-3 min-w-0">
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-700">
                                  <FileText className="h-5 w-5" aria-hidden="true" />
                                </div>
                                <div className="min-w-0">
                                  <p className="text-sm font-bold text-slate-900">{pdf.titulo}</p>
                                  <p className="text-xs text-slate-600">{pdf.descripcion}</p>
                                  <p className="mt-0.5 text-[11px] text-slate-400">
                                    Archivo PDF · {pdf.fecha}
                                    {pdf.tamano ? ` · ${pdf.tamano}` : ''}
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setActivePdfPreview(pdf)}
                                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0F6CBF] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B5699]"
                                >
                                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Leer PDF</span>
                                </button>
                                <a
                                  href={pdf.url}
                                  download={
                                    pdf.origen === 'archivo' ? `${pdf.titulo}.pdf` : undefined
                                  }
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                >
                                  {pdf.origen === 'archivo' ? (
                                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                  ) : (
                                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                  )}
                                  <span>{pdf.origen === 'archivo' ? 'Descargar' : 'Abrir'}</span>
                                </a>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </section>
                )}

                {activeCourse.clases.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
                    <BookOpen className="mx-auto h-8 w-8 text-slate-400" />
                    <h3 className="mt-3 text-base font-bold text-slate-900">
                      Este curso aún no tiene clases escritas publicadas
                    </h3>
                    <p className="mt-1 text-sm text-slate-600">
                      {ALLOW_ADMIN_UI && user.rol === 'profesor'
                        ? 'Puedes agregar clases o PDFs desde el Panel Docente.'
                        : 'El profesor publicará las clases próximamente, o entra al curso de Ciberseguridad.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleOpenCourse(CYBERSECURITY_COURSE)}
                      className="mt-4 min-h-[42px] rounded-lg bg-[#0F6CBF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B5699]"
                    >
                      Ir al curso Ciberseguridad
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
                    {/* Sidebar Moodle Course Index */}
                    <aside className="space-y-2.5 lg:col-span-4">
                      <div className="flex items-center justify-between px-1">
                        <h2 className="text-xs font-bold tracking-wide text-slate-500">
                          ÍNDICE DEL CURSO
                        </h2>
                        <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {completedLessons.filter((id) =>
                            activeCourse.clases.some((c) => c.id === id)
                          ).length}
                          /{activeCourse.clases.length} hech.
                        </span>
                      </div>
                      {activeCourse.clases.map((lesson) => {
                        const isDone = completedLessons.includes(lesson.id);
                        const isSelected = activeLesson?.id === lesson.id;
                        const quizAttempt = getQuizAttempt(lesson.id);
                        const quizDone = !!quizAttempt;
                        const quizTotal = lesson.quiz?.length || 0;
                        const quizPts = quizAttempt
                          ? quizAttempt.effectiveScore ?? quizAttempt.score
                          : null;
                        const quizResolved = Boolean(
                          quizAttempt &&
                            (quizAttempt.locked === true ||
                              (quizAttempt.attemptNumber ?? 1) >= 2 ||
                              (quizPts ?? 0) >= quizTotal)
                        );

                        return (
                          <button
                            key={lesson.id}
                            type="button"
                            onClick={() => setSelectedLessonId(lesson.id)}
                            className={`flex w-full min-h-[60px] items-start justify-between gap-3 rounded-xl border p-3.5 text-left transition ${
                              isSelected
                                ? 'border-[#0F6CBF] bg-blue-50/70'
                                : 'border-slate-200 bg-white hover:bg-slate-50'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="text-[11px] font-medium text-slate-500">
                                Lección {lesson.numero} · {lesson.duracion}
                                {quizTotal > 0
                                  ? quizResolved && quizAttempt
                                    ? quizAttempt.gradedByTeacher &&
                                      quizAttempt.teacherScore !== undefined
                                      ? ` · Nota ${quizAttempt.teacherScore}/100`
                                      : ` · Quiz ${quizPts}/${quizTotal} pts`
                                    : ` · Quiz (${quizTotal})`
                                  : ''}
                              </p>
                              <p className="mt-0.5 text-sm font-bold text-slate-900">
                                {lesson.titulo.replace(/^Clase \d+:\s*/, '')}
                              </p>
                              <p className="mt-1 text-[11px] font-medium text-slate-500">
                                {isDone ? 'Hecho' : 'Pendiente'}
                                {quizResolved
                                  ? ' · Quiz resuelto'
                                  : quizDone
                                  ? ' · 1 reintento disponible'
                                  : ''}
                              </p>
                            </div>
                            <CheckCircle2
                              className={`mt-1 h-4 w-4 shrink-0 ${
                                isDone ? 'text-emerald-600' : 'text-slate-300'
                              }`}
                              aria-label={isDone ? 'Clase completada' : 'Pendiente'}
                            />
                          </button>
                        );
                      })}

                      {/* Quick jump to Tasks inside Moodle Course Index */}
                      <button
                        type="button"
                        onClick={() => setCourseTab('tareas')}
                        className="flex w-full min-h-[50px] items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left hover:bg-slate-50"
                      >
                        <div>
                          <p className="text-[11px] font-medium text-slate-500">Actividades</p>
                          <p className="text-xs font-bold text-[#0F6CBF]">
                            Ver {activeCourse.tareas.length} tareas del curso
                          </p>
                        </div>
                        <ChevronRight className="h-4 w-4 text-slate-400" />
                      </button>
                    </aside>

                    {/* Active Lesson Content */}
                    {activeLesson && (
                      <div className="space-y-6 lg:col-span-8">
                        {activeCourse.objetivosGenerales &&
                          activeCourse.objetivosGenerales.length > 0 && (
                            <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                              <button
                                type="button"
                                onClick={() =>
                                  setCollapsedTopics((prev) => ({
                                    ...prev,
                                    syllabus: !prev.syllabus,
                                  }))
                                }
                                className="flex w-full items-center justify-between gap-3 bg-slate-50 px-5 py-3 text-left"
                              >
                                <div className="flex items-center gap-2">
                                  <ChevronDown
                                    className={`h-4 w-4 text-slate-500 transition-transform ${
                                      collapsedTopics.syllabus ? '-rotate-90' : ''
                                    }`}
                                  />
                                  <span className="font-display text-xs font-bold uppercase tracking-wide text-slate-700">
                                    Programa y objetivos generales del curso
                                  </span>
                                </div>
                                <span className="text-[11px] text-slate-500">
                                  {activeCourse.objetivosGenerales.length} objetivos
                                </span>
                              </button>
                              {!collapsedTopics.syllabus && (
                                <ul className="space-y-1.5 px-5 py-4 text-xs leading-relaxed text-slate-700 list-disc pl-9">
                                  {activeCourse.objetivosGenerales.map((obj, idx) => (
                                    <li key={idx}>{obj}</li>
                                  ))}
                                </ul>
                              )}
                            </section>
                          )}

                        <article className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 space-y-6">
                          <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-start sm:justify-between">
                            <div>
                              <p className="text-xs font-medium text-slate-500">
                                {PROFESSOR_NAME} · Duración estimada: {activeLesson.duracion}
                                {activeLesson.competencias && activeLesson.competencias.length > 0
                                  ? ` · ${activeLesson.competencias.join(' · ')}`
                                  : ''}
                              </p>
                              <h2 className="mt-1 font-display text-xl font-bold text-slate-900 sm:text-2xl">
                                {activeLesson.titulo}
                              </h2>
                              <p className="mt-2 text-sm text-slate-600">{activeLesson.resumen}</p>
                            </div>
                          </div>

                          {activeLesson.objetivos && activeLesson.objetivos.length > 0 && (
                            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-1.5">
                              <p className="text-xs font-bold text-slate-800">
                                Objetivos de aprendizaje de esta unidad
                              </p>
                              <ul className="space-y-1 text-xs leading-relaxed text-slate-700 list-disc pl-5">
                                {activeLesson.objetivos.map((obj, oIdx) => (
                                  <li key={oIdx}>{obj}</li>
                                ))}
                              </ul>
                            </div>
                          )}

                          <div className="space-y-6">
                            {activeLesson.contenido.map((sec, i) => (
                              <section key={i} className="space-y-3.5">
                                <h3 className="font-display text-base font-bold text-slate-900">
                                  {sec.subtitulo}
                                </h3>
                                <p className="text-sm leading-relaxed text-slate-700">{sec.texto}</p>

                                {sec.diagrama && <LessonDiagram type={sec.diagrama} />}

                                {sec.puntosClave && (
                                  <ul className="space-y-2 pt-1">
                                    {sec.puntosClave.map((pt, j) => (
                                      <li
                                        key={j}
                                        className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm leading-relaxed text-slate-700"
                                      >
                                        {pt}
                                      </li>
                                    ))}
                                  </ul>
                                )}

                                {sec.ejemploReal && (
                                  <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-2">
                                    <p className="text-xs font-bold text-amber-950">
                                      {sec.ejemploReal.titulo}
                                    </p>
                                    <p className="text-xs leading-relaxed text-slate-700">
                                      <strong>Escenario:</strong> {sec.ejemploReal.escenario}
                                    </p>
                                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 pt-1">
                                      <div className="rounded-lg border border-red-200 bg-white px-3 py-2 text-xs text-red-900">
                                        <strong>Riesgo real:</strong> {sec.ejemploReal.riesgo}
                                      </div>
                                      <div className="rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs text-emerald-900">
                                        <strong>Defensa recomendada:</strong> {sec.ejemploReal.defensa}
                                      </div>
                                    </div>
                                  </div>
                                )}

                                {sec.comparativa && (
                                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                                    <table className="w-full text-left text-xs">
                                      <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-700">
                                        <tr>
                                          <th className="px-3.5 py-2.5 text-red-800">
                                            {sec.comparativa.encabezadoRiesgo}
                                          </th>
                                          <th className="px-3.5 py-2.5 text-emerald-800">
                                            {sec.comparativa.encabezadoDefensa}
                                          </th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-200 bg-white">
                                        {sec.comparativa.filas.map((fila, fIdx) => (
                                          <tr key={fIdx}>
                                            <td className="px-3.5 py-2.5 text-slate-700">{fila.riesgo}</td>
                                            <td className="px-3.5 py-2.5 font-medium text-slate-900">
                                              {fila.defensa}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                )}
                              </section>
                            ))}

                            {activeLesson.autoevaluacion && activeLesson.autoevaluacion.length > 0 && (
                              <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-2.5">
                                <p className="text-xs font-bold text-[#0F6CBF]">
                                  Comprueba antes de abrir el cuestionario
                                </p>
                                <div className="space-y-2">
                                  {activeLesson.autoevaluacion.map((item, idx) => {
                                    const checked = Boolean(lessonCheckState[activeLesson.id]?.[idx]);
                                    return (
                                      <label
                                        key={idx}
                                        className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-800"
                                      >
                                        <input
                                          type="checkbox"
                                          checked={checked}
                                          onChange={(e) =>
                                            setLessonCheckState((prev) => ({
                                              ...prev,
                                              [activeLesson.id]: {
                                                ...(prev[activeLesson.id] || {}),
                                                [idx]: e.target.checked,
                                              },
                                            }))
                                          }
                                          className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-[#0F6CBF]"
                                        />
                                        <span>{item}</span>
                                      </label>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                            <button
                              type="button"
                              onClick={() => toggleLessonComplete(activeLesson.id)}
                              className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
                                completedLessons.includes(activeLesson.id)
                                  ? 'border border-emerald-300 bg-emerald-50 text-emerald-800'
                                  : 'bg-[#0F6CBF] text-white hover:bg-[#0B5699]'
                              }`}
                            >
                              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                              <span>
                                {completedLessons.includes(activeLesson.id)
                                  ? 'Marcada como hecha'
                                  : 'Marcar como hecha'}
                              </span>
                            </button>

                            {activeCourse.clases.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const idx = activeCourse.clases.findIndex(
                                    (l) => l.id === activeLesson.id
                                  );
                                  const next =
                                    activeCourse.clases[(idx + 1) % activeCourse.clases.length];
                                  setSelectedLessonId(next.id);
                                }}
                                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <span>Siguiente clase</span>
                                <ChevronRight className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </article>

                        {/* Interactive Cybersecurity Lab */}
                        {activeLesson.tieneLaboratorio && (
                          <Suspense
                            fallback={
                              <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs font-medium text-slate-500">
                                Cargando laboratorio interactivo...
                              </div>
                            }
                          >
                            <PasswordLab
                              labCompleted={labCompleted}
                              onLabCompleted={() => setLabCompleted(true)}
                            />
                          </Suspense>
                        )}

                        {/* Lesson Quiz */}
                        {activeLesson.quiz && activeLesson.quiz.length > 0 && (
                          <QuizPlayer
                            key={`${activeLesson.id}-${activeLesson.quiz.length}-${teamQuizPrefix}`}
                            lessonId={activeLesson.id}
                            lessonTitle={activeLesson.titulo}
                            questions={activeLesson.quiz}
                            teamSeed={teamQuizPrefix}
                            previousAttempt={getQuizAttempt(activeLesson.id)}
                            onSaveAttempt={(attempt) => void handleSaveQuizAttempt(attempt)}
                          />
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Course Tab: Tareas (pending tasks show form; completed tasks show clean grade summary & details) */}
            {courseTab === 'tareas' && (
              <div className="space-y-6">
                {activeCourse.tareas.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                    No hay tareas asignadas en este curso.
                  </div>
                ) : (
                  (() => {
                    const pendingTasks = activeCourse.tareas.filter(
                      (t) => !getMySubmissionForTask(t.id)
                    );
                    const completedTasks = activeCourse.tareas.filter((t) =>
                      Boolean(getMySubmissionForTask(t.id))
                    );

                    return (
                      <>
                        {pendingTasks.length === 0 && (
                          <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950">
                            <CheckCircle2
                              className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700"
                              aria-hidden="true"
                            />
                            <div>
                              <p className="text-sm font-bold">
                                Todas las tareas del curso están entregadas y evaluadas (
                                {completedTasks.length}/{activeCourse.tareas.length})
                              </p>
                              <p className="mt-0.5 text-xs text-emerald-900">
                                Debajo tienes únicamente el resumen de tus calificaciones y los
                                detalles desplegables de cada entrega.
                              </p>
                            </div>
                          </div>
                        )}

                        {pendingTasks.length > 0 && (
                          <div className="space-y-5">
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#0F6CBF]">
                                Tareas pendientes ({pendingTasks.length})
                              </h3>
                              <span className="text-xs font-medium text-slate-500 tabular-nums">
                                {completedTasks.length}/{activeCourse.tareas.length} completadas
                              </span>
                            </div>

                            {pendingTasks.map((tarea) => {
                              const taskKey = String(tarea.id);
                              const draft = assignmentDrafts[taskKey] || '';
                              const notice = assignmentNotices[taskKey];

                              return (
                                <div
                                  key={taskKey}
                                  className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5"
                                >
                                  <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div>
                                      <p className="text-xs font-medium text-slate-500">
                                        Entrega: {tarea.fecha_entrega} · Valor: {tarea.puntos} puntos
                                      </p>
                                      <h4 className="mt-1 font-display text-lg font-bold text-slate-900">
                                        {tarea.titulo}
                                      </h4>
                                      <p className="mt-2 text-sm leading-relaxed text-slate-700">
                                        {tarea.instrucciones}
                                      </p>
                                    </div>
                                    <span className="text-xs font-semibold text-slate-500">
                                      Sin entregar
                                    </span>
                                  </div>

                                  <form
                                    onSubmit={(e) => void handleSubmitAssignment(e, tarea.id)}
                                    className="space-y-3 border-t border-slate-200 pt-4"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <label
                                        htmlFor={`assignment-${taskKey}`}
                                        className="block text-xs font-semibold text-slate-700"
                                      >
                                        Escribir entrega en línea (redacción directa)
                                      </label>
                                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800">
                                        <Shield className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                                        <span>Copia y pega bloqueado · Evaluación por patrones</span>
                                      </span>
                                    </div>
                                    <textarea
                                      id={`assignment-${taskKey}`}
                                      rows={4}
                                      value={draft}
                                      onPaste={(e) => {
                                        e.preventDefault();
                                        setTaskPasteAlerts((prev) => ({
                                          ...prev,
                                          [taskKey]:
                                            'Pegado bloqueado: escribe tu respuesta directamente con tus propias palabras (sin copiar de la consigna o fuentes externas).',
                                        }));
                                      }}
                                      onDrop={(e) => {
                                        e.preventDefault();
                                        setTaskPasteAlerts((prev) => ({
                                          ...prev,
                                          [taskKey]: 'Arrastrar texto está deshabilitado en las tareas.',
                                        }));
                                      }}
                                      onChange={(e) => {
                                        const nextVal = e.target.value;
                                        const prevVal = assignmentDrafts[taskKey] || '';
                                        if (nextVal.length - prevVal.length > 40) {
                                          setTaskPasteAlerts((prev) => ({
                                            ...prev,
                                            [taskKey]:
                                              'Se detectó inserción masiva o pegado externo. Redacta tu respuesta paso a paso con el teclado.',
                                          }));
                                          return;
                                        }
                                        setTaskPasteAlerts((prev) => {
                                          if (!prev[taskKey]) return prev;
                                          const copy = { ...prev };
                                          delete copy[taskKey];
                                          return copy;
                                        });
                                        setAssignmentDrafts((prev) => ({
                                          ...prev,
                                          [taskKey]: nextVal,
                                        }));
                                      }}
                                      placeholder="Redacta aquí tu respuesta clara, con tus propias palabras y ejemplos concretos para la comparación evaluativa..."
                                      className="w-full rounded-xl border border-slate-300 p-3.5 text-sm text-slate-900 focus:border-[#0F6CBF] focus:outline-hidden"
                                    />
                                    {taskPasteAlerts[taskKey] && (
                                      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                                        {taskPasteAlerts[taskKey]}
                                      </p>
                                    )}
                                    {notice && (
                                      <p
                                        className={`text-xs font-medium ${
                                          notice.startsWith('Aviso')
                                            ? 'text-red-700'
                                            : 'text-emerald-700'
                                        }`}
                                      >
                                        {notice}
                                      </p>
                                    )}
                                    <button
                                      type="submit"
                                      disabled={!draft.trim()}
                                      className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0F6CBF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0B5699] disabled:opacity-50"
                                    >
                                      <ClipboardList className="h-4 w-4" aria-hidden="true" />
                                      <span>Enviar entrega al profesor</span>
                                    </button>
                                  </form>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {completedTasks.length > 0 && (
                          <div className="space-y-3">
                            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-emerald-800">
                              Tareas completadas · Resumen de notas ({completedTasks.length})
                            </h3>

                            {completedTasks.map((tarea) => {
                              const taskKey = String(tarea.id);
                              const sub = getMySubmissionForTask(tarea.id);
                              if (!sub) return null;
                              const isExpanded = Boolean(expandedTaskIds[taskKey]);
                              const notice = assignmentNotices[taskKey];

                              return (
                                <div
                                  key={taskKey}
                                  className="rounded-2xl border border-emerald-200 bg-white p-4 sm:p-5 space-y-3"
                                >
                                  <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div className="min-w-0">
                                      <p className="text-[11px] font-semibold text-emerald-700">
                                        {sub.fecha} ·{' '}
                                        {sub.autoEvaluada === false
                                          ? 'Recalificada por el profesor'
                                          : 'Evaluada por parámetros (recalificable)'}
                                      </p>
                                      <h4 className="mt-0.5 font-display text-base font-bold text-slate-900">
                                        {tarea.titulo}
                                      </h4>
                                    </div>

                                    <div className="flex items-center gap-2.5 shrink-0">
                                      <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1 font-mono text-xs font-bold text-emerald-800 tabular-nums">
                                        {sub.puntos !== undefined
                                          ? `${sub.puntos} / ${tarea.puntos} pts`
                                          : sub.estado}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedTaskIds((prev) => ({
                                            ...prev,
                                            [taskKey]: !prev[taskKey],
                                          }))
                                        }
                                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                                      >
                                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                        <span>{isExpanded ? 'Ocultar detalle' : 'Ver detalle'}</span>
                                        <ChevronDown
                                          className={`h-3.5 w-3.5 transition-transform ${
                                            isExpanded ? 'rotate-180' : ''
                                          }`}
                                          aria-hidden="true"
                                        />
                                      </button>
                                    </div>
                                  </div>

                                  {notice && (
                                    <p className="text-xs font-medium text-emerald-700">{notice}</p>
                                  )}

                                  {sub.retroalimentacion && (
                                    <p className="rounded-lg bg-emerald-50/70 px-3.5 py-2 text-xs leading-relaxed text-emerald-950">
                                      <strong>
                                        {sub.autoEvaluada === false
                                          ? 'Retroalimentación del profesor:'
                                          : 'Resumen de evaluación:'}
                                      </strong>{' '}
                                      {sub.retroalimentacion}
                                    </p>
                                  )}

                                  {isExpanded && (
                                    <div className="space-y-3 border-t border-slate-200 pt-3">
                                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                          Texto enviado por tu equipo
                                        </p>
                                        <p className="mt-1 text-xs leading-relaxed text-slate-800 whitespace-pre-wrap">
                                          {sub.texto}
                                        </p>
                                      </div>

                                      {sub.autoEvaluada !== false &&
                                        sub.puntos !== undefined &&
                                        (() => {
                                          const breakdown = evaluateTaskAutoScore(
                                            tarea.id,
                                            sub.texto,
                                            tarea.instrucciones
                                          );
                                          return (
                                            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                                              {TASK_LMS_CRITERIA.map((crit) => (
                                                <div
                                                  key={crit.id}
                                                  className="rounded-lg border border-emerald-200/80 bg-emerald-50/40 px-2.5 py-1.5 text-[11px]"
                                                >
                                                  <span className="block font-medium text-slate-600 truncate">
                                                    {crit.label}
                                                  </span>
                                                  <strong className="font-mono text-emerald-800 tabular-nums">
                                                    {breakdown.criterios[crit.id] ?? 0}/{crit.maxPuntos}
                                                  </strong>
                                                </div>
                                              ))}
                                            </div>
                                          );
                                        })()}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </>
                    );
                  })()
                )}
              </div>
            )}

            {/* Course Tab: Proyecto Final */}
            {courseTab === 'proyecto' && (
              <Suspense
                fallback={
                  <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm font-medium text-slate-500">
                    Cargando módulo de proyecto final...
                  </div>
                }
              >
                <FinalProjectSection
                  user={user}
                  evidence={moodleEvidence}
                  finalProjects={finalProjects}
                  uploadConfig={uploadConfig}
                  selectedTeam={studentTeam}
                  onChangeTeam={setStudentTeam}
                  defaultUploaderName={studentMemberName}
                  defaultMembers={user.integrantes || ''}
                  onChangeUploaderName={setStudentMemberName}
                  onAddFinalProject={(proj) => setFinalProjects((prev) => [proj, ...prev])}
                  onUpgradeSession={(upgraded) => setUser(upgraded)}
                  onRefreshUpload={syncFromSheets}
                />
              </Suspense>
            )}

            {/* Course Tab: Foro */}
            {courseTab === 'foro' && (
              <Suspense
                fallback={
                  <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm font-medium text-slate-500">
                    Cargando foro académico...
                  </div>
                }
              >
                <ForumSection
                  posts={visibleForumPosts}
                  draft={forumDraft}
                  notice={forumNotice}
                  errorNotice={forumError}
                  syncing={syncing}
                  isProfessor={user.rol === 'profesor'}
                  myForumCount={myForumCount}
                  forumEvaluation={myForumEvaluation}
                  currentActorKey={currentActorKey}
                  isOwnPost={isMyForumPost}
                  unreadIds={unreadForumIds}
                  onDraftChange={(val) => {
                    setForumError(null);
                    setForumDraft(val);
                  }}
                  onRefresh={() => void syncFromSheets()}
                  onMarkAllRead={handleMarkAllForumRead}
                  onMarkPostsRead={handleMarkForumPostsRead}
                  onSubmit={handlePostForum}
                  onReact={(postId, reaction) => void handleReactForumPost(postId, reaction)}
                  onModerate={(postId, patch) => void handleModerateForumPost(postId, patch)}
                  onDeletePost={handleDeleteForumPost}
                />
              </Suspense>
            )}

            {/* Course Tab: Calificaciones */}
            {courseTab === 'calificaciones' && (
              <GradesSection
                user={user}
                submitterName={studentSubmitterName}
                course={activeCourse}
                quizAttempts={activeTeamQuizAttempts}
                labCompleted={labCompleted}
                submissions={submissions}
                groupFinalProjects={myGroupFinalProjects}
                moodleEvidence={moodleEvidence}
                syncing={syncing}
                refreshNotice={gradesRefreshToast}
                onRefresh={() => void handleRefreshGrades()}
              />
            )}

            {/* Course Tab: Participantes */}
            {courseTab === 'participantes' && (
              <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                <div className="border-b border-slate-200 px-5 py-4">
                  <h3 className="text-base font-bold text-slate-900">
                    Participantes del curso
                  </h3>
                  <p className="text-xs text-slate-500">
                    {INSTITUTION_NAME} · Grupos de 12mo grado
                  </p>
                </div>
                <div className="divide-y divide-slate-200">
                  {INITIAL_PARTICIPANTS.map((p) => (
                    <div
                      key={String(p.id)}
                      className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-[#0F6CBF]">
                          {p.nombre.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <p className="font-semibold text-slate-900">{p.nombre}</p>
                          <p className="text-xs text-slate-500">
                            @{p.usuario} · {p.grupo}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-medium text-slate-600">
                        {p.rol === 'profesor' ? 'Profesor' : 'Estudiante'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* VIEW: FORO GLOBAL */}
        {mainView === 'foro' && (
          <div className="space-y-5">
            <div>
              <h1 className="font-display text-2xl font-bold text-slate-900">
                Foro Académico de Debate y Dudas
              </h1>
              <p className="text-xs text-slate-500">
                Espacio compartido de teleformación · {PROFESSOR_NAME}
              </p>
            </div>
            <Suspense
              fallback={
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm font-medium text-slate-500">
                  Cargando foro académico...
                </div>
              }
            >
              <ForumSection
                posts={visibleForumPosts}
                draft={forumDraft}
                notice={forumNotice}
                errorNotice={forumError}
                syncing={syncing}
                isProfessor={user.rol === 'profesor'}
                myForumCount={myForumCount}
                forumEvaluation={myForumEvaluation}
                currentActorKey={currentActorKey}
                isOwnPost={isMyForumPost}
                unreadIds={unreadForumIds}
                onDraftChange={(val) => {
                  setForumError(null);
                  setForumDraft(val);
                }}
                onRefresh={() => void syncFromSheets()}
                onMarkAllRead={handleMarkAllForumRead}
                onMarkPostsRead={handleMarkForumPostsRead}
                onSubmit={handlePostForum}
                onReact={(postId, reaction) => void handleReactForumPost(postId, reaction)}
                onModerate={(postId, patch) => void handleModerateForumPost(postId, patch)}
                onDeletePost={handleDeleteForumPost}
              />
            </Suspense>
          </div>
        )}

        {/* VIEW: CALIFICACIONES */}
        {mainView === 'notas' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="font-display text-2xl font-bold text-slate-900">
                  Libro de Calificaciones
                </h1>
                <p className="text-xs text-slate-500">
                  {user.nombre} · {INSTITUTION_NAME}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleRefreshGrades()}
                disabled={syncing}
                className="inline-flex min-h-[40px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span>{syncing ? 'Refrescando...' : 'Refrescar notas'}</span>
              </button>
            </div>
            <GradesSection
              user={user}
              submitterName={studentSubmitterName}
              course={activeCourse}
              quizAttempts={activeTeamQuizAttempts}
              labCompleted={labCompleted}
              submissions={submissions}
              groupFinalProjects={myGroupFinalProjects}
              moodleEvidence={moodleEvidence}
              syncing={syncing}
              refreshNotice={gradesRefreshToast}
              onRefresh={() => void handleRefreshGrades()}
            />
          </div>
        )}

        {/* VIEW: PANEL DOCENTE */}
        {ALLOW_ADMIN_UI && TeacherPanel && mainView === 'docente' && user.rol === 'profesor' && (
          <Suspense
            fallback={
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm font-medium text-slate-500">
                Cargando consola administrativa...
              </div>
            }
          >
            <TeacherPanel
              user={user}
              courses={allCourses}
              submissions={submissions}
              quizAttempts={activeTeamQuizAttempts}
              forumPosts={visibleForumPosts}
              finalProjects={finalProjects}
              teamRegistry={teamRegistry}
              uploadConfig={uploadConfig}
              onSaveUploadConfig={(cfg) => setUploadConfig(cfg)}
              onDeleteFinalProject={(proyectoId) =>
                setFinalProjects((prev) => prev.filter((p) => p.id !== proyectoId))
              }
              onClearAllFinalProjects={() => setFinalProjects([])}
              onAddCourse={(course) => setExtraCourses((prev) => [...prev, course])}
              onAddLesson={handleAddLesson}
              onAddPdfResource={handleAddPdfResource}
              onAddAssignment={handleAddAssignment}
              onAddQuizQuestion={handleAddQuizQuestion}
              onGradeSubmission={handleGradeSubmission}
              onGradeForumTeam={handleGradeForumTeam}
              onModerateQuizAttempt={handleModerateQuizAttempt}
              onResetTeamProgress={handleResetTeamProgress}
              onClearAllRecords={handleClearAllRecords}
              onEnterTestPreview={handleEnterProfessorTestPreview}
              onGradeFinalProject={handleGradeFinalProject}
              onSyncFromSheets={syncFromSheets}
            />
          </Suspense>
        )}
      </main>

      {/* Footer with Professor Logo (no update button inside) */}
      <footer className="mx-auto w-full max-w-6xl px-4 pt-4 pb-6 sm:px-6">
        <div className="flex flex-col gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <ProfessorLogo compact />
          <p className="text-xs text-slate-400">
            {INSTITUTION_NAME} · Simulador Moodle ·{' '}
            <strong className="font-mono text-slate-500">{APP_VERSION}</strong>
          </p>
        </div>
      </footer>

      <OfflineIndicator />
    </div>
  );
}

interface GradesSectionProps {
  user: UserSession;
  submitterName?: string;
  course: Course;
  quizAttempts: Record<string, QuizAttempt>;
  labCompleted: boolean;
  submissions: Submission[];
  groupFinalProjects: FinalProjectSubmission[];
  moodleEvidence: MoodleEvidenceSnapshot;
  syncing?: boolean;
  refreshNotice?: string | null;
  onRefresh?: () => void;
}

const GradesSection: React.FC<GradesSectionProps> = ({
  user,
  submitterName,
  course,
  quizAttempts,
  labCompleted,
  submissions,
  groupFinalProjects,
  moodleEvidence,
  syncing,
  refreshNotice,
  onRefresh,
}) => {
  const effectiveSubmitter = (submitterName || user.nombre).trim().toLowerCase();
  const rows: Array<{
    actividad: string;
    estado: string;
    detalle?: string;
    retro?: string;
    scoreLabel: string;
  }> = [];

  course.clases.forEach((lesson) => {
    if (lesson.tieneLaboratorio) {
      rows.push({
        actividad: `Laboratorio · Detector de Phishing (${lesson.titulo.split(':')[0]})`,
        estado: labCompleted ? 'Completado' : 'Pendiente',
        scoreLabel: labCompleted ? 'Completado' : '—',
      });
    }
    if (lesson.quiz && lesson.quiz.length > 0) {
      const att = quizAttempts[lesson.id];
      const earnedPts = att ? att.effectiveScore ?? att.score : null;
      const scoreLabel = att
        ? att.gradedByTeacher && att.teacherScore !== undefined
          ? `${att.teacherScore} / 100 pts (docente)`
          : `${earnedPts} / ${att.total} pts`
        : '—';
      rows.push({
        actividad: `Cuestionario · ${lesson.titulo}`,
        estado: att
          ? att.gradedByTeacher
            ? `Revisado por docente (${att.fecha})`
            : `Completado (${att.fecha})`
          : 'Pendiente',
        detalle: 'Aporta al bloque Quizzes (máx. 8 pts de Pregunta 4)',
        retro: att?.teacherFeedback,
        scoreLabel,
      });
    }
  });

  course.tareas.forEach((tarea) => {
    const sub = submissions.find(
      (s) =>
        String(s.tarea_id) === String(tarea.id) &&
        s.estudiante_nombre.trim().toLowerCase() === effectiveSubmitter
    );
    rows.push({
      actividad: tarea.titulo,
      estado: sub ? sub.estado : 'Sin entregar',
      detalle: 'Aporta al bloque Tareas (máx. 8 pts de Pregunta 4)',
      retro: sub?.retroalimentacion,
      scoreLabel:
        sub?.puntos !== undefined && sub?.puntos !== null
          ? `${sub.puntos} / ${tarea.puntos || 100} pts`
          : '—',
    });
  });

  const foroPts =
    typeof moodleEvidence.foroPuntosBase4 === 'number'
      ? moodleEvidence.foroPuntosBase4
      : Math.min(
          PREGUNTA4_FORUM_MAX_PTS,
          Math.max(0, moodleEvidence.mensajesForo) * PREGUNTA4_FORUM_UNIT_PTS
        );
  rows.push({
    actividad: 'Foro de Debate · Evaluación por parámetros (Pregunta 4)',
    estado: moodleEvidence.foroCalificadoPorDocente
      ? `Recalificado por docente (${moodleEvidence.mensajesForo} aportes)`
      : moodleEvidence.mensajesForo > 0
      ? `Evaluado por parámetros (${moodleEvidence.mensajesForo} aportes)`
      : 'Sin aportes aún',
    detalle: 'Participación (25%) · Argumentación (30%) · Interacción (25%) · Ejemplos (20%) = máx. 4 pts',
    retro: moodleEvidence.foroRetroalimentacion,
    scoreLabel:
      foroPts > 0 || moodleEvidence.mensajesForo > 0
        ? `${foroPts} / ${PREGUNTA4_FORUM_MAX_PTS} pts`
        : '—',
  });

  if (groupFinalProjects.length === 0) {
    rows.push({
      actividad: 'Proyecto Final',
      estado: 'Sin entregar',
      detalle: '40 pts Informe digital (incl. 20 pts Preg. 4) + 60 pts Exposición oral',
      scoreLabel: '—',
    });
  } else {
    groupFinalProjects.forEach((fp) => {
      rows.push({
        actividad: `Proyecto Final · ${fp.grupo} · ${fp.equipo}`,
        estado: fp.estado,
        detalle: '40 pts Informe + 60 pts Defensa oral',
        retro:
          fp.estado === 'Calificado'
            ? `Informe: ${fp.nota_teoria ?? 0}/40 · Oral: ${fp.nota_practica ?? 0}/60${
                fp.retroalimentacion ? ` — ${fp.retroalimentacion}` : ''
              }`
            : undefined,
        scoreLabel:
          fp.nota_total !== undefined && fp.nota_total !== null ? `${fp.nota_total} / 100 pts` : '—',
      });
    });
  }

  const { quizzesPts8: quizPts8, tareasPts8: taskPts8, foroPts4, totalBase20: preg4Total } =
    getPregunta4Breakdown({
      ...moodleEvidence,
      foroPuntosBase4: foroPts,
      notaPregunta4Base20: undefined,
    });

  return (
    <div className="space-y-4">
      {refreshNotice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          {refreshNotice}
        </div>
      )}

      {/* Desglose claro en 3 barras visuales: Quizzes /8 + Tareas /8 + Foro /4 = Pregunta 4 /20 */}
      <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-[#0F6CBF]">
              Pregunta 4 del Proyecto Final · Puntos ganados en Moodle
            </h4>
            <p className="text-xs text-slate-600">
              Suma directa de tres bloques: <strong>Quizzes (8)</strong> + <strong>Tareas (8)</strong> + <strong>Foro (4)</strong> = <strong>20 puntos máximos</strong>.
            </p>
          </div>
          <span className="rounded-lg bg-[#0F6CBF] px-3.5 py-1.5 font-mono text-sm font-bold text-white tabular-nums shrink-0">
            {preg4Total} / 20 pts
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
          <div className="rounded-xl border border-blue-200/80 bg-white p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-700">
                Quizzes ({moodleEvidence.cuestionariosHechos}/6)
              </span>
              <strong className="font-mono text-slate-900 tabular-nums">{quizPts8} / 8 pts</strong>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-[#0F6CBF]"
                style={{ width: `${Math.min(100, Math.round((quizPts8 / 8) * 100))}%` }}
              />
            </div>
          </div>

          <div className="rounded-xl border border-blue-200/80 bg-white p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-700">
                Tareas ({moodleEvidence.tareasEntregadas}/6)
              </span>
              <strong className="font-mono text-slate-900 tabular-nums">{taskPts8} / 8 pts</strong>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-emerald-600"
                style={{ width: `${Math.min(100, Math.round((taskPts8 / 8) * 100))}%` }}
              />
            </div>
          </div>

          <div className="rounded-xl border border-blue-200/80 bg-white p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-700">
                Foro ({moodleEvidence.mensajesForo} aportes)
              </span>
              <strong className="font-mono text-slate-900 tabular-nums">{foroPts4} / 4 pts</strong>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-amber-500"
                style={{ width: `${Math.min(100, Math.round((foroPts4 / 4) * 100))}%` }}
              />
            </div>
          </div>
        </div>

        {(moodleEvidence.penalizacionReiniciosPts || 0) > 0 && (
          <p className="text-xs font-semibold text-red-700">
            Penalización aplicada por reinicio injustificado: -{moodleEvidence.penalizacionReiniciosPts} pts en Pregunta 4.
          </p>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Detalle por actividad · {course.titulo}
            </h3>
            <p className="text-xs text-slate-500">
              Estudiante / Equipo: {submitterName || user.nombre} · Recalificable únicamente por el profesor
            </p>
          </div>
          <div className="flex items-center gap-3">
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={syncing}
                className="inline-flex min-h-[38px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span>{syncing ? 'Refrescando...' : 'Refrescar notas'}</span>
              </button>
            )}
            <div className="text-right">
              <p className="text-[11px] text-slate-500">Pregunta 4 acumulada</p>
              <p className="font-mono text-lg font-bold text-[#0F6CBF] tabular-nums">
                {preg4Total} / 20 pts
              </p>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-5 py-3">Actividad</th>
                <th className="px-5 py-3">Estado</th>
                <th className="px-5 py-3 text-right">Puntos</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rows.map((r) => (
                <tr key={r.actividad} className="hover:bg-slate-50">
                  <td className="px-5 py-3.5">
                    <p className="font-medium text-slate-900">{r.actividad}</p>
                    {r.detalle && (
                      <p className="mt-0.5 text-[11px] text-slate-500">{r.detalle}</p>
                    )}
                    {r.retro && (
                      <p className="mt-1 text-xs text-slate-700">
                        <strong>Nota / Retroalimentación:</strong> {r.retro}
                      </p>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-xs text-slate-600">{r.estado}</td>
                  <td className="px-5 py-3.5 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                    {r.scoreLabel}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
