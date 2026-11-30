export type UserRole = 'profesor' | 'estudiante';

export interface UserSession {
  id: string | number;
  nombre: string;
  usuario: string;
  rol: UserRole;
  grupo?: string;
  token?: string;
  source: 'sheets' | 'local';
}

export interface QuizQuestion {
  id: string;
  pregunta: string;
  opciones: string[];
  correcta: number;
  explicacion: string;
}

export interface LessonSection {
  subtitulo: string;
  texto: string;
  puntosClave?: string[];
}

export interface Lesson {
  id: string;
  numero: number;
  titulo: string;
  resumen: string;
  duracion: string;
  contenido: LessonSection[];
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
}

export interface ForumPost {
  id: string;
  curso_id: string | number;
  autor: string;
  rol: UserRole;
  fecha: string;
  mensaje: string;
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
  clases: Lesson[];
  tareas: Assignment[];
  recursosPdf?: PdfResource[];
}

export interface QuizAttempt {
  lessonId: string;
  score: number;
  total: number;
  fecha: string;
  answers: Record<string, number>;
}
