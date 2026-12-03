import {
  DEFAULT_APPS_SCRIPT_URL,
  FINAL_PROJECT_CLAVE_BASE,
  GROUP_DEFAULT_PASSWORDS,
  teamRostersMatch,
} from '../data/cybersecurityCourse';
import type {
  Assignment,
  Course,
  FinalProjectSubmission,
  Lesson,
  MoodleEvidenceSnapshot,
  PdfResource,
  ProjectRubricCriterion,
  QuizQuestion,
  TeamResetMode,
  TeamResetRecordIds,
  TeamSessionRecord,
  UploadControlConfig,
  UserRole,
  UserSession,
} from '../types/moodle';

const SCRIPT_URL_KEY = 'aula_ipu_apps_script_url';
const LEGACY_PROF_PASS_KEY = 'aula_ipu_prof_password_v1';
const PROF_PASS_HASH_KEY = 'aula_ipu_prof_pass_hash_v2';
const GROUP_PASS_HASHES_KEY = 'aula_ipu_group_pass_hashes_v1';
const TEACHER_BTN_VISIBLE_KEY = 'aula_ipu_teacher_btn_visible_v1';
const SERVER_CLOSED_KEY = 'aula_ipu_server_closed_v1';
const SERVER_EPOCH_KEY = 'aula_ipu_server_epoch_v1';
const TEAM_LOCKS_KEY = 'aula_ipu_team_locks_v1';
const TEAM_PENALTIES_KEY = 'aula_ipu_team_penalties_v1';
const PASS_SALT = 'ipu-alf-eduardo-2026:';

