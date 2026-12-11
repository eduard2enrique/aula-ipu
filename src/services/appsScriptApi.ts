import {
  FINAL_PROJECT_CLAVE_BASE,
  PROFESSOR_NAME,
  teamRostersMatch,
} from '../data/cybersecurityCourse';
import type {
  Assignment,
  Course,
  FinalProjectSubmission,
  ForumPostEstado,
  ForumReactionKey,
  ForumReactionsMap,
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

import { STORAGE_NS } from '../config/appMode';

const LEGACY_PROF_PASS_KEY = `${STORAGE_NS}prof_password_v1`;
const PROF_PASS_HASH_KEY = `${STORAGE_NS}prof_pass_hash_v2`;
const GROUP_PASS_HASHES_KEY = `${STORAGE_NS}group_pass_hashes_v1`;
const TEACHER_BTN_VISIBLE_KEY = `${STORAGE_NS}teacher_btn_visible_v1`;
const SERVER_CLOSED_KEY = `${STORAGE_NS}server_closed_v1`;
const SERVER_EPOCH_KEY = `${STORAGE_NS}server_epoch_v1`;
const TEAM_LOCKS_KEY = `${STORAGE_NS}team_locks_v1`;
const TEAM_PENALTIES_KEY = `${STORAGE_NS}team_penalties_v1`;
const MANUAL_LOGOUT_KEY = `${STORAGE_NS}manual_logout_v1`;
const PASS_SALT = 'ipu-alf-eduardo-2026:';

// Token kept strictly in memory (never written to localStorage). Reloads rely on HttpOnly aula_session cookie.
let inMemorySessionToken: string | null = null;

export function setSessionTokenInMemory(token: string | null | undefined): void {
  inMemorySessionToken = token && token.trim() ? token.trim() : null;
}

export function getSessionTokenInMemory(): string | null {
  return inMemorySessionToken;
}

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

export interface LocalTeamLockEntry {
  grupo: string;
  equipo: string;
  jefeEquipo: string;
  integrantes: string;
  fechaRegistro: string;
  fechaLimite?: string;
}

export function markManualLogout(manual: boolean): void {
  try {
    if (manual) {
      localStorage.setItem(MANUAL_LOGOUT_KEY, 'true');
    } else {
      localStorage.removeItem(MANUAL_LOGOUT_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function wasManualLogout(): boolean {
  try {
    return localStorage.getItem(MANUAL_LOGOUT_KEY) === 'true';
  } catch {
    return false;
  }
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

export function getPrimaryLocalTeamLock(): LocalTeamLockEntry | null {
  const entries = Object.values(readLocalTeamLocks()).filter(
    (entry) => Boolean(entry?.grupo && entry?.equipo && entry?.jefeEquipo)
  );
  if (entries.length === 0) return null;
  return entries[entries.length - 1];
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
    localStorage.removeItem(MANUAL_LOGOUT_KEY);
  } catch {
    // Ignore storage errors
  }
}

async function sha256Hex(value: string): Promise<string> {
  const input = `${PASS_SALT}${value.trim()}`;
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Verificación criptográfica local no disponible.');
  }
  const encoded = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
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
    if (!savedHash) return false;
    const candidateHash = await sha256Hex(claveIngresada);
    return candidateHash === savedHash;
  } catch {
    return false;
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
    if (!savedHash) return false;
    const candidateHash = await sha256Hex(claveIngresada.trim());
    return candidateHash === savedHash;
  } catch {
    return false;
  }
}

export function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const trimmed = rawUrl.trim();
    if (trimmed.startsWith('/api/')) return true;
    const parsed = new URL(trimmed);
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
  const maxBytes = 2 * 1024 * 1024;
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
      'El PDF supera el límite de 2 MB para envío local. Para libros pesados, usa un enlace HTTPS.'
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

// Legacy exports kept as no-ops for backwards compatibility
export function getAppsScriptUrl(): string {
  return '/api';
}
export function setAppsScriptUrl(_url: string): void {
  // Handled natively via same-origin /api endpoints
}

interface ApiFetchOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  tokenOverride?: string;
  timeoutMs?: number;
}

const COLD_START_RETRY_DELAYS_MS = [3000, 4500, 6000, 8000, 9000, 10000];
const WAKE_REVEAL_DELAY_MS = 2000;

export type ServerWakePhase = 'idle' | 'waking' | 'ready' | 'timeout';

export interface ServerWakeState {
  phase: ServerWakePhase;
  startedAt: number | null;
  elapsedSeconds: number;
  attempt: number;
}

let wakeState: ServerWakeState = {
  phase: 'idle',
  startedAt: null,
  elapsedSeconds: 0,
  attempt: 0,
};
let activeWakeRequests = 0;
let wakeRevealTimer: number | null = null;
let wakeTickTimer: number | null = null;
let wakeReadyResetTimer: number | null = null;
let inFlightWarmupPromise: Promise<boolean> | null = null;
const wakeListeners = new Set<(state: ServerWakeState) => void>();

function emitWakeState(): void {
  const snapshot: ServerWakeState = { ...wakeState };
  wakeListeners.forEach((listener) => {
    try {
      listener(snapshot);
    } catch {
      // Ignore subscriber errors
    }
  });
}

function clearWakeTimers(): void {
  if (typeof window === 'undefined') return;
  if (wakeRevealTimer !== null) {
    window.clearTimeout(wakeRevealTimer);
    wakeRevealTimer = null;
  }
  if (wakeTickTimer !== null) {
    window.clearInterval(wakeTickTimer);
    wakeTickTimer = null;
  }
}

function enterWakingPhase(attempt = 1): void {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  if (wakeReadyResetTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(wakeReadyResetTimer);
    wakeReadyResetTimer = null;
  }
  if (wakeRevealTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(wakeRevealTimer);
    wakeRevealTimer = null;
  }
  const now = Date.now();
  const startedAt = wakeState.phase === 'waking' && wakeState.startedAt ? wakeState.startedAt : now;
  const elapsedSeconds = Math.max(2, Math.floor((now - startedAt) / 1000));
  wakeState = {
    phase: 'waking',
    startedAt,
    elapsedSeconds,
    attempt: Math.max(attempt, wakeState.attempt),
  };
  emitWakeState();

  if (typeof window !== 'undefined' && wakeTickTimer === null) {
    wakeTickTimer = window.setInterval(() => {
      if (wakeState.phase !== 'waking' || !wakeState.startedAt) return;
      const nextElapsed = Math.max(2, Math.floor((Date.now() - wakeState.startedAt) / 1000));
      if (nextElapsed !== wakeState.elapsedSeconds) {
        wakeState = { ...wakeState, elapsedSeconds: nextElapsed };
        emitWakeState();
      }
    }, 1000);
  }
}

function beginWakeTracking(): void {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  activeWakeRequests += 1;
  if (
    typeof window !== 'undefined' &&
    (wakeState.phase === 'idle' || wakeState.phase === 'timeout' || wakeState.phase === 'ready') &&
    wakeRevealTimer === null
  ) {
    wakeRevealTimer = window.setTimeout(() => {
      wakeRevealTimer = null;
      if (activeWakeRequests > 0) {
        enterWakingPhase(1);
      }
    }, WAKE_REVEAL_DELAY_MS);
  }
}

function endWakeTracking(outcome: 'success' | 'timeout' | 'abort'): void {
  activeWakeRequests = Math.max(0, activeWakeRequests - 1);

  if (outcome === 'success') {
    activeWakeRequests = 0;
    clearWakeTimers();
    const wasWakingOrTimeout = wakeState.phase === 'waking' || wakeState.phase === 'timeout';
    if (wasWakingOrTimeout) {
      wakeState = {
        phase: 'ready',
        startedAt: null,
        elapsedSeconds: 0,
        attempt: 0,
      };
      emitWakeState();
      if (typeof window !== 'undefined') {
        if (wakeReadyResetTimer !== null) window.clearTimeout(wakeReadyResetTimer);
        wakeReadyResetTimer = window.setTimeout(() => {
          wakeReadyResetTimer = null;
          if (wakeState.phase === 'ready') {
            wakeState = { phase: 'idle', startedAt: null, elapsedSeconds: 0, attempt: 0 };
            emitWakeState();
          }
        }, 3200);
      }
    } else if (wakeState.phase !== 'idle') {
      wakeState = { phase: 'idle', startedAt: null, elapsedSeconds: 0, attempt: 0 };
      emitWakeState();
    }
    return;
  }

  if (activeWakeRequests > 0) return;
  clearWakeTimers();
  if (outcome === 'timeout') {
    wakeState = {
      phase: 'timeout',
      startedAt: wakeState.startedAt,
      elapsedSeconds: wakeState.elapsedSeconds,
      attempt: wakeState.attempt,
    };
    emitWakeState();
  } else if (wakeState.phase !== 'idle') {
    wakeState = { phase: 'idle', startedAt: null, elapsedSeconds: 0, attempt: 0 };
    emitWakeState();
  }
}

export function getServerWakeStatus(): ServerWakeState {
  return { ...wakeState };
}

export function subscribeServerWakeStatus(
  listener: (state: ServerWakeState) => void
): () => void {
  wakeListeners.add(listener);
  listener({ ...wakeState });
  return () => {
    wakeListeners.delete(listener);
  };
}

function isTransientWakeupResponse(status: number, contentType: string, text: string): boolean {
  if (status === 405) return false;
  if (status === 502 || status === 504) return true;
  const trimmed = text.trimStart();
  const isHtml =
    contentType.includes('text/html') ||
    trimmed.startsWith('<!doctype') ||
    trimmed.startsWith('<!DOCTYPE') ||
    trimmed.startsWith('<html');
  if (status === 503 && !contentType.includes('application/json')) return true;
  if (isHtml && (status === 200 || status === 503 || status >= 500)) return true;
  return false;
}

export async function warmUpClassroomServer(force = false): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  if (!force && inFlightWarmupPromise) return inFlightWarmupPromise;

  const runner = (async (): Promise<boolean> => {
    const deadline = Date.now() + 75000;
    beginWakeTracking();
    let outcome: 'success' | 'timeout' | 'abort' = 'abort';
    try {
      for (let attempt = 0; attempt <= COLD_START_RETRY_DELAYS_MS.length; attempt++) {
        const remainingMs = Math.max(4000, deadline - Date.now());
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer =
          controller && typeof window !== 'undefined'
            ? window.setTimeout(() => controller.abort(), Math.min(remainingMs, 15000))
            : 0;
        try {
          const res = await fetch('/api/health', {
            method: 'GET',
            cache: 'no-store',
            signal: controller?.signal,
          });
          const contentType = (res.headers.get('content-type') || '').toLowerCase();
          const text = await res.text();
          if (res.ok && contentType.includes('application/json')) {
            outcome = 'success';
            return true;
          }
          if (
            attempt < COLD_START_RETRY_DELAYS_MS.length &&
            (typeof navigator === 'undefined' || navigator.onLine !== false) &&
            isTransientWakeupResponse(res.status, contentType, text) &&
            Date.now() + COLD_START_RETRY_DELAYS_MS[attempt] < deadline - 2000
          ) {
            enterWakingPhase(attempt + 1);
            await new Promise((resolve) => setTimeout(resolve, COLD_START_RETRY_DELAYS_MS[attempt]));
            continue;
          }
          outcome = isTransientWakeupResponse(res.status, contentType, text) ? 'timeout' : 'abort';
          return false;
        } catch (err) {
          const isAbort = err instanceof Error && err.name === 'AbortError';
          if (
            (isAbort || wakeState.phase === 'waking') &&
            attempt < COLD_START_RETRY_DELAYS_MS.length &&
            (typeof navigator === 'undefined' || navigator.onLine !== false) &&
            Date.now() + 3000 < deadline
          ) {
            enterWakingPhase(attempt + 1);
            await new Promise((resolve) => setTimeout(resolve, 2500));
            continue;
          }
          outcome = wakeState.phase === 'waking' ? 'timeout' : 'abort';
          return false;
        } finally {
          if (timer && typeof window !== 'undefined') window.clearTimeout(timer);
        }
      }
      outcome = 'timeout';
      return false;
    } finally {
      endWakeTracking(outcome);
    }
  })();

  inFlightWarmupPromise = runner;
  void runner.finally(() => {
    if (inFlightWarmupPromise === runner) {
      inFlightWarmupPromise = null;
    }
  });
  return runner;
}

async function apiFetch<T>(url: string, options: ApiFetchOptions = {}): Promise<T> {
  const totalBudgetMs = options.timeoutMs ?? 75000;
  const deadline = Date.now() + totalBudgetMs;

  const authToken = options.tokenOverride || inMemorySessionToken;
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  beginWakeTracking();
  let wakeOutcome: 'success' | 'timeout' | 'abort' = 'abort';

  try {
    for (let attempt = 0; attempt <= COLD_START_RETRY_DELAYS_MS.length; attempt++) {
      const remainingMs = Math.max(4000, deadline - Date.now());
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), remainingMs);

      try {
        const res = await fetch(url, {
          method: options.method || 'GET',
          credentials: 'same-origin',
          headers,
          body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
          signal: controller.signal,
        });

        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        const text = await res.text();

        if (
          attempt < COLD_START_RETRY_DELAYS_MS.length &&
          (typeof navigator === 'undefined' || navigator.onLine !== false) &&
          isTransientWakeupResponse(res.status, contentType, text) &&
          Date.now() + COLD_START_RETRY_DELAYS_MS[attempt] < deadline - 2000
        ) {
          enterWakingPhase(attempt + 1);
          await new Promise((resolve) => setTimeout(resolve, COLD_START_RETRY_DELAYS_MS[attempt]));
          continue;
        }

        let parsed: T & { ok?: boolean; error?: string; servidorCerrado?: boolean };
        try {
          parsed = JSON.parse(text) as T & {
            ok?: boolean;
            error?: string;
            servidorCerrado?: boolean;
          };
        } catch {
          if (res.status === 405) {
            throw new Error(
              'Esta dirección solo sirve archivos estáticos (como GitHub Pages) y no tiene conectado el servidor del aula (HTTP 405). Abre la aplicación desde su enlace activo de Cloud Run / AI Studio.'
            );
          }
          if (isTransientWakeupResponse(res.status, contentType, text)) {
            wakeOutcome = 'timeout';
            throw new Error(
              'El servidor del aula sigue despertando después de estar en reposo. Espera unos segundos e intenta de nuevo.'
            );
          }
          throw new Error(`El servidor respondió con estado HTTP ${res.status}.`);
        }

        wakeOutcome = 'success';

        if (parsed.servidorCerrado) {
          setLocalServerClosedFlag(true);
          throw new ServerClosedError(
            parsed.error ||
              'El profesor desconectó esta Aula Virtual del servidor. Todas las sesiones estudiantiles fueron invalidadas.'
          );
        }

        if (!res.ok) {
          if (parsed && typeof parsed === 'object') {
            return Object.assign({}, parsed, { httpStatus: res.status });
          }
          return parsed;
        }

        return parsed;
      } catch (err) {
        const isTransientNetworkWhileWaking =
          wakeState.phase === 'waking' &&
          attempt < 2 &&
          (typeof navigator === 'undefined' || navigator.onLine !== false) &&
          Date.now() + 3000 < deadline &&
          err instanceof Error &&
          err.name !== 'AbortError' &&
          !err.message.includes('HTTP 405') &&
          !(err instanceof ServerClosedError);
        if (isTransientNetworkWhileWaking) {
          enterWakingPhase(attempt + 1);
          await new Promise((resolve) => setTimeout(resolve, 2500));
          continue;
        }
        throw err;
      } finally {
        window.clearTimeout(timer);
      }
    }

    wakeOutcome = 'timeout';
    throw new Error(
      'El servidor del aula sigue despertando después de estar en reposo. Espera unos segundos e intenta de nuevo.'
    );
  } finally {
    endWakeTracking(wakeOutcome);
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
  needsPasswordChange?: boolean;
  usuario?: {
    id: string | number;
    nombre: string;
    usuario?: string;
    rol: UserRole;
  };
}

