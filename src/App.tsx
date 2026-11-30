import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ClipboardList,
  GraduationCap,
  Home,
  LogOut,
  MessageSquare,
  RefreshCw,
  Send,
  Shield,
  Users,
  Award,
  ChevronRight,
  SlidersHorizontal,
} from 'lucide-react';
import {
  APP_VERSION,
  CYBERSECURITY_COURSE,
  INITIAL_FORUM_POSTS,
  INITIAL_PARTICIPANTS,
  INITIAL_SUBMISSIONS,
  INSTITUTION_NAME,
  PROFESSOR_NAME,
} from './data/cybersecurityCourse';
import {
  fetchCoursesFromSheets,
  fetchForumFromSheets,
  fetchSubmissionsFromSheets,
  tryExtendedAction,
} from './services/appsScriptApi';
import type {
  Course,
  ForumPost,
  QuizAttempt,
  Submission,
  UserSession,
} from './types/moodle';
import { LoginView } from './components/LoginView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { PasswordLab } from './components/PasswordLab';
import { QuizPlayer } from './components/QuizPlayer';
import { TeacherPanel } from './components/TeacherPanel';

type MainView = 'inicio' | 'curso' | 'foro' | 'notas' | 'docente';
type CourseTab = 'contenido' | 'tareas' | 'foro' | 'calificaciones' | 'participantes';

