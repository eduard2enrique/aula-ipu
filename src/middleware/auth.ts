import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getOrCreateUser } from '../db/users.ts';
import { db } from '../db/index.ts';
import { appSettings } from '../db/schema.ts';

declare global {
  var _aulaSessionSecret: string | undefined;
}

function getSessionSecret(): string {
  const fromEnv = process.env.SESSION_SECRET?.trim();
  if (fromEnv) return fromEnv;
  if (!global._aulaSessionSecret) {
    global._aulaSessionSecret = crypto.randomBytes(32).toString('hex');
  }
  return global._aulaSessionSecret;
}

export const CLASSROOM_COOKIE_NAME = 'aula_session';

export interface AuthContextUser {
  id: string;
  uid?: string;
  usuario: string;
  nombre: string;
  email?: string;
  rol: 'profesor' | 'estudiante';
  serverEpoch?: string;
  authMethod: 'firebase' | 'classroom-bearer' | 'classroom-cookie';
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthContextUser;
    }
  }
}

interface ClassroomTokenPayload {
  sub: string;
  usuario: string;
  nombre: string;
  rol: 'profesor' | 'estudiante';
  serverEpoch: string;
  iat: number;
  exp: number;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

export function issueClassroomToken(params: {
  id: string | number;
  usuario: string;
  nombre: string;
  rol: 'profesor' | 'estudiante';
  serverEpoch: string;
}): string {
  const now = Date.now();
  const payload: ClassroomTokenPayload = {
    sub: String(params.id),
    usuario: params.usuario,
    nombre: params.nombre,
    rol: params.rol,
    serverEpoch: params.serverEpoch,
    iat: now,
    exp: now + 1000 * 60 * 60 * 24 * 30,
  };
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `${encodedPayload}.${signature}`;
}

export function verifyClassroomToken(token: string): ClassroomTokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encodedPayload, providedSig] = parts;
    if (!encodedPayload || !providedSig) return null;

    const expectedSig = crypto
      .createHmac('sha256', getSessionSecret())
      .update(encodedPayload)
      .digest('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    const bufA = Buffer.from(providedSig, 'utf8');
    const bufB = Buffer.from(expectedSig, 'utf8');
    if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
      return null;
    }

    const parsed = JSON.parse(base64UrlDecode(encodedPayload)) as ClassroomTokenPayload;
    if (!parsed || !parsed.sub || !parsed.rol || typeof parsed.exp !== 'number') {
      return null;
    }
    if (parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookieValue(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx <= 0) continue;
    const key = pair.slice(0, idx).trim();
    if (key === name) {
      try {
        return decodeURIComponent(pair.slice(idx + 1).trim());
      } catch {
        return pair.slice(idx + 1).trim();
      }
    }
  }
  return null;
}

function isHttpsRequest(req?: Request): boolean {
  if (!req) {
    return process.env.NODE_ENV === 'production';
  }
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (forwardedProto === 'https') return true;
  if (forwardedProto === 'http') return false;
  return Boolean(req.secure);
}

export function setSessionCookie(res: Response, token: string, req?: Request): void {
  const maxAgeSec = 60 * 60 * 24 * 30;
  const securityFlags = isHttpsRequest(req)
    ? 'HttpOnly; Secure; SameSite=None; Partitioned'
    : 'HttpOnly; SameSite=Lax';
  res.setHeader(
    'Set-Cookie',
    `${CLASSROOM_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAgeSec}; ${securityFlags}`
  );
}

export function clearSessionCookie(res: Response, req?: Request): void {
  const securityFlags = isHttpsRequest(req)
    ? 'HttpOnly; Secure; SameSite=None; Partitioned'
    : 'HttpOnly; SameSite=Lax';
  res.setHeader(
    'Set-Cookie',
    `${CLASSROOM_COOKIE_NAME}=; Path=/; Max-Age=0; ${securityFlags}`
  );
}

function isSameOriginMutationAllowed(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }
  const requestedWith = req.headers['x-requested-with'];
  if (typeof requestedWith === 'string' && requestedWith.toLowerCase() === 'xmlhttprequest') {
    return true;
  }
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();
  if (origin && host) {
    try {
      const parsedOrigin = new URL(origin);
      return parsedOrigin.host === host;
    } catch {
      return false;
    }
  }
  return false;
}

