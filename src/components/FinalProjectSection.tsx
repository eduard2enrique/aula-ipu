import React, { useEffect, useState } from 'react';
import {
  CheckSquare,
  Download,
  FileText,
  FileUp,
  FolderCheck,
  GraduationCap,
  KeyRound,
  Loader2,
  Lock,
  ShieldAlert,
  Square,
  Users,
  Award,
  CalendarClock,
  Camera,
  CheckCircle2,
  RefreshCw,
  BookOpen,
} from 'lucide-react';
import {
  calculatePregunta4Base20,
  FINAL_PROJECT_CLAVE_BASE,
  FINAL_PROJECT_DOC_PARAMS_BASE100,
  PREGUNTA_4_TEXTO,
  PROJECT_CLAVE_CHECK_ITEMS,
  PROJECT_REFERENCE_PATTERN,
  PROJECT_REQUIRED_SECTIONS,
  STUDENT_GROUPS,
} from '../data/cybersecurityCourse';
import {
  authenticateStudentGroupWithSheets,
  uploadFinalProjectToDrive,
  validateFinalProjectFile,
  type ValidatedProjectFile,
} from '../services/appsScriptApi';
import type {
  FinalProjectSubmission,
  MoodleEvidenceSnapshot,
  UploadControlConfig,
  UserSession,
} from '../types/moodle';
import { ModernSelect } from './ModernSelect';

interface FinalProjectSectionProps {
  user: UserSession;
  evidence: MoodleEvidenceSnapshot;
  finalProjects: FinalProjectSubmission[];
  uploadConfig: UploadControlConfig;
  selectedTeam?: string;
  onChangeTeam?: (team: string) => void;
  defaultUploaderName?: string;
  defaultMembers?: string;
  onChangeUploaderName?: (name: string) => void;
  onAddFinalProject: (project: FinalProjectSubmission) => void;
  onUpgradeSession: (session: UserSession) => void;
  onRefreshUpload?: () => Promise<void>;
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

function normText(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, '');
}

function parseTeamMembers(raw: string): string[] {
  if (!raw.trim()) return [];
  return raw
    .split(/[,;\n]+|\s+y\s+/i)
    .map((part) => part.replace(/^\s*(?:\d+[.)-]|[-•*])\s*/, '').trim())
    .filter((part) => part.length >= 2);
}