export function getLocalTeacherButtonVisible(): boolean {
  try {
    return localStorage.getItem(TEACHER_BTN_VISIBLE_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setLocalTeacherButtonVisible(visible: boolean): void {
  try {
    localStorage.setItem(TEACHER_BTN_VISIBLE_KEY, visible ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

export function getLocalServerClosedFlag(): boolean {
  try {
    return localStorage.getItem(SERVER_CLOSED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setLocalServerClosedFlag(closed: boolean): void {
  try {
    localStorage.setItem(SERVER_CLOSED_KEY, closed ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

export function getLocalServerEpoch(): string {
  try {
    return localStorage.getItem(SERVER_EPOCH_KEY) || '';
  } catch {
    return '';
  }
}

export function setLocalServerEpoch(epoch: string): void {
  try {
    if (epoch) {
      localStorage.setItem(SERVER_EPOCH_KEY, epoch);
    }
  } catch {
    // Ignore storage errors
  }
}

interface LocalTeamLockEntry {
  grupo: string;
  equipo: string;
  jefeEquipo: string;
  integrantes: string;
  fechaRegistro: string;
  fechaLimite?: string;
}

function makeTeamLockKey(grupo: string, equipo: string): string {
  const clean = (s: string) =>
    s
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, '');
  return `${clean(grupo)}::${clean(equipo)}`;
}

function readLocalTeamLocks(): Record<string, LocalTeamLockEntry> {
  try {
    const raw = localStorage.getItem(TEAM_LOCKS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, LocalTeamLockEntry>) : {};
  } catch {
    return {};
  }
}

function writeLocalTeamLocks(locks: Record<string, LocalTeamLockEntry>): void {
  try {
    localStorage.setItem(TEAM_LOCKS_KEY, JSON.stringify(locks));
  } catch {
    // Ignore storage errors
  }
}

export function verifyOrLockLocalTeamRoster(params: {
  grupo: string;
  equipo: string;
  jefeEquipo: string;
  integrantes: string;
  fechaLimite?: string;
}): {
  ok: boolean;
  continuandoProgreso?: boolean;
  fechaLimite?: string;
  error?: string;
} {
  const locks = readLocalTeamLocks();
  const key = makeTeamLockKey(params.grupo, params.equipo);
  const existing = locks[key];
  const defaultDeadline = params.fechaLimite || 'Fin del período académico';

  if (existing && existing.jefeEquipo) {
    const matches = teamRostersMatch(
      existing.jefeEquipo,
      existing.integrantes,
      params.jefeEquipo,
      params.integrantes
    );
    const deadlineLabel = existing.fechaLimite || defaultDeadline;
    if (!matches) {
      return {
        ok: false,
        fechaLimite: deadlineLabel,
        error: `Registro vigente bloqueado para ${params.grupo} · ${params.equipo} (Jefe registrado: ${existing.jefeEquipo}). Continúa tu progreso con los mismos integrantes (Fecha límite: ${deadlineLabel}). Únicamente el profesor puede reiniciar un registro por nombre o integrante inválido.`,
      };
    }
    return {
      ok: true,
      continuandoProgreso: true,
      fechaLimite: deadlineLabel,
    };
  }

  // Also prevent the same Jefe from hijacking another team number in the same group
  const norm = (s: string) =>
    s
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .toLowerCase();
  const groupPrefix = makeTeamLockKey(params.grupo, '');
  const duplicateLeader = Object.entries(locks).find(
    ([entryKey, entry]) =>
      entryKey.startsWith(groupPrefix) &&
      entryKey !== key &&
      norm(entry.jefeEquipo) === norm(params.jefeEquipo)
  );
  if (duplicateLeader) {
    return {
      ok: false,
      error: `${params.jefeEquipo} ya tiene un registro vigente en ${params.grupo} · ${duplicateLeader[1].equipo}. Solo el profesor puede reiniciar ese registro.`,
    };
  }

  locks[key] = {
    grupo: params.grupo,
    equipo: params.equipo,
    jefeEquipo: params.jefeEquipo,
    integrantes: params.integrantes,
    fechaRegistro: new Date().toLocaleString('es-ES'),
    fechaLimite: defaultDeadline,
  };
  writeLocalTeamLocks(locks);

  return {
    ok: true,
    continuandoProgreso: false,
    fechaLimite: defaultDeadline,
  };
}

export function resetLocalTeamLock(grupo: string, equipo: string): void {
  const locks = readLocalTeamLocks();
  const key = makeTeamLockKey(grupo, equipo);
  if (locks[key]) {
    delete locks[key];
    writeLocalTeamLocks(locks);
  }
}

export function readLocalTeamPenalties(): Record<string, number> {
  try {
    const raw = localStorage.getItem(TEAM_PENALTIES_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function writeLocalTeamPenalties(penalties: Record<string, number>): void {
  try {
    localStorage.setItem(TEAM_PENALTIES_KEY, JSON.stringify(penalties));
  } catch {
    // Ignore storage errors
  }
}

export function getLocalTeamPenalty(grupo: string, equipo: string): number {
  const key = makeTeamLockKey(grupo, equipo);
  const map = readLocalTeamPenalties();
  return Math.max(0, Number(map[key]) || 0);
}

export function setLocalTeamPenalty(grupo: string, equipo: string, pts: number): number {
  const key = makeTeamLockKey(grupo, equipo);
  const map = readLocalTeamPenalties();
  const safePts = Math.max(0, Number(pts) || 0);
  if (safePts <= 0) {
    delete map[key];
  } else {
    map[key] = safePts;
  }
  writeLocalTeamPenalties(map);
  return safePts;
}

export function addLocalTeamPenalty(grupo: string, equipo: string, delta: number): number {
  const current = getLocalTeamPenalty(grupo, equipo);
  return setLocalTeamPenalty(grupo, equipo, current + delta);
}

export function clearAllLocalTeamPenalties(): void {
  try {
    localStorage.removeItem(TEAM_PENALTIES_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function clearAllLocalTeamLocks(): void {
  try {
    localStorage.removeItem(TEAM_LOCKS_KEY);
    localStorage.removeItem(TEAM_PENALTIES_KEY);
  } catch {
    // Ignore storage errors
  }
}

async function sha256Hex(value: string): Promise<string> {
  const input = `${PASS_SALT}${value.trim()}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic digest if WebCrypto subtle is unavailable in non-secure context
  let h1 = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h1 ^= input.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return `fb-${(h1 >>> 0).toString(16)}`;
}

export async function setLocalProfessorPassword(nuevaClave: string): Promise<void> {
  try {
    const hash = await sha256Hex(nuevaClave);
    localStorage.setItem(PROF_PASS_HASH_KEY, hash);
    localStorage.removeItem(LEGACY_PROF_PASS_KEY);
  } catch {
    // Ignore storage errors
  }
}

export async function verifyLocalProfessorPassword(claveIngresada: string): Promise<boolean> {
  try {
    localStorage.removeItem(LEGACY_PROF_PASS_KEY);
    const savedHash = localStorage.getItem(PROF_PASS_HASH_KEY);
    const candidateHash = await sha256Hex(claveIngresada);
    if (savedHash) {
      return candidateHash === savedHash;
    }
    const defaultHash = await sha256Hex('1234');
    return candidateHash === defaultHash;
  } catch {
    return claveIngresada.trim() === '1234';
  }
}

function normalizeGroupKey(grupo: string): string {
  return grupo.trim().toLowerCase().replace(/\s+/g, '');
}

export async function setLocalGroupPassword(grupo: string, nuevaClave: string): Promise<void> {
  try {
    const raw = localStorage.getItem(GROUP_PASS_HASHES_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    const hash = await sha256Hex(nuevaClave.trim());
    parsed[normalizeGroupKey(grupo)] = hash;
    localStorage.setItem(GROUP_PASS_HASHES_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore storage errors
  }
}

export async function verifyLocalGroupPassword(
  grupo: string,
  claveIngresada: string
): Promise<boolean> {
  if (getLocalServerClosedFlag()) {
    return false;
  }
  try {
    const raw = localStorage.getItem(GROUP_PASS_HASHES_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    const savedHash = parsed[normalizeGroupKey(grupo)];
    if (savedHash) {
      const candidateHash = await sha256Hex(claveIngresada.trim());
      return candidateHash === savedHash;
    }
  } catch {
    // Fallback to default check
  }
  const expected = GROUP_DEFAULT_PASSWORDS[grupo];
  return Boolean(expected && claveIngresada.trim().toLowerCase() === expected);
}

export function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSafePdfReference(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('data:application/pdf;base64,')) {
    return true;
  }
  return isSafeHttpUrl(trimmed);
}

export async function validateAndReadPdfFile(
  file: File
): Promise<{ dataUrl: string; sizeLabel: string }> {
  const maxBytes = 2 * 1024 * 1024; // 2 MB para almacenamiento seguro en móvil
  const isPdfExt = file.name.toLowerCase().endsWith('.pdf');
  const isPdfMime = file.type === 'application/pdf' || file.type === '';

  if (!isPdfExt && file.type !== 'application/pdf') {
    throw new Error('Solo se permiten archivos en formato PDF (.pdf).');
  }
  if (!isPdfMime && !isPdfExt) {
    throw new Error('El archivo seleccionado no parece un PDF válido.');
  }
  if (file.size === 0 || file.size > maxBytes) {
    throw new Error(
      'El PDF supera el límite de 2 MB para envío local. Para libros pesados, usa un enlace HTTPS de Google Drive.'
    );
  }

  const headerSlice = await file.slice(0, 5).arrayBuffer();
  const headerBytes = new Uint8Array(headerSlice);
  const magic = String.fromCharCode(...headerBytes);
  if (magic !== '%PDF-') {
    throw new Error('El archivo seleccionado no tiene una cabecera PDF auténtica (%PDF-).');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:application/pdf')) {
        resolve(reader.result);
      } else {
        reject(new Error('No se pudo leer el archivo PDF.'));
      }
    };
    reader.onerror = () => reject(new Error('Error al leer el archivo PDF.'));
    reader.readAsDataURL(file);
  });

  const kb = Math.round(file.size / 1024);
  const sizeLabel = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
  return { dataUrl, sizeLabel };
}

export function getAppsScriptUrl(): string {
  try {
    const saved = localStorage.getItem(SCRIPT_URL_KEY);
    if (saved && isSafeHttpUrl(saved)) {
      return saved;
    }
    return DEFAULT_APPS_SCRIPT_URL;
  } catch {
    return DEFAULT_APPS_SCRIPT_URL;
  }
}

export function setAppsScriptUrl(url: string): void {
  try {
    const trimmed = url.trim();
    if (trimmed && isSafeHttpUrl(trimmed)) {
      localStorage.setItem(SCRIPT_URL_KEY, trimmed);
    } else if (!trimmed) {
      localStorage.removeItem(SCRIPT_URL_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

async function callAppsScript<T>(
  params: Record<string, string | number | undefined>,
  timeoutMs = 11000
): Promise<T> {
  const baseUrl = getAppsScriptUrl();
  const query = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null) {
      query.set(k, String(v));
    }
  });
  query.set('_t', String(Date.now()));

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${baseUrl}?${query.toString()}`, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const rawText = await res.text();
    try {
      return JSON.parse(rawText) as T;
    } catch {
      const refErr = rawText.match(/((?:ReferenceError|SyntaxError|TypeError|Error):[^<\n]{3,140})/i);
      if (refErr) {
        throw new Error(`Error en Código.gs de Apps Script: ${refErr[1].trim()}`);
      }
      throw new Error(
        'Google Apps Script devolvió HTML en lugar de JSON. Verifica Code.gs e implementa una Nueva versión.'
      );
    }
  } finally {
    window.clearTimeout(timer);
  }
}

async function callAppsScriptPost<T>(payload: Record<string, unknown>, timeoutMs = 25000): Promise<T> {
  const baseUrl = getAppsScriptUrl();
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(baseUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const rawText = await res.text();
    try {
      return JSON.parse(rawText) as T;
    } catch {
      const refErr = rawText.match(/((?:ReferenceError|SyntaxError|TypeError|Error):[^<\n]{3,140})/i);
      if (refErr) {
        throw new Error(`Error en Código.gs de Apps Script: ${refErr[1].trim()}`);
      }
      throw new Error(
        'Google Apps Script devolvió una página HTML en lugar de JSON. Revisa Código.gs e implementa una Nueva versión.'
      );
    }
  } finally {
    window.clearTimeout(timer);
  }
}

async function callAppsScriptPostWithProgress<T>(
  payload: Record<string, unknown>,
  onProgress?: (pct: number, stage: string) => void,
  timeoutMs = 90000
): Promise<T> {
  const baseUrl = getAppsScriptUrl();
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  let currentPct = 12;
  onProgress?.(currentPct, 'Preparando envío cifrado por HTTPS...');

  const progressTimer = window.setInterval(() => {
    if (currentPct < 45) {
      currentPct = Math.min(45, currentPct + 7);
      onProgress?.(currentPct, 'Subiendo archivo de forma segura...');
    } else if (currentPct < 82) {
      currentPct = Math.min(82, currentPct + 4);
      onProgress?.(currentPct, 'Guardando en tu carpeta privada de Google Drive...');
    } else if (currentPct < 94) {
      currentPct = Math.min(94, currentPct + 1);
      onProgress?.(currentPct, 'Registrando entrega en Google Sheets...');
    }
  }, 550);

  try {
    const res = await fetch(baseUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`El servidor respondió con estado HTTP ${res.status}.`);
    }

    const text = await res.text();
    let data: T;
    try {
      data = JSON.parse(text) as T;
    } catch {
      throw new Error(
        'El servidor no devolvió una respuesta JSON válida. Verifica que el script de Apps Script esté actualizado e implementado.'
      );
    }

    onProgress?.(100, '¡Entrega verificada y guardada!');
    return data;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        'La subida tardó demasiado en responder. Si el archivo pesa mucho, comprímelo un poco e inténtalo nuevamente.'
      );
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
    window.clearInterval(progressTimer);
  }
}

export class ServerClosedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ServerClosedError';
  }
}

export interface LoginResponse {
  ok: boolean;
  error?: string;
  servidorCerrado?: boolean;
  token?: string;
  serverEpoch?: string;
  fechaLimite?: string;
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

  if (res.servidorCerrado) {
    setLocalServerClosedFlag(true);
    throw new ServerClosedError(
      res.error ||
        'El profesor desconectó esta Aula Virtual del servidor. Todas las sesiones estudiantiles fueron invalidadas.'
    );
  }

  if (!res.ok || !res.usuario) {
    throw new Error(res.error || 'No se pudo iniciar sesión en Google Sheets');
  }

  if (res.usuario.rol === 'estudiante') {
    setLocalServerClosedFlag(false);
  }
  if (res.serverEpoch) {
    const prevEpoch = getLocalServerEpoch();
    if (prevEpoch && prevEpoch !== res.serverEpoch) {
      clearAllLocalTeamLocks();
    }
    setLocalServerEpoch(res.serverEpoch);
  }

  const resolvedUsuario = res.usuario.usuario || usuario.trim();
  return {
    id: res.usuario.id,
    nombre: res.usuario.nombre,
    usuario: resolvedUsuario,
    rol: res.usuario.rol,
    grupo: res.usuario.rol === 'estudiante' ? resolvedUsuario : undefined,
    token: res.token,
    serverEpoch: res.serverEpoch,
    fechaLimite: res.fechaLimite || undefined,
    source: 'sheets',
    authNote: res.token
      ? undefined
      : 'El servidor respondió con una versión anterior de Code.gs sin token de sesión. Actualiza Code.gs v2.8 e implementa una nueva versión.',
  };
}

export async function authenticateStudentGroupWithSheets(
  grupo: string,
  clave: string,
  nombreEstudiante?: string
): Promise<UserSession> {
  if (getLocalServerClosedFlag()) {
    // Still probe server once in case professor reconnected, otherwise fail fast
    const status = await fetchServerStatus();
    if (status.ok && status.servidorActivo === false) {
      throw new ServerClosedError(
        'El profesor desconectó esta Aula Virtual del servidor. No se permiten inicios de sesión ni envíos.'
      );
    }
    if (!status.ok) {
      throw new ServerClosedError(
        'Esta Aula Virtual fue desconectada del servidor por el docente. Conéctate a Internet solo si el profesor la reactivó para un nuevo curso.'
      );
    }
  }

  let lastErr: unknown = null;
  const candidates = [grupo.trim(), grupo.replace(/\s+/g, '')];
  for (const candidate of candidates) {
    try {
      const session = await loginWithSheets(candidate, clave);
      return {
        ...session,
        nombre:
          nombreEstudiante && nombreEstudiante.trim()
            ? `${nombreEstudiante.trim()} (${grupo})`
            : session.nombre,
        grupo,
      };
    } catch (err) {
      if (err instanceof ServerClosedError) {
        throw err;
      }
      lastErr = err;
    }
  }
  throw lastErr instanceof Error
    ? lastErr
    : new Error('No se pudo verificar el grupo en Google Sheets.');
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
    recursosPdf: [],
  }));
}

export async function createCourseInSheets(params: {
  titulo: string;
  descripcion: string;
  usuarioId: string | number;
  rol: UserRole;
  token?: string;
}): Promise<{ ok: boolean; id?: string | number; error?: string }> {
  return callAppsScript({
    accion: 'crearCurso',
    titulo: params.titulo,
    descripcion: params.descripcion,
    usuarioId: params.usuarioId,
    rol: params.rol,
    token: params.token,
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

export async function fetchSubmissionsFromSheets(
  cursoId: string | number,
  token?: string,
  estudianteNombre?: string
): Promise<RemoteSubmissionRow[] | null> {
  const res = await tryExtendedAction({
    accion: 'getEntregas',
    cursoId,
    token,
    estudianteNombre,
  });
  if (!res.synced || !res.data || !Array.isArray(res.data.entregas)) {
    return null;
  }
  return res.data.entregas as RemoteSubmissionRow[];
}

export async function deleteForumPostFromSheets(
  postId: string,
  token?: string
): Promise<boolean> {
  const cleanId = postId.startsWith('remote-') ? postId.slice(7) : postId;
  const res = await tryExtendedAction({
    accion: 'eliminarForo',
    postId: cleanId,
    token,
  });
  return res.synced;
}

export interface RemoteForumRow {
  id: string | number;
  curso_id: string | number;
  autor: string;
  rol: UserRole;
  fecha: string;
  mensaje: string;
}

export interface RemoteMaterialRow {
  id: string | number;
  curso_id: string | number;
  titulo: string;
  tipo: string;
  contenido: string;
}

export interface RemoteTaskRow {
  id: string | number;
  curso_id: string | number;
  titulo: string;
  instrucciones: string;
  fecha_entrega: string;
  puntos: number;
}

export interface RemoteCourseDetails {
  foro: RemoteForumRow[];
  pdfs: PdfResource[];
  lessons: Lesson[];
  quizzesByLesson: Record<string, QuizQuestion[]>;
  tasks: Assignment[];
}

function safeParseJson<T>(raw: string): T | null {
  try {
    const cleaned = raw.startsWith("'") ? raw.slice(1) : raw;
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  }
}

export async function fetchCourseDetailsFromSheets(
  cursoId: string | number
): Promise<RemoteCourseDetails | null> {
  const res = await tryExtendedAction({
    accion: 'getCursoDetalle',
    cursoId,
  });
  if (!res.synced || !res.data) {
    return null;
  }

  const rawForo = Array.isArray(res.data.foro) ? (res.data.foro as RemoteForumRow[]) : [];
  const rawMateriales = Array.isArray(res.data.materiales)
    ? (res.data.materiales as RemoteMaterialRow[])
    : [];
  const rawTareas = Array.isArray(res.data.tareas) ? (res.data.tareas as RemoteTaskRow[]) : [];

  const pdfs: PdfResource[] = [];
  const lessons: Lesson[] = [];
  const quizzesByLesson: Record<string, QuizQuestion[]> = {};

  rawMateriales.forEach((m, index) => {
    const tipo = String(m.tipo || 'clase').toLowerCase();
    const contenido = String(m.contenido || '');

    if (tipo === 'pdf') {
      const parsed = safeParseJson<{ url?: string; descripcion?: string; fecha?: string }>(
        contenido
      );
      const url = parsed?.url || contenido;
      if (isSafeHttpUrl(url)) {
        pdfs.push({
          id: `remote-pdf-${m.id}`,
          curso_id: m.curso_id,
          titulo: m.titulo || 'Documento PDF',
          descripcion: parsed?.descripcion || 'Material de estudio en PDF compartido por el profesor.',
          url,
          origen: 'enlace',
          fecha: parsed?.fecha || 'Google Sheets',
        });
      }
    } else if (tipo === 'quiz') {
      const parsed = safeParseJson<{
        lessonId?: string;
        pregunta?: string;
        opciones?: string[];
        correcta?: number;
        explicacion?: string;
      }>(contenido);
      if (parsed && parsed.pregunta && Array.isArray(parsed.opciones) && parsed.opciones.length >= 2) {
        const targetLesson = parsed.lessonId || 'clase-1';
        if (!quizzesByLesson[targetLesson]) quizzesByLesson[targetLesson] = [];
        quizzesByLesson[targetLesson].push({
          id: `remote-q-${m.id}`,
          pregunta: parsed.pregunta,
          opciones: parsed.opciones,
          correcta: Number(parsed.correcta) || 0,
          explicacion: parsed.explicacion || 'Pregunta añadida por el profesor.',
        });
      }
    } else if (tipo === 'clase') {
      lessons.push({
        id: `remote-clase-${m.id}`,
        numero: 10 + index,
        titulo: m.titulo || `Clase adicional ${index + 1}`,
        resumen: 'Clase publicada por el profesor desde Google Sheets.',
        duracion: '25 min',
        contenido: [
          {
            subtitulo: 'Desarrollo de la clase',
            texto: contenido,
          },
        ],
      });
    }
  });

  const tasks: Assignment[] = rawTareas.map((t) => ({
    id: String(t.id),
    curso_id: t.curso_id,
    titulo: t.titulo,
    instrucciones: t.instrucciones,
    fecha_entrega: t.fecha_entrega || 'Esta semana',
    puntos: Number(t.puntos) || 100,
  }));

  return {
    foro: rawForo,
    pdfs,
    lessons,
    quizzesByLesson,
    tasks,
  };
}

export interface ValidatedProjectFile {
  base64: string;
  dataUrl: string;
  fileName: string;
  mimeType: string;
  sizeLabel: string;
}

export async function validateFinalProjectFile(file: File): Promise<ValidatedProjectFile> {
  const maxBytes = 5 * 1024 * 1024; // 5 MB
  const lower = file.name.toLowerCase();
  const isPdf = lower.endsWith('.pdf');
  const isOpenXml = lower.endsWith('.docx') || lower.endsWith('.pptx');
  const isLegacyOffice = lower.endsWith('.doc') || lower.endsWith('.ppt');

  if (!isPdf && !isOpenXml && !isLegacyOffice) {
    throw new Error('Formato no permitido. Sube un archivo Word (.doc/.docx), PDF (.pdf) o PowerPoint (.ppt/.pptx).');
  }
  if (file.size === 0 || file.size > maxBytes) {
    throw new Error('El archivo supera el límite de 5 MB. Comprime un poco las imágenes si es necesario.');
  }

  const headerSlice = await file.slice(0, 5).arrayBuffer();
  const bytes = new Uint8Array(headerSlice);
  const magicStr = String.fromCharCode(...bytes);

  if (isPdf && magicStr !== '%PDF-') {
    throw new Error('El archivo PDF no tiene una cabecera válida (%PDF-).');
  }
  if (isOpenXml && !(bytes[0] === 0x50 && bytes[1] === 0x4b)) {
    throw new Error('El archivo .docx/.pptx no parece ser un documento válido de Office.');
  }
  if (isLegacyOffice && !(bytes[0] === 0xd0 && bytes[1] === 0xcf)) {
    throw new Error('El archivo .doc/.ppt no parece ser un documento válido de Office.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.includes(',')) {
        resolve(reader.result);
      } else {
        reject(new Error('No se pudo leer el archivo seleccionado.'));
      }
    };
    reader.onerror = () => reject(new Error('Error al leer el archivo.'));
    reader.readAsDataURL(file);
  });

  const base64 = dataUrl.split(',')[1] || '';
  const mimeType =
    file.type ||
    (isPdf
      ? 'application/pdf'
      : lower.endsWith('.docx')
      ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      : lower.endsWith('.pptx')
      ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
      : lower.endsWith('.doc')
      ? 'application/msword'
      : 'application/vnd.ms-powerpoint');

  const kb = Math.round(file.size / 1024);
  const sizeLabel = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;

  return {
    base64,
    dataUrl,
    fileName: file.name,
    mimeType,
    sizeLabel,
  };
}

export async function uploadFinalProjectToDrive(
  params: {
    token?: string;
    cursoId: string | number;
    grupo: string;
    equipo: string;
    integrantes: string;
    subidoPor: string;
    comentario: string;
    archivoNombre: string;
    archivoTipo: string;
    archivoTamano: string;
    archivoBase64: string;
    evidenciaMoodle: MoodleEvidenceSnapshot;
  },
  onProgress?: (pct: number, stage: string) => void
): Promise<{ ok: boolean; id?: string; archivo_url?: string; fecha?: string; error?: string }> {
  return callAppsScriptPostWithProgress(
    {
      accion: 'subirProyectoFinal',
      token: params.token,
      cursoId: params.cursoId,
      grupo: params.grupo,
      equipo: params.equipo,
      integrantes: params.integrantes,
      subidoPor: params.subidoPor,
      comentario: params.comentario,
      archivoNombre: params.archivoNombre,
      archivoTipo: params.archivoTipo,
      archivoTamano: params.archivoTamano,
      archivoBase64: params.archivoBase64,
      evidenciaMoodle: JSON.stringify(params.evidenciaMoodle),
    },
    onProgress
  );
}

interface RemoteFinalProjectRow {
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
  evidencia_moodle?: string;
  fecha: string;
  estado: 'Enviado para calificar' | 'Calificado';
  nota_teoria?: number | null;
  nota_practica?: number | null;
  nota_total?: number | null;
  clave_json?: string;
  retroalimentacion?: string;
}

const DEFAULT_EVIDENCE: MoodleEvidenceSnapshot = {
  clasesCompletadas: 0,
  totalClases: 6,
  cuestionariosHechos: 0,
  promedioCuestionarios: null,
  laboratorioPhishing: false,
  mensajesForo: 0,
  tareasEntregadas: 0,
  promedioTareas: null,
};

export interface FinalProjectsFetchResult {
  proyectos: FinalProjectSubmission[];
  configSubidas: UploadControlConfig;
}

export async function fetchFinalProjectsFromSheets(
  token?: string,
  grupo?: string
): Promise<FinalProjectsFetchResult | null> {
  const res = await tryExtendedAction({
    accion: 'getProyectosFinales',
    token,
    grupo,
  });
  if (!res.synced || !res.data || !Array.isArray(res.data.proyectos)) {
    return null;
  }

  const rawCfg = res.data.configSubidas as
    | {
        abierta?: boolean;
        fechaLimite?: string;
        maxPorGrupo?: number;
        gruposCerrados?: string[];
      }
    | undefined;
  const configSubidas: UploadControlConfig = {
    abierta: rawCfg ? rawCfg.abierta !== false : true,
    fechaLimite: rawCfg?.fechaLimite ? String(rawCfg.fechaLimite) : '',
    maxPorGrupo:
      rawCfg && rawCfg.maxPorGrupo !== undefined ? Math.max(0, Number(rawCfg.maxPorGrupo) || 0) : 8,
    gruposCerrados: Array.isArray(rawCfg?.gruposCerrados)
      ? rawCfg.gruposCerrados.map((g) => String(g))
      : [],
  };

  const proyectos: FinalProjectSubmission[] = (res.data.proyectos as RemoteFinalProjectRow[]).map((r) => {
    const parsedEvidence = r.evidencia_moodle
      ? safeParseJson<MoodleEvidenceSnapshot>(r.evidencia_moodle)
      : null;
    const parsedClave = r.clave_json
      ? safeParseJson<ProjectRubricCriterion[]>(r.clave_json)
      : null;

    const safeFileUrl = isSafeHttpUrl(r.archivo_url) ? r.archivo_url : '';
    const derivedDriveId =
      r.archivo_id ||
      (safeFileUrl.match(/\/d\/([^/]+)/)?.[1] ?? safeFileUrl.match(/[?&]id=([^&]+)/)?.[1] ?? '');

    const previewCandidate =
      r.archivo_preview_url ||
      (derivedDriveId ? `https://drive.google.com/file/d/${derivedDriveId}/preview` : '');
    const downloadCandidate =
      r.archivo_download_url ||
      (derivedDriveId ? `https://drive.google.com/uc?export=download&id=${derivedDriveId}` : '');

    return {
      id: String(r.id),
      curso_id: r.curso_id,
      grupo: r.grupo,
      equipo: r.equipo,
      integrantes: r.integrantes,
      subido_por: r.subido_por || undefined,
      comentario: r.comentario || undefined,
      archivo_id: derivedDriveId || undefined,
      archivo_nombre: r.archivo_nombre,
      archivo_url: safeFileUrl,
      archivo_preview_url: isSafeHttpUrl(previewCandidate) ? previewCandidate : undefined,
      archivo_download_url: isSafeHttpUrl(downloadCandidate) ? downloadCandidate : undefined,
      archivo_tipo: r.archivo_tipo,
      archivo_tamano: r.archivo_tamano,
      evidencia_moodle: parsedEvidence || DEFAULT_EVIDENCE,
      fecha: r.fecha,
      estado: r.estado === 'Calificado' ? 'Calificado' : 'Enviado para calificar',
      nota_teoria:
        r.nota_teoria !== null && r.nota_teoria !== undefined ? Number(r.nota_teoria) : undefined,
      nota_practica:
        r.nota_practica !== null && r.nota_practica !== undefined
          ? Number(r.nota_practica)
          : undefined,
      nota_total:
        r.nota_total !== null && r.nota_total !== undefined ? Number(r.nota_total) : undefined,
      clave:
        parsedClave && parsedClave.length > 0
          ? parsedClave
          : FINAL_PROJECT_CLAVE_BASE.map((c) => ({ ...c })),
      retroalimentacion: r.retroalimentacion || undefined,
    };
  });

  return { proyectos, configSubidas };
}

export async function gradeFinalProjectInSheets(params: {
  rol: UserRole;
  token?: string;
  proyectoId: string;
  notaTeoria: number;
  notaPractica: number;
  clave: ProjectRubricCriterion[];
  retroalimentacion: string;
}): Promise<{ ok: boolean; error?: string }> {
  return callAppsScriptPost({
    accion: 'calificarProyectoFinal',
    rol: params.rol,
    token: params.token,
    proyectoId: params.proyectoId,
    notaTeoria: params.notaTeoria,
    notaPractica: params.notaPractica,
    claveJson: JSON.stringify(params.clave),
    retroalimentacion: params.retroalimentacion,
  });
}

export async function saveUploadConfigInSheets(params: {
  rol: UserRole;
  token?: string;
  abierta: boolean;
  fechaLimite: string;
  maxPorGrupo: number;
  gruposCerrados: string[];
}): Promise<{ ok: boolean; configSubidas?: UploadControlConfig; error?: string }> {
  return callAppsScriptPost({
    accion: 'configurarSubidas',
    rol: params.rol,
    token: params.token,
    abierta: params.abierta,
    fechaLimite: params.fechaLimite,
    maxPorGrupo: params.maxPorGrupo,
    gruposCerrados: JSON.stringify(params.gruposCerrados),
  });
}

export async function fetchProjectFileFromDrive(params: {
  rol: UserRole;
  token?: string;
  proyectoId: string;
}): Promise<{
  ok: boolean;
  archivoNombre?: string;
  mimeType?: string;
  archivoBase64?: string;
  unsupportedAction?: boolean;
  error?: string;
}> {
  try {
    const res = await callAppsScriptPost<{
      ok: boolean;
      archivoNombre?: string;
      mimeType?: string;
      archivoBase64?: string;
      error?: string;
    }>(
      {
        accion: 'leerProyectoDrive',
        rol: params.rol,
        token: params.token,
        proyectoId: params.proyectoId,
      },
      45000
    );
    if (!res.ok && res.error === 'Accion no valida') {
      return { ok: false, unsupportedAction: true, error: res.error };
    }
    return res;
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : '';
    const isFailedFetch = rawMsg.toLowerCase().includes('failed to fetch');
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      error: isAbort
        ? 'Tiempo de espera agotado al descargar el archivo desde Drive. Descárgalo y usa el botón "Comparar local".'
        : isFailedFetch
        ? 'No se pudo leer desde Google Apps Script (cuando Código.gs tiene algún carácter suelto o falta publicar la Nueva versión v2.1, Google bloquea la respuesta). Revisa tu Código.gs en la pestaña Servidor o descarga el archivo y usa "Comparar local".'
        : rawMsg || 'Error de red al leer el archivo en Drive.',
    };
  }
}

export async function deleteFinalProjectInSheets(params: {
  rol: UserRole;
  token?: string;
  proyectoId: string;
}): Promise<{ ok: boolean; error?: string }> {
  return callAppsScriptPost({
    accion: 'eliminarProyectoFinal',
    rol: params.rol,
    token: params.token,
    proyectoId: params.proyectoId,
  });
}

export async function clearAllFinalProjectsInSheets(params: {
  rol: UserRole;
  token?: string;
}): Promise<{ ok: boolean; error?: string }> {
  return callAppsScriptPost({
    accion: 'limpiarProyectosFinales',
    rol: params.rol,
    token: params.token,
  });
}

export async function fetchServerStatus(): Promise<{
  ok: boolean;
  serverVersion?: string;
  servidorActivo?: boolean;
  serverEpoch?: string;
  fechaLimite?: string;
  botonProfesorVisible?: boolean;
  unsupportedAction?: boolean;
}> {
  const res = await tryExtendedAction({ accion: 'getServidorEstado' });
  if (res.unsupportedAction) {
    return { ok: false, unsupportedAction: true };
  }
  if (!res.synced || !res.data) {
    return { ok: false };
  }
  const activo = res.data.servidorActivo !== false;
  const epoch = res.data.serverEpoch ? String(res.data.serverEpoch) : undefined;
  const fechaLimite = res.data.fechaLimite ? String(res.data.fechaLimite) : undefined;
  const serverVersion = res.data.serverVersion ? String(res.data.serverVersion) : undefined;

  setLocalServerClosedFlag(!activo);
  if (epoch) {
    const prevEpoch = getLocalServerEpoch();
    if (prevEpoch && prevEpoch !== epoch) {
      clearAllLocalTeamLocks();
    }
    setLocalServerEpoch(epoch);
  }
  if (!activo) {
    clearAllLocalTeamLocks();
  }

  const btnVisible =
    res.data.botonProfesorVisible !== undefined
      ? res.data.botonProfesorVisible !== false
      : getLocalTeacherButtonVisible();
  setLocalTeacherButtonVisible(btnVisible);
  return {
    ok: true,
    serverVersion,
    servidorActivo: activo,
    serverEpoch: epoch,
    fechaLimite,
    botonProfesorVisible: btnVisible,
  };
}

export async function setTeacherButtonVisibleState(params: {
  rol: UserRole;
  token?: string;
  visible: boolean;
}): Promise<{
  ok: boolean;
  botonProfesorVisible?: boolean;
  unsupportedAction?: boolean;
  error?: string;
}> {
  setLocalTeacherButtonVisible(params.visible);
  try {
    const res = await callAppsScriptPost<{
      ok: boolean;
      botonProfesorVisible?: boolean;
      error?: string;
    }>({
      accion: 'configurarBotonProfesor',
      rol: params.rol,
      token: params.token,
      visible: params.visible,
    });
    if (!res.ok && res.error === 'Accion no valida') {
      return { ok: false, unsupportedAction: true, error: res.error };
    }
    return res;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Error de red al guardar visibilidad.',
    };
  }
}

export async function setServerActiveState(params: {
  rol: UserRole;
  token?: string;
  activo: boolean;
}): Promise<{ ok: boolean; servidorActivo?: boolean; serverEpoch?: string; error?: string }> {
  const res = await callAppsScriptPost<{
    ok: boolean;
    servidorActivo?: boolean;
    serverEpoch?: string;
    error?: string;
  }>({
    accion: 'configurarServidorEstado',
    rol: params.rol,
    token: params.token,
    activo: params.activo,
  });
  if (res.ok) {
    setLocalServerClosedFlag(!params.activo);
    if (!params.activo) {
      clearAllLocalTeamLocks();
    }
    if (res.serverEpoch) {
      const prevEpoch = getLocalServerEpoch();
      if (prevEpoch && prevEpoch !== res.serverEpoch) {
        clearAllLocalTeamLocks();
      }
      setLocalServerEpoch(res.serverEpoch);
    }
  }
  return res;
}

export interface RemoteUserAccount {
  id: string;
  nombre: string;
  usuario: string;
  rol: UserRole | string;
}

export async function fetchUsersFromSheets(token?: string): Promise<{
  ok: boolean;
  usuarios?: RemoteUserAccount[];
  unsupportedAction?: boolean;
  error?: string;
}> {
  const res = await tryExtendedAction({
    accion: 'getUsuarios',
    rol: 'profesor',
    token,
  });
  if (res.unsupportedAction) {
    return { ok: false, unsupportedAction: true };
  }
  if (!res.synced || !res.data || !Array.isArray(res.data.usuarios)) {
    return {
      ok: false,
      error: (res.data?.error as string) || 'No se pudo cargar la lista de usuarios.',
    };
  }
  return {
    ok: true,
    usuarios: res.data.usuarios as RemoteUserAccount[],
  };
}

export async function changeUserPasswordInSheets(params: {
  rol: UserRole;
  token?: string;
  usuarioObjetivo: string;
  nuevaClave: string;
}): Promise<{ ok: boolean; error?: string; unsupportedAction?: boolean }> {
  try {
    const res = await callAppsScriptPost<{ ok: boolean; error?: string }>({
      accion: 'cambiarClaveUsuario',
      rol: params.rol,
      token: params.token,
      usuarioObjetivo: params.usuarioObjetivo,
      nuevaClave: params.nuevaClave,
    });
    if (!res.ok && res.error === 'Accion no valida') {
      return { ok: false, unsupportedAction: true, error: res.error };
    }
    return res;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Error de red al cambiar contraseña.',
    };
  }
}

export interface TeamRegistrationResult {
  ok: boolean;
  id?: string;
  actualizado?: boolean;
  continuandoProgreso?: boolean;
  registroVigente?: boolean;
  registroBloqueado?: boolean;
  fechaLimite?: string;
  entregasCount?: number;
  penalizacionPts?: number;
  jefeRegistrado?: string;
  unsupportedAction?: boolean;
  error?: string;
}

export async function registerTeamSessionInSheets(params: {
  token?: string;
  grupo: string;
  equipo: string;
  jefeEquipo: string;
  integrantes: string;
}): Promise<TeamRegistrationResult> {
  try {
    const res = await callAppsScriptPost<TeamRegistrationResult>({
      accion: 'registrarEquipoSesion',
      token: params.token,
      grupo: params.grupo,
      equipo: params.equipo,
      jefeEquipo: params.jefeEquipo,
      integrantes: params.integrantes,
    });
    if (!res.ok && res.error === 'Accion no valida') {
      return { ok: false, unsupportedAction: true, error: res.error };
    }
    if (res.ok && typeof res.penalizacionPts === 'number') {
      setLocalTeamPenalty(params.grupo, params.equipo, res.penalizacionPts);
    }
    return res;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Error de red al registrar el equipo.',
    };
  }
}

export async function fetchTeamRegistryFromSheets(token?: string): Promise<TeamSessionRecord[] | null> {
  const res = await tryExtendedAction({
    accion: 'getEquiposRegistro',
    rol: 'profesor',
    token,
  });
  if (!res.synced || !res.data || !Array.isArray(res.data.equipos)) {
    return null;
  }
  const list = res.data.equipos as TeamSessionRecord[];
  list.forEach((eq) => {
    if (typeof eq.penalizacionPts === 'number') {
      setLocalTeamPenalty(eq.grupo, eq.equipo, eq.penalizacionPts);
    }
  });
  return list;
}

export async function resetTeamProgressInSheets(params: {
  rol: UserRole;
  token?: string;
  grupo: string;
  equipo: string;
  modo: TeamResetMode;
  recordIds?: TeamResetRecordIds;
}): Promise<{
  ok: boolean;
  serverVersion?: string;
  entregasEliminadas?: number;
  modo?: TeamResetMode;
  justificado?: boolean;
  penalizacionPts?: number;
  unsupportedAction?: boolean;
  error?: string;
}> {
  if (!params.token) {
    return {
      ok: false,
      error:
        'Tu sesión docente actual no tiene token del servidor. Cierra sesión y vuelve a entrar como profesor para poder borrar registros en Google Sheets.',
    };
  }
  const esJustificado = params.modo !== 'injustificado';
  const toCsv = (ids?: string[], stripRemotePrefix = false) => {
    if (!ids || ids.length === 0) return '';
    return Array.from(
      new Set(
        ids
          .map((x) => {
            const trimmed = String(x || '').trim();
            return stripRemotePrefix ? trimmed.replace(/^remote-/, '') : trimmed;
          })
          .filter(Boolean)
      )
    ).join(',');
  };
  const regCsv = toCsv(params.recordIds?.registryIds);
  const subCsv = toCsv(params.recordIds?.submissionIds);
  const forumCsv = toCsv(params.recordIds?.forumIds, true);
  const projCsv = toCsv(params.recordIds?.projectIds);

  const payload: Record<string, string | number | undefined> = {
    accion: 'reiniciarAvanceEquipo',
    rol: params.rol,
    token: params.token,
    grupo: params.grupo,
    equipo: params.equipo,
    modo: params.modo,
    justificado: esJustificado ? 'true' : 'false',
    ...(regCsv ? { registryIds: regCsv } : {}),
    ...(subCsv ? { submissionIds: subCsv } : {}),
    ...(forumCsv ? { forumIds: forumCsv } : {}),
    ...(projCsv ? { projectIds: projCsv } : {}),
  };

  const queryCheck = new URLSearchParams();
  Object.entries(payload).forEach(([k, v]) => {
    if (v !== undefined) queryCheck.set(k, String(v));
  });
  const usePostFallback = queryCheck.toString().length > 1400;

  try {
    type ResetResp = {
      ok: boolean;
      serverVersion?: string;
      entregasEliminadas?: number;
      modo?: TeamResetMode;
      justificado?: boolean;
      penalizacionPts?: number;
      error?: string;
    };
    const res = usePostFallback
      ? await callAppsScriptPost<ResetResp>(payload, 18000)
      : await callAppsScript<ResetResp>(payload, 15000);
    if (!res.ok && res.error === 'Accion no valida') {
      return { ok: false, unsupportedAction: true, error: res.error };
    }
    if (res.ok) {
      resetLocalTeamLock(params.grupo, params.equipo);
      if (params.modo === 'probando') {
        setLocalTeamPenalty(params.grupo, params.equipo, 0);
      } else if (typeof res.penalizacionPts === 'number') {
        setLocalTeamPenalty(params.grupo, params.equipo, res.penalizacionPts);
      } else if (params.modo === 'injustificado') {
        addLocalTeamPenalty(params.grupo, params.equipo, 2);
      }
    }
    return res;
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      error: isAbort
        ? 'El servidor tardó más de 15 s en responder. Actualiza Code.gs v2.8 (que es instantáneo) en script.google.com y publica una Nueva versión.'
        : err instanceof Error
        ? err.message
        : 'Error de red al reiniciar/eliminar el registro del equipo.',
    };
  }
}

export async function clearAllRecordsInSheets(params: {
  rol: UserRole;
  token?: string;
}): Promise<{
  ok: boolean;
  serverVersion?: string;
  serverEpoch?: string;
  unsupportedAction?: boolean;
  error?: string;
}> {
  if (!params.token) {
    return {
      ok: false,
      error:
        'Tu sesión docente actual no tiene token del servidor. Cierra sesión y vuelve a entrar como profesor para borrar todos los registros en Google Sheets.',
    };
  }
  try {
    const res = await callAppsScript<{
      ok: boolean;
      serverVersion?: string;
      serverEpoch?: string;
      error?: string;
    }>(
      {
        accion: 'limpiarTodosRegistros',
        rol: params.rol,
        token: params.token,
      },
      20000
    );
    if (!res.ok && res.error === 'Accion no valida') {
      return { ok: false, unsupportedAction: true, error: res.error };
    }
    if (res.ok) {
      clearAllLocalTeamLocks();
      if (res.serverEpoch) {
        setLocalServerEpoch(res.serverEpoch);
      }
    }
    return res;
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      error: isAbort
        ? 'El servidor tardó más de 20 s en responder. Actualiza Code.gs v2.8 en script.google.com y publica una Nueva versión.'
        : err instanceof Error
        ? err.message
        : 'Error de red al borrar todos los registros.',
    };
  }
}

export async function clearTeamPenaltyInSheets(params: {
  rol: UserRole;
  token?: string;
  grupo: string;
  equipo: string;
}): Promise<{ ok: boolean; penalizacionPts?: number; unsupportedAction?: boolean; error?: string }> {
  setLocalTeamPenalty(params.grupo, params.equipo, 0);
  try {
    const res = await callAppsScript<{
      ok: boolean;
      penalizacionPts?: number;
      error?: string;
    }>(
      {
        accion: 'quitarPenalizacionEquipo',
        rol: params.rol,
        token: params.token,
        grupo: params.grupo,
        equipo: params.equipo,
      },
      12000
    );
    if (!res.ok && res.error === 'Accion no valida') {
      return { ok: false, unsupportedAction: true, error: res.error };
    }
    return res;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Error de red al retirar penalización.',
    };
  }
}
