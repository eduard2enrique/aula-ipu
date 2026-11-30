import React, { useState } from 'react';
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
} from 'lucide-react';
import { UPGRADED_APPS_SCRIPT_CODE } from '../data/cybersecurityCourse';
import {
  createCourseInSheets,
  getAppsScriptUrl,
  setAppsScriptUrl,
  setLocalProfessorPassword,
  tryExtendedAction,
} from '../services/appsScriptApi';
import type { Course, Submission, UserSession } from '../types/moodle';

interface TeacherPanelProps {
  user: UserSession;
  courses: Course[];
  submissions: Submission[];
  onAddCourse: (course: Course) => void;
  onAddLesson: (
    courseId: string | number,
    titulo: string,
    resumen: string,
    contenidoTexto: string
  ) => void;
  onGradeSubmission: (submissionId: string, puntos: number, retroalimentacion: string) => void;
  onSyncFromSheets: () => Promise<void>;
}

export const TeacherPanel: React.FC<TeacherPanelProps> = ({
  user,
  courses,
  submissions,
  onAddCourse,
  onAddLesson,
  onGradeSubmission,
  onSyncFromSheets,
}) => {
  const [section, setSection] = useState<'cursos' | 'entregas' | 'servidor'>('cursos');
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [creatingCourse, setCreatingCourse] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [targetCourseId, setTargetCourseId] = useState<string | number>(
    courses[0]?.id || 'ciberseguridad-ipu'
  );
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonSummary, setLessonSummary] = useState('');
  const [lessonBody, setLessonBody] = useState('');

  const [gradeInputs, setGradeInputs] = useState<
    Record<string, { puntos: string; retro: string }>
  >({});

  const [scriptUrl, setScriptUrl] = useState(getAppsScriptUrl());
  const [copiedCode, setCopiedCode] = useState(false);
  const [newProfPass, setNewProfPass] = useState('');
  const [confirmProfPass, setConfirmProfPass] = useState('');
  const [savingPass, setSavingPass] = useState(false);

  const hasCyberInSheets = courses.some(
    (c) => c.origen === 'sheets' && c.titulo.toLowerCase().includes('ciberseguridad')
  );

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setCreatingCourse(true);
    setStatusMsg(null);

    try {
      const res = await createCourseInSheets({
        titulo: newTitle.trim(),
        descripcion: newDesc.trim() || 'Curso creado por Prof. Eduardo Sanamé Durán',
        usuarioId: user.id,
        rol: user.rol,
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
      });

      setNewTitle('');
      setNewDesc('');
      setStatusMsg(
        res.ok
          ? 'Curso guardado en tu Google Sheet y añadido al aula.'
          : 'Curso añadido localmente en este dispositivo.'
      );
      if (res.ok) {
        await onSyncFromSheets();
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
    setStatusMsg(null);
    try {
      const res = await createCourseInSheets({
        titulo: 'Ciberseguridad',
        descripcion:
          'Curso introductorio de Ciberseguridad (IPU Antonio López Fernández · Prof. Eduardo Sanamé Durán).',
        usuarioId: user.id,
        rol: user.rol,
      });
      if (res.ok) {
        setStatusMsg('El curso Ciberseguridad ya quedó registrado en tu Google Sheet.');
        await onSyncFromSheets();
      } else {
        setStatusMsg(res.error || 'No se pudo registrar en Google Sheets.');
      }
    } catch {
      setStatusMsg('Error de conexión al intentar escribir en Google Sheets.');
    } finally {
      setCreatingCourse(false);
    }
  };

  const handleCreateLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lessonTitle.trim() || !lessonBody.trim()) return;
    onAddLesson(
      targetCourseId,
      lessonTitle.trim(),
      lessonSummary.trim() || 'Nueva clase publicada por el profesor.',
      lessonBody.trim()
    );
    await tryExtendedAction({
      accion: 'crearMaterial',
      rol: user.rol,
      cursoId: targetCourseId,
      titulo: lessonTitle.trim(),
      tipo: 'clase',
      contenido: lessonBody.trim(),
    });
    setLessonTitle('');
    setLessonSummary('');
    setLessonBody('');
    setStatusMsg('Clase añadida al temario del curso.');
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(UPGRADED_APPS_SCRIPT_CODE);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      setStatusMsg('Selecciona y copia el código manualmente desde el cuadro inferior.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            Panel Docente · Prof. Eduardo Sanamé Durán
          </h2>
          <p className="text-xs text-slate-500">
            Administra cursos, publica clases, califica entregas y conecta tu Google Sheet
          </p>
        </div>

        <div className="inline-flex rounded-lg bg-slate-100 p-1 self-start">
          <button
            type="button"
            onClick={() => setSection('cursos')}
            className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
              section === 'cursos'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Cursos y Clases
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
            Entregas ({submissions.length})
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
            Servidor Sheets
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-medium text-[#1E3A8A]">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{statusMsg}</span>
        </div>
      )}

      {section === 'cursos' && (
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
              <h3 className="text-base font-bold text-slate-900">Añadir clase o recurso</h3>
            </div>
            <form onSubmit={handleCreateLesson} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Curso destino</label>
                <select
                  value={String(targetCourseId)}
                  onChange={(e) => setTargetCourseId(e.target.value)}
                  className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E3A8A] focus:outline-hidden"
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
      )}

      {section === 'entregas' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-slate-500">
              Las entregas enviadas por tus estudiantes aparecen aquí cuando tu Apps Script está actualizado.
            </p>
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
          {submissions.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Aún no hay entregas de tareas registradas.
            </div>
          ) : (
            submissions.map((sub) => {
              const current = gradeInputs[sub.id] || {
                puntos: sub.puntos !== undefined ? String(sub.puntos) : '95',
                retro: sub.retroalimentacion || '',
              };

              return (
                <div key={sub.id} className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <ClipboardCheck className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
                      <span>{sub.estudiante_nombre}</span>
                    </div>
                    <span className="text-xs font-medium text-slate-500">
                      {sub.fecha} · {sub.estado}
                      {sub.puntos !== undefined ? ` · ${sub.puntos}/100 pts` : ''}
                    </span>
                  </div>
                  <p className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-800">
                    {sub.texto}
                  </p>

                  <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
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
                      className="w-24 min-h-[40px] rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums"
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
                      placeholder="Retroalimentación para el estudiante..."
                      className="flex-1 min-h-[40px] rounded-lg border border-slate-300 px-3 text-sm"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const pts = Math.max(0, Math.min(100, Number(current.puntos) || 0));
                        onGradeSubmission(sub.id, pts, current.retro);
                        await tryExtendedAction({
                          accion: 'calificarEntrega',
                          rol: user.rol,
                          entregaId: sub.id,
                          puntos: pts,
                          retroalimentacion: current.retro,
                        });
                        setStatusMsg(`Calificación guardada para ${sub.estudiante_nombre}.`);
                      }}
                      className="min-h-[40px] rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] whitespace-nowrap"
                    >
                      Calificar entrega
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {section === 'servidor' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Database className="h-5 w-5 text-[#1E3A8A]" aria-hidden="true" />
              <h3 className="text-base font-bold text-slate-900">
                Enlace de tu Google Apps Script
              </h3>
            </div>
            <p className="text-xs text-slate-600">
              Actualmente la aplicación está conectada directamente a tu implementación `/exec`. Si
              actualizas tu script y generas una nueva URL, cámbiala aquí:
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

          {/* Change Professor Password Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-[#1E3A8A]" aria-hidden="true" />
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Cambiar contraseña de profesor
                </h3>
                <p className="text-xs text-slate-500">
                  Usa una clave segura de al menos 8 caracteres (letras y números) para evitar avisos de contraseña débil.
                </p>
              </div>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (newProfPass.trim().length < 8) {
                  setStatusMsg('La contraseña debe tener al menos 8 caracteres.');
                  return;
                }
                if (newProfPass !== confirmProfPass) {
                  setStatusMsg('Las contraseñas no coinciden.');
                  return;
                }
                setSavingPass(true);
                setLocalProfessorPassword(newProfPass);
                const sync = await tryExtendedAction({
                  accion: 'cambiarClave',
                  rol: user.rol,
                  nuevaClave: newProfPass.trim(),
                });
                setSavingPass(false);
                setNewProfPass('');
                setConfirmProfPass('');
                setStatusMsg(
                  sync.synced
                    ? 'Contraseña actualizada en Google Sheets y en este dispositivo.'
                    : 'Contraseña actualizada en este dispositivo. Recuerda pegar Code.gs en Apps Script para sincronizarla también en Google Sheets.'
                );
              }}
              className="grid grid-cols-1 gap-3 sm:grid-cols-2"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Nueva contraseña segura
                </label>
                <input
                  type="password"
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
                  type="password"
                  value={confirmProfPass}
                  onChange={(e) => setConfirmProfPass(e.target.value)}
                  placeholder="Repite la nueva contraseña"
                  className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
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

          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Código Apps Script ampliado (Code.gs)
                </h3>
                <p className="text-xs text-slate-500">
                  Después de tocar <strong>Copiar Code.gs</strong>, abre <code>script.google.com</code>, pega este código reemplazando el anterior, guarda, ejecuta <code>configurarDefinitivoIPU</code> una vez y da a <strong>Implementar → Gestionar implementaciones → Editar → Nueva versión</strong>.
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
        </div>
      )}
    </div>
  );
};
