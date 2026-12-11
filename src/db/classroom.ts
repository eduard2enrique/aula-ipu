import crypto from 'crypto';
import { asc, count, eq, inArray, ne, sql } from 'drizzle-orm';
import { db, pool } from './index.ts';
import {
  appSettings,
  classroomAccounts,
  courses,
  finalProjects,
  forumPosts,
  materials,
  submissions,
  tasks,
  teamRegistry,
} from './schema.ts';
import {
  DEFAULT_TASK_INSTRUCTIONS,
  evaluateTaskAutoScore,
} from '../lib/taskScoring.ts';
import {
  buildProjectFingerprint,
  compareProjectFingerprints,
  parseProjectFingerprint,
  serializeProjectFingerprint,
} from './projectAntiDuplicate.ts';
import type {
  ForumPostEstado,
  ForumReactionKey,
  ForumReactionsMap,
  TeamResetMode,
  TeamResetRecordIds,
  TeamSessionRecord,
  UploadControlConfig,
  UserRole,
} from '../types/moodle.ts';

const DEFAULT_SERVER_VERSION = 'pg-v2.11';
const DEFAULT_DEADLINE_LABEL = 'Fin del período académico';
const ALLOWED_GROUPS = ['12mo 1', '12mo 2', '12mo 3', '12mo 4'] as const;

const DEFAULT_UPLOAD_CONFIG: UploadControlConfig = {
  abierta: true,
  fechaLimite: '',
  maxPorGrupo: 8,
  gruposCerrados: [],
};

let seedInitPromise: Promise<void> | null = null;

function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password.trim(), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordScrypt(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  try {
    const derived = crypto.scryptSync(password.trim(), salt, 64);
    const storedBuf = Buffer.from(hashHex, 'hex');
    if (derived.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derived, storedBuf);
  } catch {
    return false;
  }
}