function formatDeadlineDisplay(isoOrLocal: string): string {
  if (!isoOrLocal) return '';
  const ms = Date.parse(isoOrLocal);
  if (Number.isNaN(ms)) return isoOrLocal;
  return new Date(ms).toLocaleString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const FinalProjectSection: React.FC<FinalProjectSectionProps> = ({
  user,
  evidence,
  finalProjects,
  uploadConfig,
  selectedTeam,
  onChangeTeam,
  defaultUploaderName,
  defaultMembers,
  onChangeUploaderName,
  onAddFinalProject,
  onUpgradeSession,
  onRefreshUpload,
}) => {
  const [subTab, setSubTab] = useState<'guia' | 'patron' | 'evidencia' | 'entrega'>('guia');
  const [patternSelfChecks, setPatternSelfChecks] = useState<Record<string, boolean>>({});
  const [coverWhiteSheetPenalty, setCoverWhiteSheetPenalty] = useState<boolean>(false);

  // Upload form state
  const lockedStudentGroup = user.rol === 'estudiante' && user.grupo ? user.grupo : '';
  const [grupo, setGrupo] = useState<string>(lockedStudentGroup || STUDENT_GROUPS[0]);
  const [localEquipo, setLocalEquipo] = useState<string>(selectedTeam || TEAM_OPTIONS[0]);
  const equipo = selectedTeam || localEquipo;
  const setEquipo = (nextTeam: string) => {
    setLocalEquipo(nextTeam);
    onChangeTeam?.(nextTeam);
  };
  const [subidoPor, setSubidoPor] = useState(defaultUploaderName || user.jefeEquipo || '');
  const [expectedTeamSize, setExpectedTeamSize] = useState<number>(5);
  const [integrantes, setIntegrantes] = useState(defaultMembers || user.integrantes || '');

  useEffect(() => {
    if (!subidoPor && (defaultUploaderName || user.jefeEquipo)) {
      setSubidoPor(defaultUploaderName || user.jefeEquipo || '');
    }
    if (!integrantes && (defaultMembers || user.integrantes)) {
      setIntegrantes(defaultMembers || user.integrantes || '');
    }
  }, [defaultUploaderName, defaultMembers, user.jefeEquipo, user.integrantes, subidoPor, integrantes]);
  const [comentario, setComentario] = useState('');
  const [selectedFile, setSelectedFile] = useState<ValidatedProjectFile | null>(null);
  const [uploading, setUploading] = useState(false);
  const [refreshingUpload, setRefreshingUpload] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadStage, setUploadStage] = useState('');
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [preChecks, setPreChecks] = useState({
    portada: false,
    desarrollo: false,
    anexos: false,
  });

  // Inline server reconnect state when user landed in local mode or older Apps Script without token
  const [reconnectClave, setReconnectClave] = useState('');
  const [reconnecting, setReconnecting] = useState(false);
  const [reconnectMsg, setReconnectMsg] = useState<string | null>(null);

  const activeGroup = lockedStudentGroup || grupo;

  const groupProjects = finalProjects.filter(
    (p) => normText(p.grupo) === normText(activeGroup)
  );

  const deadlineMs = uploadConfig.fechaLimite ? Date.parse(uploadConfig.fechaLimite) : NaN;
  const isPastDeadline = !Number.isNaN(deadlineMs) && Date.now() > deadlineMs;
  const isClosedByTeacher = !uploadConfig.abierta;
  const isGroupClosed = (uploadConfig.gruposCerrados || []).some(
    (g) => normText(g) === normText(activeGroup)
  );
  const maxPorGrupo = uploadConfig.maxPorGrupo ?? 8;
  const isGroupFull = maxPorGrupo > 0 && groupProjects.length >= maxPorGrupo;
  const isTeamAlreadySubmitted = groupProjects.some(
    (p) => normText(p.equipo) === normText(equipo)
  );
  const isStudentUnauthenticated = user.source !== 'sheets';
  const uploadsLocked = isClosedByTeacher || isGroupClosed || isPastDeadline || isGroupFull;
  const detectedMembers = parseTeamMembers(integrantes);
  const membersCount = detectedMembers.length;
  const membersDiff = membersCount - expectedTeamSize;

  const preg4Score20 = calculatePregunta4Base20(evidence);
  const resolvedForoPts4 =
    typeof evidence.foroPuntosBase4 === 'number'
      ? evidence.foroPuntosBase4
      : Math.min(4, Math.max(0, evidence.mensajesForo) * 2);

  const evidenceChecklist = [
    {
      label: 'Sesión iniciada como estudiante del grupo',
      done: user.rol === 'estudiante' ? user.source === 'sheets' : true,
      detail:
        user.rol === 'profesor'
          ? 'Vista del profesor titular'
          : user.source === 'sheets'
          ? `Conectado (${user.grupo || user.nombre})`
          : 'Inicia sesión con la contraseña real de tu grupo',
    },
    {
      label: 'Quizzes en Moodle (hasta 8 pts de Pregunta 4)',
      done: evidence.cuestionariosHechos >= 1,
      detail:
        evidence.cuestionariosHechos > 0
          ? `${evidence.cuestionariosHechos} de 6 hecho(s)${
              evidence.promedioCuestionarios !== null
                ? ` · Promedio ${evidence.promedioCuestionarios}%`
                : ''
            }`
          : '0 de 6 cuestionarios respondidos',
    },
    {
      label: 'Tareas enviadas y evaluadas (hasta 8 pts de Pregunta 4)',
      done: evidence.tareasEntregadas >= 1,
      detail:
        evidence.tareasEntregadas > 0
          ? `${evidence.tareasEntregadas} de 6 entregada(s)${
              evidence.promedioTareas !== undefined && evidence.promedioTareas !== null
                ? ` · Promedio ${evidence.promedioTareas}%`
                : ''
            }`
          : '0 de 6 entregas registradas',
    },
    {
      label: 'Foro de debate por parámetros (hasta 4 pts de Pregunta 4)',
      done: resolvedForoPts4 > 0 || evidence.mensajesForo >= 1,
      detail: `${resolvedForoPts4} / 4 pts · ${evidence.mensajesForo} aporte(s) publicado(s)${
        evidence.foroCalificadoPorDocente ? ' (recalificado por profesor)' : ' (por parámetros)'
      }`,
    },
  ];

  const handleSelectFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    setUploadStatus(null);
    setUploadProgress(null);
    setUploadStage('');
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const validated = await validateFinalProjectFile(file);
      setSelectedFile(validated);
      setUploadStatus(`Archivo listo: ${validated.fileName} (${validated.sizeLabel}).`);
    } catch (err) {
      setSelectedFile(null);
      setUploadError(err instanceof Error ? err.message : 'Archivo no válido.');
    }
  };

  const handleSubmitProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    setUploadStatus(null);

    if (isClosedByTeacher || isGroupClosed) {
      setUploadError(
        isGroupClosed
          ? `El profesor cerró temporalmente las subidas para el grupo ${activeGroup}.`
          : 'El profesor cerró la recepción de proyectos finales.'
      );
      return;
    }
    if (isPastDeadline) {
      setUploadError('El plazo límite configurado por el profesor ya venció.');
      return;
    }
    if (isGroupFull) {
      setUploadError(
        `El grupo ${activeGroup} ya alcanzó el límite de ${maxPorGrupo} entregas permitidas.`
      );
      return;
    }
    if (isTeamAlreadySubmitted) {
      setUploadError(
        `${equipo} de ${activeGroup} ya tiene una entrega registrada. Si necesitan cambiar el archivo, pídanle al profesor que elimine la anterior.`
      );
      return;
    }

    if (isStudentUnauthenticated) {
      setUploadError(
        'Debes iniciar sesión conectado al servidor con la contraseña de tu grupo para subir el proyecto.'
      );
      return;
    }

    if (!subidoPor.trim()) {
      setUploadError(
        'Escribe el nombre del jefe de equipo o estudiante que está realizando la entrega.'
      );
      return;
    }
    if (!integrantes.trim() || membersCount === 0) {
      setUploadError('Escribe los nombres y apellidos de los integrantes del equipo separados por coma (,).');
      return;
    }
    if (membersDiff < 0) {
      const faltan = Math.abs(membersDiff);
      setUploadError(
        `Falta${faltan === 1 ? '' : 'n'} ${faltan} integrante${faltan === 1 ? '' : 's'} por escribir (${membersCount} de ${expectedTeamSize}). Agrégalo${faltan === 1 ? '' : 's'} separado${faltan === 1 ? '' : 's'} por coma, o si tu equipo tiene menos estudiantes, cambia "Cantidad real" arriba.`
      );
      return;
    }
    if (membersDiff > 0) {
      setUploadError(
        `Sobra${membersDiff === 1 ? '' : 'n'} ${membersDiff} integrante${membersDiff === 1 ? '' : 's'} en la lista (${membersCount} escritos para ${expectedTeamSize}). Revisa las comas o cambia "Cantidad real" arriba a ${membersCount} si es un equipo cargado.`
      );
      return;
    }
    if (!selectedFile) {
      setUploadError(
        'Adjunta tu proyecto en Word (.doc/.docx), PDF (.pdf) o PowerPoint (.ppt/.pptx).'
      );
      return;
    }

    const uploaderLabel = `${subidoPor.trim()} (${activeGroup})`;
    const formattedMembers =
      expectedTeamSize !== 5
        ? `${detectedMembers.join(', ')} (${membersCount} integrantes)`
        : detectedMembers.join(', ');

    setUploading(true);
    setUploadProgress(5);
    setUploadStage('Validando sesión y archivo...');
    try {
      const res = await uploadFinalProjectToDrive(
        {
          token: user.token,
          cursoId: 'ciberseguridad-ipu',
          grupo: activeGroup,
          equipo,
          integrantes: formattedMembers,
          subidoPor: uploaderLabel,
          comentario: comentario.trim(),
          archivoNombre: selectedFile.fileName,
          archivoTipo: selectedFile.mimeType,
          archivoTamano: selectedFile.sizeLabel,
          archivoBase64: selectedFile.base64,
          evidenciaMoodle: evidence,
        },
        (pct, stage) => {
          setUploadProgress(pct);
          setUploadStage(stage);
        }
      );

      if (res.ok) {
        setUploadProgress(100);
        setUploadStage('¡Archivo guardado en el buzón privado del profesor!');
        const savedEntry: FinalProjectSubmission = {
          id: res.id || `pf-${Date.now()}`,
          curso_id: 'ciberseguridad-ipu',
          grupo: activeGroup,
          equipo,
          integrantes: formattedMembers,
          subido_por: uploaderLabel,
          comentario: comentario.trim() || undefined,
          archivo_nombre: selectedFile.fileName,
          archivo_url: user.rol === 'profesor' ? res.archivo_url || '' : '',
          archivo_tipo: selectedFile.mimeType,
          archivo_tamano: selectedFile.sizeLabel,
          evidencia_moodle: evidence,
          fecha:
            res.fecha ||
            new Date().toLocaleDateString('es-ES', {
              day: '2-digit',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            }),
          estado: 'Enviado para calificar',
          clave: FINAL_PROJECT_CLAVE_BASE.map((c) => ({ ...c })),
        };
        onAddFinalProject(savedEntry);
        setSubidoPor('');
        setExpectedTeamSize(5);
        setIntegrantes('');
        setComentario('');
        setSelectedFile(null);
        setPreChecks({ portada: false, desarrollo: false, anexos: false });
        setUploadStatus(
          `¡Entrega confirmada! ${equipo} (${activeGroup}) subió "${selectedFile.fileName}" (${selectedFile.sizeLabel}) al buzón privado del profesor.`
        );
      } else {
        setUploadProgress(null);
        setUploadStage('');
        setUploadError(
          res.error ||
            'No se pudo completar la subida en el servidor. Verifica el estado de entrega o tu sesión.'
        );
      }
    } catch (err) {
      setUploadProgress(null);
      setUploadStage('');
      const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
      const errMsg =
        err instanceof Error && err.message && !err.message.toLowerCase().includes('failed to fetch')
          ? err.message
          : '';
      setUploadError(
        isOffline
          ? 'Tu dispositivo aparece sin conexión a internet. Conéctate para enviar el archivo al profesor.'
          : errMsg ||
              'No se pudo completar la conexión con el servidor del aula en este momento. Inténtalo de nuevo en unos segundos o prueba con un archivo PDF más ligero.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleRefreshUploadState = async () => {
    setRefreshingUpload(true);
    setUploadError(null);
    setUploadProgress(null);
    setUploadStage('');
    try {
      if (onRefreshUpload) {
        await onRefreshUpload();
      }
      setUploadStatus(
        'Subida refrescada con el servidor. Si tu archivo ya aparece abajo no hace falta reenviarlo; si no, pulsa Enviar.'
      );
    } catch {
      setUploadError(
        'No se pudo refrescar la conexión todavía. Espera unos segundos de mejor señal y vuelve a pulsar Refrescar subida.'
      );
    } finally {
      setRefreshingUpload(false);
    }
  };

  const handleReconnectGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reconnectClave.trim()) return;
    setReconnecting(true);
    setReconnectMsg(null);
    try {
      const upgraded = await authenticateStudentGroupWithSheets(
        activeGroup,
        reconnectClave,
        user.nombre.replace(/\s*\([^)]*\)$/, '')
      );
      if (!upgraded || upgraded.source !== 'sheets') {
        setReconnectMsg(
          'No se pudo validar tu sesión con el servidor del aula. Intenta nuevamente.'
        );
        return;
      }
      onUpgradeSession(upgraded);
      setReconnectClave('');
      setReconnectMsg('¡Conexión verificada! Ya puedes adjuntar y enviar el proyecto.');
    } catch (err) {
      setReconnectMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo verificar el grupo en el servidor. Revisa tu conexión o la contraseña.'
      );
    } finally {
      setReconnecting(false);
    }
  };

  const visibleProjects =
    user.rol === 'profesor'
      ? finalProjects
      : finalProjects.filter(
          (p) => !user.grupo || normText(p.grupo) === normText(user.grupo)
        );

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs font-semibold text-[#0F6CBF]">
              EVALUACIÓN FINAL · INFORMÁTICA 12° GRADO · 100 PUNTOS
            </p>
            <h2 className="mt-1 font-display text-xl font-bold text-slate-900 sm:text-2xl">
              Proyecto Final: Moodle, plataforma de teleformación
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Nota total: <strong className="tabular-nums">40 pts Informe digital</strong> (incluye 20 pts de la Pregunta 4 en Moodle) +{' '}
              <strong className="tabular-nums">60 pts Exposición oral</strong> = 100 pts finales.
            </p>
          </div>

          <a
            href="./assets/aistudio/trabajo_final_inform_tica_12mo_grado_1d4433c6.pdf"
            target="_blank"
            rel="noopener noreferrer"
            download="Proyecto_Final_Informatica_12mo.pdf"
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 shrink-0 self-start"
          >
            <Download className="h-4 w-4 text-[#0F6CBF]" aria-hidden="true" />
            <span>Descargar guía oficial (PDF)</span>
          </a>
        </div>

        {/* Always-visible Deadline & Reception Status Strip across all sub-tabs */}
        <div
          className={`flex flex-col gap-2 rounded-xl border px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between ${
            isClosedByTeacher || isGroupClosed || isPastDeadline
              ? 'border-red-200 bg-red-50/70 text-red-900'
              : isGroupFull
              ? 'border-amber-200 bg-amber-50/70 text-amber-900'
              : 'border-blue-200 bg-blue-50/60 text-slate-800'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <CalendarClock
              className={`mt-0.5 h-4 w-4 shrink-0 ${
                isClosedByTeacher || isGroupClosed || isPastDeadline
                  ? 'text-red-600'
                  : 'text-[#0F6CBF]'
              }`}
              aria-hidden="true"
            />
            <div>
              <span className="font-bold">
                Fecha límite de entrega:{' '}
                {uploadConfig.fechaLimite
                  ? formatDeadlineDisplay(uploadConfig.fechaLimite)
                  : 'Fin del período académico (sin cierre horario fijo)'}
              </span>
              <span className="mx-1.5 text-slate-400">·</span>
              <span>
                {isClosedByTeacher
                  ? 'Recepción cerrada por el profesor'
                  : isGroupClosed
                  ? `Subidas cerradas para ${activeGroup}`
                  : isPastDeadline
                  ? 'Plazo vencido'
                  : isGroupFull
                  ? `Cupo completo en ${activeGroup} (${groupProjects.length}/${maxPorGrupo})`
                  : maxPorGrupo > 0
                  ? `Recepción abierta (${groupProjects.length}/${maxPorGrupo} entregas en ${activeGroup})`
                  : `Recepción abierta para ${activeGroup}`}
              </span>
            </div>
          </div>
          {subTab !== 'entrega' && (
            <button
              type="button"
              onClick={() => setSubTab('entrega')}
              className="self-start sm:self-center font-semibold text-[#0F6CBF] hover:underline whitespace-nowrap shrink-0"
            >
              Ir a subir entrega →
            </button>
          )}
        </div>

        {/* Sub-navigation */}
        <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setSubTab('guia')}
            className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-semibold transition ${
              subTab === 'guia'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            1. Estructura y Clave (40+60)
          </button>
          <button
            type="button"
            onClick={() => setSubTab('patron')}
            className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-semibold transition ${
              subTab === 'patron'
                ? 'bg-white text-[#0F6CBF] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            2. Guía Patrón (Medirse)
          </button>
          <button
            type="button"
            onClick={() => setSubTab('evidencia')}
            className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-semibold transition ${
              subTab === 'evidencia'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            3. Pregunta 4 (Mi Evidencia)
          </button>
          <button
            type="button"
            onClick={() => setSubTab('entrega')}
            className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-semibold transition ${
              subTab === 'entrega'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            4. Subir Proyecto y Ver Nota ({visibleProjects.length})
          </button>
        </div>
      </div>

      {/* SUBTAB 1: ESTRUCTURA, PREGUNTAS Y LA CLAVE */}
      {subTab === 'guia' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-6">
            {/* Estructura obligatoria del proyecto */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-3">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-[#0F6CBF]" aria-hidden="true" />
                <h3 className="font-display text-base font-bold text-slate-900">
                  Estructura obligatoria del documento (lo que no debe faltar)
                </h3>
              </div>
              <div className="space-y-2">
                {PROJECT_REQUIRED_SECTIONS.map((sec) => (
                  <div
                    key={sec.titulo}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5"
                  >
                    <p className="text-xs font-bold text-slate-900">{sec.titulo}</p>
                    <p className="mt-0.5 text-xs text-slate-600">{sec.detalle}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Desarrollo: Preguntas 1 a 4 */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
              <h3 className="font-display text-base font-bold text-slate-900">
                Desarrollo: preguntas obligatorias (1 a la 4)
              </h3>
              <ol className="space-y-3 text-sm text-slate-700 list-decimal pl-5">
                <li>¿Qué es una plataforma de teleformación? ¿Qué es Moodle?</li>
                <li>¿Cuáles son las características de Moodle y sus métodos interactivos o de acceso?</li>
                <li>¿Por qué su uso en Cuba? ¿Qué relación tiene con la brecha digital?</li>
                <li>{PREGUNTA_4_TEXTO.replace(/^4\.\s*/, '')}</li>
              </ol>

              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs leading-relaxed text-[#0F6CBF]">
                <strong>Importante para la exposición:</strong> participan los 5 integrantes con su guión expositivo, defendiendo su documento y explicando su experiencia práctica como estudiantes dentro de este simulador.
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setSubTab('patron')}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#0F6CBF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B5699]"
                >
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                  <span>Abrir Guía Patrón (Medir mi trabajo)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('evidencia')}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-[#0F6CBF] hover:bg-blue-100"
                >
                  <GraduationCap className="h-4 w-4" aria-hidden="true" />
                  <span>Ver mi evidencia de la Pregunta 4</span>
                </button>
              </div>
            </div>
          </div>

          {/* Rubric Preview */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4 lg:col-span-6 self-start">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-slate-900">
                Clave oficial de calificación (100 puntos)
              </h3>
              <span className="font-mono text-xs font-bold text-[#0F6CBF] tabular-nums">
                40 Informe + 60 Oral = 100 pts
              </span>
            </div>

            <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#0F6CBF]">
                  Apartados del Informe Digital (escala 100 pts → equivale a 40 pts finales)
                </p>
                <span className="font-mono text-[11px] font-bold text-[#0F6CBF] tabular-nums">
                  40 pts máx.
                </span>
              </div>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {FINAL_PROJECT_DOC_PARAMS_BASE100.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-blue-100 bg-white px-2.5 py-1.5 text-[11px]"
                  >
                    <span className="text-slate-700 truncate">{p.label}</span>
                    <span className="font-mono font-bold text-[#0F6CBF] tabular-nums shrink-0">
                      {p.maxPuntos} pts
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              {FINAL_PROJECT_CLAVE_BASE.map((item) => (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900">
                      {item.titulo}{' '}
                      <span className="font-normal text-slate-500">
                        ({item.bloque === 'teoria' ? 'Archivo 100→40' : 'Exposición Oral'})
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">{item.descripcion}</p>
                  </div>
                  <span className="font-mono text-xs font-bold text-slate-900 tabular-nums shrink-0">
                    {item.maxPuntos} pts
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 2: GUÍA PATRÓN PARA AUTOEVALUACIÓN ESTUDIANTIL */}
      {subTab === 'patron' && (() => {
        const selfScore100 = PROJECT_REFERENCE_PATTERN.reduce((acc, pat) => {
          if (pat.id === 'preg4') return acc + preg4Score20;
          if (!patternSelfChecks[pat.id]) return acc;
          if (pat.id === 'portada' && coverWhiteSheetPenalty) {
            return acc + Math.max(0, pat.maxPuntos - 3);
          }
          return acc + pat.maxPuntos;
        }, 0);
        const selfScore40 = Math.round(((selfScore100 * 40) / 100) * 10) / 10;

        return (
          <div className="space-y-5">
            <div className="rounded-2xl border border-blue-200 bg-white p-5 sm:p-6 space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#0F6CBF]">
                    <BookOpen className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      Guía Patrón de Referencia · Mide tu Proyecto antes de subirlo
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      El profesor compara cada entrega contra este patrón completo (100 pts → base 40). Marca cada apartado que ya cumplas en tu archivo para comprobar tu puntaje estimado antes de enviar.
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-right shrink-0">
                  <p className="text-[11px] font-semibold text-[#0F6CBF]">Tu autoevaluación estimada</p>
                  <p className="font-mono text-lg font-bold text-[#0F6CBF] tabular-nums">
                    {selfScore100}/100 → {selfScore40}/40 pts
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950">
                <strong>Atención antes de entregar:</strong> si la portada está en <strong>hoja blanca sin diseño</strong> se descuentan <strong>-3 puntos</strong>; tampoco se aceptan respuestas cortas tipo <em>"Moodle es una plataforma y ya"</em> ni solo nombrar herramientas (<em>"foro, quiz y ya"</em>) sin explicarlas.
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {PROJECT_REFERENCE_PATTERN.map((pat) => {
                const isPreg4 = pat.id === 'preg4';
                const checked = isPreg4 ? preg4Score20 >= 12 : Boolean(patternSelfChecks[pat.id]);
                const earned = isPreg4
                  ? preg4Score20
                  : checked
                  ? pat.id === 'portada' && coverWhiteSheetPenalty
                    ? Math.max(0, pat.maxPuntos - 3)
                    : pat.maxPuntos
                  : 0;

                return (
                  <div
                    key={pat.id}
                    className={`rounded-2xl border p-4 sm:p-5 space-y-3 transition ${
                      checked
                        ? 'border-emerald-200 bg-emerald-50/30'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">{pat.titulo}</p>
                        <p className="mt-0.5 text-xs text-slate-600">{pat.criterioCompleto}</p>
                      </div>
                      <span className="rounded-md bg-blue-50 border border-blue-200 px-2 py-0.5 font-mono text-xs font-bold text-[#0F6CBF] tabular-nums shrink-0">
                        {earned}/{pat.maxPuntos} pts
                      </span>
                    </div>

                    <div>
                      <p className="text-[11px] font-bold text-slate-700">Requisitos obligatorios:</p>
                      <ul className="mt-1 space-y-1 text-xs text-slate-700 list-disc pl-4">
                        {pat.obligatorio.map((req) => (
                          <li key={req}>{req}</li>
                        ))}
                      </ul>
                    </div>

                    <p className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-950">
                      <strong>Qué te resta puntos:</strong> {pat.alertaSuperficial}
                    </p>

                    <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-700">
                      <strong>Ejemplo modelo:</strong> {pat.ejemploModelo}
                    </p>

                    {!isPreg4 ? (
                      <div className="space-y-2 border-t border-slate-200 pt-2.5">
                        <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setPatternSelfChecks((prev) => ({
                                ...prev,
                                [pat.id]: e.target.checked,
                              }))
                            }
                            className="h-4 w-4 rounded border-slate-300 text-[#0F6CBF]"
                          />
                          <span>Ya revisé mi archivo y cumplo este apartado</span>
                        </label>

                        {pat.id === 'portada' && checked && (
                          <label className="flex cursor-pointer items-center gap-2 pl-6 text-[11px] font-medium text-amber-900">
                            <input
                              type="checkbox"
                              checked={coverWhiteSheetPenalty}
                              onChange={(e) => setCoverWhiteSheetPenalty(e.target.checked)}
                              className="h-3.5 w-3.5 rounded border-amber-400 text-amber-600"
                            />
                            <span>Mi portada está en hoja blanca simple sin diseño (-3 pts → 7/10)</span>
                          </label>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-2.5 text-xs">
                        <span className="text-slate-600">
                          Se calcula con tus <strong>Quizzes + Tareas + Foro</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => setSubTab('evidencia')}
                          className="font-semibold text-[#0F6CBF] hover:underline"
                        >
                          Ver mi evidencia →
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <p className="text-xs text-slate-700">
                ¿Tu documento ya cumple todos los requisitos de la Guía Patrón? Pasa a subirlo en formato Word, PDF o PowerPoint.
              </p>
              <button
                type="button"
                onClick={() => setSubTab('entrega')}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#0F6CBF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B5699]"
              >
                <FileUp className="h-4 w-4" aria-hidden="true" />
                <span>Ir a Subir Proyecto Final</span>
              </button>
            </div>
          </div>
        );
      })()}

      {/* SUBTAB 3: PREGUNTA 4 STUDENT EVIDENCE CHECKLIST */}
      {subTab === 'evidencia' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4 lg:col-span-7">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#0F6CBF]">
                  <GraduationCap className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Pregunta 4 · Tu evidencia en Rol Estudiante
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{PREGUNTA_4_TEXTO}</p>
                </div>
              </div>
              <div className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-right shrink-0">
                <p className="text-[11px] font-semibold text-[#0F6CBF]">Nota acumulada Preg. 4</p>
                <p className="font-mono text-lg font-bold text-[#0F6CBF] tabular-nums">
                  {preg4Score20} / 20 pts
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              {evidenceChecklist.map((item) => (
                <div
                  key={item.label}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
                    item.done
                      ? 'border-emerald-200 bg-emerald-50/70'
                      : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900">{item.label}</p>
                    <p className="text-[11px] text-slate-600 tabular-nums">{item.detail}</p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-bold shrink-0 ${
                      item.done ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>{item.done ? 'Listo' : 'Pendiente'}</span>
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-1">
              <button
                type="button"
                onClick={() => setSubTab('entrega')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0F6CBF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B5699]"
              >
                <FileUp className="h-4 w-4" aria-hidden="true" />
                <span>Ir a Subir Proyecto y Ver Nota</span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4 lg:col-span-5">
            <div className="flex items-center gap-2">
              <Camera className="h-5 w-5 text-[#0F6CBF]" aria-hidden="true" />
              <h3 className="font-display text-base font-bold text-slate-900">
                Capturas sugeridas para Anexos
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-slate-600">
              Para respaldar tus <strong>20 puntos de la Pregunta 4</strong> (quizzes y tareas del Moodle) y tus <strong>Anexos</strong>, incluye capturas reales de tu equipo usando esta plataforma:
            </p>
            <ul className="space-y-2 text-xs text-slate-700">
              <li className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                1. Pantalla de entrada o Área personal con tu grupo autenticado.
              </li>
              <li className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                2. Lectura de una clase o documento PDF publicado por el profesor.
              </li>
              <li className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                3. Resultado de un cuestionario autocalificable o laboratorio de phishing.
              </li>
              <li className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                4. Participación del equipo en el Foro de debate y entrega de tarea/proyecto.
              </li>
            </ul>
          </div>
        </div>
      )}

      {/* SUBTAB 3: SUBIR PROYECTO FINAL + VER CLAVE DESGLOSADA */}
      {subTab === 'entrega' && (
        <div className="space-y-6">
          {/* Upload Status / Lock Banner */}
          {isClosedByTeacher ? (
            <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-900">
              <Lock className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
              <div>
                <p className="font-bold">Subida de archivos cerrada por el profesor</p>
                <p className="mt-0.5">
                  El docente cerró la recepción de proyectos finales. Aquí abajo puedes consultar las entregas y notas de tu grupo.
                </p>
              </div>
            </div>
          ) : isGroupClosed ? (
            <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-900">
              <Lock className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
              <div>
                <p className="font-bold">Subidas cerradas para el grupo {activeGroup}</p>
                <p className="mt-0.5">
                  El profesor trancó las subidas para tu grupo. Si tu equipo necesita entregar o corregir un archivo, avísale directamente en clase.
                </p>
              </div>
            </div>
          ) : isPastDeadline ? (
            <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-900">
              <CalendarClock className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
              <div>
                <p className="font-bold">
                  Plazo límite vencido ({formatDeadlineDisplay(uploadConfig.fechaLimite)})
                </p>
                <p className="mt-0.5">
                  La fecha límite de entrega ha terminado y el sistema bloqueó nuevas subidas automáticamente.
                </p>
              </div>
            </div>
          ) : isGroupFull ? (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              <Lock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
              <div>
                <p className="font-bold">
                  Cupo completo en {activeGroup} ({groupProjects.length}/{maxPorGrupo} entregas)
                </p>
                <p className="mt-0.5">
                  Ya se alcanzó el máximo de archivos permitidos para este grupo. Si hubo una subida errónea, pide al profesor que la elimine.
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-[#0F6CBF]">
              <CalendarClock className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-bold">
                  Recepción abierta para {activeGroup}
                  {maxPorGrupo > 0
                    ? ` · Cupos usados: ${groupProjects.length}/${maxPorGrupo}`
                    : ''}
                  {uploadConfig.fechaLimite
                    ? ` · Límite: ${formatDeadlineDisplay(uploadConfig.fechaLimite)}`
                    : ''}
                </p>
                <p className="mt-0.5">
                  Solo <strong>1 representante (jefe de equipo u otro integrante)</strong> sube el archivo por equipo. Queda guardado de forma privada únicamente para el profesor.
                </p>
              </div>
            </div>
          )}

          {/* Upload Box */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <FileUp className="h-5 w-5 text-[#0F6CBF]" aria-hidden="true" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Subir Proyecto Final del Equipo (Word, PDF o PowerPoint)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Asegúrate de que el archivo incluya portada estética (título, integrantes, grupo, escuela), desarrollo amplio (1–4), conclusiones, recomendaciones y anexos.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSubTab('patron')}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-[#0F6CBF] hover:bg-blue-100 shrink-0"
              >
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Revisar Guía Patrón</span>
              </button>
            </div>

            {isStudentUnauthenticated && !uploadsLocked && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-3 text-xs text-amber-950">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                  <div className="space-y-1">
                    <p className="font-bold">
                      Sesión en modo práctica local (subida aún sin verificar)
                    </p>
                    <p className="text-amber-900">
                      {user.authNote ||
                        'Tu entrada actual se validó solo en el teléfono sin confirmar con el servidor del aula. Conecta tu grupo para habilitar la subida.'}
                    </p>
                  </div>
                </div>

                {user.rol === 'estudiante' && (
                  <form
                    onSubmit={(e) => void handleReconnectGroup(e)}
                    className="flex flex-col gap-2 sm:flex-row sm:items-center"
                  >
                    <div className="relative flex-1">
                      <KeyRound
                        className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-amber-700"
                        aria-hidden="true"
                      />
                      <input
                        type="password"
                        value={reconnectClave}
                        onChange={(e) => setReconnectClave(e.target.value)}
                        placeholder={`Escribe la contraseña de ${activeGroup} para verificar conexión`}
                        className="w-full min-h-[40px] rounded-lg border border-amber-300 bg-white pr-3 pl-8 text-xs text-slate-900"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={reconnecting || !reconnectClave.trim()}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[#0F6CBF] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0B5699] disabled:opacity-50 whitespace-nowrap"
                    >
                      {reconnecting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <span>Conectar y habilitar subida</span>
                    </button>
                  </form>
                )}

                {reconnectMsg && (
                  <p className="font-semibold text-amber-950">{reconnectMsg}</p>
                )}
              </div>
            )}

            {/* Automatic Moodle Interaction Evidence Card */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-800">
                  Evidencia automática para la Pregunta 4 (Quiz + Foro + Tarea):
                </p>
                <span className="rounded-md bg-[#0F6CBF] px-2.5 py-0.5 font-mono text-[11px] font-bold text-white tabular-nums">
                  Preg. 4 estimada: {calculatePregunta4Base20(evidence)} / 20 pts
                </span>
              </div>
              <div className="mt-2 grid grid-cols-1 gap-2 text-xs text-slate-700 sm:grid-cols-3">
                <div className="rounded-lg bg-white px-3 py-2 border border-slate-200 tabular-nums">
                  Quizzes (hasta 8 pts): <strong>{evidence.cuestionariosHechos}/6</strong>
                  {evidence.promedioCuestionarios !== null
                    ? ` (${evidence.promedioCuestionarios}%)`
                    : ''}
                </div>
                <div className="rounded-lg bg-white px-3 py-2 border border-slate-200 tabular-nums">
                  Tareas (hasta 8 pts): <strong>{evidence.tareasEntregadas}/6</strong>
                  {evidence.promedioTareas !== undefined && evidence.promedioTareas !== null
                    ? ` (${evidence.promedioTareas}%)`
                    : ''}
                </div>
                <div className="rounded-lg bg-white px-3 py-2 border border-slate-200 tabular-nums">
                  Foro (hasta 4 pts): <strong>{resolvedForoPts4}/4</strong> · {evidence.mensajesForo}{' '}
                  aporte(s)
                </div>
              </div>
            </div>

            <form onSubmit={handleSubmitProject} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Grupo</label>
                {lockedStudentGroup ? (
                  <div className="mt-1 flex min-h-[42px] items-center justify-between rounded-lg border border-slate-300 bg-slate-100 px-3 text-sm font-semibold text-slate-800">
                    <span>{lockedStudentGroup}</span>
                    <span className="text-[11px] font-normal text-slate-500">Verificado</span>
                  </div>
                ) : (
                  <ModernSelect
                    ariaLabel="Grupo"
                    value={grupo}
                    disabled={uploadsLocked || isStudentUnauthenticated}
                    onChange={setGrupo}
                    options={STUDENT_GROUPS.map((g) => ({ value: g, label: g }))}
                    className="mt-1"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Número de equipo
                </label>
                <ModernSelect
                  ariaLabel="Número de equipo"
                  value={equipo}
                  disabled={uploadsLocked || isStudentUnauthenticated}
                  onChange={setEquipo}
                  options={TEAM_OPTIONS.map((eq) => {
                    const taken = groupProjects.some((p) => normText(p.equipo) === normText(eq));
                    return {
                      value: eq,
                      label: `${eq}${taken ? ' (Ya enviado)' : ''}`,
                    };
                  })}
                  className="mt-1"
                />
                {isTeamAlreadySubmitted && (
                  <p className="mt-1 text-[11px] font-semibold text-amber-700">
                    {equipo} ya subió su archivo en {activeGroup}. Selecciona el equipo correcto o pide al profesor liberar el anterior.
                  </p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Estudiante que realiza la entrega (Jefe de equipo o representante)
                </label>
                <input
                  type="text"
                  disabled={uploadsLocked || isStudentUnauthenticated}
                  value={subidoPor}
                  onChange={(e) => {
                    setSubidoPor(e.target.value);
                    onChangeUploaderName?.(e.target.value);
                  }}
                  placeholder="Ej. Laura Martínez Pérez (Jefa de equipo)"
                  className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm disabled:bg-slate-100"
                />
              </div>

              <div className="sm:col-span-2 space-y-2">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                  <div className="flex-1">
                    <label className="block text-xs font-semibold text-slate-700">
                      Todos los integrantes del equipo (separados por coma)
                    </label>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <label
                      htmlFor="expected-team-size"
                      className="text-[11px] font-semibold text-slate-600 whitespace-nowrap"
                    >
                      Cantidad real:
                    </label>
                    <ModernSelect
                      id="expected-team-size"
                      ariaLabel="Cantidad real de integrantes"
                      size="sm"
                      align="right"
                      disabled={uploadsLocked || isStudentUnauthenticated}
                      value={String(expectedTeamSize)}
                      onChange={(val) => setExpectedTeamSize(Number(val) || 5)}
                      options={[
                        { value: '1', label: '1 integrante' },
                        { value: '2', label: '2 integrantes' },
                        { value: '3', label: '3 integrantes' },
                        { value: '4', label: '4 integrantes' },
                        { value: '5', label: '5 integrantes (estándar)' },
                        { value: '6', label: '6 integrantes (cargado)' },
                        { value: '7', label: '7 integrantes (cargado)' },
                        { value: '8', label: '8 integrantes (cargado)' },
                      ]}
                      className="min-w-[185px]"
                    />
                  </div>
                </div>

                <input
                  type="text"
                  disabled={uploadsLocked || isStudentUnauthenticated}
                  value={integrantes}
                  onChange={(e) => setIntegrantes(e.target.value)}
                  placeholder="Ej. Laura Martínez, Carlos Pérez, Ana Gómez, Luis Díaz, Sofía Ruiz"
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm disabled:bg-slate-100"
                />

                <div
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                    membersCount === 0
                      ? 'border-slate-200 bg-slate-50 text-slate-600'
                      : membersDiff === 0
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-amber-200 bg-amber-50 text-amber-900'
                  }`}
                >
                  <span className="font-medium">
                    {membersCount === 0
                      ? `Escribe los nombres completos separados por coma (previsto: ${expectedTeamSize}).`
                      : membersDiff < 0
                      ? `Falta${Math.abs(membersDiff) === 1 ? '' : 'n'} ${Math.abs(membersDiff)} integrante${
                          Math.abs(membersDiff) === 1 ? '' : 's'
                        } (${membersCount} de ${expectedTeamSize}). Si el equipo es menor, cambia "Cantidad real".`
                      : membersDiff > 0
                      ? `Sobra${membersDiff === 1 ? '' : 'n'} ${membersDiff} integrante${
                          membersDiff === 1 ? '' : 's'
                        } (${membersCount} de ${expectedTeamSize}). Si es un equipo cargado, cambia "Cantidad real" a ${membersCount}.`
                      : expectedTeamSize === 5
                      ? 'Equipo completo: 5 de 5 integrantes registrados.'
                      : expectedTeamSize < 5
                      ? `Equipo reducido confirmado: ${membersCount} de ${expectedTeamSize} integrantes.`
                      : `Equipo cargado confirmado: ${membersCount} de ${expectedTeamSize} integrantes.`}
                  </span>
                  <span className="font-mono font-bold tabular-nums shrink-0">
                    {membersCount}/{expectedTeamSize}
                  </span>
                </div>
              </div>

              <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
                <p className="text-xs font-bold text-slate-800">
                  Comprobación rápida antes de subir (tu archivo debe incluir):
                </p>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3 text-xs">
                  {[
                    {
                      key: 'portada' as const,
                      label: 'Portada (título, integrantes, grupo)',
                    },
                    {
                      key: 'desarrollo' as const,
                      label: 'Preguntas 1–4, Conclusiones y Recomendaciones',
                    },
                    {
                      key: 'anexos' as const,
                      label: 'Anexos con capturas reales y Bibliografía',
                    },
                  ].map((chk) => (
                    <label
                      key={chk.key}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 transition ${
                        preChecks[chk.key]
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={preChecks[chk.key]}
                        disabled={uploadsLocked || isStudentUnauthenticated}
                        onChange={(e) =>
                          setPreChecks((prev) => ({ ...prev, [chk.key]: e.target.checked }))
                        }
                        className="h-4 w-4 rounded accent-[#0F6CBF]"
                      />
                      <span>{chk.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Archivo del Proyecto (.docx, .doc, .pdf, .pptx, .ppt — máx. 5 MB)
                </label>
                <div className="mt-1 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-4 space-y-2">
                  <input
                    type="file"
                    disabled={uploadsLocked || isStudentUnauthenticated || isTeamAlreadySubmitted}
                    accept=".pdf,.doc,.docx,.ppt,.pptx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                    onChange={(e) => void handleSelectFile(e)}
                    className="block w-full text-xs text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-[#0F6CBF] file:px-4 file:py-2.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#0B5699] disabled:opacity-60"
                  />
                  {selectedFile ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                      <span className="font-semibold">
                        Listo para enviar: {selectedFile.fileName} ({selectedFile.sizeLabel})
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFile(null);
                          setUploadStatus(null);
                        }}
                        className="font-semibold text-emerald-800 underline"
                      >
                        Quitar
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-1 text-[11px] text-slate-500">
                      <p>
                        Recomendado: PDF o Word con máximo 4–5 páginas para lectura rápida del profesor.
                      </p>
                      <p className="font-medium text-slate-600">
                        Control anti-duplicados activo: el servidor verifica automáticamente en todos los grupos que tu archivo y contenido sean originales.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Nota breve del equipo (opcional)
                </label>
                <input
                  type="text"
                  disabled={uploadsLocked || isStudentUnauthenticated}
                  value={comentario}
                  onChange={(e) => setComentario(e.target.value)}
                  placeholder="Ej. Entregamos el informe en PDF con portada, conclusiones, recomendaciones y anexos."
                  className="mt-1 w-full min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm disabled:bg-slate-100"
                />
              </div>

              {uploadProgress !== null && (
                <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0 font-semibold text-slate-800">
                      {uploadProgress < 100 ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#0F6CBF]" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      )}
                      <span className="truncate">
                        {uploadStage || 'Transfiriendo proyecto...'}
                      </span>
                    </div>
                    <span className="font-mono font-bold tabular-nums text-slate-900 shrink-0">
                      {uploadProgress}%
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        uploadProgress >= 100 ? 'bg-emerald-600' : 'bg-[#0F6CBF]'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, uploadProgress))}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[11px] font-medium">
                    <span className={uploadProgress >= 10 ? 'text-emerald-700' : 'text-slate-400'}>
                      1. Cifrado HTTPS
                    </span>
                    <span
                      className={`text-center ${
                        uploadProgress >= 80
                          ? 'text-emerald-700'
                          : uploadProgress >= 15
                          ? 'text-[#0F6CBF]'
                          : 'text-slate-400'
                      }`}
                    >
                      2. Envío al servidor
                    </span>
                    <span
                      className={`text-right ${
                        uploadProgress >= 100
                          ? 'text-emerald-700'
                          : uploadProgress >= 84
                          ? 'text-[#0F6CBF]'
                          : 'text-slate-400'
                      }`}
                    >
                      3. Confirmación
                    </span>
                  </div>
                </div>
              )}

              {uploadStatus && (
                <div className="sm:col-span-2 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
                  <FolderCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{uploadStatus}</span>
                </div>
              )}

              {uploadError && (
                <div className="sm:col-span-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-800">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-red-600" />
                  <span>{uploadError}</span>
                </div>
              )}

              <div className="sm:col-span-2 flex flex-wrap items-center gap-2.5">
                <button
                  type="submit"
                  disabled={
                    uploading ||
                    refreshingUpload ||
                    !selectedFile ||
                    uploadsLocked ||
                    isStudentUnauthenticated ||
                    isTeamAlreadySubmitted
                  }
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-lg bg-[#0F6CBF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0B5699] disabled:opacity-50"
                >
                  {uploading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Subiendo al servidor...</span>
                    </>
                  ) : uploadsLocked ? (
                    <>
                      <Lock className="h-4 w-4" aria-hidden="true" />
                      <span>Subida cerrada</span>
                    </>
                  ) : (
                    <>
                      <FileUp className="h-4 w-4" aria-hidden="true" />
                      <span>Enviar Proyecto Final ({equipo})</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={uploading || refreshingUpload}
                  onClick={() => void handleRefreshUploadState()}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${refreshingUpload ? 'animate-spin text-[#0F6CBF]' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{refreshingUpload ? 'Refrescando...' : 'Refrescar subida'}</span>
                </button>
              </div>
            </form>
          </div>

          {/* Submitted Projects & Visual Key Breakdown */}
          <div className="space-y-4">
            <h3 className="font-display text-lg font-bold text-slate-900">
              Equipos enviados y Calificación por Clave
            </h3>

            {visibleProjects.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                Aún no hay proyectos finales registrados para este grupo.
              </div>
            ) : (
              visibleProjects.map((proj) => {
                const clave =
                  proj.clave && proj.clave.length > 0 ? proj.clave : FINAL_PROJECT_CLAVE_BASE;

                return (
                  <article
                    key={proj.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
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
                      </div>

                      <div className="text-right">
                        <span
                          className={`text-xs font-bold ${
                            proj.estado === 'Calificado' ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {proj.estado}
                        </span>
                        {proj.nota_total !== undefined && (
                          <p className="mt-0.5 font-mono text-xl font-bold text-[#0F6CBF] tabular-nums">
                            {proj.nota_total} / 100 pts
                          </p>
                        )}
                      </div>
                    </div>

                    {proj.estado === 'Calificado' ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                            <p className="text-[11px] text-slate-500">Archivo + Preg. 4 (100→40)</p>
                            <p className="font-mono text-base font-bold text-slate-900 tabular-nums">
                              {proj.nota_teoria ?? 0} / 40
                            </p>
                          </div>
                          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                            <p className="text-[11px] text-slate-500">Exposición Oral (Discusión)</p>
                            <p className="font-mono text-base font-bold text-slate-900 tabular-nums">
                              {proj.nota_practica ?? 0} / 60
                            </p>
                          </div>
                          <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 col-span-2 sm:col-span-1">
                            <p className="text-[11px] text-[#0F6CBF]">Nota Final</p>
                            <p className="font-mono text-base font-bold text-[#0F6CBF] tabular-nums">
                              {proj.nota_total ?? 0} / 100
                            </p>
                          </div>
                        </div>

                        <div className="rounded-xl border border-slate-200 overflow-hidden">
                          <div className="bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-800 flex items-center gap-2 border-b border-slate-200">
                            <Award className="h-4 w-4 text-[#0F6CBF]" aria-hidden="true" />
                            <span>Desglose de La Clave (puntos ganados y descontados)</span>
                          </div>
                          <div className="divide-y divide-slate-200">
                            {clave.map((c) => {
                              const descontado = Math.max(0, c.maxPuntos - c.obtenidos);
                              const checkItems = PROJECT_CLAVE_CHECK_ITEMS[c.id] || [];
                              return (
                                <div key={c.id} className="px-4 py-3 text-xs space-y-2">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-bold text-slate-900">{c.titulo}</span>
                                    <div className="flex items-center gap-3 font-mono tabular-nums">
                                      <span className="font-bold text-slate-900">
                                        {c.obtenidos} / {c.maxPuntos} pts
                                      </span>
                                      {descontado > 0 && (
                                        <span className="font-semibold text-red-700">
                                          (-{descontado} pts)
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  {checkItems.length > 0 && c.checks && (
                                    <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                                      {checkItems.map((chk) => {
                                        const marked = c.checks?.[chk.id] !== false;
                                        return (
                                          <div
                                            key={chk.id}
                                            className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] ${
                                              marked
                                                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                                                : 'border-red-200 bg-red-50/70 text-red-900'
                                            }`}
                                          >
                                            <span className="flex items-center gap-1.5 min-w-0">
                                              {marked ? (
                                                <CheckSquare
                                                  className="h-3.5 w-3.5 shrink-0 text-emerald-700"
                                                  aria-hidden="true"
                                                />
                                              ) : (
                                                <Square
                                                  className="h-3.5 w-3.5 shrink-0 text-red-600"
                                                  aria-hidden="true"
                                                />
                                              )}
                                              <span className="truncate">{chk.label}</span>
                                            </span>
                                            <span className="font-mono font-bold shrink-0 tabular-nums">
                                              {marked ? `+${chk.puntos}` : `0/${chk.puntos}`}
                                            </span>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}

                                  {c.motivoDescuento ? (
                                    <p className="text-slate-600">
                                      <strong>Observación del profesor:</strong> {c.motivoDescuento}
                                    </p>
                                  ) : descontado === 0 ? (
                                    <p className="text-emerald-700">
                                      Logrado al máximo sin descuentos.
                                    </p>
                                  ) : null}
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {proj.retroalimentacion && (
                          <p className="rounded-lg border border-blue-200 bg-blue-50/60 p-3 text-xs text-slate-800">
                            <strong>Valoración general del profesor:</strong>{' '}
                            {proj.retroalimentacion}
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-600">
                        Tu entrega ya está registrada de forma privada para el profesor. Cuando la revise y aplique la clave (40 informe + 60 exposición y debate), aquí verás el desglose completo de puntos.
                      </p>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
