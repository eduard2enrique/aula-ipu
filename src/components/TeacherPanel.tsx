import React, { useEffect, useMemo, useState } from 'react';
import {
  PlusCircle,
  CheckCircle2,
  Copy,
  Check,
  FileText,
  ClipboardCheck,
  Loader2,
  RefreshCw,
  KeyRound,
  FileUp,
  HelpCircle,
  ClipboardList,
  Link as LinkIcon,
  ShieldCheck,
  Award,
  ExternalLink,
  Users,
  Lock,
  Unlock,
  Trash2,
  CalendarClock,
  Eye,
  EyeOff,
  Download,
  Power,
  Wifi,
  WifiOff,
  ShieldAlert,
  Sparkles,
  UserCog,
  FileSearch,
  BookOpen,
  AlertTriangle,
  Undo2,
  FlaskConical,
  Search,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import {
  calculatePregunta4Base20,
  evaluateForumTeamScore,
  evaluateTaskAutoScore,
  extractMemberSet,
  FINAL_PROJECT_CLAVE_BASE,
  FINAL_PROJECT_DOC_PARAMS_BASE100,
  FORUM_LMS_CRITERIA,
  getPregunta4Breakdown,
  PROJECT_CLAVE_CHECK_ITEMS,
  PROJECT_REFERENCE_PATTERN,
  STUDENT_GROUPS,
  TASK_LMS_CRITERIA,
  TASK_REFERENCE_PATTERNS,
} from '../data/cybersecurityCourse';
import {
  changeUserPasswordInSheets,
  clearAllFinalProjectsInSheets,
  clearTeamPenaltyInSheets,
  createCourseInSheets,
  deleteFinalProjectInSheets,
  fetchProjectFileFromDrive,
  fetchServerStatus,
  fetchUsersFromSheets,
  getLocalTeacherButtonVisible,
  getLocalTeamPenalty,
  gradeFinalProjectInSheets,
  isSafeHttpUrl,
  isSafePdfReference,
  saveUploadConfigInSheets,
  setLocalGroupPassword,
  setLocalProfessorPassword,
  setServerActiveState,
  setTeacherButtonVisibleState,
  tryExtendedAction,
  validateAndReadPdfFile,
  type RemoteUserAccount,
} from '../services/appsScriptApi';
import {
  analyzeProjectAgainstPattern,
  decodeBase64FileBytes,
} from '../utils/projectPatternAnalyzer';
import type {
  Assignment,
  Course,
  FinalProjectSubmission,
  ForumPost,
  PdfResource,
  ProjectPatternReport,
  ProjectRubricCriterion,
  QuizAttempt,
  QuizQuestion,
  Submission,
  TeamResetMode,
  TeamResetRecordIds,
  TeamSessionRecord,
  UploadControlConfig,
  UserSession,
} from '../types/moodle';
import { IS_ADMIN_ONLY } from '../config/appMode';
import { ModernSelect } from './ModernSelect';

interface TeacherPanelProps {
  user: UserSession;
  courses: Course[];
  submissions: Submission[];
  quizAttempts: Record<string, QuizAttempt>;
  forumPosts: ForumPost[];
  finalProjects: FinalProjectSubmission[];
  teamRegistry?: TeamSessionRecord[];
  uploadConfig: UploadControlConfig;
  onSaveUploadConfig: (config: UploadControlConfig) => void;
  onDeleteFinalProject: (proyectoId: string) => void;
  onClearAllFinalProjects: () => void;
  onAddCourse: (course: Course) => void;
  onAddLesson: (
    courseId: string | number,
    titulo: string,
    resumen: string,
    contenidoTexto: string
  ) => void;
  onAddPdfResource: (pdf: PdfResource) => void;
  onAddAssignment: (assignment: Assignment) => void;
  onAddQuizQuestion: (
    courseId: string | number,
    lessonId: string,
    question: QuizQuestion
  ) => void;
  onGradeSubmission: (
    submissionId: string,
    puntos: number,
    retroalimentacion: string,
    questionScores?: Record<string, number>
  ) => void;
  onGradeForumTeam?: (payload: {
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
  }) => void;
  onModerateQuizAttempt: (
    lessonId: string,
    teacherScore: number,
    teacherFeedback: string,
    questionScores?: Record<string, number>
  ) => void;
  onResetTeamProgress?: (
    grupo: string,
    equipo: string,
    modo: TeamResetMode,
    recordIds?: TeamResetRecordIds
  ) => Promise<{
    ok: boolean;
    serverVersion?: string;
    entregasEliminadas?: number;
    modo?: TeamResetMode;
    justificado?: boolean;
    penalizacionPts?: number;
    error?: string;
  }>;
  onClearAllRecords?: () => Promise<{
    ok: boolean;
    serverVersion?: string;
    unsupportedAction?: boolean;
    error?: string;
  }>;
  onEnterTestPreview?: (grupo: string, equipo: string) => void;
  onGradeFinalProject: (
    proyectoId: string,
    notaTeoria: number,
    notaPractica: number,
    clave: ProjectRubricCriterion[],
    retroalimentacion: string
  ) => void;
  onSyncFromSheets: () => Promise<void>;
}

function isoToDatetimeLocal(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function datetimeLocalToIso(localVal: string): string {
  if (!localVal) return '';
  const d = new Date(localVal);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString();
}

interface ProjectRubricEditState {
  clave: ProjectRubricCriterion[];
  retro: string;
  docParams100?: Record<string, number>;
  teoriaOverride?: number;
  practicaOverride?: number;
}

interface TeamScoreEntryLike {
  grupo: string;
  equipo: string;
  quizzesCount: number;
  quizzesAvg: number | null;
  tasksCount: number;
  tareasAvg: number | null;
  forumTotal: number;
  foroPts4: number;
  foroCalificadoPorDocente?: boolean;
  foroRetroalimentacion?: string;
  penalizacionPts: number;
}

function syncTeoriaIntoClave(
  claveList: ProjectRubricCriterion[],
  targetTeoria40: number
): ProjectRubricCriterion[] {
  const factor = Math.max(0, Math.min(1, targetTeoria40 / 40));
  const estructuraVal = Math.round(12 * factor * 10) / 10;
  const contenidoVal = Math.round(16 * factor * 10) / 10;
  const anexosVal = Math.max(
    0,
    Math.round((targetTeoria40 - estructuraVal - contenidoVal) * 10) / 10
  );
  return claveList.map((c) => {
    if (c.id === 'estructura') return { ...c, maxPuntos: 12, obtenidos: estructuraVal };
    if (c.id === 'contenido') return { ...c, maxPuntos: 16, obtenidos: contenidoVal };
    if (c.id === 'anexos') return { ...c, maxPuntos: 12, obtenidos: anexosVal };
    return c;
  });
}

function syncPracticaIntoClave(
  claveList: ProjectRubricCriterion[],
  targetPractica60: number
): ProjectRubricCriterion[] {
  const clamped = Math.max(0, Math.min(60, Math.round(targetPractica60 * 10) / 10));
  const practicaItems = claveList.filter((c) => c.bloque === 'practica');
  if (practicaItems.length === 0) return claveList;
  const totalMax = practicaItems.reduce((acc, c) => acc + c.maxPuntos, 0) || 60;
  let assigned = 0;
  const mappedValues = new Map<string, number>();
  practicaItems.forEach((c, idx) => {
    if (idx === practicaItems.length - 1) {
      mappedValues.set(c.id, Math.max(0, Math.round((clamped - assigned) * 10) / 10));
    } else {
      const part = Math.round(((clamped * c.maxPuntos) / totalMax) * 10) / 10;
      assigned += part;
      mappedValues.set(c.id, part);
    }
  });
  return claveList.map((c) =>
    c.bloque === 'practica' && mappedValues.has(c.id)
      ? { ...c, obtenidos: mappedValues.get(c.id) ?? c.obtenidos }
      : c
  );
}

function buildDefaultProjectEditState(proj: FinalProjectSubmission): ProjectRubricEditState {
  const isGraded = proj.estado === 'Calificado';
  const baseList =
    proj.clave && proj.clave.length > 0 ? proj.clave : FINAL_PROJECT_CLAVE_BASE;

  return {
    clave: baseList.map((c) => {
      const items = PROJECT_CLAVE_CHECK_ITEMS[c.id] || [];
      const defaultChecks: Record<string, boolean> = {};
      items.forEach((it) => {
        defaultChecks[it.id] = isGraded
          ? c.checks
            ? c.checks[it.id] !== false
            : c.obtenidos >= c.maxPuntos
          : false;
      });
      return {
        ...c,
        obtenidos: isGraded ? c.obtenidos : 0,
        checks: isGraded ? c.checks || defaultChecks : defaultChecks,
      };
    }),
    retro: proj.retroalimentacion || '',
    docParams100: undefined,
    teoriaOverride: undefined,
    practicaOverride: undefined,
  };
}

function computeProjectMetrics(
  proj: FinalProjectSubmission,
  editState: ProjectRubricEditState,
  teamScoreboard: TeamScoreEntryLike[]
) {
  const liveTeamEntry = teamScoreboard.find(
    (t) =>
      t.grupo.replace(/\s+/g, '').toLowerCase() === proj.grupo.replace(/\s+/g, '').toLowerCase() &&
      t.equipo.replace(/\s+/g, '').toLowerCase() === proj.equipo.replace(/\s+/g, '').toLowerCase()
  );

  const mergedEvidence = liveTeamEntry
    ? {
        ...proj.evidencia_moodle,
        cuestionariosHechos: Math.max(
          proj.evidencia_moodle.cuestionariosHechos,
          liveTeamEntry.quizzesCount
        ),
        promedioCuestionarios:
          liveTeamEntry.quizzesAvg ?? proj.evidencia_moodle.promedioCuestionarios,
        tareasEntregadas: Math.max(
          proj.evidencia_moodle.tareasEntregadas,
          liveTeamEntry.tasksCount
        ),
        promedioTareas: liveTeamEntry.tareasAvg ?? proj.evidencia_moodle.promedioTareas,
        mensajesForo: Math.max(proj.evidencia_moodle.mensajesForo, liveTeamEntry.forumTotal),
        foroPuntosBase4: liveTeamEntry.foroPts4,
        foroCalificadoPorDocente: liveTeamEntry.foroCalificadoPorDocente,
        foroRetroalimentacion: liveTeamEntry.foroRetroalimentacion,
        penalizacionReiniciosPts: liveTeamEntry.penalizacionPts,
        notaPregunta4Base20: undefined,
      }
    : proj.evidencia_moodle;

  const autoPreg4Base20 = calculatePregunta4Base20(mergedEvidence);
  const sumTeoriaClave =
    Math.round(
      editState.clave
        .filter((c) => c.bloque === 'teoria')
        .reduce((acc, c) => acc + c.obtenidos, 0) * 10
    ) / 10;

  const activeDocParams: Record<string, number> = {};
  FINAL_PROJECT_DOC_PARAMS_BASE100.forEach((param) => {
    if (editState.docParams100?.[param.id] !== undefined) {
      activeDocParams[param.id] = editState.docParams100[param.id];
    } else if (proj.estado === 'Calificado') {
      activeDocParams[param.id] =
        param.id === 'preg4'
          ? Math.min(20, Math.round((sumTeoriaClave / 40) * param.maxPuntos * 10) / 10)
          : Math.round((sumTeoriaClave / 40) * param.maxPuntos * 10) / 10;
    } else {
      activeDocParams[param.id] = param.id === 'preg4' ? autoPreg4Base20 : 0;
    }
  });

  const docBase100 =
    Math.round(Object.values(activeDocParams).reduce((acc, v) => acc + v, 0) * 10) / 10;
  const convertedTeoria40 = Math.round(((docBase100 * 40) / 100) * 10) / 10;

  const sumTeoria =
    editState.teoriaOverride !== undefined
      ? Math.max(0, Math.min(40, editState.teoriaOverride))
      : editState.docParams100 !== undefined || proj.estado !== 'Calificado'
      ? convertedTeoria40
      : sumTeoriaClave;

  const sumPracticaClave =
    Math.round(
      editState.clave
        .filter((c) => c.bloque === 'practica')
        .reduce((acc, c) => acc + c.obtenidos, 0) * 10
    ) / 10;
  const sumPractica =
    editState.practicaOverride !== undefined
      ? Math.max(0, Math.min(60, editState.practicaOverride))
      : sumPracticaClave;
  const sumTotal = Math.round((sumTeoria + sumPractica) * 10) / 10;
  const finalClaveToSave = syncPracticaIntoClave(
    syncTeoriaIntoClave(editState.clave, sumTeoria),
    sumPractica
  );

  return {
    mergedEvidence,
    autoPreg4Base20,
    activeDocParams,
    docBase100,
    convertedTeoria40,
    sumTeoria,
    sumPractica,
    sumTotal,
    finalClaveToSave,
  };
}

const SCORE_PRESETS = [
  { label: '100 · Excelente', value: 100 },
  { label: '90 · Muy bien', value: 90 },
  { label: '80 · Bien', value: 80 },
  { label: '70 · Regular', value: 70 },
  { label: '60 · Mínimo', value: 60 },
];

const FEEDBACK_CHIPS = [
  'Excelente análisis, ejemplos claros y bien fundamentados.',
  'Buen trabajo; puedes detallar un poco más cada medida.',
  'Cumple con lo básico, revisa las recomendaciones de la clase.',
  'Respuesta incompleta; por favor amplía y vuelve a enviar.',
];

export const TeacherPanel: React.FC<TeacherPanelProps> = ({
  user,
  courses,
  submissions,
  quizAttempts,
  forumPosts,
  finalProjects,
  teamRegistry = [],
  uploadConfig,
  onSaveUploadConfig,
  onDeleteFinalProject,
  onClearAllFinalProjects,
  onAddCourse,
  onAddLesson,
  onAddPdfResource,
  onAddAssignment,
  onAddQuizQuestion,
  onGradeSubmission,
  onGradeForumTeam,
  onModerateQuizAttempt,
  onResetTeamProgress,
  onClearAllRecords,
  onEnterTestPreview,
  onGradeFinalProject,
  onSyncFromSheets,
}) => {
  const [section, setSection] = useState<
    'equipos' | 'entregas' | 'proyectos' | 'cursos' | 'servidor'
  >('equipos');
  const [cursosSubTab, setCursosSubTab] = useState<'materiales' | 'actividades'>('materiales');
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [creatingCourse, setCreatingCourse] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [targetCourseId, setTargetCourseId] = useState<string | number>(
    courses[0]?.id || 'ciberseguridad-ipu'
  );
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonSummary, setLessonSummary] = useState('');
  const [lessonBody, setLessonBody] = useState('');

  // PDF upload / link state
  const [pdfMode, setPdfMode] = useState<'archivo' | 'enlace'>('archivo');
  const [pdfTitle, setPdfTitle] = useState('');
  const [pdfDesc, setPdfDesc] = useState('');
  const [pdfUrl, setPdfUrl] = useState('');
  const [pdfFileInfo, setPdfFileInfo] = useState<{
    dataUrl: string;
    sizeLabel: string;
    fileName: string;
  } | null>(null);
  const [savingPdf, setSavingPdf] = useState(false);

  // Assignment creation state
  const [taskTitle, setTaskTitle] = useState('');
  const [taskInstructions, setTaskInstructions] = useState('');
  const [taskDue, setTaskDue] = useState('Viernes · 23:55');
  const [taskPoints, setTaskPoints] = useState('100');
  const [savingTask, setSavingTask] = useState(false);

  // Quiz question creation state
  const [quizLessonId, setQuizLessonId] = useState('clase-1');
  const [quizQuestionText, setQuizQuestionText] = useState('');
  const [quizOptA, setQuizOptA] = useState('');
  const [quizOptB, setQuizOptB] = useState('');
  const [quizOptC, setQuizOptC] = useState('');
  const [quizOptD, setQuizOptD] = useState('');
  const [quizCorrect, setQuizCorrect] = useState(0);
  const [quizExplanation, setQuizExplanation] = useState('');
  const [savingQuiz, setSavingQuiz] = useState(false);

  // Grading state (LMS tap-to-evaluate for Tasks, Quizzes & Forum)
  const [entregasSubTab, setEntregasSubTab] = useState<'tareas' | 'quizzes' | 'foro'>('tareas');
  const [entregasGroupFilter, setEntregasGroupFilter] = useState<string>('todos');
  const [teamSearchQuery, setTeamSearchQuery] = useState<string>('');
  const [expandedTeamKeys, setExpandedTeamKeys] = useState<Record<string, boolean>>({});
  const [refreshingNotes, setRefreshingNotes] = useState(false);
  const [dismissedPassWarn, setDismissedPassWarn] = useState(false);
  const [confirmResetTeamKey, setConfirmResetTeamKey] = useState<string | null>(null);
  const [resettingTeamKey, setResettingTeamKey] = useState<string | null>(null);
  const [clearingPenaltyKey, setClearingPenaltyKey] = useState<string | null>(null);
  const [localPenaltyVersion, setLocalPenaltyVersion] = useState(0);
  const [testPreviewGrupo, setTestPreviewGrupo] = useState<string>(STUDENT_GROUPS[0]);
  const [testPreviewEquipo, setTestPreviewEquipo] = useState<string>('Equipo 1');
  const [showTaskPatternsMap, setShowTaskPatternsMap] = useState<Record<string, boolean>>({});
  const [gradeFilter, setGradeFilter] = useState<'todas' | 'autoevaluadas' | 'recalificadas'>(
    'todas'
  );
  const [gradeInputs, setGradeInputs] = useState<
    Record<string, { puntos: string; retro: string; criteria?: Record<string, number> }>
  >({});
  const [quizGradeEdits, setQuizGradeEdits] = useState<
    Record<
      string,
      {
        questionScores: Record<string, number>;
        totalOverride: string;
        feedback: string;
      }
    >
  >({});
  const [forumGradeEdits, setForumGradeEdits] = useState<
    Record<
      string,
      {
        puntos: string;
        retro: string;
        criteria?: Record<string, number>;
      }
    >
  >({});
  const [savingForumTeamKey, setSavingForumTeamKey] = useState<string | null>(null);

  // Final projects rubric grading (Base 100 -> Base 40 + 60 oral discussion) & upload control state
  const [projectGroupFilter, setProjectGroupFilter] = useState<string>('todos');
  const [projectRubricEdits, setProjectRubricEdits] = useState<
    Record<string, ProjectRubricEditState>
  >({});
  const [savingProjectId, setSavingProjectId] = useState<string | null>(null);
  const [draftAbierta, setDraftAbierta] = useState<boolean>(uploadConfig.abierta);
  const [draftFechaLocal, setDraftFechaLocal] = useState<string>(() =>
    isoToDatetimeLocal(uploadConfig.fechaLimite)
  );
  const [draftMaxPorGrupo, setDraftMaxPorGrupo] = useState<number>(uploadConfig.maxPorGrupo ?? 8);
  const [draftGruposCerrados, setDraftGruposCerrados] = useState<string[]>(
    uploadConfig.gruposCerrados || []
  );
  const [savingUploadCfg, setSavingUploadCfg] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmFinalClose, setConfirmFinalClose] = useState(false);
  const [closingFinal, setClosingFinal] = useState(false);
  const [readingProjectId, setReadingProjectId] = useState<string | null>(null);
  const [projectBlobPreviews, setProjectBlobPreviews] = useState<Record<string, string>>({});
  const [loadingPreviewId, setLoadingPreviewId] = useState<string | null>(null);
  const [downloadingProjectId, setDownloadingProjectId] = useState<string | null>(null);
  const [copiedRubricId, setCopiedRubricId] = useState<string | null>(null);
  const [showReferencePattern, setShowReferencePattern] = useState(false);
  const [analyzingProjectId, setAnalyzingProjectId] = useState<string | null>(null);
  const [patternReports, setPatternReports] = useState<Record<string, ProjectPatternReport>>({});
  const [patternErrors, setPatternErrors] = useState<Record<string, string>>({});
  const [showPatternPerProject, setShowPatternPerProject] = useState<Record<string, boolean>>({});

  const fetchAuthenticatedProjectBlobUrl = async (
    url: string,
    fallbackMime?: string
  ): Promise<string | null> => {
    if (!url) return null;
    if (url.startsWith('data:') || url.startsWith('blob:')) return url;
    try {
      const resp = await fetch(url, {
        method: 'GET',
        credentials: 'include',
        headers: user.token ? { Authorization: `Bearer ${user.token}` } : undefined,
      });
      if (!resp.ok) return null;
      const rawBlob = await resp.blob();
      const typedBlob =
        fallbackMime && !rawBlob.type ? new Blob([rawBlob], { type: fallbackMime }) : rawBlob;
      return URL.createObjectURL(typedBlob);
    } catch {
      return null;
    }
  };

  const handleToggleProjectReader = async (proj: FinalProjectSubmission, fallbackPreviewUrl: string) => {
    if (readingProjectId === proj.id) {
      setReadingProjectId(null);
      return;
    }
    setReadingProjectId(proj.id);
    if (!projectBlobPreviews[proj.id] && fallbackPreviewUrl && !fallbackPreviewUrl.startsWith('data:')) {
      setLoadingPreviewId(proj.id);
      const blobUrl = await fetchAuthenticatedProjectBlobUrl(fallbackPreviewUrl, 'application/pdf');
      setLoadingPreviewId(null);
      if (blobUrl) {
        setProjectBlobPreviews((prev) => ({ ...prev, [proj.id]: blobUrl }));
      }
    }
  };

  const handleDownloadProjectFile = async (
    proj: FinalProjectSubmission,
    targetUrl: string,
    openInline = false
  ) => {
    clearFeedback();
    setDownloadingProjectId(proj.id);
    try {
      const blobUrl = await fetchAuthenticatedProjectBlobUrl(targetUrl, proj.archivo_tipo);
      if (!blobUrl) {
        setErrorMsg('No se pudo abrir o descargar el archivo desde el servidor.');
        return;
      }
      const link = document.createElement('a');
      link.href = blobUrl;
      if (openInline) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      } else {
        link.download = proj.archivo_nombre || 'proyecto_final';
      }
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      if (blobUrl.startsWith('blob:')) {
        window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
      }
    } finally {
      setDownloadingProjectId(null);
    }
  };

  useEffect(() => {
    setDraftAbierta(uploadConfig.abierta);
    setDraftFechaLocal(isoToDatetimeLocal(uploadConfig.fechaLimite));
    setDraftMaxPorGrupo(uploadConfig.maxPorGrupo ?? 8);
    setDraftGruposCerrados(uploadConfig.gruposCerrados || []);
  }, [
    uploadConfig.abierta,
    uploadConfig.fechaLimite,
    uploadConfig.maxPorGrupo,
    uploadConfig.gruposCerrados,
  ]);

  // Server & password state
  const [newProfPass, setNewProfPass] = useState('');
  const [confirmProfPass, setConfirmProfPass] = useState('');
  const [showProfPasswords, setShowProfPasswords] = useState(false);
  const [savingPass, setSavingPass] = useState(false);
  const [serverActive, setServerActive] = useState<boolean | null>(null);
  const [loadingServerState, setLoadingServerState] = useState(false);
  const [togglingServer, setTogglingServer] = useState(false);
  const [confirmDisconnectServer, setConfirmDisconnectServer] = useState(false);
  const [confirmClearAllRecords, setConfirmClearAllRecords] = useState(false);
  const [clearingAllRecords, setClearingAllRecords] = useState(false);
  const [teacherBtnVisible, setTeacherBtnVisible] = useState<boolean>(() =>
    getLocalTeacherButtonVisible()
  );
  const [togglingTeacherBtn, setTogglingTeacherBtn] = useState(false);
  const [copiedPrivateUrl, setCopiedPrivateUrl] = useState(false);

  // User & group password management state
  const [remoteUsers, setRemoteUsers] = useState<RemoteUserAccount[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [targetUserLogin, setTargetUserLogin] = useState<string>(STUDENT_GROUPS[0]);
  const [newUserPass, setNewUserPass] = useState('');
  const [confirmUserPass, setConfirmUserPass] = useState('');
  const [showUserPasswords, setShowUserPasswords] = useState(false);
  const [savingUserPass, setSavingUserPass] = useState(false);

  const loadServerState = async () => {
    setLoadingServerState(true);
    const res = await fetchServerStatus();
    setLoadingServerState(false);
    if (res.ok) {
      setServerActive(res.servidorActivo !== false);
      if (res.botonProfesorVisible !== undefined) {
        setTeacherBtnVisible(res.botonProfesorVisible);
      }
    }
  };

  const loadRemoteUsers = async () => {
    setLoadingUsers(true);
    const res = await fetchUsersFromSheets(user.token);
    setLoadingUsers(false);
    if (res.ok && res.usuarios) {
      setRemoteUsers(res.usuarios);
    }
  };

  useEffect(() => {
    void loadServerState();
  }, []);

  useEffect(() => {
    if (section === 'servidor') {
      void loadServerState();
      void loadRemoteUsers();
    }
  }, [section]);

  const manageableAccounts = useMemo(() => {
    const defaults: RemoteUserAccount[] = [
      ...STUDENT_GROUPS.map((g, idx) => ({
        id: `def-${idx + 2}`,
        nombre: `Grupo ${g}`,
        usuario: g,
        rol: 'estudiante',
      })),
      { id: 'def-1', nombre: 'Prof. Eduardo Sanamé Durán', usuario: 'enrique', rol: 'profesor' },
    ];
    if (remoteUsers.length === 0) return defaults;
    const seen = new Set(remoteUsers.map((u) => u.usuario.trim().toLowerCase()));
    const merged = [...remoteUsers];
    defaults.forEach((d) => {
      if (!seen.has(d.usuario.trim().toLowerCase())) merged.push(d);
    });
    return merged;
  }, [remoteUsers]);

  const hasCyberInSheets = courses.some(
    (c) => c.origen === 'sheets' && c.titulo.toLowerCase().includes('ciberseguridad')
  );

  const selectedCourse = useMemo(
    () => courses.find((c) => String(c.id) === String(targetCourseId)) || courses[0],
    [courses, targetCourseId]
  );

  const primaryCourse = useMemo(
    () =>
      courses.find(
        (c) =>
          String(c.id) === 'ciberseguridad-ipu' ||
          c.titulo.toLowerCase().includes('ciberseguridad')
      ) || courses[0],
    [courses]
  );

  const coreQuizLessons = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ id: string; shortLabel: string; titulo: string }> = [];
    const sourceLessons = primaryCourse?.clases || [];
    sourceLessons.forEach((l, idx) => {
      if (l.quiz && l.quiz.length > 0 && !seen.has(l.id)) {
        seen.add(l.id);
        list.push({
          id: l.id,
          shortLabel: `C${l.numero || idx + 1}`,
          titulo: l.titulo,
        });
      }
    });
    return list;
  }, [primaryCourse]);

  const coreCourseTasks = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ id: string; shortLabel: string; titulo: string }> = [];
    const sourceTasks = primaryCourse?.tareas || [];
    sourceTasks.forEach((t, idx) => {
      const id = String(t.id);
      if (!seen.has(id)) {
        seen.add(id);
        list.push({
          id,
          shortLabel: `T${idx + 1}`,
          titulo: t.titulo,
        });
      }
    });
    return list;
  }, [primaryCourse]);

  const taskLookup = useMemo(() => {
    const map = new Map<string, string>();
    courses.forEach((c) => {
      c.tareas.forEach((t) => map.set(String(t.id), t.titulo));
    });
    return map;
  }, [courses]);

  const taskSubmissions = useMemo(
    () =>
      submissions.filter(
        (s) =>
          !String(s.tarea_id).startsWith('quiz-') &&
          String(s.tarea_id) !== 'foro-evaluacion'
      ),
    [submissions]
  );

  const forumGradeMap = useMemo(() => {
    const map = new Map<string, Submission>();
    const compact = (v: string) => v.trim().toLowerCase().replace(/\s+/g, '');
    submissions.forEach((s) => {
      if (String(s.tarea_id) !== 'foro-evaluacion') return;
      const gMatch = s.estudiante_nombre.match(/12mo\s*[1-4]/i);
      const tMatch = s.estudiante_nombre.match(/Equipo\s*[1-8]/i);
      if (!gMatch || !tMatch) return;
      const key = `${compact(gMatch[0])}::${compact(tMatch[0])}`;
      if (!map.has(key)) {
        map.set(key, s);
      }
    });
    return map;
  }, [submissions]);

  const remoteQuizSubmissions = useMemo(() => {
    const raw = submissions.filter((s) => String(s.tarea_id).startsWith('quiz-'));
    const byKey = new Map<
      string,
      {
        key: string;
        submissionId: string;
        studentLabel: string;
        lessonId: string;
        attempt: QuizAttempt;
        estado: Submission['estado'];
        responsable?: string;
        integrantes?: string;
      }
    >();

    raw.forEach((s) => {
      const lessonId = String(s.tarea_id).replace(/^quiz-/, '');
      let parsed: {
        score?: number;
        effectiveScore?: number;
        penalizedPoints?: number;
        total?: number;
        attemptNumber?: number;
        locked?: boolean;
        pct?: number;
        fecha?: string;
        answers?: Record<string, number>;
        questionScores?: Record<string, number>;
        firstAttemptWrongIds?: string[];
        timedOutQuestionIds?: string[];
        responsable?: string;
        integrantes?: string;
      } = {};
      if (s.texto.startsWith('QUIZ_V2:')) {
        try {
          parsed = JSON.parse(s.texto.slice('QUIZ_V2:'.length));
        } catch {
          parsed = {};
        }
      } else if (s.texto.startsWith('QUIZ_V1:')) {
        try {
          parsed = JSON.parse(s.texto.slice('QUIZ_V1:'.length));
        } catch {
          parsed = {};
        }
      }
      const key = `${s.estudiante_nombre.trim().toLowerCase()}::${lessonId}`;
      if (byKey.has(key)) return;
      const attempt: QuizAttempt = {
        lessonId,
        score: parsed.score ?? 0,
        effectiveScore: parsed.effectiveScore ?? parsed.score ?? 0,
        penalizedPoints: parsed.penalizedPoints ?? 0,
        total: parsed.total ?? 1,
        attemptNumber: parsed.attemptNumber ?? 1,
        locked: parsed.locked ?? false,
        fecha: parsed.fecha || s.fecha,
        answers: parsed.answers || {},
        questionScores: parsed.questionScores,
        firstAttemptWrongIds: parsed.firstAttemptWrongIds,
        timedOutQuestionIds: parsed.timedOutQuestionIds,
        ...(s.estado === 'Calificado' && s.puntos !== undefined
          ? {
              teacherScore: Number(s.puntos),
              teacherFeedback: s.retroalimentacion || '',
              gradedByTeacher: true,
            }
          : {}),
      };
      byKey.set(key, {
        key,
        submissionId: s.id,
        studentLabel: s.estudiante_nombre,
        lessonId,
        attempt,
        estado: s.estado,
        responsable: parsed.responsable,
        integrantes: parsed.integrantes,
      });
    });

    return Array.from(byKey.values());
  }, [submissions]);

  const teamScoreboard = useMemo(() => {
    const parseGroupTeam = (label: string): { grupo: string; equipo: string } => {
      const groupMatch = label.match(/12mo\s*[1-4]/i);
      const teamMatch = label.match(/Equipo\s*[1-8]/i);
      const grupo = groupMatch
        ? `12mo ${groupMatch[0].replace(/[^1-4]/g, '')}`
        : 'Sin grupo';
      const equipo = teamMatch
        ? `Equipo ${teamMatch[0].replace(/[^1-8]/g, '')}`
        : 'Sin equipo';
      return { grupo, equipo };
    };

    const parseDateScore = (raw?: string): number => {
      if (!raw) return Number.MAX_SAFE_INTEGER;
      const trimmed = raw.trim();
      const esMatch = trimmed.match(
        /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:[,\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/
      );
      if (esMatch) {
        const day = Number(esMatch[1]);
        const month = Number(esMatch[2]) - 1;
        let year = Number(esMatch[3]);
        if (year < 100) year += 2000;
        const hour = Number(esMatch[4] || 0);
        const min = Number(esMatch[5] || 0);
        const sec = Number(esMatch[6] || 0);
        const ms = new Date(year, month, day, hour, min, sec).getTime();
        if (!Number.isNaN(ms)) return ms;
      }
      const parsed = Date.parse(trimmed);
      return Number.isNaN(parsed) ? Number.MAX_SAFE_INTEGER : parsed;
    };

    interface TeamEntry {
      key: string;
      grupo: string;
      equipo: string;
      responsable?: string;
      integrantes?: string;
      totalIntegrantes?: number;
      fechaRegistro?: string;
      firstActivityFecha?: string;
      fechaLimite?: string;
      ultimoAcceso?: string;
      reinicios?: number;
      penalizacionPts: number;
      ultimoMotivoReinicio?: string;
      tasksMap: Map<string, Submission>;
      quizzesMap: Map<string, (typeof remoteQuizSubmissions)[number]>;
      forumCount: number;
      teamForumPosts: ForumPost[];
      project?: FinalProjectSubmission;
      registryIds: Set<string>;
      submissionIds: Set<string>;
      forumIds: Set<string>;
      projectIds: Set<string>;
    }

    const map = new Map<string, TeamEntry>();
    const ensureEntry = (grupo: string, equipo: string): TeamEntry => {
      const key = `${grupo.toLowerCase()}::${equipo.toLowerCase()}`;
      let cur = map.get(key);
      if (!cur) {
        cur = {
          key,
          grupo,
          equipo,
          penalizacionPts: getLocalTeamPenalty(grupo, equipo),
          tasksMap: new Map(),
          quizzesMap: new Map(),
          forumCount: 0,
          teamForumPosts: [],
          registryIds: new Set(),
          submissionIds: new Set(),
          forumIds: new Set(),
          projectIds: new Set(),
        };
        map.set(key, cur);
      }
      return cur;
    };
    const trackActivityDate = (entry: TeamEntry, fecha?: string) => {
      if (!fecha || !fecha.trim()) return;
      if (!entry.firstActivityFecha) {
        entry.firstActivityFecha = fecha.trim();
        return;
      }
      if (parseDateScore(fecha) < parseDateScore(entry.firstActivityFecha)) {
        entry.firstActivityFecha = fecha.trim();
      }
    };

    teamRegistry.forEach((tr) => {
      const { grupo, equipo } = parseGroupTeam(`${tr.grupo} · ${tr.equipo}`);
      const resolvedGrupo = grupo === 'Sin grupo' ? tr.grupo : grupo;
      const resolvedEquipo = equipo === 'Sin equipo' ? tr.equipo : equipo;
      const entry = ensureEntry(resolvedGrupo, resolvedEquipo);
      if (tr.id) entry.registryIds.add(String(tr.id));
      if (tr.jefeEquipo) entry.responsable = tr.jefeEquipo;
      if (tr.integrantes) entry.integrantes = tr.integrantes;
      if (tr.totalIntegrantes) entry.totalIntegrantes = tr.totalIntegrantes;
      if (tr.fechaRegistro) entry.fechaRegistro = tr.fechaRegistro;
      trackActivityDate(entry, tr.fechaRegistro || tr.ultimoAcceso);
      if (tr.fechaLimite) entry.fechaLimite = tr.fechaLimite;
      if (tr.ultimoAcceso) entry.ultimoAcceso = tr.ultimoAcceso;
      if (tr.reinicios !== undefined) entry.reinicios = tr.reinicios;
      if (tr.penalizacionPts !== undefined) {
        entry.penalizacionPts = Math.max(
          Number(tr.penalizacionPts) || 0,
          getLocalTeamPenalty(resolvedGrupo, resolvedEquipo)
        );
      }
      if (tr.ultimoMotivoReinicio) entry.ultimoMotivoReinicio = tr.ultimoMotivoReinicio;
    });

    taskSubmissions.forEach((s) => {
      const { grupo, equipo } = parseGroupTeam(s.estudiante_nombre);
      if (grupo === 'Sin grupo' && equipo === 'Sin equipo') return;
      const entry = ensureEntry(grupo, equipo);
      if (s.id) entry.submissionIds.add(String(s.id));
      trackActivityDate(entry, s.fecha);
      const taskKey = String(s.tarea_id);
      if (!entry.tasksMap.has(taskKey)) {
        entry.tasksMap.set(taskKey, s);
      }
      const respMatch = s.texto.match(/^\[Responsable:\s*([^\]]+)\]/i);
      if (respMatch && respMatch[1] && !entry.responsable) {
        entry.responsable = respMatch[1].trim();
      }
    });

    submissions
      .filter((s) => String(s.tarea_id).startsWith('quiz-'))
      .forEach((s) => {
        const { grupo, equipo } = parseGroupTeam(s.estudiante_nombre);
        if (grupo === 'Sin grupo' && equipo === 'Sin equipo') return;
        const entry = ensureEntry(grupo, equipo);
        if (s.id) entry.submissionIds.add(String(s.id));
        trackActivityDate(entry, s.fecha);
      });

    remoteQuizSubmissions.forEach((q) => {
      const { grupo, equipo } = parseGroupTeam(q.studentLabel);
      if (grupo === 'Sin grupo' && equipo === 'Sin equipo') return;
      const entry = ensureEntry(grupo, equipo);
      if (q.submissionId) entry.submissionIds.add(String(q.submissionId));
      trackActivityDate(entry, q.attempt.fecha);
      entry.quizzesMap.set(q.lessonId, q);
      if (q.responsable && !entry.responsable) {
        entry.responsable = q.responsable;
      }
      if (q.integrantes && !entry.integrantes) {
        entry.integrantes = q.integrantes;
      }
    });

    forumPosts.forEach((fp) => {
      const { grupo, equipo } = parseGroupTeam(fp.autor);
      if (grupo === 'Sin grupo') return;
      const key = `${grupo.toLowerCase()}::${equipo.toLowerCase()}`;
      if (equipo === 'Sin equipo') {
        const existing = map.get(key);
        if (existing && fp.id) existing.forumIds.add(String(fp.id));
        return;
      }
      const entry = ensureEntry(grupo, equipo);
      if (fp.id) entry.forumIds.add(String(fp.id));
      trackActivityDate(entry, fp.fecha);
      entry.forumCount += 1;
      entry.teamForumPosts.push(fp);
    });

    finalProjects.forEach((fp) => {
      const { grupo, equipo } = parseGroupTeam(`${fp.grupo} · ${fp.equipo}`);
      const entry = ensureEntry(
        grupo === 'Sin grupo' ? fp.grupo : grupo,
        equipo === 'Sin equipo' ? fp.equipo : equipo
      );
      if (fp.id) entry.projectIds.add(String(fp.id));
      trackActivityDate(entry, fp.fecha);
      entry.project = fp;
      if (fp.subido_por && !entry.responsable) {
        entry.responsable = fp.subido_por;
      }
      if (fp.integrantes && !entry.integrantes) {
        entry.integrantes = fp.integrantes;
      }
    });

    return Array.from(map.values())
      .map((entry) => {
        const tasksArr = Array.from(entry.tasksMap.values());
        const gradedTasks = tasksArr
          .map((t) => t.puntos)
          .filter((p): p is number => typeof p === 'number' && !Number.isNaN(p));
        const tareasAvg = gradedTasks.length
          ? Math.round(gradedTasks.reduce((a, b) => a + b, 0) / gradedTasks.length)
          : null;

        const quizzesArr = Array.from(entry.quizzesMap.values());
        const quizScores = quizzesArr.map((q) => {
          const eff = q.attempt.effectiveScore ?? q.attempt.score;
          return q.attempt.gradedByTeacher && q.attempt.teacherScore !== undefined
            ? q.attempt.teacherScore
            : q.attempt.total > 0
            ? Math.round((eff / q.attempt.total) * 100)
            : 0;
        });
        const quizzesAvg = quizScores.length
          ? Math.round(quizScores.reduce((a, b) => a + b, 0) / quizScores.length)
          : null;

        const totalForumMsgs = Math.max(
          entry.forumCount,
          entry.project?.evidencia_moodle.mensajesForo ?? 0
        );

        const quizzesCount = Math.max(
          quizzesArr.length,
          entry.project?.evidencia_moodle.cuestionariosHechos ?? 0
        );
        const tasksCount = Math.max(
          tasksArr.length,
          entry.project?.evidencia_moodle.tareasEntregadas ?? 0
        );
        const effQuizzesAvg = quizzesAvg ?? entry.project?.evidencia_moodle.promedioCuestionarios ?? null;
        const effTareasAvg = tareasAvg ?? entry.project?.evidencia_moodle.promedioTareas ?? null;

        const compactKey = `${entry.grupo.replace(/\s+/g, '').toLowerCase()}::${entry.equipo
          .replace(/\s+/g, '')
          .toLowerCase()}`;
        const forumOverride = forumGradeMap.get(compactKey);
        const forumEval = evaluateForumTeamScore(
          entry.teamForumPosts,
          forumOverride && forumOverride.puntos !== undefined
            ? {
                puntos100: Number(forumOverride.puntos),
                retroalimentacion: forumOverride.retroalimentacion,
              }
            : undefined,
          forumPosts
        );
        const foroPts4 = forumOverride
          ? forumEval.puntosBase4
          : entry.teamForumPosts.length > 0
          ? forumEval.puntosBase4
          : typeof entry.project?.evidencia_moodle.foroPuntosBase4 === 'number'
          ? entry.project.evidencia_moodle.foroPuntosBase4
          : 0;
        const foroCalificadoPorDocente = Boolean(forumOverride);
        const foroRetroalimentacion = forumOverride?.retroalimentacion || '';

        const breakdown = getPregunta4Breakdown({
          clasesCompletadas: entry.project?.evidencia_moodle.clasesCompletadas ?? quizzesArr.length,
          totalClases: entry.project?.evidencia_moodle.totalClases ?? 6,
          cuestionariosHechos: quizzesCount,
          promedioCuestionarios: effQuizzesAvg,
          laboratorioPhishing: entry.project?.evidencia_moodle.laboratorioPhishing ?? false,
          mensajesForo: totalForumMsgs,
          foroPuntosBase4: foroPts4,
          foroCalificadoPorDocente,
          foroRetroalimentacion,
          tareasEntregadas: tasksCount,
          promedioTareas: effTareasAvg,
          penalizacionReiniciosPts: entry.penalizacionPts,
        });
        const quizzesPts8 = breakdown.quizzesPts8;
        const tareasPts8 = breakdown.tareasPts8;
        const livePreg4 = breakdown.totalBase20;

        const memberCount =
          entry.totalIntegrantes ||
          extractMemberSet(entry.responsable || '', entry.integrantes || '').length;

        const displayDate =
          entry.fechaRegistro ||
          entry.firstActivityFecha ||
          entry.ultimoAcceso ||
          '';
        const dateTimestamp = parseDateScore(displayDate);

        return {
          ...entry,
          displayDate,
          dateTimestamp,
          registryIds: Array.from(entry.registryIds),
          submissionIds: Array.from(entry.submissionIds),
          forumIds: Array.from(entry.forumIds),
          projectIds: Array.from(entry.projectIds),
          memberCount,
          forumTotal: totalForumMsgs,
          forumEval,
          forumOverride,
          tasksCount,
          tareasAvg,
          quizzesCount,
          quizzesAvg,
          quizzesPts8,
          tareasPts8,
          foroPts4,
          foroCalificadoPorDocente,
          foroRetroalimentacion,
          preg4Base20: livePreg4,
        };
      })
      .filter(
        (t) =>
          entregasGroupFilter === 'todos' ||
          t.grupo.replace(/\s+/g, '').toLowerCase() ===
            entregasGroupFilter.replace(/\s+/g, '').toLowerCase()
      )
      .sort((a, b) => {
        const groupRank = (g: string) => {
          const idx = STUDENT_GROUPS.findIndex(
            (sg) => sg.toLowerCase() === g.trim().toLowerCase()
          );
          if (idx >= 0) return idx;
          return g === 'Sin grupo' ? 999 : 500;
        };
        const rA = groupRank(a.grupo);
        const rB = groupRank(b.grupo);
        if (rA !== rB) return rA - rB;
        const gCmp = a.grupo.localeCompare(b.grupo);
        if (gCmp !== 0) return gCmp;
        if (a.dateTimestamp !== b.dateTimestamp) {
          return a.dateTimestamp - b.dateTimestamp;
        }
        return a.equipo.localeCompare(b.equipo, undefined, { numeric: true });
      });
  }, [
    teamRegistry,
    submissions,
    taskSubmissions,
    remoteQuizSubmissions,
    forumPosts,
    forumGradeMap,
    finalProjects,
    entregasGroupFilter,
    localPenaltyVersion,
  ]);

  const visibleTeamScoreboard = useMemo(() => {
    const q = teamSearchQuery.trim().toLowerCase();
    if (!q) return teamScoreboard;
    return teamScoreboard.filter(
      (t) =>
        t.grupo.toLowerCase().includes(q) ||
        t.equipo.toLowerCase().includes(q) ||
        (t.responsable || '').toLowerCase().includes(q) ||
        (t.integrantes || '').toLowerCase().includes(q)
    );
  }, [teamScoreboard, teamSearchQuery]);

  const scoreboardByGroup = useMemo(() => {
    const groups: Array<{ grupo: string; teams: typeof teamScoreboard; avgPreg4: number }> = [];
    const byGrupo = new Map<string, typeof teamScoreboard>();
    visibleTeamScoreboard.forEach((team) => {
      const list = byGrupo.get(team.grupo);
      if (list) {
        list.push(team);
      } else {
        const nextList = [team];
        byGrupo.set(team.grupo, nextList);
        groups.push({ grupo: team.grupo, teams: nextList, avgPreg4: 0 });
      }
    });
    groups.forEach((g) => {
      g.avgPreg4 = g.teams.length
        ? Math.round((g.teams.reduce((sum, t) => sum + t.preg4Base20, 0) / g.teams.length) * 10) /
          10
        : 0;
    });
    return groups;
  }, [visibleTeamScoreboard]);

  const handleRefreshNotes = async (msg: string) => {
    clearFeedback();
    setRefreshingNotes(true);
    try {
      await onSyncFromSheets();
      setStatusMsg(msg);
    } finally {
      setRefreshingNotes(false);
    }
  };

  const gradingStats = useMemo(() => {
    const autoEvaluatedCount = taskSubmissions.filter((s) => s.autoEvaluada === true).length;
    const teacherRegradedCount = taskSubmissions.filter(
      (s) => s.estado === 'Calificado' && s.autoEvaluada !== true
    ).length;
    const pending = taskSubmissions.filter((s) => s.estado !== 'Calificado').length;
    const graded = taskSubmissions.filter((s) => s.estado === 'Calificado');
    const avg = graded.length
      ? Math.round(graded.reduce((acc, s) => acc + (s.puntos || 0), 0) / graded.length)
      : null;
    const remoteVals = remoteQuizSubmissions.map((q) => {
      const eff = q.attempt.effectiveScore ?? q.attempt.score;
      return q.attempt.gradedByTeacher && q.attempt.teacherScore !== undefined
        ? q.attempt.teacherScore
        : q.attempt.total > 0
        ? Math.round((eff / q.attempt.total) * 100)
        : 0;
    });
    const localVals = Object.values(quizAttempts).map((att) => {
      const eff = att.effectiveScore ?? att.score;
      return att.gradedByTeacher && att.teacherScore !== undefined
        ? att.teacherScore
        : att.total > 0
        ? Math.round((eff / att.total) * 100)
        : 0;
    });
    const quizVals = remoteVals.length > 0 ? remoteVals : localVals;
    const quizzesAvg = quizVals.length
      ? Math.round(quizVals.reduce((a, b) => a + b, 0) / quizVals.length)
      : null;
    const teamsWithForum = teamScoreboard.filter((t) => t.forumTotal > 0 || t.foroCalificadoPorDocente);
    const forumAvg4 = teamsWithForum.length
      ? Math.round(
          (teamsWithForum.reduce((acc, t) => acc + t.foroPts4, 0) / teamsWithForum.length) * 10
        ) / 10
      : null;
    const pregunta4Auto =
      teamScoreboard.length > 0
        ? Math.round(
            (teamScoreboard.reduce((acc, t) => acc + t.preg4Base20, 0) /
              teamScoreboard.length /
              20) *
              100
          )
        : avg !== null || quizzesAvg !== null || forumPosts.length > 0
        ? Math.round(
            (calculatePregunta4Base20({
              clasesCompletadas: quizVals.length,
              totalClases: 6,
              cuestionariosHechos: quizVals.length,
              promedioCuestionarios: quizzesAvg,
              laboratorioPhishing: false,
              mensajesForo: forumPosts.length,
              tareasEntregadas: taskSubmissions.length,
              promedioTareas: avg,
            }) /
              20) *
              100
          )
        : null;
    return {
      total: taskSubmissions.length,
      pending,
      autoEvaluatedCount,
      teacherRegradedCount,
      gradedCount: graded.length,
      avg,
      quizzesCount: quizVals.length,
      quizzesAvg,
      forumCount: forumPosts.length,
      forumAvg4,
      pregunta4Auto,
    };
  }, [taskSubmissions, remoteQuizSubmissions, quizAttempts, forumPosts, teamScoreboard]);

  const visibleSubmissions = useMemo(() => {
    const byGroup =
      entregasGroupFilter === 'todos'
        ? taskSubmissions
        : taskSubmissions.filter((s) =>
            s.estudiante_nombre
              .replace(/\s+/g, '')
              .toLowerCase()
              .includes(entregasGroupFilter.replace(/\s+/g, '').toLowerCase())
          );
    if (gradeFilter === 'autoevaluadas') {
      return byGroup.filter((s) => s.autoEvaluada === true || s.estado !== 'Calificado');
    }
    if (gradeFilter === 'recalificadas') {
      return byGroup.filter((s) => s.estado === 'Calificado' && s.autoEvaluada !== true);
    }
    return byGroup;
  }, [taskSubmissions, gradeFilter, entregasGroupFilter]);

  const projectStats = useMemo(() => {
    const pending = finalProjects.filter((p) => p.estado !== 'Calificado').length;
    const graded = finalProjects.filter((p) => p.estado === 'Calificado');
    const avg = graded.length
      ? Math.round(graded.reduce((acc, p) => acc + (p.nota_total || 0), 0) / graded.length)
      : null;
    return { total: finalProjects.length, pending, gradedCount: graded.length, avg };
  }, [finalProjects]);

  const visibleFinalProjects = useMemo(() => {
    if (projectGroupFilter === 'todos') return finalProjects;
    return finalProjects.filter(
      (p) =>
        p.grupo.replace(/\s+/g, '').toLowerCase() ===
        projectGroupFilter.replace(/\s+/g, '').toLowerCase()
    );
  }, [finalProjects, projectGroupFilter]);

  const applyPatternToProject = (
    proj: FinalProjectSubmission,
    report: ProjectPatternReport
  ) => {
    setPatternReports((prev) => ({ ...prev, [proj.id]: report }));
    setProjectRubricEdits((prev) => {
      const current = prev[proj.id] || buildDefaultProjectEditState(proj);
      return {
        ...prev,
        [proj.id]: {
          ...current,
          docParams100: { ...report.suggestedParams100 },
          teoriaOverride: undefined,
          clave: syncTeoriaIntoClave(current.clave, report.suggestedBase40),
          retro: report.suggestedFeedback,
        },
      };
    });
  };

  const handleAnalyzeDriveForProject = async (proj: FinalProjectSubmission) => {
    setAnalyzingProjectId(proj.id);
    setPatternErrors((prev) => {
      const next = { ...prev };
      delete next[proj.id];
      return next;
    });
    try {
      const remote = await fetchProjectFileFromDrive({
        rol: user.rol,
        token: user.token,
        proyectoId: proj.id,
      });
      if (!remote.ok || !remote.archivoBase64) {
        setPatternErrors((prev) => ({
          ...prev,
          [proj.id]:
            remote.error ||
            'No se pudo leer el archivo del proyecto en el servidor (usa "Comparar local" en la ficha si estás sin señal).',
        }));
        return;
      }
      const bytes = decodeBase64FileBytes(remote.archivoBase64);
      const report = await analyzeProjectAgainstPattern(
        proj,
        bytes,
        remote.archivoNombre || proj.archivo_nombre,
        remote.mimeType || proj.archivo_tipo
      );
      applyPatternToProject(proj, report);
      setStatusMsg(
        `Patrón aplicado a ${proj.grupo} · ${proj.equipo}: ${report.suggestedBase100}/100 (${report.suggestedBase40}/40 pts).`
      );
    } catch (err) {
      setPatternErrors((prev) => ({
        ...prev,
        [proj.id]:
          err instanceof Error
            ? err.message
            : 'Error al analizar el documento contra el patrón.',
      }));
    } finally {
      setAnalyzingProjectId(null);
    }
  };

  const handleSubmitProjectGrade = async (
    proj: FinalProjectSubmission,
    sumTeoria: number,
    sumPractica: number,
    finalClaveToSave: ProjectRubricCriterion[],
    retro: string
  ) => {
    clearFeedback();
    const sumTotal = Math.round((sumTeoria + sumPractica) * 10) / 10;
    setSavingProjectId(proj.id);
    onGradeFinalProject(proj.id, sumTeoria, sumPractica, finalClaveToSave, retro);
    try {
      const res = await gradeFinalProjectInSheets({
        rol: user.rol,
        token: user.token,
        proyectoId: proj.id,
        notaTeoria: sumTeoria,
        notaPractica: sumPractica,
        clave: finalClaveToSave,
        retroalimentacion: retro,
      });
      if (res.ok) {
        setStatusMsg(
          `Nota (${sumTotal}/100) y clave guardadas en el servidor para ${proj.equipo} (${proj.grupo}).`
        );
      } else {
        setErrorMsg(res.error || 'No se pudo sincronizar la calificación en este momento.');
      }
    } catch {
      setStatusMsg(`Calificación (${sumTotal}/100) guardada localmente para ${proj.equipo}.`);
    } finally {
      setSavingProjectId(null);
    }
  };

  const clearFeedback = () => {
    setStatusMsg(null);
    setErrorMsg(null);
  };

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setCreatingCourse(true);
    clearFeedback();

    try {
      const res = await createCourseInSheets({
        titulo: newTitle.trim(),
        descripcion: newDesc.trim() || 'Curso creado por Prof. Eduardo Sanamé Durán',
        usuarioId: user.id,
        rol: user.rol,
        token: user.token,
      });

      const createdId = res.ok && res.id ? res.id : `local-${Date.now()}`;
      onAddCourse({
        id: createdId,
        titulo: newTitle.trim(),
        descripcion: newDesc.trim() || 'Curso del IPU Antonio López Fernández',
        profesor: 'Prof. Eduardo Sanamé Durán',
        profesor_id: user.id,
        codigo: `IPU-${createdId}`,
        categoria: 'IPU Antonio López Fernández',
        origen: res.ok ? 'sheets' : 'local',
        clases: [],
        tareas: [],
        recursosPdf: [],
      });

      setNewTitle('');
      setNewDesc('');
      if (res.ok) {
        setStatusMsg('Curso guardado en tu Google Sheet y añadido al aula.');
        await onSyncFromSheets();
      } else if (res.error) {
        setErrorMsg(`${res.error}. Se añadió localmente en este dispositivo.`);
      } else {
        setStatusMsg('Curso añadido localmente en este dispositivo.');
      }
    } catch {
      onAddCourse({
        id: `local-${Date.now()}`,
        titulo: newTitle.trim(),
        descripcion: newDesc.trim() || 'Curso del IPU Antonio López Fernández',
        profesor: 'Prof. Eduardo Sanamé Durán',
        profesor_id: user.id,
        codigo: 'IPU-LOC',
        categoria: 'IPU Antonio López Fernández',
        origen: 'local',
        clases: [],
        tareas: [],
        recursosPdf: [],
      });
      setNewTitle('');
      setNewDesc('');
      setStatusMsg('Sin conexión con el servidor: curso creado localmente.');
    } finally {
      setCreatingCourse(false);
    }
  };

  const handlePublishCyberToSheet = async () => {
    setCreatingCourse(true);
    clearFeedback();
    try {
      const res = await createCourseInSheets({
        titulo: 'Ciberseguridad',
        descripcion:
          'Curso introductorio de Ciberseguridad (IPU Antonio López Fernández · Prof. Eduardo Sanamé Durán).',
        usuarioId: user.id,
        rol: user.rol,
        token: user.token,
      });
      if (res.ok) {
        setStatusMsg('El curso Ciberseguridad ya quedó registrado en el servidor del aula.');
        await onSyncFromSheets();
      } else {
        setErrorMsg(res.error || 'No se pudo registrar el curso en el servidor.');
      }
    } catch {
      setErrorMsg('Error de conexión al intentar registrar el curso.');
    } finally {
      setCreatingCourse(false);
    }
  };

  const handleCreateLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lessonTitle.trim() || !lessonBody.trim()) return;
    clearFeedback();
    onAddLesson(
      targetCourseId,
      lessonTitle.trim(),
      lessonSummary.trim() || 'Nueva clase publicada por el profesor.',
      lessonBody.trim()
    );
    const sync = await tryExtendedAction({
      accion: 'crearMaterial',
      rol: user.rol,
      token: user.token,
      cursoId: targetCourseId,
      titulo: lessonTitle.trim(),
      tipo: 'clase',
      contenido: lessonBody.trim(),
    });
    setLessonTitle('');
    setLessonSummary('');
    setLessonBody('');
    setStatusMsg(
      sync.synced
        ? 'Clase publicada en el curso y guardada en el servidor del aula.'
        : 'Clase añadida al temario local del curso.'
    );
  };

  const handleSelectPdfFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    clearFeedback();
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const result = await validateAndReadPdfFile(file);
      setPdfFileInfo({
        ...result,
        fileName: file.name,
      });
      if (!pdfTitle.trim()) {
        setPdfTitle(file.name.replace(/\.pdf$/i, ''));
      }
      setStatusMsg(`Archivo "${file.name}" (${result.sizeLabel}) verificado como PDF válido.`);
    } catch (err) {
      setPdfFileInfo(null);
      setErrorMsg(err instanceof Error ? err.message : 'Archivo PDF no válido.');
    }
  };

  const handleAddPdf = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (!pdfTitle.trim()) {
      setErrorMsg('Escribe un título para el material PDF.');
      return;
    }

    let finalUrl = '';
    let tamano: string | undefined;
    if (pdfMode === 'archivo') {
      if (!pdfFileInfo) {
        setErrorMsg('Selecciona un archivo .pdf válido de tu dispositivo.');
        return;
      }
      finalUrl = pdfFileInfo.dataUrl;
      tamano = pdfFileInfo.sizeLabel;
    } else {
      if (!isSafeHttpUrl(pdfUrl)) {
        setErrorMsg('Escribe un enlace válido que comience con https:// o http://');
        return;
      }
      finalUrl = pdfUrl.trim();
    }

    setSavingPdf(true);
    const fecha = new Date().toLocaleDateString('es-ES', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

    const newPdf: PdfResource = {
      id: `pdf-${Date.now()}`,
      curso_id: targetCourseId,
      titulo: pdfTitle.trim(),
      descripcion: pdfDesc.trim() || 'Material de curso en formato PDF.',
      url: finalUrl,
      origen: pdfMode,
      tamano,
      fecha,
    };

    onAddPdfResource(newPdf);

    if (pdfMode === 'enlace') {
      const sync = await tryExtendedAction({
        accion: 'crearMaterial',
        rol: user.rol,
        token: user.token,
        cursoId: targetCourseId,
        titulo: newPdf.titulo,
        tipo: 'pdf',
        contenido: JSON.stringify({
          url: newPdf.url,
          descripcion: newPdf.descripcion,
          fecha: newPdf.fecha,
        }),
      });
      setStatusMsg(
        sync.synced
          ? 'PDF publicado en el curso y sincronizado en el servidor para todos los grupos.'
          : 'PDF añadido al curso en este dispositivo.'
      );
    } else {
      setStatusMsg(
        'PDF cargado y disponible dentro del curso. Para compartir un libro pesado a todos los grupos, también puedes usar la opción de enlace HTTPS.'
      );
    }

    setPdfTitle('');
    setPdfDesc('');
    setPdfUrl('');
    setPdfFileInfo(null);
    setSavingPdf(false);
  };

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (!taskTitle.trim() || !taskInstructions.trim()) return;
    setSavingTask(true);

    const pts = Math.max(1, Math.min(100, Number(taskPoints) || 100));
    const sync = await tryExtendedAction({
      accion: 'crearTarea',
      rol: user.rol,
      token: user.token,
      cursoId: targetCourseId,
      titulo: taskTitle.trim(),
      instrucciones: taskInstructions.trim(),
      fechaEntrega: taskDue.trim() || 'Esta semana',
      puntos: pts,
    });

    const createdId =
      sync.synced && sync.data && sync.data.id
        ? String(sync.data.id)
        : `tarea-${Date.now()}`;

    onAddAssignment({
      id: createdId,
      curso_id: targetCourseId,
      titulo: taskTitle.trim(),
      instrucciones: taskInstructions.trim(),
      fecha_entrega: taskDue.trim() || 'Esta semana',
      puntos: pts,
    });

    setTaskTitle('');
    setTaskInstructions('');
    setSavingTask(false);
    setStatusMsg(
      sync.synced
        ? 'Tarea creada y guardada en el servidor del aula.'
        : 'Tarea añadida localmente al curso.'
    );
  };

  const handleCreateQuizQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    const opciones = [quizOptA.trim(), quizOptB.trim(), quizOptC.trim(), quizOptD.trim()].filter(
      Boolean
    );
    if (!quizQuestionText.trim() || opciones.length < 2) {
      setErrorMsg('Escribe la pregunta y al menos 2 opciones de respuesta.');
      return;
    }

    setSavingQuiz(true);
    const safeCorrectIdx = Math.min(quizCorrect, opciones.length - 1);
    const question: QuizQuestion = {
      id: `q-prof-${Date.now()}`,
      pregunta: quizQuestionText.trim(),
      opciones,
      correcta: safeCorrectIdx,
      explicacion:
        quizExplanation.trim() || 'Pregunta de evaluación publicada por el profesor titular.',
    };

    onAddQuizQuestion(targetCourseId, quizLessonId, question);

    const sync = await tryExtendedAction({
      accion: 'crearMaterial',
      rol: user.rol,
      token: user.token,
      cursoId: targetCourseId,
      titulo: `Pregunta ${quizLessonId}`,
      tipo: 'quiz',
      contenido: JSON.stringify({
        lessonId: quizLessonId,
        pregunta: question.pregunta,
        opciones: question.opciones,
        correcta: question.correcta,
        explicacion: question.explicacion,
      }),
    });

    setQuizQuestionText('');
    setQuizOptA('');
    setQuizOptB('');
    setQuizOptC('');
    setQuizOptD('');
    setQuizCorrect(0);
    setQuizExplanation('');
    setSavingQuiz(false);
    setStatusMsg(
      sync.synced
        ? 'Pregunta añadida a la evaluación y guardada en el servidor.'
        : 'Pregunta añadida al cuestionario de la clase.'
    );
  };

  const buildDetailedExportData = () => {
    const quizCols =
      coreQuizLessons.length > 0
        ? coreQuizLessons
        : [1, 2, 3, 4, 5, 6].map((n) => ({
            id: `clase-${n}`,
            shortLabel: `C${n}`,
            titulo: `Clase ${n}`,
          }));
    const taskCols =
      coreCourseTasks.length > 0
        ? coreCourseTasks
        : [1, 2, 3, 4, 5, 6].map((n) => ({
            id: `tarea-cib-${n}`,
            shortLabel: `T${n}`,
            titulo: `Tarea ${n}`,
          }));

    const headers = [
      'Grupo',
      'Equipo',
      'Jefe de Equipo (#1)',
      'Cant. Integrantes',
      'Lista Completa de Integrantes',
      'Fecha de Registro',
      'Último Acceso',
      'Fecha Límite',
      'Quizzes Hechos (/6)',
      ...quizCols.map((q) => `Quiz ${q.shortLabel} (%)`),
      'Prom. Quizzes (%)',
      'Quizzes (/8)',
      'Tareas Entregadas (/6)',
      ...taskCols.map((t) => `${t.shortLabel} (/100)`),
      'Prom. Tareas (%)',
      'Tareas (/8)',
      'Aportes Foro (#)',
      'Foro Participación (/25)',
      'Foro Argumentación (/30)',
      'Foro Interacción (/25)',
      'Foro Ejemplos (/20)',
      'Foro Estado Evaluación',
      'Foro (/4)',
      'Detalle de Aportes en el Foro',
      'Reinicios',
      'Motivo Reinicio',
      'Penalización (-pts)',
      'Pregunta 4 Total (/20)',
      'Proyecto Informe (/40)',
      'Proyecto Defensa Oral (/60)',
      'Proyecto Final (/100)',
      'Estado Proyecto',
      'Archivo Proyecto',
      'Retroalimentación / Observaciones',
    ];

    const getQuizPctCell = (
      team: (typeof teamScoreboard)[number],
      lessonId: string
    ): string => {
      const q = team.quizzesMap.get(lessonId);
      if (!q) return '—';
      const eff = q.attempt.effectiveScore ?? q.attempt.score;
      const pct =
        q.attempt.gradedByTeacher && q.attempt.teacherScore !== undefined
          ? q.attempt.teacherScore
          : q.attempt.total > 0
          ? Math.round((eff / q.attempt.total) * 100)
          : 0;
      const tag = q.attempt.gradedByTeacher ? ' (Doc.)' : '';
      return `${pct}% (${eff}/${q.attempt.total})${tag}`;
    };

    const getTaskCell = (
      team: (typeof teamScoreboard)[number],
      taskId: string
    ): string => {
      const t = team.tasksMap.get(taskId);
      if (!t) return 'Sin entregar';
      const pts = t.puntos !== undefined && t.puntos !== null ? `${t.puntos}/100` : 'Pend.';
      const mode = t.autoEvaluada ? 'Auto' : 'Doc.';
      return `${pts} (${mode})`;
    };

    const getForumDetailText = (team: (typeof teamScoreboard)[number]): string => {
      if (team.teamForumPosts.length === 0) return 'Sin aportes';
      return team.teamForumPosts
        .map((fp, idx) => {
          const clean = String(fp.mensaje || '')
            .replace(/^\[\[reply:[^\]]+\]\]\s*/i, '')
            .replace(/[\r\n]+/g, ' ')
            .trim();
          const kind = fp.parentId ? 'Resp. hilo' : fp.titulo ? `Hilo "${fp.titulo}"` : 'Mensaje';
          return `[#${idx + 1} · ${fp.fecha} · ${kind} (${fp.estado || 'debate'})]: ${clean}`;
        })
        .join(' | ');
    };

    const rows = scoreboardByGroup.flatMap((gb) =>
      gb.teams.map((team) => {
        const obsParts: string[] = [];
        if (team.foroRetroalimentacion) obsParts.push(`Foro: ${team.foroRetroalimentacion}`);
        if (team.project?.retroalimentacion) {
          obsParts.push(`Proyecto: ${team.project.retroalimentacion}`);
        }
        return [
          team.grupo,
          team.equipo,
          team.responsable || 'Sin jefe registrado',
          team.memberCount || 0,
          team.integrantes || '—',
          team.displayDate || team.fechaRegistro || '—',
          team.ultimoAcceso || '—',
          team.fechaLimite || 'Fin del período',
          `${team.quizzesCount}/6`,
          ...quizCols.map((q) => getQuizPctCell(team, q.id)),
          team.quizzesAvg !== null ? `${team.quizzesAvg}%` : '—',
          team.quizzesPts8.toFixed(1),
          `${team.tasksCount}/6`,
          ...taskCols.map((t) => getTaskCell(team, t.id)),
          team.tareasAvg !== null ? `${team.tareasAvg}%` : '—',
          team.tareasPts8.toFixed(1),
          team.forumTotal,
          team.forumEval.criterios.participacion,
          team.forumEval.criterios.argumentacion,
          team.forumEval.criterios.interaccion,
          team.forumEval.criterios.ejemplos,
          team.foroCalificadoPorDocente
            ? 'Recalificado por docente'
            : team.forumTotal > 0
            ? 'Auto-evaluado por parámetros'
            : 'Sin aportes',
          team.foroPts4.toFixed(1),
          getForumDetailText(team),
          team.reinicios || 0,
          team.ultimoMotivoReinicio || '—',
          team.penalizacionPts || 0,
          team.preg4Base20.toFixed(1),
          team.project?.nota_teoria !== undefined && team.project?.nota_teoria !== null
            ? team.project.nota_teoria
            : '—',
          team.project?.nota_practica !== undefined && team.project?.nota_practica !== null
            ? team.project.nota_practica
            : '—',
          team.project?.nota_total !== undefined && team.project?.nota_total !== null
            ? team.project.nota_total
            : '—',
          team.project ? team.project.estado : 'Sin entregar',
          team.project?.archivo_nombre || '—',
          obsParts.join(' | ') || '—',
        ];
      })
    );

    return { headers, rows };
  };

  const handleExportScoreboardCsv = () => {
    clearFeedback();
    const { headers, rows } = buildDetailedExportData();
    const esc = (val: unknown) => {
      let str = String(val ?? '').replace(/\r?\n/g, ' ');
      if (/^[=+\-@\t\r]/.test(str) && !/^-\d+(\.\d+)?$/.test(str)) {
        str = `'${str}`;
      }
      return `"${str.replace(/"/g, '""')}"`;
    };
    const csvLines = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))];
    const csvContent = `\uFEFF${csvLines.join('\r\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `resumen_detallado_notas_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setStatusMsg(
      rows.length > 0
        ? 'Tabla CSV detallada descargada con desglose completo por equipo.'
        : 'Plantilla CSV detallada descargada (actualmente 0 equipos registrados en el filtro).'
    );
  };

  const handleExportDetailedExcel = () => {
    clearFeedback();
    const { headers, rows } = buildDetailedExportData();
    const escHtml = (val: unknown) =>
      String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const dateLabel = new Date().toLocaleString('es-ES');
    const filterLabel =
      entregasGroupFilter === 'todos' ? 'Todos los grupos (12mo 1 – 12mo 4)' : entregasGroupFilter;
    const avgPreg4All =
      visibleTeamScoreboard.length > 0
        ? (
            visibleTeamScoreboard.reduce((acc, t) => acc + t.preg4Base20, 0) /
            visibleTeamScoreboard.length
          ).toFixed(1)
        : '0.0';

    const headerCells = headers
      .map(
        (h) =>
          `<th style="background:#0F6CBF;color:#FFFFFF;font-weight:700;padding:8px 10px;border:1px solid #0B5699;white-space:nowrap;text-align:left;">${escHtml(
            h
          )}</th>`
      )
      .join('');

    const bodyRows =
      rows.length > 0
        ? rows
            .map((r, rIdx) => {
              const bg = rIdx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
              const cells = r
                .map((cell, cIdx) => {
                  const isNumericCol =
                    cIdx === 3 ||
                    cIdx === 16 ||
                    cIdx === 25 ||
                    cIdx === 26 ||
                    (cIdx >= 27 && cIdx <= 30) ||
                    cIdx === 32 ||
                    (cIdx >= 34 && cIdx <= 38);
                  return `<td style="background:${bg};padding:6px 9px;border:1px solid #CBD5E1;vertical-align:top;${
                    isNumericCol ? 'text-align:center;font-weight:600;' : 'text-align:left;'
                  }">${escHtml(cell)}</td>`;
                })
                .join('');
              return `<tr>${cells}</tr>`;
            })
            .join('')
        : `<tr><td colspan="${headers.length}" style="padding:12px;border:1px solid #CBD5E1;text-align:center;color:#475569;">Aún no hay equipos registrados en el filtro seleccionado (${escHtml(
            filterLabel
          )}). Todas las columnas están listas para registrar calificaciones.</td></tr>`;

    const htmlWorkbook = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" lang="es">
<head>
<meta charset="UTF-8" />
<style>
  body { font-family: Arial, Helvetica, sans-serif; font-size: 11pt; color: #1E293B; }
  table { border-collapse: collapse; }
</style>
</head>
<body>
  <table>
    <tr><td colspan="${headers.length}" style="font-size:14pt;font-weight:700;color:#0F6CBF;padding:8px 0;">IPU Antonio López Fernández · Resumen Detallado de Calificaciones (Admin IPU)</td></tr>
    <tr><td colspan="${headers.length}" style="font-size:10pt;color:#475569;padding:4px 0 10px 0;">Docente: Prof. Eduardo Sanamé Durán | Filtro: ${escHtml(
      filterLabel
    )} | Equipos: ${visibleTeamScoreboard.length} | Promedio Preg. 4: ${escHtml(
      avgPreg4All
    )}/20 | Generado: ${escHtml(dateLabel)}</td></tr>
  </table>
  <table>
    <thead><tr>${headerCells}</tr></thead>
    <tbody>${bodyRows}</tbody>
  </table>
</body>
</html>`;

    const blob = new Blob([`\uFEFF${htmlWorkbook}`], {
      type: 'application/vnd.ms-excel;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tabla_detallada_ipu_${new Date().toISOString().slice(0, 10)}.xls`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setStatusMsg(
      rows.length > 0
        ? 'Tabla Excel detallada (.xls) descargada con desglose completo de Quizzes, Tareas, Foro, Integrantes y Proyectos.'
        : 'Plantilla Excel detallada (.xls) descargada (actualmente 0 equipos en el filtro seleccionado).'
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            Panel Docente · Prof. Eduardo Sanamé Durán
          </h2>
          <p className="text-xs text-slate-500">
            Control de equipos inscritos, calificaciones acumuladas, cursos, evaluaciones y seguridad del servidor
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          {section !== 'equipos' && (
            <button
              type="button"
              onClick={() => setSection('equipos')}
              title="Retornar sin pérdidas a Equipos y Notas"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 px-3 py-1.5 text-xs font-bold text-[#0F6CBF] hover:bg-blue-100 whitespace-nowrap"
            >
              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retornar</span>
            </button>
          )}
          <div className="flex flex-wrap rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setSection('equipos')}
              className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                section === 'equipos'
                  ? 'bg-white text-[#0F6CBF] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Equipos y Notas ({teamScoreboard.length})
            </button>
            <button
              type="button"
              onClick={() => setSection('entregas')}
              className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                section === 'entregas'
                  ? 'bg-white text-[#0F6CBF] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Calificar Entregas ({taskSubmissions.length + remoteQuizSubmissions.length})
            </button>
            <button
              type="button"
              onClick={() => setSection('proyectos')}
              className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                section === 'proyectos'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Proyecto Final ({finalProjects.length})
            </button>
            <button
              type="button"
              onClick={() => setSection('cursos')}
              className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                section === 'cursos'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Cursos y Actividades
            </button>
            <button
              type="button"
              onClick={() => setSection('servidor')}
              className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                section === 'servidor'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Seguridad y Servidor
            </button>
          </div>
        </div>
      </div>

      {/* Executive 4-KPI Bar */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Equipos registrados</p>
          <p className="mt-1 font-display text-xl font-bold text-[#0F6CBF] tabular-nums">
            {teamScoreboard.length}
          </p>
          <p className="text-[11px] text-slate-500">Con Jefe e integrantes (4–6)</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Tareas y Quizzes</p>
          <p className="mt-1 font-display text-xl font-bold text-slate-900 tabular-nums">
            {taskSubmissions.length} / {gradingStats.quizzesCount}
          </p>
          <p className="text-[11px] text-slate-500">
            {gradingStats.autoEvaluatedCount} auto · {gradingStats.teacherRegradedCount} recalif. · Prom. {gradingStats.avg ?? '—'}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Proyectos Finales</p>
          <p className="mt-1 font-display text-xl font-bold text-slate-900 tabular-nums">
            {finalProjects.length}
          </p>
          <p className="text-[11px] text-slate-500">
            {projectStats.pending} pendientes de calificar
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Servidor del curso</p>
          <p
            className={`mt-1 font-display text-xl font-bold ${
              serverActive === false ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {serverActive === false ? 'Desconectado' : 'Conectado'}
          </p>
          <p className="text-[11px] text-slate-500">
            {serverActive === false
              ? 'Sesiones estudiantiles anuladas'
              : 'Sincronización activa en la nube'}
          </p>
        </div>
      </div>

      {statusMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-medium text-[#0F6CBF]">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
          <ShieldCheck className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {user.needsPasswordChange && !dismissedPassWarn && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <div className="flex items-start gap-2.5 min-w-0">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-bold">
                Recomendación de seguridad: actualiza la clave inicial de docente
              </p>
              <p className="mt-0.5 text-[11px] text-amber-900">
                Tu cuenta sigue usando la contraseña inicial predeterminada. Cambia tu contraseña personal desde la pestaña de Seguridad para proteger el acceso administrativo.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSection('servidor')}
              className="min-h-[36px] rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-800 whitespace-nowrap"
            >
              Cambiar clave ahora
            </button>
            <button
              type="button"
              onClick={() => setDismissedPassWarn(true)}
              className="min-h-[36px] rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 whitespace-nowrap"
            >
              Ocultar
            </button>
          </div>
        </div>
      )}

      {/* TAB 1 (DEFAULT): EQUIPOS REGISTRADOS Y TABLA ACUMULADA EN VIVO */}
      {section === 'equipos' && (
        <div className="space-y-5">
          <div className="flex flex-col gap-3 rounded-xl border border-blue-200 bg-blue-50/70 p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-xl">
              <p className="text-xs font-bold text-[#0F6CBF]">
                Control de Equipos y Pregunta 4 Acumulada (20 pts)
              </p>
              <p className="mt-0.5 text-xs text-[#1D2125]">
                <strong>Pregunta 4 (20 pts):</strong> 6 Quizzes (<strong>8 pts</strong>) + 6 Tareas (<strong>8 pts</strong>) + Foro (<strong>4 pts</strong>, 2 pts por aporte). Toca cualquier fila para ver los integrantes y el detalle completo.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[200px] flex-1 sm:flex-initial">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={teamSearchQuery}
                  onChange={(e) => setTeamSearchQuery(e.target.value)}
                  placeholder="Buscar equipo, jefe o integrante..."
                  aria-label="Buscar equipo, jefe o integrante"
                  className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0F6CBF] focus:outline-none"
                />
              </div>
              <ModernSelect
                ariaLabel="Filtrar equipos por grupo"
                size="sm"
                align="right"
                value={entregasGroupFilter}
                onChange={setEntregasGroupFilter}
                options={[
                  { value: 'todos', label: 'Todos los grupos' },
                  ...STUDENT_GROUPS.map((g) => ({ value: g, label: g })),
                ]}
                className="min-w-[155px]"
              />
              <button
                type="button"
                disabled={refreshingNotes}
                onClick={() =>
                  void handleRefreshNotes(
                    'Notas, equipos y entregas actualizadas desde el servidor.'
                  )
                }
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-xs font-bold text-[#0F6CBF] hover:bg-blue-50 disabled:opacity-60 shrink-0 whitespace-nowrap"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshingNotes ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{refreshingNotes ? 'Actualizando...' : 'Refrescar notas'}</span>
              </button>
              <button
                type="button"
                onClick={handleExportDetailedExcel}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 shrink-0 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Excel detallado (.xls)</span>
              </button>
              <button
                type="button"
                onClick={handleExportScoreboardCsv}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 shrink-0 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>CSV detallado</span>
              </button>
              {onClearAllRecords && !confirmClearAllRecords && (
                <button
                  type="button"
                  onClick={() => {
                    clearFeedback();
                    setConfirmClearAllRecords(true);
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 shrink-0 whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Borrar todo</span>
                </button>
              )}
            </div>
          </div>

          {onClearAllRecords && confirmClearAllRecords && (
            <div className="rounded-xl border-2 border-red-300 bg-red-50/90 p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="h-5 w-5 shrink-0 text-red-600 mt-0.5" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="text-xs font-bold text-red-900">
                    ¿Ya terminaste de calificar? Confirmar borrado total de registros
                  </p>
                  <p className="text-xs text-red-800 leading-relaxed">
                    Esta acción eliminará todos los equipos registrados, entregas de tareas y quizzes, proyectos finales y mensajes estudiantiles del foro en el aula, dejando el curso limpio.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  disabled={clearingAllRecords}
                  onClick={() => setConfirmClearAllRecords(false)}
                  className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancelar / Retornar
                </button>
                <button
                  type="button"
                  disabled={clearingAllRecords}
                  onClick={async () => {
                    clearFeedback();
                    setClearingAllRecords(true);
                    const res = await onClearAllRecords();
                    setClearingAllRecords(false);
                    setConfirmClearAllRecords(false);
                    setLocalPenaltyVersion((v) => v + 1);
                    if (res.ok) {
                      setStatusMsg(
                        'Todos los registros (equipos, tareas, quizzes, proyectos y foro estudiantil) fueron borrados limpiamente en el servidor.'
                      );
                    } else {
                      setErrorMsg(
                        res.error || 'Registros limpiados localmente en este dispositivo.'
                      );
                    }
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {clearingAllRecords ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>Confirmar borrado total</span>
                </button>
              </div>
            </div>
          )}

          {onEnterTestPreview && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-orange-200 bg-orange-50/60 px-4 py-3">
              <div className="flex items-center gap-2 min-w-0">
                <FlaskConical className="h-4 w-4 shrink-0 text-[#C85A00]" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">
                    Modo prueba docente en grupo (sin perder tu sesión)
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Entra a probar cualquier grupo o equipo; arriba tendrás el botón{' '}
                    <strong>Retornar</strong> para volver al Panel Docente sin pérdidas.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <ModernSelect
                  ariaLabel="Grupo para prueba docente"
                  size="sm"
                  value={testPreviewGrupo}
                  onChange={setTestPreviewGrupo}
                  options={STUDENT_GROUPS.map((g) => ({ value: g, label: g }))}
                  className="w-28"
                />
                <ModernSelect
                  ariaLabel="Equipo para prueba docente"
                  size="sm"
                  value={testPreviewEquipo}
                  onChange={setTestPreviewEquipo}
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
                  className="w-32"
                />
                <button
                  type="button"
                  onClick={() => onEnterTestPreview(testPreviewGrupo, testPreviewEquipo)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0F6CBF] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B5699] whitespace-nowrap"
                >
                  <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Probar grupo</span>
                </button>
              </div>
            </div>
          )}

          {user.source !== 'sheets' && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              <span>
                Tu sesión actual es local sin verificación del servidor. Cierra sesión y vuelve a entrar como profesor para que <strong>Eliminar / Probando</strong> sincronice en el servidor.
              </span>
            </div>
          )}

          {visibleTeamScoreboard.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              {teamSearchQuery.trim()
                ? `No se encontraron equipos que coincidan con "${teamSearchQuery.trim()}".`
                : 'Aún no hay equipos registrados en este filtro. En cuanto el Jefe de Equipo inicie sesión con sus 4 a 6 integrantes (o envíe un quiz/tarea/foro), la fila aparecerá aquí en vivo.'}
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Cuadro Acumulado de Calificaciones por Grupo y Equipo
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    Cada fila muestra el resumen numérico exacto; abre <strong>Detalles</strong> para ver integrantes, fechas y acceder directo al proyecto.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportDetailedExcel}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 whitespace-nowrap"
                  >
                    <Download className="h-3 w-3" aria-hidden="true" />
                    <span>Excel (.xls)</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportScoreboardCsv}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
                  >
                    <Download className="h-3 w-3" aria-hidden="true" />
                    <span>CSV</span>
                  </button>
                  <span className="font-mono text-xs font-bold text-[#0F6CBF] tabular-nums">
                    {visibleTeamScoreboard.length} equipo(s)
                  </span>
                </div>
              </div>
              {(statusMsg || errorMsg) && (
                <div
                  className={`border-b px-4 py-2.5 text-xs font-medium flex items-center justify-between gap-2 ${
                    errorMsg
                      ? 'border-red-200 bg-red-50 text-red-800'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  }`}
                >
                  <span>{errorMsg || statusMsg}</span>
                  <button
                    type="button"
                    onClick={clearFeedback}
                    className="shrink-0 text-[11px] font-semibold underline opacity-80 hover:opacity-100"
                  >
                    Ocultar
                  </button>
                </div>
              )}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold text-slate-600">
                    <tr>
                      <th className="px-3.5 py-2.5">Equipo</th>
                      <th className="px-3.5 py-2.5">Registro</th>
                      <th className="px-3 py-2.5 tabular-nums">Quizzes /8</th>
                      <th className="px-3.5 py-2.5 tabular-nums">Tareas /8</th>
                      <th className="px-3.5 py-2.5 tabular-nums">Foro /4</th>
                      <th className="px-3.5 py-2.5 tabular-nums">Preg. 4 /20</th>
                      <th className="px-3.5 py-2.5 tabular-nums">Proyecto /100</th>
                      <th className="px-3.5 py-2.5 text-right">Acciones</th>
                    </tr>
                  </thead>
                  {scoreboardByGroup.map((groupBlock) => (
                    <tbody key={`grp-${groupBlock.grupo}`} className="divide-y divide-slate-100">
                      <tr className="border-y border-blue-200 bg-blue-50/80">
                        <td colSpan={8} className="px-3.5 py-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F6CBF]">
                              <Users className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Grupo {groupBlock.grupo}</span>
                            </span>
                            <div className="flex items-center gap-3 font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
                              <span>{groupBlock.teams.length} equipo(s)</span>
                              <span className="rounded bg-white px-2 py-0.5 border border-blue-200 text-[#0F6CBF]">
                                Prom. Preg. 4: {groupBlock.avgPreg4}/20
                              </span>
                            </div>
                          </div>
                        </td>
                      </tr>
                      {groupBlock.teams.map((team) => {
                        const isConfirmingReset = confirmResetTeamKey === team.key;
                        const isResetting = resettingTeamKey === team.key;
                        const isClearingPenalty = clearingPenaltyKey === team.key;
                        const isExpanded = !!expandedTeamKeys[team.key];

                        const toggleExpanded = () =>
                          setExpandedTeamKeys((prev) => ({
                            ...prev,
                            [team.key]: !prev[team.key],
                          }));

                        const triggerReset = async (modo: TeamResetMode) => {
                          if (!onResetTeamProgress) return;
                          clearFeedback();
                          setResettingTeamKey(team.key);
                          const res = await onResetTeamProgress(
                            team.grupo,
                            team.equipo,
                            modo,
                            {
                              registryIds: team.registryIds,
                              submissionIds: team.submissionIds,
                              forumIds: team.forumIds,
                              projectIds: team.projectIds,
                            }
                          );
                          setResettingTeamKey(null);
                          setConfirmResetTeamKey(null);
                          setLocalPenaltyVersion((v) => v + 1);
                          if (res.ok) {
                            setStatusMsg(
                              modo === 'probando'
                                ? `Registro y entregas de prueba de ${team.grupo} · ${team.equipo} eliminados limpiamente (sin historial ni penalización).`
                                : modo === 'justificado'
                                ? `Reinicio JUSTIFICADO aplicado a ${team.grupo} · ${team.equipo} (sin penalización / 0 pts).`
                                : `Reinicio INJUSTIFICADO aplicado a ${team.grupo} · ${team.equipo} (-2 puntos registrados en Pregunta 4).`
                            );
                          } else {
                            const modeLabel =
                              modo === 'probando'
                                ? 'Probando: limpieza sin penalización'
                                : modo === 'justificado'
                                ? 'Justificado: 0 pts'
                                : 'Injustificado: -2 pts';
                            setErrorMsg(
                              res.error ||
                                `Limpieza local aplicada (${modeLabel}). Comprueba tu conexión para sincronizar.`
                            );
                          }
                        };

                        return (
                          <React.Fragment key={`row-${team.key}`}>
                            <tr
                              className={`transition-colors ${
                                isExpanded ? 'bg-blue-50/30' : 'hover:bg-slate-50/70'
                              }`}
                            >
                              <td className="px-3.5 py-2.5 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={toggleExpanded}
                                  className="inline-flex items-center gap-1.5 text-left font-bold text-slate-900 hover:text-[#0F6CBF]"
                                  aria-expanded={isExpanded}
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="h-3.5 w-3.5 text-[#0F6CBF]" aria-hidden="true" />
                                  ) : (
                                    <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                                  )}
                                  <span>{team.equipo}</span>
                                  {team.memberCount > 0 && (
                                    <span
                                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                                        team.memberCount >= 4 && team.memberCount <= 6
                                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                                      }`}
                                    >
                                      {team.memberCount} int.
                                    </span>
                                  )}
                                </button>
                              </td>
                              <td className="px-3.5 py-2.5 max-w-[200px]">
                                <p className="truncate font-semibold text-slate-800">
                                  {team.responsable || 'Sin jefe registrado'}
                                </p>
                                <p className="text-[11px] text-slate-500 whitespace-nowrap">
                                  {team.displayDate || 'Fecha pendiente'}
                                </p>
                              </td>
                              <td className="px-3.5 py-2.5 font-mono tabular-nums whitespace-nowrap">
                                <strong className="text-slate-900">{team.quizzesPts8}</strong>
                                <span className="text-slate-400">/8</span>{' '}
                                <span className="text-[10px] text-slate-500">
                                  ({team.quizzesCount}/6)
                                </span>
                              </td>
                              <td className="px-3.5 py-2.5 font-mono tabular-nums whitespace-nowrap">
                                <strong className="text-slate-900">{team.tareasPts8}</strong>
                                <span className="text-slate-400">/8</span>{' '}
                                <span className="text-[10px] text-slate-500">
                                  ({team.tasksCount}/6)
                                </span>
                              </td>
                              <td className="px-3.5 py-2.5 font-mono tabular-nums whitespace-nowrap">
                                <strong className="text-slate-900">{team.foroPts4}</strong>
                                <span className="text-slate-400">/4</span>{' '}
                                <span className="text-[10px] text-slate-500">
                                  ({team.forumTotal} ap.)
                                </span>
                              </td>
                              <td className="px-3.5 py-2.5 font-mono font-bold text-[#0F6CBF] tabular-nums whitespace-nowrap">
                                <span>{team.preg4Base20}/20</span>
                                {team.penalizacionPts > 0 && (
                                  <span className="ml-1.5 rounded bg-red-50 border border-red-200 px-1 py-0.5 text-[10px] font-bold text-red-700">
                                    -{team.penalizacionPts}
                                  </span>
                                )}
                              </td>
                              <td className="px-3.5 py-2.5 font-mono tabular-nums whitespace-nowrap">
                                {team.project ? (
                                  team.project.estado === 'Calificado' ? (
                                    <span className="rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 font-bold text-emerald-700">
                                      {team.project.nota_total ?? 0}/100
                                    </span>
                                  ) : (
                                    <span className="rounded bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                                      Subido
                                    </span>
                                  )
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                              <td
                                className={`px-3.5 py-2.5 text-right ${
                                  isConfirmingReset ? 'min-w-[260px]' : 'whitespace-nowrap'
                                }`}
                              >
                                <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                  {!isConfirmingReset && (
                                    <button
                                      type="button"
                                      onClick={toggleExpanded}
                                      className="min-h-[34px] rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                                    >
                                      {isExpanded ? 'Cerrar' : 'Detalles'}
                                    </button>
                                  )}
                                  {onResetTeamProgress &&
                                    (isConfirmingReset ? (
                                      <div className="inline-flex flex-col items-end rounded-lg border border-slate-200 bg-slate-50/90 p-2.5">
                                        <div className="flex flex-wrap items-center justify-end gap-2">
                                          <button
                                            type="button"
                                            disabled={isResetting}
                                            onClick={() => void triggerReset('justificado')}
                                            title="Reiniciar registro por reclamo válido sin penalización (0 pts)"
                                            className="min-h-[34px] rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 whitespace-nowrap"
                                          >
                                            {isResetting ? '...' : 'Justificado (0)'}
                                          </button>
                                          <button
                                            type="button"
                                            disabled={isResetting}
                                            onClick={() => void triggerReset('injustificado')}
                                            title="Reiniciar por error o trampa injustificada con -2 puntos"
                                            className="min-h-[34px] rounded-md bg-red-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50 whitespace-nowrap"
                                          >
                                            {isResetting ? '...' : 'Injustif. (-2)'}
                                          </button>
                                        </div>
                                        <div className="mt-2 flex w-full flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-2">
                                          <button
                                            type="button"
                                            disabled={isResetting}
                                            onClick={() => void triggerReset('probando')}
                                            title="Eliminar registro, entregas y foro de prueba sin historial ni penalización"
                                            className="min-h-[34px] rounded-md border border-indigo-300 bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50 whitespace-nowrap"
                                          >
                                            {isResetting ? '...' : 'Probando'}
                                          </button>
                                          <button
                                            type="button"
                                            disabled={isResetting}
                                            onClick={() => setConfirmResetTeamKey(null)}
                                            title="Retornar sin pérdidas ni cambios"
                                            className="min-h-[34px] rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                                          >
                                            Retornar
                                          </button>
                                        </div>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmResetTeamKey(team.key)}
                                        className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100 whitespace-nowrap"
                                      >
                                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                                        <span>Eliminar</span>
                                      </button>
                                    ))}
                                </div>
                              </td>
                            </tr>
                            {isExpanded && (
                              <tr className="bg-slate-50/75">
                                <td colSpan={8} className="px-4 py-4">
                                  <div className="space-y-3">
                                    <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-xs">
                                      <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-1.5">
                                        <p className="font-bold text-slate-900">
                                          Integrantes y Registro
                                        </p>
                                        <p className="text-[11px] text-slate-700">
                                          <strong>Jefe (#1):</strong> {team.responsable || '—'}
                                        </p>
                                        <p className="text-[11px] text-slate-600 leading-relaxed">
                                          <strong>Lista:</strong> {team.integrantes || '—'}
                                        </p>
                                        <p className="text-[11px] text-slate-500">
                                          <strong>Límite:</strong>{' '}
                                          {(() => {
                                            const raw = team.fechaLimite || '';
                                            if (!raw) return 'Fin del período';
                                            const ms = Date.parse(raw);
                                            return Number.isNaN(ms)
                                              ? raw
                                              : new Date(ms).toLocaleString('es-ES', {
                                                  day: '2-digit',
                                                  month: 'short',
                                                  year: 'numeric',
                                                  hour: '2-digit',
                                                  minute: '2-digit',
                                                });
                                          })()}
                                          {team.reinicios
                                            ? ` · Reiniciado ${team.reinicios}x (${team.ultimoMotivoReinicio || 'sin motivo'})`
                                            : ''}
                                        </p>
                                      </div>

                                      <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-1.5">
                                        <p className="font-bold text-slate-900">
                                          Desglose Pregunta 4 ({team.preg4Base20}/20 pts)
                                        </p>
                                        <div className="grid grid-cols-3 gap-2 pt-0.5 text-[11px] font-mono tabular-nums">
                                          <div className="rounded border border-slate-200 bg-slate-50 px-2 py-1.5">
                                            <span className="block text-[10px] font-sans text-slate-500">Quizzes</span>
                                            <strong className="text-slate-900">{team.quizzesPts8}/8</strong>
                                            <span className="block text-[10px] text-slate-500">
                                              {team.quizzesAvg !== null ? `${team.quizzesAvg}% prom.` : '—'}
                                            </span>
                                          </div>
                                          <div className="rounded border border-slate-200 bg-slate-50 px-2 py-1.5">
                                            <span className="block text-[10px] font-sans text-slate-500">Tareas</span>
                                            <strong className="text-slate-900">{team.tareasPts8}/8</strong>
                                            <span className="block text-[10px] text-slate-500">
                                              {team.tareasAvg !== null ? `${team.tareasAvg}% prom.` : '—'}
                                            </span>
                                          </div>
                                          <div className="rounded border border-slate-200 bg-slate-50 px-2 py-1.5">
                                            <span className="block text-[10px] font-sans text-slate-500">Foro {team.foroCalificadoPorDocente ? '(Docente)' : '(Parám.)'}</span>
                                            <strong className="text-slate-900">{team.foroPts4}/4</strong>
                                            <span className="block text-[10px] text-slate-500">
                                              {team.forumTotal} aporte(s)
                                            </span>
                                          </div>
                                        </div>
                                        {team.penalizacionPts > 0 && (
                                          <div className="flex items-center justify-between gap-2 rounded border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-800">
                                            <span>Penalización activa: -{team.penalizacionPts} pts</span>
                                            <button
                                              type="button"
                                              disabled={isClearingPenalty}
                                              onClick={async () => {
                                                setClearingPenaltyKey(team.key);
                                                await clearTeamPenaltyInSheets({
                                                  rol: user.rol,
                                                  token: user.token,
                                                  grupo: team.grupo,
                                                  equipo: team.equipo,
                                                });
                                                setClearingPenaltyKey(null);
                                                setLocalPenaltyVersion((v) => v + 1);
                                                await onSyncFromSheets();
                                                setStatusMsg(
                                                  `Penalización retirada para ${team.grupo} · ${team.equipo}.`
                                                );
                                              }}
                                              className="underline text-red-900 hover:text-red-700"
                                            >
                                              {isClearingPenalty ? 'Quitando...' : 'Quitar penalización'}
                                            </button>
                                          </div>
                                        )}
                                      </div>

                                      <div className="rounded-lg border border-slate-200 bg-white p-3 flex flex-col justify-between gap-2">
                                        <div className="space-y-1">
                                          <p className="font-bold text-slate-900">
                                            Proyecto Final y Acciones Rápidas
                                          </p>
                                          {team.project ? (
                                            <p className="text-[11px] text-slate-600">
                                              {team.project.estado === 'Calificado'
                                                ? `Informe: ${team.project.nota_teoria ?? 0}/40 · Oral: ${team.project.nota_practica ?? 0}/60 · Total: ${team.project.nota_total ?? 0}/100`
                                                : `Archivo entregado: ${team.project.archivo_nombre} (por evaluar)`}
                                            </p>
                                          ) : (
                                            <p className="text-[11px] text-slate-500">
                                              Aún no ha subido el Proyecto Final.
                                            </p>
                                          )}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2">
                                          {team.project && (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setProjectGroupFilter(team.grupo);
                                                setSection('proyectos');
                                              }}
                                              className="min-h-[34px] rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-[#0F6CBF] hover:bg-blue-100 whitespace-nowrap"
                                            >
                                              Ir al proyecto →
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setEntregasSubTab('foro');
                                              setSection('entregas');
                                            }}
                                            className="min-h-[34px] rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-[#075E54] hover:bg-emerald-100 whitespace-nowrap"
                                          >
                                            Evaluar foro →
                                          </button>
                                          {onEnterTestPreview && (
                                            <button
                                              type="button"
                                              onClick={() => onEnterTestPreview(team.grupo, team.equipo)}
                                              className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                                            >
                                              <FlaskConical className="h-3 w-3 text-[#C85A00]" aria-hidden="true" />
                                              <span>Vista del equipo</span>
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    </div>

                                    {/* Detailed per-activity inspection grid: Quizzes C1-C6, Tasks T1-T6, and exact Forum contributions */}
                                    <div className="grid grid-cols-1 gap-3 lg:grid-cols-3 text-xs">
                                      <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
                                        <div className="flex items-center justify-between gap-2">
                                          <p className="font-bold text-slate-900">
                                            Quizzes por Clase ({team.quizzesCount}/{coreQuizLessons.length || 6})
                                          </p>
                                          <span className="font-mono text-[11px] font-semibold text-[#0F6CBF] tabular-nums">
                                            {team.quizzesAvg !== null ? `${team.quizzesAvg}%` : '—'}
                                          </span>
                                        </div>
                                        <div className="grid grid-cols-2 gap-1.5">
                                          {coreQuizLessons.map((ql) => {
                                            const qRow = team.quizzesMap.get(ql.id);
                                            const eff = qRow
                                              ? qRow.attempt.effectiveScore ?? qRow.attempt.score
                                              : null;
                                            const pct = qRow
                                              ? qRow.attempt.gradedByTeacher &&
                                                qRow.attempt.teacherScore !== undefined
                                                ? qRow.attempt.teacherScore
                                                : qRow.attempt.total > 0
                                                ? Math.round(((eff ?? 0) / qRow.attempt.total) * 100)
                                                : 0
                                              : null;
                                            return (
                                              <div
                                                key={ql.id}
                                                className={`rounded border px-2 py-1.5 ${
                                                  qRow
                                                    ? pct !== null && pct < 50
                                                      ? 'border-red-200 bg-red-50/70'
                                                      : 'border-slate-200 bg-slate-50'
                                                    : 'border-dashed border-slate-200 bg-white text-slate-400'
                                                }`}
                                              >
                                                <div className="flex items-center justify-between gap-1 font-mono text-[11px] tabular-nums">
                                                  <span className="font-bold text-slate-700">
                                                    {ql.shortLabel}
                                                  </span>
                                                  <strong
                                                    className={
                                                      pct === null
                                                        ? 'text-slate-400'
                                                        : pct < 50
                                                        ? 'text-red-700'
                                                        : 'text-slate-900'
                                                    }
                                                  >
                                                    {pct !== null ? `${pct}%` : 'Pend.'}
                                                  </strong>
                                                </div>
                                                {qRow && (
                                                  <p className="text-[10px] text-slate-500 truncate">
                                                    {eff}/{qRow.attempt.total} · Int. {qRow.attempt.attemptNumber ?? 1}
                                                  </p>
                                                )}
                                              </div>
                                            );
                                          })}
                                        </div>
                                      </div>

                                      <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
                                        <div className="flex items-center justify-between gap-2">
                                          <p className="font-bold text-slate-900">
                                            Tareas Evaluadas ({team.tasksCount}/{coreCourseTasks.length || 6})
                                          </p>
                                          <span className="font-mono text-[11px] font-semibold text-emerald-700 tabular-nums">
                                            {team.tareasAvg !== null ? `${team.tareasAvg}%` : '—'}
                                          </span>
                                        </div>
                                        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                                          {coreCourseTasks.map((ct) => {
                                            const sub = team.tasksMap.get(ct.id);
                                            const pts = sub?.puntos;
                                            return (
                                              <div
                                                key={ct.id}
                                                className={`rounded border px-2.5 py-1.5 ${
                                                  sub
                                                    ? typeof pts === 'number' && pts < 50
                                                      ? 'border-red-200 bg-red-50/70'
                                                      : 'border-slate-200 bg-slate-50'
                                                    : 'border-dashed border-slate-200 bg-white'
                                                }`}
                                              >
                                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                                  <span className="font-semibold text-slate-800 truncate">
                                                    {ct.shortLabel} · {ct.titulo}
                                                  </span>
                                                  <span className="font-mono font-bold tabular-nums shrink-0">
                                                    {sub ? `${pts ?? '—'}/100` : '—'}
                                                  </span>
                                                </div>
                                                {sub && (
                                                  <p className="mt-0.5 text-[10px] text-slate-500 line-clamp-1">
                                                    {sub.texto.replace(/^\[Responsable:[^\]]+\]\s*/i, '')}
                                                  </p>
                                                )}
                                              </div>
                                            );
                                          })}
                                        </div>
                                      </div>

                                      <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
                                        <div className="flex items-center justify-between gap-2">
                                          <p className="font-bold text-slate-900">
                                            Aportes en el Foro ({team.teamForumPosts.length})
                                          </p>
                                          <span className="font-mono text-[11px] font-semibold text-[#075E54] tabular-nums">
                                            {team.forumEval.puntosBase4}/4 pts ({team.forumEval.puntos100}%)
                                          </span>
                                        </div>
                                        <p className="text-[10px] font-mono text-slate-500 tabular-nums">
                                          Part. {team.forumEval.criterios.participacion}/25 · Arg. {team.forumEval.criterios.argumentacion}/30 · Int. {team.forumEval.criterios.interaccion}/25 · Ej. {team.forumEval.criterios.ejemplos}/20
                                        </p>
                                        {team.teamForumPosts.length === 0 ? (
                                          <p className="rounded border border-dashed border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] text-slate-500">
                                            Sin mensajes publicados en hilos del foro todavía.
                                          </p>
                                        ) : (
                                          <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                                            {team.teamForumPosts.map((fp) => {
                                              const clean = String(fp.mensaje || '')
                                                .replace(/^\[\[reply:[^\]]+\]\]\s*/i, '')
                                                .trim();
                                              return (
                                                <div
                                                  key={fp.id}
                                                  className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 space-y-0.5"
                                                >
                                                  <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
                                                    <span className="font-bold text-[#075E54] truncate">
                                                      {fp.parentId ? 'Respuesta en hilo' : fp.titulo || 'Hilo nuevo'}
                                                    </span>
                                                    <span className="font-mono shrink-0">{fp.fecha}</span>
                                                  </div>
                                                  <p className="text-[11px] leading-snug text-slate-800 break-words">
                                                    {clean}
                                                  </p>
                                                </div>
                                              );
                                            })}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  ))}
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: CURSOS, PDF Y ACTIVIDADES */}
      {section === 'cursos' && (
        <div className="space-y-5">
          <div className="inline-flex rounded-xl border border-[#DEE2E6] bg-white p-1">
            <button
              type="button"
              onClick={() => setCursosSubTab('materiales')}
              className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                cursosSubTab === 'materiales'
                  ? 'bg-[#0F6CBF] text-white'
                  : 'text-[#1D2125] hover:bg-slate-100'
              }`}
            >
              PDFs, Cursos y Clases
            </button>
            <button
              type="button"
              onClick={() => setCursosSubTab('actividades')}
              className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                cursosSubTab === 'actividades'
                  ? 'bg-[#0F6CBF] text-white'
                  : 'text-[#1D2125] hover:bg-slate-100'
              }`}
            >
              Crear Tareas y Preguntas Quiz
            </button>
          </div>

          {cursosSubTab === 'materiales' && (
          <div className="space-y-6">
          {/* Upload / Link PDF Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <FileUp className="h-5 w-5 text-[#0F6CBF]" aria-hidden="true" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Subir curso o guía en formato PDF
                  </h3>
                  <p className="text-xs text-slate-500">
                    Sube un PDF desde tu teléfono o enlaza un PDF externo para que los alumnos lo lean y descarguen
                  </p>
                </div>
              </div>

              <div className="inline-flex rounded-lg bg-slate-100 p-1 self-start">
                <button
                  type="button"
                  onClick={() => setPdfMode('archivo')}
                  className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-semibold transition ${
                    pdfMode === 'archivo'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Archivo .PDF
                </button>
                <button
                  type="button"
                  onClick={() => setPdfMode('enlace')}
                  className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-semibold transition ${
                    pdfMode === 'enlace'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Enlace HTTPS
                </button>
              </div>
            </div>

            <form onSubmit={handleAddPdf} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Curso destino</label>
                <ModernSelect
                  ariaLabel="Curso destino"
                  value={String(targetCourseId)}
                  onChange={setTargetCourseId}
                  options={courses.map((c) => ({
                    value: String(c.id),
                    label: c.titulo,
                  }))}
                  className="mt-1"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Título del documento PDF
                </label>
                <input
                  type="text"
                  value={pdfTitle}
                  onChange={(e) => setPdfTitle(e.target.value)}
                  placeholder="Ej. Manual Completo de Ciberseguridad 12mo"
                  className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>

              {pdfMode === 'archivo' ? (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Seleccionar archivo PDF (máx. 2 MB)
                  </label>
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={(e) => void handleSelectPdfFile(e)}
                    className="mt-1 block w-full rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 text-xs text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-[#0F6CBF] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-[#0B5699]"
                  />
                  {pdfFileInfo && (
                    <p className="mt-1.5 text-xs font-medium text-emerald-700">
                      Listo para publicar: {pdfFileInfo.fileName} ({pdfFileInfo.sizeLabel})
                    </p>
                  )}
                </div>
              ) : (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Enlace HTTPS del PDF (Google Drive o web)
                  </label>
                  <div className="relative mt-1">
                    <LinkIcon
                      className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      type="url"
                      value={pdfUrl}
                      onChange={(e) => setPdfUrl(e.target.value)}
                      placeholder="https://drive.google.com/file/d/.../view"
                      className="w-full min-h-[42px] rounded-lg border border-slate-300 pl-9 pr-3 text-sm font-mono"
                    />
                  </div>
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Indicaciones breves para el estudiante
                </label>
                <input
                  type="text"
                  value={pdfDesc}
                  onChange={(e) => setPdfDesc(e.target.value)}
                  placeholder="Ej. Lee las páginas 1 a 10 antes de responder el cuestionario."
                  className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={savingPdf}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0F6CBF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B5699] disabled:opacity-50"
                >
                  {savingPdf && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Publicar PDF en el curso</span>
                </button>
              </div>
            </form>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Create Course */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2">
                <PlusCircle className="h-5 w-5 text-[#0F6CBF]" aria-hidden="true" />
                <h3 className="text-base font-bold text-slate-900">Crear nuevo curso</h3>
              </div>

              {!hasCyberInSheets && user.source === 'sheets' && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                  <p className="font-semibold">
                    El curso "Ciberseguridad" aún no aparece sincronizado en el servidor.
                  </p>
                  <button
                    type="button"
                    onClick={handlePublishCyberToSheet}
                    disabled={creatingCourse}
                    className="mt-2.5 inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                  >
                    Registrar "Ciberseguridad" en el servidor ahora
                  </button>
                </div>
              )}

              <form onSubmit={handleCreateCourse} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Título del curso
                  </label>
                  <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Ej. Redes Informáticas 12mo"
                    className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm focus:border-[#0F6CBF] focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Descripción breve
                  </label>
                  <textarea
                    rows={2}
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    placeholder="Objetivos del curso para los estudiantes..."
                    className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-[#0F6CBF] focus:outline-hidden"
                  />
                </div>
                <button
                  type="submit"
                  disabled={creatingCourse || !newTitle.trim()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0F6CBF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B5699] disabled:opacity-50"
                >
                  {creatingCourse && <Loader2 className="h-4 w-4 animate-spin" />}
                  Guardar curso
                </button>
              </form>
            </div>

            {/* Add Lesson */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-[#0F6CBF]" aria-hidden="true" />
                <h3 className="text-base font-bold text-slate-900">Añadir clase escrita</h3>
              </div>
              <form onSubmit={handleCreateLesson} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Título de la clase
                  </label>
                  <input
                    type="text"
                    value={lessonTitle}
                    onChange={(e) => setLessonTitle(e.target.value)}
                    placeholder="Ej. Clase 3: Seguridad en Redes Wi-Fi"
                    className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm focus:border-[#0F6CBF] focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Resumen corto</label>
                  <input
                    type="text"
                    value={lessonSummary}
                    onChange={(e) => setLessonSummary(e.target.value)}
                    placeholder="Idea principal de la clase"
                    className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm focus:border-[#0F6CBF] focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Contenido de la clase
                  </label>
                  <textarea
                    rows={3}
                    value={lessonBody}
                    onChange={(e) => setLessonBody(e.target.value)}
                    placeholder="Explicación o guía de estudio para tus alumnos..."
                    className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-[#0F6CBF] focus:outline-hidden"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!lessonTitle.trim() || !lessonBody.trim()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  Publicar clase
                </button>
              </form>
            </div>
          </div>
          </div>
          )}

          {cursosSubTab === 'actividades' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Create Assignment */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2">
              <ClipboardList className="h-5 w-5 text-[#0F6CBF]" aria-hidden="true" />
              <div>
                <h3 className="text-base font-bold text-slate-900">Crear nueva tarea</h3>
                <p className="text-xs text-slate-500">
                  Aparece en la pestaña Tareas del curso para que los estudiantes entreguen su respuesta
                </p>
              </div>
            </div>

            <form onSubmit={handleCreateAssignment} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Curso destino</label>
                <ModernSelect
                  ariaLabel="Curso destino para nueva tarea"
                  value={String(targetCourseId)}
                  onChange={setTargetCourseId}
                  options={courses.map((c) => ({
                    value: String(c.id),
                    label: c.titulo,
                  }))}
                  className="mt-1"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Título de la tarea
                </label>
                <input
                  type="text"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="Ej. Tarea 3: Configurar 2FA en tu correo"
                  className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Instrucciones para el estudiante
                </label>
                <textarea
                  rows={3}
                  value={taskInstructions}
                  onChange={(e) => setTaskInstructions(e.target.value)}
                  placeholder="Explica qué deben investigar o redactar..."
                  className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Fecha límite
                  </label>
                  <input
                    type="text"
                    value={taskDue}
                    onChange={(e) => setTaskDue(e.target.value)}
                    placeholder="Viernes · 23:55"
                    className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Valor (puntos)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={taskPoints}
                    onChange={(e) => setTaskPoints(e.target.value)}
                    className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingTask || !taskTitle.trim() || !taskInstructions.trim()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0F6CBF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B5699] disabled:opacity-50"
              >
                {savingTask && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Publicar tarea</span>
              </button>
            </form>
          </div>

          {/* Add Quiz Evaluation Question */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2">
              <HelpCircle className="h-5 w-5 text-[#0F6CBF]" aria-hidden="true" />
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Añadir pregunta de evaluación (Quiz)
                </h3>
                <p className="text-xs text-slate-500">
                  Agrega preguntas autocalificables a cualquier clase del curso seleccionado
                </p>
              </div>
            </div>

            <form onSubmit={handleCreateQuizQuestion} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Clase donde aparecerá la pregunta
                </label>
                <ModernSelect
                  ariaLabel="Clase donde aparecerá la pregunta"
                  value={quizLessonId}
                  onChange={setQuizLessonId}
                  options={(selectedCourse?.clases.length
                    ? selectedCourse.clases
                    : [
                        { id: 'clase-1', titulo: 'Clase 1' },
                        { id: 'clase-2', titulo: 'Clase 2' },
                        { id: 'clase-3', titulo: 'Clase 3' },
                        { id: 'clase-4', titulo: 'Clase 4' },
                        { id: 'clase-5', titulo: 'Clase 5' },
                        { id: 'clase-6', titulo: 'Clase 6' },
                      ]
                  ).map((l) => ({
                    value: l.id,
                    label: l.titulo,
                  }))}
                  className="mt-1"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Pregunta</label>
                <input
                  type="text"
                  value={quizQuestionText}
                  onChange={(e) => setQuizQuestionText(e.target.value)}
                  placeholder="Ej. ¿Qué protocolo cifra tu navegación web?"
                  className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={quizOptA}
                  onChange={(e) => setQuizOptA(e.target.value)}
                  placeholder="Opción A (ej. HTTPS)"
                  className="min-h-[40px] rounded-lg border border-slate-300 px-3 text-xs"
                />
                <input
                  type="text"
                  value={quizOptB}
                  onChange={(e) => setQuizOptB(e.target.value)}
                  placeholder="Opción B (ej. HTTP)"
                  className="min-h-[40px] rounded-lg border border-slate-300 px-3 text-xs"
                />
                <input
                  type="text"
                  value={quizOptC}
                  onChange={(e) => setQuizOptC(e.target.value)}
                  placeholder="Opción C (opcional)"
                  className="min-h-[40px] rounded-lg border border-slate-300 px-3 text-xs"
                />
                <input
                  type="text"
                  value={quizOptD}
                  onChange={(e) => setQuizOptD(e.target.value)}
                  placeholder="Opción D (opcional)"
                  className="min-h-[40px] rounded-lg border border-slate-300 px-3 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Respuesta correcta
                  </label>
                  <ModernSelect
                    ariaLabel="Respuesta correcta"
                    value={String(quizCorrect)}
                    onChange={(val) => setQuizCorrect(Number(val))}
                    options={[
                      { value: '0', label: 'Opción A' },
                      { value: '1', label: 'Opción B' },
                      { value: '2', label: 'Opción C' },
                      { value: '3', label: 'Opción D' },
                    ]}
                    className="mt-1"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Explicación al alumno
                  </label>
                  <input
                    type="text"
                    value={quizExplanation}
                    onChange={(e) => setQuizExplanation(e.target.value)}
                    placeholder="Por qué esa es la respuesta correcta"
                    className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingQuiz || !quizQuestionText.trim() || !quizOptA.trim() || !quizOptB.trim()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {savingQuiz && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Agregar pregunta al cuestionario</span>
              </button>
            </form>
          </div>
          </div>
          )}
        </div>
      )}

      {/* TAB 2: CALIFICAR TAREAS Y QUIZZES (PATRONES DE REFERENCIA + EDICIÓN DOCENTE) */}
      {section === 'entregas' && (
        <div className="space-y-5">
          {/* Sub-tabs: Tareas vs Quizzes vs Foro */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap rounded-xl border border-[#DEE2E6] bg-white p-1">
              <button
                type="button"
                onClick={() => setEntregasSubTab('tareas')}
                className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                  entregasSubTab === 'tareas'
                    ? 'bg-[#0F6CBF] text-white'
                    : 'text-[#1D2125] hover:bg-slate-100'
                }`}
              >
                Tareas entregadas ({taskSubmissions.length})
              </button>
              <button
                type="button"
                onClick={() => setEntregasSubTab('quizzes')}
                className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                  entregasSubTab === 'quizzes'
                    ? 'bg-[#0F6CBF] text-white'
                    : 'text-[#1D2125] hover:bg-slate-100'
                }`}
              >
                Quizzes evaluados ({remoteQuizSubmissions.length})
              </button>
              <button
                type="button"
                onClick={() => setEntregasSubTab('foro')}
                className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                  entregasSubTab === 'foro'
                    ? 'bg-[#075E54] text-white'
                    : 'text-[#1D2125] hover:bg-slate-100'
                }`}
              >
                Foro por parámetros ({teamScoreboard.length})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <ModernSelect
                ariaLabel="Filtrar entregas por grupo"
                size="sm"
                align="right"
                value={entregasGroupFilter}
                onChange={setEntregasGroupFilter}
                options={[
                  { value: 'todos', label: 'Todos los grupos' },
                  ...STUDENT_GROUPS.map((g) => ({ value: g, label: g })),
                ]}
                className="min-w-[165px]"
              />
              <button
                type="button"
                disabled={refreshingNotes}
                onClick={() =>
                  void handleRefreshNotes(
                    'Notas de equipos, tareas, quizzes y foro actualizadas desde el servidor.'
                  )
                }
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-xs font-bold text-[#0F6CBF] hover:bg-blue-50 disabled:opacity-60 shrink-0 whitespace-nowrap"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshingNotes ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{refreshingNotes ? 'Actualizando...' : 'Refrescar notas'}</span>
              </button>
              <button
                type="button"
                onClick={handleExportDetailedExcel}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 shrink-0 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Excel (.xls)</span>
              </button>
              <button
                type="button"
                onClick={handleExportScoreboardCsv}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 shrink-0 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>CSV</span>
              </button>
            </div>
          </div>

          {/* Summary note */}
          <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-bold text-[#0F6CBF]">
                Evaluación automática por parámetros + recalificación docente (Pregunta 4)
              </p>
              <p className="mt-0.5 text-xs text-[#1D2125]">
                Quizzes, tareas y participación en el foro se calculan automáticamente según sus parámetros del sistema, y puedes ajustar o recalificar cualquier equipo cuando lo consideres necesario.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0 font-mono text-xs tabular-nums">
              <span className="rounded-md border border-blue-200 bg-white px-2.5 py-1 text-slate-700">
                Quizzes: <strong>{gradingStats.quizzesAvg !== null ? `${gradingStats.quizzesAvg}/100` : '—'}</strong>
              </span>
              <span className="rounded-md border border-blue-200 bg-white px-2.5 py-1 text-slate-700">
                Tareas: <strong>{gradingStats.avg !== null ? `${gradingStats.avg}/100` : '—'}</strong>
              </span>
              <span className="rounded-md border border-blue-200 bg-white px-2.5 py-1 text-slate-700">
                Foro:{' '}
                <strong>
                  {gradingStats.forumAvg4 !== null
                    ? `${gradingStats.forumAvg4}/4`
                    : `${gradingStats.forumCount} ap.`}
                </strong>
              </span>
              <span className="rounded-md bg-[#0F6CBF] px-2.5 py-1 font-bold text-white tabular-nums">
                Preg. 4 prom.:{' '}
                {gradingStats.pregunta4Auto !== null
                  ? `${Math.round((gradingStats.pregunta4Auto / 100) * 200) / 10}/20 pts`
                  : '—'}
              </span>
            </div>
          </div>

          {entregasSubTab === 'tareas' && (
            <>
              {/* Quick Metrics Strip */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                  <p className="text-xs text-slate-500">Total entregas</p>
                  <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                    {gradingStats.total}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                  <p className="text-xs text-slate-500">Auto-evaluadas</p>
                  <p className="mt-1 font-mono text-xl font-bold text-[#F98012] tabular-nums">
                    {gradingStats.autoEvaluatedCount}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                  <p className="text-xs text-slate-500">Recalificadas por docente</p>
                  <p className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums">
                    {gradingStats.teacherRegradedCount}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                  <p className="text-xs text-slate-500">Promedio general</p>
                  <p className="mt-1 font-mono text-xl font-bold text-[#0F6CBF] tabular-nums">
                    {gradingStats.avg !== null ? `${gradingStats.avg}/100` : '—'}
                  </p>
                </div>
              </div>

              <div className="inline-flex flex-wrap rounded-lg bg-slate-100 p-1">
                {(
                  [
                    { id: 'todas', label: `Todas (${gradingStats.total})` },
                    {
                      id: 'autoevaluadas',
                      label: `Auto-evaluadas (${gradingStats.autoEvaluatedCount + gradingStats.pending})`,
                    },
                    {
                      id: 'recalificadas',
                      label: `Recalificadas (${gradingStats.teacherRegradedCount})`,
                    },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setGradeFilter(f.id)}
                    className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-semibold transition ${
                      gradeFilter === f.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {visibleSubmissions.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                  No hay entregas en esta categoría.
                </div>
              ) : (
                visibleSubmissions.map((sub) => {
                  const tareaLabel =
                    taskLookup.get(String(sub.tarea_id)) || `Tarea (${sub.tarea_id})`;
                  const taskObj = courses
                    .flatMap((c) => c.tareas)
                    .find((t) => String(t.id) === String(sub.tarea_id));
                  const defaultAutoEval = evaluateTaskAutoScore(
                    sub.tarea_id,
                    sub.texto,
                    taskObj?.instrucciones
                  );
                  const current = gradeInputs[sub.id] || {
                    puntos:
                      sub.puntos !== undefined
                        ? String(sub.puntos)
                        : String(defaultAutoEval.puntos),
                    retro: sub.retroalimentacion || defaultAutoEval.retroalimentacion,
                    criteria: defaultAutoEval.criterios,
                  };
                  const refPatterns = TASK_REFERENCE_PATTERNS[String(sub.tarea_id)] || [];
                  const showPatterns = Boolean(showTaskPatternsMap[sub.id]);

                  const proposeAutoTaskGrade = () => {
                    const autoEval = evaluateTaskAutoScore(
                      sub.tarea_id,
                      sub.texto,
                      taskObj?.instrucciones
                    );
                    setGradeInputs((prev) => ({
                      ...prev,
                      [sub.id]: {
                        ...current,
                        criteria: autoEval.criterios,
                        puntos: String(autoEval.puntos),
                        retro: autoEval.retroalimentacion,
                      },
                    }));
                  };

                  const tapCriterionScore = (critId: string, pts: number) => {
                    const base: Record<string, number> = {};
                    TASK_LMS_CRITERIA.forEach((c) => {
                      base[c.id] =
                        current.criteria?.[c.id] !== undefined
                          ? current.criteria[c.id]
                          : defaultAutoEval.criterios[c.id] ?? c.maxPuntos;
                    });
                    const updated = { ...base, [critId]: pts };
                    const sum = Object.values(updated).reduce((a, b) => a + b, 0);
                    setGradeInputs((prev) => ({
                      ...prev,
                      [sub.id]: {
                        ...current,
                        criteria: updated,
                        puntos: String(Math.max(0, Math.min(100, sum))),
                      },
                    }));
                  };

                  return (
                    <div
                      key={sub.id}
                      className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-slate-900">
                            <ClipboardCheck
                              className="h-4 w-4 text-[#0F6CBF]"
                              aria-hidden="true"
                            />
                            <span>{sub.estudiante_nombre}</span>
                            {sub.autoEvaluada ? (
                              <span className="rounded bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                                Auto-evaluada por parámetros
                              </span>
                            ) : (
                              <span className="rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                Recalificada por docente
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500">{tareaLabel}</p>
                        </div>
                        <div className="text-right text-xs">
                          <span
                            className={`font-semibold ${
                              sub.estado === 'Calificado' ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {sub.estado}
                          </span>
                          <p className="font-mono text-slate-500 tabular-nums">
                            {sub.fecha}
                            {sub.puntos !== undefined ? ` · Nota actual: ${sub.puntos}/100` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="rounded-lg border border-slate-200 bg-[#F8F9FA] p-3.5 text-sm leading-relaxed text-[#1D2125]">
                        {sub.texto}
                      </div>

                      {refPatterns.length > 0 && (
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-700">
                              Patrones de respuesta del sistema ({refPatterns.length} enfoques válidos)
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setShowTaskPatternsMap((prev) => ({
                                  ...prev,
                                  [sub.id]: !prev[sub.id],
                                }))
                              }
                              className="text-xs font-bold text-[#0F6CBF] hover:underline"
                            >
                              {showPatterns ? 'Ocultar patrones' : 'Ver respuestas patrón para comparar'}
                            </button>
                          </div>
                          {showPatterns && (
                            <div className="grid grid-cols-1 gap-2 pt-1 md:grid-cols-2">
                              {refPatterns.map((pat) => (
                                <div
                                  key={pat.id}
                                  className="rounded-lg border border-slate-200 bg-white p-3 space-y-1.5"
                                >
                                  <p className="text-[11px] font-bold text-[#0F6CBF]">
                                    Patrón: {pat.enfoque}
                                  </p>
                                  <p className="text-xs leading-relaxed text-slate-700">
                                    {pat.respuestaModelo}
                                  </p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {/* LMS Tap-to-Evaluate Criteria Matrix */}
                      <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold text-[#0F6CBF]">
                              1. Desglose automático por parámetros y edición docente (base 100)
                            </p>
                            <p className="text-[11px] text-slate-600">
                              El sistema evalúa los 4 criterios automáticamente ({defaultAutoEval.puntos}/100); toca cualquier nivel si deseas recalificar.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={proposeAutoTaskGrade}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#0F6CBF] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F6CBF] hover:bg-blue-50"
                          >
                            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Restaurar auto-evaluación ({defaultAutoEval.puntos}/100)</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                          {TASK_LMS_CRITERIA.map((crit) => {
                            const selectedVal = current.criteria?.[crit.id];
                            const levels = [
                              { label: 'Excelente', val: crit.maxPuntos },
                              { label: 'Bien', val: Math.round(crit.maxPuntos * 0.8) },
                              { label: 'Regular', val: Math.round(crit.maxPuntos * 0.6) },
                              { label: 'Básico', val: Math.round(crit.maxPuntos * 0.3) },
                            ];
                            return (
                              <div
                                key={crit.id}
                                className="rounded-lg border border-slate-200 bg-white p-3 space-y-2"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-bold text-slate-900">
                                    {crit.label}
                                  </span>
                                  <span className="font-mono text-xs font-bold text-[#0F6CBF] tabular-nums">
                                    {selectedVal !== undefined ? selectedVal : '—'}/{crit.maxPuntos}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-500">{crit.detail}</p>
                                <div className="grid grid-cols-4 gap-1.5">
                                  {levels.map((lv) => {
                                    const active = selectedVal === lv.val;
                                    return (
                                      <button
                                        key={lv.label}
                                        type="button"
                                        onClick={() => tapCriterionScore(crit.id, lv.val)}
                                        className={`min-h-[34px] rounded-md border px-1.5 py-1 text-[11px] font-semibold transition tabular-nums ${
                                          active
                                            ? 'border-[#0F6CBF] bg-[#0F6CBF] text-white'
                                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                                        }`}
                                      >
                                        {lv.label} ({lv.val})
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Quick Score Presets */}
                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-slate-700">
                          2. Ajuste rápido o edición manual del profesor (0–100):
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {SCORE_PRESETS.map((preset) => {
                            const isSelected = Number(current.puntos) === preset.value;
                            return (
                              <button
                                key={preset.value}
                                type="button"
                                onClick={() =>
                                  setGradeInputs((prev) => ({
                                    ...prev,
                                    [sub.id]: { ...current, puntos: String(preset.value) },
                                  }))
                                }
                                className={`min-h-[36px] rounded-lg border px-3 py-1 text-xs font-semibold transition tabular-nums ${
                                  isSelected
                                    ? 'border-[#0F6CBF] bg-[#0F6CBF] text-white'
                                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                {preset.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Quick Feedback Chips */}
                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-slate-700">
                          3. Retroalimentación rápida (opcional):
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {FEEDBACK_CHIPS.map((chip) => (
                            <button
                              key={chip}
                              type="button"
                              onClick={() =>
                                setGradeInputs((prev) => ({
                                  ...prev,
                                  [sub.id]: { ...current, retro: chip },
                                }))
                              }
                              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left text-xs text-slate-700 hover:border-slate-300 hover:bg-slate-100"
                            >
                              + {chip}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={current.puntos}
                          onChange={(e) =>
                            setGradeInputs((prev) => ({
                              ...prev,
                              [sub.id]: { ...current, puntos: e.target.value },
                            }))
                          }
                          aria-label="Puntos sobre 100"
                          className="w-24 min-h-[42px] rounded-lg border border-slate-300 px-3 font-mono text-sm font-bold tabular-nums"
                        />
                        <input
                          type="text"
                          value={current.retro}
                          onChange={(e) =>
                            setGradeInputs((prev) => ({
                              ...prev,
                              [sub.id]: { ...current, retro: e.target.value },
                            }))
                          }
                          placeholder="Comentario personalizado para el estudiante..."
                          className="flex-1 min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            clearFeedback();
                            const pts = Math.max(0, Math.min(100, Number(current.puntos) || 0));
                            onGradeSubmission(sub.id, pts, current.retro);
                            const sync = await tryExtendedAction({
                              accion: 'calificarEntrega',
                              rol: user.rol,
                              token: user.token,
                              entregaId: sub.id,
                              puntos: pts,
                              retroalimentacion: current.retro,
                            });
                            if (sync.synced) {
                              setStatusMsg(
                                `Calificación (${pts}/100) guardada en el servidor para ${sub.estudiante_nombre}.`
                              );
                            } else if (sync.data?.error) {
                              setErrorMsg(String(sync.data.error));
                            } else {
                              setStatusMsg(
                                `Calificación (${pts}/100) guardada localmente para ${sub.estudiante_nombre}.`
                              );
                            }
                          }}
                          className="min-h-[42px] rounded-lg bg-[#0F6CBF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B5699] whitespace-nowrap"
                        >
                          {sub.estado === 'Calificado'
                            ? `Recalificar (${current.puntos || 0}/100)`
                            : `Guardar nota (${current.puntos || 0}/100)`}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </>
          )}

          {entregasSubTab === 'quizzes' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs leading-relaxed text-[#1D2125]">
                <strong className="text-[#0F6CBF]">Moderación LMS de Cuestionarios por Equipo:</strong> Aquí aparecen todos los cuestionarios resueltos por cada equipo desde sus teléfonos (y los de prueba local). Puedes moderar pregunta por pregunta o ajustar la nota y guardarla de forma permanente en el servidor.
              </div>

              {(() => {
                const filteredRemoteQuizzes = remoteQuizSubmissions.filter(
                  (q) =>
                    entregasGroupFilter === 'todos' ||
                    q.studentLabel
                      .replace(/\s+/g, '')
                      .toLowerCase()
                      .includes(entregasGroupFilter.replace(/\s+/g, '').toLowerCase())
                );
                const myLabelLower = `${user.grupo || ''} ${user.equipo || ''}`
                  .replace(/\s+/g, '')
                  .toLowerCase();
                const localUniqueEntries = Object.entries(quizAttempts)
                  .filter(([lessonId]) => {
                    if (
                      entregasGroupFilter !== 'todos' &&
                      !(user.grupo || '')
                        .replace(/\s+/g, '')
                        .toLowerCase()
                        .includes(entregasGroupFilter.replace(/\s+/g, '').toLowerCase())
                    ) {
                      return false;
                    }
                    return !filteredRemoteQuizzes.some(
                      (rq) =>
                        rq.lessonId === lessonId &&
                        rq.studentLabel.replace(/\s+/g, '').toLowerCase() === myLabelLower
                    );
                  })
                  .map(([lessonId, attempt]) => ({
                    editKey: `local::${lessonId}`,
                    lessonId,
                    attempt,
                  }));

                const combinedQuizEntries: Array<{
                  editKey: string;
                  lessonId: string;
                  attempt: QuizAttempt;
                  studentLabel?: string;
                  submissionId?: string;
                  responsable?: string;
                }> = [
                  ...filteredRemoteQuizzes.map((rq) => ({
                    editKey: rq.key,
                    lessonId: rq.lessonId,
                    attempt: rq.attempt,
                    studentLabel: rq.studentLabel,
                    submissionId: rq.submissionId,
                    responsable: rq.responsable,
                  })),
                  ...localUniqueEntries,
                ];

                if (combinedQuizEntries.length === 0) {
                  return (
                    <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                      Aún no hay cuestionarios completados en este filtro. Cuando un equipo resuelva un quiz desde su teléfono, aparecerá aquí al instante.
                    </div>
                  );
                }

                return combinedQuizEntries.map(
                  ({ editKey, lessonId, attempt, studentLabel, submissionId, responsable }) => {
                    const matchedLesson = courses
                      .flatMap((c) => c.clases)
                      .find((l) => l.id === lessonId);
                    const questions = matchedLesson?.quiz || [];
                    const savedEdit = quizGradeEdits[editKey];

                    const initialScores: Record<string, number> = {};
                    questions.forEach((q) => {
                      if (attempt.questionScores?.[q.id] !== undefined) {
                        initialScores[q.id] = attempt.questionScores[q.id];
                      } else {
                        initialScores[q.id] = attempt.answers[q.id] === q.correcta ? 100 : 0;
                      }
                    });

                    const eff = attempt.effectiveScore ?? attempt.score;
                    const autoPct =
                      attempt.total > 0 ? Math.round((eff / attempt.total) * 100) : 0;
                    const currentScores = savedEdit?.questionScores || initialScores;
                    const currentTotalStr =
                      savedEdit?.totalOverride ??
                      String(attempt.teacherScore !== undefined ? attempt.teacherScore : autoPct);
                    const currentFeedback =
                      savedEdit?.feedback ?? (attempt.teacherFeedback || '');

                    const tapQuestionScore = (qId: string, val: number) => {
                      const updatedScores = { ...currentScores, [qId]: val };
                      const total = questions.length
                        ? Math.round(
                            questions.reduce((acc, q) => acc + (updatedScores[q.id] ?? 0), 0) /
                              questions.length
                          )
                        : autoPct;
                      setQuizGradeEdits((prev) => ({
                        ...prev,
                        [editKey]: {
                          questionScores: updatedScores,
                          totalOverride: String(total),
                          feedback: currentFeedback,
                        },
                      }));
                    };

                    return (
                      <div
                        key={editKey}
                        className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              {studentLabel ? (
                                <span className="rounded-md bg-blue-50 border border-blue-200 px-2 py-0.5 text-[11px] font-bold text-[#0F6CBF]">
                                  {studentLabel}
                                </span>
                              ) : (
                                <span className="rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                                  Prueba local en este dispositivo
                                </span>
                              )}
                              {responsable && (
                                <span className="text-[11px] text-slate-500">
                                  ({responsable})
                                </span>
                              )}
                            </div>
                            <h3 className="mt-1 text-sm font-bold text-[#1D2125]">
                              {matchedLesson?.titulo || `Cuestionario (${lessonId})`}
                            </h3>
                            <p className="mt-0.5 text-xs text-slate-500">
                              Nota sistema: <strong>{autoPct}/100</strong> ({eff}/{attempt.total} pts
                              {attempt.penalizedPoints ? ` · penalización -${attempt.penalizedPoints} pts` : ''}) · Intento {attempt.attemptNumber ?? 1}/2 · {attempt.fecha}
                            </p>
                          </div>
                          <span
                            className={`rounded-md px-2.5 py-1 font-mono text-xs font-bold tabular-nums ${
                              attempt.gradedByTeacher
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-blue-50 text-[#0F6CBF] border border-blue-200'
                            }`}
                          >
                            {attempt.gradedByTeacher
                              ? `Moderado por docente: ${attempt.teacherScore ?? autoPct}/100`
                              : `Nota sistema: ${autoPct}/100`}
                          </span>
                        </div>

                        {questions.length > 0 && (
                          <div className="space-y-2.5">
                            {questions.map((q, idx) => {
                              const chosenIdx = attempt.answers[q.id];
                              const qPts =
                                currentScores[q.id] ?? (chosenIdx === q.correcta ? 100 : 0);
                              const isAutoRight = chosenIdx === q.correcta;
                              const isTimedOut = attempt.timedOutQuestionIds?.includes(q.id);
                              return (
                                <div
                                  key={q.id}
                                  className="rounded-lg border border-slate-200 bg-[#F8F9FA] p-3.5 space-y-2"
                                >
                                  <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <p className="text-xs font-semibold text-[#1D2125]">
                                        {idx + 1}. {q.pregunta}
                                      </p>
                                      {isTimedOut && (
                                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                          Tiempo agotado (-1 pt)
                                        </span>
                                      )}
                                    </div>
                                    <span
                                      className={`font-mono text-xs font-bold tabular-nums shrink-0 ${
                                        qPts >= 100
                                          ? 'text-emerald-700'
                                          : qPts >= 50
                                          ? 'text-[#F98012]'
                                          : 'text-red-700'
                                      }`}
                                    >
                                      {qPts}%
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-slate-600">
                                    Respuesta marcada:{' '}
                                    <strong
                                      className={isAutoRight ? 'text-emerald-700' : 'text-red-700'}
                                    >
                                      {chosenIdx !== undefined
                                        ? q.opciones[chosenIdx]
                                        : 'Sin responder'}
                                    </strong>
                                    {!isAutoRight && (
                                      <>
                                        {' '}
                                        · Clave correcta:{' '}
                                        <strong className="text-emerald-700">
                                          {q.opciones[q.correcta]}
                                        </strong>
                                      </>
                                    )}
                                  </p>
                                  <div className="flex flex-wrap gap-1.5">
                                    {[
                                      { label: 'Correcta (100%)', val: 100 },
                                      { label: 'Parcial (50%)', val: 50 },
                                      { label: 'Incorrecta (0%)', val: 0 },
                                    ].map((opt) => (
                                      <button
                                        key={opt.val}
                                        type="button"
                                        onClick={() => tapQuestionScore(q.id, opt.val)}
                                        className={`min-h-[32px] rounded-md border px-2.5 py-1 text-[11px] font-semibold transition ${
                                          qPts === opt.val
                                            ? 'border-[#0F6CBF] bg-[#0F6CBF] text-white'
                                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                                        }`}
                                      >
                                        {opt.label}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={currentTotalStr}
                            onChange={(e) =>
                              setQuizGradeEdits((prev) => ({
                                ...prev,
                                [editKey]: {
                                  questionScores: currentScores,
                                  totalOverride: e.target.value,
                                  feedback: currentFeedback,
                                },
                              }))
                            }
                            aria-label="Nota final del cuestionario (0 a 100)"
                            className="w-24 min-h-[42px] rounded-lg border border-slate-300 px-3 font-mono text-sm font-bold tabular-nums"
                          />
                          <input
                            type="text"
                            value={currentFeedback}
                            onChange={(e) =>
                              setQuizGradeEdits((prev) => ({
                                ...prev,
                                [editKey]: {
                                  questionScores: currentScores,
                                  totalOverride: currentTotalStr,
                                  feedback: e.target.value,
                                },
                              }))
                            }
                            placeholder="Observación del profesor para este cuestionario..."
                            className="flex-1 min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              clearFeedback();
                              const finalScore = Math.max(
                                0,
                                Math.min(100, Math.round(Number(currentTotalStr) || 0))
                              );
                              if (submissionId) {
                                onGradeSubmission(
                                  submissionId,
                                  finalScore,
                                  currentFeedback,
                                  currentScores
                                );
                                const sync = await tryExtendedAction({
                                  accion: 'calificarEntrega',
                                  rol: user.rol,
                                  token: user.token,
                                  entregaId: submissionId,
                                  puntos: finalScore,
                                  retroalimentacion: currentFeedback,
                                  questionScores: currentScores,
                                });
                                setStatusMsg(
                                  sync.synced
                                    ? `Nota del cuestionario (${finalScore}/100) y desglose por pregunta guardados en el servidor para ${studentLabel}.`
                                    : `Nota del cuestionario (${finalScore}/100) guardada localmente.`
                                );
                              } else {
                                onModerateQuizAttempt(
                                  lessonId,
                                  finalScore,
                                  currentFeedback,
                                  currentScores
                                );
                                setStatusMsg(
                                  `Nota del cuestionario actualizada a ${finalScore}/100.`
                                );
                              }
                            }}
                            className="min-h-[42px] rounded-lg bg-[#0F6CBF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B5699] whitespace-nowrap"
                          >
                            Aplicar nota ({currentTotalStr || 0}/100)
                          </button>
                        </div>
                      </div>
                    );
                  }
                );
              })()}
            </div>
          )}

          {entregasSubTab === 'foro' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs leading-relaxed text-[#1D2125]">
                <strong className="text-[#075E54]">Evaluación del Foro por Parámetros (máx. 4 pts de la Pregunta 4):</strong> Cada equipo recibe una valoración automática según su constancia, argumentación técnica, interacción en hilos/estados y ejemplos reales. Puedes revisar sus mensajes del chat y recalificar manualmente cualquier parámetro o nota final.
              </div>

              {teamScoreboard.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                  Aún no hay equipos registrados o con participaciones en este filtro.
                </div>
              ) : (
                [...teamScoreboard]
                  .sort((a, b) => b.teamForumPosts.length - a.teamForumPosts.length)
                  .map((team) => {
                    const autoForumEval = evaluateForumTeamScore(
                      team.teamForumPosts,
                      undefined,
                      forumPosts
                    );
                    const savedOverride = team.forumOverride;
                    const parsedOverrideCriterios = (() => {
                      if (!savedOverride?.texto?.startsWith('FORO_GRADE_V1:')) return undefined;
                      try {
                        const parsed = JSON.parse(savedOverride.texto.slice('FORO_GRADE_V1:'.length));
                        return parsed?.criterios as Record<string, number> | undefined;
                      } catch {
                        return undefined;
                      }
                    })();
                    const savedEdit = forumGradeEdits[team.key];
                    const currentCriteria: Record<string, number> =
                      savedEdit?.criteria ||
                      parsedOverrideCriterios || {
                        participacion: autoForumEval.criterios.participacion,
                        argumentacion: autoForumEval.criterios.argumentacion,
                        interaccion: autoForumEval.criterios.interaccion,
                        ejemplos: autoForumEval.criterios.ejemplos,
                      };
                    const currentPuntosStr =
                      savedEdit?.puntos ??
                      String(
                        savedOverride?.puntos !== undefined
                          ? savedOverride.puntos
                          : autoForumEval.puntos100
                      );
                    const currentPuntosNum = Math.max(
                      0,
                      Math.min(100, Math.round(Number(currentPuntosStr) || 0))
                    );
                    const currentPtsBase4 = Math.round(((currentPuntosNum / 100) * 4) * 10) / 10;
                    const currentRetro =
                      savedEdit?.retro ??
                      (savedOverride?.retroalimentacion || autoForumEval.resumen);
                    const isSavingThis = savingForumTeamKey === team.key;

                    const tapForumCriterion = (critId: string, val: number) => {
                      const nextCriteria = { ...currentCriteria, [critId]: val };
                      const nextTotal = Math.max(
                        0,
                        Math.min(
                          100,
                          Object.values(nextCriteria).reduce((acc, n) => acc + Number(n || 0), 0)
                        )
                      );
                      setForumGradeEdits((prev) => ({
                        ...prev,
                        [team.key]: {
                          criteria: nextCriteria,
                          puntos: String(nextTotal),
                          retro: currentRetro,
                        },
                      }));
                    };

                    return (
                      <div
                        key={team.key}
                        className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-md bg-[#075E54] px-2 py-0.5 text-[11px] font-bold text-white">
                                {team.grupo} · {team.equipo}
                              </span>
                              {team.responsable && (
                                <span className="text-xs font-medium text-slate-600">
                                  Jefe: {team.responsable}
                                </span>
                              )}
                              {team.foroCalificadoPorDocente ? (
                                <span className="rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                  Recalificado por docente
                                </span>
                              ) : (
                                <span className="rounded bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                                  Auto-evaluado por parámetros
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-xs text-slate-500">
                              {team.teamForumPosts.length} mensaje(s) registrados en hilos del foro · Auto-evaluación sistema:{' '}
                              <strong>
                                {autoForumEval.puntosBase4}/4 pts ({autoForumEval.puntos100}%)
                              </strong>
                            </p>
                          </div>
                          <div className="text-right font-mono tabular-nums">
                            <span className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-bold text-[#075E54]">
                              {team.foroPts4}/4 pts ({Math.round((team.foroPts4 / 4) * 100)}%)
                            </span>
                          </div>
                        </div>

                        {/* Recent team forum messages */}
                        {team.teamForumPosts.length === 0 ? (
                          <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-500">
                            Este equipo aún no ha enviado mensajes al chat del foro.
                          </div>
                        ) : (
                          <div className="rounded-xl border border-slate-200 bg-[#EFEAE2] p-3 space-y-2 max-h-60 overflow-y-auto">
                            {team.teamForumPosts.map((fp) => {
                              const cleanMsg = String(fp.mensaje || '')
                                .replace(/^\[\[reply:[^\]]+\]\]\s*/i, '')
                                .trim();
                              return (
                                <div
                                  key={fp.id}
                                  className="rounded-lg bg-white px-3 py-2 shadow-2xs space-y-1"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                    <span className="font-bold text-[#075E54]">{fp.titulo || 'Debate del foro'}</span>
                                    <span className="font-mono text-slate-400">
                                      {fp.fecha}
                                      {fp.parentId ? ' · En hilo' : ''}
                                      {fp.estado ? ` · ${fp.estado}` : ''}
                                    </span>
                                  </div>
                                  <p className="text-xs leading-relaxed text-[#111B21]">
                                    {cleanMsg}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* 4-Parameter Matrix */}
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="text-xs font-bold text-[#075E54]">
                                1. Parámetros de evaluación del foro (base 100 → 4.0 pts en Pregunta 4)
                              </p>
                              <p className="text-[11px] text-slate-600">
                                Equivalencia actual: <strong>{currentPtsBase4}/4.0 pts</strong> ({currentPuntosNum}/100).
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setForumGradeEdits((prev) => ({
                                  ...prev,
                                  [team.key]: {
                                    criteria: {
                                      participacion: autoForumEval.criterios.participacion,
                                      argumentacion: autoForumEval.criterios.argumentacion,
                                      interaccion: autoForumEval.criterios.interaccion,
                                      ejemplos: autoForumEval.criterios.ejemplos,
                                    },
                                    puntos: String(autoForumEval.puntos100),
                                    retro: autoForumEval.resumen,
                                  },
                                }))
                              }
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#075E54] bg-white px-3 py-1 text-xs font-semibold text-[#075E54] hover:bg-emerald-50"
                            >
                              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Recalcular automático ({autoForumEval.puntosBase4}/4)</span>
                            </button>
                          </div>

                          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                            {FORUM_LMS_CRITERIA.map((crit) => {
                              const selectedVal = currentCriteria[crit.id];
                              const levels = [
                                { label: 'Excelente', val: crit.maxPuntos },
                                { label: 'Bien', val: Math.round(crit.maxPuntos * 0.8) },
                                { label: 'Regular', val: Math.round(crit.maxPuntos * 0.6) },
                                { label: 'Básico', val: Math.round(crit.maxPuntos * 0.3) },
                                { label: '0', val: 0 },
                              ];
                              return (
                                <div
                                  key={crit.id}
                                  className="rounded-lg border border-slate-200 bg-white p-3 space-y-2"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-bold text-slate-900">
                                      {crit.label}
                                    </span>
                                    <span className="font-mono text-xs font-bold text-[#075E54] tabular-nums">
                                      {selectedVal ?? 0}/{crit.maxPuntos}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-slate-500">{crit.detail}</p>
                                  <div className="grid grid-cols-5 gap-1">
                                    {levels.map((lv) => {
                                      const active = selectedVal === lv.val;
                                      return (
                                        <button
                                          key={lv.label}
                                          type="button"
                                          onClick={() => tapForumCriterion(crit.id, lv.val)}
                                          className={`min-h-[32px] rounded-md border px-1 py-1 text-[10px] font-semibold transition tabular-nums ${
                                            active
                                              ? 'border-[#075E54] bg-[#075E54] text-white'
                                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                                          }`}
                                        >
                                          {lv.label} ({lv.val})
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                          <div className="flex items-center gap-2 shrink-0">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={currentPuntosStr}
                              onChange={(e) =>
                                setForumGradeEdits((prev) => ({
                                  ...prev,
                                  [team.key]: {
                                    criteria: currentCriteria,
                                    puntos: e.target.value,
                                    retro: currentRetro,
                                  },
                                }))
                              }
                              aria-label="Nota porcentual del foro (0 a 100)"
                              className="w-20 min-h-[42px] rounded-lg border border-slate-300 px-2.5 font-mono text-sm font-bold tabular-nums"
                            />
                            <span className="font-mono text-xs font-bold text-[#075E54] whitespace-nowrap">
                              = {currentPtsBase4}/4 pts
                            </span>
                          </div>
                          <input
                            type="text"
                            value={currentRetro}
                            onChange={(e) =>
                              setForumGradeEdits((prev) => ({
                                ...prev,
                                [team.key]: {
                                  criteria: currentCriteria,
                                  puntos: currentPuntosStr,
                                  retro: e.target.value,
                                },
                              }))
                            }
                            placeholder="Retroalimentación docente sobre la participación en el foro..."
                            className="flex-1 min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm"
                          />
                          <button
                            type="button"
                            disabled={isSavingThis}
                            onClick={async () => {
                              clearFeedback();
                              setSavingForumTeamKey(team.key);
                              const criteriosPayload = {
                                participacion: currentCriteria.participacion ?? 0,
                                argumentacion: currentCriteria.argumentacion ?? 0,
                                interaccion: currentCriteria.interaccion ?? 0,
                                ejemplos: currentCriteria.ejemplos ?? 0,
                              };
                              const sync = await tryExtendedAction({
                                accion: 'calificarForo',
                                rol: user.rol,
                                token: user.token,
                                grupo: team.grupo,
                                equipo: team.equipo,
                                puntos: currentPuntosNum,
                                retroalimentacion: currentRetro,
                                criterios: criteriosPayload,
                                postsCount: team.teamForumPosts.length,
                              });
                              onGradeForumTeam?.({
                                grupo: team.grupo,
                                equipo: team.equipo,
                                puntos: currentPuntosNum,
                                retroalimentacion: currentRetro,
                                criterios: criteriosPayload,
                                postsCount: team.teamForumPosts.length,
                                id:
                                  typeof sync.data?.id === 'string'
                                    ? sync.data.id
                                    : undefined,
                              });
                              setSavingForumTeamKey(null);
                              if (sync.synced) {
                                setStatusMsg(
                                  `Nota del foro (${currentPtsBase4}/4 pts · ${currentPuntosNum}%) guardada en el servidor para ${team.grupo} · ${team.equipo}.`
                                );
                              } else if (sync.data?.error) {
                                setErrorMsg(String(sync.data.error));
                              } else {
                                setStatusMsg(
                                  `Nota del foro (${currentPtsBase4}/4 pts) guardada localmente para ${team.grupo} · ${team.equipo}.`
                                );
                              }
                            }}
                            className="min-h-[42px] rounded-lg bg-[#075E54] px-4 py-2 text-xs font-semibold text-white hover:bg-[#054a42] disabled:opacity-60 whitespace-nowrap"
                          >
                            {isSavingThis
                              ? 'Guardando...'
                              : `Guardar / Recalificar Foro (${currentPtsBase4}/4)`}
                          </button>
                        </div>
                      </div>
                    );
                  })
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: PROYECTOS FINALES (CLAVE 40 TEORÍA + 60 PRÁCTICA) */}
      {section === 'proyectos' && (
        <div className="space-y-5">
          {/* Control de Subidas y Privacidad */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                {draftAbierta ? (
                  <Unlock className="mt-0.5 h-5 w-5 text-emerald-700 shrink-0" aria-hidden="true" />
                ) : (
                  <Lock className="mt-0.5 h-5 w-5 text-red-600 shrink-0" aria-hidden="true" />
                )}
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Control de subidas, fecha límite y limpieza
                  </h3>
                  <p className="text-xs text-slate-500">
                    Tú decides cuándo permitir o cerrar la recepción de archivos. Solo tú ves los enlaces en Drive; los alumnos quedan bloqueados al cerrarse o vencer la fecha.
                  </p>
                </div>
              </div>

              <div className="inline-flex rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setDraftAbierta(true)}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition ${
                    draftAbierta
                      ? 'bg-white text-emerald-800 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Subidas abiertas</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDraftAbierta(false)}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition ${
                    !draftAbierta
                      ? 'bg-white text-red-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Subidas cerradas</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end">
              <div className="sm:col-span-5">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <CalendarClock className="h-3.5 w-3.5 text-[#0F6CBF]" aria-hidden="true" />
                  <span>Fecha y hora límite automática (opcional)</span>
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    type="datetime-local"
                    value={draftFechaLocal}
                    onChange={(e) => setDraftFechaLocal(e.target.value)}
                    className="flex-1 min-h-[40px] rounded-lg border border-slate-300 px-3 text-xs font-mono text-slate-800"
                  />
                  {draftFechaLocal && (
                    <button
                      type="button"
                      onClick={() => setDraftFechaLocal('')}
                      className="min-h-[40px] rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Quitar
                    </button>
                  )}
                </div>
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-slate-700">
                  Límite por grupo
                </label>
                <ModernSelect
                  ariaLabel="Límite por grupo"
                  size="sm"
                  value={String(draftMaxPorGrupo)}
                  onChange={(val) => setDraftMaxPorGrupo(Number(val))}
                  options={[
                    { value: '5', label: 'Máx. 5 equipos/grupo' },
                    { value: '6', label: 'Máx. 6 equipos/grupo' },
                    { value: '8', label: 'Máx. 8 equipos/grupo (Recomendado)' },
                    { value: '10', label: 'Máx. 10 equipos/grupo' },
                    { value: '0', label: 'Sin límite por grupo' },
                  ]}
                  className="mt-1"
                />
              </div>

              <div className="sm:col-span-4 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={savingUploadCfg}
                  onClick={async () => {
                    clearFeedback();
                    setSavingUploadCfg(true);
                    const nextCfg: UploadControlConfig = {
                      abierta: draftAbierta,
                      fechaLimite: datetimeLocalToIso(draftFechaLocal),
                      maxPorGrupo: draftMaxPorGrupo,
                      gruposCerrados: draftGruposCerrados,
                    };
                    onSaveUploadConfig(nextCfg);
                    try {
                      const res = await saveUploadConfigInSheets({
                        rol: user.rol,
                        token: user.token,
                        abierta: nextCfg.abierta,
                        fechaLimite: nextCfg.fechaLimite,
                        maxPorGrupo: nextCfg.maxPorGrupo,
                        gruposCerrados: nextCfg.gruposCerrados,
                      });
                      if (res.ok) {
                        setStatusMsg(
                          nextCfg.abierta
                            ? 'Reglas de subida y límites por grupo guardados en el servidor.'
                            : 'Subida de proyectos CERRADA para todos los grupos.'
                        );
                      } else {
                        setErrorMsg(
                          res.error ||
                            'Guardado localmente. Comprueba la conexión para aplicarlo en el servidor.'
                        );
                      }
                    } catch {
                      setStatusMsg('Control de subidas actualizado en este dispositivo.');
                    } finally {
                      setSavingUploadCfg(false);
                    }
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#0F6CBF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B5699] disabled:opacity-50"
                >
                  {savingUploadCfg && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Guardar control</span>
                </button>

                {finalProjects.length > 0 && !confirmClearAll && (
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(true)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Limpiar todas las entregas</span>
                  </button>
                )}

                {confirmClearAll && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={clearingAll}
                      onClick={async () => {
                        clearFeedback();
                        setClearingAll(true);
                        try {
                          const res = await clearAllFinalProjectsInSheets({
                            rol: user.rol,
                            token: user.token,
                          });
                          onClearAllFinalProjects();
                          setConfirmClearAll(false);
                          if (res.ok) {
                            setStatusMsg(
                              'Todas las entregas de proyectos finales fueron eliminadas del servidor.'
                            );
                          } else {
                            setStatusMsg('Lista limpiada localmente.');
                          }
                        } catch {
                          onClearAllFinalProjects();
                          setConfirmClearAll(false);
                          setStatusMsg('Lista limpiada en este dispositivo.');
                        } finally {
                          setClearingAll(false);
                        }
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700"
                    >
                      {clearingAll && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <span>Confirmar limpieza total</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(false)}
                      className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Cancelar
                    </button>
                  </div>
                )}

                {!confirmFinalClose ? (
                  <button
                    type="button"
                    onClick={() => setConfirmFinalClose(true)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Cerrar Evaluación Final</span>
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={closingFinal}
                      onClick={async () => {
                        clearFeedback();
                        setClosingFinal(true);
                        const lockedCfg: UploadControlConfig = {
                          abierta: false,
                          fechaLimite: datetimeLocalToIso(draftFechaLocal),
                          maxPorGrupo: draftMaxPorGrupo,
                          gruposCerrados: [...STUDENT_GROUPS],
                        };
                        setDraftAbierta(false);
                        setDraftGruposCerrados([...STUDENT_GROUPS]);
                        onSaveUploadConfig(lockedCfg);
                        try {
                          const res = await saveUploadConfigInSheets({
                            rol: user.rol,
                            token: user.token,
                            abierta: lockedCfg.abierta,
                            fechaLimite: lockedCfg.fechaLimite,
                            maxPorGrupo: lockedCfg.maxPorGrupo,
                            gruposCerrados: lockedCfg.gruposCerrados,
                          });
                          setConfirmFinalClose(false);
                          setStatusMsg(
                            res.ok
                              ? 'Evaluación Final CERRADA en el servidor: todos los grupos quedaron bloqueados para nuevas subidas.'
                              : 'Evaluación Final cerrada en la vista local.'
                          );
                        } catch {
                          setConfirmFinalClose(false);
                          setStatusMsg('Evaluación Final cerrada en este dispositivo.');
                        } finally {
                          setClosingFinal(false);
                        }
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      {closingFinal && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <span>Confirmar cierre total</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmFinalClose(false)}
                      className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Cancelar
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Per-group lock toggle chips */}
            <div className="border-t border-slate-100 pt-3">
              <p className="text-xs font-semibold text-slate-700">
                Trancar o abrir subida por grupo específico (luego pulsa Guardar control):
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {STUDENT_GROUPS.map((g) => {
                  const countInGroup = finalProjects.filter(
                    (p) =>
                      p.grupo.replace(/\s+/g, '').toLowerCase() ===
                      g.replace(/\s+/g, '').toLowerCase()
                  ).length;
                  const isLocked = draftGruposCerrados.some(
                    (x) =>
                      x.replace(/\s+/g, '').toLowerCase() ===
                      g.replace(/\s+/g, '').toLowerCase()
                  );
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() =>
                        setDraftGruposCerrados((prev) =>
                          isLocked
                            ? prev.filter(
                                (x) =>
                                  x.replace(/\s+/g, '').toLowerCase() !==
                                  g.replace(/\s+/g, '').toLowerCase()
                              )
                            : [...prev, g]
                        )
                      }
                      className={`flex min-h-[40px] items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                        isLocked
                          ? 'border-red-300 bg-red-50 text-red-800'
                          : 'border-emerald-200 bg-emerald-50/70 text-emerald-900 hover:bg-emerald-100/60'
                      }`}
                    >
                      <span className="tabular-nums">
                        {g} ({countInGroup}
                        {draftMaxPorGrupo > 0 ? `/${draftMaxPorGrupo}` : ''})
                      </span>
                      <span className="inline-flex items-center gap-1">
                        {isLocked ? (
                          <>
                            <Lock className="h-3 w-3" aria-hidden="true" />
                            <span>Trancado</span>
                          </>
                        ) : (
                          <>
                            <Unlock className="h-3 w-3" aria-hidden="true" />
                            <span>Abierto</span>
                          </>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <p className="text-xs text-slate-500">Equipos recibidos</p>
              <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                {projectStats.total}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <p className="text-xs text-slate-500">Por calificar</p>
              <p className="mt-1 font-mono text-xl font-bold text-amber-600 tabular-nums">
                {projectStats.pending}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <p className="text-xs text-slate-500">Calificados</p>
              <p className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums">
                {projectStats.gradedCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <p className="text-xs text-slate-500">Promedio general</p>
              <p className="mt-1 font-mono text-xl font-bold text-[#0F6CBF] tabular-nums">
                {projectStats.avg !== null ? `${projectStats.avg}/100` : '—'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap rounded-lg bg-slate-100 p-1">
              {(['todos', ...STUDENT_GROUPS] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setProjectGroupFilter(g)}
                  className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-semibold transition ${
                    projectGroupFilter === g
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {g === 'todos' ? 'Todos los grupos' : g}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowReferencePattern((cur) => !cur)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition shrink-0 ${
                  showReferencePattern
                    ? 'border-[#0F6CBF] bg-[#0F6CBF] text-white'
                    : 'border-blue-200 bg-blue-50 text-[#0F6CBF] hover:bg-blue-100'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{showReferencePattern ? 'Ocultar patrón de referencia' : 'Ver patrón de referencia'}</span>
              </button>

              <button
                type="button"
                disabled={refreshingNotes}
                onClick={() =>
                  void handleRefreshNotes(
                    'Proyectos finales y notas actualizados desde el servidor.'
                  )
                }
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-xs font-bold text-[#0F6CBF] hover:bg-blue-50 disabled:opacity-60 shrink-0 whitespace-nowrap"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshingNotes ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{refreshingNotes ? 'Actualizando...' : 'Refrescar notas'}</span>
              </button>
            </div>
          </div>

          {showReferencePattern && (
            <div className="rounded-2xl border border-blue-200 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-[#0F6CBF]">
                    Archivo Patrón Interno de Referencia (100 puntos → Base 40)
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Modelo completo contra el cual la app compara cada entrega. Portada sin estética (hoja blanca por defecto) descuenta <strong>-3 puntos</strong>; lo demás (escuela, título, grupo e integrantes) es obligatorio.
                  </p>
                </div>
                <span className="rounded-md bg-blue-50 border border-blue-200 px-2.5 py-1 font-mono text-xs font-bold text-[#0F6CBF] tabular-nums">
                  100 pts → 40 pts
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {PROJECT_REFERENCE_PATTERN.map((pat) => (
                  <div
                    key={pat.id}
                    className="rounded-xl border border-slate-200 bg-[#F8F9FA] p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900">{pat.titulo}</p>
                      <span className="font-mono text-xs font-bold text-[#0F6CBF] tabular-nums shrink-0">
                        {pat.maxPuntos} pts
                      </span>
                    </div>
                    <ul className="space-y-1 text-[11px] text-slate-700 list-disc pl-4">
                      {pat.obligatorio.map((req) => (
                        <li key={req}>{req}</li>
                      ))}
                    </ul>
                    <p className="rounded-md border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 text-[11px] text-amber-950">
                      <strong>Penaliza si:</strong> {pat.alertaSuperficial}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {visibleFinalProjects.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Aún no hay proyectos finales subidos en este filtro.
            </div>
          ) : (
            <>
              {/* Tabla pequeña resumen superior lista para recalificar o enviar al grupo/equipo */}
              <div className="rounded-2xl border border-blue-200 bg-white p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#0F6CBF]">
                      Tabla resumen de notas · Lista para recalificar o enviar al grupo y equipo
                    </h3>
                    <p className="text-[11px] text-slate-600">
                      Cada entrega inicia en <strong>0</strong> en los apartados del documento hasta analizarla o calificarla (solo suma lo real de <strong>Preg. 4</strong>). Ajusta el oral si deseas y pulsa <strong>Enviar</strong> o <strong>Recalificar</strong>.
                    </p>
                  </div>
                  <span className="rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 font-mono text-xs font-bold text-[#0F6CBF] tabular-nums">
                    {visibleFinalProjects.length} equipo(s)
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[740px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-700">
                        <th className="px-3 py-2.5">Grupo · Equipo</th>
                        <th className="px-3 py-2.5">Archivo</th>
                        <th className="px-3 py-2.5 text-center">Preg. 4 (/20)</th>
                        <th className="px-3 py-2.5 text-center">Doc (100 → 40)</th>
                        <th className="px-3 py-2.5 text-center">Oral (/60)</th>
                        <th className="px-3 py-2.5 text-center">Final (/100)</th>
                        <th className="px-3 py-2.5 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {visibleFinalProjects.map((proj) => {
                        const rowEdit =
                          projectRubricEdits[proj.id] || buildDefaultProjectEditState(proj);
                        const rowMetrics = computeProjectMetrics(proj, rowEdit, teamScoreboard);
                        const isBusy =
                          savingProjectId === proj.id || analyzingProjectId === proj.id;

                        return (
                          <tr key={`summary-${proj.id}`} className="hover:bg-blue-50/30">
                            <td className="px-3 py-2.5">
                              <p className="font-bold text-slate-900">
                                {proj.grupo} · {proj.equipo}
                              </p>
                              <p className="max-w-[200px] truncate text-[11px] text-slate-500">
                                {proj.integrantes}
                              </p>
                            </td>
                            <td className="px-3 py-2.5">
                              <p className="max-w-[170px] truncate font-medium text-slate-700">
                                {proj.archivo_nombre}
                              </p>
                              <span
                                className={`inline-block text-[10px] font-bold ${
                                  proj.estado === 'Calificado'
                                    ? 'text-emerald-700'
                                    : 'text-amber-700'
                                }`}
                              >
                                {proj.estado === 'Calificado'
                                  ? `Enviada (${proj.nota_total ?? rowMetrics.sumTotal}/100)`
                                  : 'Pendiente'}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-center font-mono font-bold text-[#0F6CBF] tabular-nums">
                              {rowMetrics.activeDocParams.preg4 ?? rowMetrics.autoPreg4Base20}/20
                            </td>
                            <td className="px-3 py-2.5 text-center font-mono tabular-nums">
                              <span className="text-slate-700">{rowMetrics.docBase100}/100</span>{' '}
                              <span className="font-bold text-[#0F6CBF]">
                                → {rowMetrics.sumTeoria}/40
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              <input
                                type="number"
                                min={0}
                                max={60}
                                step={0.5}
                                value={rowMetrics.sumPractica}
                                aria-label={`Oral de ${proj.grupo} ${proj.equipo}`}
                                onChange={(e) => {
                                  const raw = Number(e.target.value);
                                  const clamped = Number.isNaN(raw)
                                    ? 0
                                    : Math.max(0, Math.min(60, Math.round(raw * 10) / 10));
                                  setProjectRubricEdits((prev) => ({
                                    ...prev,
                                    [proj.id]: {
                                      ...rowEdit,
                                      practicaOverride: clamped,
                                      clave: syncPracticaIntoClave(rowEdit.clave, clamped),
                                    },
                                  }));
                                }}
                                className="w-16 min-h-[32px] rounded-md border border-emerald-300 bg-emerald-50/40 px-2 text-center font-mono text-xs font-bold text-emerald-900 tabular-nums"
                              />
                            </td>
                            <td className="px-3 py-2.5 text-center font-mono text-sm font-bold text-slate-900 tabular-nums">
                              {rowMetrics.sumTotal}/100
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleAnalyzeDriveForProject(proj)}
                                  className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-[#0F6CBF] hover:bg-blue-100 disabled:opacity-50"
                                >
                                  {analyzingProjectId === proj.id ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <FileSearch className="h-3 w-3" aria-hidden="true" />
                                  )}
                                  <span>Analizar</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const el = document.getElementById(`project-card-${proj.id}`);
                                    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                  }}
                                  className="inline-flex min-h-[32px] items-center rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                >
                                  Ficha
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleSubmitProjectGrade(
                                      proj,
                                      rowMetrics.sumTeoria,
                                      rowMetrics.sumPractica,
                                      rowMetrics.finalClaveToSave,
                                      rowEdit.retro
                                    )
                                  }
                                  className="inline-flex min-h-[32px] items-center gap-1 rounded-md bg-[#0F6CBF] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#0B5699] disabled:opacity-50"
                                >
                                  {savingProjectId === proj.id && (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  )}
                                  <span>
                                    {proj.estado === 'Calificado' ? 'Recalificar' : 'Enviar'}
                                  </span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {visibleFinalProjects.map((proj) => {
              const editState =
                projectRubricEdits[proj.id] || buildDefaultProjectEditState(proj);

              const {
                mergedEvidence,
                autoPreg4Base20,
                activeDocParams,
                docBase100,
                convertedTeoria40,
                sumTeoria,
                sumPractica,
                sumTotal,
                finalClaveToSave,
              } = computeProjectMetrics(proj, editState, teamScoreboard);

              const tapDocParam = (paramId: string, pts: number) => {
                const clampedPts =
                  paramId === 'preg4'
                    ? Math.max(0, Math.min(20, Math.round(pts * 10) / 10))
                    : Math.max(0, pts);
                const nextParams = { ...activeDocParams, [paramId]: clampedPts };
                const nextBase100 = Object.values(nextParams).reduce((a, b) => a + b, 0);
                const nextTeoria40 = Math.round(((nextBase100 * 40) / 100) * 10) / 10;
                setProjectRubricEdits((prev) => ({
                  ...prev,
                  [proj.id]: {
                    ...editState,
                    docParams100: nextParams,
                    teoriaOverride: undefined,
                    clave: syncTeoriaIntoClave(editState.clave, nextTeoria40),
                  },
                }));
              };

              const setDirectOralScore60 = (rawScore: number) => {
                const clamped = Math.max(0, Math.min(60, Math.round(rawScore * 10) / 10));
                setProjectRubricEdits((prev) => ({
                  ...prev,
                  [proj.id]: {
                    ...editState,
                    practicaOverride: clamped,
                    clave: syncPracticaIntoClave(editState.clave, clamped),
                  },
                }));
              };

              const proposeProjectLmsEvaluation = () => {
                const hasEquipoInfo = Boolean(proj.integrantes.trim() && proj.equipo.trim());
                const memberCount = proj.integrantes
                  .split(/[,;\n]+/)
                  .map((s) => s.trim())
                  .filter(Boolean).length;

                const nextParams: Record<string, number> = {
                  portada: hasEquipoInfo ? (memberCount >= 2 ? 10 : 8) : 6,
                  introduccion: 9,
                  preg1: 12,
                  preg2: 13,
                  preg3: 12,
                  preg4: autoPreg4Base20,
                  conclusiones: (proj.comentario || '').trim() ? 10 : 9,
                  anexos: autoPreg4Base20 >= 12 ? 9 : 7,
                };
                const nextBase100 =
                  Math.round(Object.values(nextParams).reduce((a, b) => a + b, 0) * 10) / 10;
                const nextTeoria40 = Math.round(((nextBase100 * 40) / 100) * 10) / 10;

                const updatedClave = syncTeoriaIntoClave(editState.clave, nextTeoria40);

                setProjectRubricEdits((prev) => ({
                  ...prev,
                  [proj.id]: {
                    ...editState,
                    docParams100: nextParams,
                    teoriaOverride: undefined,
                    clave: updatedClave,
                    retro:
                      editState.retro.trim() ||
                      `Propuesta LMS: Proyecto evaluado en ${nextBase100}/100 (incluye Pregunta 4: ${autoPreg4Base20}/20 pts por Quizzes, Tareas y Foro) → Base 40: ${nextTeoria40}/40 pts. Falta asignar los 60 pts de la Exposición Oral el día de la discusión.`,
                  },
                }));
              };

              const activeReport = patternReports[proj.id];
              const activePatternErr = patternErrors[proj.id];
              const isAnalyzingThis = analyzingProjectId === proj.id;

              const handleAnalyzeDriveProject = async () => {
                await handleAnalyzeDriveForProject(proj);
              };

              const handleAnalyzeLocalFile = async (
                e: React.ChangeEvent<HTMLInputElement>
              ) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setAnalyzingProjectId(proj.id);
                setPatternErrors((prev) => {
                  const next = { ...prev };
                  delete next[proj.id];
                  return next;
                });
                try {
                  const buf = await file.arrayBuffer();
                  const report = await analyzeProjectAgainstPattern(
                    proj,
                    new Uint8Array(buf),
                    file.name,
                    file.type
                  );
                  applyPatternToProject(proj, report);
                  setStatusMsg(
                    `Patrón aplicado desde archivo local a ${proj.grupo} · ${proj.equipo}: ${report.suggestedBase100}/100 (${report.suggestedBase40}/40 pts).`
                  );
                } catch (err) {
                  setPatternErrors((prev) => ({
                    ...prev,
                    [proj.id]:
                      err instanceof Error
                        ? err.message
                        : 'No se pudo leer el archivo local seleccionado.',
                  }));
                } finally {
                  setAnalyzingProjectId(null);
                }
              };

              const applyPatternReportToGrading = (report: ProjectPatternReport) => {
                applyPatternToProject(proj, report);
                setStatusMsg(
                  `Pre-calificación comparativa aplicada (${report.suggestedBase100}/100 → ${report.suggestedBase40}/40 pts) para ${proj.grupo} · ${proj.equipo}. Revísala antes de guardar.`
                );
              };

              const updateCriterion = (
                critId: string,
                patch: Partial<ProjectRubricCriterion>
              ) => {
                const updatedClave = editState.clave.map((c) =>
                  c.id === critId ? { ...c, ...patch } : c
                );
                const isPracticaCrit = editState.clave.some(
                  (c) => c.id === critId && c.bloque === 'practica'
                );
                setProjectRubricEdits((prev) => ({
                  ...prev,
                  [proj.id]: {
                    ...editState,
                    practicaOverride: isPracticaCrit ? undefined : editState.practicaOverride,
                    clave: updatedClave,
                  },
                }));
              };

              const toggleCriterionCheck = (crit: ProjectRubricCriterion, checkId: string) => {
                const items = PROJECT_CLAVE_CHECK_ITEMS[crit.id] || [];
                const nextChecks: Record<string, boolean> = {};
                items.forEach((it) => {
                  const cur = crit.checks
                    ? crit.checks[it.id] !== false
                    : crit.obtenidos >= crit.maxPuntos;
                  nextChecks[it.id] = it.id === checkId ? !cur : cur;
                });
                const computedSum = items.reduce(
                  (acc, it) => acc + (nextChecks[it.id] ? it.puntos : 0),
                  0
                );
                const missingLabels = items
                  .filter((it) => !nextChecks[it.id])
                  .map((it) => it.label);
                const wasAutoReason =
                  !crit.motivoDescuento || crit.motivoDescuento.startsWith('Faltó:');
                const nextMotivo = wasAutoReason
                  ? missingLabels.length > 0
                    ? `Faltó: ${missingLabels.join('; ')}`
                    : ''
                  : crit.motivoDescuento;

                updateCriterion(crit.id, {
                  checks: nextChecks,
                  obtenidos: Math.max(0, Math.min(crit.maxPuntos, computedSum)),
                  motivoDescuento: nextMotivo,
                });
              };

              const canOpenFile =
                isSafeHttpUrl(proj.archivo_url) || isSafePdfReference(proj.archivo_url);
              const previewUrl =
                proj.archivo_preview_url && isSafeHttpUrl(proj.archivo_preview_url)
                  ? proj.archivo_preview_url
                  : isSafePdfReference(proj.archivo_url) && proj.archivo_url.startsWith('data:')
                  ? proj.archivo_url
                  : '';
              const isReaderOpen = readingProjectId === proj.id;

              return (
                <article
                  id={`project-card-${proj.id}`}
                  key={proj.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5"
                >
                  <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                        <Users className="h-4 w-4 text-[#0F6CBF]" aria-hidden="true" />
                        <span>
                          {proj.grupo} · {proj.equipo}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        <strong>Integrantes:</strong> {proj.integrantes}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Subido por: <strong>{proj.subido_por || proj.integrantes}</strong> · Archivo:{' '}
                        {proj.archivo_nombre} ({proj.archivo_tamano}) · {proj.fecha}
                      </p>
                      {proj.comentario && (
                        <p className="mt-1 text-xs text-slate-600 italic">"{proj.comentario}"</p>
                      )}
                    </div>

                    <div className="flex flex-col items-start gap-2 sm:items-end">
                      <div className="flex flex-wrap items-center gap-2">
                        {previewUrl && (
                          <button
                            type="button"
                            onClick={() => void handleToggleProjectReader(proj, previewUrl)}
                            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                              isReaderOpen
                                ? 'bg-[#0F6CBF] text-white'
                                : 'bg-blue-50 text-[#0F6CBF] border border-blue-200 hover:bg-blue-100'
                            }`}
                          >
                            {loadingPreviewId === proj.id ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                <span>Cargando visor...</span>
                              </>
                            ) : isReaderOpen ? (
                              <>
                                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Ocultar lector</span>
                              </>
                            ) : (
                              <>
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Leer archivo aquí</span>
                              </>
                            )}
                          </button>
                        )}

                        {proj.archivo_download_url && isSafeHttpUrl(proj.archivo_download_url) && (
                          <button
                            type="button"
                            disabled={downloadingProjectId === proj.id}
                            onClick={() =>
                              void handleDownloadProjectFile(
                                proj,
                                proj.archivo_download_url || proj.archivo_url,
                                false
                              )
                            }
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                          >
                            {downloadingProjectId === proj.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>Descargar</span>
                          </button>
                        )}

                        {canOpenFile && (
                          <button
                            type="button"
                            disabled={downloadingProjectId === proj.id}
                            onClick={() =>
                              void handleDownloadProjectFile(proj, proj.archivo_url, true)
                            }
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                          >
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Abrir archivo</span>
                          </button>
                        )}

                        {confirmDeleteId !== proj.id ? (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(proj.id)}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Eliminar</span>
                          </button>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={deletingId === proj.id}
                              onClick={async () => {
                                clearFeedback();
                                setDeletingId(proj.id);
                                try {
                                  const res = await deleteFinalProjectInSheets({
                                    rol: user.rol,
                                    token: user.token,
                                    proyectoId: proj.id,
                                  });
                                  onDeleteFinalProject(proj.id);
                                  setConfirmDeleteId(null);
                                  setStatusMsg(
                                    res.ok
                                      ? `Archivo "${proj.archivo_nombre}" eliminado del servidor.`
                                      : 'Entrega eliminada de la lista local.'
                                  );
                                } catch {
                                  onDeleteFinalProject(proj.id);
                                  setConfirmDeleteId(null);
                                  setStatusMsg('Entrega eliminada localmente.');
                                } finally {
                                  setDeletingId(null);
                                }
                              }}
                              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                            >
                              {deletingId === proj.id && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              )}
                              <span>Confirmar borrado</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              Cancelar
                            </button>
                          </div>
                        )}
                      </div>

                      <span
                        className={`text-xs font-bold ${
                          proj.estado === 'Calificado' ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {proj.estado}
                        {proj.nota_total !== undefined
                          ? ` · Nota entregada: ${proj.nota_total}/100`
                          : ''}
                      </span>
                    </div>
                  </div>

                  {/* Moodle Evidence Summary + LMS Auto Proposal */}
                  <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-[#F8F9FA] p-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-bold text-slate-800">
                          Pregunta 4 · Interacción en Moodle (Quiz + Foro + Tarea):
                        </p>
                        <span className="rounded-md bg-[#0F6CBF] px-2 py-0.5 font-mono text-[11px] font-bold text-white tabular-nums">
                          Preg. 4: {autoPreg4Base20} / 20 pts
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 tabular-nums">
                        Quizzes (8 pts): <strong>{mergedEvidence.cuestionariosHechos}/6</strong>
                        {mergedEvidence.promedioCuestionarios !== null
                          ? ` (${mergedEvidence.promedioCuestionarios}%)`
                          : ''}{' '}
                        · Tareas (8 pts): <strong>{mergedEvidence.tareasEntregadas}/6</strong>
                        {mergedEvidence.promedioTareas !== undefined &&
                        mergedEvidence.promedioTareas !== null
                          ? ` (${mergedEvidence.promedioTareas}%)`
                          : ''}{' '}
                        · Foro (4 pts):{' '}
                        <strong>
                          {mergedEvidence.foroPuntosBase4 ??
                            Math.min(4, mergedEvidence.mensajesForo * 2)}
                          /4
                        </strong>{' '}
                        ({mergedEvidence.mensajesForo} aporte(s)
                        {mergedEvidence.foroCalificadoPorDocente ? ' · Recalificado' : ''})
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isAnalyzingThis}
                        onClick={() => void handleAnalyzeDriveProject()}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0F6CBF] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#0B5699] disabled:opacity-60"
                      >
                        {isAnalyzingThis ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <FileSearch className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {isAnalyzingThis ? 'Analizando archivo...' : 'Analizar contra patrón'}
                        </span>
                      </button>

                      <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                        <FileUp className="h-3.5 w-3.5 text-[#0F6CBF]" aria-hidden="true" />
                        <span>Comparar local</span>
                        <input
                          type="file"
                          accept=".docx,.pptx,.pdf"
                          onChange={(e) => void handleAnalyzeLocalFile(e)}
                          className="sr-only"
                        />
                      </label>

                      <button
                        type="button"
                        onClick={() =>
                          setShowPatternPerProject((prev) => ({
                            ...prev,
                            [proj.id]: !prev[proj.id],
                          }))
                        }
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F6CBF] hover:bg-blue-50"
                      >
                        <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{showPatternPerProject[proj.id] ? 'Ocultar guía' : 'Guía patrón'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={proposeProjectLmsEvaluation}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#0F6CBF] bg-white px-3 py-1.5 text-xs font-bold text-[#0F6CBF] hover:bg-blue-50"
                      >
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Propuesta rápida LMS</span>
                      </button>
                    </div>
                  </div>

                  {activePatternErr && (
                    <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                      <span>{activePatternErr}</span>
                    </div>
                  )}

                  {showPatternPerProject[proj.id] && (
                    <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 space-y-2.5">
                      <p className="text-xs font-bold text-[#0F6CBF]">
                        Lista de cotejo del Archivo Patrón (100 pts → base 40):
                      </p>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {PROJECT_REFERENCE_PATTERN.map((pat) => (
                          <div
                            key={pat.id}
                            className="rounded-lg border border-blue-100 bg-white p-2.5 text-[11px]"
                          >
                            <p className="font-bold text-slate-900">{pat.titulo}</p>
                            <p className="mt-0.5 text-slate-600">{pat.criterioCompleto}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeReport && (
                    <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 space-y-3.5">
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-blue-100 pb-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-[#0F6CBF]">
                              Comparación automática contra Patrón ({activeReport.formatoDetectado})
                            </span>
                            <span className="rounded-md bg-white border border-blue-200 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 tabular-nums">
                              ~{activeReport.palabrasTotales} palabras · {activeReport.imagenesDetectadas} imágenes
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-700">{activeReport.resumenGeneral}</p>
                        </div>

                        <button
                          type="button"
                          onClick={() => applyPatternReportToGrading(activeReport)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0F6CBF] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#0B5699] shrink-0"
                        >
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            Aplicar nota sugerida ({activeReport.suggestedBase100}/100 →{' '}
                            {activeReport.suggestedBase40}/40)
                          </span>
                        </button>
                      </div>

                      {/* Portada 4 mandatory + estetica -3 pts indicator */}
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="font-bold text-slate-700 mr-1">Portada:</span>
                        {[
                          { label: 'Escuela IPU', ok: activeReport.portadaChecks.escuela },
                          { label: 'Título', ok: activeReport.portadaChecks.titulo },
                          { label: 'Grupo', ok: activeReport.portadaChecks.grupo },
                          { label: 'Integrantes', ok: activeReport.portadaChecks.integrantes },
                        ].map((chk) => (
                          <span
                            key={chk.label}
                            className={`rounded-md border px-2 py-0.5 font-semibold ${
                              chk.ok
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : 'border-red-200 bg-red-50 text-red-700'
                            }`}
                          >
                            {chk.ok ? '✓' : '✗'} {chk.label}
                          </span>
                        ))}
                        <span
                          className={`rounded-md border px-2 py-0.5 font-semibold ${
                            activeReport.portadaChecks.esteticaDetectada
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : activeReport.portadaChecks.sancionHojaBlancaAplicada
                              ? 'border-red-300 bg-red-50 text-red-800'
                              : 'border-amber-200 bg-amber-50 text-amber-900'
                          }`}
                        >
                          {activeReport.portadaChecks.esteticaDetectada
                            ? '✓ Diseño estético (+3)'
                            : activeReport.portadaChecks.sancionHojaBlancaAplicada
                            ? '⚠ Hoja blanca (-3 pts)'
                            : 'Verificar estética visual'}
                        </span>
                      </div>

                      {/* Per-section comparison results */}
                      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                        {activeReport.secciones.map((sec) => (
                          <div
                            key={sec.id}
                            className="rounded-lg border border-slate-200 bg-white p-3 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-bold text-slate-900 truncate">
                                {sec.titulo}
                              </p>
                              <span
                                className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums shrink-0 ${
                                  sec.estado === 'completo'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : sec.estado === 'parcial'
                                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                    : 'bg-red-50 text-red-700 border border-red-200'
                                }`}
                              >
                                {sec.puntosSugeridos}/{sec.maxPuntos}
                              </span>
                            </div>
                            {sec.hallazgos.map((h) => (
                              <p key={h} className="text-[11px] text-emerald-800">
                                • {h}
                              </p>
                            ))}
                            {sec.alertas.map((a) => (
                              <p key={a} className="text-[11px] font-medium text-amber-800">
                                ! {a}
                              </p>
                            ))}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Split Comfortable Workspace: Document Reader (when open) + Base100->40 Comparative Evaluator & Clave */}
                  <div
                    className={
                      isReaderOpen && previewUrl
                        ? 'grid grid-cols-1 gap-5 lg:grid-cols-12'
                        : 'space-y-4'
                    }
                  >
                    {isReaderOpen && previewUrl && (
                      <div className="lg:col-span-6 rounded-xl border border-slate-300 bg-slate-50 overflow-hidden flex flex-col">
                        <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5">
                          <span className="truncate text-xs font-bold text-slate-900">
                            Lectura cómoda · {proj.archivo_nombre}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void handleDownloadProjectFile(proj, proj.archivo_url, true)
                            }
                            className="text-[11px] font-semibold text-[#0F6CBF] hover:underline shrink-0"
                          >
                            Pantalla completa
                          </button>
                        </div>
                        <iframe
                          title={`Visor de ${proj.archivo_nombre}`}
                          src={projectBlobPreviews[proj.id] || previewUrl}
                          className="h-[460px] lg:h-[760px] w-full bg-white"
                        />
                        <p className="border-t border-slate-200 bg-white px-4 py-2 text-[11px] text-slate-500">
                          Si el visor no carga el formato en este navegador, toca{' '}
                          <strong>Abrir archivo</strong> o <strong>Descargar</strong> arriba.
                        </p>
                      </div>
                    )}

                    <div
                      className={
                        isReaderOpen && previewUrl ? 'lg:col-span-6 space-y-4' : 'space-y-4'
                      }
                    >
                      {/* Live Scoreboard Banner */}
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3">
                        <h4 className="flex items-center gap-1.5 text-xs font-bold text-[#0F6CBF]">
                          <Award className="h-4 w-4" aria-hidden="true" />
                          <span>Evaluación comparativa (Proyecto 100 → 40 + Exposición Oral 60)</span>
                        </h4>
                        <span className="font-mono text-xs font-bold text-[#0F6CBF] tabular-nums">
                          Proyecto: {sumTeoria}/40 · Oral: {sumPractica}/60 · Final: {sumTotal}/100
                        </span>
                      </div>

                      {/* Parte A: Evaluación comparativa del documento Base 100 -> Base 40 */}
                      <div className="rounded-xl border border-[#DEE2E6] bg-[#F8F9FA] p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold text-[#1D2125]">
                              Parte A · Proyecto Digital sobre 100 puntos (incluye Preg. 4 = 20 pts) → Base 40
                            </p>
                            <p className="text-[11px] text-slate-600">
                              Califica los parámetros sobre <strong>100 pts</strong> (con los 20 pts de Pregunta 4) y la app convierte a <strong>base 40</strong>. Puedes revaluar antes de otorgar la nota.
                            </p>
                          </div>
                          <div className="rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-right">
                            <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                              Proyecto: <strong>{docBase100}/100</strong>
                            </p>
                            <p className="font-mono text-xs font-bold text-[#0F6CBF] tabular-nums">
                              Equivalente base 40: {convertedTeoria40}/40
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-2.5">
                          {FINAL_PROJECT_DOC_PARAMS_BASE100.map((param) => {
                            const val = activeDocParams[param.id] ?? param.maxPuntos;
                            const levels = [
                              { label: '100%', pts: param.maxPuntos },
                              { label: '80%', pts: Math.round(param.maxPuntos * 0.8) },
                              { label: '60%', pts: Math.round(param.maxPuntos * 0.6) },
                              { label: '30%', pts: Math.round(param.maxPuntos * 0.3) },
                              { label: '0', pts: 0 },
                            ];
                            return (
                              <div
                                key={param.id}
                                className={`rounded-lg border p-3 space-y-2 ${
                                  param.id === 'preg4'
                                    ? 'border-blue-200 bg-blue-50/40'
                                    : 'border-slate-200 bg-white'
                                }`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-slate-900">{param.label}</p>
                                    <p className="text-[11px] text-slate-500">{param.detail}</p>
                                  </div>
                                  {param.id === 'preg4' ? (
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <input
                                        type="number"
                                        min={0}
                                        max={20}
                                        step={0.5}
                                        value={val}
                                        onChange={(e) =>
                                          tapDocParam('preg4', Number(e.target.value) || 0)
                                        }
                                        aria-label="Revaluar Pregunta 4 sobre 20 puntos"
                                        className="w-16 min-h-[32px] rounded-md border border-blue-300 bg-white px-2 font-mono text-xs font-bold text-[#0F6CBF] tabular-nums"
                                      />
                                      <span className="font-mono text-xs font-bold text-[#0F6CBF] tabular-nums">
                                        / 20
                                      </span>
                                    </div>
                                  ) : (
                                    <span className="font-mono text-xs font-bold text-[#0F6CBF] tabular-nums shrink-0">
                                      {val}/{param.maxPuntos}
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {levels.map((lv) => {
                                    const active = val === lv.pts;
                                    return (
                                      <button
                                        key={lv.label}
                                        type="button"
                                        onClick={() => tapDocParam(param.id, lv.pts)}
                                        className={`min-h-[32px] rounded-md border px-2.5 py-1 text-[11px] font-semibold transition tabular-nums ${
                                          active
                                            ? 'border-[#0F6CBF] bg-[#0F6CBF] text-white'
                                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                                        }`}
                                      >
                                        {lv.label} ({lv.pts})
                                      </button>
                                    );
                                  })}
                                  {param.id === 'portada' && (
                                    <button
                                      type="button"
                                      onClick={() => tapDocParam('portada', 7)}
                                      className={`min-h-[32px] rounded-md border px-2.5 py-1 text-[11px] font-semibold transition tabular-nums ${
                                        val === 7
                                          ? 'border-red-700 bg-red-700 text-white'
                                          : 'border-red-200 bg-red-50 text-red-800 hover:bg-red-100'
                                      }`}
                                    >
                                      Hoja blanca (-3 → 7)
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Professor Override for Base 40 */}
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-orange-200 bg-orange-50/60 px-3.5 py-2.5">
                          <label
                            htmlFor={`teoria-override-${proj.id}`}
                            className="text-xs font-semibold text-[#1D2125]"
                          >
                            Revaluación manual del profesor para el proyecto en base 40 (0–40 pts):
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              id={`teoria-override-${proj.id}`}
                              type="number"
                              min={0}
                              max={40}
                              step={0.5}
                              value={sumTeoria}
                              onChange={(e) => {
                                const raw = Number(e.target.value);
                                const val = Number.isNaN(raw)
                                  ? 0
                                  : Math.max(0, Math.min(40, Math.round(raw * 10) / 10));
                                setProjectRubricEdits((prev) => ({
                                  ...prev,
                                  [proj.id]: {
                                    ...editState,
                                    teoriaOverride: val,
                                    clave: syncTeoriaIntoClave(editState.clave, val),
                                  },
                                }));
                              }}
                              className="w-20 min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-sm font-bold text-[#1D2125] tabular-nums"
                            />
                            <span className="font-mono text-xs font-bold text-slate-600">/ 40</span>
                            {editState.teoriaOverride !== undefined && (
                              <button
                                type="button"
                                onClick={() =>
                                  setProjectRubricEdits((prev) => ({
                                    ...prev,
                                    [proj.id]: {
                                      ...editState,
                                      teoriaOverride: undefined,
                                      clave: syncTeoriaIntoClave(
                                        editState.clave,
                                        convertedTeoria40
                                      ),
                                    },
                                  }))
                                }
                                className="text-[11px] font-semibold text-[#0F6CBF] hover:underline"
                              >
                                Usar conversión ({convertedTeoria40})
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Parte B: Casilla directa 60 pts para el día de la discusión / exposición oral */}
                      <div className="space-y-3">
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <label
                                htmlFor={`oral-direct-60-${proj.id}`}
                                className="text-xs font-bold text-emerald-950"
                              >
                                Parte B · Casilla lista para la Exposición / Discusión Oral (0–60 pts)
                              </label>
                              <p className="text-[11px] text-emerald-900">
                                El día de la defensa escribe aquí los puntos orales (0–60) y pulsa{' '}
                                <strong>Entregar nota</strong> para que le salga al instante a los estudiantes.
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <input
                                id={`oral-direct-60-${proj.id}`}
                                type="number"
                                min={0}
                                max={60}
                                step={0.5}
                                value={sumPractica}
                                onChange={(e) => setDirectOralScore60(Number(e.target.value) || 0)}
                                className="w-20 min-h-[40px] rounded-lg border border-emerald-300 bg-white px-2.5 font-mono text-base font-bold text-emerald-900 tabular-nums"
                              />
                              <span className="font-mono text-xs font-bold text-emerald-900 tabular-nums">
                                / 60 pts
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            {[
                              { label: 'Excelente (60)', val: 60 },
                              { label: 'Muy bien (55)', val: 55 },
                              { label: 'Bien (50)', val: 50 },
                              { label: 'Regular (42)', val: 42 },
                              { label: 'Básico (30)', val: 30 },
                              { label: 'Pendiente (0)', val: 0 },
                            ].map((preset) => (
                              <button
                                key={preset.val}
                                type="button"
                                onClick={() => setDirectOralScore60(preset.val)}
                                className={`min-h-[32px] rounded-md border px-2.5 py-1 text-[11px] font-semibold transition tabular-nums ${
                                  sumPractica === preset.val
                                    ? 'border-emerald-700 bg-emerald-700 text-white'
                                    : 'border-emerald-200 bg-white text-emerald-900 hover:bg-emerald-100/60'
                                }`}
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <p className="text-xs font-bold text-[#1D2125]">
                          Desglose opcional de exposición y defensa (60 pts del profesor):
                        </p>
                        {editState.clave
                          .filter((c) => c.bloque === 'practica')
                          .map((crit) => {
                            const descontado = Math.max(0, crit.maxPuntos - crit.obtenidos);
                            const checkItems = PROJECT_CLAVE_CHECK_ITEMS[crit.id] || [];
                            const tapLevels = [
                              { label: 'Excelente', val: crit.maxPuntos },
                              { label: 'Bien', val: Math.round(crit.maxPuntos * 0.85) },
                              { label: 'Regular', val: Math.round(crit.maxPuntos * 0.65) },
                              { label: 'Básico', val: Math.round(crit.maxPuntos * 0.4) },
                            ];

                            return (
                              <div
                                key={crit.id}
                                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5"
                              >
                                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-slate-900">
                                      {crit.titulo}{' '}
                                      <span className="font-normal text-slate-500">
                                        (Práctica · {crit.maxPuntos} pts)
                                      </span>
                                    </p>
                                    <p className="text-[11px] text-slate-600">{crit.descripcion}</p>
                                  </div>

                                  <div className="flex items-center gap-2 shrink-0">
                                    <input
                                      type="number"
                                      min={0}
                                      max={crit.maxPuntos}
                                      value={crit.obtenidos}
                                      onChange={(e) => {
                                        const val = Math.max(
                                          0,
                                          Math.min(crit.maxPuntos, Number(e.target.value) || 0)
                                        );
                                        updateCriterion(crit.id, { obtenidos: val });
                                      }}
                                      aria-label={`Puntos para ${crit.titulo}`}
                                      className="w-16 min-h-[36px] rounded-lg border border-slate-300 bg-white px-2 font-mono text-sm font-bold text-slate-900 tabular-nums"
                                    />
                                    <span className="font-mono text-xs text-slate-600 tabular-nums">
                                      / {crit.maxPuntos}
                                    </span>
                                    {descontado > 0 && (
                                      <span className="font-mono text-xs font-bold text-red-700 tabular-nums">
                                        (-{descontado})
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {/* Tap-to-evaluate presets for Oral/Debate/Simulador */}
                                <div className="flex flex-wrap gap-1.5">
                                  {tapLevels.map((lv) => (
                                    <button
                                      key={lv.label}
                                      type="button"
                                      onClick={() => updateCriterion(crit.id, { obtenidos: lv.val })}
                                      className={`min-h-[32px] rounded-md border px-2.5 py-1 text-[11px] font-semibold transition tabular-nums ${
                                        crit.obtenidos === lv.val
                                          ? 'border-[#0F6CBF] bg-[#0F6CBF] text-white'
                                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                                      }`}
                                    >
                                      {lv.label} ({lv.val})
                                    </button>
                                  ))}
                                </div>

                                {/* Interactive Tappable Checkboxes */}
                                {checkItems.length > 0 && (
                                  <div className="grid grid-cols-1 gap-1.5">
                                    {checkItems.map((chk) => {
                                      const checked = crit.checks
                                        ? crit.checks[chk.id] !== false
                                        : crit.obtenidos >= crit.maxPuntos;
                                      return (
                                        <label
                                          key={chk.id}
                                          className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs transition select-none ${
                                            checked
                                              ? 'border-emerald-200 bg-white text-slate-900 hover:bg-emerald-50/40'
                                              : 'border-red-200 bg-red-50/50 text-red-900'
                                          }`}
                                        >
                                          <span className="flex items-center gap-2.5 min-w-0">
                                            <input
                                              type="checkbox"
                                              checked={checked}
                                              onChange={() => toggleCriterionCheck(crit, chk.id)}
                                              className="h-4 w-4 rounded accent-[#0F6CBF] shrink-0"
                                            />
                                            <span className={checked ? '' : 'line-through opacity-80'}>
                                              {chk.label}
                                            </span>
                                          </span>
                                          <span
                                            className={`font-mono text-xs font-bold shrink-0 tabular-nums ${
                                              checked ? 'text-emerald-700' : 'text-red-700'
                                            }`}
                                          >
                                            {checked ? `+${chk.puntos} pts` : `0/${chk.puntos}`}
                                          </span>
                                        </label>
                                      );
                                    })}
                                  </div>
                                )}

                                <input
                                  type="text"
                                  value={crit.motivoDescuento}
                                  onChange={(e) =>
                                    updateCriterion(crit.id, { motivoDescuento: e.target.value })
                                  }
                                  placeholder={
                                    descontado > 0
                                      ? `Motivo del descuento (-${descontado} pts)...`
                                      : 'Observación opcional para este acápite...'
                                  }
                                  className="w-full min-h-[36px] rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800"
                                />
                              </div>
                            );
                          })}
                      </div>

                      {/* Resumen pequeño al final listo para recalificar o enviar al grupo/equipo */}
                      <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#0F6CBF]">
                            Resumen listo para {proj.estado === 'Calificado' ? 'recalificar' : 'enviar'} a {proj.grupo} · {proj.equipo}
                          </span>
                          <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                            Doc: {docBase100}/100 → {sumTeoria}/40 · Oral: {sumPractica}/60 · Final: {sumTotal}/100
                          </span>
                        </div>

                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                          <input
                            type="text"
                            value={editState.retro}
                            onChange={(e) =>
                              setProjectRubricEdits((prev) => ({
                                ...prev,
                                [proj.id]: { ...editState, retro: e.target.value },
                              }))
                            }
                            placeholder="Valoración general final para el equipo..."
                            className="flex-1 min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              const summary = [
                                `Proyecto Final · ${proj.grupo} (${proj.equipo})`,
                                `Integrantes: ${proj.integrantes}`,
                                `Proyecto Base 100: ${docBase100}/100 (Preg. 4: ${activeDocParams.preg4 ?? autoPreg4Base20}/20) -> Base 40: ${sumTeoria}/40 | Exposición Oral: ${sumPractica}/60 | Nota Final: ${sumTotal}/100`,
                                ...finalClaveToSave.map(
                                  (c) =>
                                    `- ${c.titulo}: ${c.obtenidos}/${c.maxPuntos}${
                                      c.motivoDescuento ? ` (${c.motivoDescuento})` : ''
                                    }`
                                ),
                                editState.retro ? `Observación: ${editState.retro}` : '',
                              ]
                                .filter(Boolean)
                                .join('\n');
                              try {
                                await navigator.clipboard.writeText(summary);
                                setCopiedRubricId(proj.id);
                                window.setTimeout(() => setCopiedRubricId(null), 2000);
                              } catch {
                                // Ignore clipboard error
                              }
                            }}
                            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            {copiedRubricId === proj.id ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                <span>¡Copiada!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" />
                                <span>Copiar clave</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={savingProjectId === proj.id}
                            onClick={() =>
                              void handleSubmitProjectGrade(
                                proj,
                                sumTeoria,
                                sumPractica,
                                finalClaveToSave,
                                editState.retro
                              )
                            }
                            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-[#0F6CBF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B5699] disabled:opacity-50 whitespace-nowrap"
                          >
                            {savingProjectId === proj.id && (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            )}
                            <span>
                              {proj.estado === 'Calificado'
                                ? `Recalificar y enviar (${sumTotal}/100)`
                                : `Enviar nota (${sumTotal}/100)`}
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
            </>
          )}
        </div>
      )}

      {/* TAB 5: SEGURIDAD Y SERVIDOR */}
      {section === 'servidor' && (
        <div className="space-y-5">
          {/* Master Server Kill-Switch Card */}
          <div
            className={`rounded-xl border p-5 sm:p-6 space-y-4 ${
              serverActive === false
                ? 'border-red-300 bg-red-50/70'
                : 'border-slate-200 bg-white'
            }`}
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-2.5">
                {serverActive === false ? (
                  <WifiOff className="h-5 w-5 shrink-0 text-red-600 mt-0.5" aria-hidden="true" />
                ) : (
                  <Wifi className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" aria-hidden="true" />
                )}
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Interruptor Maestro del Servidor (Destrucción de Sesiones y Nuevo Curso)
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">
                    Al desconectar el servidor, se rotan las llaves de sesión y se destruyen las sesiones activas en cualquier dispositivo. Quien conserve la app instalada o una contraseña anterior no podrá iniciar sesión ni subir nada. Si vuelves a conectarla en otro curso escolar, iniciará una época nueva limpia.
                  </p>
                </div>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 self-start rounded-full px-3 py-1 text-xs font-bold whitespace-nowrap ${
                  serverActive === false
                    ? 'bg-red-100 text-red-800 border border-red-200'
                    : serverActive === true
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    : 'bg-slate-100 text-slate-700 border border-slate-200'
                }`}
              >
                <Power className="h-3.5 w-3.5" aria-hidden="true" />
                {loadingServerState
                  ? 'Consultando...'
                  : serverActive === false
                  ? 'Servidor desconectado'
                  : serverActive === true
                  ? 'Servidor conectado'
                  : 'Estado pendiente'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {serverActive === false ? (
                <button
                  type="button"
                  disabled={togglingServer}
                  onClick={async () => {
                    clearFeedback();
                    setTogglingServer(true);
                    const res = await setServerActiveState({
                      rol: user.rol,
                      token: user.token,
                      activo: true,
                    });
                    setTogglingServer(false);
                    if (res.ok) {
                      setServerActive(true);
                      setConfirmDisconnectServer(false);
                      setStatusMsg(
                        'Servidor conectado con una nueva época escolar. Las sesiones viejas siguen anuladas; solo los grupos con acceso actual podrán entrar.'
                      );
                    } else {
                      setErrorMsg(res.error || 'No se pudo reactivar el servidor.');
                    }
                  }}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {togglingServer ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Power className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>Conectar app para nuevo curso escolar</span>
                </button>
              ) : confirmDisconnectServer ? (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2">
                  <span className="text-xs font-semibold text-red-900">
                    ¿Desconectar app y destruir todas las sesiones estudiantiles ahora?
                  </span>
                  <button
                    type="button"
                    disabled={togglingServer}
                    onClick={async () => {
                      clearFeedback();
                      setTogglingServer(true);
                      const res = await setServerActiveState({
                        rol: user.rol,
                        token: user.token,
                        activo: false,
                      });
                      setTogglingServer(false);
                      if (res.ok) {
                        setServerActive(false);
                        setConfirmDisconnectServer(false);
                        setStatusMsg(
                          'App desconectada del servidor y llaves rotadas. Todas las sesiones estudiantiles en cualquier dispositivo quedaron destruidas.'
                        );
                      } else {
                        setErrorMsg(res.error || 'No se pudo desconectar el servidor.');
                      }
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    {togglingServer && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Confirmar desconexión total</span>
                  </button>
                  <button
                    type="button"
                    disabled={togglingServer}
                    onClick={() => setConfirmDisconnectServer(false)}
                    className="inline-flex min-h-[36px] items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={togglingServer}
                  onClick={() => setConfirmDisconnectServer(true)}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-xs font-semibold text-red-800 hover:bg-red-100 disabled:opacity-50"
                >
                  <WifiOff className="h-4 w-4" aria-hidden="true" />
                  <span>Desconectar app del servidor</span>
                </button>
              )}

              <button
                type="button"
                disabled={loadingServerState}
                onClick={() => void loadServerState()}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loadingServerState ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Comprobar estado</span>
              </button>
            </div>
          </div>

          {/* Admin Access Info Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-2.5">
                {IS_ADMIN_ONLY ? (
                  <ShieldCheck className="h-5 w-5 shrink-0 text-[#0F6CBF] mt-0.5" aria-hidden="true" />
                ) : teacherBtnVisible ? (
                  <Eye className="h-5 w-5 shrink-0 text-[#0F6CBF] mt-0.5" aria-hidden="true" />
                ) : (
                  <EyeOff className="h-5 w-5 shrink-0 text-[#F98012] mt-0.5" aria-hidden="true" />
                )}
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {IS_ADMIN_ONLY
                      ? 'Consola Administrativa independiente'
                      : 'Acceso administrativo camuflajeado (4 toques)'}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">
                    {IS_ADMIN_ONLY ? (
                      <>
                        Esta aplicación es exclusiva para la gestión docente y está separada del enlace
                        público de los estudiantes. Guarda o copia esta dirección privada para entrar
                        directamente desde tu teléfono o computadora.
                      </>
                    ) : (
                      <>
                        En la pantalla inicial ya se ocultó la pestaña visible «Soy Profesor» y no se
                        muestra usuario por defecto. Para entrar como administrador en cualquier
                        teléfono, toca{' '}
                        <strong>4 veces seguidas el ícono discreto en la esquina superior derecha</strong>{' '}
                        o abre tu enlace privado (<code>?docente=1</code>).
                      </>
                    )}
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 self-start rounded-full px-3 py-1 text-xs font-bold whitespace-nowrap bg-orange-50 text-[#C85A00] border border-orange-200">
                {IS_ADMIN_ONLY ? 'Solo Docente' : 'Camuflado (4 toques)'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {!IS_ADMIN_ONLY && (
                <button
                  type="button"
                  disabled={togglingTeacherBtn}
                  onClick={async () => {
                    clearFeedback();
                    const nextVisible = !teacherBtnVisible;
                    setTogglingTeacherBtn(true);
                    const res = await setTeacherButtonVisibleState({
                      rol: user.rol,
                      token: user.token,
                      visible: nextVisible,
                    });
                    setTogglingTeacherBtn(false);
                    if (res.ok) {
                      setTeacherBtnVisible(nextVisible);
                      setStatusMsg(
                        'Preferencia guardada en el servidor. El acceso administrativo permanece camuflado en la esquina superior derecha (4 toques).'
                      );
                    } else {
                      setErrorMsg(res.error || 'No se pudo guardar la preferencia en el servidor.');
                    }
                  }}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#0F6CBF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B5699] disabled:opacity-50"
                >
                  {togglingTeacherBtn ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>Sincronizar preferencia en servidor</span>
                </button>
              )}

              <button
                type="button"
                onClick={async () => {
                  try {
                    const url = new URL(window.location.href);
                    if (!IS_ADMIN_ONLY) {
                      url.searchParams.set('docente', '1');
                    } else {
                      url.search = '';
                      url.hash = '';
                    }
                    await navigator.clipboard.writeText(url.toString());
                    setCopiedPrivateUrl(true);
                    window.setTimeout(() => setCopiedPrivateUrl(false), 2500);
                  } catch {
                    // Ignore clipboard errors
                  }
                }}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {copiedPrivateUrl ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    <span>¡Enlace docente copiado!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>
                      {IS_ADMIN_ONLY
                        ? 'Copiar enlace de Consola Administrativa'
                        : 'Copiar mi enlace privado (?docente=1)'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Change Professor Password Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-[#0F6CBF]" aria-hidden="true" />
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Cambiar contraseña de profesor
                </h3>
                <p className="text-xs text-slate-500">
                  Usa una clave segura de al menos 8 caracteres (letras, números y símbolos) para proteger tu panel docente.
                </p>
              </div>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                clearFeedback();
                if (newProfPass.trim().length < 8) {
                  setErrorMsg('La contraseña debe tener al menos 8 caracteres.');
                  return;
                }
                if (newProfPass !== confirmProfPass) {
                  setErrorMsg('Las contraseñas no coinciden.');
                  return;
                }
                setSavingPass(true);
                await setLocalProfessorPassword(newProfPass);
                const sync = await tryExtendedAction({
                  accion: 'cambiarClave',
                  rol: user.rol,
                  token: user.token,
                  nuevaClave: newProfPass.trim(),
                });
                setSavingPass(false);
                setNewProfPass('');
                setConfirmProfPass('');
                setDismissedPassWarn(true);
                if (sync.synced) {
                  setStatusMsg('Contraseña actualizada en el servidor del aula y en este dispositivo.');
                } else {
                  setStatusMsg('Contraseña guardada localmente en este dispositivo.');
                }
              }}
              className="grid grid-cols-1 gap-3 sm:grid-cols-2"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Nueva contraseña segura
                </label>
                <input
                  type={showProfPasswords ? 'text' : 'password'}
                  value={newProfPass}
                  onChange={(e) => setNewProfPass(e.target.value)}
                  placeholder="Ej. EduardoIPU#2026"
                  className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Confirmar contraseña
                </label>
                <input
                  type={showProfPasswords ? 'text' : 'password'}
                  value={confirmProfPass}
                  onChange={(e) => setConfirmProfPass(e.target.value)}
                  placeholder="Repite la nueva contraseña"
                  className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>

              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 select-none">
                  <input
                    type="checkbox"
                    checked={showProfPasswords}
                    onChange={(e) => setShowProfPasswords(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 accent-[#0F6CBF]"
                  />
                  <span>Ver contraseña</span>
                </label>

                <button
                  type="submit"
                  disabled={savingPass || !newProfPass || !confirmProfPass}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#0F6CBF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B5699] disabled:opacity-50"
                >
                  {savingPass && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Guardar nueva contraseña</span>
                </button>
              </div>
            </form>
          </div>

          {/* Change Student / Group / User Passwords Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-2.5">
                <UserCog className="h-5 w-5 shrink-0 text-[#0F6CBF] mt-0.5" aria-hidden="true" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Cambiar contraseña de los usuarios (Grupos y Estudiantes)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Actualiza la contraseña de acceso de cualquier grupo (`12mo 1` a `12mo 4`) o cuenta docente registrada en el Aula Virtual. Al cambiarla, la clave anterior deja de funcionar.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={loadingUsers}
                onClick={() => void loadRemoteUsers()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 self-start shrink-0"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loadingUsers ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Actualizar usuarios</span>
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                clearFeedback();
                const targetAccount = manageableAccounts.find(
                  (a) => a.usuario.trim().toLowerCase() === targetUserLogin.trim().toLowerCase()
                );
                const isProfTarget =
                  targetAccount?.rol === 'profesor' ||
                  targetUserLogin.trim().toLowerCase() === 'enrique' ||
                  targetUserLogin.trim().toLowerCase() === 'profesor';
                const minLen = isProfTarget ? 8 : 6;
                if (newUserPass.trim().length < minLen) {
                  setErrorMsg(
                    `La contraseña para ${targetUserLogin} debe tener al menos ${minLen} caracteres.`
                  );
                  return;
                }
                if (newUserPass !== confirmUserPass) {
                  setErrorMsg('Las contraseñas del usuario no coinciden.');
                  return;
                }

                setSavingUserPass(true);
                if (isProfTarget) {
                  await setLocalProfessorPassword(newUserPass.trim());
                } else {
                  await setLocalGroupPassword(targetUserLogin, newUserPass.trim());
                }

                const res = await changeUserPasswordInSheets({
                  rol: user.rol,
                  token: user.token,
                  usuarioObjetivo: targetUserLogin,
                  nuevaClave: newUserPass.trim(),
                });
                setSavingUserPass(false);

                if (res.ok) {
                  setNewUserPass('');
                  setConfirmUserPass('');
                  if (isProfTarget) setDismissedPassWarn(true);
                  setStatusMsg(
                    `Contraseña actualizada en el servidor para "${targetUserLogin}". Comparte la nueva clave únicamente con ese grupo.`
                  );
                } else {
                  setErrorMsg(
                    res.error ||
                      `No se pudo cambiar la clave en el servidor para "${targetUserLogin}".`
                  );
                }
              }}
              className="grid grid-cols-1 gap-3 sm:grid-cols-3"
            >
              <div>
                <label
                  htmlFor="target-user-select"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Usuario o grupo ({manageableAccounts.length})
                </label>
                <ModernSelect
                  id="target-user-select"
                  ariaLabel="Usuario o grupo"
                  value={targetUserLogin}
                  onChange={setTargetUserLogin}
                  options={manageableAccounts.map((acc) => ({
                    value: acc.usuario,
                    label: `${acc.usuario} — ${acc.nombre} (${acc.rol === 'profesor' ? 'Docente' : 'Estudiante'})`,
                  }))}
                  className="mt-1"
                />
              </div>

              <div>
                <label
                  htmlFor="user-new-pass"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Nueva contraseña (mín.{' '}
                  {manageableAccounts.find(
                    (a) => a.usuario.trim().toLowerCase() === targetUserLogin.trim().toLowerCase()
                  )?.rol === 'profesor' ||
                  targetUserLogin.toLowerCase() === 'enrique' ||
                  targetUserLogin.toLowerCase() === 'profesor'
                    ? 8
                    : 6}{' '}
                  car.)
                </label>
                <input
                  id="user-new-pass"
                  type={showUserPasswords ? 'text' : 'password'}
                  value={newUserPass}
                  onChange={(e) => setNewUserPass(e.target.value)}
                  placeholder="Ej. IPU121#2026"
                  className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="user-confirm-pass"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Confirmar contraseña
                </label>
                <input
                  id="user-confirm-pass"
                  type={showUserPasswords ? 'text' : 'password'}
                  value={confirmUserPass}
                  onChange={(e) => setConfirmUserPass(e.target.value)}
                  placeholder="Repite la nueva clave"
                  className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>

              <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 select-none">
                    <input
                      type="checkbox"
                      checked={showUserPasswords}
                      onChange={(e) => setShowUserPasswords(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 accent-[#0F6CBF]"
                    />
                    <span>Ver contraseña</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const cleanTag = targetUserLogin.replace(/\s+/g, '').toUpperCase().slice(0, 6);
                      const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
                      const bytes = new Uint8Array(6);
                      window.crypto.getRandomValues(bytes);
                      const suffix = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
                      const generated = `IPU-${cleanTag}#${suffix}`;
                      setNewUserPass(generated);
                      setConfirmUserPass(generated);
                      setShowUserPasswords(true);
                    }}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#0F6CBF]" aria-hidden="true" />
                    <span>Sugerir clave segura</span>
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={savingUserPass || !newUserPass || !confirmUserPass}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#0F6CBF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B5699] disabled:opacity-50"
                >
                  {savingUserPass && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Cambiar contraseña de "{targetUserLogin}"</span>
                </button>
              </div>
            </form>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 space-y-2.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-700" aria-hidden="true" />
              <h3 className="text-sm font-bold text-emerald-950">
                Sesiones y entregas protegidas en el Aula Virtual
              </h3>
            </div>
            <ul className="space-y-1.5 text-xs text-emerald-900 list-disc pl-4">
              <li>
                Todas las contraseñas se almacenan cifradas con sal única y los archivos de Proyectos Finales permanecen privados exclusivamente para tu vista docente.
              </li>
              <li>
                Puedes iniciar sesión con tu cuenta autorizada de Google o con tu usuario del aula; los estudiantes acceden directamente sin necesitar VPN ni cuentas externas.
              </li>
              <li>
                Al finalizar el curso escolar puedes desconectar el servidor arriba o cerrar las entregas en Proyecto Final para cortar el acceso al instante.
              </li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