export async function loginWithSheets(usuario: string, clave: string): Promise<UserSession> {
  const res = await apiFetch<LoginResponse>('/api/classroom/login', {
    method: 'POST',
    body: {
      usuario: usuario.trim(),
      clave: clave.trim(),
    },
  });

  if (res.servidorCerrado) {
    setLocalServerClosedFlag(true);
    throw new ServerClosedError(
      res.error ||
        'El profesor desconectó esta Aula Virtual del servidor. Todas las sesiones estudiantiles fueron invalidadas.'
    );
  }

  if (!res.ok || !res.usuario) {
    throw new Error(res.error || 'No se pudo iniciar sesión en el Aula Virtual.');
  }

  setSessionTokenInMemory(res.token);
  markManualLogout(false);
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
    serverEpoch: res.serverEpoch,
    fechaLimite: res.fechaLimite || undefined,
    needsPasswordChange: Boolean(res.needsPasswordChange),
    source: 'sheets',
  };
}

export async function authenticateProfessorWithGoogle(
  firebaseIdToken: string
): Promise<UserSession> {
  const res = await apiFetch<LoginResponse>('/api/auth/google-session', {
    method: 'POST',
    tokenOverride: firebaseIdToken,
    body: {},
  });

  if (!res.ok || !res.usuario) {
    throw new Error(
      res.error || 'No se pudo validar tu cuenta de Google en el Aula Virtual.'
    );
  }

  setSessionTokenInMemory(res.token);
  if (res.serverEpoch) {
    setLocalServerEpoch(res.serverEpoch);
  }

  return {
    id: res.usuario.id,
    nombre: res.usuario.nombre || PROFESSOR_NAME,
    usuario: res.usuario.usuario || 'enrique',
    rol: 'profesor',
    serverEpoch: res.serverEpoch,
    fechaLimite: res.fechaLimite || undefined,
    needsPasswordChange: Boolean(res.needsPasswordChange),
    source: 'sheets',
  };
}