function formatEsTimestamp(date = new Date()): string {
  return date.toLocaleString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function compactNorm(raw: string): string {
  return String(raw || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, '');
}

function normalizeIdentityName(name: string): string {
  return String(name || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function extractMemberSetServer(jefe: string, integrantes: string): string[] {
  const combined = `${jefe || ''},${integrantes || ''}`
    .split(/[,;\n]+/)
    .map((x) => normalizeIdentityName(x))
    .filter(Boolean);
  return Array.from(new Set(combined)).sort();
}

function teamRostersMatchServer(
  jefeA: string,
  integrantesA: string,
  jefeB: string,
  integrantesB: string
): boolean {
  if (normalizeIdentityName(jefeA) !== normalizeIdentityName(jefeB)) {
    return false;
  }
  const setA = extractMemberSetServer(jefeA, integrantesA);
  const setB = extractMemberSetServer(jefeB, integrantesB);
  if (setA.length === 0 || setA.length !== setB.length) return false;
  return setA.every((val, idx) => val === setB[idx]);
}

function matchesTeamLabelServer(
  rawText: string,
  grupoCompact: string,
  equipoCompact: string,
  isSinEquipo: boolean
): boolean {
  const txt = compactNorm(rawText);
  if (!txt || !grupoCompact || grupoCompact === 'singrupo') return false;

  if (isSinEquipo) {
    const idxG = txt.indexOf(grupoCompact);
    if (idxG < 0) return false;
    const nextG = txt.charAt(idxG + grupoCompact.length);
    if (nextG && /[0-9]/.test(nextG)) return false;
    return !/equipo[1-8]/.test(txt);
  }

  for (const pat of [`${grupoCompact}·${equipoCompact}`, `${grupoCompact}${equipoCompact}`]) {
    const idx = txt.indexOf(pat);
    if (idx >= 0) {
      const nextCh = txt.charAt(idx + pat.length);
      if (!nextCh || !/[0-9]/.test(nextCh)) return true;
    }
  }

  const idxE = txt.indexOf(equipoCompact);
  if (txt.includes(grupoCompact) && idxE >= 0) {
    const nextCh = txt.charAt(idxE + equipoCompact.length);
    if (!nextCh || !/[0-9]/.test(nextCh)) return true;
  }
  return false;
}

function matchesGroupTeamColsServer(
  gVal: string,
  eVal: string,
  grupoCompact: string,
  equipoCompact: string,
  isSinEquipo: boolean
): boolean {
  if (!grupoCompact || grupoCompact === 'singrupo') return false;
  if (compactNorm(gVal) !== grupoCompact) return false;
  const eN = compactNorm(eVal);
  if (eN === equipoCompact) return true;
  if (isSinEquipo) return !eN || eN === 'sinequipo' || !/equipo[1-8]/.test(eN);
  const idxE = eN.indexOf(equipoCompact);
  if (idxE >= 0) {
    const nextCh = eN.charAt(idxE + equipoCompact.length);
    if (!nextCh || !/[0-9]/.test(nextCh)) return true;
  }
  return false;
}

async function ensureSchemaTablesExist(): Promise<void> {
  try {
    const check = await pool.query(`
      SELECT
        EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'app_settings') AS has_settings,
        EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'classroom_accounts') AS has_accounts,
        EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'forum_posts' AND column_name = 'reacciones_json') AS has_forum_cols,
        EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'final_projects' AND column_name = 'fingerprint_json') AS has_proj_cols
    `);
    const row = check.rows[0] as
      | {
          has_settings?: boolean;
          has_accounts?: boolean;
          has_forum_cols?: boolean;
          has_proj_cols?: boolean;
        }
      | undefined;
    if (row?.has_settings && row?.has_accounts && row?.has_forum_cols && row?.has_proj_cols) {
      return;
    }
  } catch {
    // Fall through to DDL attempt if information_schema check fails
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      uid TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL,
      rol TEXT NOT NULL DEFAULT 'estudiante',
      created_at TIMESTAMP DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS classroom_accounts (
      id SERIAL PRIMARY KEY,
      usuario TEXT NOT NULL UNIQUE,
      nombre TEXT NOT NULL,
      rol TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TIMESTAMP DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS courses (
      id SERIAL PRIMARY KEY,
      titulo TEXT NOT NULL,
      descripcion TEXT NOT NULL DEFAULT '',
      profesor_id TEXT NOT NULL DEFAULT '1',
      created_at TIMESTAMP DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS materials (
      id SERIAL PRIMARY KEY,
      curso_id TEXT NOT NULL,
      titulo TEXT NOT NULL,
      tipo TEXT NOT NULL,
      contenido TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS tasks (
      id SERIAL PRIMARY KEY,
      curso_id TEXT NOT NULL,
      titulo TEXT NOT NULL,
      instrucciones TEXT NOT NULL,
      fecha_entrega TEXT NOT NULL DEFAULT 'Esta semana',
      puntos INTEGER NOT NULL DEFAULT 100,
      created_at TIMESTAMP DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS team_registry (
      id SERIAL PRIMARY KEY,
      grupo TEXT NOT NULL,
      equipo TEXT NOT NULL,
      jefe_equipo TEXT NOT NULL DEFAULT '',
      integrantes TEXT NOT NULL DEFAULT '',
      total_integrantes INTEGER NOT NULL DEFAULT 0,
      fecha_registro TEXT NOT NULL,
      fecha_limite TEXT NOT NULL DEFAULT 'Fin del período académico',
      ultimo_acceso TEXT NOT NULL,
      reinicios INTEGER NOT NULL DEFAULT 0,
      penalizacion_pts INTEGER NOT NULL DEFAULT 0,
      ultimo_motivo_reinicio TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMP DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS submissions (
      id SERIAL PRIMARY KEY,
      curso_id TEXT NOT NULL DEFAULT 'ciberseguridad-ipu',
      tarea_id TEXT NOT NULL,
      estudiante_id TEXT NOT NULL DEFAULT '1',
      estudiante_nombre TEXT NOT NULL,
      grupo TEXT NOT NULL DEFAULT '',
      texto TEXT NOT NULL,
      fecha TEXT NOT NULL,
      estado TEXT NOT NULL DEFAULT 'Enviado para calificar',
      puntos INTEGER,
      retroalimentacion TEXT NOT NULL DEFAULT '',
      auto_evaluada BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMP DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS forum_posts (
      id SERIAL PRIMARY KEY,
      curso_id TEXT NOT NULL DEFAULT 'ciberseguridad-ipu',
      autor TEXT NOT NULL,
      rol TEXT NOT NULL DEFAULT 'estudiante',
      fecha TEXT NOT NULL,
      mensaje TEXT NOT NULL,
      titulo TEXT NOT NULL DEFAULT '',
      estado TEXT NOT NULL DEFAULT 'debate',
      fijado BOOLEAN NOT NULL DEFAULT FALSE,
      reacciones_json TEXT NOT NULL DEFAULT '{}',
      created_at TIMESTAMP DEFAULT NOW()
    );
    ALTER TABLE forum_posts ADD COLUMN IF NOT EXISTS titulo TEXT NOT NULL DEFAULT '';
    ALTER TABLE forum_posts ADD COLUMN IF NOT EXISTS estado TEXT NOT NULL DEFAULT 'debate';
    ALTER TABLE forum_posts ADD COLUMN IF NOT EXISTS fijado BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE forum_posts ADD COLUMN IF NOT EXISTS reacciones_json TEXT NOT NULL DEFAULT '{}';
    CREATE TABLE IF NOT EXISTS final_projects (
      id SERIAL PRIMARY KEY,
      curso_id TEXT NOT NULL DEFAULT 'ciberseguridad-ipu',
      grupo TEXT NOT NULL,
      equipo TEXT NOT NULL,
      integrantes TEXT NOT NULL,
      subido_por TEXT NOT NULL DEFAULT '',
      comentario TEXT NOT NULL DEFAULT '',
      archivo_nombre TEXT NOT NULL,
      archivo_tipo TEXT NOT NULL,
      archivo_tamano TEXT NOT NULL,
      archivo_base64 TEXT NOT NULL,
      evidencia_moodle TEXT NOT NULL DEFAULT '{}',
      fecha TEXT NOT NULL,
      estado TEXT NOT NULL DEFAULT 'Enviado para calificar',
      nota_teoria DOUBLE PRECISION,
      nota_practica DOUBLE PRECISION,
      nota_total DOUBLE PRECISION,
      clave_json TEXT NOT NULL DEFAULT '[]',
      retroalimentacion TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMP DEFAULT NOW()
    );
    ALTER TABLE final_projects ADD COLUMN IF NOT EXISTS archivo_sha256 TEXT NOT NULL DEFAULT '';
    ALTER TABLE final_projects ADD COLUMN IF NOT EXISTS fingerprint_json TEXT NOT NULL DEFAULT '';
  `);
}

export async function ensureClassroomInitialized(): Promise<void> {
  if (!seedInitPromise) {
    seedInitPromise = (async () => {
      try {
        await ensureSchemaTablesExist();
        const defaultEpoch = `epoch-${Date.now()}`;
        await db
          .insert(appSettings)
          .values([
            { key: 'server_active', value: 'true' },
            { key: 'server_epoch', value: defaultEpoch },
            { key: 'teacher_btn_visible', value: 'false' },
            { key: 'upload_config', value: JSON.stringify(DEFAULT_UPLOAD_CONFIG) },
          ])
          .onConflictDoNothing();

        const initialProfPassword = process.env.ADMIN_INITIAL_PASSWORD?.trim() || '1234';
        const initialAccounts = [
          {
            usuario: 'enrique',
            nombre: 'Prof. Eduardo Sanamé Durán',
            rol: 'profesor',
            passwordHash: hashPasswordScrypt(initialProfPassword),
          },
          {
            usuario: '12mo 1',
            nombre: 'Grupo 12mo 1',
            rol: 'estudiante',
            passwordHash: hashPasswordScrypt('ipu121'),
          },
          {
            usuario: '12mo 2',
            nombre: 'Grupo 12mo 2',
            rol: 'estudiante',
            passwordHash: hashPasswordScrypt('ipu122'),
          },
          {
            usuario: '12mo 3',
            nombre: 'Grupo 12mo 3',
            rol: 'estudiante',
            passwordHash: hashPasswordScrypt('ipu123'),
          },
          {
            usuario: '12mo 4',
            nombre: 'Grupo 12mo 4',
            rol: 'estudiante',
            passwordHash: hashPasswordScrypt('ipu124'),
          },
        ];

        await db.insert(classroomAccounts).values(initialAccounts).onConflictDoNothing();

        const [{ total }] = await db.select({ total: count() }).from(courses);
        if (Number(total) === 0) {
          await db.insert(courses).values({
            titulo: 'Ciberseguridad',
            descripcion:
              'Curso introductorio de Ciberseguridad (IPU Antonio López Fernández · Prof. Eduardo Sanamé Durán).',
            profesorId: '1',
          });
        }
      } catch (err) {
        seedInitPromise = null;
        throw err;
      }
    })();
  }
  return seedInitPromise;
}

export async function getServerStatusConfig(): Promise<{
  serverVersion: string;
  servidorActivo: boolean;
  serverEpoch: string;
  fechaLimite: string;
  botonProfesorVisible: boolean;
  uploadConfig: UploadControlConfig;
}> {
  try {
    await ensureClassroomInitialized();
    const rows = await db.select().from(appSettings);
    const map = new Map<string, string>();
    rows.forEach((r) => map.set(r.key, r.value));

    let parsedCfg: UploadControlConfig = { ...DEFAULT_UPLOAD_CONFIG };
    const rawCfg = map.get('upload_config');
    if (rawCfg) {
      try {
        const obj = JSON.parse(rawCfg) as Partial<UploadControlConfig>;
        parsedCfg = {
          abierta: obj.abierta !== false,
          fechaLimite: obj.fechaLimite ? String(obj.fechaLimite) : '',
          maxPorGrupo:
            obj.maxPorGrupo !== undefined ? Math.max(0, Number(obj.maxPorGrupo) || 0) : 8,
          gruposCerrados: Array.isArray(obj.gruposCerrados)
            ? obj.gruposCerrados.map((g) => String(g))
            : [],
        };
      } catch {
        parsedCfg = { ...DEFAULT_UPLOAD_CONFIG };
      }
    }

    return {
      serverVersion: DEFAULT_SERVER_VERSION,
      servidorActivo: map.get('server_active') !== 'false',
      serverEpoch: map.get('server_epoch') || `epoch-${Date.now()}`,
      fechaLimite: parsedCfg.fechaLimite || DEFAULT_DEADLINE_LABEL,
      botonProfesorVisible: map.get('teacher_btn_visible') === 'true',
      uploadConfig: parsedCfg,
    };
  } catch (error) {
    console.error('Database query failed in getServerStatusConfig:', error);
    throw new Error('No se pudo consultar el estado del aula.', { cause: error });
  }
}

export async function setServerActiveConfig(activo: boolean): Promise<{
  servidorActivo: boolean;
  serverEpoch: string;
}> {
  try {
    await ensureClassroomInitialized();
    const nextEpoch = `epoch-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    await db
      .insert(appSettings)
      .values({ key: 'server_active', value: activo ? 'true' : 'false' })
      .onConflictDoUpdate({
        target: appSettings.key,
        set: { value: activo ? 'true' : 'false', updatedAt: new Date() },
      });

    await db
      .insert(appSettings)
      .values({ key: 'server_epoch', value: nextEpoch })
      .onConflictDoUpdate({
        target: appSettings.key,
        set: { value: nextEpoch, updatedAt: new Date() },
      });

    return { servidorActivo: activo, serverEpoch: nextEpoch };
  } catch (error) {
    console.error('Database query failed in setServerActiveConfig:', error);
    throw new Error('No se pudo actualizar el estado del aula.', { cause: error });
  }
}

export async function setTeacherButtonVisibleConfig(visible: boolean): Promise<boolean> {
  try {
    await ensureClassroomInitialized();
    await db
      .insert(appSettings)
      .values({ key: 'teacher_btn_visible', value: visible ? 'true' : 'false' })
      .onConflictDoUpdate({
        target: appSettings.key,
        set: { value: visible ? 'true' : 'false', updatedAt: new Date() },
      });
    return visible;
  } catch (error) {
    console.error('Database query failed in setTeacherButtonVisibleConfig:', error);
    throw new Error('No se pudo guardar la preferencia de visibilidad.', { cause: error });
  }
}

export async function saveUploadConfigRecord(
  cfg: UploadControlConfig
): Promise<UploadControlConfig> {
  try {
    await ensureClassroomInitialized();
    const clean: UploadControlConfig = {
      abierta: Boolean(cfg.abierta),
      fechaLimite: String(cfg.fechaLimite || '').trim(),
      maxPorGrupo: Math.max(0, Number(cfg.maxPorGrupo) || 0),
      gruposCerrados: Array.isArray(cfg.gruposCerrados)
        ? cfg.gruposCerrados.map((g) => String(g).trim()).filter(Boolean)
        : [],
    };
    await db
      .insert(appSettings)
      .values({ key: 'upload_config', value: JSON.stringify(clean) })
      .onConflictDoUpdate({
        target: appSettings.key,
        set: { value: JSON.stringify(clean), updatedAt: new Date() },
      });
    return clean;
  } catch (error) {
    console.error('Database query failed in saveUploadConfigRecord:', error);
    throw new Error('No se pudo guardar la configuración de entregas.', { cause: error });
  }
}

export async function isProfessorUsingDefaultPassword(): Promise<boolean> {
  try {
    await ensureClassroomInitialized();
    const rows = await db
      .select({ passwordHash: classroomAccounts.passwordHash })
      .from(classroomAccounts)
      .where(eq(classroomAccounts.usuario, 'enrique'))
      .limit(1);
    if (!rows[0]) return false;
    return verifyPasswordScrypt('1234', rows[0].passwordHash);
  } catch {
    return false;
  }
}

const PROFESSOR_LOGIN_ALIASES = new Set([
  'enrique',
  'profesor',
  'prof',
  'docente',
  'admin',
  'eduardo',
  'eduardosaname',
  'eduardoenriquesanameduran',
  'eduardoenriquesanameduran@gmail.com',
]);

export async function authenticateClassroomAccount(
  usuarioInput: string,
  claveInput: string,
  allowedRole?: UserRole
): Promise<{
  ok: boolean;
  servidorCerrado?: boolean;
  roleDisallowed?: boolean;
  error?: string;
  serverEpoch?: string;
  fechaLimite?: string;
  needsPasswordChange?: boolean;
  usuario?: {
    id: number;
    nombre: string;
    usuario: string;
    rol: UserRole;
  };
}> {
  try {
    await ensureClassroomInitialized();
    const status = await getServerStatusConfig();
    const allAccounts = await db.select().from(classroomAccounts).orderBy(asc(classroomAccounts.id));
    const lowerInput = usuarioInput.trim().toLowerCase();
    const targetCompact = compactNorm(usuarioInput);
    const isProfAlias =
      PROFESSOR_LOGIN_ALIASES.has(lowerInput) || PROFESSOR_LOGIN_ALIASES.has(targetCompact);

    if (allowedRole === 'estudiante' && isProfAlias) {
      return {
        ok: false,
        roleDisallowed: true,
        error: 'El acceso administrativo no está disponible en el Aula Estudiantil.',
      };
    }

    let matched = allAccounts.find(
      (acc) =>
        acc.usuario.trim().toLowerCase() === lowerInput ||
        compactNorm(acc.usuario) === targetCompact
    );

    if (!matched && isProfAlias) {
      matched = allAccounts.find((acc) => acc.rol === 'profesor');
    }

    if (!matched) {
      if (allowedRole === 'profesor') {
        return {
          ok: false,
          roleDisallowed: true,
          error: 'Cuenta no autorizada en la Consola Administrativa.',
        };
      }
      return { ok: false, error: 'Usuario o grupo no registrado en el aula.' };
    }

    const rol: UserRole = matched.rol === 'profesor' ? 'profesor' : 'estudiante';
    if (allowedRole && rol !== allowedRole) {
      return {
        ok: false,
        roleDisallowed: true,
        error:
          allowedRole === 'estudiante'
            ? 'El acceso docente se realiza únicamente desde la Consola Administrativa.'
            : 'Esta consola es exclusiva para administración docente. Los estudiantes deben ingresar por el enlace estudiantil.',
      };
    }

    if (rol === 'estudiante' && !status.servidorActivo) {
      return {
        ok: false,
        servidorCerrado: true,
        error:
          'El profesor desconectó esta Aula Virtual del servidor. Todas las sesiones estudiantiles fueron invalidadas.',
      };
    }

    const valid = verifyPasswordScrypt(claveInput, matched.passwordHash);
    if (!valid) {
      return { ok: false, error: 'Contraseña incorrecta.' };
    }

    const needsPasswordChange =
      rol === 'profesor' ? verifyPasswordScrypt('1234', matched.passwordHash) : false;

    return {
      ok: true,
      serverEpoch: status.serverEpoch,
      fechaLimite: status.fechaLimite,
      needsPasswordChange,
      usuario: {
        id: matched.id,
        nombre: matched.nombre,
        usuario: matched.usuario,
        rol,
      },
    };
  } catch (error) {
    console.error('Database query failed in authenticateClassroomAccount:', error);
    throw new Error('No se pudo verificar el acceso en el aula.', { cause: error });
  }
}

export async function listClassroomAccounts() {
  try {
    await ensureClassroomInitialized();
    const rows = await db
      .select({
        id: classroomAccounts.id,
        nombre: classroomAccounts.nombre,
        usuario: classroomAccounts.usuario,
        rol: classroomAccounts.rol,
      })
      .from(classroomAccounts)
      .orderBy(asc(classroomAccounts.id));

    return rows.map((r) => ({
      id: String(r.id),
      nombre: r.nombre,
      usuario: r.usuario,
      rol: r.rol,
    }));
  } catch (error) {
    console.error('Database query failed in listClassroomAccounts:', error);
    throw new Error('No se pudieron cargar las cuentas del aula.', { cause: error });
  }
}

export async function updateClassroomAccountPassword(
  usuarioObjetivo: string,
  nuevaClave: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    await ensureClassroomInitialized();
    const allAccounts = await db.select().from(classroomAccounts);
    const lowerTarget = usuarioObjetivo.trim().toLowerCase();
    const targetCompact = compactNorm(usuarioObjetivo);
    let matched = allAccounts.find(
      (acc) =>
        acc.usuario.trim().toLowerCase() === lowerTarget ||
        compactNorm(acc.usuario) === targetCompact
    );
    if (
      !matched &&
      (PROFESSOR_LOGIN_ALIASES.has(lowerTarget) || PROFESSOR_LOGIN_ALIASES.has(targetCompact))
    ) {
      matched = allAccounts.find((acc) => acc.rol === 'profesor');
    }

    if (!matched) {
      return { ok: false, error: `No se encontró la cuenta "${usuarioObjetivo}".` };
    }

    const isProf = matched.rol === 'profesor';
    const minLen = isProf ? 8 : 6;
    if (nuevaClave.trim().length < minLen) {
      return {
        ok: false,
        error: `La contraseña debe tener al menos ${minLen} caracteres.`,
      };
    }

    const nextHash = hashPasswordScrypt(nuevaClave.trim());
    await db
      .update(classroomAccounts)
      .set({ passwordHash: nextHash, updatedAt: new Date() })
      .where(eq(classroomAccounts.id, matched.id));

    return { ok: true };
  } catch (error) {
    console.error('Database query failed in updateClassroomAccountPassword:', error);
    throw new Error('No se pudo actualizar la contraseña.', { cause: error });
  }
}

export async function getCoursesList() {
  try {
    await ensureClassroomInitialized();
    const rows = await db.select().from(courses).orderBy(asc(courses.id));
    return rows.map((c) => ({
      id: c.id,
      titulo: c.titulo,
      descripcion: c.descripcion,
      profesor_id: c.profesorId,
    }));
  } catch (error) {
    console.error('Database query failed in getCoursesList:', error);
    throw new Error('No se pudieron cargar los cursos.', { cause: error });
  }
}

export async function createCourseRecord(params: {
  titulo: string;
  descripcion: string;
  profesorId: string;
}) {
  try {
    await ensureClassroomInitialized();
    const [created] = await db
      .insert(courses)
      .values({
        titulo: params.titulo.trim(),
        descripcion: params.descripcion.trim(),
        profesorId: String(params.profesorId || '1'),
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Database query failed in createCourseRecord:', error);
    throw new Error('No se pudo crear el curso.', { cause: error });
  }
}

export async function getCourseDetailsRecord(cursoId: string) {
  try {
    await ensureClassroomInitialized();
    const allForo = await db.select().from(forumPosts).orderBy(asc(forumPosts.id));
    const allMats = await db.select().from(materials).orderBy(asc(materials.id));
    const allTasks = await db.select().from(tasks).orderBy(asc(tasks.id));

    const target = String(cursoId || 'ciberseguridad-ipu');
    const isCyber = target === 'ciberseguridad-ipu' || target === '1';

    const matchCurso = (idVal: string) =>
      String(idVal) === target || (isCyber && (idVal === 'ciberseguridad-ipu' || idVal === '1'));

    return {
      foro: allForo
        .filter((f) => matchCurso(f.cursoId))
        .map((f) => ({
          id: f.id,
          curso_id: f.cursoId,
          autor: f.autor,
          rol: (f.rol === 'profesor' ? 'profesor' : 'estudiante') as UserRole,
          fecha: f.fecha,
          mensaje: f.mensaje,
          titulo: f.titulo || '',
          estado: normalizeForumEstado(f.estado),
          fijado: Boolean(f.fijado),
          reacciones: parseForumReactionsJson(f.reaccionesJson),
          createdAtMs: f.createdAt ? new Date(f.createdAt).getTime() : undefined,
        })),
      materiales: allMats
        .filter((m) => matchCurso(m.cursoId))
        .map((m) => ({
          id: m.id,
          curso_id: m.cursoId,
          titulo: m.titulo,
          tipo: m.tipo,
          contenido: m.contenido,
        })),
      tareas: allTasks
        .filter((t) => matchCurso(t.cursoId))
        .map((t) => ({
          id: t.id,
          curso_id: t.cursoId,
          titulo: t.titulo,
          instrucciones: t.instrucciones,
          fecha_entrega: t.fechaEntrega,
          puntos: t.puntos,
        })),
      allTareas: allTasks.map((t) => ({
        id: t.id,
        curso_id: t.cursoId,
        titulo: t.titulo,
        instrucciones: t.instrucciones,
        fecha_entrega: t.fechaEntrega,
        puntos: t.puntos,
      })),
    };
  } catch (error) {
    console.error('Database query failed in getCourseDetailsRecord:', error);
    throw new Error('No se pudo obtener el detalle del curso.', { cause: error });
  }
}

export async function getForumPostsListRecord(cursoId: string) {
  try {
    await ensureClassroomInitialized();
    const allForo = await db.select().from(forumPosts).orderBy(asc(forumPosts.id));
    const target = String(cursoId || 'ciberseguridad-ipu');
    const isCyber = target === 'ciberseguridad-ipu' || target === '1';
    const matchCurso = (idVal: string) =>
      String(idVal) === target || (isCyber && (idVal === 'ciberseguridad-ipu' || idVal === '1'));

    return allForo
      .filter((f) => matchCurso(f.cursoId))
      .map((f) => ({
        id: f.id,
        curso_id: f.cursoId,
        autor: f.autor,
        rol: (f.rol === 'profesor' ? 'profesor' : 'estudiante') as UserRole,
        fecha: f.fecha,
        mensaje: f.mensaje,
        titulo: f.titulo || '',
        estado: normalizeForumEstado(f.estado),
        fijado: Boolean(f.fijado),
        reacciones: parseForumReactionsJson(f.reaccionesJson),
        createdAtMs: f.createdAt ? new Date(f.createdAt).getTime() : undefined,
      }));
  } catch (error) {
    console.error('Database query failed in getForumPostsListRecord:', error);
    throw new Error('No se pudieron consultar los mensajes del foro.', { cause: error });
  }
}

export async function createMaterialRecord(params: {
  cursoId: string;
  titulo: string;
  tipo: string;
  contenido: string;
}) {
  try {
    await ensureClassroomInitialized();
    const [created] = await db
      .insert(materials)
      .values({
        cursoId: String(params.cursoId || 'ciberseguridad-ipu'),
        titulo: params.titulo.trim(),
        tipo: params.tipo.trim(),
        contenido: params.contenido,
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Database query failed in createMaterialRecord:', error);
    throw new Error('No se pudo guardar el material.', { cause: error });
  }
}

export async function createTaskRecord(params: {
  cursoId: string;
  titulo: string;
  instrucciones: string;
  fechaEntrega: string;
  puntos: number;
}) {
  try {
    await ensureClassroomInitialized();
    const [created] = await db
      .insert(tasks)
      .values({
        cursoId: String(params.cursoId || 'ciberseguridad-ipu'),
        titulo: params.titulo.trim(),
        instrucciones: params.instrucciones.trim(),
        fechaEntrega: params.fechaEntrega.trim() || 'Esta semana',
        puntos: Math.max(1, Math.min(100, Number(params.puntos) || 100)),
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Database query failed in createTaskRecord:', error);
    throw new Error('No se pudo crear la tarea.', { cause: error });
  }
}

export async function getSubmissionsList(params: {
  cursoId: string;
  estudianteNombre?: string;
  isProfessor: boolean;
}) {
  try {
    await ensureClassroomInitialized();
    const targetName = (params.estudianteNombre || '').trim().toLowerCase();
    if (!params.isProfessor && !targetName) {
      return [];
    }

    const rows = params.isProfessor
      ? await db.select().from(submissions).orderBy(asc(submissions.id))
      : await db
          .select()
          .from(submissions)
          .where(sql`LOWER(TRIM(${submissions.estudianteNombre})) = ${targetName}`)
          .orderBy(asc(submissions.id));

    return rows.map((r) => ({
        id: r.id,
        tarea_id: r.tareaId,
        estudiante_id: r.estudianteId,
        estudiante_nombre: r.estudianteNombre,
        texto: r.texto,
        fecha: r.fecha,
        estado: r.estado === 'Calificado' ? ('Calificado' as const) : ('Enviado para calificar' as const),
        puntos: r.puntos,
        retroalimentacion: r.retroalimentacion || '',
        autoEvaluada: Boolean(r.autoEvaluada),
      }));
  } catch (error) {
    console.error('Database query failed in getSubmissionsList:', error);
    throw new Error('No se pudieron cargar las entregas.', { cause: error });
  }
}

function parseQuizSubmissionPayload(raw: string): {
  prefix: 'QUIZ_V2:' | 'QUIZ_V1:' | null;
  data: Record<string, unknown>;
} {
  if (raw.startsWith('QUIZ_V2:')) {
    try {
      const data = JSON.parse(raw.slice('QUIZ_V2:'.length)) as Record<string, unknown>;
      return { prefix: 'QUIZ_V2:', data };
    } catch {
      return { prefix: 'QUIZ_V2:', data: {} };
    }
  }
  if (raw.startsWith('QUIZ_V1:')) {
    try {
      const data = JSON.parse(raw.slice('QUIZ_V1:'.length)) as Record<string, unknown>;
      return { prefix: 'QUIZ_V1:', data };
    } catch {
      return { prefix: 'QUIZ_V1:', data: {} };
    }
  }
  return { prefix: null, data: {} };
}

export async function upsertSubmissionRecord(params: {
  cursoId: string;
  tareaId: string;
  estudianteId: string;
  estudianteNombre: string;
  grupo: string;
  texto: string;
}) {
  try {
    await ensureClassroomInitialized();
    const fecha = formatEsTimestamp();
    const tareaKey = String(params.tareaId);
    const isQuiz = tareaKey.startsWith('quiz-');
    const cleanName = params.estudianteNombre.trim();

    const existingRows = await db
      .select()
      .from(submissions)
      .where(eq(submissions.tareaId, tareaKey));

    const match = existingRows.find(
      (r) => r.estudianteNombre.trim().toLowerCase() === cleanName.toLowerCase()
    );

    if (isQuiz) {
      let sanitizedText = params.texto;
      const incomingParsed = parseQuizSubmissionPayload(params.texto);
      const existingParsed = match ? parseQuizSubmissionPayload(match.texto) : { prefix: null, data: {} };

      if (match && existingParsed.data.locked === true) {
        throw new Error('QUIZ_LOCKED:Este cuestionario ya completó sus 2 intentos y está bloqueado.');
      }

      if (incomingParsed.prefix) {
        const total = Math.max(1, Math.min(30, Math.round(Number(incomingParsed.data.total) || 1)));
        const rawEffective = Number(incomingParsed.data.effectiveScore ?? incomingParsed.data.score ?? 0);
        const safeEffective = Number.isFinite(rawEffective)
          ? Math.max(0, Math.min(total, Math.round(rawEffective * 10) / 10))
          : 0;
        const rawScore = Number(incomingParsed.data.score ?? safeEffective);
        const safeScore = Number.isFinite(rawScore)
          ? Math.max(0, Math.min(total, Math.round(rawScore * 10) / 10))
          : safeEffective;
        const prevAttemptNum = Number(existingParsed.data.attemptNumber) || 0;
        const reqAttemptNum = Number(incomingParsed.data.attemptNumber) || 1;
        const safeAttemptNum = Math.max(prevAttemptNum >= 2 ? 2 : 1, Math.min(2, Math.round(reqAttemptNum)));
        const locked = Boolean(incomingParsed.data.locked) || safeAttemptNum >= 2;

        sanitizedText = `${incomingParsed.prefix}${JSON.stringify({
          ...incomingParsed.data,
          total,
          score: safeScore,
          effectiveScore: safeEffective,
          attemptNumber: safeAttemptNum,
          locked,
        })}`;
      }

      if (match) {
        const [updated] = await db
          .update(submissions)
          .set({
            texto: sanitizedText,
            fecha,
            grupo: params.grupo.trim(),
          })
          .where(eq(submissions.id, match.id))
          .returning();
        return updated;
      }

      const [inserted] = await db
        .insert(submissions)
        .values({
          cursoId: String(params.cursoId || 'ciberseguridad-ipu'),
          tareaId: tareaKey,
          estudianteId: String(params.estudianteId || '1'),
          estudianteNombre: cleanName,
          grupo: params.grupo.trim(),
          texto: sanitizedText,
          fecha,
          estado: 'Enviado para calificar',
          puntos: null,
          retroalimentacion: '',
          autoEvaluada: false,
        })
        .returning();
      return inserted;
    }

    // Non-quiz task: compute authoritative score on the server (ignore client-supplied puntosAuto)
    let instructionsRef = DEFAULT_TASK_INSTRUCTIONS[tareaKey] || '';
    const numericTaskId = Number(tareaKey);
    if (Number.isInteger(numericTaskId) && numericTaskId > 0) {
      const dbTask = await db
        .select({ instrucciones: tasks.instrucciones })
        .from(tasks)
        .where(eq(tasks.id, numericTaskId))
        .limit(1);
      if (dbTask[0]?.instrucciones) {
        instructionsRef = dbTask[0].instrucciones;
      }
    }

    const autoEval = evaluateTaskAutoScore(tareaKey, params.texto, instructionsRef);

    if (match) {
      const preserveManualTeacherGrade = match.estado === 'Calificado' && match.autoEvaluada === false;
      const [updated] = await db
        .update(submissions)
        .set({
          texto: params.texto,
          fecha,
          grupo: params.grupo.trim(),
          ...(preserveManualTeacherGrade
            ? {}
            : {
                estado: 'Calificado',
                puntos: autoEval.puntos,
                retroalimentacion: autoEval.retroalimentacion,
                autoEvaluada: true,
              }),
        })
        .where(eq(submissions.id, match.id))
        .returning();
      return updated;
    }

    const [inserted] = await db
      .insert(submissions)
      .values({
        cursoId: String(params.cursoId || 'ciberseguridad-ipu'),
        tareaId: tareaKey,
        estudianteId: String(params.estudianteId || '1'),
        estudianteNombre: cleanName,
        grupo: params.grupo.trim(),
        texto: params.texto,
        fecha,
        estado: 'Calificado',
        puntos: autoEval.puntos,
        retroalimentacion: autoEval.retroalimentacion,
        autoEvaluada: true,
      })
      .returning();

    return inserted;
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('QUIZ_LOCKED:')) {
      throw error;
    }
    console.error('Database query failed in upsertSubmissionRecord:', error);
    throw new Error('No se pudo registrar la entrega.', { cause: error });
  }
}

export async function gradeSubmissionRecord(params: {
  id: number;
  puntos: number;
  retroalimentacion: string;
  questionScores?: Record<string, number>;
}) {
  try {
    await ensureClassroomInitialized();
    const safePuntos = Math.max(0, Math.min(100, Math.round(params.puntos)));
    const safeFeedback = params.retroalimentacion.trim();

    let nextTexto: string | undefined;
    if (params.questionScores && Object.keys(params.questionScores).length > 0) {
      const existing = await db
        .select({ texto: submissions.texto, tareaId: submissions.tareaId })
        .from(submissions)
        .where(eq(submissions.id, params.id))
        .limit(1);
      const row = existing[0];
      if (row && String(row.tareaId).startsWith('quiz-')) {
        const parsed = parseQuizSubmissionPayload(row.texto || '');
        if (parsed.prefix) {
          const cleanQScores: Record<string, number> = {};
          Object.entries(params.questionScores).forEach(([qId, val]) => {
            const num = Number(val);
            if (Number.isFinite(num)) {
              cleanQScores[qId] = Math.max(0, Math.min(100, Math.round(num)));
            }
          });
          nextTexto = `${parsed.prefix}${JSON.stringify({
            ...parsed.data,
            questionScores: cleanQScores,
            teacherScore: safePuntos,
            teacherFeedback: safeFeedback,
            gradedByTeacher: true,
          })}`;
        }
      }
    }

    const [updated] = await db
      .update(submissions)
      .set({
        estado: 'Calificado',
        puntos: safePuntos,
        retroalimentacion: safeFeedback,
        autoEvaluada: false,
        ...(nextTexto !== undefined ? { texto: nextTexto } : {}),
      })
      .where(eq(submissions.id, params.id))
      .returning();
    return updated || null;
  } catch (error) {
    console.error('Database query failed in gradeSubmissionRecord:', error);
    throw new Error('No se pudo guardar la calificación.', { cause: error });
  }
}

export async function upsertForumGradeRecord(params: {
  cursoId?: string;
  grupo: string;
  equipo: string;
  puntos: number;
  retroalimentacion: string;
  criterios?: {
    participacion: number;
    argumentacion: number;
    interaccion: number;
    ejemplos: number;
  };
  postsCount?: number;
}) {
  try {
    await ensureClassroomInitialized();
    const grupoClean = params.grupo.trim();
    const equipoClean = params.equipo.trim();
    const estudianteNombre = `${grupoClean} · ${equipoClean}`;
    const safePuntos = Math.max(0, Math.min(100, Math.round(params.puntos)));
    const puntosBase4 = Math.round(((safePuntos / 100) * 4) * 10) / 10;
    const fecha = formatEsTimestamp();
    const payloadText = `FORO_GRADE_V1:${JSON.stringify({
      puntosBase4,
      criterios: params.criterios || null,
      postsCount: Math.max(0, Math.round(Number(params.postsCount) || 0)),
    })}`;

    const existingRows = await db
      .select()
      .from(submissions)
      .where(eq(submissions.tareaId, 'foro-evaluacion'));

    const targetNorm = compactNorm(estudianteNombre);
    const match = existingRows.find((r) => compactNorm(r.estudianteNombre) === targetNorm);

    if (match) {
      const [updated] = await db
        .update(submissions)
        .set({
          cursoId: String(params.cursoId || match.cursoId || 'ciberseguridad-ipu'),
          estudianteNombre,
          grupo: grupoClean,
          texto: payloadText,
          fecha,
          estado: 'Calificado',
          puntos: safePuntos,
          retroalimentacion: params.retroalimentacion.trim(),
          autoEvaluada: false,
        })
        .where(eq(submissions.id, match.id))
        .returning();
      return updated;
    }

    const [inserted] = await db
      .insert(submissions)
      .values({
        cursoId: String(params.cursoId || 'ciberseguridad-ipu'),
        tareaId: 'foro-evaluacion',
        estudianteId: 'foro',
        estudianteNombre,
        grupo: grupoClean,
        texto: payloadText,
        fecha,
        estado: 'Calificado',
        puntos: safePuntos,
        retroalimentacion: params.retroalimentacion.trim(),
        autoEvaluada: false,
      })
      .returning();

    return inserted;
  } catch (error) {
    console.error('Database query failed in upsertForumGradeRecord:', error);
    throw new Error('No se pudo guardar la calificación del foro.', { cause: error });
  }
}

const VALID_FORUM_ESTADOS = new Set<ForumPostEstado>([
  'debate',
  'duda',
  'suspenso',
  'entendi',
  'resuelta',
]);

function normalizeForumEstado(raw: unknown): ForumPostEstado {
  const val = String(raw || 'debate').trim().toLowerCase() as ForumPostEstado;
  return VALID_FORUM_ESTADOS.has(val) ? val : 'debate';
}

function emptyForumReactions(): ForumReactionsMap {
  return { duda: [], suspenso: [], entendi: [], util: [] };
}

function parseForumReactionsJson(raw: unknown): ForumReactionsMap {
  const base = emptyForumReactions();
  if (!raw || typeof raw !== 'string') return base;
  try {
    const parsed = JSON.parse(raw) as Partial<Record<ForumReactionKey, unknown>>;
    (['duda', 'suspenso', 'entendi', 'util'] as const).forEach((key) => {
      const list = parsed[key];
      if (Array.isArray(list)) {
        base[key] = Array.from(new Set(list.map((v) => String(v).trim()).filter(Boolean)));
      }
    });
  } catch {
    // Ignore malformed JSON
  }
  return base;
}

function stripForumEnvelope(raw: string): string {
  return String(raw || '')
    .replace(/^\[\[reply:[^\]]+\]\]\s*/i, '')
    .replace(/^@[^:\n]{1,60}:\s*/i, '')
    .trim();
}

function tokenizeForumText(raw: string): string[] {
  return stripForumEnvelope(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);
}

const FORUM_INITIAL_PROMPT_TEXTS = [
  'Bienvenidos al curso de Ciberseguridad del IPU Antonio Lopez Fernandez Completen las Clases y respondan cual ha sido el mensaje sospechoso o riesgo en redes sociales mas comun que han visto en su telefono y como ayuda Moodle en nuestra escuela',
  'Profesor la semana pasada me enviaron un enlace por WhatsApp diciendo que habia ganado un bono de datos si reenviaba el mensaje a 5 grupos No lo abri porque parecia phishing',
];

export async function validateForumOriginality(params: {
  cursoId: string;
  mensaje: string;
  rol: UserRole;
  autor?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const cleanBody = stripForumEnvelope(params.mensaje);
  if (!cleanBody || cleanBody.length < 2) {
    return {
      ok: false,
      error: 'Escribe un mensaje antes de enviarlo al foro.',
    };
  }
  if (params.rol === 'profesor') {
    return { ok: true };
  }

  const normCandidate = cleanBody
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

  for (const promptText of FORUM_INITIAL_PROMPT_TEXTS) {
    const normPrompt = promptText
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
    if (normPrompt && normPrompt === normCandidate) {
      return {
        ok: false,
        error: 'No copies literalmente la consigna del profesor; redacta tu propia respuesta.',
      };
    }
  }

  const candidateTokens = tokenizeForumText(cleanBody);
  const candidateSet = new Set(candidateTokens);

  await ensureClassroomInitialized();
  const existingPosts = await db
    .select({
      mensaje: forumPosts.mensaje,
      cursoId: forumPosts.cursoId,
      autor: forumPosts.autor,
    })
    .from(forumPosts);

  const actorTeamNorm = compactNorm(
    (params.autor || '').match(/12mo\s*[1-4][^\n)]*Equipo\s*[1-8]/i)?.[0] || params.autor || ''
  );

  for (const p of existingPosts) {
    if (String(p.cursoId) !== String(params.cursoId)) continue;
    const refText = stripForumEnvelope(p.mensaje);
    const normRef = refText
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
    if (!normRef) continue;

    if (normRef === normCandidate && normCandidate.length >= 25) {
      const existingTeamNorm = compactNorm(
        (p.autor || '').match(/12mo\s*[1-4][^\n)]*Equipo\s*[1-8]/i)?.[0] || p.autor || ''
      );
      if (!actorTeamNorm || !existingTeamNorm || actorTeamNorm === existingTeamNorm) {
        return {
          ok: false,
          error:
            'Este mensaje extenso ya fue publicado exactamente igual en el foro. Redacta una idea diferente.',
        };
      }
      return {
        ok: false,
        error:
          'Este mensaje es idéntico a un aporte publicado por otro equipo. Escríbelo con tus palabras.',
      };
    }

    if (candidateSet.size < 8) continue;
    const refSet = new Set(tokenizeForumText(refText));
    if (refSet.size < 8) continue;
    let shared = 0;
    candidateSet.forEach((tok) => {
      if (refSet.has(tok)) shared += 1;
    });
    const jaccard = shared / Math.max(1, candidateSet.size + refSet.size - shared);
    const containment = shared / Math.max(1, candidateSet.size);
    if (jaccard >= 0.85 || (containment >= 0.92 && candidateSet.size >= 12)) {
      return {
        ok: false,
        error:
          'Moderación anti-copia: tu mensaje repite casi textualmente otro comentario previo. Escríbelo con tus palabras.',
      };
    }
  }

  return { ok: true };
}

export async function createForumPostRecord(params: {
  cursoId: string;
  autor: string;
  rol: UserRole;
  mensaje: string;
  titulo?: string;
  estado?: ForumPostEstado;
}) {
  try {
    await ensureClassroomInitialized();
    const estado = normalizeForumEstado(params.estado);
    const safeEstado: ForumPostEstado =
      params.rol !== 'profesor' && estado === 'resuelta' ? 'debate' : estado;
    const [created] = await db
      .insert(forumPosts)
      .values({
        cursoId: String(params.cursoId || 'ciberseguridad-ipu'),
        autor: params.autor.trim(),
        rol: params.rol,
        fecha: formatEsTimestamp(),
        mensaje: params.mensaje.trim().slice(0, 1400),
        titulo: String(params.titulo || '').trim().slice(0, 140),
        estado: safeEstado,
        fijado: false,
        reaccionesJson: JSON.stringify(emptyForumReactions()),
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Database query failed in createForumPostRecord:', error);
    throw new Error('No se pudo publicar en el foro.', { cause: error });
  }
}

export async function toggleForumReactionRecord(params: {
  id: number;
  reaction: ForumReactionKey;
  actorKey: string;
}): Promise<{ ok: boolean; reacciones?: ForumReactionsMap }> {
  try {
    await ensureClassroomInitialized();
    const rows = await db
      .select()
      .from(forumPosts)
      .where(eq(forumPosts.id, params.id))
      .limit(1);
    const row = rows[0];
    if (!row) return { ok: false };

    const reacciones = parseForumReactionsJson(row.reaccionesJson);
    const cleanActor = params.actorKey.trim().slice(0, 80);
    if (!cleanActor) return { ok: false };

    const list = reacciones[params.reaction] || [];
    if (list.includes(cleanActor)) {
      reacciones[params.reaction] = list.filter((a) => a !== cleanActor);
    } else {
      reacciones[params.reaction] = [...list, cleanActor];
    }

    await db
      .update(forumPosts)
      .set({ reaccionesJson: JSON.stringify(reacciones) })
      .where(eq(forumPosts.id, params.id));

    return { ok: true, reacciones };
  } catch (error) {
    console.error('Database query failed in toggleForumReactionRecord:', error);
    throw new Error('No se pudo actualizar la reacción.', { cause: error });
  }
}

export async function moderateForumThreadRecord(params: {
  id: number;
  fijado?: boolean;
  estado?: ForumPostEstado;
}): Promise<{ ok: boolean; fijado?: boolean; estado?: ForumPostEstado }> {
  try {
    await ensureClassroomInitialized();
    const rows = await db
      .select()
      .from(forumPosts)
      .where(eq(forumPosts.id, params.id))
      .limit(1);
    const row = rows[0];
    if (!row) return { ok: false };

    const nextFijado = params.fijado !== undefined ? Boolean(params.fijado) : Boolean(row.fijado);
    const nextEstado =
      params.estado !== undefined ? normalizeForumEstado(params.estado) : normalizeForumEstado(row.estado);

    await db
      .update(forumPosts)
      .set({ fijado: nextFijado, estado: nextEstado })
      .where(eq(forumPosts.id, params.id));

    return { ok: true, fijado: nextFijado, estado: nextEstado };
  } catch (error) {
    console.error('Database query failed in moderateForumThreadRecord:', error);
    throw new Error('No se pudo moderar el hilo del foro.', { cause: error });
  }
}

export async function deleteForumPostRecord(id: number): Promise<boolean> {
  try {
    await ensureClassroomInitialized();
    const deleted = await db.delete(forumPosts).where(eq(forumPosts.id, id)).returning();
    return deleted.length > 0;
  } catch (error) {
    console.error('Database query failed in deleteForumPostRecord:', error);
    throw new Error('No se pudo eliminar el mensaje del foro.', { cause: error });
  }
}

export async function registerTeamSessionRecord(params: {
  grupo: string;
  equipo: string;
  jefeEquipo: string;
  integrantes: string;
}) {
  try {
    await ensureClassroomInitialized();
    const status = await getServerStatusConfig();
    const grupo = params.grupo.trim();
    const equipo = params.equipo.trim();
    const jefe = params.jefeEquipo.trim().replace(/\s+/g, ' ');
    const integrantes = params.integrantes.trim();
    const members = extractMemberSetServer(jefe, integrantes);

    if (members.length < 4 || members.length > 6) {
      return {
        ok: false,
        error: `Cada equipo debe registrar entre 4 y 6 integrantes reales (detectados: ${members.length}).`,
      };
    }

    const allRows = await db.select().from(teamRegistry).orderBy(asc(teamRegistry.id));
    const gNorm = compactNorm(grupo);
    const eNorm = compactNorm(equipo);

    const existingTeamRow = allRows.find(
      (r) => compactNorm(r.grupo) === gNorm && compactNorm(r.equipo) === eNorm
    );

    const hasConfiguredDeadline = Boolean(status.uploadConfig.fechaLimite);
    const deadlineLabel = hasConfiguredDeadline
      ? status.uploadConfig.fechaLimite
      : existingTeamRow?.fechaLimite || DEFAULT_DEADLINE_LABEL;
    const nowLabel = formatEsTimestamp();

    if (existingTeamRow && existingTeamRow.jefeEquipo.trim()) {
      const sameRoster = teamRostersMatchServer(
        existingTeamRow.jefeEquipo,
        existingTeamRow.integrantes,
        jefe,
        integrantes
      );
      if (!sameRoster) {
        return {
          ok: false,
          registroBloqueado: true,
          jefeRegistrado: existingTeamRow.jefeEquipo,
          fechaLimite: deadlineLabel,
          error: `Registro vigente bloqueado para ${grupo} · ${equipo} (Jefe registrado: ${existingTeamRow.jefeEquipo}). Continúa tu progreso con los mismos integrantes (Fecha límite: ${deadlineLabel}). Únicamente el profesor puede reiniciar un registro por nombre o integrante inválido.`,
        };
      }

      const [updated] = await db
        .update(teamRegistry)
        .set({
          ultimoAcceso: nowLabel,
          ...(hasConfiguredDeadline && existingTeamRow.fechaLimite !== deadlineLabel
            ? { fechaLimite: deadlineLabel }
            : {}),
        })
        .where(eq(teamRegistry.id, existingTeamRow.id))
        .returning();

      return {
        ok: true,
        id: String(updated.id),
        actualizado: true,
        continuandoProgreso: true,
        registroVigente: true,
        fechaLimite: updated.fechaLimite,
        penalizacionPts: updated.penalizacionPts,
        reinicios: updated.reinicios,
      };
    }

    // Prevent the same Jefe from registering a different team number in the same group
    const dupLeader = allRows.find(
      (r) =>
        compactNorm(r.grupo) === gNorm &&
        compactNorm(r.equipo) !== eNorm &&
        r.jefeEquipo.trim() &&
        normalizeIdentityName(r.jefeEquipo) === normalizeIdentityName(jefe)
    );
    if (dupLeader) {
      return {
        ok: false,
        registroBloqueado: true,
        error: `${jefe} ya tiene un registro vigente en ${dupLeader.grupo} · ${dupLeader.equipo}. Solo el profesor puede reiniciar ese registro.`,
      };
    }

    if (existingTeamRow) {
      const [reclaimed] = await db
        .update(teamRegistry)
        .set({
          jefeEquipo: jefe,
          integrantes,
          totalIntegrantes: members.length,
          fechaRegistro: existingTeamRow.fechaRegistro || nowLabel,
          fechaLimite: deadlineLabel,
          ultimoAcceso: nowLabel,
        })
        .where(eq(teamRegistry.id, existingTeamRow.id))
        .returning();

      return {
        ok: true,
        id: String(reclaimed.id),
        continuandoProgreso: false,
        registroVigente: true,
        fechaLimite: reclaimed.fechaLimite,
        penalizacionPts: reclaimed.penalizacionPts,
        reinicios: reclaimed.reinicios,
      };
    }

    const [created] = await db
      .insert(teamRegistry)
      .values({
        grupo,
        equipo,
        jefeEquipo: jefe,
        integrantes,
        totalIntegrantes: members.length,
        fechaRegistro: nowLabel,
        fechaLimite: deadlineLabel,
        ultimoAcceso: nowLabel,
        reinicios: 0,
        penalizacionPts: 0,
        ultimoMotivoReinicio: '',
      })
      .returning();

    return {
      ok: true,
      id: String(created.id),
      continuandoProgreso: false,
      registroVigente: true,
      fechaLimite: created.fechaLimite,
      penalizacionPts: 0,
      reinicios: 0,
    };
  } catch (error) {
    console.error('Database query failed in registerTeamSessionRecord:', error);
    throw new Error('No se pudo registrar la sesión del equipo.', { cause: error });
  }
}

export async function resumeRegisteredTeamSessionRecord(params: {
  grupo: string;
  equipo: string;
  jefeEquipo: string;
}) {
  try {
    await ensureClassroomInitialized();
    const status = await getServerStatusConfig();
    const grupo = params.grupo.trim();
    const equipo = params.equipo.trim();
    const jefe = params.jefeEquipo.trim().replace(/\s+/g, ' ');

    if (!grupo || !equipo || !jefe) {
      return {
        ok: false,
        error: 'Debes indicar grupo, equipo y nombre del Jefe de Equipo.',
      };
    }

    const allRows = await db.select().from(teamRegistry).orderBy(asc(teamRegistry.id));
    const gNorm = compactNorm(grupo);
    const eNorm = compactNorm(equipo);

    const existingTeamRow = allRows.find(
      (r) => compactNorm(r.grupo) === gNorm && compactNorm(r.equipo) === eNorm
    );

    if (!existingTeamRow || !existingTeamRow.jefeEquipo.trim()) {
      return {
        ok: false,
        notRegistered: true,
        error: `${grupo} · ${equipo} aún no está registrado en este curso. Cambia a "Registrar equipo nuevo" para inscribir a los integrantes.`,
      };
    }

    const storedNorm = normalizeIdentityName(existingTeamRow.jefeEquipo);
    const inputNorm = normalizeIdentityName(jefe);
    const storedTokens = storedNorm.split(' ').filter((t) => t.length >= 2);
    const inputTokens = inputNorm.split(' ').filter((t) => t.length >= 2);
    const leaderMatches =
      storedNorm === inputNorm ||
      (inputTokens.length >= 2 &&
        inputTokens.every((token) => storedTokens.includes(token)));

    if (!leaderMatches) {
      return {
        ok: false,
        registroBloqueado: true,
        error: `El nombre del Jefe de Equipo no coincide con el registro oficial de ${grupo} · ${equipo}. Verifica nombre y apellidos del jefe registrado.`,
      };
    }

    const hasConfiguredDeadline = Boolean(status.uploadConfig.fechaLimite);
    const deadlineLabel = hasConfiguredDeadline
      ? status.uploadConfig.fechaLimite
      : existingTeamRow.fechaLimite || DEFAULT_DEADLINE_LABEL;
    const nowLabel = formatEsTimestamp();

    const [updated] = await db
      .update(teamRegistry)
      .set({
        ultimoAcceso: nowLabel,
        ...(hasConfiguredDeadline && existingTeamRow.fechaLimite !== deadlineLabel
          ? { fechaLimite: deadlineLabel }
          : {}),
      })
      .where(eq(teamRegistry.id, existingTeamRow.id))
      .returning();

      return {
        ok: true,
        id: String(updated.id),
        actualizado: true,
        continuandoProgreso: true,
        registroVigente: true,
        grupo: updated.grupo,
        equipo: updated.equipo,
        jefeEquipo: updated.jefeEquipo,
        integrantes: updated.integrantes,
        fechaLimite: updated.fechaLimite,
        penalizacionPts: updated.penalizacionPts,
        reinicios: updated.reinicios,
      };
  } catch (error) {
    console.error('Database query failed in resumeRegisteredTeamSessionRecord:', error);
    throw new Error('No se pudo reanudar la sesión del equipo registrado.', { cause: error });
  }
}

export async function getTeamStatusForResetCheck(
  grupo: string,
  equipo: string
): Promise<{
  exists: boolean;
  registered: boolean;
  reinicios: number;
  penalizacionPts: number;
  ultimoMotivoReinicio: string;
}> {
  try {
    await ensureClassroomInitialized();
    const gNorm = compactNorm(grupo);
    const eNorm = compactNorm(equipo);
    if (!gNorm || !eNorm) {
      return {
        exists: false,
        registered: false,
        reinicios: 0,
        penalizacionPts: 0,
        ultimoMotivoReinicio: '',
      };
    }
    const allRows = await db
      .select({
        grupo: teamRegistry.grupo,
        equipo: teamRegistry.equipo,
        jefeEquipo: teamRegistry.jefeEquipo,
        reinicios: teamRegistry.reinicios,
        penalizacionPts: teamRegistry.penalizacionPts,
        ultimoMotivoReinicio: teamRegistry.ultimoMotivoReinicio,
      })
      .from(teamRegistry);

    const row = allRows.find(
      (r) => compactNorm(r.grupo) === gNorm && compactNorm(r.equipo) === eNorm
    );
    if (!row) {
      return {
        exists: false,
        registered: false,
        reinicios: 0,
        penalizacionPts: 0,
        ultimoMotivoReinicio: '',
      };
    }
    return {
      exists: true,
      registered: Boolean(row.jefeEquipo && row.jefeEquipo.trim().length > 0),
      reinicios: Number(row.reinicios || 0),
      penalizacionPts: Number(row.penalizacionPts || 0),
      ultimoMotivoReinicio: String(row.ultimoMotivoReinicio || ''),
    };
  } catch (error) {
    console.error('Database query failed in getTeamStatusForResetCheck:', error);
    return {
      exists: false,
      registered: false,
      reinicios: 0,
      penalizacionPts: 0,
      ultimoMotivoReinicio: '',
    };
  }
}

export async function getTeamRegistryList(): Promise<TeamSessionRecord[]> {
  try {
    await ensureClassroomInitialized();
    const rows = await db.select().from(teamRegistry).orderBy(asc(teamRegistry.id));
    return rows.map((r) => ({
      id: String(r.id),
      grupo: r.grupo,
      equipo: r.equipo,
      jefeEquipo: r.jefeEquipo,
      integrantes: r.integrantes,
      ultimoAcceso: r.ultimoAcceso,
      fechaRegistro: r.fechaRegistro,
      fechaLimite: r.fechaLimite,
      totalIntegrantes: r.totalIntegrantes,
      reinicios: r.reinicios,
      penalizacionPts: r.penalizacionPts,
      ultimoMotivoReinicio: r.ultimoMotivoReinicio,
    }));
  } catch (error) {
    console.error('Database query failed in getTeamRegistryList:', error);
    throw new Error('No se pudo obtener el registro de equipos.', { cause: error });
  }
}

export async function resetTeamProgressRecord(params: {
  grupo: string;
  equipo: string;
  modo: TeamResetMode;
  recordIds?: TeamResetRecordIds;
}) {
  try {
    await ensureClassroomInitialized();
    const grupoCompact = compactNorm(params.grupo);
    const equipoCompact = compactNorm(params.equipo);
    const isSinEquipo = !equipoCompact || equipoCompact === 'sinequipo';

    const toNumericSet = (ids?: string[]) =>
      new Set(
        (ids || [])
          .map((x) => Number(String(x || '').replace(/^remote-/, '').trim()))
          .filter((n) => Number.isInteger(n) && n > 0)
      );

    const regIdSet = toNumericSet(params.recordIds?.registryIds);
    const subIdSet = toNumericSet(params.recordIds?.submissionIds);
    const forumIdSet = toNumericSet(params.recordIds?.forumIds);
    const projIdSet = toNumericSet(params.recordIds?.projectIds);

    // 1. Submissions to delete
    const allSubs = await db.select().from(submissions);
    const subDeleteIds = allSubs
      .filter(
        (s) =>
          subIdSet.has(s.id) ||
          matchesTeamLabelServer(s.estudianteNombre, grupoCompact, equipoCompact, isSinEquipo)
      )
      .map((s) => s.id);

    if (subDeleteIds.length > 0) {
      await db.delete(submissions).where(inArray(submissions.id, subDeleteIds));
    }

    // 2. Team registry rows
    const allRegs = await db.select().from(teamRegistry);
    const matchedRegs = allRegs.filter(
      (r) =>
        regIdSet.has(r.id) ||
        matchesGroupTeamColsServer(r.grupo, r.equipo, grupoCompact, equipoCompact, isSinEquipo)
    );

    let resultPenalty = 0;

    if (params.modo === 'probando') {
      if (matchedRegs.length > 0) {
        await db
          .delete(teamRegistry)
          .where(inArray(teamRegistry.id, matchedRegs.map((r) => r.id)));
      }

      const allForo = await db.select().from(forumPosts);
      const foroDeleteIds = allForo
        .filter(
          (f) =>
            forumIdSet.has(f.id) ||
            matchesTeamLabelServer(f.autor, grupoCompact, equipoCompact, isSinEquipo)
        )
        .map((f) => f.id);
      if (foroDeleteIds.length > 0) {
        await db.delete(forumPosts).where(inArray(forumPosts.id, foroDeleteIds));
      }

      const allProjs = await db.select({ id: finalProjects.id, grupo: finalProjects.grupo, equipo: finalProjects.equipo }).from(finalProjects);
      const projDeleteIds = allProjs
        .filter(
          (p) =>
            projIdSet.has(p.id) ||
            matchesGroupTeamColsServer(p.grupo, p.equipo, grupoCompact, equipoCompact, isSinEquipo)
        )
        .map((p) => p.id);
      if (projDeleteIds.length > 0) {
        await db.delete(finalProjects).where(inArray(finalProjects.id, projDeleteIds));
      }
    } else {
      const delta = params.modo === 'injustificado' ? 2 : 0;
      if (matchedRegs.length > 0) {
        for (const reg of matchedRegs) {
          const nextPenalty = (reg.penalizacionPts || 0) + delta;
          resultPenalty = Math.max(resultPenalty, nextPenalty);
          await db
            .update(teamRegistry)
            .set({
              jefeEquipo: '',
              integrantes: '',
              totalIntegrantes: 0,
              reinicios: (reg.reinicios || 0) + 1,
              penalizacionPts: nextPenalty,
              ultimoMotivoReinicio: params.modo,
            })
            .where(eq(teamRegistry.id, reg.id));
        }
      } else if (params.modo === 'injustificado') {
        resultPenalty = 2;
        const nowLabel = formatEsTimestamp();
        await db.insert(teamRegistry).values({
          grupo: params.grupo.trim(),
          equipo: params.equipo.trim(),
          jefeEquipo: '',
          integrantes: '',
          totalIntegrantes: 0,
          fechaRegistro: nowLabel,
          fechaLimite: DEFAULT_DEADLINE_LABEL,
          ultimoAcceso: nowLabel,
          reinicios: 1,
          penalizacionPts: 2,
          ultimoMotivoReinicio: 'injustificado',
        });
      }
    }

    return {
      ok: true,
      serverVersion: DEFAULT_SERVER_VERSION,
      entregasEliminadas: subDeleteIds.length,
      modo: params.modo,
      justificado: params.modo !== 'injustificado',
      penalizacionPts: resultPenalty,
    };
  } catch (error) {
    console.error('Database query failed in resetTeamProgressRecord:', error);
    throw new Error('No se pudo reiniciar el registro del equipo.', { cause: error });
  }
}

export async function clearTeamPenaltyRecord(grupo: string, equipo: string): Promise<number> {
  try {
    await ensureClassroomInitialized();
    const gNorm = compactNorm(grupo);
    const eNorm = compactNorm(equipo);
    const isSinEquipo = !eNorm || eNorm === 'sinequipo';

    const allRegs = await db.select().from(teamRegistry);
    const matched = allRegs.filter((r) =>
      matchesGroupTeamColsServer(r.grupo, r.equipo, gNorm, eNorm, isSinEquipo)
    );

    if (matched.length > 0) {
      await db
        .update(teamRegistry)
        .set({ penalizacionPts: 0 })
        .where(inArray(teamRegistry.id, matched.map((r) => r.id)));
    }
    return 0;
  } catch (error) {
    console.error('Database query failed in clearTeamPenaltyRecord:', error);
    throw new Error('No se pudo retirar la penalización.', { cause: error });
  }
}

export async function clearAllRecordsData(): Promise<{
  ok: boolean;
  serverVersion: string;
  serverEpoch: string;
}> {
  try {
    await ensureClassroomInitialized();
    await db.delete(teamRegistry);
    await db.delete(submissions);
    await db.delete(finalProjects);
    await db.delete(forumPosts).where(ne(forumPosts.rol, 'profesor'));

    const nextEpoch = `epoch-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    await db
      .insert(appSettings)
      .values({ key: 'server_epoch', value: nextEpoch })
      .onConflictDoUpdate({
        target: appSettings.key,
        set: { value: nextEpoch, updatedAt: new Date() },
      });

    return {
      ok: true,
      serverVersion: DEFAULT_SERVER_VERSION,
      serverEpoch: nextEpoch,
    };
  } catch (error) {
    console.error('Database query failed in clearAllRecordsData:', error);
    throw new Error('No se pudieron borrar todos los registros.', { cause: error });
  }
}

function validateBase64ProjectBytes(
  fileName: string,
  base64: string
): { ok: true; mimeType: string; buf: Buffer } | { ok: false; error: string } {
  const lower = fileName.trim().toLowerCase();
  const isPdf = lower.endsWith('.pdf');
  const isOpenXml = lower.endsWith('.docx') || lower.endsWith('.pptx');
  const isLegacy = lower.endsWith('.doc') || lower.endsWith('.ppt');

  if (!isPdf && !isOpenXml && !isLegacy) {
    return {
      ok: false,
      error: 'Formato no permitido. Sube un archivo Word (.doc/.docx), PDF (.pdf) o PowerPoint (.ppt/.pptx).',
    };
  }

  const cleanBase64 = base64.replace(/^data:[^;]+;base64,/, '').trim();
  if (!cleanBase64 || cleanBase64.length > 7_500_000) {
    return {
      ok: false,
      error: 'El archivo está vacío o supera el límite permitido de 5 MB.',
    };
  }

  const buf = Buffer.from(cleanBase64, 'base64');
  if (buf.length === 0 || buf.length > 5.5 * 1024 * 1024) {
    return {
      ok: false,
      error: 'El archivo supera el tamaño máximo de 5 MB.',
    };
  }

  if (isPdf && buf.subarray(0, 5).toString('ascii') !== '%PDF-') {
    return { ok: false, error: 'El archivo PDF no tiene una cabecera válida.' };
  }
  if (isOpenXml && !(buf[0] === 0x50 && buf[1] === 0x4b)) {
    return { ok: false, error: 'El documento Office (.docx/.pptx) no es válido.' };
  }
  if (isLegacy && !(buf[0] === 0xd0 && buf[1] === 0xcf)) {
    return { ok: false, error: 'El documento Office (.doc/.ppt) no es válido.' };
  }

  const mimeType = isPdf
    ? 'application/pdf'
    : lower.endsWith('.docx')
    ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    : lower.endsWith('.pptx')
    ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    : lower.endsWith('.doc')
    ? 'application/msword'
    : 'application/vnd.ms-powerpoint';

  return { ok: true, mimeType, buf };
}

export async function uploadFinalProjectRecord(params: {
  cursoId: string;
  grupo: string;
  equipo: string;
  integrantes: string;
  subidoPor: string;
  comentario: string;
  archivoNombre: string;
  archivoTipo: string;
  archivoTamano: string;
  archivoBase64: string;
  evidenciaMoodle: string;
  isProfessor: boolean;
}) {
  try {
    await ensureClassroomInitialized();
    const status = await getServerStatusConfig();
    const cfg = status.uploadConfig;

    if (!params.isProfessor) {
      if (!status.servidorActivo) {
        return { ok: false, error: 'El docente cerró la recepción del curso.' };
      }
      if (!cfg.abierta) {
        return { ok: false, error: 'El profesor cerró la recepción de proyectos finales.' };
      }
      if (
        cfg.gruposCerrados.some(
          (g) => compactNorm(g) === compactNorm(params.grupo)
        )
      ) {
        return {
          ok: false,
          error: `Las subidas están cerradas para el grupo ${params.grupo}.`,
        };
      }
      if (cfg.fechaLimite) {
        const deadlineMs = Date.parse(cfg.fechaLimite);
        if (!Number.isNaN(deadlineMs) && Date.now() > deadlineMs) {
          return { ok: false, error: 'El plazo límite de entrega ya venció.' };
        }
      }
    }

    const existing = await db
      .select({
        id: finalProjects.id,
        grupo: finalProjects.grupo,
        equipo: finalProjects.equipo,
        archivoNombre: finalProjects.archivoNombre,
        archivoSha256: finalProjects.archivoSha256,
        fingerprintJson: finalProjects.fingerprintJson,
      })
      .from(finalProjects);

    const sameGroup = existing.filter(
      (p) => compactNorm(p.grupo) === compactNorm(params.grupo)
    );

    if (cfg.maxPorGrupo > 0 && sameGroup.length >= cfg.maxPorGrupo) {
      return {
        ok: false,
        error: `El grupo ${params.grupo} ya alcanzó el límite de ${cfg.maxPorGrupo} entregas.`,
      };
    }

    if (sameGroup.some((p) => compactNorm(p.equipo) === compactNorm(params.equipo))) {
      return {
        ok: false,
        error: `${params.equipo} de ${params.grupo} ya tiene un proyecto registrado.`,
      };
    }

    const validatedFile = validateBase64ProjectBytes(
      params.archivoNombre,
      params.archivoBase64
    );
    if (!validatedFile.ok) {
      return { ok: false, error: validatedFile.error };
    }

    const incomingFingerprint = buildProjectFingerprint(validatedFile.buf, params.archivoNombre);

    if (!params.isProfessor) {
      const targetGrupoNorm = compactNorm(params.grupo);
      const targetEquipoNorm = compactNorm(params.equipo);

      for (const row of existing) {
        if (
          compactNorm(row.grupo) === targetGrupoNorm &&
          compactNorm(row.equipo) === targetEquipoNorm
        ) {
          continue;
        }

        if (row.archivoSha256 && row.archivoSha256 === incomingFingerprint.fileSha256) {
          return {
            ok: false,
            duplicateBlocked: true,
            error:
              'Archivo duplicado detectado: este mismo documento ya fue entregado previamente por otro equipo del aula. Cada equipo debe presentar su propio proyecto original.',
          };
        }

        let otherFp = parseProjectFingerprint(row.fingerprintJson);
        if (!otherFp) {
          const fullRow = await db
            .select({
              archivoBase64: finalProjects.archivoBase64,
              archivoNombre: finalProjects.archivoNombre,
            })
            .from(finalProjects)
            .where(eq(finalProjects.id, row.id))
            .limit(1);
          const rawB64 = fullRow[0]?.archivoBase64;
          if (rawB64) {
            const otherBuf = Buffer.from(rawB64, 'base64');
            otherFp = buildProjectFingerprint(
              otherBuf,
              fullRow[0]?.archivoNombre || row.archivoNombre
            );
            await db
              .update(finalProjects)
              .set({
                archivoSha256: otherFp.fileSha256,
                fingerprintJson: serializeProjectFingerprint(otherFp),
              })
              .where(eq(finalProjects.id, row.id));
          }
        }

        if (otherFp) {
          const dupCheck = compareProjectFingerprints(incomingFingerprint, otherFp);
          if (dupCheck.isDuplicate) {
            return {
              ok: false,
              duplicateBlocked: true,
              error:
                dupCheck.reason ||
                'Proyecto duplicado detectado: coincide con una entrega previa de otro equipo del curso.',
            };
          }
        }
      }
    }

    const cleanBase64 = params.archivoBase64.replace(/^data:[^;]+;base64,/, '').trim();
    const fecha = formatEsTimestamp();

    const [created] = await db
      .insert(finalProjects)
      .values({
        cursoId: String(params.cursoId || 'ciberseguridad-ipu'),
        grupo: params.grupo.trim(),
        equipo: params.equipo.trim(),
        integrantes: params.integrantes.trim(),
        subidoPor: params.subidoPor.trim(),
        comentario: params.comentario.trim(),
        archivoNombre: params.archivoNombre.trim(),
        archivoTipo: params.archivoTipo || validatedFile.mimeType,
        archivoTamano: params.archivoTamano.trim(),
        archivoBase64: cleanBase64,
        archivoSha256: incomingFingerprint.fileSha256,
        fingerprintJson: serializeProjectFingerprint(incomingFingerprint),
        evidenciaMoodle: params.evidenciaMoodle || '{}',
        fecha,
        estado: 'Enviado para calificar',
      })
      .returning({
        id: finalProjects.id,
        fecha: finalProjects.fecha,
      });

    return {
      ok: true,
      id: String(created.id),
      fecha: created.fecha,
      archivo_url: `/api/projects/${created.id}/file`,
    };
  } catch (error) {
    console.error('Database query failed in uploadFinalProjectRecord:', error);
    throw new Error('No se pudo guardar el proyecto final.', { cause: error });
  }
}

export async function getFinalProjectsList(params: {
  isProfessor: boolean;
  grupo?: string;
}) {
  try {
    await ensureClassroomInitialized();
    const status = await getServerStatusConfig();

    const rows = await db
      .select({
        id: finalProjects.id,
        cursoId: finalProjects.cursoId,
        grupo: finalProjects.grupo,
        equipo: finalProjects.equipo,
        integrantes: finalProjects.integrantes,
        subidoPor: finalProjects.subidoPor,
        comentario: finalProjects.comentario,
        archivoNombre: finalProjects.archivoNombre,
        archivoTipo: finalProjects.archivoTipo,
        archivoTamano: finalProjects.archivoTamano,
        evidenciaMoodle: finalProjects.evidenciaMoodle,
        fecha: finalProjects.fecha,
        estado: finalProjects.estado,
        notaTeoria: finalProjects.notaTeoria,
        notaPractica: finalProjects.notaPractica,
        notaTotal: finalProjects.notaTotal,
        claveJson: finalProjects.claveJson,
        retroalimentacion: finalProjects.retroalimentacion,
      })
      .from(finalProjects)
      .orderBy(asc(finalProjects.id));

    const targetGroup = params.grupo ? compactNorm(params.grupo) : '';

    const proyectos = rows
      .filter((r) => params.isProfessor || !targetGroup || compactNorm(r.grupo) === targetGroup)
      .map((r) => {
        const isPdf =
          r.archivoTipo.toLowerCase().includes('pdf') ||
          r.archivoNombre.toLowerCase().endsWith('.pdf');
        return {
          id: String(r.id),
          curso_id: r.cursoId,
          grupo: r.grupo,
          equipo: r.equipo,
          integrantes: r.integrantes,
          subido_por: r.subidoPor,
          comentario: r.comentario,
          archivo_id: String(r.id),
          archivo_nombre: r.archivoNombre,
          archivo_url: params.isProfessor ? `/api/projects/${r.id}/file` : '',
          archivo_preview_url:
            params.isProfessor && isPdf ? `/api/projects/${r.id}/file?inline=1` : '',
          archivo_download_url: params.isProfessor ? `/api/projects/${r.id}/file?download=1` : '',
          archivo_tipo: r.archivoTipo,
          archivo_tamano: r.archivoTamano,
          evidencia_moodle: r.evidenciaMoodle,
          fecha: r.fecha,
          estado:
            r.estado === 'Calificado' ? ('Calificado' as const) : ('Enviado para calificar' as const),
          nota_teoria: r.notaTeoria,
          nota_practica: r.notaPractica,
          nota_total: r.notaTotal,
          clave_json: r.claveJson,
          retroalimentacion: r.retroalimentacion,
        };
      });

    return {
      proyectos,
      configSubidas: status.uploadConfig,
    };
  } catch (error) {
    console.error('Database query failed in getFinalProjectsList:', error);
    throw new Error('No se pudieron cargar los proyectos finales.', { cause: error });
  }
}

export async function getFinalProjectFileById(id: number) {
  try {
    await ensureClassroomInitialized();
    const rows = await db
      .select({
        id: finalProjects.id,
        archivoNombre: finalProjects.archivoNombre,
        archivoTipo: finalProjects.archivoTipo,
        archivoBase64: finalProjects.archivoBase64,
      })
      .from(finalProjects)
      .where(eq(finalProjects.id, id))
      .limit(1);

    return rows[0] || null;
  } catch (error) {
    console.error('Database query failed in getFinalProjectFileById:', error);
    throw new Error('No se pudo leer el archivo del proyecto.', { cause: error });
  }
}

export async function gradeFinalProjectRecord(params: {
  id: number;
  notaTeoria: number;
  notaPractica: number;
  claveJson: string;
  retroalimentacion: string;
}) {
  try {
    await ensureClassroomInitialized();
    const nt = Math.max(0, Math.min(40, Math.round(params.notaTeoria * 10) / 10));
    const np = Math.max(0, Math.min(60, Math.round(params.notaPractica * 10) / 10));
    const total = Math.round((nt + np) * 10) / 10;

    const [updated] = await db
      .update(finalProjects)
      .set({
        estado: 'Calificado',
        notaTeoria: nt,
        notaPractica: np,
        notaTotal: total,
        claveJson: params.claveJson || '[]',
        retroalimentacion: params.retroalimentacion.trim(),
      })
      .where(eq(finalProjects.id, params.id))
      .returning({ id: finalProjects.id });

    return Boolean(updated);
  } catch (error) {
    console.error('Database query failed in gradeFinalProjectRecord:', error);
    throw new Error('No se pudo guardar la calificación del proyecto.', { cause: error });
  }
}

export async function deleteFinalProjectRecord(id: number): Promise<boolean> {
  try {
    await ensureClassroomInitialized();
    const deleted = await db
      .delete(finalProjects)
      .where(eq(finalProjects.id, id))
      .returning({ id: finalProjects.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Database query failed in deleteFinalProjectRecord:', error);
    throw new Error('No se pudo eliminar el proyecto.', { cause: error });
  }
}

export async function clearAllFinalProjectsRecord(): Promise<void> {
  try {
    await ensureClassroomInitialized();
    await db.delete(finalProjects);
  } catch (error) {
    console.error('Database query failed in clearAllFinalProjectsRecord:', error);
    throw new Error('No se pudieron limpiar los proyectos finales.', { cause: error });
  }
}

export { ALLOWED_GROUPS };
