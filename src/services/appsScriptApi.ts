import { DEFAULT_APPS_SCRIPT_URL } from '../data/cybersecurityCourse';
import type { Course, UserRole, UserSession } from '../types/moodle';

const SCRIPT_URL_KEY = 'aula_ipu_apps_script_url';
const PROF_PASS_KEY = 'aula_ipu_prof_password_v1';

export function getLocalProfessorPassword(): string {
  try {
    return localStorage.getItem(PROF_PASS_KEY) || '1234';
  } catch {
    return '1234';
  }
}

export function setLocalProfessorPassword(nuevaClave: string): void {
  try {
    localStorage.setItem(PROF_PASS_KEY, nuevaClave.trim());
  } catch {
    // Ignore storage errors
  }
}

export function getAppsScriptUrl(): string {
  try {
    return localStorage.getItem(SCRIPT_URL_KEY) || DEFAULT_APPS_SCRIPT_URL;
  } catch {
    return DEFAULT_APPS_SCRIPT_URL;
  }
}

export function setAppsScriptUrl(url: string): void {
  try {
    const trimmed = url.trim();
    if (trimmed) {
      localStorage.setItem(SCRIPT_URL_KEY, trimmed);
    } else {
      localStorage.removeItem(SCRIPT_URL_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

async function callAppsScript<T>(params: Record<string, string | number | undefined>): Promise<T> {
  const baseUrl = getAppsScriptUrl();
  const query = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null) {
      query.set(k, String(v));
    }
  });

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 9000);

  try {
    const res = await fetch(`${baseUrl}?${query.toString()}`, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as T;
    return data;
  } finally {
    window.clearTimeout(timer);
  }
}

export interface LoginResponse {
  ok: boolean;
  error?: string;
  usuario?: {
    id: string | number;
    nombre: string;
    usuario?: string;
    rol: UserRole;
  };
}

export async function loginWithSheets(usuario: string, clave: string): Promise<UserSession> {
  const res = await callAppsScript<LoginResponse>({
    accion: 'login',
    usuario: usuario.trim(),
    clave: clave.trim(),
  });

  if (!res.ok || !res.usuario) {
    throw new Error(res.error || 'No se pudo iniciar sesión en Google Sheets');
  }

  return {
    id: res.usuario.id,
    nombre: res.usuario.nombre,
    usuario: res.usuario.usuario || usuario.trim(),
    rol: res.usuario.rol,
    source: 'sheets',
  };
}

export interface GetCursosResponse {
  ok: boolean;
  error?: string;
  cursos?: Array<{
    id: string | number;
    titulo: string;
    descripcion?: string;
    profesor_id: string | number;
  }>;
}

export async function fetchCoursesFromSheets(
  usuarioId: string | number,
  rol: UserRole
): Promise<Course[]> {
  const res = await callAppsScript<GetCursosResponse>({
    accion: 'getCursos',
    usuarioId,
    rol,
  });

  if (!res.ok || !res.cursos) {
    throw new Error(res.error || 'No se pudieron obtener los cursos');
  }

  return res.cursos.map((c) => ({
    id: c.id,
    titulo: c.titulo,
    descripcion: c.descripcion || 'Curso sincronizado desde Google Sheets.',
    profesor: 'Prof. Eduardo Sanamé Durán',
    profesor_id: c.profesor_id,
    codigo: `IPU-${c.id}`,
    categoria: 'Google Sheets · Aula Virtual',
    origen: 'sheets',
    clases: [],
    tareas: [],
  }));
}

export async function createCourseInSheets(params: {
  titulo: string;
  descripcion: string;
  usuarioId: string | number;
  rol: UserRole;
}): Promise<{ ok: boolean; id?: string | number; error?: string }> {
  return callAppsScript({
    accion: 'crearCurso',
    titulo: params.titulo,
    descripcion: params.descripcion,
    usuarioId: params.usuarioId,
    rol: params.rol,
  });
}

export async function tryExtendedAction(
  params: Record<string, string | number | undefined>
): Promise<{ synced: boolean; unsupportedAction?: boolean; data?: Record<string, unknown> }> {
  try {
    const res = await callAppsScript<{ ok: boolean; error?: string; [k: string]: unknown }>(params);
    if (!res.ok && res.error === 'Accion no valida') {
      return { synced: false, unsupportedAction: true };
    }
    return { synced: res.ok, data: res };
  } catch {
    return { synced: false };
  }
}

export interface RemoteSubmissionRow {
  id: string | number;
  tarea_id: string | number;
  estudiante_id: string | number;
  estudiante_nombre: string;
  texto: string;
  fecha: string;
  estado: 'Enviado para calificar' | 'Calificado';
  puntos: number | null;
  retroalimentacion?: string;
}

export async function fetchSubmissionsFromSheets(cursoId: string | number): Promise<RemoteSubmissionRow[] | null> {
  const res = await tryExtendedAction({
    accion: 'getEntregas',
    cursoId,
  });
  if (!res.synced || !res.data || !Array.isArray(res.data.entregas)) {
    return null;
  }
  return res.data.entregas as RemoteSubmissionRow[];
}

export interface RemoteForumRow {
  id: string | number;
  curso_id: string | number;
  autor: string;
  rol: UserRole;
  fecha: string;
  mensaje: string;
}

export async function fetchForumFromSheets(cursoId: string | number): Promise<RemoteForumRow[] | null> {
  const res = await tryExtendedAction({
    accion: 'getCursoDetalle',
    cursoId,
  });
  if (!res.synced || !res.data || !Array.isArray(res.data.foro)) {
    return null;
  }
  return res.data.foro as RemoteForumRow[];
}
