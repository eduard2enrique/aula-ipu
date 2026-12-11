import 'dotenv/config';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import type { Request, Response } from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import {
  clearSessionCookie,
  issueClassroomToken,
  requireAuth,
  requireClassroomAuth,
  requireProfessor,
  setSessionCookie,
  verifyClassroomSocketSession,
} from './src/middleware/auth.ts';
import {
  authenticateClassroomAccount,
  clearAllFinalProjectsRecord,
  clearAllRecordsData,
  clearTeamPenaltyRecord,
  createCourseRecord,
  createForumPostRecord,
  createMaterialRecord,
  createTaskRecord,
  deleteFinalProjectRecord,
  deleteForumPostRecord,
  ensureClassroomInitialized,
  getCourseDetailsRecord,
  getForumPostsListRecord,
  getCoursesList,
  getFinalProjectFileById,
  getFinalProjectsList,
  getServerStatusConfig,
  getSubmissionsList,
  getTeamRegistryList,
  getTeamStatusForResetCheck,
  gradeFinalProjectRecord,
  gradeSubmissionRecord,
  isProfessorUsingDefaultPassword,
  listClassroomAccounts,
  moderateForumThreadRecord,
  registerTeamSessionRecord,
  resetTeamProgressRecord,
  resumeRegisteredTeamSessionRecord,
  saveUploadConfigRecord,
  setServerActiveConfig,
  setTeacherButtonVisibleConfig,
  toggleForumReactionRecord,
  updateClassroomAccountPassword,
  uploadFinalProjectRecord,
  upsertSubmissionRecord,
  upsertForumGradeRecord,
  validateForumOriginality,
} from './src/db/classroom.ts';
import type {
  ForumPostEstado,
  ForumReactionKey,
  TeamResetMode,
  TeamResetRecordIds,
  UploadControlConfig,
} from './src/types/moodle.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function compactGroupNorm(raw: string): string {
  return String(raw || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, '');
}

function sanitizeAsciiFilename(raw: string): string {
  const clean = String(raw || 'proyecto')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return clean || 'proyecto';
}

function parsePositiveId(raw: unknown): number | null {
  const n = Number(String(raw ?? '').trim());
  return Number.isInteger(n) && n > 0 ? n : null;
}

const LOGIN_WINDOW_MS = 5 * 60 * 1000;
const MAX_FAILED_LOGINS = 12;
const failedLoginBuckets = new Map<string, { count: number; resetAt: number }>();

const MUTATION_WINDOW_MS = 60 * 1000;
const mutationBuckets = new Map<string, { count: number; resetAt: number }>();

function pruneExpiredBuckets(
  buckets: Map<string, { count: number; resetAt: number }>,
  now: number
): void {
  if (buckets.size <= 500) return;
  for (const [k, v] of buckets.entries()) {
    if (now >= v.resetAt) {
      buckets.delete(k);
    }
  }
}

function getLoginBucketKey(req: Request, usuario: string): string {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  return `${ip}::${compactGroupNorm(usuario)}`;
}