async function readServerEpochAndActive(): Promise<{ activo: boolean; epoch: string }> {
  try {
    const rows = await db
      .select()
      .from(appSettings)
      .where(eq(appSettings.key, 'server_active'))
      .limit(1);
    const epochRows = await db
      .select()
      .from(appSettings)
      .where(eq(appSettings.key, 'server_epoch'))
      .limit(1);
    return {
      activo: rows[0]?.value !== 'false',
      epoch: epochRows[0]?.value || 'epoch-default',
    };
  } catch {
    return { activo: true, epoch: 'epoch-default' };
  }
}

function getAuthMiddlewareAppMode(): 'student' | 'admin' | 'full' {
  const raw = String(process.env.APP_MODE || process.env.VITE_APP_MODE || 'full')
    .trim()
    .toLowerCase();
  if (raw === 'student') return 'student';
  if (raw === 'admin') return 'admin';
  return 'full';
}

function isRoleAllowedInMode(rol: 'profesor' | 'estudiante'): boolean {
  const mode = getAuthMiddlewareAppMode();
  if (mode === 'student') return rol === 'estudiante';
  if (mode === 'admin') return rol === 'profesor';
  return true;
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (getAuthMiddlewareAppMode() === 'student') {
    res.status(403).json({
      ok: false,
      error: 'El acceso administrativo no está habilitado en el Aula Estudiantil.',
    });
    return;
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ ok: false, error: 'Autenticación requerida.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ ok: false, error: 'Token no proporcionado.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const userRow = await getOrCreateUser(decoded.uid, decoded.email || '');
    const resolvedRole = userRow.rol === 'profesor' ? 'profesor' : 'estudiante';
    if (!isRoleAllowedInMode(resolvedRole)) {
      res.status(403).json({
        ok: false,
        error: 'Cuenta no autorizada en este portal.',
      });
      return;
    }

    req.authUser = {
      id: String(userRow.id),
      uid: userRow.uid,
      usuario: userRow.email,
      nombre: decoded.name || userRow.email,
      email: userRow.email,
      rol: resolvedRole,
      authMethod: 'firebase',
    };
    next();
  } catch {
    res.status(401).json({ ok: false, error: 'Token de sesión inválido o expirado.' });
  }
}

export async function requireClassroomAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  const cookieToken = parseCookieValue(req.headers.cookie, CLASSROOM_COOKIE_NAME);

  const token = bearerToken || cookieToken;
  if (!token) {
    res.status(401).json({
      ok: false,
      error: 'Tu sesión no está verificada con el servidor. Inicia sesión nuevamente.',
    });
    return;
  }

  const usingCookieOnly = !bearerToken && Boolean(cookieToken);
  if (usingCookieOnly && !isSameOriginMutationAllowed(req)) {
    res.status(403).json({
      ok: false,
      error: 'Solicitud bloqueada por validación de origen.',
    });
    return;
  }

  // Branch 1: Classroom HMAC token
  const classroomPayload = verifyClassroomToken(token);
  if (classroomPayload) {
    if (!isRoleAllowedInMode(classroomPayload.rol)) {
      res.status(403).json({
        ok: false,
        error:
          getAuthMiddlewareAppMode() === 'student'
            ? 'Las sesiones administrativas no están permitidas en el Aula Estudiantil.'
            : 'Esta consola acepta únicamente sesiones administrativas del docente.',
      });
      return;
    }

    const srv = await readServerEpochAndActive();
    if (classroomPayload.rol === 'estudiante') {
      if (!srv.activo) {
        res.status(403).json({
          ok: false,
          servidorCerrado: true,
          error:
            'El profesor desconectó esta Aula Virtual del servidor. Todas las sesiones estudiantiles fueron anuladas.',
        });
        return;
      }
      if (classroomPayload.serverEpoch && srv.epoch && classroomPayload.serverEpoch !== srv.epoch) {
        res.status(401).json({
          ok: false,
          servidorCerrado: true,
          error: 'Tu sesión expiró porque el profesor reinició o cerró el curso escolar.',
        });
        return;
      }
    }

    req.authUser = {
      id: classroomPayload.sub,
      usuario: classroomPayload.usuario,
      nombre: classroomPayload.nombre,
      rol: classroomPayload.rol,
      serverEpoch: classroomPayload.serverEpoch,
      authMethod: usingCookieOnly ? 'classroom-cookie' : 'classroom-bearer',
    };
    next();
    return;
  }

  // Branch 2: Firebase ID Token
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const userRow = await getOrCreateUser(decoded.uid, decoded.email || '');
    const resolvedRole = userRow.rol === 'profesor' ? 'profesor' : 'estudiante';

    if (!isRoleAllowedInMode(resolvedRole)) {
      res.status(403).json({
        ok: false,
        error:
          getAuthMiddlewareAppMode() === 'student'
            ? 'Las sesiones administrativas no están permitidas en el Aula Estudiantil.'
            : 'Esta consola acepta únicamente sesiones administrativas del docente.',
      });
      return;
    }

    if (resolvedRole === 'estudiante') {
      const srv = await readServerEpochAndActive();
      if (!srv.activo) {
        res.status(403).json({
          ok: false,
          servidorCerrado: true,
          error: 'El profesor desconectó esta Aula Virtual del servidor.',
        });
        return;
      }
    }

    req.authUser = {
      id: String(userRow.id),
      uid: userRow.uid,
      usuario: userRow.email,
      nombre: decoded.name || userRow.email,
      email: userRow.email,
      rol: resolvedRole,
      authMethod: 'firebase',
    };
    next();
  } catch {
    res.status(401).json({
      ok: false,
      error: 'Sesión inválida o expirada. Vuelve a iniciar sesión.',
    });
  }
}

