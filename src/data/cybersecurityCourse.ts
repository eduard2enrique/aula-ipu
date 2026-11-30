import type { Course, ForumPost, Participant, Submission } from '../types/moodle';

export const APP_VERSION = 'v1.4';
export const INSTITUTION_NAME = 'IPU Antonio López Fernández';
export const PROFESSOR_NAME = 'Prof. Eduardo Sanamé Durán';
export const DEFAULT_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbw8ncl503ru4RIuIfXw6j3EHyoAmW7G4lbzgsGEbzPec1WRW61TtxhfH_HbC1mzkV0YQQ/exec';

export const STUDENT_GROUPS = ['12mo 1', '12mo 2', '12mo 3', '12mo 4'] as const;

export const GROUP_DEFAULT_PASSWORDS: Record<string, string> = {
  '12mo 1': 'ipu121',
  '12mo 2': 'ipu122',
  '12mo 3': 'ipu123',
  '12mo 4': 'ipu124',
};

export const CYBERSECURITY_COURSE: Course = {
  id: 'ciberseguridad-ipu',
  titulo: 'Ciberseguridad',
  descripcion:
    'Curso introductorio de seguridad informática para estudiantes del IPU Antonio López Fernández. Aprende a proteger tus cuentas, identificar engaños digitales y navegar con criterio seguro.',
  profesor: PROFESSOR_NAME,
  profesor_id: 1,
  codigo: 'CIB-101',
  categoria: 'Informática y Tecnología',
  origen: 'local',
  clases: [
    {
      id: 'clase-1',
      numero: 1,
      titulo: 'Clase 1: Fundamentos de Ciberseguridad y Amenazas Digitales',
      resumen:
        'Comprende la Tríada CIA (Confidencialidad, Integridad y Disponibilidad) y reconoce los tipos de software malicioso más frecuentes en teléfonos y computadoras.',
      duracion: '25 min',
      contenido: [
        {
          subtitulo: '1. ¿Qué es la Ciberseguridad y por qué importa?',
          texto:
            'La ciberseguridad es el conjunto de prácticas, herramientas y hábitos que protegen nuestros dispositivos, cuentas personales y la información del centro escolar frente a accesos no autorizados o daños.',
          puntosClave: [
            'Confidencialidad: Solo las personas autorizadas pueden ver tus datos (ej. tu contraseña o tus mensajes privados).',
            'Integridad: Garantiza que la información no sea alterada sin permiso (ej. tus calificaciones en el aula virtual).',
            'Disponibilidad: Asegura que los recursos y clases estén accesibles cuando los necesites.',
          ],
        },
        {
          subtitulo: '2. Amenazas más comunes en el entorno estudiantil',
          texto:
            'En los teléfonos móviles y computadoras escolares, la mayoría de los incidentes no ocurren por "hackers de película", sino por descuidos cotidianos al instalar aplicaciones o abrir enlaces desconocidos.',
          puntosClave: [
            'Malware y Troyanos: Programas que se disfrazan de juegos o utilidades gratuitas para robar datos.',
            'Ransomware: Secuestra tus archivos o bloquea el equipo pidiendo un pago para liberarlos.',
            'Ingeniería Social: Técnicas psicológicas para engañarte y lograr que entregues tu clave por voluntad propia.',
          ],
        },
      ],
      quiz: [
        {
          id: 'q1-1',
          pregunta: '¿Qué principio de la Tríada CIA garantiza que solo tú puedas leer tus mensajes privados?',
          opciones: ['Disponibilidad', 'Confidencialidad', 'Velocidad de red', 'Compatibilidad'],
          correcta: 1,
          explicacion:
            'La Confidencialidad protege los datos para que únicamente usuarios autorizados puedan acceder a ellos.',
        },
        {
          id: 'q1-2',
          pregunta: 'Si un compañero modifica sin permiso una nota en un archivo compartido, ¿qué principio se vulneró?',
          opciones: ['Integridad', 'Disponibilidad', 'Cifrado', 'Respaldo'],
          correcta: 0,
          explicacion:
            'La Integridad asegura que la información se mantenga exacta y sin alteraciones no autorizadas.',
        },
        {
          id: 'q1-3',
          pregunta: '¿Cómo se llama el engaño que manipula psicológicamente a una persona para que revele su contraseña?',
          opciones: ['Firewall', 'Ingeniería Social', 'Copia de seguridad', 'Actualización'],
          correcta: 1,
          explicacion:
            'La Ingeniería Social explota la confianza o urgencia humana en lugar de una falla técnica.',
        },
        {
          id: 'q1-4',
          pregunta: 'Un archivo APK descargado de un enlace desconocido promete saldo gratis, pero roba tus contactos. Es un ejemplo de:',
          opciones: ['Antivirus', 'Troyano / Malware', 'Certificado SSL', 'Autenticación 2FA'],
          correcta: 1,
          explicacion:
            'Un troyano aparenta ser una aplicación útil o atractiva mientras ejecuta acciones ocultas maliciosas.',
        },
      ],
    },
    {
      id: 'clase-2',
      numero: 2,
      titulo: 'Clase 2: Contraseñas Seguras, Phishing y Protección en Redes',
      resumen:
        'Aprende a construir claves resistentes, activar la verificación en dos pasos y detectar mensajes falsos en WhatsApp, SMS o correo electrónico.',
      duracion: '30 min',
      tieneLaboratorio: true,
      contenido: [
        {
          subtitulo: '1. Anatomía de una contraseña robusta',
          texto:
            'Usar fechas de nacimiento, tu nombre o "123456" permite que un programa automatizado adivine tu cuenta en menos de un segundo. La longitud y variedad de caracteres multiplican el esfuerzo necesario para descifrarla.',
          puntosClave: [
            'Usa al menos 12 caracteres combinando mayúsculas, minúsculas, números y símbolos.',
            'Nunca reutilices la misma contraseña en el Aula Virtual, tu correo y tus redes sociales.',
            'Prefiere frases clave memorables (ej. "Cafe!Caliente#IPU2026") en lugar de palabras cortas.',
          ],
        },
        {
          subtitulo: '2. Cómo identificar el Phishing antes de hacer clic',
          texto:
            'El phishing imita mensajes de bancos, profesores, plataformas educativas o empresas de telefonía creando urgencia falsa ("Tu cuenta será suspendida hoy") para llevarte a un enlace fraudulento.',
          puntosClave: [
            'Revisa siempre el dominio exacto del enlace antes de escribir tus datos.',
            'Desconfía de mensajes con premios inesperados o amenazas de bloqueo inmediato.',
            'Activa la Verificación en Dos Pasos (2FA) siempre que la aplicación lo permita.',
          ],
        },
      ],
      quiz: [
        {
          id: 'q2-1',
          pregunta: '¿Cuál de estas contraseñas ofrece mayor resistencia frente a un ataque por fuerza bruta?',
          opciones: ['eduardo2008', '12345678', 'Brisa!Norte#49', 'qwertyuiop'],
          correcta: 2,
          explicacion:
            'Brisa!Norte#49 tiene 14 caracteres y mezcla mayúsculas, minúsculas, números y símbolos sin patrones triviales.',
        },
        {
          id: 'q2-2',
          pregunta: 'Recibes un SMS diciendo "Su línea será bloqueada en 2 horas, confirme aquí: bit.ly/3xFake". ¿Qué debes hacer?',
          opciones: [
            'Entrar rápido y poner mi clave para no perder la línea',
            'Reenviar el enlace a mis amigos para avisar',
            'No abrir el enlace, verificar directamente por los canales oficiales y borrar el SMS',
            'Responder con mi nombre completo',
          ],
          correcta: 2,
          explicacion:
            'Los atacantes usan urgencia artificial y enlaces acortados o falsos; siempre se verifica en el sitio o app oficial.',
        },
      ],
    },
  ],
  tareas: [
    {
      id: 'tarea-cib-1',
      curso_id: 'ciberseguridad-ipu',
      titulo: 'Tarea 1: Auditoría básica de seguridad en tu teléfono',
      instrucciones:
        'Describe 3 medidas concretas que puedes aplicar hoy en tu teléfono personal o cuenta de estudios para proteger tu privacidad (por ejemplo: cambiar una clave débil, revisar permisos de apps o activar 2FA). Explica por qué cada medida reduce un riesgo.',
      fecha_entrega: 'Viernes · 23:55',
      puntos: 100,
    },
  ],
};