export async function restoreSessionFromServer(): Promise<{
  ok: boolean;
  token?: string;
  serverEpoch?: string;
  fechaLimite?: string;
  needsPasswordChange?: boolean;
  usuario?: {
    id: string;
    usuario: string;
    nombre: string;
    rol: UserRole;
  };
}> {
  try {
    const res = await apiFetch<{
      ok: boolean;
      token?: string;
      serverEpoch?: string;
      fechaLimite?: string;
      needsPasswordChange?: boolean;
      usuario?: {
        id: string;
        usuario: string;
        nombre: string;
        rol: UserRole;
      };
    }>('/api/auth/me', { method: 'GET', timeoutMs: 60000 });
    if (res.ok && res.token) {
      setSessionTokenInMemory(res.token);
    }
    return res;
  } catch {
    return { ok: false };
  }
}

export async function logoutFromClassroom(): Promise<void> {
  setSessionTokenInMemory(null);
  try {
    await apiFetch('/api/classroom/logout', { method: 'POST', body: {} });
  } catch {
    // Ignore offline errors during logout
  }
}

export async function authenticateStudentGroupWithSheets(
  grupo: string,
  clave: string,
  nombreEstudiante?: string
): Promise<UserSession> {
  if (getLocalServerClosedFlag()) {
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

  const session = await loginWithSheets(grupo.trim(), clave);
  return {
    ...session,
    nombre:
      nombreEstudiante && nombreEstudiante.trim()
        ? `${nombreEstudiante.trim()} (${grupo})`
        : session.nombre,
    grupo,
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
  _usuarioId: string | number,
  _rol: UserRole
): Promise<Course[]> {
  const res = await apiFetch<GetCursosResponse>('/api/courses', { method: 'GET' });
  if (!res.ok || !res.cursos) {
    throw new Error(res.error || 'No se pudieron obtener los cursos');
  }

  return res.cursos.map((c) => ({
    id: c.id,
    titulo: c.titulo,
    descripcion: c.descripcion || 'Curso sincronizado en la nube del Aula Virtual.',
    profesor: PROFESSOR_NAME,
    profesor_id: c.profesor_id,
    codigo: `IPU-${c.id}`,
    categoria: 'Aula Virtual · Curso Activo',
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
  return apiFetch('/api/courses', {
    method: 'POST',
    tokenOverride: params.token,
    body: {
      titulo: params.titulo,
      descripcion: params.descripcion,
    },
  });
}

export async function tryExtendedAction(
  params: Record<string, unknown>
): Promise<{
  synced: boolean;
  unsupportedAction?: boolean;
  httpStatus?: number;
  data?: Record<string, unknown>;
}> {
  const accion = String(params.accion || '');
  const token = typeof params.token === 'string' ? params.token : undefined;
  const wrap = (data: Record<string, unknown>) => ({
    synced: Boolean(data.ok),
    ...(typeof data.httpStatus === 'number' ? { httpStatus: data.httpStatus } : {}),
    data,
  });

  try {
    if (accion === 'getEntregas') {
      const q = new URLSearchParams();
      if (params.cursoId) q.set('cursoId', String(params.cursoId));
      if (params.estudianteNombre) q.set('estudianteNombre', String(params.estudianteNombre));
      const data = await apiFetch<Record<string, unknown>>(`/api/submissions?${q.toString()}`, {
        method: 'GET',
        tokenOverride: token,
      });
      return wrap(data);
    }

    if (accion === 'entregarTarea') {
      const data = await apiFetch<Record<string, unknown>>('/api/submissions', {
        method: 'POST',
        tokenOverride: token,
        body: {
          cursoId: params.cursoId || 'ciberseguridad-ipu',
          tareaId: params.tareaId,
          estudianteNombre: params.estudianteNombre,
          grupo: params.grupo,
          texto: params.texto,
          puntosAuto: params.puntosAuto,
          retroAuto: params.retroAuto,
        },
      });
      return wrap(data);
    }

    if (accion === 'calificarEntrega') {
      const data = await apiFetch<Record<string, unknown>>(
        `/api/submissions/${encodeURIComponent(String(params.entregaId || ''))}/grade`,
        {
          method: 'PATCH',
          tokenOverride: token,
          body: {
            puntos: params.puntos,
            retroalimentacion: params.retroalimentacion,
            ...(params.questionScores ? { questionScores: params.questionScores } : {}),
          },
        }
      );
      return wrap(data);
    }

    if (accion === 'calificarForo') {
      const data = await apiFetch<Record<string, unknown>>('/api/forum/grade', {
        method: 'POST',
        tokenOverride: token,
        body: {
          cursoId: params.cursoId || 'ciberseguridad-ipu',
          grupo: params.grupo,
          equipo: params.equipo,
          puntos: params.puntos,
          retroalimentacion: params.retroalimentacion,
          criterios: params.criterios,
          postsCount: params.postsCount,
        },
      });
      return wrap(data);
    }

    if (accion === 'getCursoDetalle') {
      const cid = encodeURIComponent(String(params.cursoId || 'ciberseguridad-ipu'));
      const data = await apiFetch<Record<string, unknown>>(`/api/courses/${cid}/details`, {
        method: 'GET',
        tokenOverride: token,
      });
      return wrap(data);
    }

    if (accion === 'publicarForo') {
      const data = await apiFetch<Record<string, unknown>>('/api/forum', {
        method: 'POST',
        tokenOverride: token,
        body: {
          cursoId: params.cursoId || 'ciberseguridad-ipu',
          autor: params.autor,
          ...(params.equipo ? { equipo: params.equipo } : {}),
          mensaje: params.mensaje,
          titulo: params.titulo || '',
          estado: params.estado || 'debate',
        },
      });
      return wrap(data);
    }

    if (accion === 'eliminarForo') {
      const pid = encodeURIComponent(String(params.postId || ''));
      const data = await apiFetch<Record<string, unknown>>(`/api/forum/${pid}`, {
        method: 'DELETE',
        tokenOverride: token,
      });
      return { synced: Boolean(data.ok), data };
    }

    if (accion === 'crearMaterial') {
      const data = await apiFetch<Record<string, unknown>>('/api/materials', {
        method: 'POST',
        tokenOverride: token,
        body: {
          cursoId: params.cursoId || 'ciberseguridad-ipu',
          titulo: params.titulo,
          tipo: params.tipo,
          contenido: params.contenido,
        },
      });
      return { synced: Boolean(data.ok), data };
    }

    if (accion === 'crearTarea') {
      const data = await apiFetch<Record<string, unknown>>('/api/tasks', {
        method: 'POST',
        tokenOverride: token,
        body: {
          cursoId: params.cursoId || 'ciberseguridad-ipu',
          titulo: params.titulo,
          instrucciones: params.instrucciones,
          fechaEntrega: params.fechaEntrega,
          puntos: params.puntos,
        },
      });
      return { synced: Boolean(data.ok), data };
    }

    if (accion === 'cambiarClave') {
      const data = await apiFetch<Record<string, unknown>>('/api/users/password', {
        method: 'POST',
        tokenOverride: token,
        body: {
          usuarioObjetivo: params.usuarioObjetivo || 'enrique',
          nuevaClave: params.nuevaClave,
        },
      });
      return { synced: Boolean(data.ok), data };
    }

    if (accion === 'getServidorEstado') {
      const qs = new URLSearchParams();
      if (params.grupo) qs.set('grupo', String(params.grupo));
      if (params.equipo) qs.set('equipo', String(params.equipo));
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      const data = await apiFetch<Record<string, unknown>>(`/api/server/status${suffix}`, {
        method: 'GET',
      });
      return { synced: Boolean(data.ok), data };
    }

    if (accion === 'getUsuarios') {
      const data = await apiFetch<Record<string, unknown>>('/api/users', {
        method: 'GET',
        tokenOverride: token,
      });
      return { synced: Boolean(data.ok), data };
    }

    if (accion === 'getEquiposRegistro') {
      const data = await apiFetch<Record<string, unknown>>('/api/teams', {
        method: 'GET',
        tokenOverride: token,
      });
      return { synced: Boolean(data.ok), data };
    }

    if (accion === 'getProyectosFinales') {
      const q = new URLSearchParams();
      if (params.grupo) q.set('grupo', String(params.grupo));
      const data = await apiFetch<Record<string, unknown>>(`/api/projects?${q.toString()}`, {
        method: 'GET',
        tokenOverride: token,
      });
      return { synced: Boolean(data.ok), data };
    }

    return { synced: false, unsupportedAction: true };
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
  autoEvaluada?: boolean;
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

export async function reactForumPost(params: {
  postId: string;
  reaction: ForumReactionKey;
  actor?: string;
  token?: string;
}): Promise<{ ok: boolean; reacciones?: ForumReactionsMap; error?: string }> {
  const cleanId = params.postId.startsWith('remote-') ? params.postId.slice(7) : params.postId;
  return apiFetch(`/api/forum/${encodeURIComponent(cleanId)}/react`, {
    method: 'POST',
    tokenOverride: params.token,
    body: {
      reaction: params.reaction,
      actor: params.actor,
    },
  });
}

export async function moderateForumPost(params: {
  postId: string;
  fijado?: boolean;
  estado?: ForumPostEstado;
  token?: string;
}): Promise<{ ok: boolean; fijado?: boolean; estado?: ForumPostEstado; error?: string }> {
  const cleanId = params.postId.startsWith('remote-') ? params.postId.slice(7) : params.postId;
  return apiFetch(`/api/forum/${encodeURIComponent(cleanId)}/moderate`, {
    method: 'PATCH',
    tokenOverride: params.token,
    body: {
      ...(params.fijado !== undefined ? { fijado: params.fijado } : {}),
      ...(params.estado !== undefined ? { estado: params.estado } : {}),
    },
  });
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
  titulo?: string;
  estado?: ForumPostEstado;
  fijado?: boolean;
  reacciones?: ForumReactionsMap;
  createdAtMs?: number;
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
  const rawTareas = Array.isArray(res.data.allTareas)
    ? (res.data.allTareas as RemoteTaskRow[])
    : Array.isArray(res.data.tareas)
    ? (res.data.tareas as RemoteTaskRow[])
    : [];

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
          fecha: parsed?.fecha || 'Aula Virtual',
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
        resumen: 'Clase publicada por el profesor en el Aula Virtual.',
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

export async function fetchForumPostsFromSheets(
  cursoId: string | number = 'ciberseguridad-ipu'
): Promise<RemoteForumRow[] | null> {
  try {
    const cid = encodeURIComponent(String(cursoId));
    const res = await apiFetch<{ ok: boolean; foro?: RemoteForumRow[] }>(
      `/api/forum?cursoId=${cid}`,
      { method: 'GET', timeoutMs: 25000 }
    );
    if (!res.ok || !Array.isArray(res.foro)) return null;
    return res.foro;
  } catch {
    return null;
  }
}

export function buildForumWebSocketUrl(): string | null {
  if (typeof window === 'undefined' || !window.location?.host) return null;
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws/forum`;
}

export interface ValidatedProjectFile {
  base64: string;
  dataUrl: string;
  fileName: string;
  mimeType: string;
  sizeLabel: string;
}

export async function validateFinalProjectFile(file: File): Promise<ValidatedProjectFile> {
  const maxBytes = 5 * 1024 * 1024;
  const lower = file.name.toLowerCase();
  const isPdf = lower.endsWith('.pdf');
  const isOpenXml = lower.endsWith('.docx') || lower.endsWith('.pptx');
  const isLegacyOffice = lower.endsWith('.doc') || lower.endsWith('.ppt');

  if (!isPdf && !isOpenXml && !isLegacyOffice) {
    throw new Error(
      'Formato no permitido. Sube un archivo Word (.doc/.docx), PDF (.pdf) o PowerPoint (.ppt/.pptx).'
    );
  }
  if (file.size === 0 || file.size > maxBytes) {
    throw new Error(
      'El archivo supera el límite de 5 MB. Comprime un poco las imágenes si es necesario.'
    );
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
  let currentPct = 15;
  onProgress?.(currentPct, 'Preparando envío cifrado por HTTPS...');

  const progressTimer = window.setInterval(() => {
    if (currentPct < 55) {
      currentPct = Math.min(55, currentPct + 10);
      onProgress?.(currentPct, 'Subiendo archivo al servidor del aula...');
    } else if (currentPct < 90) {
      currentPct = Math.min(90, currentPct + 7);
      onProgress?.(currentPct, 'Verificando originalidad y guardando en el buzón...');
    }
  }, 450);

  try {
    const res = await apiFetch<{
      ok: boolean;
      id?: string;
      archivo_url?: string;
      fecha?: string;
      error?: string;
    }>('/api/projects', {
      method: 'POST',
      tokenOverride: params.token,
      timeoutMs: 90000,
      body: {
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
        evidenciaMoodle: params.evidenciaMoodle,
      },
    });
    if (res.ok) {
      onProgress?.(100, '¡Entrega verificada y guardada!');
    }
    return res;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        'La subida tardó demasiado en responder. Si el archivo pesa mucho, comprímelo un poco e inténtalo nuevamente.'
      );
    }
    throw err;
  } finally {
    window.clearInterval(progressTimer);
  }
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
    const previewCandidate = r.archivo_preview_url || '';
    const downloadCandidate = r.archivo_download_url || '';

    return {
      id: String(r.id),
      curso_id: r.curso_id,
      grupo: r.grupo,
      equipo: r.equipo,
      integrantes: r.integrantes,
      subido_por: r.subido_por || undefined,
      comentario: r.comentario || undefined,
      archivo_id: r.archivo_id || String(r.id),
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
  return apiFetch(`/api/projects/${encodeURIComponent(params.proyectoId)}/grade`, {
    method: 'PATCH',
    tokenOverride: params.token,
    body: {
      notaTeoria: params.notaTeoria,
      notaPractica: params.notaPractica,
      claveJson: JSON.stringify(params.clave),
      retroalimentacion: params.retroalimentacion,
    },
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
  return apiFetch('/api/upload-config', {
    method: 'PUT',
    tokenOverride: params.token,
    body: {
      abierta: params.abierta,
      fechaLimite: params.fechaLimite,
      maxPorGrupo: params.maxPorGrupo,
      gruposCerrados: params.gruposCerrados,
    },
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
    return await apiFetch(`/api/projects/${encodeURIComponent(params.proyectoId)}/base64`, {
      method: 'GET',
      tokenOverride: params.token,
      timeoutMs: 45000,
    });
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      error: isAbort
        ? 'Tiempo de espera agotado al descargar el archivo. Descárgalo y usa el botón "Comparar local".'
        : err instanceof Error
        ? err.message
        : 'Error de red al leer el archivo del proyecto.',
    };
  }
}

export async function deleteFinalProjectInSheets(params: {
  rol: UserRole;
  token?: string;
  proyectoId: string;
}): Promise<{ ok: boolean; error?: string }> {
  return apiFetch(`/api/projects/${encodeURIComponent(params.proyectoId)}`, {
    method: 'DELETE',
    tokenOverride: params.token,
  });
}

export async function clearAllFinalProjectsInSheets(params: {
  rol: UserRole;
  token?: string;
}): Promise<{ ok: boolean; error?: string }> {
  return apiFetch('/api/projects', {
    method: 'DELETE',
    tokenOverride: params.token,
  });
}

export interface ServerTeamResetState {
  exists: boolean;
  registered: boolean;
  reinicios: number;
  penalizacionPts: number;
  ultimoMotivoReinicio: string;
}

const TEAM_RESET_NOTICE_KEY = `${STORAGE_NS}team_reset_notice_v1`;

export function storeTeamResetNotice(message: string): void {
  try {
    sessionStorage.setItem(TEAM_RESET_NOTICE_KEY, message);
  } catch {
    // Ignore storage error
  }
}

export function consumeTeamResetNotice(): string | null {
  try {
    const raw = sessionStorage.getItem(TEAM_RESET_NOTICE_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(TEAM_RESET_NOTICE_KEY);
    return raw;
  } catch {
    return null;
  }
}

export async function fetchServerStatus(team?: {
  grupo?: string;
  equipo?: string;
}): Promise<{
  ok: boolean;
  serverVersion?: string;
  servidorActivo?: boolean;
  serverEpoch?: string;
  fechaLimite?: string;
  botonProfesorVisible?: boolean;
  uploadConfig?: UploadControlConfig;
  teamState?: ServerTeamResetState;
  unsupportedAction?: boolean;
}> {
  const res = await tryExtendedAction({
    accion: 'getServidorEstado',
    grupo: team?.grupo,
    equipo: team?.equipo,
  });
  if (!res.synced || !res.data) {
    return { ok: false };
  }
  const activo = res.data.servidorActivo !== false;
  const epoch = res.data.serverEpoch ? String(res.data.serverEpoch) : undefined;
  const fechaLimite = res.data.fechaLimite ? String(res.data.fechaLimite) : undefined;
  const serverVersion = res.data.serverVersion ? String(res.data.serverVersion) : undefined;
  const rawCfg = res.data.uploadConfig as Partial<UploadControlConfig> | undefined;
  const uploadConfig: UploadControlConfig | undefined = rawCfg
    ? {
        abierta: rawCfg.abierta !== false,
        fechaLimite: rawCfg.fechaLimite ? String(rawCfg.fechaLimite) : '',
        maxPorGrupo:
          rawCfg.maxPorGrupo !== undefined ? Math.max(0, Number(rawCfg.maxPorGrupo) || 0) : 8,
        gruposCerrados: Array.isArray(rawCfg.gruposCerrados)
          ? rawCfg.gruposCerrados.map((g) => String(g))
          : [],
      }
    : undefined;

  const rawTeamState = res.data.teamState as Partial<ServerTeamResetState> | undefined;
  const teamState: ServerTeamResetState | undefined = rawTeamState
    ? {
        exists: Boolean(rawTeamState.exists),
        registered: Boolean(rawTeamState.registered),
        reinicios: Number(rawTeamState.reinicios || 0),
        penalizacionPts: Number(rawTeamState.penalizacionPts || 0),
        ultimoMotivoReinicio: String(rawTeamState.ultimoMotivoReinicio || ''),
      }
    : undefined;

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
    uploadConfig,
    teamState,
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
    return await apiFetch('/api/server/teacher-button', {
      method: 'POST',
      tokenOverride: params.token,
      body: { visible: params.visible },
    });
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
  const res = await apiFetch<{
    ok: boolean;
    servidorActivo?: boolean;
    serverEpoch?: string;
    error?: string;
  }>('/api/server/state', {
    method: 'POST',
    tokenOverride: params.token,
    body: { activo: params.activo },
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
    token,
  });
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
    return await apiFetch('/api/users/password', {
      method: 'POST',
      tokenOverride: params.token,
      body: {
        usuarioObjetivo: params.usuarioObjetivo,
        nuevaClave: params.nuevaClave,
      },
    });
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
  reinicios?: number;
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
    const res = await apiFetch<TeamRegistrationResult>('/api/teams/register', {
      method: 'POST',
      tokenOverride: params.token,
      body: {
        grupo: params.grupo,
        equipo: params.equipo,
        jefeEquipo: params.jefeEquipo,
        integrantes: params.integrantes,
      },
    });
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

export interface TeamResumeResult extends TeamRegistrationResult {
  notRegistered?: boolean;
  grupo?: string;
  equipo?: string;
  jefeEquipo?: string;
  integrantes?: string;
}

export async function resumeRegisteredTeamSessionInSheets(params: {
  token?: string;
  grupo: string;
  equipo: string;
  jefeEquipo: string;
}): Promise<TeamResumeResult> {
  try {
    const res = await apiFetch<TeamResumeResult>('/api/teams/resume', {
      method: 'POST',
      tokenOverride: params.token,
      body: {
        grupo: params.grupo,
        equipo: params.equipo,
        jefeEquipo: params.jefeEquipo,
      },
    });
    if (res.ok && typeof res.penalizacionPts === 'number') {
      setLocalTeamPenalty(params.grupo, params.equipo, res.penalizacionPts);
    }
    return res;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Error de red al reanudar el equipo.',
    };
  }
}

export async function fetchTeamRegistryFromSheets(
  token?: string
): Promise<TeamSessionRecord[] | null> {
  const res = await tryExtendedAction({
    accion: 'getEquiposRegistro',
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
  try {
    return await apiFetch('/api/teams/reset', {
      method: 'POST',
      tokenOverride: params.token,
      body: {
        grupo: params.grupo,
        equipo: params.equipo,
        modo: params.modo,
        recordIds: params.recordIds,
      },
    });
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Error de red al reiniciar el equipo.',
    };
  }
}

export async function clearTeamPenaltyInSheets(params: {
  rol: UserRole;
  token?: string;
  grupo: string;
  equipo: string;
}): Promise<{ ok: boolean; penalizacionPts?: number; error?: string }> {
  try {
    return await apiFetch('/api/teams/clear-penalty', {
      method: 'POST',
      tokenOverride: params.token,
      body: {
        grupo: params.grupo,
        equipo: params.equipo,
      },
    });
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Error de red al retirar penalización.',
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
  try {
    const res = await apiFetch<{
      ok: boolean;
      serverVersion?: string;
      serverEpoch?: string;
      error?: string;
    }>('/api/records/clear-all', {
      method: 'POST',
      tokenOverride: params.token,
      body: {},
    });
    if (res.ok && res.serverEpoch) {
      setLocalServerEpoch(res.serverEpoch);
    }
    return res;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Error de red al borrar todos los registros.',
    };
  }
}