const STORAGE_KEYS = {
  session: 'aula_ipu_session_v1',
  completedLessons: 'aula_ipu_completed_lessons_v1',
  quizAttempts: 'aula_ipu_quiz_attempts_v1',
  labDone: 'aula_ipu_lab_done_v1',
  submissions: 'aula_ipu_submissions_v1',
  forum: 'aula_ipu_forum_v1',
  extraCourses: 'aula_ipu_extra_courses_v1',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [user, setUser] = useState<UserSession | null>(() =>
    readStorage<UserSession | null>(STORAGE_KEYS.session, null)
  );
  const [mainView, setMainView] = useState<MainView>('inicio');
  const [courseTab, setCourseTab] = useState<CourseTab>('contenido');
  const [sheetsCourses, setSheetsCourses] = useState<Course[]>([]);
  const [extraCourses, setExtraCourses] = useState<Course[]>(() =>
    readStorage<Course[]>(STORAGE_KEYS.extraCourses, [])
  );
  const [selectedCourseId, setSelectedCourseId] = useState<string | number>(
    CYBERSECURITY_COURSE.id
  );
  const [selectedLessonId, setSelectedLessonId] = useState<string>('clase-1');
  const [syncing, setSyncing] = useState(false);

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

  const [assignmentDraft, setAssignmentDraft] = useState('');
  const [assignmentNotice, setAssignmentNotice] = useState<string | null>(null);
  const [forumDraft, setForumDraft] = useState('');
  const [courseFilter, setCourseFilter] = useState<'todos' | 'ciberseguridad'>('todos');

  useEffect(() => {
    try {
      if (user) localStorage.setItem(STORAGE_KEYS.session, JSON.stringify(user));
      else localStorage.removeItem(STORAGE_KEYS.session);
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
      localStorage.setItem(STORAGE_KEYS.extraCourses, JSON.stringify(extraCourses));
    } catch {
      // Ignore storage error
    }
  }, [completedLessons, quizAttempts, labCompleted, submissions, forumPosts, extraCourses]);

  const syncFromSheets = useCallback(async () => {
    if (!user) return;
    setSyncing(true);
    try {
      if (user.source === 'sheets') {
        const remote = await fetchCoursesFromSheets(user.id, user.rol);
        setSheetsCourses(remote);
      }

      const remoteSubs = await fetchSubmissionsFromSheets('ciberseguridad-ipu');
      if (remoteSubs) {
        setSubmissions(
          remoteSubs.map((r) => ({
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
          }))
        );
      }

      const remoteForum = await fetchForumFromSheets('ciberseguridad-ipu');
      if (remoteForum && remoteForum.length > 0) {
        setForumPosts([
          ...INITIAL_FORUM_POSTS,
          ...remoteForum.map((f) => ({
            id: `remote-${f.id}`,
            curso_id: f.curso_id,
            autor: f.autor,
            rol: f.rol,
            fecha: f.fecha,
            mensaje: f.mensaje,
          })),
        ]);
      }
    } catch {
      // Keep cached data silently when offline
    } finally {
      setSyncing(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      void syncFromSheets();
    }
  }, [user, syncFromSheets]);

  const allCourses = useMemo(() => {
    const merged: Course[] = [CYBERSECURITY_COURSE];
    const seenTitles = new Set<string>([CYBERSECURITY_COURSE.titulo.toLowerCase()]);

    extraCourses.forEach((ec) => {
      if (!seenTitles.has(ec.titulo.toLowerCase())) {
        merged.push(ec);
        seenTitles.add(ec.titulo.toLowerCase());
      } else if (ec.id === CYBERSECURITY_COURSE.id) {
        merged[0] = ec;
      }
    });

    sheetsCourses.forEach((sc) => {
      const key = sc.titulo.toLowerCase();
      if (key.includes('ciberseguridad')) {
        // Merge remote metadata into rich Cybersecurity simulator course
        merged[0] = {
          ...merged[0],
          origen: 'sheets',
          codigo: sc.codigo,
        };
      } else if (!seenTitles.has(key)) {
        merged.push(sc);
        seenTitles.add(key);
      }
    });

    return merged;
  }, [sheetsCourses, extraCourses]);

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

  const cyberProgress = useMemo(() => {
    const lessonsTotal = CYBERSECURITY_COURSE.clases.length;
    const doneLessons = CYBERSECURITY_COURSE.clases.filter((c) =>
      completedLessons.includes(c.id)
    ).length;
    const quiz1Done = quizAttempts['clase-1'] ? 1 : 0;
    const quiz2Done = quizAttempts['clase-2'] ? 1 : 0;
    const hasMySubmission = submissions.some(
      (s) =>
        user &&
        (String(s.estudiante_id) === String(user.id) || s.estudiante_nombre === user.nombre)
    )
      ? 1
      : 0;

    const totalSteps = lessonsTotal + 3; // 2 classes + 2 quizzes + 1 task
    const completedSteps = doneLessons + quiz1Done + quiz2Done + hasMySubmission;
    return Math.round((completedSteps / totalSteps) * 100);
  }, [completedLessons, quizAttempts, submissions, user]);

  if (!user) {
    return (
      <>
        <LoginView
          onLoginSuccess={(loggedUser) => {
            setUser(loggedUser);
            setMainView('inicio');
          }}
        />
        <OfflineIndicator />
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
    setCourseTab('contenido');
    setMainView('curso');
  };

  const handleSubmitAssignment = async (e: React.FormEvent, tareaId: string | number) => {
    e.preventDefault();
    if (!assignmentDraft.trim()) return;

    const newSub: Submission = {
      id: `sub-${Date.now()}`,
      tarea_id: tareaId,
      curso_id: activeCourse.id,
      estudiante_id: user.id,
      estudiante_nombre: user.nombre,
      texto: assignmentDraft.trim(),
      fecha: new Date().toLocaleDateString('es-ES', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }),
      estado: 'Enviado para calificar',
    };

    setSubmissions((prev) => [newSub, ...prev]);
    setAssignmentDraft('');

    const syncRes = await tryExtendedAction({
      accion: 'entregarTarea',
      tareaId,
      estudianteId: user.id,
      estudianteNombre: user.nombre,
      grupo: user.grupo || '',
      texto: newSub.texto,
    });

    setAssignmentNotice(
      syncRes.synced
        ? 'Tarea entregada y guardada en Google Sheets.'
        : 'Tarea entregada en el buzón del Aula Virtual (guardada localmente).'
    );
  };

  const handlePostForum = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forumDraft.trim()) return;

    const post: ForumPost = {
      id: `foro-${Date.now()}`,
      curso_id: activeCourse.id,
      autor: user.nombre,
      rol: user.rol,
      fecha: 'Ahora mismo',
      mensaje: forumDraft.trim(),
    };

    setForumPosts((prev) => [...prev, post]);
    setForumDraft('');

    await tryExtendedAction({
      accion: 'publicarForo',
      cursoId: activeCourse.id,
      autor: user.nombre,
      rol: user.rol,
      mensaje: post.mensaje,
    });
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

  const handleGradeSubmission = (
    submissionId: string,
    puntos: number,
    retroalimentacion: string
  ) => {
    setSubmissions((prev) =>
      prev.map((s) =>
        s.id === submissionId
          ? { ...s, estado: 'Calificado', puntos, retroalimentacion }
          : s
      )
    );
  };

  const myQuiz1 = quizAttempts['clase-1'];
  const myQuiz2 = quizAttempts['clase-2'];
  const mySubmission = submissions.find(
    (s) => s.estudiante_nombre.trim().toLowerCase() === user.nombre.trim().toLowerCase()
  );

  const visibleCourses =
    courseFilter === 'ciberseguridad'
      ? allCourses.filter((c) => c.titulo.toLowerCase().includes('ciberseguridad'))
      : allCourses;

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-20 md:pb-10">
      {/* Desktop Top Bar (3-Zone Contract) & Mobile Compact Header */}
      <header className="sticky top-0 z-30 h-14 border-b border-slate-200 bg-white/95 backdrop-blur-md md:h-16">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 md:gap-8">
          {/* Zone 1: Single-line Brand Title */}
          <button
            type="button"
            onClick={() => setMainView('inicio')}
            className="flex items-center gap-2.5 text-left font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            <Shield className="h-5 w-5 text-[#1E3A8A]" aria-hidden="true" />
            <span className="truncate max-w-[190px] sm:max-w-none">{INSTITUTION_NAME}</span>
          </button>

          {/* Zone 2: Concise Desktop Nav Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setMainView('inicio')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 ${
                mainView === 'inicio' ? 'text-[#1E3A8A] font-semibold' : ''
              }`}
            >
              Área personal
            </button>
            <button
              type="button"
              onClick={() => setMainView('curso')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 ${
                mainView === 'curso' ? 'text-[#1E3A8A] font-semibold' : ''
              }`}
            >
              Curso actual
            </button>
            <button
              type="button"
              onClick={() => setMainView('foro')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 ${
                mainView === 'foro' ? 'text-[#1E3A8A] font-semibold' : ''
              }`}
            >
              Foro
            </button>
            <button
              type="button"
              onClick={() => setMainView('notas')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 ${
                mainView === 'notas' ? 'text-[#1E3A8A] font-semibold' : ''
              }`}
            >
              Calificaciones
            </button>
            {user.rol === 'profesor' && (
              <button
                type="button"
                onClick={() => setMainView('docente')}
                className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 ${
                  mainView === 'docente' ? 'text-[#1E3A8A] font-semibold' : ''
                }`}
              >
                Panel Docente
              </button>
            )}
          </nav>

          {/* Zone 3: Install + Logout */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="header" />
            <button
              type="button"
              onClick={() => setUser(null)}
              aria-label="Cerrar sesión"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Salir</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
        {/* VIEW: INICIO / ÁREA PERSONAL */}
        {mainView === 'inicio' && (
          <div className="space-y-8">
            {/* Welcome Header */}
            <section className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  {INSTITUTION_NAME} · {user.rol === 'profesor' ? 'Docente Titular' : 'Estudiante'} ·{' '}
                  {user.source === 'sheets' ? 'Sincronizado con Google Sheets' : 'Modo Práctica Local'}
                </p>
                <h1 className="mt-1 font-display text-2xl font-bold text-slate-900 sm:text-3xl">
                  Hola, {user.nombre}
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {user.source === 'sheets' && (
                  <button
                    type="button"
                    onClick={() => void syncFromSheets()}
                    disabled={syncing}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                    <span>Actualizar cursos</span>
                  </button>
                )}
                {user.rol === 'profesor' && (
                  <button
                    type="button"
                    onClick={() => setMainView('docente')}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF]"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>Gestionar aula</span>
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
                <p className="mt-1 font-display text-2xl font-bold text-[#1E3A8A] tabular-nums">
                  {cyberProgress}%
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">Cuestionarios resueltos</p>
                <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
                  {(myQuiz1 ? 1 : 0) + (myQuiz2 ? 1 : 0)} / 2
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">Tareas entregadas</p>
                <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
                  {user.rol === 'profesor' ? submissions.length : mySubmission ? 1 : 0}
                </p>
              </div>
            </section>

            {/* Courses Grid */}
            <section className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Mis cursos disponibles
                </h2>
                <div className="inline-flex rounded-lg bg-slate-100 p-1 self-start">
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
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {visibleCourses.map((course) => {
                  const isCyber = course.titulo.toLowerCase().includes('ciberseguridad');
                  const progress = isCyber ? cyberProgress : 0;

                  return (
                    <article
                      key={String(course.id)}
                      className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-slate-300 sm:p-6"
                    >
                      <div>
                        <p className="text-xs font-medium text-slate-500">
                          {course.codigo} · {course.profesor} · {course.clases.length} clases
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
                              className="h-full bg-[#1E3A8A] transition-all duration-300"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleOpenCourse(course)}
                          className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] active:scale-[0.99] transition"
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

        {/* VIEW: CURSO (SIMULADOR MOODLE) */}
        {mainView === 'curso' && (
          <div className="space-y-6">
            {/* Course Header */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
              <p className="text-xs font-medium text-slate-500">
                {INSTITUTION_NAME} · {activeCourse.codigo} · {activeCourse.profesor}
              </p>
              <div className="mt-1 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h1 className="font-display text-2xl font-bold text-slate-900">
                  {activeCourse.titulo}
                </h1>
                {activeCourse.id === CYBERSECURITY_COURSE.id && (
                  <span className="font-mono text-xs font-semibold text-[#1E3A8A] tabular-nums">
                    Avance general: {cyberProgress}%
                  </span>
                )}
              </div>

              {/* Moodle Course Tabs */}
              <div className="mt-5 flex gap-1 overflow-x-auto border-b border-slate-200 pb-0">
                {(
                  [
                    { id: 'contenido', label: 'Curso y Clases' },
                    { id: 'tareas', label: 'Tareas' },
                    { id: 'foro', label: 'Foro' },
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
                        ? 'border-[#1E3A8A] text-[#1E3A8A]'
                        : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Course Tab: Contenido & Clases */}
            {courseTab === 'contenido' && (
              <>
                {activeCourse.clases.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
                    <BookOpen className="mx-auto h-8 w-8 text-slate-400" />
                    <h3 className="mt-3 text-base font-bold text-slate-900">
                      Este curso aún no tiene clases publicadas
                    </h3>
                    <p className="mt-1 text-sm text-slate-600">
                      {user.rol === 'profesor'
                        ? 'Puedes agregar clases desde el Panel Docente.'
                        : 'El profesor publicará las clases próximamente, o entra al curso de Ciberseguridad.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleOpenCourse(CYBERSECURITY_COURSE)}
                      className="mt-4 min-h-[42px] rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF]"
                    >
                      Ir al curso Ciberseguridad
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
                    {/* Sidebar Index of Lessons */}
                    <aside className="space-y-2 lg:col-span-4">
                      <h2 className="px-1 text-xs font-bold tracking-wide text-slate-500">
                        TEMARIO DEL CURSO
                      </h2>
                      {activeCourse.clases.map((lesson) => {
                        const isDone = completedLessons.includes(lesson.id);
                        const isSelected = activeLesson?.id === lesson.id;
                        return (
                          <button
                            key={lesson.id}
                            type="button"
                            onClick={() => setSelectedLessonId(lesson.id)}
                            className={`flex w-full min-h-[56px] items-start justify-between gap-3 rounded-xl border p-3.5 text-left transition ${
                              isSelected
                                ? 'border-[#1E3A8A] bg-blue-50/60'
                                : 'border-slate-200 bg-white hover:bg-slate-50'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-slate-500">
                                Clase {lesson.numero} · {lesson.duracion}
                              </p>
                              <p className="mt-0.5 text-sm font-bold text-slate-900">
                                {lesson.titulo.replace(/^Clase \d+:\s*/, '')}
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
                    </aside>

                    {/* Active Lesson Content */}
                    {activeLesson && (
                      <div className="space-y-6 lg:col-span-8">
                        <article className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 space-y-6">
                          <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-start sm:justify-between">
                            <div>
                              <p className="text-xs font-medium text-slate-500">
                                {PROFESSOR_NAME} · Duración estimada: {activeLesson.duracion}
                              </p>
                              <h2 className="mt-1 font-display text-xl font-bold text-slate-900 sm:text-2xl">
                                {activeLesson.titulo}
                              </h2>
                              <p className="mt-2 text-sm text-slate-600">{activeLesson.resumen}</p>
                            </div>
                          </div>

                          <div className="space-y-6">
                            {activeLesson.contenido.map((sec, i) => (
                              <section key={i} className="space-y-2.5">
                                <h3 className="font-display text-base font-bold text-slate-900">
                                  {sec.subtitulo}
                                </h3>
                                <p className="text-sm leading-relaxed text-slate-700">{sec.texto}</p>
                                {sec.puntosClave && (
                                  <ul className="space-y-2 pt-1">
                                    {sec.puntosClave.map((pt, j) => (
                                      <li
                                        key={j}
                                        className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700"
                                      >
                                        {pt}
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </section>
                            ))}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                            <button
                              type="button"
                              onClick={() => toggleLessonComplete(activeLesson.id)}
                              className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
                                completedLessons.includes(activeLesson.id)
                                  ? 'border border-emerald-300 bg-emerald-50 text-emerald-800'
                                  : 'bg-[#1E3A8A] text-white hover:bg-[#1E40AF]'
                              }`}
                            >
                              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                              <span>
                                {completedLessons.includes(activeLesson.id)
                                  ? 'Clase completada'
                                  : 'Marcar clase como completada'}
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

                        {/* Interactive Cybersecurity Lab on Class 2 */}
                        {activeLesson.tieneLaboratorio && (
                          <PasswordLab
                            labCompleted={labCompleted}
                            onLabCompleted={() => setLabCompleted(true)}
                          />
                        )}

                        {/* Lesson Quiz */}
                        {activeLesson.quiz && activeLesson.quiz.length > 0 && (
                          <QuizPlayer
                            key={activeLesson.id}
                            lessonId={activeLesson.id}
                            lessonTitle={activeLesson.titulo}
                            questions={activeLesson.quiz}
                            previousAttempt={quizAttempts[activeLesson.id]}
                            onSaveAttempt={(attempt) =>
                              setQuizAttempts((prev) => ({
                                ...prev,
                                [attempt.lessonId]: attempt,
                              }))
                            }
                          />
                        )}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            {/* Course Tab: Tareas */}
            {courseTab === 'tareas' && (
              <div className="space-y-5">
                {activeCourse.tareas.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                    No hay tareas asignadas en este curso.
                  </div>
                ) : (
                  activeCourse.tareas.map((tarea) => (
                    <div
                      key={String(tarea.id)}
                      className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5"
                    >
                      <div>
                        <p className="text-xs font-medium text-slate-500">
                          Entrega: {tarea.fecha_entrega} · Valor: {tarea.puntos} puntos
                        </p>
                        <h3 className="mt-1 font-display text-lg font-bold text-slate-900">
                          {tarea.titulo}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-slate-700">
                          {tarea.instrucciones}
                        </p>
                      </div>

                      {mySubmission && (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
                            <span>Tu entrega más reciente · {mySubmission.fecha}</span>
                            <span>
                              {mySubmission.estado}
                              {mySubmission.puntos !== undefined
                                ? ` · ${mySubmission.puntos}/100 pts`
                                : ''}
                            </span>
                          </div>
                          <p className="mt-2 text-sm text-emerald-950">{mySubmission.texto}</p>
                          {mySubmission.retroalimentacion && (
                            <p className="mt-2 border-t border-emerald-200 pt-2 text-xs">
                              <strong>Comentario del profesor:</strong>{' '}
                              {mySubmission.retroalimentacion}
                            </p>
                          )}
                        </div>
                      )}

                      <form
                        onSubmit={(e) => void handleSubmitAssignment(e, tarea.id)}
                        className="space-y-3 border-t border-slate-200 pt-4"
                      >
                        <label
                          htmlFor="assignment-text"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Escribir o actualizar entrega en línea
                        </label>
                        <textarea
                          id="assignment-text"
                          rows={4}
                          value={assignmentDraft}
                          onChange={(e) => setAssignmentDraft(e.target.value)}
                          placeholder="Redacta aquí tus 3 medidas de seguridad y su explicación..."
                          className="w-full rounded-xl border border-slate-300 p-3.5 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-hidden"
                        />
                        {assignmentNotice && (
                          <p className="text-xs font-medium text-emerald-700">{assignmentNotice}</p>
                        )}
                        <button
                          type="submit"
                          disabled={!assignmentDraft.trim()}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#1E3A8A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
                        >
                          <ClipboardList className="h-4 w-4" aria-hidden="true" />
                          <span>Enviar entrega al profesor</span>
                        </button>
                      </form>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Course Tab: Foro */}
            {courseTab === 'foro' && (
              <ForumSection
                posts={forumPosts}
                draft={forumDraft}
                onDraftChange={setForumDraft}
                onSubmit={handlePostForum}
              />
            )}

            {/* Course Tab: Calificaciones */}
            {courseTab === 'calificaciones' && (
              <GradesSection
                user={user}
                quiz1={myQuiz1}
                quiz2={myQuiz2}
                labCompleted={labCompleted}
                submission={mySubmission}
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
                    {INSTITUTION_NAME} · Grupo de estudio
                  </p>
                </div>
                <div className="divide-y divide-slate-200">
                  {INITIAL_PARTICIPANTS.map((p) => (
                    <div
                      key={String(p.id)}
                      className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-[#1E3A8A]">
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
                Foro de Novedades y Debate
              </h1>
              <p className="text-xs text-slate-500">
                Curso Ciberseguridad · {PROFESSOR_NAME}
              </p>
            </div>
            <ForumSection
              posts={forumPosts}
              draft={forumDraft}
              onDraftChange={setForumDraft}
              onSubmit={handlePostForum}
            />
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
                onClick={() => void syncFromSheets()}
                disabled={syncing}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span>Actualizar notas</span>
              </button>
            </div>
            <GradesSection
              user={user}
              quiz1={myQuiz1}
              quiz2={myQuiz2}
              labCompleted={labCompleted}
              submission={mySubmission}
            />
          </div>
        )}

        {/* VIEW: PANEL DOCENTE */}
        {mainView === 'docente' && user.rol === 'profesor' && (
          <TeacherPanel
            user={user}
            courses={allCourses}
            submissions={submissions}
            onAddCourse={(course) => setExtraCourses((prev) => [...prev, course])}
            onAddLesson={handleAddLesson}
            onGradeSubmission={handleGradeSubmission}
            onSyncFromSheets={syncFromSheets}
          />
        )}

        <footer className="mt-10 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 text-xs text-slate-400">
          <span>
            {INSTITUTION_NAME} · Simulador Moodle · <strong className="font-mono text-slate-500">{APP_VERSION}</strong>
          </span>
          <button
            type="button"
            onClick={async () => {
              if ('serviceWorker' in navigator) {
                const reg = await navigator.serviceWorker.getRegistration();
                if (reg) {
                  await reg.update();
                }
              }
              window.location.reload();
            }}
            className="font-medium text-slate-500 underline-offset-2 hover:text-slate-700 hover:underline"
          >
            Buscar actualización
          </button>
        </footer>
      </main>

      {/* Mobile Bottom Tab Bar (Thumb Zone) */}
      <nav
        aria-label="Navegación principal móvil"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden pb-safe"
      >
        <div className="grid h-16 grid-cols-4 items-center">
          <button
            type="button"
            onClick={() => setMainView('inicio')}
            className={`flex h-full flex-col items-center justify-center gap-1 ${
              mainView === 'inicio' ? 'text-[#1E3A8A] font-semibold' : 'text-slate-500'
            }`}
          >
            <Home className="h-5 w-5" aria-hidden="true" />
            <span className="text-[11px]">Inicio</span>
          </button>

          <button
            type="button"
            onClick={() => setMainView('curso')}
            className={`flex h-full flex-col items-center justify-center gap-1 ${
              mainView === 'curso' ? 'text-[#1E3A8A] font-semibold' : 'text-slate-500'
            }`}
          >
            <GraduationCap className="h-5 w-5" aria-hidden="true" />
            <span className="text-[11px]">Curso</span>
          </button>

          <button
            type="button"
            onClick={() => setMainView('foro')}
            className={`flex h-full flex-col items-center justify-center gap-1 ${
              mainView === 'foro' ? 'text-[#1E3A8A] font-semibold' : 'text-slate-500'
            }`}
          >
            <MessageSquare className="h-5 w-5" aria-hidden="true" />
            <span className="text-[11px]">Foro</span>
          </button>

          {user.rol === 'profesor' ? (
            <button
              type="button"
              onClick={() => setMainView('docente')}
              className={`flex h-full flex-col items-center justify-center gap-1 ${
                mainView === 'docente' ? 'text-[#1E3A8A] font-semibold' : 'text-slate-500'
              }`}
            >
              <Users className="h-5 w-5" aria-hidden="true" />
              <span className="text-[11px]">Docente</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setMainView('notas')}
              className={`flex h-full flex-col items-center justify-center gap-1 ${
                mainView === 'notas' ? 'text-[#1E3A8A] font-semibold' : 'text-slate-500'
              }`}
            >
              <Award className="h-5 w-5" aria-hidden="true" />
              <span className="text-[11px]">Notas</span>
            </button>
          )}
        </div>
      </nav>

      <OfflineIndicator />
    </div>
  );
}

interface ForumSectionProps {
  posts: ForumPost[];
  draft: string;
  onDraftChange: (v: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

const ForumSection: React.FC<ForumSectionProps> = ({
  posts,
  draft,
  onDraftChange,
  onSubmit,
}) => (
  <div className="space-y-5">
    <div className="space-y-3">
      {posts.map((post) => (
        <article
          key={post.id}
          className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span className="font-bold text-slate-900">
              {post.autor} · {post.rol === 'profesor' ? 'Profesor' : 'Estudiante'}
            </span>
            <span>{post.fecha}</span>
          </div>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-700">{post.mensaje}</p>
        </article>
      ))}
    </div>

    <form
      onSubmit={onSubmit}
      className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3"
    >
      <label htmlFor="forum-reply" className="block text-xs font-semibold text-slate-700">
        Participar en el debate del curso
      </label>
      <textarea
        id="forum-reply"
        rows={3}
        value={draft}
        onChange={(e) => onDraftChange(e.target.value)}
        placeholder="Comparte tu experiencia o duda con el profesor y tus compañeros..."
        className="w-full rounded-lg border border-slate-300 p-3 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-hidden"
      />
      <button
        type="submit"
        disabled={!draft.trim()}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
      >
        <Send className="h-4 w-4" aria-hidden="true" />
        <span>Publicar respuesta</span>
      </button>
    </form>
  </div>
);

interface GradesSectionProps {
  user: UserSession;
  quiz1?: QuizAttempt;
  quiz2?: QuizAttempt;
  labCompleted: boolean;
  submission?: Submission;
}

const GradesSection: React.FC<GradesSectionProps> = ({
  user,
  quiz1,
  quiz2,
  labCompleted,
  submission,
}) => {
  const q1Score = quiz1 ? Math.round((quiz1.score / quiz1.total) * 100) : null;
  const q2Score = quiz2 ? Math.round((quiz2.score / quiz2.total) * 100) : null;
  const labScore = labCompleted ? 100 : null;
  const subScore = submission?.puntos ?? null;

  const validScores = [q1Score, q2Score, labScore, subScore].filter(
    (s): s is number => s !== null
  );
  const average = validScores.length
    ? Math.round(validScores.reduce((a, b) => a + b, 0) / validScores.length)
    : null;

  const rows = [
    {
      actividad: 'Cuestionario · Clase 1 (Tríada CIA y Amenazas)',
      estado: quiz1 ? `Completado (${quiz1.fecha})` : 'Pendiente',
      nota: q1Score !== null ? `${q1Score} / 100` : '—',
    },
    {
      actividad: 'Laboratorio · Detector de Phishing (Clase 2)',
      estado: labCompleted ? 'Completado' : 'Pendiente',
      nota: labScore !== null ? `${labScore} / 100` : '—',
    },
    {
      actividad: 'Cuestionario · Clase 2 (Contraseñas y Phishing)',
      estado: quiz2 ? `Completado (${quiz2.fecha})` : 'Pendiente',
      nota: q2Score !== null ? `${q2Score} / 100` : '—',
    },
    {
      actividad: 'Tarea 1 · Auditoría básica de seguridad',
      estado: submission ? submission.estado : 'Sin entregar',
      nota: subScore !== null ? `${subScore} / 100` : 'Pendiente',
    },
  ];

  return (
    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            Resumen de calificaciones · Ciberseguridad
          </h3>
          <p className="text-xs text-slate-500">Estudiante: {user.nombre}</p>
        </div>
        <div className="text-right">
          <p className="text-xs text-slate-500">Promedio acumulado</p>
          <p className="font-mono text-lg font-bold text-[#1E3A8A] tabular-nums">
            {average !== null ? `${average} / 100` : 'Sin notas aún'}
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
            <tr>
              <th className="px-5 py-3">Actividad evaluable</th>
              <th className="px-5 py-3">Estado</th>
              <th className="px-5 py-3 text-right">Calificación</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {rows.map((r) => (
              <tr key={r.actividad} className="hover:bg-slate-50">
                <td className="px-5 py-3.5 font-medium text-slate-900">{r.actividad}</td>
                <td className="px-5 py-3.5 text-xs text-slate-600">{r.estado}</td>
                <td className="px-5 py-3.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                  {r.nota}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
