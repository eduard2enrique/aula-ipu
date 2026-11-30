import React, { useEffect, useMemo, useState } from 'react';
import {
  PlusCircle,
  CheckCircle2,
  Copy,
  Check,
  Database,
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
} from 'lucide-react';
import {
  FINAL_PROJECT_CLAVE_BASE,
  PROJECT_CLAVE_CHECK_ITEMS,
  STUDENT_GROUPS,
  UPGRADED_APPS_SCRIPT_CODE,
} from '../data/cybersecurityCourse';
import {
  clearAllFinalProjectsInSheets,
  createCourseInSheets,
  deleteFinalProjectInSheets,
  getAppsScriptUrl,
  gradeFinalProjectInSheets,
  isSafeHttpUrl,
  isSafePdfReference,
  saveUploadConfigInSheets,
  setAppsScriptUrl,
  setLocalProfessorPassword,
  tryExtendedAction,
  validateAndReadPdfFile,
} from '../services/appsScriptApi';
import type {
  Assignment,
  Course,
  FinalProjectSubmission,
  PdfResource,
  ProjectRubricCriterion,
  QuizQuestion,
  Submission,
  UploadControlConfig,
  UserSession,
} from '../types/moodle';

interface TeacherPanelProps {
  user: UserSession;
  courses: Course[];
  submissions: Submission[];
  finalProjects: FinalProjectSubmission[];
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
  onGradeSubmission: (submissionId: string, puntos: number, retroalimentacion: string) => void;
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
  finalProjects,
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
  onGradeFinalProject,
  onSyncFromSheets,
}) => {
  const [section, setSection] = useState<
    'cursos' | 'actividades' | 'entregas' | 'proyectos' | 'servidor'
  >('cursos');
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

  // Grading state
  const [gradeFilter, setGradeFilter] = useState<'pendientes' | 'calificadas' | 'todas'>(
    'pendientes'
  );
  const [gradeInputs, setGradeInputs] = useState<
    Record<string, { puntos: string; retro: string }>
  >({});

  // Final projects rubric grading & upload control state
  const [projectGroupFilter, setProjectGroupFilter] = useState<string>('todos');
  const [projectRubricEdits, setProjectRubricEdits] = useState<
    Record<string, { clave: ProjectRubricCriterion[]; retro: string }>
  >({});
  const [savingProjectId, setSavingProjectId] = useState<string | null>(null);
  const [draftAbierta, setDraftAbierta] = useState<boolean>(uploadConfig.abierta);
  const [draftFechaLocal, setDraftFechaLocal] = useState<string>(() =>
    isoToDatetimeLocal(uploadConfig.fechaLimite)
  );
  const [draftMaxPorGrupo, setDraftMaxPorGrupo] = useState<number>(uploadConfig.maxPorGrupo ?? 6);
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
  const [copiedRubricId, setCopiedRubricId] = useState<string | null>(null);

  useEffect(() => {
    setDraftAbierta(uploadConfig.abierta);
    setDraftFechaLocal(isoToDatetimeLocal(uploadConfig.fechaLimite));
    setDraftMaxPorGrupo(uploadConfig.maxPorGrupo ?? 6);
    setDraftGruposCerrados(uploadConfig.gruposCerrados || []);
  }, [
    uploadConfig.abierta,
    uploadConfig.fechaLimite,
    uploadConfig.maxPorGrupo,
    uploadConfig.gruposCerrados,
  ]);

  // Server & password state
  const [scriptUrl, setScriptUrl] = useState(getAppsScriptUrl());
  const [copiedCode, setCopiedCode] = useState(false);
  const [newProfPass, setNewProfPass] = useState('');
  const [confirmProfPass, setConfirmProfPass] = useState('');
  const [showProfPasswords, setShowProfPasswords] = useState(false);
  const [savingPass, setSavingPass] = useState(false);

  const hasCyberInSheets = courses.some(
    (c) => c.origen === 'sheets' && c.titulo.toLowerCase().includes('ciberseguridad')
  );

  const selectedCourse = useMemo(
    () => courses.find((c) => String(c.id) === String(targetCourseId)) || courses[0],
    [courses, targetCourseId]
  );

  const taskLookup = useMemo(() => {
    const map = new Map<string, string>();
    courses.forEach((c) => {
      c.tareas.forEach((t) => map.set(String(t.id), t.titulo));
    });
    return map;
  }, [courses]);

  const gradingStats = useMemo(() => {
    const pending = submissions.filter((s) => s.estado !== 'Calificado').length;
    const graded = submissions.filter((s) => s.estado === 'Calificado');
    const avg = graded.length
      ? Math.round(graded.reduce((acc, s) => acc + (s.puntos || 0), 0) / graded.length)
      : null;
    return { total: submissions.length, pending, gradedCount: graded.length, avg };
  }, [submissions]);

  const visibleSubmissions = useMemo(() => {
    if (gradeFilter === 'pendientes') {
      return submissions.filter((s) => s.estado !== 'Calificado');
    }
    if (gradeFilter === 'calificadas') {
      return submissions.filter((s) => s.estado === 'Calificado');
    }
    return submissions;
  }, [submissions, gradeFilter]);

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
      setStatusMsg('Sin conexión con Google Sheets: curso creado localmente.');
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
        setStatusMsg('El curso Ciberseguridad ya quedó registrado en tu Google Sheet.');
        await onSyncFromSheets();
      } else {
        setErrorMsg(res.error || 'No se pudo registrar en Google Sheets.');
      }
    } catch {
      setErrorMsg('Error de conexión al intentar escribir en Google Sheets.');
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
        ? 'Clase publicada en el curso y guardada en Google Sheets.'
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
          ? 'PDF publicado en el curso y sincronizado en Google Sheets para todos los grupos.'
          : 'PDF añadido al curso en este dispositivo.'
      );
    } else {
      setStatusMsg(
        'PDF cargado y disponible dentro del curso. Nota: para compartirlo por Google Sheets a todos los alumnos, súbelo a tu Google Drive y pega el enlace HTTPS.'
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
        ? 'Tarea creada y guardada en Google Sheets.'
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
        ? 'Pregunta añadida a la evaluación y guardada en Google Sheets.'
        : 'Pregunta añadida al cuestionario de la clase.'
    );
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(UPGRADED_APPS_SCRIPT_CODE);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      setErrorMsg('Selecciona y copia el código manualmente desde el cuadro inferior.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            Panel Docente · Prof. Eduardo Sanamé Durán
          </h2>
          <p className="text-xs text-slate-500">
            Gestiona cursos, sube PDFs, crea tareas o evaluaciones y califica a tus grupos
          </p>
        </div>

        <div className="flex flex-wrap rounded-lg bg-slate-100 p-1 self-start">
          <button
            type="button"
            onClick={() => setSection('cursos')}
            className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
              section === 'cursos'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Cursos y PDF
          </button>
          <button
            type="button"
            onClick={() => setSection('actividades')}
            className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
              section === 'actividades'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tareas y Evaluaciones
          </button>
          <button
            type="button"
            onClick={() => setSection('entregas')}
            className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
              section === 'entregas'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tareas ({gradingStats.pending > 0 ? `${gradingStats.pending} pend.` : submissions.length})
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
            onClick={() => setSection('servidor')}
            className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
              section === 'servidor'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Seguridad y Sheets
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-medium text-[#1E3A8A]">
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

      {/* TAB 1: CURSOS, CLASES Y PDF */}
      {section === 'cursos' && (
        <div className="space-y-6">
          {/* Upload / Link PDF Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <FileUp className="h-5 w-5 text-[#1E3A8A]" aria-hidden="true" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Subir curso o guía en formato PDF
                  </h3>
                  <p className="text-xs text-slate-500">
                    Sube un PDF desde tu teléfono o enlaza un PDF de Google Drive para que los alumnos lo lean y descarguen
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
                  Enlace Google Drive
                </button>
              </div>
            </div>

            <form onSubmit={handleAddPdf} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Curso destino</label>
                <select
                  value={String(targetCourseId)}
                  onChange={(e) => setTargetCourseId(e.target.value)}
                  className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  {courses.map((c) => (
                    <option key={String(c.id)} value={String(c.id)}>
                      {c.titulo}
                    </option>
                  ))}
                </select>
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
                    className="mt-1 block w-full rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 text-xs text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-[#1E3A8A] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-[#1E40AF]"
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
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
                >
                  {savingPdf && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Publicar PDF en el curso</span>
                </button>
              </div>
            </form>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Create Course in Google Sheets */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2">
                <PlusCircle className="h-5 w-5 text-[#1E3A8A]" aria-hidden="true" />
                <h3 className="text-base font-bold text-slate-900">Crear curso en Google Sheets</h3>
              </div>

              {!hasCyberInSheets && user.source === 'sheets' && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                  <p className="font-semibold">
                    Tu curso "Ciberseguridad" aún no aparece en la pestaña "cursos" de tu hoja.
                  </p>
                  <button
                    type="button"
                    onClick={handlePublishCyberToSheet}
                    disabled={creatingCourse}
                    className="mt-2.5 inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                  >
                    Publicar "Ciberseguridad" en Google Sheet ahora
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
                    className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm focus:border-[#1E3A8A] focus:outline-hidden"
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
                    className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-[#1E3A8A] focus:outline-hidden"
                  />
                </div>
                <button
                  type="submit"
                  disabled={creatingCourse || !newTitle.trim()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
                >
                  {creatingCourse && <Loader2 className="h-4 w-4 animate-spin" />}
                  Guardar curso
                </button>
              </form>
            </div>

            {/* Add Lesson */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-[#1E3A8A]" aria-hidden="true" />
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
                    className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm focus:border-[#1E3A8A] focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Resumen corto</label>
                  <input
                    type="text"
                    value={lessonSummary}
                    onChange={(e) => setLessonSummary(e.target.value)}
                    placeholder="Idea principal de la clase"
                    className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm focus:border-[#1E3A8A] focus:outline-hidden"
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
                    className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-[#1E3A8A] focus:outline-hidden"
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

      {/* TAB 2: CREAR TAREAS Y EVALUACIONES */}
      {section === 'actividades' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Create Assignment */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2">
              <ClipboardList className="h-5 w-5 text-[#1E3A8A]" aria-hidden="true" />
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
                <select
                  value={String(targetCourseId)}
                  onChange={(e) => setTargetCourseId(e.target.value)}
                  className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  {courses.map((c) => (
                    <option key={String(c.id)} value={String(c.id)}>
                      {c.titulo}
                    </option>
                  ))}
                </select>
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
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
              >
                {savingTask && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Publicar tarea</span>
              </button>
            </form>
          </div>

          {/* Add Quiz Evaluation Question */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2">
              <HelpCircle className="h-5 w-5 text-[#1E3A8A]" aria-hidden="true" />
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
                <select
                  value={quizLessonId}
                  onChange={(e) => setQuizLessonId(e.target.value)}
                  className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  {(selectedCourse?.clases.length
                    ? selectedCourse.clases
                    : [{ id: 'clase-1', titulo: 'Clase 1' }, { id: 'clase-2', titulo: 'Clase 2' }]
                  ).map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.titulo}
                    </option>
                  ))}
                </select>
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
                  <select
                    value={quizCorrect}
                    onChange={(e) => setQuizCorrect(Number(e.target.value))}
                    className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm"
                  >
                    <option value={0}>Opción A</option>
                    <option value={1}>Opción B</option>
                    <option value={2}>Opción C</option>
                    <option value={3}>Opción D</option>
                  </select>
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

      {/* TAB 3: CALIFICAR ENTREGAS (VISTA INTUITIVA ESTILO MOODLE) */}
      {section === 'entregas' && (
        <div className="space-y-5">
          {/* Quick Metrics Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <p className="text-xs text-slate-500">Total entregas</p>
              <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                {gradingStats.total}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <p className="text-xs text-slate-500">Por calificar</p>
              <p className="mt-1 font-mono text-xl font-bold text-amber-600 tabular-nums">
                {gradingStats.pending}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <p className="text-xs text-slate-500">Calificadas</p>
              <p className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums">
                {gradingStats.gradedCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <p className="text-xs text-slate-500">Promedio general</p>
              <p className="mt-1 font-mono text-xl font-bold text-[#1E3A8A] tabular-nums">
                {gradingStats.avg !== null ? `${gradingStats.avg}/100` : '—'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-lg bg-slate-100 p-1">
              {(
                [
                  { id: 'pendientes', label: `Pendientes (${gradingStats.pending})` },
                  { id: 'calificadas', label: `Calificadas (${gradingStats.gradedCount})` },
                  { id: 'todas', label: `Todas (${gradingStats.total})` },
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

            <button
              type="button"
              onClick={async () => {
                await onSyncFromSheets();
                setStatusMsg('Lista de entregas actualizada desde Google Sheets.');
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Actualizar entregas</span>
            </button>
          </div>

          {visibleSubmissions.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No hay entregas en esta categoría.
            </div>
          ) : (
            visibleSubmissions.map((sub) => {
              const current = gradeInputs[sub.id] || {
                puntos: sub.puntos !== undefined ? String(sub.puntos) : '90',
                retro: sub.retroalimentacion || '',
              };
              const tareaLabel = taskLookup.get(String(sub.tarea_id)) || `Tarea (${sub.tarea_id})`;

              return (
                <div key={sub.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                        <ClipboardCheck className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
                        <span>{sub.estudiante_nombre}</span>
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

                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-800">
                    {sub.texto}
                  </div>

                  {/* Quick Score Presets */}
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-700">
                      1. Elige una nota rápida o escribe el puntaje exacto (0–100):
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
                                ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white'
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
                      2. Retroalimentación rápida (opcional):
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
                        setStatusMsg(
                          sync.synced
                            ? `Calificación (${pts}/100) guardada en Google Sheets para ${sub.estudiante_nombre}.`
                            : `Calificación (${pts}/100) guardada localmente para ${sub.estudiante_nombre}.`
                        );
                      }}
                      className="min-h-[42px] rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] whitespace-nowrap"
                    >
                      Guardar nota ({current.puntos || 0}/100)
                    </button>
                  </div>
                </div>
              );
            })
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
                  <CalendarClock className="h-3.5 w-3.5 text-[#1E3A8A]" aria-hidden="true" />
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
                <select
                  value={draftMaxPorGrupo}
                  onChange={(e) => setDraftMaxPorGrupo(Number(e.target.value))}
                  className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800"
                >
                  <option value={5}>Máx. 5 equipos/grupo</option>
                  <option value={6}>Máx. 6 equipos/grupo</option>
                  <option value={8}>Máx. 8 equipos/grupo</option>
                  <option value={10}>Máx. 10 equipos/grupo</option>
                  <option value={0}>Sin límite por grupo</option>
                </select>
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
                            'Guardado localmente. Recuerda pegar el nuevo Code.gs para aplicarlo en el servidor.'
                        );
                      }
                    } catch {
                      setStatusMsg('Control de subidas actualizado en este dispositivo.');
                    } finally {
                      setSavingUploadCfg(false);
                    }
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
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
                              'Todas las entregas fueron enviadas a la papelera de Drive y limpiadas de la hoja.'
                            );
                          } else {
                            setStatusMsg(
                              'Lista limpiada localmente. Si ya habías subido el nuevo Code.gs, revisa la sesión docente.'
                            );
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
              <p className="mt-1 font-mono text-xl font-bold text-[#1E3A8A] tabular-nums">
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

            <button
              type="button"
              onClick={async () => {
                await onSyncFromSheets();
                setStatusMsg('Proyectos finales actualizados desde Google Sheets y Drive.');
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Actualizar proyectos</span>
            </button>
          </div>

          {visibleFinalProjects.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Aún no hay proyectos finales subidos en este filtro.
            </div>
          ) : (
            visibleFinalProjects.map((proj) => {
              const editState = projectRubricEdits[proj.id] || {
                clave:
                  proj.clave && proj.clave.length > 0
                    ? proj.clave.map((c) => {
                        const items = PROJECT_CLAVE_CHECK_ITEMS[c.id] || [];
                        const defaultChecks: Record<string, boolean> = {};
                        items.forEach((it) => {
                          defaultChecks[it.id] = c.checks ? c.checks[it.id] !== false : c.obtenidos >= c.maxPuntos;
                        });
                        return { ...c, checks: c.checks || defaultChecks };
                      })
                    : FINAL_PROJECT_CLAVE_BASE.map((c) => ({
                        ...c,
                        checks: { ...(c.checks || {}) },
                      })),
                retro: proj.retroalimentacion || '',
              };

              const sumTeoria = editState.clave
                .filter((c) => c.bloque === 'teoria')
                .reduce((acc, c) => acc + c.obtenidos, 0);
              const sumPractica = editState.clave
                .filter((c) => c.bloque === 'practica')
                .reduce((acc, c) => acc + c.obtenidos, 0);
              const sumTotal = sumTeoria + sumPractica;

              const updateCriterion = (
                critId: string,
                patch: Partial<ProjectRubricCriterion>
              ) => {
                const updatedClave = editState.clave.map((c) =>
                  c.id === critId ? { ...c, ...patch } : c
                );
                setProjectRubricEdits((prev) => ({
                  ...prev,
                  [proj.id]: { ...editState, clave: updatedClave },
                }));
              };

              const toggleCriterionCheck = (crit: ProjectRubricCriterion, checkId: string) => {
                const items = PROJECT_CLAVE_CHECK_ITEMS[crit.id] || [];
                const nextChecks: Record<string, boolean> = {};
                items.forEach((it) => {
                  const cur = crit.checks ? crit.checks[it.id] !== false : crit.obtenidos >= crit.maxPuntos;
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
                const nextMotivo =
                  wasAutoReason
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
                  key={proj.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5"
                >
                  <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                        <Users className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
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
                            onClick={() =>
                              setReadingProjectId((cur) => (cur === proj.id ? null : proj.id))
                            }
                            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                              isReaderOpen
                                ? 'bg-[#1E3A8A] text-white'
                                : 'bg-blue-50 text-[#1E3A8A] border border-blue-200 hover:bg-blue-100'
                            }`}
                          >
                            {isReaderOpen ? (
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
                          <a
                            href={proj.archivo_download_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Descargar</span>
                          </a>
                        )}

                        {canOpenFile && (
                          <a
                            href={proj.archivo_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            download={
                              proj.archivo_url.startsWith('data:') ? proj.archivo_nombre : undefined
                            }
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                          >
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Abrir en Drive</span>
                          </a>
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
                                      ? `Archivo "${proj.archivo_nombre}" enviado a la papelera de Drive y eliminado de la lista.`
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
                        {proj.nota_total !== undefined ? ` · Nota entregada: ${proj.nota_total}/100` : ''}
                      </span>
                    </div>
                  </div>

                  {/* Moodle Evidence Summary */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <p className="text-xs font-bold text-slate-800">
                      Evidencia automática de interacción en el simulador (Rol Estudiante):
                    </p>
                    <p className="mt-1 text-xs text-slate-700 tabular-nums">
                      Clases: <strong>{proj.evidencia_moodle.clasesCompletadas}/{proj.evidencia_moodle.totalClases}</strong> ·
                      Quizzes: <strong>{proj.evidencia_moodle.cuestionariosHechos}</strong>
                      {proj.evidencia_moodle.promedioCuestionarios !== null
                        ? ` (${proj.evidencia_moodle.promedioCuestionarios}%)`
                        : ''}{' '}
                      · Lab. Phishing: <strong>{proj.evidencia_moodle.laboratorioPhishing ? 'Sí' : 'No'}</strong> ·
                      Foro: <strong>{proj.evidencia_moodle.mensajesForo}</strong> ·
                      Tareas: <strong>{proj.evidencia_moodle.tareasEntregadas}</strong>
                    </p>
                  </div>

                  {/* Split Comfortable Workspace: Document Reader (when open) + Summable Checkbox Rubric */}
                  <div className={isReaderOpen && previewUrl ? 'grid grid-cols-1 gap-5 lg:grid-cols-12' : 'space-y-3'}>
                    {isReaderOpen && previewUrl && (
                      <div className="lg:col-span-6 rounded-xl border border-slate-300 bg-slate-50 overflow-hidden flex flex-col">
                        <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5">
                          <span className="truncate text-xs font-bold text-slate-900">
                            Lectura cómoda · {proj.archivo_nombre}
                          </span>
                          <a
                            href={proj.archivo_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] font-semibold text-[#1E3A8A] hover:underline shrink-0"
                          >
                            Pantalla completa
                          </a>
                        </div>
                        <iframe
                          title={`Visor de ${proj.archivo_nombre}`}
                          src={previewUrl}
                          className="h-[460px] lg:h-[680px] w-full bg-white"
                        />
                        <p className="border-t border-slate-200 bg-white px-4 py-2 text-[11px] text-slate-500">
                          Si Google Drive pide iniciar sesión en el marco, toca <strong>Abrir en Drive</strong> o <strong>Descargar</strong> arriba.
                        </p>
                      </div>
                    )}

                    {/* Interactive Key / La Clave (Checkboxes + Auto-Sum) */}
                    <div className={isReaderOpen && previewUrl ? 'lg:col-span-6 space-y-3' : 'space-y-3'}>
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3">
                        <h4 className="flex items-center gap-1.5 text-xs font-bold text-[#1E3A8A]">
                          <Award className="h-4 w-4" aria-hidden="true" />
                          <span>La Clave · Marca las casillas logradas (suma automática)</span>
                        </h4>
                        <span className="font-mono text-xs font-bold text-[#1E3A8A] tabular-nums">
                          Teoría: {sumTeoria}/40 · Práctica: {sumPractica}/60 · Total: {sumTotal}/100
                        </span>
                      </div>

                      <div className="space-y-3">
                        {editState.clave.map((crit) => {
                          const descontado = Math.max(0, crit.maxPuntos - crit.obtenidos);
                          const checkItems = PROJECT_CLAVE_CHECK_ITEMS[crit.id] || [];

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
                                      ({crit.bloque === 'teoria' ? 'Teoría · 40' : 'Práctica · 60'})
                                    </span>
                                  </p>
                                  <p className="text-[11px] text-slate-600">{crit.descripcion}</p>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const allTrue: Record<string, boolean> = {};
                                      checkItems.forEach((it) => {
                                        allTrue[it.id] = true;
                                      });
                                      updateCriterion(crit.id, {
                                        checks: allTrue,
                                        obtenidos: crit.maxPuntos,
                                        motivoDescuento: crit.motivoDescuento.startsWith('Faltó:')
                                          ? ''
                                          : crit.motivoDescuento,
                                      });
                                    }}
                                    className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                                  >
                                    Máx
                                  </button>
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
                                            className="h-4 w-4 rounded accent-[#1E3A8A] shrink-0"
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

                      <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center">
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
                          className="flex-1 min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            const summary = [
                              `Proyecto Final · ${proj.grupo} (${proj.equipo})`,
                              `Integrantes: ${proj.integrantes}`,
                              `Teoría: ${sumTeoria}/40 | Práctica: ${sumPractica}/60 | Nota Final: ${sumTotal}/100`,
                              ...editState.clave.map(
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
                          onClick={async () => {
                            clearFeedback();
                            setSavingProjectId(proj.id);
                            onGradeFinalProject(
                              proj.id,
                              sumTeoria,
                              sumPractica,
                              editState.clave,
                              editState.retro
                            );
                            try {
                              const res = await gradeFinalProjectInSheets({
                                rol: user.rol,
                                token: user.token,
                                proyectoId: proj.id,
                                notaTeoria: sumTeoria,
                                notaPractica: sumPractica,
                                clave: editState.clave,
                                retroalimentacion: editState.retro,
                              });
                              if (res.ok) {
                                setStatusMsg(
                                  `Nota (${sumTotal}/100) y clave entregadas al equipo ${proj.equipo} (${proj.grupo}) en Google Sheets.`
                                );
                              } else {
                                setErrorMsg(
                                  res.error ||
                                    'Guardado localmente. Actualiza Code.gs v1.7 en Apps Script para sincronizar la entrega.'
                                );
                              }
                            } catch {
                              setStatusMsg(
                                `Calificación (${sumTotal}/100) guardada localmente para ${proj.equipo}.`
                              );
                            } finally {
                              setSavingProjectId(null);
                            }
                          }}
                          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50 whitespace-nowrap"
                        >
                          {savingProjectId === proj.id && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          )}
                          <span>Entregar nota ({sumTotal}/100)</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      {/* TAB 5: SEGURIDAD Y SERVIDOR SHEETS */}
      {section === 'servidor' && (
        <div className="space-y-5">
          {/* Change Professor Password Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-[#1E3A8A]" aria-hidden="true" />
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
                if (sync.synced) {
                  setStatusMsg('Contraseña actualizada en Google Sheets y en este dispositivo.');
                } else {
                  setStatusMsg(
                    'Contraseña guardada en este dispositivo. Para aplicarla también en Google Sheets, copia el nuevo Code.gs abajo e impleméntalo en Apps Script.'
                  );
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
                    className="h-4 w-4 rounded border-slate-300 accent-[#1E3A8A]"
                  />
                  <span>Ver contraseña</span>
                </label>

                <button
                  type="submit"
                  disabled={savingPass || !newProfPass || !confirmProfPass}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
                >
                  {savingPass && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Guardar nueva contraseña</span>
                </button>
              </div>
            </form>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Database className="h-5 w-5 text-[#1E3A8A]" aria-hidden="true" />
              <h3 className="text-base font-bold text-slate-900">
                Enlace de tu Google Apps Script
              </h3>
            </div>
            <p className="text-xs text-slate-600">
              Actualmente la aplicación está conectada a tu implementación <code>/exec</code> mediante protocolo seguro HTTPS.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="url"
                value={scriptUrl}
                onChange={(e) => setScriptUrl(e.target.value)}
                className="flex-1 min-h-[42px] rounded-lg border border-slate-300 px-3 font-mono text-xs text-slate-800"
              />
              <button
                type="button"
                onClick={async () => {
                  clearFeedback();
                  if (!isSafeHttpUrl(scriptUrl)) {
                    setErrorMsg('Ingresa una URL válida que empiece por https://');
                    return;
                  }
                  setAppsScriptUrl(scriptUrl);
                  await onSyncFromSheets();
                  setStatusMsg('URL actualizada y sincronización ejecutada.');
                }}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] whitespace-nowrap"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Guardar y probar
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Código Apps Script blindado (Code.gs v1.7)
                </h3>
                <p className="text-xs text-slate-500">
                  Incluye tokens duraderos para estudiantes y profesor, visor directo de archivos en Drive, protección contra fórmulas y privacidad de entregas. Toca <strong>Copiar Code.gs</strong>, pégalo en <code>script.google.com</code>, guarda, ejecuta <code>configurarDefinitivoIPU</code> una vez y pulsa <strong>Implementar → Gestionar implementaciones → Editar → Nueva versión</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 self-start shrink-0"
              >
                {copiedCode ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-600" />
                    <span>¡Copiado!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    <span>Copiar Code.gs</span>
                  </>
                )}
              </button>
            </div>
            <pre className="max-h-64 overflow-auto rounded-lg border border-slate-200 bg-slate-950 p-4 font-mono text-xs text-slate-100">
              {UPGRADED_APPS_SCRIPT_CODE}
            </pre>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 space-y-2.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-700" aria-hidden="true" />
              <h3 className="text-sm font-bold text-emerald-950">
                Tu Cuenta de Google y Drive están protegidos
              </h3>
            </div>
            <ul className="space-y-1.5 text-xs text-emerald-900 list-disc pl-4">
              <li>
                La aplicación <strong>nunca pide ni guarda tu contraseña de Google</strong> ni lee tu correo Gmail.
              </li>
              <li>
                El permiso de Drive lo ejecuta únicamente tu propio código en <code>script.google.com</code> y solo escribe dentro de la carpeta <em>Proyectos Finales IPU - Informatica 12mo</em>.
              </li>
              <li>
                Al finalizar el curso escolar puedes pulsar <strong>Cerrar Evaluación Final</strong> o archivar la implementación web en Apps Script para cortar todo acceso al instante.
              </li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
