export type UserRole = 'profesor' | 'estudiante';

export interface UserSession {
  id: string | number;
  nombre: string;
  usuario: string;
  rol: UserRole;
  grupo?: string;
  equipo?: string;
  jefeEquipo?: string;
  integrantes?: string;
  token?: string;
  source: 'sheets' | 'local';
  authNote?: string;
  serverEpoch?: string;
  continuingProgress?: boolean;
  fechaLimite?: string;
  penalizacionPts?: number;
  teamReinicios?: number;
  needsPasswordChange?: boolean;
}

export interface TeamSessionRecord {
  id: string;
  grupo: string;
  equipo: string;
  jefeEquipo: string;
  integrantes: string;
  ultimoAcceso: string;
  fechaRegistro?: string;
  fechaLimite?: string;
  totalIntegrantes?: number;
  reinicios?: number;
  penalizacionPts?: number;
  ultimoMotivoReinicio?: 'justificado' | 'injustificado' | string;
}

export type TeamResetMode = 'justificado' | 'injustificado' | 'probando';

export interface TeamResetRecordIds {
  registryIds?: string[];
  submissionIds?: string[];
  forumIds?: string[];
  projectIds?: string[];
}

export type QuizQuestionLevel = 'basico' | 'analisis' | 'integrador';

export interface QuizQuestion {
  id: string;
  pregunta: string;
  opciones: string[];
  correcta: number;
  explicacion: string;
  nivel?: QuizQuestionLevel;
  tiempoSegundos?: number;
}

export type LessonDiagramType =
  | 'cia'
  | 'mitm'
  | 'protocolos'
  | 'regla321'
  | 'moodle'
  | 'privacidad';

export interface LessonSection {
  subtitulo: string;
  texto: string;
  puntosClave?: string[];
  ejemploReal?: {
    titulo: string;
    escenario: string;
    riesgo: string;
    defensa: string;
  };
  comparativa?: {
    encabezadoRiesgo: string;
    encabezadoDefensa: string;
    filas: Array<{ riesgo: string; defensa: string }>;
  };
  diagrama?: LessonDiagramType;
}

export interface Lesson {
  id: string;
  numero: number;
  titulo: string;
  resumen: string;
  duracion: string;
  objetivos?: string[];
  competencias?: string[];
  lecturaComplementaria?: string;
  contenido: LessonSection[];
  autoevaluacion?: string[];
  tieneLaboratorio?: boolean;
  quiz?: QuizQuestion[];
}

export interface PdfResource {
  id: string;
  curso_id: string | number;
  titulo: string;
  descripcion: string;
  url: string;
  origen: 'enlace' | 'archivo';
  tamano?: string;
  fecha: string;
}

export interface Assignment {
  id: string | number;
  curso_id: string | number;
  titulo: string;
  instrucciones: string;
  fecha_entrega: string;
  puntos: number;
}

export interface Submission {
  id: string;
  tarea_id: string | number;
  curso_id: string | number;
  estudiante_id: string | number;
  estudiante_nombre: string;
  texto: string;
  fecha: string;
  estado: 'Enviado para calificar' | 'Calificado';
  puntos?: number;
  retroalimentacion?: string;
  autoEvaluada?: boolean;
}

export type ForumPostEstado = 'debate' | 'duda' | 'suspenso' | 'entendi' | 'resuelta';
export type ForumReactionKey = 'duda' | 'suspenso' | 'entendi' | 'util';
export type ForumReactionsMap = Record<ForumReactionKey, string[]>;

export interface ForumPost {
  id: string;
  curso_id: string | number;
  autor: string;
  rol: UserRole;
  fecha: string;
  mensaje: string;
  parentId?: string;
  titulo?: string;
  estado?: ForumPostEstado;
  fijado?: boolean;
  reacciones?: ForumReactionsMap;
  replyToAuthor?: string;
  createdAtMs?: number;
}

export interface Participant {
  id: string | number;
  nombre: string;
  usuario: string;
  rol: UserRole;
  grupo?: string;
}

export interface Course {
  id: string | number;
  titulo: string;
  descripcion: string;
  profesor: string;
  profesor_id: string | number;
  codigo: string;
  categoria: string;
  origen: 'sheets' | 'local';
  modalidad?: string;
  cargaHoraria?: string;
  nivel?: string;
  objetivosGenerales?: string[];
  clases: Lesson[];
  tareas: Assignment[];
  recursosPdf?: PdfResource[];
}