export const INITIAL_FORUM_POSTS: ForumPost[] = [
  {
    id: 'foro-1',
    curso_id: 'ciberseguridad-ipu',
    autor: PROFESSOR_NAME,
    rol: 'profesor',
    fecha: 'Inicio del curso',
    mensaje:
      '¡Bienvenidos al curso de Ciberseguridad del IPU Antonio López Fernández! Completen las Clases 1 y 2 y respondan aquí: ¿cuál ha sido el mensaje sospechoso o intento de estafa más común que han visto en su teléfono?',
  },
  {
    id: 'foro-2',
    curso_id: 'ciberseguridad-ipu',
    autor: 'Estudiante Uno',
    rol: 'estudiante',
    fecha: 'Hace 2 días',
    mensaje:
      'Profesor, la semana pasada me enviaron un enlace por WhatsApp diciendo que había ganado un premio si reenviaba el mensaje a 5 grupos. No lo abrí porque parecía phishing.',
  },
];

export const INITIAL_SUBMISSIONS: Submission[] = [
  {
    id: 'sub-demo-1',
    tarea_id: 'tarea-cib-1',
    curso_id: 'ciberseguridad-ipu',
    estudiante_id: 2,
    estudiante_nombre: 'Estudiante Uno',
    texto:
      '1) Cambié mi clave de correo a una frase de 14 caracteres. 2) Quité permiso de ubicación a dos juegos que no lo necesitan. 3) Activé bloqueo con PIN de 6 dígitos en pantalla.',
    fecha: 'Ayer · 16:40',
    estado: 'Enviado para calificar',
  },
];