function checkLoginRateLimit(key: string): { limited: boolean; retrySeconds: number } {
  const now = Date.now();
  const bucket = failedLoginBuckets.get(key);
  if (!bucket) return { limited: false, retrySeconds: 0 };
  if (now >= bucket.resetAt) {
    failedLoginBuckets.delete(key);
    return { limited: false, retrySeconds: 0 };
  }
  if (bucket.count >= MAX_FAILED_LOGINS) {
    return {
      limited: true,
      retrySeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }
  return { limited: false, retrySeconds: 0 };
}

function recordFailedLoginAttempt(key: string): void {
  const now = Date.now();
  pruneExpiredBuckets(failedLoginBuckets, now);
  const bucket = failedLoginBuckets.get(key);
  if (!bucket || now >= bucket.resetAt) {
    failedLoginBuckets.set(key, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  } else {
    bucket.count += 1;
  }
}

function checkMutationRateLimit(
  req: Request,
  scope: string,
  maxPerMinute: number
): { limited: boolean; retrySeconds: number } {
  const now = Date.now();
  pruneExpiredBuckets(mutationBuckets, now);
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const actor = compactGroupNorm(req.authUser?.usuario || 'anon');
  const key = `${scope}::${ip}::${actor}`;
  const bucket = mutationBuckets.get(key);
  if (!bucket || now >= bucket.resetAt) {
    mutationBuckets.set(key, { count: 1, resetAt: now + MUTATION_WINDOW_MS });
    return { limited: false, retrySeconds: 0 };
  }
  if (bucket.count >= maxPerMinute) {
    return {
      limited: true,
      retrySeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }
  bucket.count += 1;
  return { limited: false, retrySeconds: 0 };
}

type ServerAppMode = 'student' | 'admin' | 'full';

function getServerAppMode(): ServerAppMode {
  const raw = String(process.env.APP_MODE || process.env.VITE_APP_MODE || 'full')
    .trim()
    .toLowerCase();
  if (raw === 'student') return 'student';
  if (raw === 'admin') return 'admin';
  return 'full';
}

function enforceModeRole(appMode: ServerAppMode, rol: 'profesor' | 'estudiante' | undefined): boolean {
  if (appMode === 'student') return rol === 'estudiante';
  if (appMode === 'admin') return rol === 'profesor';
  return true;
}

async function startServer(): Promise<void> {
  const appMode = getServerAppMode();
  const app = express();
  app.disable('x-powered-by');
  const httpServer = http.createServer(app);
  const forumWss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });

  type ForumWsClient = WebSocket & {
    isAlive?: boolean;
    isAuthenticated?: boolean;
  };

  type ForumBroadcastEvent =
    | {
        type: 'forum:created';
        post: {
          id: string;
          curso_id: string;
          autor: string;
          rol: 'profesor' | 'estudiante';
          fecha: string;
          mensaje: string;
          titulo: string;
          estado: ForumPostEstado;
          fijado: boolean;
          reacciones: Record<ForumReactionKey, string[]>;
          createdAtMs: number;
        };
      }
    | {
        type: 'forum:reacted';
        id: string;
        reacciones: Record<ForumReactionKey, string[]>;
      }
    | {
        type: 'forum:moderated';
        id: string;
        fijado: boolean;
        estado: ForumPostEstado;
      }
    | {
        type: 'forum:deleted';
        id: string;
      }
    | {
        type: 'forum:refresh';
      };

  const broadcastForumEvent = (event: ForumBroadcastEvent): void => {
    const payload = JSON.stringify(event);
    forumWss.clients.forEach((client) => {
      const wsClient = client as ForumWsClient;
      if (wsClient.readyState === WebSocket.OPEN && wsClient.isAuthenticated) {
        try {
          wsClient.send(payload);
        } catch {
          // Ignore broken pipe; heartbeat cleanup handles dead clients
        }
      }
    });
  };

  const wsHeartbeatTimer = setInterval(() => {
    forumWss.clients.forEach((client) => {
      const wsClient = client as ForumWsClient;
      if (wsClient.isAlive === false) {
        wsClient.terminate();
        return;
      }
      wsClient.isAlive = false;
      try {
        wsClient.ping();
      } catch {
        wsClient.terminate();
      }
    });
  }, 25000);
  wsHeartbeatTimer.unref();

  httpServer.on('upgrade', async (req, socket, head) => {
    try {
      const pathname = (req.url || '').split('?')[0];
      if (pathname !== '/ws/forum') {
        return;
      }

      const originHeader = req.headers.origin;
      const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '')
        .split(',')[0]
        .trim();
      if (originHeader && hostHeader) {
        try {
          const parsedOrigin = new URL(originHeader);
          if (parsedOrigin.host !== hostHeader) {
            socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
            socket.destroy();
            return;
          }
        } catch {
          socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
          socket.destroy();
          return;
        }
      }

      if (forumWss.clients.size >= 250) {
        socket.write('HTTP/1.1 503 Service Unavailable\r\n\r\n');
        socket.destroy();
        return;
      }

      const cookieUser = await verifyClassroomSocketSession(req.headers);

      forumWss.handleUpgrade(req, socket, head, (ws) => {
        const wsClient = ws as ForumWsClient;
        wsClient.isAlive = true;
        wsClient.isAuthenticated = Boolean(cookieUser);

        wsClient.on('pong', () => {
          wsClient.isAlive = true;
        });

        let authTimer: ReturnType<typeof setTimeout> | null = null;
        if (cookieUser) {
          wsClient.send(JSON.stringify({ type: 'forum:ready' }));
        } else {
          authTimer = setTimeout(() => {
            if (!wsClient.isAuthenticated && wsClient.readyState === WebSocket.OPEN) {
              wsClient.close(4001, 'Sesión requerida');
            }
          }, 5000);
        }

        wsClient.on('message', async (rawData) => {
          try {
            const rawText = typeof rawData === 'string' ? rawData : rawData.toString('utf8');
            if (!rawText || rawText.length > 8192) return;
            const msg = JSON.parse(rawText) as { type?: string; token?: string };
            if (msg?.type === 'ping') {
              if (wsClient.readyState === WebSocket.OPEN) {
                wsClient.send(JSON.stringify({ type: 'pong' }));
              }
              return;
            }
            if (msg?.type === 'auth' && typeof msg.token === 'string') {
              const verified = await verifyClassroomSocketSession(req.headers, msg.token);
              if (verified) {
                wsClient.isAuthenticated = true;
                if (authTimer) {
                  clearTimeout(authTimer);
                  authTimer = null;
                }
                if (wsClient.readyState === WebSocket.OPEN) {
                  wsClient.send(JSON.stringify({ type: 'forum:ready' }));
                }
              } else if (wsClient.readyState === WebSocket.OPEN) {
                wsClient.close(4001, 'Token inválido');
              }
            }
          } catch {
            // Ignore malformed client frames
          }
        });

        wsClient.on('close', () => {
          if (authTimer) {
            clearTimeout(authTimer);
            authTimer = null;
          }
        });
      });
    } catch {
      socket.destroy();
    }
  });

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));
  app.use((_req: Request, res: Response, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });
  app.use('/api', (_req: Request, res: Response, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // ── Health & Public Status ────────────────────────────────────────────────
  app.get('/api/health', async (_req: Request, res: Response) => {
    try {
      await ensureClassroomInitialized();
      res.status(200).json({ ok: true, status: 'ready', mode: appMode });
    } catch (err) {
      console.error('Healthcheck error:', err);
      res.status(503).json({ ok: false, error: 'Servicio temporalmente no disponible.' });
    }
  });

  app.get('/api/server/status', async (req: Request, res: Response) => {
    try {
      const status = await getServerStatusConfig();
      const grupo = String(req.query?.grupo || '').trim();
      const equipo = String(req.query?.equipo || '').trim();
      const teamState =
        grupo && equipo ? await getTeamStatusForResetCheck(grupo, equipo) : undefined;
      res.json({
        ok: true,
        ...status,
        ...(teamState ? { teamState } : {}),
        mode: appMode,
      });
    } catch {
      res.status(500).json({ ok: false, error: 'No se pudo consultar el estado del aula.' });
    }
  });

  // ── Authentication ────────────────────────────────────────────────────────
  if (appMode !== 'student') {
    app.post('/api/auth/google-session', requireAuth, async (req: Request, res: Response) => {
      try {
        const authUser = req.authUser;
        if (!authUser || authUser.rol !== 'profesor') {
          res.status(403).json({
            ok: false,
            error:
              'Acceso de Google reservado únicamente para la cuenta autorizada del profesor titular.',
          });
          return;
        }

        const status = await getServerStatusConfig();
        const needsPasswordChange = await isProfessorUsingDefaultPassword();
        const professorName = 'Prof. Eduardo Sanamé Durán';
        const token = issueClassroomToken({
          id: authUser.id,
          usuario: authUser.email || authUser.usuario,
          nombre: professorName,
          rol: 'profesor',
          serverEpoch: status.serverEpoch,
        });

        setSessionCookie(res, token, req);
        res.json({
          ok: true,
          token,
          serverEpoch: status.serverEpoch,
          fechaLimite: status.fechaLimite,
          needsPasswordChange,
          usuario: {
            id: authUser.id,
            nombre: professorName,
            usuario: authUser.email || authUser.usuario,
            rol: 'profesor',
          },
        });
      } catch {
        res.status(500).json({ ok: false, error: 'No se pudo iniciar la sesión docente.' });
      }
    });
  } else {
    app.post('/api/auth/google-session', (_req: Request, res: Response) => {
      res.status(403).json({
        ok: false,
        error: 'El acceso administrativo no está habilitado en el Aula Estudiantil.',
      });
    });
  }

  app.post('/api/classroom/login', async (req: Request, res: Response) => {
    try {
      const usuario = String(req.body?.usuario || '').trim();
      const clave = String(req.body?.clave || '').trim();
      if (!usuario || !clave) {
        res.status(400).json({ ok: false, error: 'Debes indicar usuario/grupo y contraseña.' });
        return;
      }

      const rateKey = getLoginBucketKey(req, usuario);
      const rateState = checkLoginRateLimit(rateKey);
      if (rateState.limited) {
        res.status(429).json({
          ok: false,
          error: `Demasiados intentos fallidos. Espera ${rateState.retrySeconds} segundos antes de intentar nuevamente.`,
        });
        return;
      }

      const allowedRole =
        appMode === 'student' ? 'estudiante' : appMode === 'admin' ? 'profesor' : undefined;
      const authRes = await authenticateClassroomAccount(usuario, clave, allowedRole);
      if (authRes.roleDisallowed) {
        res.status(403).json({
          ok: false,
          error: authRes.error || 'Acceso no permitido en este portal.',
        });
        return;
      }
      if (authRes.servidorCerrado) {
        res.status(403).json({
          ok: false,
          servidorCerrado: true,
          error: authRes.error,
        });
        return;
      }
      if (!authRes.ok || !authRes.usuario) {
        recordFailedLoginAttempt(rateKey);
        res.status(401).json({
          ok: false,
          error: authRes.error || 'Credenciales incorrectas.',
        });
        return;
      }

      if (!enforceModeRole(appMode, authRes.usuario.rol)) {
        res.status(403).json({
          ok: false,
          error: 'Tu tipo de cuenta no corresponde a este portal.',
        });
        return;
      }

      failedLoginBuckets.delete(rateKey);
      const token = issueClassroomToken({
        id: authRes.usuario.id,
        usuario: authRes.usuario.usuario,
        nombre: authRes.usuario.nombre,
        rol: authRes.usuario.rol,
        serverEpoch: authRes.serverEpoch || '',
      });

      setSessionCookie(res, token, req);
      res.json({
        ok: true,
        token,
        serverEpoch: authRes.serverEpoch,
        fechaLimite: authRes.fechaLimite,
        needsPasswordChange: Boolean(authRes.needsPasswordChange),
        usuario: authRes.usuario,
      });
    } catch {
      res.status(500).json({ ok: false, error: 'No se pudo completar el inicio de sesión.' });
    }
  });

  app.post('/api/classroom/logout', (req: Request, res: Response) => {
    clearSessionCookie(res, req);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireClassroomAuth, async (req: Request, res: Response) => {
    try {
      const status = await getServerStatusConfig();
      const needsPasswordChange =
        req.authUser?.rol === 'profesor' ? await isProfessorUsingDefaultPassword() : false;
      const refreshedToken = req.authUser
        ? issueClassroomToken({
            id: req.authUser.id,
            usuario: req.authUser.usuario,
            nombre: req.authUser.nombre,
            rol: req.authUser.rol,
            serverEpoch: status.serverEpoch,
          })
        : undefined;
      if (refreshedToken) {
        setSessionCookie(res, refreshedToken, req);
      }
      res.json({
        ok: true,
        ...(refreshedToken ? { token: refreshedToken } : {}),
        serverEpoch: status.serverEpoch,
        fechaLimite: status.fechaLimite,
        needsPasswordChange,
        usuario: req.authUser,
      });
    } catch {
      res.status(500).json({ ok: false, error: 'No se pudo verificar la sesión.' });
    }
  });

  // ── Professor Server & User Controls (disabled in student mode) ──────────
  if (appMode !== 'student') {
    app.post(
      '/api/server/state',
      requireClassroomAuth,
      requireProfessor,
      async (req: Request, res: Response) => {
        try {
          if (typeof req.body?.activo !== 'boolean') {
            res.status(400).json({ ok: false, error: 'Valor de estado inválido.' });
            return;
          }
          const updated = await setServerActiveConfig(req.body.activo);
          res.json({ ok: true, ...updated });
        } catch {
          res.status(500).json({ ok: false, error: 'No se pudo actualizar el estado del aula.' });
        }
      }
    );

    app.post(
      '/api/server/teacher-button',
      requireClassroomAuth,
      requireProfessor,
      async (req: Request, res: Response) => {
        try {
          if (typeof req.body?.visible !== 'boolean') {
            res.status(400).json({ ok: false, error: 'Valor de visibilidad inválido.' });
            return;
          }
          const visible = await setTeacherButtonVisibleConfig(req.body.visible);
          res.json({ ok: true, botonProfesorVisible: visible });
        } catch {
          res.status(500).json({ ok: false, error: 'No se pudo guardar la visibilidad.' });
        }
      }
    );

    app.get(
      '/api/users',
      requireClassroomAuth,
      requireProfessor,
      async (_req: Request, res: Response) => {
        try {
          const usuarios = await listClassroomAccounts();
          res.json({ ok: true, usuarios });
        } catch {
          res.status(500).json({ ok: false, error: 'No se pudieron cargar las cuentas.' });
        }
      }
    );

    app.post(
      '/api/users/password',
      requireClassroomAuth,
      requireProfessor,
      async (req: Request, res: Response) => {
        try {
          const usuarioObjetivo = String(req.body?.usuarioObjetivo || 'enrique').trim();
          const nuevaClave = String(req.body?.nuevaClave || '').trim();
          if (!nuevaClave) {
            res.status(400).json({ ok: false, error: 'La nueva contraseña no puede estar vacía.' });
            return;
          }
          const result = await updateClassroomAccountPassword(usuarioObjetivo, nuevaClave);
          if (!result.ok) {
            res.status(400).json(result);
            return;
          }
          res.json({ ok: true });
        } catch {
          res.status(500).json({ ok: false, error: 'No se pudo actualizar la contraseña.' });
        }
      }
    );
  }

  // ── Courses, Materials & Tasks ────────────────────────────────────────────
  app.get('/api/courses', requireClassroomAuth, async (_req: Request, res: Response) => {
    try {
      const cursos = await getCoursesList();
      res.json({ ok: true, cursos });
    } catch {
      res.status(500).json({ ok: false, error: 'No se pudieron cargar los cursos.' });
    }
  });

  if (appMode !== 'student') {
    app.post(
      '/api/courses',
      requireClassroomAuth,
      requireProfessor,
      async (req: Request, res: Response) => {
        try {
          const titulo = String(req.body?.titulo || '').trim();
          const descripcion = String(req.body?.descripcion || '').trim();
          if (!titulo) {
            res.status(400).json({ ok: false, error: 'El título del curso es obligatorio.' });
            return;
          }
          const created = await createCourseRecord({
            titulo,
            descripcion,
            profesorId: req.authUser?.id || '1',
          });
          res.status(201).json({ ok: true, id: created.id });
        } catch {
          res.status(500).json({ ok: false, error: 'No se pudo crear el curso.' });
        }
      }
    );
  }

  app.get('/api/courses/:id/details', requireClassroomAuth, async (req: Request, res: Response) => {
    try {
      const details = await getCourseDetailsRecord(String(req.params.id || 'ciberseguridad-ipu'));
      res.json({ ok: true, ...details });
    } catch {
      res.status(500).json({ ok: false, error: 'No se pudo cargar el detalle del curso.' });
    }
  });

  if (appMode !== 'student') {
    app.post(
      '/api/materials',
      requireClassroomAuth,
      requireProfessor,
      async (req: Request, res: Response) => {
        try {
          const cursoId = String(req.body?.cursoId || 'ciberseguridad-ipu').trim();
          const titulo = String(req.body?.titulo || '').trim();
          const tipo = String(req.body?.tipo || 'clase').trim();
          const contenido = String(req.body?.contenido || '');
          if (!titulo || !contenido) {
            res.status(400).json({ ok: false, error: 'Título y contenido son obligatorios.' });
            return;
          }
          const created = await createMaterialRecord({ cursoId, titulo, tipo, contenido });
          res.status(201).json({ ok: true, id: created.id });
        } catch {
          res.status(500).json({ ok: false, error: 'No se pudo publicar el material.' });
        }
      }
    );

    app.post(
      '/api/tasks',
      requireClassroomAuth,
      requireProfessor,
      async (req: Request, res: Response) => {
        try {
          const cursoId = String(req.body?.cursoId || 'ciberseguridad-ipu').trim();
          const titulo = String(req.body?.titulo || '').trim();
          const instrucciones = String(req.body?.instrucciones || '').trim();
          const fechaEntrega = String(req.body?.fechaEntrega || 'Esta semana').trim();
          const puntos = Number(req.body?.puntos) || 100;
          if (!titulo || !instrucciones) {
            res.status(400).json({ ok: false, error: 'Título e instrucciones son obligatorios.' });
            return;
          }
          const created = await createTaskRecord({
            cursoId,
            titulo,
            instrucciones,
            fechaEntrega,
            puntos,
          });
          res.status(201).json({ ok: true, id: created.id });
        } catch {
          res.status(500).json({ ok: false, error: 'No se pudo crear la tarea.' });
        }
      }
    );
  }

  // ── Submissions & Quiz Attempts ───────────────────────────────────────────
  app.get('/api/submissions', requireClassroomAuth, async (req: Request, res: Response) => {
    try {
      const isProfessor = req.authUser?.rol === 'profesor';
      const cursoId = String(req.query.cursoId || 'ciberseguridad-ipu');
      const estudianteNombre =
        typeof req.query.estudianteNombre === 'string' ? req.query.estudianteNombre : undefined;

      if (!isProfessor && estudianteNombre) {
        const groupPrefix = compactGroupNorm(req.authUser?.usuario || '');
        const reqPrefix = compactGroupNorm(estudianteNombre.split('·')[0] || '');
        if (!groupPrefix || !reqPrefix || groupPrefix !== reqPrefix) {
          res.status(403).json({
            ok: false,
            error: 'Solo puedes consultar las entregas de tu propio grupo.',
          });
          return;
        }
      }

      const entregas = await getSubmissionsList({
        cursoId,
        estudianteNombre,
        isProfessor,
      });
      res.json({ ok: true, entregas });
    } catch {
      res.status(500).json({ ok: false, error: 'No se pudieron cargar las entregas.' });
    }
  });

  app.post('/api/submissions', requireClassroomAuth, async (req: Request, res: Response) => {
    try {
      const subRate = checkMutationRateLimit(req, 'submissions', 40);
      if (subRate.limited) {
        res.status(429).json({
          ok: false,
          error: `Demasiadas solicitudes seguidas. Espera ${subRate.retrySeconds} segundos.`,
        });
        return;
      }

      const isProfessor = req.authUser?.rol === 'profesor';
      const cursoId = String(req.body?.cursoId || 'ciberseguridad-ipu').trim();
      const tareaId = String(req.body?.tareaId || '').trim();
      const estudianteNombre = String(req.body?.estudianteNombre || '').trim();
      const grupo = String(req.body?.grupo || req.authUser?.usuario || '').trim();
      const texto = String(req.body?.texto || '');

      if (!tareaId || !estudianteNombre || !texto.trim()) {
        res.status(400).json({ ok: false, error: 'Faltan datos requeridos para la entrega.' });
        return;
      }

      if (!isProfessor) {
        if (tareaId.toLowerCase() === 'foro-evaluacion') {
          res.status(403).json({
            ok: false,
            error: 'La calificación del foro solo puede ser emitida por el profesor.',
          });
          return;
        }
        const authGroup = compactGroupNorm(req.authUser?.usuario || '');
        const bodyGroup = compactGroupNorm(grupo);
        const submitterGroup = compactGroupNorm(estudianteNombre.split('·')[0] || '');
        if (
          !authGroup ||
          (bodyGroup && bodyGroup !== authGroup) ||
          !submitterGroup ||
          submitterGroup !== authGroup
        ) {
          res.status(403).json({
            ok: false,
            error: 'No puedes enviar entregas a nombre de otro grupo.',
          });
          return;
        }
      }

      const saved = await upsertSubmissionRecord({
        cursoId,
        tareaId,
        estudianteId: req.authUser?.id || '1',
        estudianteNombre,
        grupo,
        texto,
      });

      res.json({
        ok: true,
        id: String(saved.id),
        estado: saved.estado,
        puntos: saved.puntos,
        retroalimentacion: saved.retroalimentacion,
      });
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('QUIZ_LOCKED:')) {
        res.status(409).json({
          ok: false,
          locked: true,
          error: err.message.slice('QUIZ_LOCKED:'.length),
        });
        return;
      }
      res.status(500).json({ ok: false, error: 'No se pudo registrar la entrega.' });
    }
  });

  if (appMode !== 'student') {
    app.patch(
      '/api/submissions/:id/grade',
      requireClassroomAuth,
      requireProfessor,
      async (req: Request, res: Response) => {
        try {
          const id = parsePositiveId(req.params.id);
          if (!id) {
            res.status(400).json({ ok: false, error: 'Identificador de entrega inválido.' });
            return;
          }
          const puntos = Number(req.body?.puntos);
          if (Number.isNaN(puntos) || puntos < 0 || puntos > 100) {
            res.status(400).json({ ok: false, error: 'La nota debe estar entre 0 y 100.' });
            return;
          }
          const retroalimentacion = String(req.body?.retroalimentacion || '');
          const rawQuestionScores = req.body?.questionScores;
          let questionScores: Record<string, number> | undefined;
          if (rawQuestionScores && typeof rawQuestionScores === 'object' && !Array.isArray(rawQuestionScores)) {
            const cleaned: Record<string, number> = {};
            Object.entries(rawQuestionScores as Record<string, unknown>).forEach(([k, v]) => {
              const n = Number(v);
              if (Number.isFinite(n)) {
                cleaned[k] = Math.max(0, Math.min(100, Math.round(n)));
              }
            });
            if (Object.keys(cleaned).length > 0) {
              questionScores = cleaned;
            }
          }
          const updated = await gradeSubmissionRecord({
            id,
            puntos,
            retroalimentacion,
            questionScores,
          });
          if (!updated) {
            res.status(404).json({ ok: false, error: 'Entrega no encontrada.' });
            return;
          }
          res.json({
            ok: true,
            submission: {
              id: String(updated.id),
              puntos: updated.puntos,
              retroalimentacion: updated.retroalimentacion,
              autoEvaluada: Boolean(updated.autoEvaluada),
              texto: updated.texto,
            },
          });
        } catch {
          res.status(500).json({ ok: false, error: 'No se pudo guardar la calificación.' });
        }
      }
    );

    app.post(
      '/api/forum/grade',
      requireClassroomAuth,
      requireProfessor,
      async (req: Request, res: Response) => {
        try {
          const grupo = String(req.body?.grupo || '').trim();
          const equipo = String(req.body?.equipo || '').trim();
          const puntos = Number(req.body?.puntos);
          const retroalimentacion = String(req.body?.retroalimentacion || '');
          const cursoId = String(req.body?.cursoId || 'ciberseguridad-ipu').trim();
          const postsCount = Number(req.body?.postsCount) || 0;

          if (!grupo || !equipo) {
            res.status(400).json({ ok: false, error: 'Grupo y equipo son obligatorios.' });
            return;
          }
          if (Number.isNaN(puntos) || puntos < 0 || puntos > 100) {
            res.status(400).json({ ok: false, error: 'La nota del foro debe estar entre 0 y 100.' });
            return;
          }

          const rawCriterios = req.body?.criterios;
          const criterios =
            rawCriterios && typeof rawCriterios === 'object'
              ? {
                  participacion: Math.max(0, Math.min(25, Number((rawCriterios as Record<string, unknown>).participacion) || 0)),
                  argumentacion: Math.max(0, Math.min(30, Number((rawCriterios as Record<string, unknown>).argumentacion) || 0)),
                  interaccion: Math.max(0, Math.min(25, Number((rawCriterios as Record<string, unknown>).interaccion) || 0)),
                  ejemplos: Math.max(0, Math.min(20, Number((rawCriterios as Record<string, unknown>).ejemplos) || 0)),
                }
              : undefined;

          const saved = await upsertForumGradeRecord({
            cursoId,
            grupo,
            equipo,
            puntos,
            retroalimentacion,
            criterios,
            postsCount,
          });

          res.json({
            ok: true,
            id: String(saved.id),
            estudiante_nombre: saved.estudianteNombre,
            puntos: saved.puntos,
            retroalimentacion: saved.retroalimentacion,
            texto: saved.texto,
            fecha: saved.fecha,
          });
        } catch {
          res.status(500).json({ ok: false, error: 'No se pudo guardar la evaluación del foro.' });
        }
      }
    );
  }

  // ── Shared Forum ──────────────────────────────────────────────────────────
  app.get('/api/forum', requireClassroomAuth, async (req: Request, res: Response) => {
    try {
      const cursoId = String(req.query?.cursoId || 'ciberseguridad-ipu').trim();
      const foro = await getForumPostsListRecord(cursoId);
      res.json({ ok: true, foro });
    } catch {
      res.status(500).json({ ok: false, error: 'No se pudieron consultar los mensajes del foro.' });
    }
  });

  app.post('/api/forum', requireClassroomAuth, async (req: Request, res: Response) => {
    try {
      const forumRate = checkMutationRateLimit(req, 'forum', 15);
      if (forumRate.limited) {
        res.status(429).json({
          ok: false,
          error: `Publicaciones demasiado rápidas en el foro. Espera ${forumRate.retrySeconds} segundos.`,
        });
        return;
      }

      const cursoId = String(req.body?.cursoId || 'ciberseguridad-ipu').trim();
      const rawAutor = String(req.body?.autor || req.authUser?.nombre || '')
        .replace(/[\r\n]+/g, ' ')
        .trim()
        .slice(0, 140);
      const mensaje = String(req.body?.mensaje || '').trim();
      const titulo = String(req.body?.titulo || '')
        .replace(/[\r\n]+/g, ' ')
        .trim()
        .slice(0, 140);
      const estado = String(req.body?.estado || 'debate').trim() as ForumPostEstado;
      if (!rawAutor || !mensaje) {
        res.status(400).json({ ok: false, error: 'El comentario del foro no puede estar vacío.' });
        return;
      }

      const rol = req.authUser?.rol === 'profesor' ? 'profesor' : 'estudiante';

      let safeAutor = rawAutor;
      if (rol !== 'profesor') {
        const authGroup = (req.authUser?.usuario || '').trim();
        const normAutor = compactGroupNorm(rawAutor);
        const normGroup = compactGroupNorm(authGroup);
        const rawTeamMatch =
          rawAutor.match(/Equipo\s*([1-8])/i) ||
          String(req.body?.equipo || '').match(/Equipo\s*([1-8])/i);
        const teamLabel = rawTeamMatch ? `Equipo ${rawTeamMatch[1]}` : '';
        const triesToImpersonate =
          normAutor.includes('profesor') ||
          normAutor.includes('docente') ||
          normAutor.includes('eduardosanam');
        if (triesToImpersonate || (normGroup && !normAutor.includes(normGroup))) {
          const baseName = (req.authUser?.nombre || 'Estudiante').replace(/\s*\([^)]*\)$/, '').trim();
          safeAutor = teamLabel
            ? `${baseName} (${authGroup} · ${teamLabel})`
            : `${baseName} (${authGroup})`;
        } else if (teamLabel && !/Equipo\s*[1-8]/i.test(safeAutor)) {
          safeAutor = `${safeAutor} · ${teamLabel}`.slice(0, 140);
        }
      }

      const originality = await validateForumOriginality({
        cursoId,
        mensaje,
        rol,
        autor: safeAutor,
      });
      if (!originality.ok) {
        res.status(400).json({ ok: false, error: originality.error });
        return;
      }

      const created = await createForumPostRecord({
        cursoId,
        autor: safeAutor,
        rol,
        mensaje,
        titulo,
        estado,
      });

      const createdAtMs = created.createdAt ? new Date(created.createdAt).getTime() : Date.now();
      const emptyReacciones: Record<ForumReactionKey, string[]> = {
        duda: [],
        suspenso: [],
        entendi: [],
        util: [],
      };
      broadcastForumEvent({
        type: 'forum:created',
        post: {
          id: String(created.id),
          curso_id: created.cursoId,
          autor: created.autor,
          rol: created.rol === 'profesor' ? 'profesor' : 'estudiante',
          fecha: created.fecha,
          mensaje: created.mensaje,
          titulo: created.titulo || '',
          estado: (created.estado as ForumPostEstado) || 'debate',
          fijado: Boolean(created.fijado),
          reacciones: emptyReacciones,
          createdAtMs,
        },
      });

      res.status(201).json({
        ok: true,
        id: String(created.id),
        autor: created.autor,
        fecha: created.fecha,
        titulo: created.titulo,
        estado: created.estado,
        fijado: created.fijado,
        createdAtMs,
      });
    } catch (err) {
      console.error('Error in POST /api/forum:', err);
      res.status(500).json({ ok: false, error: 'No se pudo publicar el mensaje en el foro.' });
    }
  });

  app.post('/api/forum/:id/react', requireClassroomAuth, async (req: Request, res: Response) => {
    try {
      const cleanRaw = String(req.params.id || '').replace(/^remote-/, '');
      const id = parsePositiveId(cleanRaw);
      const reaction = String(req.body?.reaction || '').trim() as ForumReactionKey;
      if (!id || !['duda', 'suspenso', 'entendi', 'util'].includes(reaction)) {
        res.status(400).json({ ok: false, error: 'Reacción o identificador inválido.' });
        return;
      }
      const actorBase = String(req.authUser?.usuario || req.authUser?.nombre || 'usuario').trim();
      const teamLabel = String(req.body?.actor || '').trim();
      const actorKey =
        req.authUser?.rol === 'profesor'
          ? `prof:${actorBase}`
          : `${actorBase}${teamLabel ? `:${teamLabel}` : ''}`.slice(0, 80);

      const updated = await toggleForumReactionRecord({
        id,
        reaction,
        actorKey,
      });
      if (!updated.ok) {
        res.status(404).json({ ok: false, error: 'Publicación no encontrada.' });
        return;
      }
      if (updated.reacciones) {
        broadcastForumEvent({
          type: 'forum:reacted',
          id: String(id),
          reacciones: updated.reacciones,
        });
      }
      res.json({ ok: true, reacciones: updated.reacciones });
    } catch {
      res.status(500).json({ ok: false, error: 'No se pudo registrar tu reacción.' });
    }
  });

  if (appMode !== 'student') {
    app.patch(
      '/api/forum/:id/moderate',
      requireClassroomAuth,
      requireProfessor,
      async (req: Request, res: Response) => {
        try {
          const cleanRaw = String(req.params.id || '').replace(/^remote-/, '');
          const id = parsePositiveId(cleanRaw);
          if (!id) {
            res.status(400).json({ ok: false, error: 'Identificador de mensaje inválido.' });
            return;
          }
          const fijado =
            req.body?.fijado !== undefined ? Boolean(req.body.fijado) : undefined;
          const estado =
            req.body?.estado !== undefined
              ? (String(req.body.estado).trim() as ForumPostEstado)
              : undefined;
          const updated = await moderateForumThreadRecord({ id, fijado, estado });
          if (!updated.ok) {
            res.status(404).json({ ok: false, error: 'Publicación no encontrada.' });
            return;
          }
          broadcastForumEvent({
            type: 'forum:moderated',
            id: String(id),
            fijado: Boolean(updated.fijado),
            estado: (updated.estado as ForumPostEstado) || 'debate',
          });
          res.json({ ok: true, fijado: updated.fijado, estado: updated.estado });
        } catch {
          res.status(500).json({ ok: false, error: 'No se pudo moderar el hilo.' });
        }
      }
    );

    app.delete(
      '/api/forum/:id',
      requireClassroomAuth,
      requireProfessor,
      async (req: Request, res: Response) => {
        try {
          const cleanRaw = String(req.params.id || '').replace(/^remote-/, '');
          const id = parsePositiveId(cleanRaw);
          if (!id) {
            res.status(400).json({ ok: false, error: 'Identificador de mensaje inválido.' });
            return;
          }
          const deleted = await deleteForumPostRecord(id);
          if (deleted) {
            broadcastForumEvent({
              type: 'forum:deleted',
              id: String(id),
            });
          }
          res.json({ ok: true, deleted });
        } catch {
          res.status(500).json({ ok: false, error: 'No se pudo eliminar el comentario.' });
        }
      }
    );
  }

  // ── Team Registry & Moderation ────────────────────────────────────────────
  app.post('/api/teams/register', requireClassroomAuth, async (req: Request, res: Response) => {
    try {
      const isProfessor = req.authUser?.rol === 'profesor';
      const grupo = String(req.body?.grupo || req.authUser?.usuario || '').trim();
      const equipo = String(req.body?.equipo || '').trim();
      const jefeEquipo = String(req.body?.jefeEquipo || '').trim();
      const integrantes = String(req.body?.integrantes || '').trim();

      if (!grupo || !equipo || !jefeEquipo) {
        res.status(400).json({
          ok: false,
          error: 'Debes indicar grupo, equipo y nombre completo del jefe de equipo.',
        });
        return;
      }

      if (!isProfessor) {
        const authGroup = compactGroupNorm(req.authUser?.usuario || '');
        if (authGroup && compactGroupNorm(grupo) !== authGroup) {
          res.status(403).json({
            ok: false,
            error: 'Solo puedes registrar equipos dentro de tu propio grupo autenticado.',
          });
          return;
        }
      }

      const result = await registerTeamSessionRecord({
        grupo,
        equipo,
        jefeEquipo,
        integrantes,
      });
      if (!result.ok) {
        res.status(result.registroBloqueado ? 409 : 400).json(result);
        return;
      }
      res.json(result);
    } catch {
      res.status(500).json({ ok: false, error: 'No se pudo registrar el equipo.' });
    }
  });

  app.post('/api/teams/resume', requireClassroomAuth, async (req: Request, res: Response) => {
    try {
      const resumeRate = checkMutationRateLimit(req, 'teams_resume', 25);
      if (resumeRate.limited) {
        res.status(429).json({
          ok: false,
          error: `Demasiados intentos seguidos. Espera ${resumeRate.retrySeconds} segundos.`,
        });
        return;
      }

      const isProfessor = req.authUser?.rol === 'profesor';
      const grupo = String(req.body?.grupo || req.authUser?.usuario || '').trim();
      const equipo = String(req.body?.equipo || '').trim();
      const jefeEquipo = String(req.body?.jefeEquipo || '').trim();

      if (!grupo || !equipo || !jefeEquipo) {
        res.status(400).json({
          ok: false,
          error: 'Debes indicar grupo, equipo y nombre del Jefe de Equipo.',
        });
        return;
      }

      if (!isProfessor) {
        const authGroup = compactGroupNorm(req.authUser?.usuario || '');
        if (authGroup && compactGroupNorm(grupo) !== authGroup) {
          res.status(403).json({
            ok: false,
            error: 'Solo puedes reanudar equipos dentro de tu propio grupo autenticado.',
          });
          return;
        }
      }

      const result = await resumeRegisteredTeamSessionRecord({
        grupo,
        equipo,
        jefeEquipo,
      });
      if (!result.ok) {
        const statusCode = result.notRegistered ? 404 : result.registroBloqueado ? 409 : 400;
        res.status(statusCode).json(result);
        return;
      }
      res.json(result);
    } catch {
      res.status(500).json({ ok: false, error: 'No se pudo reanudar la sesión del equipo.' });
    }
  });

  if (appMode !== 'student') {
    app.get(
      '/api/teams',
      requireClassroomAuth,
      requireProfessor,
      async (_req: Request, res: Response) => {
        try {
          const equipos = await getTeamRegistryList();
          res.json({ ok: true, equipos });
        } catch {
          res.status(500).json({ ok: false, error: 'No se pudo obtener el registro de equipos.' });
        }
      }
    );

    app.post(
      '/api/teams/reset',
      requireClassroomAuth,
      requireProfessor,
      async (req: Request, res: Response) => {
        try {
          const grupo = String(req.body?.grupo || '').trim();
          const equipo = String(req.body?.equipo || '').trim();
          const rawMode = String(req.body?.modo || 'justificado').trim();
          const modo: TeamResetMode =
            rawMode === 'injustificado' || rawMode === 'probando' ? rawMode : 'justificado';
          const recordIds = (req.body?.recordIds || undefined) as TeamResetRecordIds | undefined;

          if (!grupo || !equipo) {
            res.status(400).json({ ok: false, error: 'Grupo y equipo son obligatorios.' });
            return;
          }

          const result = await resetTeamProgressRecord({
            grupo,
            equipo,
            modo,
            recordIds,
          });
          broadcastForumEvent({ type: 'forum:refresh' });
          res.json(result);
        } catch {
          res.status(500).json({ ok: false, error: 'No se pudo reiniciar el avance del equipo.' });
        }
      }
    );

    app.post(
      '/api/teams/clear-penalty',
      requireClassroomAuth,
      requireProfessor,
      async (req: Request, res: Response) => {
        try {
          const grupo = String(req.body?.grupo || '').trim();
          const equipo = String(req.body?.equipo || '').trim();
          if (!grupo || !equipo) {
            res.status(400).json({ ok: false, error: 'Grupo y equipo son obligatorios.' });
            return;
          }
          const penalizacionPts = await clearTeamPenaltyRecord(grupo, equipo);
          res.json({ ok: true, penalizacionPts });
        } catch {
          res.status(500).json({ ok: false, error: 'No se pudo retirar la penalización.' });
        }
      }
    );

    app.post(
      '/api/records/clear-all',
      requireClassroomAuth,
      requireProfessor,
      async (_req: Request, res: Response) => {
        try {
          const result = await clearAllRecordsData();
          broadcastForumEvent({ type: 'forum:refresh' });
          res.json(result);
        } catch {
          res.status(500).json({ ok: false, error: 'No se pudieron borrar todos los registros.' });
        }
      }
    );
  }

  // ── Final Projects & Private Teacher Dropbox ──────────────────────────────
  app.get('/api/projects', requireClassroomAuth, async (req: Request, res: Response) => {
    try {
      const isProfessor = req.authUser?.rol === 'profesor';
      const grupo = isProfessor
        ? undefined
        : req.authUser?.usuario ||
          (typeof req.query.grupo === 'string' ? req.query.grupo : undefined);

      const data = await getFinalProjectsList({ isProfessor, grupo });
      res.json({ ok: true, ...data });
    } catch {
      res.status(500).json({ ok: false, error: 'No se pudieron consultar los proyectos finales.' });
    }
  });

  app.post('/api/projects', requireClassroomAuth, async (req: Request, res: Response) => {
    try {
      const projectRate = checkMutationRateLimit(req, 'projects', 10);
      if (projectRate.limited) {
        res.status(429).json({
          ok: false,
          error: `Demasiados intentos de subida seguidos. Espera ${projectRate.retrySeconds} segundos.`,
        });
        return;
      }

      const isProfessor = req.authUser?.rol === 'profesor';
      const grupo = String(req.body?.grupo || req.authUser?.usuario || '').trim();
      const equipo = String(req.body?.equipo || '').trim();
      const integrantes = String(req.body?.integrantes || '').trim();
      const subidoPor = String(req.body?.subidoPor || req.authUser?.nombre || '').trim();
      const comentario = String(req.body?.comentario || '').trim();
      const archivoNombre = String(req.body?.archivoNombre || '').trim();
      const archivoTipo = String(req.body?.archivoTipo || '').trim();
      const archivoTamano = String(req.body?.archivoTamano || '').trim();
      const archivoBase64 = String(req.body?.archivoBase64 || '');
      const evidenciaMoodle =
        typeof req.body?.evidenciaMoodle === 'string'
          ? req.body.evidenciaMoodle
          : JSON.stringify(req.body?.evidenciaMoodle || {});

      if (!grupo || !equipo || !archivoNombre || !archivoBase64) {
        res.status(400).json({ ok: false, error: 'Faltan datos o archivo del proyecto final.' });
        return;
      }

      if (!isProfessor) {
        const authGroup = compactGroupNorm(req.authUser?.usuario || '');
        if (authGroup && compactGroupNorm(grupo) !== authGroup) {
          res.status(403).json({
            ok: false,
            error: 'Solo puedes subir el proyecto final de tu grupo autenticado.',
          });
          return;
        }
      }

      const result = await uploadFinalProjectRecord({
        cursoId: String(req.body?.cursoId || 'ciberseguridad-ipu'),
        grupo,
        equipo,
        integrantes,
        subidoPor,
        comentario,
        archivoNombre,
        archivoTipo,
        archivoTamano,
        archivoBase64,
        evidenciaMoodle,
        isProfessor,
      });

      if (!result.ok) {
        res.status('duplicateBlocked' in result && result.duplicateBlocked ? 409 : 400).json(result);
        return;
      }
      res.status(201).json(result);
    } catch {
      res.status(500).json({ ok: false, error: 'No se pudo guardar el proyecto final.' });
    }
  });

  if (appMode !== 'student') {
    app.get(
      '/api/projects/:id/file',
      requireClassroomAuth,
      requireProfessor,
      async (req: Request, res: Response) => {
        try {
          const id = parsePositiveId(req.params.id);
          if (!id) {
            res.status(400).json({ ok: false, error: 'Identificador de proyecto inválido.' });
            return;
          }
          const fileRow = await getFinalProjectFileById(id);
          if (!fileRow || !fileRow.archivoBase64) {
            res.status(404).json({ ok: false, error: 'Archivo no encontrado.' });
            return;
          }

          const buffer = Buffer.from(fileRow.archivoBase64, 'base64');
          const safeName = sanitizeAsciiFilename(fileRow.archivoNombre);
          const inline = req.query.inline === '1';

          res.setHeader('Content-Type', fileRow.archivoTipo || 'application/octet-stream');
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.setHeader(
            'Content-Disposition',
            `${inline ? 'inline' : 'attachment'}; filename="${safeName}"`
          );
          res.send(buffer);
        } catch {
          res.status(500).json({ ok: false, error: 'No se pudo descargar el archivo.' });
        }
      }
    );

    app.get(
      '/api/projects/:id/base64',
      requireClassroomAuth,
      requireProfessor,
      async (req: Request, res: Response) => {
        try {
          const id = parsePositiveId(req.params.id);
          if (!id) {
            res.status(400).json({ ok: false, error: 'Identificador inválido.' });
            return;
          }
          const fileRow = await getFinalProjectFileById(id);
          if (!fileRow || !fileRow.archivoBase64) {
            res.status(404).json({ ok: false, error: 'Archivo no encontrado.' });
            return;
          }
          res.json({
            ok: true,
            archivoNombre: fileRow.archivoNombre,
            mimeType: fileRow.archivoTipo,
            archivoBase64: fileRow.archivoBase64,
          });
        } catch {
          res.status(500).json({ ok: false, error: 'No se pudo leer el archivo del proyecto.' });
        }
      }
    );

    app.patch(
      '/api/projects/:id/grade',
      requireClassroomAuth,
      requireProfessor,
      async (req: Request, res: Response) => {
        try {
          const id = parsePositiveId(req.params.id);
          if (!id) {
            res.status(400).json({ ok: false, error: 'Identificador inválido.' });
            return;
          }
          const notaTeoria = Number(req.body?.notaTeoria) || 0;
          const notaPractica = Number(req.body?.notaPractica) || 0;
          const claveJson =
            typeof req.body?.claveJson === 'string'
              ? req.body.claveJson
              : JSON.stringify(req.body?.clave || []);
          const retroalimentacion = String(req.body?.retroalimentacion || '');

          const ok = await gradeFinalProjectRecord({
            id,
            notaTeoria,
            notaPractica,
            claveJson,
            retroalimentacion,
          });
          if (!ok) {
            res.status(404).json({ ok: false, error: 'Proyecto no encontrado.' });
            return;
          }
          res.json({ ok: true });
        } catch {
          res.status(500).json({ ok: false, error: 'No se pudo calificar el proyecto.' });
        }
      }
    );

    app.delete(
      '/api/projects/:id',
      requireClassroomAuth,
      requireProfessor,
      async (req: Request, res: Response) => {
        try {
          const id = parsePositiveId(req.params.id);
          if (!id) {
            res.status(400).json({ ok: false, error: 'Identificador inválido.' });
            return;
          }
          const deleted = await deleteFinalProjectRecord(id);
          if (!deleted) {
            res.status(404).json({ ok: false, error: 'Proyecto no encontrado.' });
            return;
          }
          res.json({ ok: true });
        } catch {
          res.status(500).json({ ok: false, error: 'No se pudo eliminar el proyecto.' });
        }
      }
    );

    app.delete(
      '/api/projects',
      requireClassroomAuth,
      requireProfessor,
      async (_req: Request, res: Response) => {
        try {
          await clearAllFinalProjectsRecord();
          res.json({ ok: true });
        } catch {
          res.status(500).json({ ok: false, error: 'No se pudieron limpiar los proyectos.' });
        }
      }
    );

    app.put(
      '/api/upload-config',
      requireClassroomAuth,
      requireProfessor,
      async (req: Request, res: Response) => {
        try {
          const gruposCerrados = Array.isArray(req.body?.gruposCerrados)
            ? req.body.gruposCerrados.map((g: unknown) => String(g))
            : [];
          const cfg: UploadControlConfig = {
            abierta: req.body?.abierta !== false,
            fechaLimite: String(req.body?.fechaLimite || '').trim(),
            maxPorGrupo: Math.max(0, Number(req.body?.maxPorGrupo) || 0),
            gruposCerrados,
          };
          const saved = await saveUploadConfigRecord(cfg);
          res.json({ ok: true, configSubidas: saved });
        } catch {
          res.status(500).json({ ok: false, error: 'No se pudo guardar la configuración.' });
        }
      }
    );
  }

  // Guard against unmatched /api/* routes falling through to SPA HTML
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ ok: false, error: 'Recurso no encontrado.' });
  });

  // ── Vite Dev Middleware / Production Static Serving ───────────────────────
  if (process.env.NODE_ENV !== 'production') {
    // Ensure any lingering Service Worker from an older session unregisters cleanly in dev
    app.get('/sw.js', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.send(
        `self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    self.registration.unregister().then(() => self.clients.matchAll()).then((clients) => {
      clients.forEach((client) => client.navigate(client.url));
    }).catch(() => {})
  );
});`
      );
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use('/assets/aistudio', (_req: Request, res: Response) => {
      res.status(404).end();
    });
    app.use(
      express.static(distPath, {
        setHeaders(res, filePath) {
          const baseName = path.basename(filePath);
          if (baseName === 'sw.js' || baseName === 'registerSW.js' || baseName === 'version.json') {
            res.setHeader(
              'Cache-Control',
              'no-store, no-cache, must-revalidate, proxy-revalidate'
            );
          } else if (baseName === 'index.html' || baseName === 'manifest.webmanifest') {
            res.setHeader('Cache-Control', 'no-cache, must-revalidate');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (req: Request, res: Response) => {
      if (
        req.path.startsWith('/assets/') ||
        /\.(?:js|mjs|css|map|png|jpg|jpeg|svg|ico|webp|woff|woff2|json|webmanifest)$/i.test(
          req.path
        )
      ) {
        res.status(404).end();
        return;
      }
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.setHeader('Cache-Control', 'no-cache, must-revalidate');
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Aplicación no compilada.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Aula Virtual servidor escuchando en http://0.0.0.0:${port}`);
  });
}

void startServer().catch((err) => {
  console.error('Error fatal iniciando el servidor:', err);
  process.exit(1);
});
