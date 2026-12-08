import {
  boolean,
  doublePrecision,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  rol: text('rol').notNull().default('estudiante'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const classroomAccounts = pgTable('classroom_accounts', {
  id: serial('id').primaryKey(),
  usuario: text('usuario').notNull().unique(),
  nombre: text('nombre').notNull(),
  rol: text('rol').notNull(),
  passwordHash: text('password_hash').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const appSettings = pgTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const courses = pgTable('courses', {
  id: serial('id').primaryKey(),
  titulo: text('titulo').notNull(),
  descripcion: text('descripcion').notNull().default(''),
  profesorId: text('profesor_id').notNull().default('1'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const materials = pgTable('materials', {
  id: serial('id').primaryKey(),
  cursoId: text('curso_id').notNull(),
  titulo: text('titulo').notNull(),
  tipo: text('tipo').notNull(),
  contenido: text('contenido').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const tasks = pgTable('tasks', {
  id: serial('id').primaryKey(),
  cursoId: text('curso_id').notNull(),
  titulo: text('titulo').notNull(),
  instrucciones: text('instrucciones').notNull(),
  fechaEntrega: text('fecha_entrega').notNull().default('Esta semana'),
  puntos: integer('puntos').notNull().default(100),
  createdAt: timestamp('created_at').defaultNow(),
});

export const teamRegistry = pgTable('team_registry', {
  id: serial('id').primaryKey(),
  grupo: text('grupo').notNull(),
  equipo: text('equipo').notNull(),
  jefeEquipo: text('jefe_equipo').notNull().default(''),
  integrantes: text('integrantes').notNull().default(''),
  totalIntegrantes: integer('total_integrantes').notNull().default(0),
  fechaRegistro: text('fecha_registro').notNull(),
  fechaLimite: text('fecha_limite').notNull().default('Fin del período académico'),
  ultimoAcceso: text('ultimo_acceso').notNull(),
  reinicios: integer('reinicios').notNull().default(0),
  penalizacionPts: integer('penalizacion_pts').notNull().default(0),
  ultimoMotivoReinicio: text('ultimo_motivo_reinicio').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow(),
});

export const submissions = pgTable('submissions', {
  id: serial('id').primaryKey(),
  cursoId: text('curso_id').notNull().default('ciberseguridad-ipu'),
  tareaId: text('tarea_id').notNull(),
  estudianteId: text('estudiante_id').notNull().default('1'),
  estudianteNombre: text('estudiante_nombre').notNull(),
  grupo: text('grupo').notNull().default(''),
  texto: text('texto').notNull(),
  fecha: text('fecha').notNull(),
  estado: text('estado').notNull().default('Enviado para calificar'),
  puntos: integer('puntos'),
  retroalimentacion: text('retroalimentacion').notNull().default(''),
  autoEvaluada: boolean('auto_evaluada').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow(),
});

export const forumPosts = pgTable('forum_posts', {
  id: serial('id').primaryKey(),
  cursoId: text('curso_id').notNull().default('ciberseguridad-ipu'),
  autor: text('autor').notNull(),
  rol: text('rol').notNull().default('estudiante'),
  fecha: text('fecha').notNull(),
  mensaje: text('mensaje').notNull(),
  titulo: text('titulo').notNull().default(''),
  estado: text('estado').notNull().default('debate'),
  fijado: boolean('fijado').notNull().default(false),
  reaccionesJson: text('reacciones_json').notNull().default('{}'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const finalProjects = pgTable('final_projects', {
  id: serial('id').primaryKey(),
  cursoId: text('curso_id').notNull().default('ciberseguridad-ipu'),
  grupo: text('grupo').notNull(),
  equipo: text('equipo').notNull(),
  integrantes: text('integrantes').notNull(),
  subidoPor: text('subido_por').notNull().default(''),
  comentario: text('comentario').notNull().default(''),
  archivoNombre: text('archivo_nombre').notNull(),
  archivoTipo: text('archivo_tipo').notNull(),
  archivoTamano: text('archivo_tamano').notNull(),
  archivoBase64: text('archivo_base64').notNull(),
  archivoSha256: text('archivo_sha256').notNull().default(''),
  fingerprintJson: text('fingerprint_json').notNull().default(''),
  evidenciaMoodle: text('evidencia_moodle').notNull().default('{}'),
  fecha: text('fecha').notNull(),
  estado: text('estado').notNull().default('Enviado para calificar'),
  notaTeoria: doublePrecision('nota_teoria'),
  notaPractica: doublePrecision('nota_practica'),
  notaTotal: doublePrecision('nota_total'),
  claveJson: text('clave_json').notNull().default('[]'),
  retroalimentacion: text('retroalimentacion').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow(),
});