export function requireProfessor(req: Request, res: Response, next: NextFunction): void {
  if (!req.authUser || req.authUser.rol !== 'profesor') {
    res.status(403).json({
      ok: false,
      error: 'Acción permitida únicamente para el profesor titular.',
    });
    return;
  }
  next();
}

export async function verifyClassroomSocketSession(
  headers: Record<string, string | string[] | undefined>,
  bearerTokenOverride?: string | null
): Promise<AuthContextUser | null> {
  const originHeader = Array.isArray(headers.origin) ? headers.origin[0] : headers.origin;
  const hostHeader = Array.isArray(headers['x-forwarded-host'])
    ? headers['x-forwarded-host'][0]
    : headers['x-forwarded-host'] ||
      (Array.isArray(headers.host) ? headers.host[0] : headers.host) ||
      '';
  const expectedHost = String(hostHeader).split(',')[0].trim();

  if (originHeader && expectedHost) {
    try {
      const parsedOrigin = new URL(String(originHeader));
      if (parsedOrigin.host !== expectedHost) {
        return null;
      }
    } catch {
      return null;
    }
  }

  const cookieHeader = Array.isArray(headers.cookie) ? headers.cookie.join('; ') : headers.cookie;
  const cookieToken = parseCookieValue(cookieHeader, CLASSROOM_COOKIE_NAME);
  const token = (bearerTokenOverride || '').trim() || cookieToken;
  if (!token) return null;

  const classroomPayload = verifyClassroomToken(token);
  if (classroomPayload) {
    if (!isRoleAllowedInMode(classroomPayload.rol)) return null;
    const srv = await readServerEpochAndActive();
    if (classroomPayload.rol === 'estudiante') {
      if (!srv.activo) return null;
      if (classroomPayload.serverEpoch && srv.epoch && classroomPayload.serverEpoch !== srv.epoch) {
        return null;
      }
    }
    return {
      id: classroomPayload.sub,
      usuario: classroomPayload.usuario,
      nombre: classroomPayload.nombre,
      rol: classroomPayload.rol,
      serverEpoch: classroomPayload.serverEpoch,
      authMethod: bearerTokenOverride ? 'classroom-bearer' : 'classroom-cookie',
    };
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const userRow = await getOrCreateUser(decoded.uid, decoded.email || '');
    const resolvedRole = userRow.rol === 'profesor' ? 'profesor' : 'estudiante';
    if (!isRoleAllowedInMode(resolvedRole)) return null;
    if (resolvedRole === 'estudiante') {
      const srv = await readServerEpochAndActive();
      if (!srv.activo) return null;
    }
    return {
      id: String(userRow.id),
      uid: userRow.uid,
      usuario: userRow.email,
      nombre: decoded.name || userRow.email,
      email: userRow.email,
      rol: resolvedRole,
      authMethod: 'firebase',
    };
  } catch {
    return null;
  }
}