export const INITIAL_PARTICIPANTS: Participant[] = [
  { id: 1, nombre: 'Eduardo Sanamé Durán', usuario: 'profesor', rol: 'profesor', grupo: 'Docente Titular' },
  { id: 2, nombre: 'Estudiante Uno', usuario: 'estudiante1', rol: 'estudiante', grupo: '12mo A' },
  { id: 3, nombre: 'Estudiante Dos', usuario: 'estudiante2', rol: 'estudiante', grupo: '12mo A' },
];

export const UPGRADED_APPS_SCRIPT_CODE = `/*************************************************
 * AULA VIRTUAL - IPU ANTONIO LÓPEZ FERNÁNDEZ
 * Servidor ampliado en Google Apps Script
 * Prof. Eduardo Sanamé Durán
 *************************************************/

const ID_HOJA = '1gJYhxBmV1zI4vF0RkY-Od2L41IUV0oHr4I_BYYlS4Oc';

function doGet(e)  { return responder(e); }
function doPost(e) { return responder(e); }

function responder(e) {
  const p = e.parameter || {};
  let r;
  try {
    switch (p.accion) {
      case 'login':            r = login(p.usuario, p.clave); break;
      case 'getCursos':        r = getCursos(p.usuarioId, p.rol); break;
      case 'crearCurso':       r = crearCurso(p); break;
      case 'getCursoDetalle':  r = getCursoDetalle(p.cursoId); break;
      case 'crearMaterial':    r = crearMaterial(p); break;
      case 'crearTarea':       r = crearTarea(p); break;
      case 'entregarTarea':    r = entregarTarea(p); break;
      case 'getEntregas':      r = getEntregas(p.cursoId); break;
      case 'calificarEntrega': r = calificarEntrega(p); break;
      case 'publicarForo':     r = publicarForo(p); break;
      case 'crearEstudiante':  r = crearEstudiante(p); break;
      case 'cambiarClave':     r = cambiarClave(p); break;
      default:                 r = { ok: false, error: 'Accion no valida' };
    }
  } catch (err) {
    r = { ok: false, error: String(err) };
  }
  return ContentService
    .createTextOutput(JSON.stringify(r))
    .setMimeType(ContentService.MimeType.JSON);
}

function cambiarClave(p) {
  if (p.rol !== 'profesor') return { ok: false, error: 'Solo el profesor puede cambiar su clave' };
  const nueva = String(p.nuevaClave || '').trim();
  if (nueva.length < 6) return { ok: false, error: 'La nueva contraseña debe tener al menos 6 caracteres' };
  const h = ss().getSheetByName('usuarios');
  if (!h) return { ok: false, error: 'No existe la pestana: usuarios' };
  const valores = h.getDataRange().getValues();
  const cab = valores[0];
  const idxRol = cab.indexOf('rol');
  const idxUsuario = cab.indexOf('usuario');
  const idxClave = cab.indexOf('clave');
  for (let i = 1; i < valores.length; i++) {
    if (String(valores[i][idxRol]) === 'profesor' || String(valores[i][idxUsuario]) === 'profesor') {
      h.getRange(i + 1, idxClave + 1).setValue(nueva);
      return { ok: true };
    }
  }
  return { ok: false, error: 'Profesor no encontrado en usuarios' };
}

function login(usuario, clave) {
  if (!usuario || !clave) return { ok: false, error: 'Faltan credenciales' };
  const norm = s => String(s).trim().toLowerCase().split(' ').join('');
  const u = tabla('usuarios').find(x =>
    norm(x.usuario) === norm(usuario) && String(x.clave).trim() === String(clave).trim());
  if (!u) return { ok: false, error: 'Grupo/usuario o contraseña incorrectos' };
  return { ok: true, usuario: { id: u.id, nombre: u.nombre, usuario: u.usuario, rol: u.rol } };
}

function getCursos(usuarioId, rol) {
  let cursos = tabla('cursos');
  if (rol === 'profesor') {
    cursos = cursos.filter(c => String(c.profesor_id) === String(usuarioId));
  } else {
    const ids = tabla('matriculas')
      .filter(m => String(m.estudiante_id) === String(usuarioId))
      .map(m => String(m.curso_id));
    cursos = cursos.filter(c => ids.includes(String(c.id)));
  }
  return { ok: true, cursos: cursos };
}

function crearCurso(p) {
  if (p.rol !== 'profesor') return { ok: false, error: 'Solo el profesor puede crear cursos' };
  if (!p.titulo) return { ok: false, error: 'El título es obligatorio' };
  const id = nuevoId('cursos');
  insertar('cursos', { id: id, titulo: p.titulo, descripcion: p.descripcion || '', profesor_id: p.usuarioId });
  const estudiantes = tabla('usuarios').filter(u => u.rol === 'estudiante');
  estudiantes.forEach(est => {
    insertar('matriculas', { id: nuevoId('matriculas'), estudiante_id: est.id, curso_id: id });
  });
  return { ok: true, id: id };
}

function getCursoDetalle(cursoId) {
  let materiales = tabla('materiales');
  let tareas = tabla('tareas');
  let foro = ss().getSheetByName('foro') ? tabla('foro') : [];
  if (cursoId && String(cursoId) !== 'ciberseguridad-ipu') {
    materiales = materiales.filter(m => String(m.curso_id) === String(cursoId));
    tareas = tareas.filter(t => String(t.curso_id) === String(cursoId));
    foro = foro.filter(f => String(f.curso_id) === String(cursoId));
  }
  return { ok: true, materiales: materiales, tareas: tareas, foro: foro };
}

function crearMaterial(p) {
  if (p.rol !== 'profesor') return { ok: false, error: 'Solo el profesor puede agregar clases' };
  const id = nuevoId('materiales');
  insertar('materiales', { id: id, curso_id: p.cursoId, titulo: p.titulo, tipo: p.tipo || 'clase', contenido: p.contenido || '' });
  return { ok: true, id: id };
}

function crearTarea(p) {
  if (p.rol !== 'profesor') return { ok: false, error: 'Solo el profesor puede crear tareas' };
  const id = nuevoId('tareas');
  insertar('tareas', {
    id: id,
    curso_id: p.cursoId,
    titulo: p.titulo,
    instrucciones: p.instrucciones || '',
    fecha_entrega: p.fechaEntrega || 'Esta semana',
    puntos: Number(p.puntos) || 100
  });
  return { ok: true, id: id };
}

function entregarTarea(p) {
  const id = nuevoId('entregas');
  const etiqueta = p.estudianteNombre ? p.estudianteNombre : ('Estudiante ' + (p.grupo || ''));
  insertar('entregas', {
    id: id,
    tarea_id: p.tareaId || 'tarea-cib-1',
    estudiante_id: p.estudianteId || '',
    texto: '[' + etiqueta + '] ' + (p.texto || ''),
    fecha: new Date().toLocaleString('es-ES'),
    estado: 'Enviado para calificar'
  });
  return { ok: true, id: id };
}

function getEntregas(cursoId) {
  let entregas = tabla('entregas');
  if (cursoId && String(cursoId) !== 'all' && String(cursoId) !== 'ciberseguridad-ipu') {
    const tareas = tabla('tareas').filter(t => String(t.curso_id) === String(cursoId)).map(t => String(t.id));
    if (tareas.length > 0) {
      entregas = entregas.filter(e => tareas.includes(String(e.tarea_id)));
    }
  }
  const notas = tabla('notas');
  const usuarios = tabla('usuarios');
  const resultado = entregas.map(e => {
    const nota = notas.filter(n => String(n.entrega_id) === String(e.id)).pop();
    const est = usuarios.find(u => String(u.id) === String(e.estudiante_id));
    let textoRaw = String(e.texto || '');
    let nombreDetectado = est ? est.nombre : ('Estudiante #' + e.estudiante_id);
    if (textoRaw.indexOf('[') === 0) {
      const cierre = textoRaw.indexOf(']');
      if (cierre > 1) {
        nombreDetectado = textoRaw.substring(1, cierre);
        textoRaw = textoRaw.substring(cierre + 1).trim();
      }
    }
    return {
      id: String(e.id),
      tarea_id: e.tarea_id,
      estudiante_id: e.estudiante_id,
      estudiante_nombre: nombreDetectado,
      texto: textoRaw,
      fecha: e.fecha,
      estado: nota ? 'Calificado' : (e.estado || 'Enviado para calificar'),
      puntos: nota ? Number(nota.puntos) : null,
      retroalimentacion: nota ? String(nota.retroalimentacion || '') : ''
    };
  });
  return { ok: true, entregas: resultado };
}

function calificarEntrega(p) {
  if (p.rol !== 'profesor') return { ok: false, error: 'Solo el profesor puede calificar' };
  const id = nuevoId('notas');
  insertar('notas', {
    id: id,
    entrega_id: p.entregaId,
    puntos: Number(p.puntos) || 0,
    retroalimentacion: p.retroalimentacion || ''
  });
  return { ok: true, id: id };
}

function publicarForo(p) {
  let h = ss().getSheetByName('foro');
  if (!h) {
    h = ss().insertSheet('foro');
    h.appendRow(['id', 'curso_id', 'autor', 'rol', 'fecha', 'mensaje']);
  }
  const id = nuevoId('foro');
  insertar('foro', {
    id: id,
    curso_id: p.cursoId || 'ciberseguridad-ipu',
    autor: p.autor || 'Estudiante',
    rol: p.rol || 'estudiante',
    fecha: new Date().toLocaleString('es-ES'),
    mensaje: p.mensaje || ''
  });
  return { ok: true, id: id };
}

function crearEstudiante(p) {
  if (p.rol !== 'profesor') return { ok: false, error: 'Solo el profesor puede registrar estudiantes' };
  const id = nuevoId('usuarios');
  insertar('usuarios', { id: id, nombre: p.nombre, usuario: p.usuario, clave: p.clave, rol: 'estudiante' });
  if (p.cursoId) {
    insertar('matriculas', { id: nuevoId('matriculas'), estudiante_id: id, curso_id: p.cursoId });
  }
  return { ok: true, id: id };
}

/* EJECUTA ESTA FUNCION UNA SOLA VEZ EN APPS SCRIPT PARA DEJAR TODO LISTO */
function configurarDefinitivoIPU() {
  const pestanas = {
    usuarios:   ['id', 'nombre', 'usuario', 'clave', 'rol'],
    cursos:     ['id', 'titulo', 'descripcion', 'profesor_id'],
    matriculas: ['id', 'estudiante_id', 'curso_id'],
    materiales: ['id', 'curso_id', 'titulo', 'tipo', 'contenido'],
    tareas:     ['id', 'curso_id', 'titulo', 'instrucciones', 'fecha_entrega', 'puntos'],
    entregas:   ['id', 'tarea_id', 'estudiante_id', 'texto', 'fecha', 'estado'],
    notas:      ['id', 'entrega_id', 'puntos', 'retroalimentacion'],
    foro:       ['id', 'curso_id', 'autor', 'rol', 'fecha', 'mensaje']
  };
  Object.keys(pestanas).forEach(nombre => {
    let h = ss().getSheetByName(nombre);
    if (!h) h = ss().insertSheet(nombre);
    if (h.getLastRow() === 0) h.appendRow(pestanas[nombre]);
  });

  const existentes = tabla('usuarios').map(u => String(u.usuario).trim().toLowerCase());
  if (!existentes.includes('profesor')) {
    insertar('usuarios', { id: nuevoId('usuarios'), nombre: 'Eduardo Sanamé Durán', usuario: 'profesor', clave: '1234', rol: 'profesor' });
  }

  let cursoCiber = tabla('cursos').find(c => String(c.titulo).toLowerCase().includes('ciberseguridad'));
  if (!cursoCiber) {
    const cid = nuevoId('cursos');
    insertar('cursos', { id: cid, titulo: 'Ciberseguridad', descripcion: 'IPU Antonio López Fernández · Prof. Eduardo Sanamé Durán', profesor_id: 1 });
    cursoCiber = { id: cid };
  }

  const grupos = [
    { nombre: 'Grupo 12mo 1', usuario: '12mo 1', clave: 'ipu121' },
    { nombre: 'Grupo 12mo 2', usuario: '12mo 2', clave: 'ipu122' },
    { nombre: 'Grupo 12mo 3', usuario: '12mo 3', clave: 'ipu123' },
    { nombre: 'Grupo 12mo 4', usuario: '12mo 4', clave: 'ipu124' }
  ];
  grupos.forEach(g => {
    if (!existentes.includes(g.usuario)) {
      const uid = nuevoId('usuarios');
      insertar('usuarios', { id: uid, nombre: g.nombre, usuario: g.usuario, clave: g.clave, rol: 'estudiante' });
      insertar('matriculas', { id: nuevoId('matriculas'), estudiante_id: uid, curso_id: cursoCiber.id });
    }
  });

  if (tabla('tareas').length === 0) {
    insertar('tareas', {
      id: 'tarea-cib-1',
      curso_id: cursoCiber.id,
      titulo: 'Tarea 1: Auditoría básica de seguridad en tu teléfono',
      instrucciones: 'Describe 3 medidas concretas para proteger tu privacidad.',
      fecha_entrega: 'Viernes 23:55',
      puntos: 100
    });
  }
  return 'Configuracion definitiva IPU lista';
}

function ss() { return SpreadsheetApp.openById(ID_HOJA); }

function tabla(nombre) {
  const h = ss().getSheetByName(nombre);
  if (!h) throw new Error('No existe la pestana: ' + nombre);
  const valores = h.getDataRange().getValues();
  if (valores.length === 0) return [];
  const cabeceras = valores.shift();
  return valores.map(f => {
    const o = {};
    cabeceras.forEach((c, i) => o[c] = f[i]);
    return o;
  });
}

function insertar(nombre, obj) {
  const h = ss().getSheetByName(nombre);
  const cabeceras = h.getRange(1, 1, 1, h.getLastColumn()).getValues()[0];
  h.appendRow(cabeceras.map(c => (obj[c] !== undefined && obj[c] !== null) ? obj[c] : ''));
}

function nuevoId(nombre) {
  const datos = tabla(nombre);
  return datos.length ? Math.max(...datos.map(d => Number(d.id) || 0)) + 1 : 1;
}`;
