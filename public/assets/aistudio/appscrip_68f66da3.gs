/*************************************************
 * AULA VIRTUAL - SERVIDOR (Apps Script)
 * Tu hoja: ya conectada con tu ID
 *************************************************/

const ID_HOJA = '1gJYhxBmV1zI4vF0RkY-Od2L41IUV0oHr4I_BYYlS4Oc';

function doGet(e)  { return responder(e); }
function doPost(e) { return responder(e); }

function responder(e) {
  const p = e.parameter || {};
  let r;
  try {
    switch (p.accion) {
      case 'login':      r = login(p.usuario, p.clave); break;
      case 'getCursos':  r = getCursos(p.usuarioId, p.rol); break;
      case 'crearCurso': r = crearCurso(p); break;
      default:           r = { ok: false, error: 'Accion no valida' };
    }
  } catch (err) {
    r = { ok: false, error: String(err) };
  }
  return ContentService
    .createTextOutput(JSON.stringify(r))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ---------- FUNCIONES ---------- */

function login(usuario, clave) {
  if (!usuario || !clave) return { ok: false, error: 'Faltan credenciales' };
  const u = tabla('usuarios').find(x =>
    String(x.usuario) === String(usuario) && String(x.clave) === String(clave));
  if (!u) return { ok: false, error: 'Usuario o contrasena incorrectos' };
  return { ok: true, usuario: { id: u.id, nombre: u.nombre, rol: u.rol } };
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
  if (!p.titulo) return { ok: false, error: 'El titulo es obligatorio' };
  const id = nuevoId('cursos');
  insertar('cursos', { id: id, titulo: p.titulo, descripcion: p.descripcion || '', profesor_id: p.usuarioId });
  return { ok: true, id: id };
}

/* ---------- CONFIGURACION INICIAL (ejecutar UNA vez) ---------- */

function configurarInicial() {
  const pestanas = {
    usuarios:   ['id', 'nombre', 'usuario', 'clave', 'rol'],
    cursos:     ['id', 'titulo', 'descripcion', 'profesor_id'],
    matriculas: ['id', 'estudiante_id', 'curso_id'],
    materiales: ['id', 'curso_id', 'titulo', 'tipo', 'contenido'],
    tareas:     ['id', 'curso_id', 'titulo', 'instrucciones', 'fecha_entrega', 'puntos'],
    entregas:   ['id', 'tarea_id', 'estudiante_id', 'texto', 'fecha', 'estado'],
    notas:      ['id', 'entrega_id', 'puntos', 'retroalimentacion']
  };
  Object.keys(pestanas).forEach(nombre => {
    let h = ss().getSheetByName(nombre);
    if (!h) h = ss().insertSheet(nombre);
    if (h.getLastRow() === 0) h.appendRow(pestanas[nombre]);
  });

  if (tabla('usuarios').length === 0) {
    insertar('usuarios',   { id: 1, nombre: 'Profesor Demo',  usuario: 'profesor',    clave: '1234', rol: 'profesor' });
    insertar('usuarios',   { id: 2, nombre: 'Estudiante Uno', usuario: 'estudiante1', clave: '1234', rol: 'estudiante' });
    insertar('usuarios',   { id: 3, nombre: 'Estudiante Dos', usuario: 'estudiante2', clave: '1234', rol: 'estudiante' });
    insertar('cursos',     { id: 1, titulo: 'Matematicas 12 grado', descripcion: 'Curso demostrativo', profesor_id: 1 });
    insertar('matriculas', { id: 1, estudiante_id: 2, curso_id: 1 });
    insertar('matriculas', { id: 2, estudiante_id: 3, curso_id: 1 });
  }
  return 'Configuracion lista';
}

/* ---------- AYUDANTES ---------- */

function ss() { return SpreadsheetApp.openById(ID_HOJA); }

function tabla(nombre) {
  const h = ss().getSheetByName(nombre);
  if (!h) throw new Error('No existe la pestana: ' + nombre);
  const valores = h.getDataRange().getValues();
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
}