export type GradeLevelId = '10mo' | '11no' | '12mo';

export interface QuizAttempt {
  lessonId: string;
  teamKey?: string;
  score: number;
  effectiveScore?: number;
  penalizedPoints?: number;
  total: number;
  attemptNumber?: number;
  locked?: boolean;
  firstAttemptWrongIds?: string[];
  timedOutQuestionIds?: string[];
  fecha: string;
  answers: Record<string, number>;
  teacherScore?: number;
  teacherFeedback?: string;
  gradedByTeacher?: boolean;
  questionScores?: Record<string, number>;
}

export type ProjectRubricBlock = 'teoria' | 'practica';

export interface ProjectRubricCheckItem {
  id: string;
  label: string;
  puntos: number;
}

export interface ProjectRubricCriterion {
  id: string;
  bloque: ProjectRubricBlock;
  titulo: string;
  descripcion: string;
  maxPuntos: number;
  obtenidos: number;
  motivoDescuento: string;
  checks?: Record<string, boolean>;
}

export interface ForumEvaluationResult {
  puntos100: number;
  puntosBase4: number;
  criterios: {
    participacion: number;
    argumentacion: number;
    interaccion: number;
    ejemplos: number;
  };
  resumen: string;
  gradedByTeacher?: boolean;
  teacherFeedback?: string;
}

export interface MoodleEvidenceSnapshot {
  clasesCompletadas: number;
  totalClases: number;
  cuestionariosHechos: number;
  promedioCuestionarios: number | null;
  laboratorioPhishing: boolean;
  mensajesForo: number;
  foroPuntosBase4?: number;
  foroCalificadoPorDocente?: boolean;
  foroRetroalimentacion?: string;
  tareasEntregadas: number;
  promedioTareas?: number | null;
  penalizacionReiniciosPts?: number;
  notaPregunta4Base20?: number;
}

export interface UploadControlConfig {
  abierta: boolean;
  fechaLimite: string;
  maxPorGrupo: number;
  gruposCerrados: string[];
}

export interface FinalProjectSubmission {
  id: string;
  curso_id: string | number;
  grupo: string;
  equipo: string;
  integrantes: string;
  subido_por?: string;
  comentario?: string;
  archivo_id?: string;
  archivo_nombre: string;
  archivo_url: string;
  archivo_preview_url?: string;
  archivo_download_url?: string;
  archivo_tipo: string;
  archivo_tamano: string;
  evidencia_moodle: MoodleEvidenceSnapshot;
  fecha: string;
  estado: 'Enviado para calificar' | 'Calificado';
  nota_teoria?: number;
  nota_practica?: number;
  nota_total?: number;
  clave?: ProjectRubricCriterion[];
  retroalimentacion?: string;
}

export interface ReferencePatternSection {
  id: 'portada' | 'introduccion' | 'preg1' | 'preg2' | 'preg3' | 'preg4' | 'conclusiones' | 'anexos';
  titulo: string;
  maxPuntos: number;
  penalizacionEstetica?: number;
  obligatorio: string[];
  criterioCompleto: string;
  alertaSuperficial: string;
  ejemploModelo: string;
}

export interface ProjectPatternCheckItem {
  id: ReferencePatternSection['id'];
  titulo: string;
  estado: 'completo' | 'parcial' | 'incompleto';
  puntosSugeridos: number;
  maxPuntos: number;
  hallazgos: string[];
  alertas: string[];
}

export interface ProjectPatternReport {
  archivoNombre: string;
  formatoDetectado: 'DOCX' | 'PPTX' | 'PDF' | 'DOC/PPT' | 'Desconocido';
  palabrasTotales: number;
  imagenesDetectadas: number;
  bajoTextoExtraido: boolean;
  portadaChecks: {
    escuela: boolean;
    titulo: boolean;
    grupo: boolean;
    integrantes: boolean;
    esteticaDetectada: boolean;
    sancionHojaBlancaAplicada: boolean;
  };
  secciones: ProjectPatternCheckItem[];
  suggestedParams100: Record<string, number>;
  suggestedBase100: number;
  suggestedBase40: number;
  suggestedFeedback: string;
  resumenGeneral: string;
}

export interface ReferenceAnswerPattern {
  id: string;
  enfoque: string;
  conceptosClave: string[][];
  respuestaModelo: string;
}

export interface PendingSyncItem {
  id: string;
  kind: 'extendedAction' | 'teamSession';
  payload: Record<string, unknown>;
  createdAt: number;
  localRefId?: string;
}

