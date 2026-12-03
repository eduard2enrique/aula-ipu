import type {
  Course,
  ForumPost,
  MoodleEvidenceSnapshot,
  Participant,
  ProjectRubricCheckItem,
  ProjectRubricCriterion,
  ReferenceAnswerPattern,
  ReferencePatternSection,
  Submission,
} from '../types/moodle';

export const APP_VERSION = 'v1.19';
export const INSTITUTION_NAME = 'IPU Antonio López Fernández';
export const PROFESSOR_NAME = 'Prof. Eduardo Sanamé Durán';
export const DEFAULT_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbw8ncl503ru4RIuIfXw6j3EHyoAmW7G4lbzgsGEbzPec1WRW61TtxhfH_HbC1mzkV0YQQ/exec';

export const GRADE_LEVELS = [
  {
    id: '12mo' as const,
    label: '12mo grado',
    active: true,
    description: 'Grupos 12mo 1 al 12mo 4 habilitados con clases, laboratorio, tareas y proyecto final.',
  },
  {
    id: '11no' as const,
    label: '11no grado',
    active: false,
    description: 'Espacio reservado para incorporar los cursos de 11no grado más adelante.',
  },
  {
    id: '10mo' as const,
    label: '10mo grado',
    active: false,
    description: 'Espacio reservado para incorporar los cursos de 10mo grado más adelante.',
  },
];

export const STUDENT_GROUPS = ['12mo 1', '12mo 2', '12mo 3', '12mo 4'] as const;

export const GROUP_DEFAULT_PASSWORDS: Record<string, string> = {
  '12mo 1': 'ipu121',
  '12mo 2': 'ipu122',
  '12mo 3': 'ipu123',
  '12mo 4': 'ipu124',
};

export const TEAM_MIN_MEMBERS = 4;
export const TEAM_STANDARD_MEMBERS = 5;
export const TEAM_MAX_MEMBERS = 6;

export function normalizeIdentityName(name: string): string {
  return String(name || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export interface ParsedTeamRoster {
  ok: boolean;
  error?: string;
  jefe: string;
  companions: string[];
  allMembers: string[];
  formattedIntegrantes: string;
  totalCount: number;
}

export function parseAndValidateTeamRoster(
  jefeRaw: string,
  integrantesRaw: string
): ParsedTeamRoster {
  const jefeClean = jefeRaw.trim().replace(/\s+/g, ' ');
  const jefeWords = jefeClean.split(' ').filter((w) => w.length >= 2);
  if (jefeClean.length < 5 || jefeWords.length < 2) {
    return {
      ok: false,
      error:
        'Escribe el nombre y apellido completo del Jefe de Equipo (cuenta como el integrante #1).',
      jefe: jefeClean,
      companions: [],
      allMembers: [],
      formattedIntegrantes: '',
      totalCount: 0,
    };
  }

  const rawEntries = integrantesRaw
    .split(/[,;\n]+/)
    .map((s) => s.trim().replace(/\s+/g, ' '))
    .filter(Boolean);

  const seenNorm = new Set<string>([normalizeIdentityName(jefeClean)]);
  const companions: string[] = [];

  for (const entry of rawEntries) {
    const words = entry.split(' ').filter((w) => w.length >= 2);
    if (entry.length < 5 || words.length < 2) {
      return {
        ok: false,
        error: `El nombre "${entry}" está incompleto. Escribe nombre y apellido real de cada integrante separado por coma.`,
        jefe: jefeClean,
        companions,
        allMembers: [jefeClean, ...companions],
        formattedIntegrantes: '',
        totalCount: 1 + companions.length,
      };
    }
    const norm = normalizeIdentityName(entry);
    if (!seenNorm.has(norm)) {
      seenNorm.add(norm);
      companions.push(entry);
    }
  }

  const allMembers = [jefeClean, ...companions];
  const totalCount = allMembers.length;

  if (totalCount < TEAM_MIN_MEMBERS) {
    return {
      ok: false,
      error: `Equipo incompleto (${totalCount} integrante(s)). El Jefe cuenta como #1 y el mínimo permitido es ${TEAM_MIN_MEMBERS} integrantes (escribe al menos 3 compañeros más).`,
      jefe: jefeClean,
      companions,
      allMembers,
      formattedIntegrantes: allMembers.join(', '),
      totalCount,
    };
  }

  if (totalCount > TEAM_MAX_MEMBERS) {
    return {
      ok: false,
      error: `Demasiados integrantes (${totalCount}). Cada equipo lleva ${TEAM_STANDARD_MEMBERS} integrantes, y máximo ${TEAM_MAX_MEMBERS} como excepción si queda alguien sin equipo.`,
      jefe: jefeClean,
      companions,
      allMembers,
      formattedIntegrantes: allMembers.join(', '),
      totalCount,
    };
  }

  return {
    ok: true,
    jefe: jefeClean,
    companions,
    allMembers,
    formattedIntegrantes: allMembers.join(', '),
    totalCount,
  };
}

export function extractMemberSet(jefe: string, integrantes: string): string[] {
  const combined = `${jefe || ''},${integrantes || ''}`
    .split(/[,;\n]+/)
    .map((x) => normalizeIdentityName(x))
    .filter(Boolean);
  return Array.from(new Set(combined)).sort();
}

export function teamRostersMatch(
  jefeA: string,
  integrantesA: string,
  jefeB: string,
  integrantesB: string
): boolean {
  if (normalizeIdentityName(jefeA) !== normalizeIdentityName(jefeB)) {
    return false;
  }
  const setA = extractMemberSet(jefeA, integrantesA);
  const setB = extractMemberSet(jefeB, integrantesB);
  if (setA.length === 0 || setA.length !== setB.length) return false;
  return setA.every((val, idx) => val === setB[idx]);
}

export interface LmsTapCriterion {
  id: string;
  label: string;
  detail: string;
  maxPuntos: number;
}

export const TASK_LMS_CRITERIA: LmsTapCriterion[] = [
  {
    id: 'claridad',
    label: 'Claridad y redacción',
    detail: 'Expresa ideas ordenadas y sin ambigüedades.',
    maxPuntos: 25,
  },
  {
    id: 'dominio',
    label: 'Dominio conceptual',
    detail: 'Aplica correctamente conceptos de ciberseguridad o protocolos.',
    maxPuntos: 30,
  },
  {
    id: 'ejemplos',
    label: 'Ejemplos y aplicación práctica',
    detail: 'Incluye medidas o casos concretos reales.',
    maxPuntos: 25,
  },
  {
    id: 'cumplimiento',
    label: 'Cumplimiento de consigna',
    detail: 'Responde todos los incisos solicitados en la tarea.',
    maxPuntos: 20,
  },
];

export const FINAL_PROJECT_DOC_PARAMS_BASE100: LmsTapCriterion[] = [
  {
    id: 'portada',
    label: '1. Portada obligatoria + estética (-3 pts si es hoja blanca)',
    detail:
      'Escuela (IPU Antonio López Fernández), título, grupo e integrantes son obligatorios; 3 pts evalúan la estética de portada (hoja blanca por defecto = -3 pts).',
    maxPuntos: 10,
  },
  {
    id: 'introduccion',
    label: '2. Introducción coherente',
    detail:
      'Presenta el propósito del proyecto, contextualiza la teleformación y anticipa la estructura del informe.',
    maxPuntos: 10,
  },
  {
    id: 'preg1',
    label: '3. Pregunta 1: Teleformación y Moodle (amplia y correcta)',
    detail:
      'Define plataforma de teleformación y explica qué es Moodle, su enfoque pedagógico y utilidad real (no solo una frase corta).',
    maxPuntos: 13,
  },
  {
    id: 'preg2',
    label: '4. Pregunta 2: Características y métodos interactivos (amplia)',
    detail:
      'Detalla características y explica cómo funciona cada método interactivo (foro, cuestionario, tareas, chat, glosario), no solo nombrarlos.',
    maxPuntos: 14,
  },
  {
    id: 'preg3',
    label: '5. Pregunta 3: Uso en Cuba y brecha digital',
    detail:
      'Argumenta su utilidad en escuelas cubanas, acceso y relación concreta con la reducción de la brecha digital.',
    maxPuntos: 13,
  },
  {
    id: 'preg4',
    label: '6. Pregunta 4: Interacción en Moodle (Quiz, Foro y Tarea)',
    detail:
      'Vale 20 puntos automáticos exclusivos de 6 Quizzes (~1.33 pts c/u = 8 pts), 6 Tareas (~1.33 pts c/u = 8 pts) y Foro (4 pts) en el Aula Virtual (recalificable por el docente).',
    maxPuntos: 20,
  },
  {
    id: 'conclusiones',
    label: '7. Conclusiones y Recomendaciones coherentes',
    detail:
      'Conclusiones derivadas del desarrollo y recomendaciones concretas y viables para el IPU.',
    maxPuntos: 10,
  },
  {
    id: 'anexos',
    label: '8. Anexos propuestos (capturas reales) y Bibliografía',
    detail:
      'Igual peso estructural que Introducción y Conclusiones (10 pts): incluye las capturas reales trabajando en el simulador Moodle y las fuentes consultadas.',
    maxPuntos: 10,
  },
];

export const PROJECT_REFERENCE_PATTERN: ReferencePatternSection[] = [
  {
    id: 'portada',
    titulo: '1. Portada completa y estética (10 pts · -3 pts por hoja blanca)',
    maxPuntos: 10,
    penalizacionEstetica: 3,
    obligatorio: [
      'Nombre de la escuela: IPU Antonio López Fernández',
      'Título claro del proyecto sobre Moodle / Teleformación',
      'Grupo (12mo 1 al 12mo 4) y número de equipo',
      'Nombres y apellidos completos de todos los integrantes',
      'Diseño estético (encabezado, colores, marco, tipografía o imagen institucional; si es hoja blanca simple: -3 pts)',
    ],
    criterioCompleto:
      'Reúne los 4 datos institucionales obligatorios y presenta una portada visualmente cuidada (no hoja en blanco por defecto).',
    alertaSuperficial:
      'Falta algún dato obligatorio (escuela, título, grupo o integrantes) o está entregada en hoja blanca sin estética (-3 pts).',
    ejemploModelo:
      'IPU Antonio López Fernández · Proyecto Final de Informática 12mo Grado: "Moodle como Plataforma de Teleformación y Reducción de la Brecha Digital" · Grupo 12mo 2 · Equipo 3 · Integrantes: ... (con marco/colores o insignia escolar).',
  },
  {
    id: 'introduccion',
    titulo: '2. Introducción coherente (10 pts)',
    maxPuntos: 10,
    obligatorio: [
      'Explica de qué trata el trabajo y su objetivo principal',
      'Contextualiza la educación digital y el simulador del IPU',
      'Redacción fluida, coherente y conectada con el desarrollo',
    ],
    criterioCompleto:
      'Presenta con claridad el propósito del estudio, la importancia de los entornos virtuales y qué se aborda en las preguntas 1–4.',
    alertaSuperficial:
      'Falta la sección de Introducción o se limita a 1–2 líneas genéricas sin explicar el objetivo del proyecto.',
    ejemploModelo:
      '"El presente trabajo analiza el papel de las plataformas de teleformación, en especial Moodle, para fortalecer el aprendizaje en el IPU Antonio López Fernández..."',
  },
  {
    id: 'preg1',
    titulo: '3. Pregunta 1: Teleformación y Moodle (13 pts)',
    maxPuntos: 13,
    obligatorio: [
      'Concepto claro de plataforma de teleformación (LMS / entorno virtual)',
      'Qué es Moodle (código abierto, constructivismo social, gestión de cursos)',
      'Para qué sirve y qué ventajas aporta al docente y al estudiante',
    ],
    criterioCompleto:
      'Explica con amplitud qué es una plataforma de teleformación, define Moodle con rigor técnico-pedagógico y ejemplifica su utilidad.',
    alertaSuperficial:
      'Respuesta telegráfica tipo "Moodle es una plataforma educativa para dar clases online y ya", sin desarrollar conceptos ni funciones.',
    ejemploModelo:
      'Define teleformación como sistema web para gestionar contenidos, comunicación y evaluación; explica Moodle como LMS modular de software libre orientado al aprendizaje colaborativo.',
  },
  {
    id: 'preg2',
    titulo: '4. Pregunta 2: Características y métodos interactivos (14 pts)',
    maxPuntos: 14,
    obligatorio: [
      'Características principales (modularidad, accesibilidad, seguimiento, roles, seguridad)',
      'Métodos interactivos explicados: foro, cuestionarios/quiz, tareas, chat, glosario o laboratorio',
      'Cómo interactúan profesor y estudiante mediante esas herramientas',
    ],
    criterioCompleto:
      'Describe múltiples características de Moodle y explica qué aporta cada método interactivo al aprendizaje activo.',
    alertaSuperficial:
      'Solo enumera palabras sueltas ("tiene foro, quiz, tareas y chat") sin explicar cómo funcionan ni su valor pedagógico.',
    ejemploModelo:
      'Explica que el Foro fomenta el debate asincrónico entre estudiantes, el Quiz brinda retroalimentación inmediata, las Tareas permiten entrega y recalificación docente, etc.',
  },
  {
    id: 'preg3',
    titulo: '5. Pregunta 3: Uso en Cuba y brecha digital (13 pts)',
    maxPuntos: 13,
    obligatorio: [
      'Situación e importancia del uso educativo en Cuba (universidades, preuniversitarios, redes nacionales)',
      'Concepto de brecha digital (acceso, conectividad, equipamiento, habilidades digitales)',
      'Cómo plataformas ligeras o Moodle ayudan a reducir esa brecha',
    ],
    criterioCompleto:
      'Vincula de forma argumentada la realidad tecnológica cubana (datos móviles, red nacional, recursos escolares) con la brecha digital y el acceso equitativo.',
    alertaSuperficial:
      'Menciona Cuba o internet de pasada sin definir la brecha digital ni argumentar soluciones o desafíos reales.',
    ejemploModelo:
      'Analiza el acceso desde teléfonos o laboratorios escolares, el ahorro de datos frente a plataformas pesadas y el desarrollo de competencias digitales en 12mo grado.',
  },
  {
    id: 'preg4',
    titulo: '6. Pregunta 4: Interacción real en Moodle — Quiz, Foro y Tarea (20 pts)',
    maxPuntos: 20,
    obligatorio: [
      'Quizzes 1–6 completados (~1.33 pts c/u = hasta 8 pts; fallar en intento 1 resta 1 pt y reintento recupera máx. 0.5 pt)',
      'Tareas 1–6 entregadas y evaluadas (~1.33 pts c/u = hasta 8 pts; autoevaluadas por la app y recalificables por el profesor)',
      'Participación activa del equipo en el Foro de debate (hasta 4 pts)',
    ],
    criterioCompleto:
      'Los 20 puntos salen directamente de la interacción del equipo en 6 Quizzes (8), 6 Tareas (8) y Foro (4), recalificable por el profesor.',
    alertaSuperficial:
      'Falta completar quizzes, entregar tareas o participar en el foro dentro del Aula Virtual.',
    ejemploModelo:
      'Resume su experiencia participando en los 6 quizzes, 6 tareas y foro del curso, respaldada por la nota acumulada de 20 puntos en Moodle.',
  },
  {
    id: 'conclusiones',
    titulo: '7. Conclusiones y Recomendaciones coherentes (10 pts)',
    maxPuntos: 10,
    obligatorio: [
      'Conclusiones coherentes con los puntos tratados en el desarrollo',
      'Recomendaciones prácticas dirigidas al IPU / estudiantes / uso responsable',
      'Redacción ordenada y sin contradicciones',
    ],
    criterioCompleto:
      'Sintetiza aprendizajes reales sobre teleformación/ciberseguridad y propone mejoras concretas y aplicables en la escuela.',
    alertaSuperficial:
      'Falta una de las dos secciones (Conclusiones o Recomendaciones) o son frases aisladas sin relación con el contenido.',
    ejemploModelo:
      'Concluye el valor de Moodle en la preparación preuniversitaria y recomienda optimizar materiales ligeros, contraseñas seguras y estudio sistemático.',
  },
  {
    id: 'anexos',
    titulo: '8. Anexos propuestos y Bibliografía (10 pts)',
    maxPuntos: 10,
    obligatorio: [
      'Capturas de pantalla reales del equipo dentro de la app (Quizzes con nota, Foro, Tareas evaluadas)',
      'Organización con pies descriptivos en el apartado de Anexos',
      'Referencias bibliográficas o fuentes consultadas',
    ],
    criterioCompleto:
      'Vale 10 puntos igual que Introducción y Conclusiones: incluye múltiples capturas reales incrustadas y bibliografía bien citada.',
    alertaSuperficial:
      'Sin imágenes de evidencia pegadas en Anexos, menos de 2 capturas o sin apartado de Bibliografía.',
    ejemploModelo:
      'Anexo 1: Captura de Quizzes completados · Anexo 2: Captura del Foro y Tareas evaluadas · Bibliografía: Documentación oficial de Moodle, materiales del curso IPU.',
  },
];

export const PREGUNTA4_QUIZ_TOTAL = 6;
export const PREGUNTA4_TASK_TOTAL = 6;
export const PREGUNTA4_QUIZ_UNIT_PTS = 8 / 6; // 6 * 1.333... = 8.0 pts
export const PREGUNTA4_TASK_UNIT_PTS = 8 / 6; // 6 * 1.333... = 8.0 pts
export const PREGUNTA4_FORUM_MAX_PTS = 4; // 4.0 pts

export function calculatePregunta4Base20(ev: MoodleEvidenceSnapshot): number {
  if (typeof ev.notaPregunta4Base20 === 'number' && !Number.isNaN(ev.notaPregunta4Base20)) {
    return Math.max(0, Math.min(20, Math.round(ev.notaPregunta4Base20 * 10) / 10));
  }
  const totalQuizzesRef = Math.max(PREGUNTA4_QUIZ_TOTAL, ev.totalClases || PREGUNTA4_QUIZ_TOTAL);
  const completedQuizzesRatio = Math.min(1, ev.cuestionariosHechos / totalQuizzesRef);
  const quizPerformance = (ev.promedioCuestionarios ?? 0) / 100;
  // Cada quiz vale ~1.33 pts (8 pts total con 6 quizzes al 100%)
  const quizPts = completedQuizzesRatio * quizPerformance * 8;

  const completedTasksRatio = Math.min(1, ev.tareasEntregadas / PREGUNTA4_TASK_TOTAL);
  // Cada tarea vale ~1.33 pts (8 pts total con 6 tareas al 100%)
  const taskPts =
    ev.promedioTareas !== undefined && ev.promedioTareas !== null
      ? completedTasksRatio * (ev.promedioTareas / 100) * 8
      : completedTasksRatio * 4;

  const foroPts = ev.mensajesForo >= 2 ? 4 : ev.mensajesForo >= 1 ? 2.5 : 0;
  const penalty = Math.max(0, Number(ev.penalizacionReiniciosPts) || 0);

  return Math.max(
    0,
    Math.min(20, Math.round((quizPts + taskPts + foroPts - penalty) * 10) / 10)
  );
}

const TASK_SPECIFIC_KEYWORDS: Record<string, string[]> = {
  'tarea-cib-1': ['permiso', 'clave', 'contrase', '2fa', 'privacidad', 'apk', 'riesgo', 'bloqueo'],
  'tarea-cib-2': ['phishing', 'urgencia', 'enlace', 'sms', 'whatsapp', 'correo', 'ingenieria social', 'estafa'],
  'tarea-cib-3': ['https', 'tls', 'cifr', 'dns', 'ip', 'ssh', 'sftp', 'ftp', 'telnet'],
  'tarea-cib-4': ['2fa', 'doble', 'codigo', 'frase', 'gestor', 'caracter', 'cuenta', 'clave'],
  'tarea-cib-5': ['3-2-1', 'copia', 'respaldo', 'nube', 'desconect', 'incidente', 'sesion', 'cambiar'],
  'tarea-cib-6': ['privacidad', 'huella', 'perfil', 'doxing', 'ciberacoso', 'geolocaliz', 'redes', 'oversharing', 'sharenting', '2fa'],
};

const GENERAL_TECH_KEYWORDS = [
  'cifr',
  'clave',
  'contrase',
  'https',
  'tls',
  'protocolo',
  'phishing',
  '2fa',
  'dns',
  'ssh',
  'sftp',
  'moodle',
  'permiso',
  'segur',
  'privacidad',
  'respaldo',
  'riesgo',
  'brecha',
  'red',
  'huella',
  'redes',
  'perfil',
  'acoso',
];

export const TASK_REFERENCE_PATTERNS: Record<string, ReferenceAnswerPattern[]> = {
  'tarea-cib-1': [
    {
      id: 'pat-1a',
      enfoque: 'Revisión de permisos, bloqueo y tienda oficial',
      conceptosClave: [
        ['permiso', 'acceso', 'camara', 'ubicacion', 'microfono', 'contactos'],
        ['bloqueo', 'pin', 'huella', 'clave', 'contrasena', 'patron'],
        ['tienda oficial', 'play store', 'apk', 'desconocid', 'verificar'],
        ['2fa', 'verificacion', 'doble', 'whatsapp', 'correo'],
      ],
      respuestaModelo:
        'Para proteger el teléfono reviso los permisos de las apps en Ajustes y revoco acceso a cámara o ubicación innecesaria. Configuro bloqueo de pantalla fuerte con PIN largo o huella, instalo solo desde la tienda oficial evitando archivos APK desconocidos y activo verificación en dos pasos en correo y WhatsApp.',
    },
    {
      id: 'pat-1b',
      enfoque: 'Cifrado, actualizaciones y resguardo del correo principal',
      conceptosClave: [
        ['actualiz', 'parche', 'sistema', 'android', 'ios'],
        ['correo', 'cuenta principal', 'recuperacion', 'sesion'],
        ['respaldo', 'copia', 'nube', 'fotos', 'datos'],
        ['permiso', 'riesgo', 'app', 'instalar'],
      ],
      respuestaModelo:
        'Mantengo actualizado el sistema operativo para corregir vulnerabilidades, protejo la cuenta de correo principal que controla el teléfono con contraseña única y segundo factor, reviso permisos excesivos de apps y realizo copias de seguridad periódicas por si el equipo se pierde.',
    },
  ],
  'tarea-cib-2': [
    {
      id: 'pat-2a',
      enfoque: 'Análisis de señales de phishing y verificación independiente',
      conceptosClave: [
        ['urgencia', 'premio', 'bloqueo', 'miedo', 'amenaza', 'ingenieria social'],
        ['enlace', 'dominio', 'url', 'falso', 'remitente', 'http'],
        ['no abrir', 'no pulsar', 'verificar', 'canal oficial', 'llamar'],
        ['contrasena', 'codigo', 'sms', 'whatsapp', 'banco', 'datos'],
      ],
      respuestaModelo:
        'El mensaje usa urgencia artificial e ingeniería social para que entregue datos o pulse un enlace falso con dominio alterado. No hago clic ni comparto códigos SMS; verifico directamente entrando al sitio o teléfono oficial y reporto o bloqueo al remitente sospechoso.',
    },
    {
      id: 'pat-2b',
      enfoque: 'Respuesta ante intento de suplantación por WhatsApp o SMS',
      conceptosClave: [
        ['suplantacion', 'phishing', 'smishing', 'estafa', 'engano'],
        ['codigo', 'otp', 'pin', 'seis digitos', 'credencial'],
        ['confirmar', 'contacto', 'llamada', 'oficial'],
        ['bloquear', 'reportar', 'alertar', 'grupo'],
      ],
      respuestaModelo:
        'Es un intento de suplantación o smishing buscando robar códigos de verificación o credenciales. Nunca reenvío códigos de seis dígitos aunque parezca un conocido; confirmo por llamada directa o canal oficial, bloqueo el número y aviso al grupo para evitar víctimas.',
    },
  ],
  'tarea-cib-3': [
    {
      id: 'pat-3a',
      enfoque: 'Diferencia HTTP vs HTTPS y uso de SFTP/SSH frente a Telnet/FTP',
      conceptosClave: [
        ['https', 'tls', 'cifrado', 'texto plano', 'http'],
        ['certificado', 'candado', 'autentic', 'interceptar', 'mitm'],
        ['ssh', 'sftp', 'scp', 'seguro'],
        ['ftp', 'telnet', 'inseguro', 'contrasena'],
      ],
      respuestaModelo:
        'HTTP viaja en texto plano y cualquiera en la red puede leer contraseñas, mientras HTTPS usa TLS para cifrar los datos y verificar el certificado del servidor. Por la misma razón sustituyo FTP y Telnet por SFTP y SSH para administrar o transferir archivos cifrados.',
    },
    {
      id: 'pat-3b',
      enfoque: 'Riesgos en redes Wi-Fi públicas y protección mediante cifrado y DNS',
      conceptosClave: [
        ['wifi public', 'red abierta', 'intercept', 'sniffer', 'espionaje'],
        ['https', 'tls', 'cifr'],
        ['dns', 'ip', 'suplantacion', 'dominio'],
        ['ssh', 'sftp', 'vpn', 'cerrar sesion'],
      ],
      respuestaModelo:
        'En redes Wi-Fi abiertas el tráfico sin cifrar como HTTP, FTP o Telnet queda expuesto a interceptación. Al exigir HTTPS con TLS válido, comprobar la dirección del dominio resuelto por DNS y usar protocolos cifrados como SSH o SFTP se evita la captura de credenciales.',
    },
  ],
  'tarea-cib-4': [
    {
      id: 'pat-4a',
      enfoque: 'Frases de paso únicas, gestor y autenticación en dos pasos',
      conceptosClave: [
        ['frase', 'larga', '12', 'caracter', 'unica', 'reutiliz'],
        ['2fa', 'doble factor', 'codigo', 'aplicacion', 'autenticador'],
        ['gestor', 'bitwarden', 'keepass', 'almacenar'],
        ['correo', 'recuperacion', 'respaldo'],
      ],
      respuestaModelo:
        'Cambio las contraseñas repetidas por frases de paso largas y únicas de más de 12 caracteres para cada servicio importante. Uso un gestor seguro como Bitwarden o KeePass para recordarlas y activo 2FA con aplicación autenticadora, guardando los códigos de recuperación fuera del teléfono.',
    },
    {
      id: 'pat-4b',
      enfoque: 'Prevención de relleno de credenciales y protección de cuentas críticas',
      conceptosClave: [
        ['filtracion', 'reutiliz', 'credential stuffing', 'brecha'],
        ['unica', 'distinta', 'complej', 'frase'],
        ['2fa', 'verificacion', 'segundo factor'],
        ['sms', 'app autenticadora', 'llave'],
      ],
      respuestaModelo:
        'Reutilizar la misma clave permite que una sola filtración comprometa todas mis cuentas. Aplico contraseñas únicas y extensas por plataforma y añado segundo factor mediante app autenticadora (mejor que SMS) en correo, Moodle y redes sociales.',
    },
  ],
  'tarea-cib-5': [
    {
      id: 'pat-5a',
      enfoque: 'Regla 3-2-1 de copias de seguridad y protocolo ante infección',
      conceptosClave: [
        ['3-2-1', 'tres copias', 'dos soportes', 'externa', 'nube', 'pendrive'],
        ['desconect', 'aislar', 'wifi', 'datos', 'red'],
        ['cambiar', 'contrasena', 'cerrar sesion', 'dispositivo limpio'],
        ['restaurar', 'formatear', 'antivirus', 'verificar'],
      ],
      respuestaModelo:
        'Aplico la regla 3-2-1 manteniendo tres copias en dos soportes distintos y una copia desconectada o en la nube para resistir ransomware o fallos. Ante un incidente desconecto el equipo de la red de inmediato, cambio contraseñas y cierro sesiones desde un dispositivo limpio antes de restaurar archivos verificados.',
    },
    {
      id: 'pat-5b',
      enfoque: 'Contención de cuenta hackeada y recuperación segura de evidencias',
      conceptosClave: [
        ['contencion', 'desconect', 'aislar', 'red'],
        ['revocar', 'cerrar sesion', 'cambiar clave', '2fa'],
        ['copia', 'respaldo', 'verificar', 'no pagar'],
        ['reportar', 'informar', 'docente', 'evidencia'],
      ],
      respuestaModelo:
        'Primero aíslo el dispositivo desconectando Wi-Fi y datos para frenar la propagación, luego desde otro equipo limpio cambio claves, cierro todas las sesiones activas y reviso 2FA. Finalmente analizo el sistema y recupero los documentos desde una copia de seguridad limpia y verificada.',
    },
  ],
  'tarea-cib-6': [
    {
      id: 'pat-6a',
      enfoque: 'Reducción de huella digital, privacidad de perfil y metadatos',
      conceptosClave: [
        ['huella digital', 'rastro', 'publicacion', 'permanente'],
        ['privacidad', 'perfil privado', 'etiquet', 'audiencia', 'revisar'],
        ['ubicacion', 'geolocaliz', 'rutina', 'domicilio', 'oversharing'],
        ['2fa', 'doxing', 'acoso', 'bloquear', 'captura'],
      ],
      respuestaModelo:
        'Configuro mis redes sociales con perfil privado, aprobación manual de etiquetas y sin publicar ubicación en tiempo real, horarios ni documentos sensibles para evitar oversharing y doxing. Activo 2FA en cada red y, frente a ciberacoso, guardo capturas como evidencia, bloqueo al agresor y reporto sin responder provocaciones.',
    },
    {
      id: 'pat-6b',
      enfoque: 'Protección frente a sharenting, ingeniería social y suplantación',
      conceptosClave: [
        ['oversharing', 'sharenting', 'informacion personal', 'uniforme', 'escuela'],
        ['perfil', 'privacidad', 'desconocid', 'solicitud'],
        ['suplantacion', 'ciberacoso', 'evidencia', 'reportar'],
        ['contrasena', '2fa', 'sesiones'],
      ],
      respuestaModelo:
        'Evito compartir fotos con datos escolares, direcciones o rutinas familiares que faciliten ingeniería social o suplantación. Restrinjo quién puede ver mis listas de amigos y enviarme mensajes, reviso sesiones abiertas periódicamente y uso contraseñas únicas con doble verificación.',
    },
  ],
};

const SPANISH_STOPWORDS = new Set([
  'para', 'como', 'sobre', 'entre', 'desde', 'hasta', 'esta', 'este', 'esto', 'estos',
  'estas', 'unos', 'unas', 'donde', 'cuando', 'porque', 'pero', 'sino', 'solo', 'tiene',
  'tienen', 'hacer', 'debe', 'deben', 'cada', 'todo', 'toda', 'todos', 'todas', 'paso',
  'pasos', 'explica', 'explicar', 'menciona', 'indica', 'describe', 'redacta', 'escribe',
  'mediante', 'ejemplo', 'ejemplos', 'caso', 'casos', 'forma', 'manera', 'equipo',
]);

function normalizeAndTokenize(raw: string): { normalized: string; words: string[]; contentTokens: string[] } {
  const normalized = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const words = normalized.split(/[^a-z0-9-]+/).filter(Boolean);
  const contentTokens = words.filter((w) => w.length >= 4 && !SPANISH_STOPWORDS.has(w));
  return { normalized, words, contentTokens };
}

export function evaluateTaskAutoScore(
  tareaId: string | number,
  rawText: string,
  taskInstructions?: string
): {
  puntos: number;
  retroalimentacion: string;
  criterios: Record<string, number>;
  patronCoincidente?: string;
} {
  const cleanText = rawText
    .replace(/^\[Responsable:[^\]]+\]\s*/i, '')
    .replace(/^\[Autoría verificada\]\s*/i, '')
    .trim();
  const { normalized, words, contentTokens } = normalizeAndTokenize(cleanText);
  const wordCount = words.length;
  const uniqueWordCount = new Set(words).size;

  if (wordCount < 10 || uniqueWordCount < 7) {
    const pts = wordCount >= 5 && uniqueWordCount >= 4 ? 25 : 0;
    return {
      puntos: pts,
      retroalimentacion:
        'Evaluación automática: Respuesta demasiado breve o sin desarrollo técnico suficiente (sujeta a recalificación del profesor).',
      criterios: {
        claridad: Math.round(pts * 0.25),
        dominio: Math.round(pts * 0.3),
        ejemplos: Math.round(pts * 0.25),
        cumplimiento: Math.round(pts * 0.2),
      },
    };
  }

  // Anti-copia de la propia consigna de la tarea
  if (taskInstructions) {
    const promptTokens = new Set(normalizeAndTokenize(taskInstructions).contentTokens);
    if (contentTokens.length > 0 && promptTokens.size > 0) {
      const novelTokens = contentTokens.filter((t) => !promptTokens.has(t));
      const overlapRatio = 1 - novelTokens.length / contentTokens.length;
      if (overlapRatio > 0.72 && novelTokens.length < 6) {
        return {
          puntos: 20,
          retroalimentacion:
            'Evaluación automática (20/100): El texto repite casi textualmente las palabras de la consigna sin aportar explicación propia. Redacta argumentos y soluciones originales (recalificable por el profesor).',
          criterios: { claridad: 8, dominio: 4, ejemplos: 4, cumplimiento: 4 },
        };
      }
    }
  }

  const patterns = TASK_REFERENCE_PATTERNS[String(tareaId)] || [];
  let bestPatternLabel = '';
  let bestConceptRatio = 0;
  let bestModelOverlap = 0;

  if (patterns.length > 0) {
    for (const pat of patterns) {
      const matchedClusters = pat.conceptosClave.filter((cluster) =>
        cluster.some((kw) => normalized.includes(kw))
      ).length;
      const conceptRatio = matchedClusters / Math.max(1, pat.conceptosClave.length);

      const modelTokens = new Set(normalizeAndTokenize(pat.respuestaModelo).contentTokens);
      const studentSet = new Set(contentTokens);
      let shared = 0;
      modelTokens.forEach((mt) => {
        if (
          studentSet.has(mt) ||
          Array.from(studentSet).some((st) => st.startsWith(mt.slice(0, 5)) || mt.startsWith(st.slice(0, 5)))
        ) {
          shared += 1;
        }
      });
      const modelOverlap = shared / Math.max(1, Math.min(12, modelTokens.size));

      const combinedScore = conceptRatio * 0.75 + Math.min(1, modelOverlap) * 0.25;
      const prevCombined = bestConceptRatio * 0.75 + Math.min(1, bestModelOverlap) * 0.25;
      if (combinedScore >= prevCombined) {
        bestConceptRatio = conceptRatio;
        bestModelOverlap = Math.min(1, modelOverlap);
        bestPatternLabel = pat.enfoque;
      }
    }
  } else {
    const specificList = TASK_SPECIFIC_KEYWORDS[String(tareaId)] || GENERAL_TECH_KEYWORDS;
    const specificHits = specificList.filter((kw) => normalized.includes(kw)).length;
    const generalHits = GENERAL_TECH_KEYWORDS.filter((kw) => normalized.includes(kw)).length;
    bestConceptRatio = Math.min(1, Math.max(specificHits / 4, generalHits / 5));
    bestModelOverlap = Math.min(1, generalHits / 6);
    bestPatternLabel = 'Criterios técnicos generales';
  }

  const hasStructure = /(?:1[.)]|2[.)]|3[.)]|•|-|\n|porque|primero|segundo|ademas|ejemplo|medida)/i.test(
    cleanText
  );
  const exampleSignals = /(?:ejemplo|ej\.|caso|whatsapp|correo|telefono|cuenta|sitio|app|red|perfil|copia)/i.test(
    normalized
  );

  const clarityPts =
    wordCount >= 45 && uniqueWordCount >= 30
      ? 25
      : wordCount >= 28 && uniqueWordCount >= 20
      ? 22
      : wordCount >= 16
      ? 17
      : 12;

  const domainBlend = bestConceptRatio * 0.78 + bestModelOverlap * 0.22;
  const domainPts =
    domainBlend >= 0.78
      ? 30
      : domainBlend >= 0.58
      ? 25
      : domainBlend >= 0.35
      ? 19
      : domainBlend >= 0.18
      ? 12
      : 6;

  const examplesPts =
    hasStructure && exampleSignals && wordCount >= 28
      ? 25
      : (hasStructure || exampleSignals) && wordCount >= 18
      ? 20
      : wordCount >= 15
      ? 14
      : 8;

  const compliancePts =
    wordCount >= 32 && bestConceptRatio >= 0.5
      ? 20
      : wordCount >= 20 && bestConceptRatio >= 0.25
      ? 16
      : 10;

  const total = Math.max(
    0,
    Math.min(100, clarityPts + domainPts + examplesPts + compliancePts)
  );
  const aportado = Math.round((total / 100) * PREGUNTA4_TASK_UNIT_PTS * 100) / 100;
  const maxUnitLabel = (Math.round(PREGUNTA4_TASK_UNIT_PTS * 100) / 100).toFixed(2);

  const patternNote = bestPatternLabel ? ` [Patrón comparado: ${bestPatternLabel}]` : '';
  const retro =
    total >= 90
      ? `Evaluación automática (${total}/100 · +${aportado}/${maxUnitLabel} pts Preg. 4)${patternNote}: Respuesta completa, bien argumentada y alineada con las medidas clave.`
      : total >= 70
      ? `Evaluación automática (${total}/100 · +${aportado}/${maxUnitLabel} pts Preg. 4)${patternNote}: Respuesta sólida; puedes precisar aún más los mecanismos técnicos concretos.`
      : `Evaluación automática (${total}/100 · +${aportado}/${maxUnitLabel} pts Preg. 4)${patternNote}: Desarrollo parcial o superficial frente a los criterios esperados (recalificable por el docente).`;

  return {
    puntos: total,
    retroalimentacion: retro,
    criterios: {
      claridad: clarityPts,
      dominio: domainPts,
      ejemplos: examplesPts,
      cumplimiento: compliancePts,
    },
    patronCoincidente: bestPatternLabel,
  };
}

export const CYBERSECURITY_COURSE: Course = {
  id: 'ciberseguridad-ipu',
  titulo: 'Ciberseguridad',
  descripcion:
    'Curso teórico-práctico de seguridad informática, privacidad en redes sociales y teleformación para 12mo grado del IPU Antonio López Fernández. Incluye 6 clases ampliadas, casos reales, laboratorio de phishing, tareas autoevaluables y preparación para el Proyecto Final Moodle.',
  profesor: PROFESSOR_NAME,
  profesor_id: 1,
  codigo: 'CIB-101',
  categoria: 'Informática y Tecnología · 12mo Grado',
  origen: 'local',
  recursosPdf: [
    {
      id: 'pdf-proyecto-final-12mo',
      curso_id: 'ciberseguridad-ipu',
      titulo: 'Orientaciones Oficiales · Proyecto Final Teórico-Práctico (12mo)',
      descripcion:
        'Guía oficial del proyecto "Moodle: plataforma de teleformación" (100 pts → base 40 con 20 pts de Pregunta 4 + 60 pts exposición oral).',
      url: './assets/aistudio/trabajo_final_inform_tica_12mo_grado_1d4433c6.pdf',
      origen: 'enlace',
      tamano: 'PDF Oficial',
      fecha: 'Curso 2025-2026',
    },
  ],
  clases: [
    {
      id: 'clase-1',
      numero: 1,
      titulo: 'Clase 1: Fundamentos de Ciberseguridad, Tríada CIA y Amenazas Reales',
      resumen:
        'Domina la Tríada CIA (Confidencialidad, Integridad y Disponibilidad), diferencia tipos de malware, evalúa permisos de aplicaciones y resuelve casos reales de ataque.',
      duracion: '40 min',
      contenido: [
        {
          subtitulo: '1. La Tríada CIA: los 3 pilares de la seguridad',
          texto:
            'Todo sistema informático —desde tu teléfono hasta un Aula Virtual como Moodle— se protege equilibrando tres propiedades fundamentales conocidas como la Tríada CIA. Cuando falla una sola, todo el sistema queda comprometido.',
          puntosClave: [
            'Confidencialidad: Solo las personas autorizadas ven tus datos (ej. tu contraseña privada, mensajes o borradores de examen). Se protege con cifrado y control de acceso.',
            'Integridad: La información no puede ser alterada ni falsificada sin permiso (ej. tus calificaciones finales o la fecha de entrega de un proyecto).',
            'Disponibilidad: Los recursos, servidores y clases deben funcionar de forma estable cuando estudiantes y docentes los necesitan.',
          ],
        },
        {
          subtitulo: '2. Amenazas cotidianas en el móvil y en la escuela',
          texto:
            'La mayoría de los incidentes entre estudiantes ocurren al instalar archivos APK descargados de grupos no oficiales o al caer en engaños emocionales que explotan la prisa o la curiosidad.',
          puntosClave: [
            'Troyanos y Spyware: Apps aparentemente útiles (juegos modificados o supuestos bonos) que leen tus contactos, micrófono o fotos en segundo plano.',
            'Ransomware: Malware que cifra documentos o el equipo completo y exige dinero o favores para devolver el acceso.',
            'Ingeniería Social: Manipulación psicológica (miedo, urgencia falsa o premios) para lograr que entregues tus credenciales voluntariamente.',
            'Principio de Mínimo Privilegio: Cada usuario o app solo debe contar con los permisos estrictamente indispensables para realizar su tarea.',
          ],
        },
        {
          subtitulo: '3. Caso práctico de análisis en el IPU',
          texto:
            'Imagina que en el grupo circula una app llamada "CalculadoraCientíficaPro.apk" que pesa 18 MB y al instalarla exige acceso a SMS, Contactos y Almacenamiento completo. Aunque funcione como calculadora, está violando el principio de mínimo privilegio y actúa como potencial spyware capaz de interceptar códigos 2FA enviados por SMS.',
        },
        {
          subtitulo: '4. Lista rápida de defensa diaria antes de instalar o compartir',
          texto:
            'En la práctica diaria dentro del preuniversitario, aplicar la ciberseguridad no depende de herramientas costosas sino de hábitos verificables cada vez que descargas o abres un archivo.',
          puntosClave: [
            'Superficie de ataque: Cada aplicación extra, enlace abierto o sesión olvidada amplía las puertas posibles para un atacante; menos apps innecesarias = menor riesgo.',
            'Higiene de permisos en Android/iOS: Revisa en Ajustes -> Aplicaciones qué apps tienen acceso a Cámara, Micrófono, Ubicación o SMS y revoca todo permiso injustificado.',
            'Actualizaciones de seguridad: Mantener actualizado el navegador y el sistema corrige vulnerabilidades conocidas antes de que sean explotadas.',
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
          pregunta: 'Si alguien modifica sin permiso una nota en un documento compartido, ¿qué principio se vulneró?',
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
          pregunta: 'Un archivo APK de un enlace desconocido promete saldo gratis, pero roba tus contactos. Es un ejemplo de:',
          opciones: ['Antivirus', 'Troyano / Malware', 'Certificado SSL', 'Autenticación 2FA'],
          correcta: 1,
          explicacion:
            'Un troyano aparenta ser una aplicación útil mientras ejecuta acciones ocultas maliciosas.',
        },
        {
          id: 'q1-5',
          pregunta: 'Si un servidor escolar cae por exceso de tráfico y nadie puede entrar a clases, ¿qué pilar falla?',
          opciones: ['Confidencialidad', 'Disponibilidad', 'Portabilidad', 'Privacidad'],
          correcta: 1,
          explicacion:
            'La Disponibilidad garantiza que el servicio esté accesible cuando los usuarios autorizados lo necesiten.',
        },
        {
          id: 'q1-6',
          pregunta: '¿Cuál es la defensa más efectiva para recuperar tus documentos si un ransomware cifra tu equipo?',
          opciones: [
            'Pagar el rescate inmediatamente',
            'Mantener copias de seguridad periódicas desconectadas o en la nube segura',
            'Cambiar el fondo de pantalla',
            'Desinstalar el navegador web',
          ],
          correcta: 1,
          explicacion:
            'Las copias de seguridad (regla 3-2-1) permiten restaurar archivos limpios sin ceder ante extorsiones.',
        },
        {
          id: 'q1-7',
          pregunta: 'Una aplicación de linterna pide acceso a tus SMS y lista de contactos. ¿Qué principio de ciberseguridad aplicas al negarle esos permisos?',
          opciones: [
            'Principio de mínimo privilegio',
            'Sobreexposición de datos',
            'Ingeniería inversa',
            'Acceso anónimo',
          ],
          correcta: 0,
          explicacion:
            'El principio de mínimo privilegio indica que cada app o usuario solo debe tener los permisos estrictamente necesarios para su función.',
        },
        {
          id: 'q1-8',
          pregunta: 'ANÁLISIS CRÍTICO: Un estudiante instala una app pirata que intercepta sus SMS (integridad OK, servidor escolar disponible), logrando leer códigos bancarios enviados por mensaje. ¿Por qué el problema principal afecta primero a la Confidencialidad y luego puede habilitar fraude?',
          opciones: [
            'Porque acelera el procesador del móvil',
            'Porque un tercero no autorizado accede a información secreta (códigos 2FA) diseñada solo para el titular, rompiendo la confidencialidad',
            'Porque desactiva el brillo automático',
            'Porque convierte los SMS en archivos PDF',
          ],
          correcta: 1,
          explicacion:
            'Leer códigos secretos sin autorización vulnera directamente la confidencialidad y compromete cuentas protegidas por 2FA vía SMS.',
        },
      ],
    },
    {
      id: 'clase-2',
      numero: 2,
      titulo: 'Clase 2: Contraseñas Seguras, Phishing y Protección en Redes',
      resumen:
        'Construye claves resistentes por entropía, activa 2FA, comprende los ataques Hombre en el Medio (MitM) y entrena con el detector interactivo de phishing.',
      duracion: '45 min',
      tieneLaboratorio: true,
      contenido: [
        {
          subtitulo: '1. Cómo crear contraseñas que resistan ataques reales',
          texto:
            'Fechas de nacimiento, nombres propios o secuencias como "123456" se descifran en milisegundos con ataques de diccionario y tablas arcoíris. La longitud y falta de patrones previsibles determinan la resistencia real (entropía).',
          puntosClave: [
            'Usa mínimo 12–14 caracteres combinando mayúsculas, minúsculas, números y símbolos.',
            'Jamás reutilices la misma clave entre el Aula Virtual, tu correo y mensajería: si filtran una base de datos, prueban esa clave en todas partes (Credential Stuffing).',
            'Emplea frases clave personales mnemotécnicas (ej. "Cafe!Caliente#IPU2026") o gestores de contraseñas confiables.',
          ],
        },
        {
          subtitulo: '2. Phishing, Typosquatting y Redes Wi-Fi Abiertas',
          texto:
            'El phishing combina dominio falso (typosquatting, ej. "m00dle-ipu.com" con ceros) y falsa urgencia ("tu cuenta cierra hoy") para capturar tus datos. En Wi-Fi públicas sin cifrado, además, un atacante en la misma red puede intentar interceptar sesiones (Hombre en el Medio / MitM).',
          puntosClave: [
            'Revisa letra por letra el dominio antes de escribir usuario y contraseña.',
            'Desconfía de enlaces acortados enviados por supuestos premios o bloqueos urgentes.',
            'Activa Verificación en Dos Pasos (2FA) preferiblemente con app autenticadora antes que SMS cuando sea posible.',
          ],
        },
        {
          subtitulo: '3. Smishing, Vishing y estafas frecuentes por WhatsApp',
          texto:
            'En el contexto móvil actual, gran parte de los robos de cuentas ocurren sin correos electrónicos: llegan por SMS (smishing), llamadas engañosas (vishing) o mensajes reenviados en grupos estudiantiles prometiendo recargas, bonos de datos o becas urgentes.',
          puntosClave: [
            'Nunca reenvíes enlaces de supuestos "bonos" a tus grupos: la viralización multiplica las víctimas entre tus propios compañeros.',
            'Si un supuesto amigo te pide por mensaje el código de 6 dígitos que acaba de llegar a tu SMS "porque te lo envió por error", NO lo entregues: es el código de secuestro de tu cuenta de WhatsApp o Telegram.',
            'Desactiva los datos o usa VPN confiable cuando necesites navegar desde puntos Wi-Fi públicos abiertos y evita iniciar sesión bancaria o académica allí.',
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
        {
          id: 'q2-3',
          pregunta: '¿Qué ventaja principal aporta activar la verificación en dos pasos (2FA)?',
          opciones: [
            'Aumenta la velocidad del Wi-Fi',
            'Aunque alguien descubra tu contraseña, necesita un segundo código temporal para entrar',
            'Elimina los anuncios del navegador',
            'Permite usar contraseñas de 4 dígitos con seguridad',
          ],
          correcta: 1,
          explicacion:
            'El 2FA añade una segunda capa de comprobación independiente de la contraseña.',
        },
        {
          id: 'q2-4',
          pregunta: '¿Por qué es riesgoso conectarse sin precaución a una red Wi-Fi pública abierta?',
          opciones: [
            'Porque gasta más batería inmediatamente',
            'Porque el tráfico sin cifrar puede ser interceptado por terceros en la misma red',
            'Porque borra las fotos del teléfono',
            'Porque cambia la hora del dispositivo',
          ],
          correcta: 1,
          explicacion:
            'En redes abiertas sin contraseña un atacante puede intentar espiar conexiones no cifradas (sin HTTPS).',
        },
        {
          id: 'q2-5',
          pregunta: '¿Cómo se denomina el ataque en el que un intruso se interpone entre tu dispositivo y el router para espiar o alterar la comunicación?',
          opciones: [
            'Ataque Hombre en el Medio (Man-in-the-Middle)',
            'Copia incremental',
            'Autenticación biométrica',
            'Compresión de archivos',
          ],
          correcta: 0,
          explicacion:
            'En un ataque Man-in-the-Middle (MitM) el atacante intercepta el tráfico en tránsito entre dos puntos sin que las víctimas lo noten.',
        },
        {
          id: 'q2-6',
          pregunta: '¿Qué demuestra el candado o certificado digital válido junto a una dirección HTTPS auténtica?',
          opciones: [
            'Que la página no consume datos móviles',
            'Que la conexión viaja cifrada y el sitio verificó su identidad mediante certificado TLS',
            'Que el archivo descargado no tiene errores ortográficos',
            'Que no hace falta usar contraseña',
          ],
          correcta: 1,
          explicacion:
            'El certificado TLS garantiza que el canal entre tu navegador y el servidor está cifrado e identifica al dominio real.',
        },
        {
          id: 'q2-7',
          pregunta: 'ANÁLISIS CRÍTICO: Un sitio falso tiene candado HTTPS válido pero la dirección dice "aulavirtua1-ipu.com" (con un número 1 en lugar de l). ¿Es seguro iniciar sesión ahí?',
          opciones: [
            'Sí, porque cualquier candado HTTPS garantiza que el sitio pertenece a mi escuela',
            'No: HTTPS solo cifra el viaje del dato, pero el dominio imita el nombre real (typosquatting/phishing) para robar tu clave cifrada al servidor del atacante',
            'Sí, si activo el modo avión antes de pulsar Enviar',
            'Sí, porque los números en los enlaces aumentan la seguridad',
          ],
          correcta: 1,
          explicacion:
            'Un sitio fraudulento puede obtener un certificado HTTPS para su propio dominio falso; siempre se verifica tanto el candado como el dominio exacto.',
        },
      ],
    },
    {
      id: 'clase-3',
      numero: 3,
      titulo: 'Clase 3: Protocolos de Red Seguros y Defensa en Internet',
      resumen:
        'Comprende TCP/IP, HTTP/HTTPS, DNS, SSH, SFTP y correo (SMTP/IMAP/POP3), identifica ataques por texto claro y analiza cómo viajan las peticiones seguras.',
      duracion: '45 min',
      contenido: [
        {
          subtitulo: '1. ¿Qué es un protocolo de red y qué riesgo tienen los protocolos sin cifrado?',
          texto:
            'Un protocolo es el conjunto de reglas técnicas que permite a dos computadoras o teléfonos intercambiar información de forma ordenada. Cuando un protocolo envía datos en texto plano, cualquier equipo intermedio en la ruta (router comprometido o sniffer) puede leer contraseñas y archivos tal cual.',
          puntosClave: [
            'HTTP (puerto 80) transmite páginas web sin cifrado; HTTPS (puerto 443) añade cifrado TLS para proteger contraseñas y sesiones.',
            'Telnet y FTP envían usuario y clave sin cifrar; sus equivalentes seguros son SSH y SFTP.',
            'TCP/IP organiza el transporte en paquetes verificados y direcciones IP para que los datos lleguen íntegros a destino.',
          ],
        },
        {
          subtitulo: '2. Protocolos clave en el uso diario: DNS, Correo y Tokens',
          texto:
            'Cada vez que abres el Aula Virtual o envías un correo intervienen varios protocolos trabajando en capas coordinadas.',
          puntosClave: [
            'DNS (Sistema de Nombres de Dominio): Traduce nombres legibles a direcciones IP numéricas. Manipular esta respuesta hacia un servidor falso se llama DNS Spoofing.',
            'SMTP, IMAP y POP3: SMTP envía correos salientes; IMAP/POP3 reciben y sincronizan mensajes (protegidos hoy con TLS/STARTTLS).',
            'Tokens firmados (HMAC): Incluso sobre HTTPS, las plataformas modernas verifican la identidad mediante tokens temporales con firma criptográfica para impedir suplantaciones.',
          ],
        },
        {
          subtitulo: '3. Firewall, puertos de red y cómo viaja una entrega en Moodle',
          texto:
            'Cuando subes una tarea o respondes un cuestionario en nuestra Aula Virtual, tu navegador resuelve el dominio vía DNS, abre un túnel cifrado TLS sobre el puerto 443 (HTTPS) y envía los datos autenticados por tu token de sesión.',
          puntosClave: [
            'Firewall (cortafuegos): Filtra qué puertos y direcciones tienen permiso para entrar o salir de un servidor o dispositivo, cerrando servicios innecesarios.',
            'Certificado TLS inválido: Si el navegador muestra advertencia roja de "Su conexión no es privada", significa que el certificado no coincide con el sitio real o alguien intercepta la red; nunca fuerces el acceso.',
            'Puertos clásicos para recordar: HTTP (80), HTTPS (443), SSH/SFTP (22), FTP clásico inseguro (21), SMTP (25/587).',
          ],
        },
      ],
      quiz: [
        {
          id: 'q3-1',
          pregunta: '¿Cuál es la diferencia fundamental de seguridad entre los protocolos HTTP y HTTPS?',
          opciones: [
            'HTTP es más moderno y cifra los datos',
            'HTTPS cifra la comunicación con TLS para evitar que terceros lean tus credenciales y datos',
            'HTTP solo funciona en teléfonos Android',
            'HTTPS únicamente sirve para enviar imágenes',
          ],
          correcta: 1,
          explicacion:
            'HTTPS combina HTTP con cifrado TLS/SSL, asegurando confidencialidad e integridad en el tránsito por la red.',
        },
        {
          id: 'q3-2',
          pregunta: '¿Qué función cumple el protocolo DNS cuando escribes una dirección web en el navegador?',
          opciones: [
            'Cifra los archivos PDF del curso',
            'Traduce el nombre de dominio legible a la dirección IP del servidor',
            'Bloquea automáticamente todas las contraseñas débiles',
            'Sustituye al sistema operativo del teléfono',
          ],
          correcta: 1,
          explicacion:
            'El DNS funciona como la agenda telefónica de Internet: convierte nombres de dominio en direcciones IP.',
        },
        {
          id: 'q3-3',
          pregunta: 'Si necesitas administrar un servidor de forma remota por consola, ¿qué protocolo seguro debes elegir en lugar de Telnet?',
          opciones: ['FTP simple', 'SSH (Secure Shell)', 'HTTP puerto 80', 'POP3 sin cifrar'],
          correcta: 1,
          explicacion:
            'SSH cifra toda la sesión remota y las credenciales, mientras que Telnet las transmite en texto legible.',
        },
        {
          id: 'q3-4',
          pregunta: '¿Qué protocolos participan principalmente en el envío y la sincronización del correo electrónico?',
          opciones: [
            'SMTP para enviar e IMAP/POP3 para recibir mensajes',
            'DNS para enviar y USB para recibir',
            'Telnet para enviar y PNG para recibir',
            'FTP para enviar y MP3 para recibir',
          ],
          correcta: 0,
          explicacion:
            'SMTP gestiona el envío de correo saliente, mientras que IMAP y POP3 descargan o sincronizan la bandeja de entrada.',
        },
        {
          id: 'q3-5',
          pregunta: '¿Por qué es peligroso subir archivos o enviar contraseñas mediante FTP clásico o HTTP sin TLS?',
          opciones: [
            'Porque reduce la memoria RAM disponible',
            'Porque los datos viajan en texto claro y pueden ser capturados en la red',
            'Porque cambia el formato de PDF a Word',
            'Porque elimina el historial local del navegador',
          ],
          correcta: 1,
          explicacion:
            'Sin cifrado TLS o SFTP, cualquier interceptor en la red puede leer la información transmitida tal cual.',
        },
        {
          id: 'q3-6',
          pregunta: 'Si un administrador quiere transferir archivos cifrados hacia un servidor Moodle, ¿qué reemplazo directo de FTP debe configurar?',
          opciones: ['Telnet', 'SFTP (SSH File Transfer Protocol)', 'DNS plano', 'HTTP puerto 80'],
          correcta: 1,
          explicacion:
            'SFTP encapsula la transferencia de archivos sobre una sesión SSH cifrada, protegiendo tanto las claves como los documentos.',
        },
        {
          id: 'q3-7',
          pregunta: 'ANÁLISIS CRÍTICO: Al abrir un aula web escribes el dominio correcto, pero un atacante envenena el DNS local (DNS Spoofing) devolviendo su propia IP sin certificado válido. ¿Qué protege al estudiante en ese instante?',
          opciones: [
            'Ignorar la alerta roja del navegador y continuar',
            'El navegador detecta que el certificado TLS no corresponde al dominio real y bloquea/advierte antes de enviar la contraseña',
            'Desactivar el Wi-Fi después de escribir la clave',
            'Usar protocolo HTTP sin cifrado',
          ],
          correcta: 1,
          explicacion:
            'La validación del certificado TLS en HTTPS comprueba que el servidor realmente posee el dominio solicitado, frenando ataques de redirección DNS.',
        },
      ],
    },
    {
      id: 'clase-4',
      numero: 4,
      titulo: 'Clase 4: Respaldos 3-2-1, Privacidad Móvil y Respuesta ante Incidentes',
      resumen:
        'Aplica la estrategia 3-2-1, audita la privacidad del teléfono y ejecuta el protocolo correcto en los primeros 10 minutos ante un incidente de seguridad.',
      duracion: '40 min',
      contenido: [
        {
          subtitulo: '1. La regla de copias de seguridad 3-2-1',
          texto:
            'Ningún antivirus evita pérdidas físicas del teléfono, fallos de memoria o cifrados por ransomware nuevo. Solo una estrategia disciplinada de respaldo protege semanas de trabajo escolar y tu Proyecto Final.',
          puntosClave: [
            '3 copias de tus archivos importantes (original + 2 respaldos independientes).',
            '2 soportes o medios distintos (ej. almacenamiento interno del equipo + memoria USB / disco externo o nube educativa).',
            '1 copia almacenada fuera del sitio físico o desconectada de internet para que ni un malware ni un robo destruyan todas a la vez.',
          ],
        },
        {
          subtitulo: '2. Qué hacer en los primeros 10 minutos ante un incidente',
          texto:
            'Si sospechas que alguien entró a tu cuenta o abriste un enlace fraudulento, el tiempo de contención define si pierdes el control de tu identidad digital.',
          puntosClave: [
            'Aísla el equipo desconectando datos o Wi-Fi si instalaste un archivo dudoso.',
            'Cambia de inmediato la contraseña desde un dispositivo limpio (y cambia otras cuentas donde la hayas reutilizado).',
            'Revoca/cierra todas las sesiones abiertas, activa 2FA y avisa al docente si involucra plataformas académicas.',
          ],
        },
        {
          subtitulo: '3. Seguridad física del dispositivo y auditoría de respaldos',
          texto:
            'La mejor contraseña en la nube sirve de poco si el teléfono permanece desbloqueado sobre un pupitre o si la memoria USB con el Proyecto Final no ha sido probada antes de la exposición.',
          puntosClave: [
            'Bloqueo automático corto: Configura PIN/patrón robusto o biometría con bloqueo en máximo 30 segundos de inactividad y oculta los códigos SMS de la pantalla bloqueada.',
            'Prueba de restauración: Una copia de seguridad que nunca has abierto y verificado puede estar corrupta; comprueba siempre que tu archivo .docx/.pdf/.pptx abre completo en otra PC o teléfono.',
            'Versionado de archivos: Guarda versiones fechadas (ej. Proyecto_v1, Proyecto_Final_IPU) para evitar sobrescribir por error el trabajo de todo el equipo.',
          ],
        },
      ],
      quiz: [
        {
          id: 'q4-1',
          pregunta: 'En la regla de respaldo 3-2-1, ¿qué significa el número "1"?',
          opciones: [
            'Guardar todas las copias en la misma carpeta del teléfono',
            'Mantener al menos 1 copia fuera del equipo principal o desconectada',
            'Cambiar de contraseña 1 vez al año',
            'Usar solamente 1 aplicación de mensajería',
          ],
          correcta: 1,
          explicacion:
            'Una copia aislada o fuera de línea impide que un ransomware o falla local destruya todos los respaldos a la vez.',
        },
        {
          id: 'q4-2',
          pregunta: '¿Qué debes hacer primero si entregaste por error tu contraseña en una página phishing?',
          opciones: [
            'Esperar varios días a ver si pasa algo',
            'Cambiar esa contraseña de inmediato, cerrar sesiones activas y activar 2FA',
            'Apagar la pantalla sin cambiar la clave',
            'Compartir el enlace en el grupo para preguntar',
          ],
          correcta: 1,
          explicacion:
            'Cambiar la contraseña de inmediato y revocar sesiones activas corta el acceso del atacante.',
        },
        {
          id: 'q4-3',
          pregunta: '¿Por qué es riesgoso dejar sesiones abiertas en computadoras compartidas del laboratorio?',
          opciones: [
            'Porque la siguiente persona puede acceder a tu cuenta o modificar tus entregas',
            'Porque reduce la resolución del monitor',
            'Porque borra el sistema operativo',
            'Porque impide usar el teclado',
          ],
          correcta: 0,
          explicacion:
            'En equipos compartidos siempre se debe cerrar sesión al terminar para proteger tu identidad y trabajos.',
        },
        {
          id: 'q4-4',
          pregunta: 'Al guardar copias de tu Proyecto Final, ¿cuál es la estrategia más segura?',
          opciones: [
            'Tener una sola copia en el teléfono sin respaldo',
            'Conservar copia en la PC/teléfono, memoria USB y copia verificada en la nube escolar',
            'Enviar el archivo solo por SMS',
            'Renombrar el archivo a .exe',
          ],
          correcta: 1,
          explicacion:
            'Tener copias en más de un medio protege tu proyecto ante pérdidas o fallos del dispositivo.',
        },
        {
          id: 'q4-5',
          pregunta: 'Si una app de calculadora pide permiso para leer tus mensajes SMS y cámara, ¿qué debes hacer?',
          opciones: [
            'Aceptar todos los permisos para que abra rápido',
            'Denegar esos permisos innecesarios y desinstalar la app si no es confiable',
            'Reiniciar el router Wi-Fi',
            'Compartir la app con todo el grupo',
          ],
          correcta: 1,
          explicacion:
            'Las aplicaciones legítimas solo solicitan permisos coherentes con su función real.',
        },
        {
          id: 'q4-6',
          pregunta: 'ANÁLISIS CRÍTICO: Un estudiante guarda 3 copias de su proyecto final en tres carpetas distintas dentro del MISMO teléfono ("Descargas", "Documentos" y "Respaldo"). ¿Cumple realmente la regla 3-2-1?',
          opciones: [
            'Sí, porque hay 3 copias distintas',
            'No, porque aunque tenga 3 archivos, están en 1 solo soporte físico y 0 copias fuera del equipo: si el teléfono se rompe o entra ransomware, pierde los 3',
            'Sí, siempre que cada carpeta tenga nombre distinto',
            'Sí, si reinicia el teléfono cada noche',
          ],
          correcta: 1,
          explicacion:
            'La regla 3-2-1 exige diversidad de soportes (2 medios distintos) y al menos 1 copia fuera del dispositivo principal.',
        },
        {
          id: 'q4-7',
          pregunta: 'Si reutilizabas la misma contraseña en el correo y en una red social filtrada, al enterarte de la brecha debes:',
          opciones: [
            'Cambiar solo la de la red social',
            'Cambiar las contraseñas de TODAS las cuentas donde usabas esa clave, poniéndoles claves únicas y 2FA',
            'Borrar tu foto de perfil',
            'Esperar un mes para comprobar si alguien entra',
          ],
          correcta: 1,
          explicacion:
            'Los atacantes prueban claves filtradas en todos los servicios populares (credential stuffing); cada cuenta crítica requiere clave única.',
        },
      ],
    },
    {
      id: 'clase-5',
      numero: 5,
      titulo: 'Clase 5: Teleformación, Moodle y Brecha Digital en Cuba',
      resumen:
        'Analiza qué es un LMS de código abierto como Moodle, cómo funcionan sus métodos interactivos y su impacto en la reducción de la brecha digital en Cuba.',
      duracion: '45 min',
      contenido: [
        {
          subtitulo: '1. Plataformas de teleformación y arquitectura de Moodle',
          texto:
            'Una plataforma de teleformación (LMS, Learning Management System) es un entorno web diseñado para organizar contenidos educativos, gestionar evaluaciones, registrar calificaciones y facilitar la interacción entre docentes y estudiantes sin coincidir siempre en tiempo y espacio. Moodle destaca mundialmente como software libre basado en el constructivismo social.',
          puntosClave: [
            'Software libre y modular: Permite adaptar recursos y actividades a cada centro educativo sin pagar licencias comerciales costosas.',
            'Roles diferenciados y trazabilidad: Separa los permisos de profesor (publicar, calificar, controlar accesos) y estudiante (estudiar, responder, debatir), cuidando la integridad evaluativa.',
            'Accesibilidad multidispositivo: Permite trabajar tanto desde laboratorios de cómputo escolares como desde teléfonos con consumo reducido de datos.',
          ],
        },
        {
          subtitulo: '2. Métodos interactivos: mucho más que leer un PDF',
          texto:
            'El valor real de Moodle está en sus actividades interactivas, que transforman al alumno de espectador pasivo en protagonista del aprendizaje:',
          puntosClave: [
            'Foro de debate: Promueve la discusión asincrónica argumentada entre grupos y compañeros, quedando evidencia escrita del pensamiento crítico.',
            'Cuestionarios (Quizzes): Evalúan de forma objetiva con retroalimentación inmediata, intentos limitados y penalizaciones reales ante errores.',
            'Tareas y Talleres: Permiten enviar soluciones prácticas, recibir evaluación automatizada por rúbrica y ser recalificados con observaciones del profesor.',
          ],
        },
        {
          subtitulo: '3. Uso en Cuba y superación de la brecha digital',
          texto:
            'En Cuba —tanto en universidades como en preuniversitarios (IPU)— la brecha digital abarca no solo el acceso físico a internet o datos móviles, sino también el equipamiento y las competencias para usar la tecnología con sentido productivo y seguro. Implementar entornos ligeros tipo Moodle en red nacional o móviles democratiza el acceso al conocimiento.',
          puntosClave: [
            'Reduce costos de conectividad al funcionar con interfaces ligeras y guías PDF descargables para estudio sin conexión constante.',
            'Fomenta el trabajo colaborativo por equipos aun cuando un solo teléfono sirve de punto de acceso grupal en el aula o comunidad.',
            'Prepara a los estudiantes de 12mo grado para los Entornos Virtuales de Enseñanza-Aprendizaje (EVEA) universitarios.',
          ],
        },
        {
          subtitulo: '4. Trabajo colaborativo en equipo y continuidad sin conexión',
          texto:
            'Cuando un equipo trabaja desde un teléfono compartido en el aula o sufre cortes de señal, la disciplina de estudio en Moodle evita perder progreso evaluativo.',
          puntosClave: [
            'Resiliencia offline: Estudiar las clases descargadas y redactar primero las respuestas de tareas en notas antes de confirmar el envío ahorra datos y evita envíos incompletos.',
            'Responsabilidad compartida del equipo: Aunque el jefe de equipo autentique la sesión grupal, todos los integrantes deben debatir cada pregunta antes del toque definitivo de confirmación.',
            'Evidencias verificables: Guardar capturas claras de notas, entregas y aportes en el foro respalda de forma transparente los Anexos del Proyecto Final.',
          ],
        },
      ],
      quiz: [
        {
          id: 'q5-1',
          pregunta: '¿Qué define con mayor precisión a Moodle dentro del ámbito educativo?',
          opciones: [
            'Un editor de texto sin conexión como Bloc de notas',
            'Un sistema de gestión del aprendizaje (LMS) de código abierto diseñado para crear aulas virtuales y cursos interactivos basados en el constructivismo social',
            'Una red social de entretenimiento exclusivamente para subir videos',
            'Un antivirus para teléfonos Android',
          ],
          correcta: 1,
          explicacion:
            'Moodle es un LMS libre y modular creado para gestionar cursos, interacción educativa, evaluaciones y seguimiento académico.',
        },
        {
          id: 'q5-2',
          pregunta: '¿Por qué es incompleto decir que los métodos interactivos de Moodle son "solo foro y quiz"?',
          opciones: [
            'Porque Moodle no permite hacer cuestionarios',
            'Porque cada herramienta cumple una función pedagógica distinta: debate asincrónico (foro), comprobación controlada (quiz), entrega con rúbrica y recalificación (tareas) y retroalimentación colaborativa',
            'Porque únicamente los profesores pueden escribir en la plataforma',
            'Porque los métodos interactivos sirven solo para cambiar colores de pantalla',
          ],
          correcta: 1,
          explicacion:
            'En Moodle cada método interactivo impulsa procesos cognitivos específicos: debate, autoevaluación, producción de entregas y evaluación formativa.',
        },
        {
          id: 'q5-3',
          pregunta: '¿Qué abarca realmente el concepto de "brecha digital" en el contexto educativo?',
          opciones: [
            'Únicamente el tamaño de la pantalla del teléfono',
            'Las desigualdades en acceso a conectividad/dispositivos y también en habilidades digitales para aprovechar las TIC de forma segura y formativa',
            'El color de la portada de un documento de Word',
            'La velocidad de escritura en teclado mecánico',
          ],
          correcta: 1,
          explicacion:
            'La brecha digital incluye tanto la infraestructura y conectividad como la capacitación tecnológica para transformar información en conocimiento.',
        },
        {
          id: 'q5-4',
          pregunta: '¿Por qué Moodle resulta estratégico para escuelas e institutos preuniversitarios en Cuba?',
          opciones: [
            'Porque exige obligatoriamente internet de fibra óptica de 1 Gbps en cada casa',
            'Porque es software libre sin costo de licencia, adaptable a redes nacionales y teléfonos con bajo consumo de datos',
            'Porque reemplaza por completo la presencia y guía del profesor',
            'Porque impide descargar documentos para leer offline',
          ],
          correcta: 1,
          explicacion:
            'Su carácter libre, modular y ligero permite desplegar aulas virtuales accesibles desde redes educativas cubanas y dispositivos móviles.',
        },
        {
          id: 'q5-5',
          pregunta: '¿Qué principio de seguridad justifica que en un aula virtual solo el profesor pueda reiniciar intentos de un quiz o recalificar entregas?',
          opciones: [
            'Integridad evaluativa y separación de roles (control de acceso basado en rol)',
            'Reducción del brillo de pantalla',
            'Compresión ZIP automática',
            'Publicidad dirigida',
          ],
          correcta: 0,
          explicacion:
            'Separar privilegios entre estudiante y docente protege la integridad de las calificaciones y evita manipulaciones en los intentos evaluativos.',
        },
        {
          id: 'q5-6',
          pregunta: 'ANÁLISIS CRÍTICO: En un grupo de 12mo grado, varios equipos tienen pocos datos móviles y comparten un teléfono por equipo. ¿Cuál combinación en Moodle ayuda más a reducir la brecha digital sin perder rigor?',
          opciones: [
            'Publicar únicamente videos 4K de 2 horas para ver en vivo',
            'Combinar guías PDF descargables offline con trabajo colaborativo por equipos y envíos ligeros sincronizados',
            'Eliminar todas las evaluaciones del curso',
            'Pedir contraseñas de 4 números iguales para todos los grupos',
          ],
          correcta: 1,
          explicacion:
            'El estudio con materiales ligeros descargables unido al trabajo por equipo y entregas sincronizadas optimiza la conectividad limitada.',
        },
        {
          id: 'q5-7',
          pregunta: 'En el Proyecto Final de este curso, la Pregunta 4 vale 20 de los 100 puntos totales del documento. ¿De dónde provienen esos 20 puntos?',
          opciones: [
            'De copiar la portada de otro equipo',
            'De la interacción real en Moodle: Quizzes (8 pts), Tareas (8 pts) y participación en el Foro (4 pts)',
            'De instalar cualquier juego en el teléfono',
            'Exclusivamente de la nota de Educación Física',
          ],
          correcta: 1,
          explicacion:
            'La Pregunta 4 mide el desempeño real dentro del simulador Moodle mediante los 6 quizzes, las 6 tareas y el foro de debate.',
        },
      ],
    },
    {
      id: 'clase-6',
      numero: 6,
      titulo: 'Clase 6: Redes Sociales, Huella Digital y Privacidad en la Adolescencia',
      resumen:
        'Protege tu identidad en WhatsApp, Instagram, TikTok y Telegram: controla tu huella digital, evita el oversharing y doxing, y enfrenta ciberacoso o suplantación.',
      duracion: '50 min',
      contenido: [
        {
          subtitulo: '1. Tu huella digital: lo que publicas hoy permanece mañana',
          texto:
            'Cada foto, comentario, nota de voz, etiqueta o reacción en redes sociales construye tu huella digital. Aunque borres una publicación minutos después, otras personas o servidores pueden haber tomado capturas de pantalla o replicado el contenido, afectando tu reputación académica, personal y futura inserción universitaria o laboral.',
          puntosClave: [
            'Huella digital activa vs. pasiva: La activa es lo que publicas conscientemente (estados, videos, fotos); la pasiva incluye metadatos, ubicación, horario de conexión y búsquedas que las plataformas registran automáticamente.',
            'Oversharing (sobreexposición): Subir fotos con el uniforme escolar visible, horarios diarios, direcciones exactas o documentos de identidad facilita que desconocidos reconstruyan tu rutina física.',
            'Metadatos EXIF en fotografías: Muchas fotos originales guardan modelo de teléfono, fecha, hora y coordenadas GPS si se envían como documento sin filtrar.',
          ],
        },
        {
          subtitulo: '2. Configuración de privacidad real en redes y mensajería',
          texto:
            'Las redes sociales suelen venir configuradas de fábrica para maximizar el alcance público, no tu privacidad. En 12mo grado debes auditar tus cuentas periódicamente.',
          puntosClave: [
            'Cuenta privada y aprobación de seguidores: Limita quién puede ver tus historias, comentar, etiquetarte o descargar tus fotos y videos.',
            'Privacidad en WhatsApp y Telegram: Restringe "Última vez / En línea", "Foto de perfil" e invitaciones a grupos a "Mis contactos" y activa el PIN de verificación en dos pasos dentro de la propia app.',
            'Revisión de sesiones y apps vinculadas: Cierra dispositivos desconocidos en "Dispositivos vinculados" y desconecta juegos o test virales que pidan acceso a tu perfil.',
          ],
        },
        {
          subtitulo: '3. Riesgos críticos: Ciberacoso, Doxing, Sextorsión y Suplantación',
          texto:
            'Detrás de cuentas falsas o retos virales pueden esconderse ataques directos contra estudiantes adolescentes. Saber identificarlos y actuar sin silencio rompe la cadena de daño.',
          puntosClave: [
            'Doxing: Recopilar y publicar datos privados reales (teléfono, dirección, fotos íntimas o familia) para intimidar o extorsionar.',
            'Suplantación de identidad: Perfiles falsos con tu nombre y foto que escriben a tus amigos pidiendo dinero, recargas o fotos comprometedoras.',
            'Ciberacoso y difusión no consentida: Reenviar memes humillantes o imágenes privadas de compañeros también constituye agresión digital; nunca participes en la cadena de difusión.',
          ],
        },
        {
          subtitulo: '4. Protocolo de respuesta si vulneran tu red social',
          texto:
            'Si detectas un perfil falso con tu nombre, acoso o robo de tu cuenta de WhatsApp/Instagram, actúa metódicamente sin borrar las pruebas:',
          puntosClave: [
            '1) Documenta evidencias: Toma capturas del perfil, enlaces y mensajes antes de bloquear.',
            '2) Asegura o recupera el acceso: Cambia contraseñas, activa 2FA y avisa a tus contactos de confianza para que no caigan en estafas desde tu número.',
            '3) Reporta y busca respaldo adulto: Usa la denuncia oficial dentro de la plataforma e informa a tu familia o profesores del IPU ante cualquier amenaza o extorsión.',
          ],
        },
      ],
      quiz: [
        {
          id: 'q6-1',
          pregunta: '¿Qué describe con mayor exactitud el concepto de "huella digital"?',
          opciones: [
            'Únicamente el lector de huellas dactilares en la pantalla del teléfono',
            'El rastro permanente de datos, publicaciones, metadatos e interacciones que dejas cada vez que usas Internet y redes sociales',
            'Un archivo temporal que se borra solo al apagar el teléfono',
            'El tamaño de almacenamiento de tu tarjeta microSD',
          ],
          correcta: 1,
          explicacion:
            'Tu huella digital abarca tanto lo que compartes (fotos, mensajes) como los registros y metadatos generados al navegar.',
        },
        {
          id: 'q6-2',
          pregunta: '¿Por qué es riesgoso publicar historias en tiempo real mostrando el frente de tu escuela, tu horario fijo o documentos personales (oversharing)?',
          opciones: [
            'Porque reduce la memoria RAM del teléfono',
            'Porque expone tus rutinas, ubicación física y datos personales a desconocidos o atacantes para suplantación o acoso',
            'Porque hace que Internet funcione más lento',
            'Porque cambia automáticamente el idioma de tu cuenta',
          ],
          correcta: 1,
          explicacion:
            'La sobreexposición de rutinas, uniformes, ubicaciones y datos sensibles facilita tanto ataques físicos como ingeniería social dirigida.',
        },
        {
          id: 'q6-3',
          pregunta: '¿Qué ajuste básico en WhatsApp o Telegram impide que un atacante secuestre tu cuenta aunque logre leer tu SMS de activación?',
          opciones: [
            'Poner un fondo de chat oscuro',
            'Activar la Verificación en dos pasos (PIN propio dentro de la app de mensajería)',
            'Silenciar todos los grupos escolares',
            'Cambiar el tono de llamada',
          ],
          correcta: 1,
          explicacion:
            'El PIN de verificación en dos pasos dentro de WhatsApp o Telegram añade una contraseña adicional independiente del código SMS.',
        },
        {
          id: 'q6-4',
          pregunta: '¿Cómo se llama la práctica maliciosa de investigar y publicar en redes datos privados de una persona (dirección, teléfono real, familia) para intimidarla?',
          opciones: ['Cifrado simétrico', 'Doxing', 'Copia 3-2-1', 'Actualización OTA'],
          correcta: 1,
          explicacion:
            'El doxing consiste en exponer públicamente información privada de alguien sin su consentimiento para acosar o extorsionar.',
        },
        {
          id: 'q6-5',
          pregunta: 'Si en un grupo estudiantil circula un video o captura humillante de un compañero, ¿cuál es la conducta ética y segura?',
          opciones: [
            'Reenviarlo rápido a otros grupos para opinar',
            'No reenviarlo, rechazar el ciberacoso, reportar el contenido y apoyar o informar a un adulto/docente',
            'Descargarlo como estado de WhatsApp',
            'Cambiarle el título y subirlo a otra red',
          ],
          correcta: 1,
          explicacion:
            'Reenviar contenido humillante o íntimo sin permiso amplifica el daño del ciberacoso; frenar la difusión y reportar corta la agresión.',
        },
        {
          id: 'q6-6',
          pregunta: '¿Por qué conviene configurar en tus redes quién puede agregarte a grupos y ver tu foto de perfil como "Solo mis contactos"?',
          opciones: [
            'Para evitar que números desconocidos te metan en grupos de estafas, phishing o usen tu foto para suplantarte',
            'Para ahorrar espacio en la galería',
            'Para que tus contactos no puedan leer tareas',
            'Para desactivar el Bluetooth automáticamente',
          ],
          correcta: 0,
          explicacion:
            'Limitar foto, última conexión e invitaciones a contactos reduce enormemente el riesgo de suplantación y contacto no deseado.',
        },
        {
          id: 'q6-7',
          pregunta: 'Un "test de personalidad" en una red social te pide iniciar sesión con tu cuenta principal y conceder permiso para ver tu correo, lista de amigos y publicaciones privadas. ¿Qué debes hacer?',
          opciones: [
            'Aceptar todo porque el test parece divertido',
            'Rechazar los permisos: las apps virales suelen recolectar datos personales y contactos para spam o ingeniería social',
            'Compartir tu contraseña del correo en el formulario del test',
            'Usar la cuenta del profesor',
          ],
          correcta: 1,
          explicacion:
            'Aplicar el principio de mínimo privilegio en redes implica negar permisos excesivos a cuestionarios o apps externas dudosas.',
        },
        {
          id: 'q6-8',
          pregunta: 'ANÁLISIS CRÍTICO: Un estudiante borra hoy de Instagram una foto comprometedora que subió hace 10 minutos, convencido de que ya desapareció por completo de Internet. ¿Por qué esa idea es falsa desde el punto de vista de la huella digital?',
          opciones: [
            'Porque Instagram borra las cuentas automáticamente al eliminar una foto',
            'Porque durante esos 10 minutos otros usuarios pudieron capturar pantalla, reenviar la imagen o sistemas en caché pudieron indexarla, perdiendo el control absoluto tras publicarla',
            'Porque las fotos borradas se imprimen automáticamente',
            'Porque solo desaparecen si apagas el router Wi-Fi',
          ],
          correcta: 1,
          explicacion:
            'En Internet, una vez publicado un contenido pierdes control sobre copias locales, capturas o reenvíos hechos por terceros; pensar antes de publicar es la mejor defensa.',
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
        'Describe 3 medidas concretas que puedes aplicar hoy en tu teléfono o cuenta de estudios para proteger tu privacidad (ej. cambiar una clave débil, quitar permisos a apps o activar 2FA). Explica por qué cada medida reduce un riesgo.',
      fecha_entrega: 'Viernes · 23:55',
      puntos: 100,
    },
    {
      id: 'tarea-cib-2',
      curso_id: 'ciberseguridad-ipu',
      titulo: 'Tarea 2: Análisis de un mensaje sospechoso real',
      instrucciones:
        'Describe un mensaje sospechoso que hayas recibido o visto (por SMS, WhatsApp o correo) e indica al menos 2 señales de alerta que demuestran que es ingeniería social o phishing.',
      fecha_entrega: 'Próximo Martes · 23:55',
      puntos: 100,
    },
    {
      id: 'tarea-cib-3',
      curso_id: 'ciberseguridad-ipu',
      titulo: 'Tarea 3: Auditoría de protocolos seguros en tu navegación',
      instrucciones:
        'Revisa 2 sitios o aplicaciones que utilices para estudiar: indica si usan HTTPS, explica brevemente qué hace el protocolo DNS al abrirlos y por qué SFTP o SSH son más seguros que FTP o Telnet.',
      fecha_entrega: 'Próximo Viernes · 23:55',
      puntos: 100,
    },
    {
      id: 'tarea-cib-4',
      curso_id: 'ciberseguridad-ipu',
      titulo: 'Tarea 4: Verificación en dos pasos (2FA) y gestión de contraseñas',
      instrucciones:
        'Explica con tus palabras cómo funciona la verificación en dos pasos (2FA), indica 2 cuentas donde deberías activarla primero y propón un método práctico para crear contraseñas distintas y seguras sin olvidarlas.',
      fecha_entrega: 'Lunes · 23:55',
      puntos: 100,
    },
    {
      id: 'tarea-cib-5',
      curso_id: 'ciberseguridad-ipu',
      titulo: 'Tarea 5: Plan de respaldo 3-2-1 y respuesta ante incidentes',
      instrucciones:
        'Diseña un plan breve para proteger tu Proyecto Final aplicando la regla 3-2-1 (dónde guardarías tus 3 copias) y enumera 3 acciones inmediatas si detectas un acceso sospechoso en tu cuenta.',
      fecha_entrega: 'Miércoles · 23:55',
      puntos: 100,
    },
    {
      id: 'tarea-cib-6',
      curso_id: 'ciberseguridad-ipu',
      titulo: 'Tarea 6: Auditoría de huella digital y privacidad en redes sociales',
      instrucciones:
        'Revisa una red social o app de mensajería que uses (WhatsApp, Telegram, Instagram o TikTok): enumera 3 ajustes concretos de privacidad que revisarías (ej. foto de perfil, grupos, PIN 2FA, sesiones vinculadas) y explica cómo previenen el oversharing, el doxing o la suplantación.',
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
      '¡Bienvenidos al curso de Ciberseguridad del IPU Antonio López Fernández! Completen las Clases 1 a la 6 y respondan aquí: ¿cuál ha sido el mensaje sospechoso o riesgo en redes sociales más común que han visto en su teléfono, y cómo ayuda Moodle en nuestra escuela?',
  },
  {
    id: 'foro-2',
    curso_id: 'ciberseguridad-ipu',
    autor: 'Estudiante Ejemplo (12mo 1)',
    rol: 'estudiante',
    fecha: 'Hace 2 días',
    mensaje:
      'Profesor, la semana pasada me enviaron un enlace por WhatsApp diciendo que había ganado un bono de datos si reenviaba el mensaje a 5 grupos. No lo abrí porque parecía phishing.',
  },
];

export const INITIAL_SUBMISSIONS: Submission[] = [
  {
    id: 'sub-demo-1',
    tarea_id: 'tarea-cib-1',
    curso_id: 'ciberseguridad-ipu',
    estudiante_id: 2,
    estudiante_nombre: 'Estudiante Ejemplo (12mo 1)',
    texto:
      '1) Cambié mi clave de correo a una frase de 14 caracteres. 2) Quité permiso de ubicación a dos juegos que no lo necesitan. 3) Activé bloqueo con PIN de 6 dígitos en pantalla.',
    fecha: 'Ayer · 16:40',
    estado: 'Enviado para calificar',
  },
];

export const INITIAL_PARTICIPANTS: Participant[] = [
  { id: 1, nombre: 'Eduardo Sanamé Durán', usuario: 'profesor', rol: 'profesor', grupo: 'Docente Titular' },
  { id: 2, nombre: 'Grupo 12mo 1', usuario: '12mo 1', rol: 'estudiante', grupo: '12mo 1' },
  { id: 3, nombre: 'Grupo 12mo 2', usuario: '12mo 2', rol: 'estudiante', grupo: '12mo 2' },
  { id: 4, nombre: 'Grupo 12mo 3', usuario: '12mo 3', rol: 'estudiante', grupo: '12mo 3' },
  { id: 5, nombre: 'Grupo 12mo 4', usuario: '12mo 4', rol: 'estudiante', grupo: '12mo 4' },
];

export const PREGUNTA_4_TEXTO =
  '4. Práctica en Moodle (20 puntos de los 100 del proyecto → 8 pts en base 40): Interacción del equipo en el Aula Virtual resolviendo los 6 cuestionarios (~1.33 pts c/u = 8 pts, con penalización real ante fallos), entregando las 6 tareas autoevaluables (~1.33 pts c/u = 8 pts) y participando en el foro de debate (4 pts), adjuntando capturas reales en los anexos.';

export const PROJECT_REQUIRED_SECTIONS = [
  {
    titulo: '1. Portada completa y estética (10 pts · -3 pts si es hoja blanca)',
    detalle:
      'Obligatorio: Escuela (IPU Antonio López Fernández), título, grupo (12mo 1–4), equipo e integrantes, con diseño estético (no hoja blanca por defecto).',
  },
  {
    titulo: '2. Introducción coherente (10 pts)',
    detalle: 'Presenta el tema de la teleformación, el objetivo del trabajo y lo que aborda el desarrollo.',
  },
  {
    titulo: '3. Desarrollo amplio (Preguntas 1 a la 4 · 60 pts)',
    detalle:
      'Respuestas amplias y fundamentadas a las preguntas 1, 2 y 3 (40 pts) + Pregunta 4 (20/100 pts) obtenida desde los 6 Quizzes (8), 6 Tareas (8) y Foro (4) en este Moodle.',
  },
  {
    titulo: '4. Conclusiones y Recomendaciones coherentes (10 pts)',
    detalle:
      'Conclusiones derivadas del desarrollo y sugerencias concretas para aprovechar el Aula Virtual en el IPU Antonio López Fernández.',
  },
  {
    titulo: '5. Anexos propuestos y Bibliografía (10 pts)',
    detalle: 'Igual valor estructural que Introducción y Conclusiones: capturas de pantalla reales de su participación en esta app y fuentes consultadas.',
  },
] as const;

export const PROJECT_CLAVE_CHECK_ITEMS: Record<string, ProjectRubricCheckItem[]> = {
  estructura: [
    {
      id: 'portada',
      label: 'Portada completa (escuela, título, grupo, integrantes) y estética (no hoja blanca)',
      puntos: 4,
    },
    {
      id: 'introduccion',
      label: 'Introducción coherente con objetivo y contextualización',
      puntos: 4,
    },
    {
      id: 'conclusiones',
      label: 'Conclusiones y Recomendaciones coherentes y viables',
      puntos: 4,
    },
  ],
  contenido: [
    { id: 'preg1', label: 'Pregunta 1: Plataforma de teleformación y qué es Moodle', puntos: 5 },
    {
      id: 'preg2',
      label: 'Pregunta 2: Características de Moodle y métodos interactivos',
      puntos: 6,
    },
    { id: 'preg3', label: 'Pregunta 3: Uso en Cuba y relación con la brecha digital', puntos: 5 },
  ],
  anexos: [
    { id: 'preg4_lms', label: 'Pregunta 4 (20/100): Interacción en 6 Quizzes, 6 Tareas y Foro', puntos: 8 },
    { id: 'capturas', label: 'Anexos propuestos (capturas reales en Moodle) y Bibliografía', puntos: 4 },
  ],
  exposicion: [
    { id: 'participan', label: 'Participan los integrantes con dominio de su guión expositivo', puntos: 14 },
    { id: 'dominio', label: 'Explicación clara del proyecto sin leer textualmente', puntos: 14 },
    { id: 'fluidez', label: 'Coherencia, seguridad y buen manejo del tiempo', puntos: 7 },
  ],
  debate: [
    { id: 'respuestas', label: 'Responde con precisión a las preguntas del profesor', puntos: 15 },
    { id: 'argumentos', label: 'Argumenta y defiende su criterio durante la discusión oral', puntos: 10 },
  ],
  simulador: [
    { id: 'clases_pdf', label: 'Clases y materiales PDF estudiados en el Aula Virtual', puntos: 6 },
    { id: 'quiz_lab', label: 'Cuestionarios y Laboratorio de Ciberseguridad completados', puntos: 7 },
    { id: 'foro_tareas', label: 'Participación en Foro y entrega de Tareas / Proyecto', puntos: 7 },
  ],
};

export const FINAL_PROJECT_CLAVE_BASE: ProjectRubricCriterion[] = [
  {
    id: 'estructura',
    bloque: 'teoria',
    titulo: '1. Portada, Introducción, Conclusiones y Recomendaciones',
    descripcion: 'Portada estética, Introducción coherente, Conclusiones y Recomendaciones.',
    maxPuntos: 12,
    obtenidos: 12,
    motivoDescuento: '',
    checks: { portada: true, introduccion: true, conclusiones: true },
  },
  {
    id: 'contenido',
    bloque: 'teoria',
    titulo: '2. Preguntas 1, 2 y 3 (Contenido teórico)',
    descripcion: 'Respuestas fundamentadas sobre teleformación, Moodle, métodos interactivos y brecha digital en Cuba.',
    maxPuntos: 16,
    obtenidos: 16,
    motivoDescuento: '',
    checks: { preg1: true, preg2: true, preg3: true },
  },
  {
    id: 'anexos',
    bloque: 'teoria',
    titulo: '3. Pregunta 4 (8/40) + Anexos y Bibliografía (4/40)',
    descripcion: 'Nota automática de 5 Quizzes, 5 Tareas y Foro (20/100 → 8/40) más Anexos reales y Bibliografía (10/100 → 4/40).',
    maxPuntos: 12,
    obtenidos: 12,
    motivoDescuento: '',
    checks: { preg4_lms: true, capturas: true },
  },
  {
    id: 'exposicion',
    bloque: 'practica',
    titulo: '4. Exposición oral el día de la discusión',
    descripcion: 'Participación de los integrantes, dominio del tema, coherencia y fluidez al exponer.',
    maxPuntos: 35,
    obtenidos: 35,
    motivoDescuento: '',
    checks: { participan: true, dominio: true, fluidez: true },
  },
  {
    id: 'debate',
    bloque: 'practica',
    titulo: '5. Defensa oral y debate con el profesor',
    descripcion: 'Respuestas claras ante preguntas del profesor el día de la discusión oral.',
    maxPuntos: 25,
    obtenidos: 25,
    motivoDescuento: '',
    checks: { respuestas: true, argumentos: true },
  },
];

export const UPGRADED_APPS_SCRIPT_CODE = `/*************************************************
 * AULA VIRTUAL - IPU ANTONIO LÓPEZ FERNÁNDEZ (Code.gs v2.8)
 * Servidor blindado en Google Apps Script + Drive + Equipos + Eliminar/Reiniciar por ID + Limpieza total post-calificación
 * Prof. Eduardo Sanamé Durán
 *************************************************/

const ID_HOJA = '1gJYhxBmV1zI4vF0RkY-Od2L41IUV0oHr4I_BYYlS4Oc';
const CARPETA_DRIVE = 'Proyectos Finales IPU - Informatica 12mo';

function doGet(e) {
  return responderParametros((e && e.parameter) ? e.parameter : {});
}

function doPost(e) {
  let body = {};
  if (e && e.postData && e.postData.contents) {
    try {
      body = JSON.parse(e.postData.contents);
    } catch (err) {
      body = {};
    }
  }
  const params = Object.assign({}, (e && e.parameter) ? e.parameter : {}, body);
  return responderParametros(params);
}

function responderParametros(p) {
  let r;
  try {
    const activo = isServidorActivo();
    const epochActual = getServerEpoch();
    if (!activo) {
      if (p.accion === 'getServidorEstado') {
        r = getServidorEstado();
      } else if (p.accion === 'configurarServidorEstado') {
        r = configurarServidorEstado(p);
      } else if (p.accion === 'configurarBotonProfesor') {
        r = configurarBotonProfesor(p);
      } else if (p.accion === 'login') {
        const intento = login(p.usuario, p.clave);
        if (intento && intento.ok && intento.usuario && intento.usuario.rol === 'profesor') {
          r = intento;
        } else {
          r = {
            ok: false,
            servidorCerrado: true,
            serverEpoch: epochActual,
            error: 'Esta Aula Virtual fue desconectada del servidor por el profesor. No admite accesos ni envíos.'
          };
        }
      } else if (!esProfesorAutorizado(p)) {
        r = {
          ok: false,
          servidorCerrado: true,
          serverEpoch: epochActual,
          error: 'Esta Aula Virtual fue desconectada del servidor por el profesor. No admite accesos ni envíos.'
        };
      }
    }

    if (!r) {
      switch (p.accion) {
        case 'login':                    r = login(p.usuario, p.clave); break;
        case 'getCursos':                r = getCursos(p.usuarioId, p.rol); break;
        case 'crearCurso':               r = crearCurso(p); break;
        case 'getCursoDetalle':          r = getCursoDetalle(p.cursoId); break;
        case 'crearMaterial':            r = crearMaterial(p); break;
        case 'crearTarea':               r = crearTarea(p); break;
        case 'entregarTarea':            r = entregarTarea(p); break;
        case 'getEntregas':              r = getEntregas(p.cursoId, p.token, p.estudianteNombre); break;
        case 'calificarEntrega':         r = calificarEntrega(p); break;
        case 'publicarForo':             r = publicarForo(p); break;
        case 'eliminarForo':             r = eliminarForo(p); break;
        case 'crearEstudiante':          r = crearEstudiante(p); break;
        case 'getUsuarios':              r = getUsuarios(p); break;
        case 'cambiarClave':             r = cambiarClave(p); break;
        case 'cambiarClaveUsuario':      r = cambiarClaveUsuario(p); break;
        case 'registrarEquipoSesion':    r = registrarEquipoSesion(p); break;
        case 'getEquiposRegistro':       r = getEquiposRegistro(p); break;
        case 'reiniciarAvanceEquipo':    r = reiniciarAvanceEquipo(p); break;
        case 'quitarPenalizacionEquipo': r = quitarPenalizacionEquipo(p); break;
        case 'limpiarTodosRegistros':    r = limpiarTodosRegistros(p); break;
        case 'subirProyectoFinal':       r = subirProyectoFinal(p); break;
        case 'getProyectosFinales':      r = getProyectosFinales(p); break;
        case 'calificarProyectoFinal':   r = calificarProyectoFinal(p); break;
        case 'configurarSubidas':        r = configurarSubidas(p); break;
        case 'leerProyectoDrive':        r = leerProyectoDrive(p); break;
        case 'eliminarProyectoFinal':    r = eliminarProyectoFinal(p); break;
        case 'limpiarProyectosFinales':  r = limpiarProyectosFinales(p); break;
        case 'getServidorEstado':        r = getServidorEstado(); break;
        case 'configurarServidorEstado': r = configurarServidorEstado(p); break;
        case 'configurarBotonProfesor':  r = configurarBotonProfesor(p); break;
        default:                         r = { ok: false, error: 'Accion no valida' };
      }
    }
  } catch (err) {
    r = { ok: false, error: String(err) };
  }
  return ContentService
    .createTextOutput(JSON.stringify(r))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ---------- INTERRUPTOR MAESTRO DEL SERVIDOR Y CIERRE DE SESIONES ---------- */

function isServidorActivo() {
  const val = PropertiesService.getScriptProperties().getProperty('SERVIDOR_ACTIVO');
  return val !== 'false';
}

function getServerEpoch() {
  const props = PropertiesService.getScriptProperties();
  let ep = props.getProperty('SERVER_EPOCH');
  if (!ep) {
    ep = 'ep-1';
    props.setProperty('SERVER_EPOCH', ep);
  }
  return ep;
}

function rotarSecretosEstudiantes() {
  const props = PropertiesService.getScriptProperties();
  const nuevoEstSec = Utilities.getUuid() + '-' + Utilities.getUuid();
  const nuevoEpoch = 'ep-' + Date.now();
  props.setProperty('EST_SECRET', nuevoEstSec);
  props.setProperty('SERVER_EPOCH', nuevoEpoch);
  return nuevoEpoch;
}

function isBotonProfesorVisible() {
  const val = PropertiesService.getScriptProperties().getProperty('BOTON_PROFESOR_VISIBLE');
  return val !== 'false';
}

function getServidorEstado() {
  const cfg = getConfigSubidas();
  return {
    ok: true,
    serverVersion: 'v2.8',
    servidorActivo: isServidorActivo(),
    botonProfesorVisible: isBotonProfesorVisible(),
    serverEpoch: getServerEpoch(),
    fechaLimite: cfg.fechaLimite || ''
  };
}

function configurarServidorEstado(p) {
  if (!esProfesorAutorizado(p)) {
    return { ok: false, error: 'Solo el profesor autenticado puede conectar o desconectar el servidor.' };
  }
  const activo = p.activo === true || String(p.activo) === 'true';
  PropertiesService.getScriptProperties().setProperty('SERVIDOR_ACTIVO', activo ? 'true' : 'false');
  // Rotar secretos y epoch al desconectar o reconectar: destruye todas las sesiones previas en cualquier dispositivo
  const nuevoEpoch = rotarSecretosEstudiantes();
  return { ok: true, servidorActivo: activo, serverEpoch: nuevoEpoch };
}

function configurarBotonProfesor(p) {
  if (!esProfesorAutorizado(p)) {
    return { ok: false, error: 'Solo el profesor autenticado puede ocultar o mostrar el acceso docente.' };
  }
  const visible = p.visible === true || String(p.visible) === 'true';
  PropertiesService.getScriptProperties().setProperty('BOTON_PROFESOR_VISIBLE', visible ? 'true' : 'false');
  return { ok: true, botonProfesorVisible: visible };
}

/* ---------- SEGURIDAD, TOKENS Y CONTROL DE SUBIDAS ---------- */

function obtenerSecretoServidor(nombreProp) {
  const props = PropertiesService.getScriptProperties();
  let sec = props.getProperty(nombreProp);
  if (!sec) {
    sec = Utilities.getUuid() + '-' + Utilities.getUuid();
    props.setProperty(nombreProp, sec);
  }
  return sec;
}

function firmarToken(tipo, sujeto, diasValidez) {
  const exp = Date.now() + (1000 * 60 * 60 * 24 * diasValidez);
  const sujetoSeguro = String(sujeto || '').split(':').join('_');
  const carga = tipo + '|' + sujetoSeguro + '|' + exp;
  const sec = obtenerSecretoServidor(tipo === 'prof' ? 'PROF_SECRET' : 'EST_SECRET');
  const firma = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(carga, sec));
  return tipo + ':' + sujetoSeguro + ':' + exp + ':' + firma;
}

function verificarTokenFirmado(token, tipoEsperado) {
  const partes = String(token || '').split(':');
  if (partes.length !== 4 || partes[0] !== tipoEsperado) return null;
  const exp = Number(partes[2]);
  if (!exp || Date.now() > exp) return null;
  const carga = partes[0] + '|' + partes[1] + '|' + partes[2];
  const sec = obtenerSecretoServidor(tipoEsperado === 'prof' ? 'PROF_SECRET' : 'EST_SECRET');
  const esperada = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(carga, sec));
  if (partes[3] !== esperada) return null;
  return { sujeto: partes[1], exp: exp };
}

function emitirTokenProfesor(usuario) {
  const sujeto = String(usuario || 'profesor').trim() || 'profesor';
  const token = firmarToken('prof', sujeto, 7);
  PropertiesService.getScriptProperties().setProperty('PROF_TOKEN', token);
  return token;
}

function emitirTokenEstudiante(usuario) {
  const token = firmarToken('est', String(usuario || 'estudiante'), 14);
  CacheService.getScriptCache().put('tok_' + token, String(usuario || 'estudiante'), 21600);
  return token;
}

function esProfesorAutorizado(p) {
  if (!p || p.rol !== 'profesor') return false;
  const tok = String(p.token || '');
  if (!tok) return false;
  if (verificarTokenFirmado(tok, 'prof')) return true;
  const saved = PropertiesService.getScriptProperties().getProperty('PROF_TOKEN');
  return Boolean(saved && tok === saved);
}

function esUsuarioAutenticado(p) {
  if (esProfesorAutorizado(p)) return true;
  const tok = String((p && p.token) || '');
  if (!tok) return false;
  if (verificarTokenFirmado(tok, 'est')) return true;
  return Boolean(CacheService.getScriptCache().get('tok_' + tok));
}

function obtenerGrupoDeToken(p) {
  if (esProfesorAutorizado(p)) return '';
  const tok = String((p && p.token) || '');
  if (!tok) return '';
  const info = verificarTokenFirmado(tok, 'est');
  if (info && info.sujeto) return info.sujeto;
  return String(CacheService.getScriptCache().get('tok_' + tok) || '');
}

function sanitizarCelda(val) {
  const s = String(val === undefined || val === null ? '' : val);
  if (!s.length) return '';
  const ch = s.charAt(0);
  const code = s.charCodeAt(0);
  if (ch === '=' || ch === '+' || ch === '-' || ch === '@' || code === 9 || code === 13) {
    return "'" + s;
  }
  return s;
}

function limpiarTexto(val, maxLen) {
  return sanitizarCelda(String(val || '').trim().slice(0, maxLen || 1500));
}

function getUsuarios(p) {
  if (!esProfesorAutorizado(p)) {
    return { ok: false, error: 'Solo el profesor autenticado puede consultar usuarios.' };
  }
  const lista = tabla('usuarios').map(u => ({
    id: String(u.id),
    nombre: String(u.nombre || ''),
    usuario: String(u.usuario || ''),
    rol: String(u.rol || 'estudiante')
  }));
  return { ok: true, usuarios: lista };
}

function cambiarClaveUsuario(p) {
  if (!esProfesorAutorizado(p)) return { ok: false, error: 'Sesión docente no autorizada' };
  const objetivo = String(p.usuarioObjetivo || '').trim();
  if (!objetivo) return { ok: false, error: 'Indica el usuario o grupo a actualizar.' };
  const nueva = String(p.nuevaClave || '').trim();
  const norm = s => String(s || '').trim().toLowerCase().split(' ').join('');
  const esCuentaProf = norm(objetivo) === 'profesor' || tabla('usuarios').some(u => norm(u.usuario) === norm(objetivo) && String(u.rol) === 'profesor');
  const minLen = esCuentaProf ? 8 : 6;
  if (nueva.length < minLen) {
    return {
      ok: false,
      error: 'La contraseña para ' + objetivo + ' debe tener al menos ' + minLen + ' caracteres.'
    };
  }
  const h = ss().getSheetByName('usuarios');
  if (!h) return { ok: false, error: 'No existe la pestana: usuarios' };
  const valores = h.getDataRange().getValues();
  const cab = valores[0];
  const idxId = cab.indexOf('id');
  const idxUsuario = cab.indexOf('usuario');
  const idxClave = cab.indexOf('clave');
  for (let i = 1; i < valores.length; i++) {
    const rowUsuario = idxUsuario >= 0 ? String(valores[i][idxUsuario]) : '';
    const rowId = idxId >= 0 ? String(valores[i][idxId]) : '';
    if (norm(rowUsuario) === norm(objetivo) || (rowId && rowId === objetivo)) {
      h.getRange(i + 1, idxClave + 1).setValue(sanitizarCelda(nueva));
      return { ok: true, usuario: rowUsuario };
    }
  }
  return { ok: false, error: 'Usuario no encontrado en la hoja usuarios: ' + objetivo };
}

function cambiarClave(p) {
  if (!esProfesorAutorizado(p)) return { ok: false, error: 'Sesión docente no autorizada' };
  if (p.usuarioObjetivo) return cambiarClaveUsuario(p);
  const nueva = String(p.nuevaClave || '').trim();
  if (nueva.length < 8) return { ok: false, error: 'La contraseña debe tener al menos 8 caracteres' };
  const h = ss().getSheetByName('usuarios');
  if (!h) return { ok: false, error: 'No existe la pestana: usuarios' };
  const valores = h.getDataRange().getValues();
  const cab = valores[0];
  const idxRol = cab.indexOf('rol');
  const idxUsuario = cab.indexOf('usuario');
  const idxClave = cab.indexOf('clave');
  for (let i = 1; i < valores.length; i++) {
    if (String(valores[i][idxRol]) === 'profesor' || String(valores[i][idxUsuario]) === 'profesor') {
      h.getRange(i + 1, idxClave + 1).setValue(sanitizarCelda(nueva));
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
  const cfg = getConfigSubidas();
  const resp = {
    ok: true,
    usuario: { id: u.id, nombre: u.nombre, usuario: u.usuario, rol: u.rol },
    serverEpoch: getServerEpoch(),
    fechaLimite: cfg.fechaLimite || ''
  };
  if (u.rol === 'profesor') {
    resp.token = emitirTokenProfesor(u.usuario);
  } else {
    resp.token = emitirTokenEstudiante(u.usuario);
  }
  return resp;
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
  if (!esProfesorAutorizado(p)) return { ok: false, error: 'Solo el profesor autenticado puede crear cursos' };
  if (!p.titulo) return { ok: false, error: 'El título es obligatorio' };
  const id = nuevoId('cursos');
  insertar('cursos', {
    id: id,
    titulo: limpiarTexto(p.titulo, 120),
    descripcion: limpiarTexto(p.descripcion, 400),
    profesor_id: p.usuarioId
  });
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
  if (!esProfesorAutorizado(p)) return { ok: false, error: 'Solo el profesor autenticado puede agregar materiales' };
  const id = nuevoId('materiales');
  insertar('materiales', {
    id: id,
    curso_id: p.cursoId || 'ciberseguridad-ipu',
    titulo: limpiarTexto(p.titulo, 150),
    tipo: limpiarTexto(p.tipo || 'clase', 30),
    contenido: limpiarTexto(p.contenido, 4000)
  });
  return { ok: true, id: id };
}

function crearTarea(p) {
  if (!esProfesorAutorizado(p)) return { ok: false, error: 'Solo el profesor autenticado puede crear tareas' };
  const id = nuevoId('tareas');
  const pts = Math.max(1, Math.min(100, Number(p.puntos) || 100));
  insertar('tareas', {
    id: id,
    curso_id: p.cursoId || 'ciberseguridad-ipu',
    titulo: limpiarTexto(p.titulo, 150),
    instrucciones: limpiarTexto(p.instrucciones, 1500),
    fecha_entrega: limpiarTexto(p.fechaEntrega || 'Esta semana', 60),
    puntos: pts
  });
  return { ok: true, id: id };
}

function entregarTarea(p) {
  const id = nuevoId('entregas');
  const etiqueta = limpiarTexto(p.estudianteNombre || ('Estudiante ' + (p.grupo || '')), 80);
  const texto = limpiarTexto(p.texto, 2500);
  if (!texto) return { ok: false, error: 'El texto de entrega está vacío' };
  const esQuiz = String(p.tareaId || '').indexOf('quiz-') === 0;
  const tieneAuto = !esQuiz && p.puntosAuto !== undefined && p.puntosAuto !== null && String(p.puntosAuto).trim() !== '';
  insertar('entregas', {
    id: id,
    tarea_id: p.tareaId || 'tarea-cib-1',
    estudiante_id: p.estudianteId || '',
    texto: '[' + etiqueta + '] ' + texto,
    fecha: new Date().toLocaleString('es-ES'),
    estado: tieneAuto ? 'Calificado' : 'Enviado para calificar'
  });
  if (tieneAuto) {
    const ptsAuto = Math.max(0, Math.min(100, Number(p.puntosAuto) || 0));
    insertar('notas', {
      id: nuevoId('notas'),
      entrega_id: id,
      puntos: ptsAuto,
      retroalimentacion: limpiarTexto(p.retroAuto || 'Evaluación automática del Aula Virtual', 500)
    });
  }
  return { ok: true, id: id, estado: tieneAuto ? 'Calificado' : 'Enviado para calificar' };
}

function getEntregas(cursoId, token, estudianteNombre) {
  const esProf = esProfesorAutorizado({ rol: 'profesor', token: token });
  if (!esProf && !estudianteNombre) {
    return { ok: false, error: 'Se requiere identificación para consultar entregas' };
  }
  let entregas = tabla('entregas');
  if (cursoId && String(cursoId) !== 'all' && String(cursoId) !== 'ciberseguridad-ipu') {
    const tareas = tabla('tareas').filter(t => String(t.curso_id) === String(cursoId)).map(t => String(t.id));
    if (tareas.length > 0) {
      entregas = entregas.filter(e => tareas.includes(String(e.tarea_id)));
    }
  }
  const notas = tabla('notas');
  const usuarios = tabla('usuarios');
  let resultado = entregas.map(e => {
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
  if (!esProf) {
    const filtro = String(estudianteNombre).trim().toLowerCase();
    resultado = resultado.filter(r => String(r.estudiante_nombre).trim().toLowerCase() === filtro);
  }
  return { ok: true, entregas: resultado };
}

function calificarEntrega(p) {
  if (!esProfesorAutorizado(p)) return { ok: false, error: 'Solo el profesor autenticado puede calificar' };
  const pts = Math.max(0, Math.min(100, Number(p.puntos) || 0));
  const id = nuevoId('notas');
  insertar('notas', {
    id: id,
    entrega_id: p.entregaId,
    puntos: pts,
    retroalimentacion: limpiarTexto(p.retroalimentacion, 500)
  });
  return { ok: true, id: id };
}

function publicarForo(p) {
  let h = ss().getSheetByName('foro');
  if (!h) {
    h = ss().insertSheet('foro');
    h.appendRow(['id', 'curso_id', 'autor', 'rol', 'fecha', 'mensaje']);
  }
  const rolFinal = esProfesorAutorizado(p) ? 'profesor' : 'estudiante';
  const mensaje = limpiarTexto(p.mensaje, 1000);
  if (!mensaje) return { ok: false, error: 'Mensaje vacío' };
  const id = nuevoId('foro');
  insertar('foro', {
    id: id,
    curso_id: p.cursoId || 'ciberseguridad-ipu',
    autor: limpiarTexto(p.autor || 'Estudiante', 80),
    rol: rolFinal,
    fecha: new Date().toLocaleString('es-ES'),
    mensaje: mensaje
  });
  return { ok: true, id: id };
}

function eliminarForo(p) {
  if (!esProfesorAutorizado(p)) {
    return { ok: false, error: 'Solo el profesor autenticado puede moderar el foro.' };
  }
  const postId = String(p.postId || '').trim();
  if (!postId) return { ok: false, error: 'Falta el id del mensaje a eliminar.' };
  const h = ss().getSheetByName('foro');
  if (!h) return { ok: true };
  const valores = h.getDataRange().getValues();
  if (valores.length <= 1) return { ok: true };
  const cab = valores[0];
  const idxId = cab.indexOf('id');
  if (idxId < 0) return { ok: false, error: 'Columna id no encontrada en foro.' };
  for (let i = valores.length - 1; i >= 1; i--) {
    if (String(valores[i][idxId]) === postId) {
      h.deleteRow(i + 1);
      return { ok: true, postId: postId };
    }
  }
  return { ok: true, postId: postId };
}

function crearEstudiante(p) {
  if (!esProfesorAutorizado(p)) return { ok: false, error: 'Solo el profesor autenticado puede registrar estudiantes' };
  const id = nuevoId('usuarios');
  insertar('usuarios', {
    id: id,
    nombre: limpiarTexto(p.nombre, 80),
    usuario: limpiarTexto(p.usuario, 40),
    clave: sanitizarCelda(p.clave),
    rol: 'estudiante'
  });
  if (p.cursoId) {
    insertar('matriculas', { id: nuevoId('matriculas'), estudiante_id: id, curso_id: p.cursoId });
  }
  return { ok: true, id: id };
}

/* ---------- REGISTRO BLINDADO DE EQUIPOS, JEFES Y REINICIO DOCENTE ---------- */

function normTextoEquipo(s) {
  return String(s || '')
    .trim()
    .normalize('NFD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .replace(/\\s+/g, ' ')
    .toLowerCase();
}

function conjuntoIntegrantesEquipo(jefe, integrantes) {
  const items = (String(jefe || '') + ',' + String(integrantes || ''))
    .split(/[,;\\n]+/)
    .map(function (x) { return normTextoEquipo(x); })
    .filter(Boolean);
  const mapa = {};
  items.forEach(function (it) { mapa[it] = true; });
  return Object.keys(mapa).sort();
}

function asegurarPestanaEquipos() {
  let h = ss().getSheetByName('equipos_registro');
  const colsReq = ['id', 'grupo', 'equipo', 'jefe_equipo', 'integrantes', 'ultimo_acceso', 'fecha_registro', 'fecha_limite', 'reinicios', 'penalizacion_pts', 'ultimo_motivo'];
  if (!h) {
    h = ss().insertSheet('equipos_registro');
    h.appendRow(colsReq);
  } else {
    const cab = h.getRange(1, 1, 1, Math.max(1, h.getLastColumn())).getValues()[0] || [];
    const faltantes = colsReq.filter(function (colName) { return cab.indexOf(colName) < 0; });
    if (faltantes.length > 0) {
      faltantes.forEach(function (colName, idx) {
        h.getRange(1, cab.length + idx + 1).setValue(colName);
      });
    }
  }
  return h;
}

function contarEntregasEquipo(grupo, equipo) {
  const norm = function (s) { return String(s || '').trim().toLowerCase().split(' ').join(''); };
  const et1 = norm(grupo + '·' + equipo);
  const et2 = norm(grupo + equipo);
  const entregas = tabla('entregas');
  let count = 0;
  entregas.forEach(function (e) {
    const raw = String(e.texto || '');
    if (raw.indexOf('[') === 0) {
      const cierre = raw.indexOf(']');
      if (cierre > 1) {
        const tag = norm(raw.substring(1, cierre));
        if (tag === et1 || tag === et2 || (tag.indexOf(norm(grupo)) >= 0 && tag.indexOf(norm(equipo)) >= 0)) {
          count++;
        }
      }
    }
  });
  return count;
}

function registrarEquipoSesion(p) {
  if (!esUsuarioAutenticado(p)) {
    return { ok: false, error: 'Sesión no autenticada para registrar equipo.' };
  }
  const normCompact = function (s) { return String(s || '').trim().toLowerCase().split(' ').join(''); };
  const grupo = limpiarTexto(p.grupo || obtenerGrupoDeToken(p), 30);
  const equipo = limpiarTexto(p.equipo, 40);
  const jefe = limpiarTexto(p.jefeEquipo, 120);
  const integrantes = limpiarTexto(p.integrantes, 500);
  if (!grupo || !equipo || !jefe) {
    return { ok: false, error: 'Indica grupo, equipo y nombre del jefe de equipo.' };
  }
  const conjuntoNuevo = conjuntoIntegrantesEquipo(jefe, integrantes);
  if (conjuntoNuevo.length < 4 || conjuntoNuevo.length > 6) {
    return {
      ok: false,
      error: 'Cada equipo debe registrar entre 4 y 6 integrantes contando al Jefe de Equipo (tienes ' + conjuntoNuevo.length + ').'
    };
  }

  const h = asegurarPestanaEquipos();
  const valores = h.getDataRange().getValues();
  const cab = valores[0];
  const col = function (name) { return cab.indexOf(name); };
  const ahora = new Date().toLocaleString('es-ES');
  const cfg = getConfigSubidas();
  const fechaLimiteGlobal = cfg.fechaLimite ? new Date(cfg.fechaLimite).toLocaleDateString('es-ES') : 'Fin del período académico';

  let filaLibreIdx = -1;
  for (let i = 1; i < valores.length; i++) {
    const gRow = String(valores[i][col('grupo')] || '');
    const eRow = String(valores[i][col('equipo')] || '');
    const jRow = String(valores[i][col('jefe_equipo')] || '').trim();
    const intRow = String(valores[i][col('integrantes')] || '').trim();

    if (normCompact(gRow) === normCompact(grupo) && normCompact(eRow) === normCompact(equipo)) {
      if (!jRow) {
        filaLibreIdx = i + 1;
        continue;
      }
      const conjuntoExistente = conjuntoIntegrantesEquipo(jRow, intRow);
      const mismoJefe = normTextoEquipo(jRow) === normTextoEquipo(jefe);
      const mismosIntegrantes = conjuntoExistente.length === conjuntoNuevo.length &&
        conjuntoExistente.every(function (v, idx) { return v === conjuntoNuevo[idx]; });
      const limGuardada = col('fecha_limite') >= 0 ? String(valores[i][col('fecha_limite')] || '') : '';
      const fechaLimLabel = limGuardada || fechaLimiteGlobal;

      if (!mismoJefe || !mismosIntegrantes) {
        return {
          ok: false,
          registroBloqueado: true,
          fechaLimite: fechaLimLabel,
          jefeRegistrado: jRow,
          error: 'El registro de ' + grupo + ' · ' + equipo + ' ya está vigente hasta ' + fechaLimLabel + ' (Jefe: ' + jRow + '). No puedes modificar integrantes; solo el profesor puede reiniciar por un error justificado.'
        };
      }

      const fila = i + 1;
      h.getRange(fila, col('ultimo_acceso') + 1).setValue(ahora);
      const entregasCount = contarEntregasEquipo(grupo, equipo);
      const penalGuardada = col('penalizacion_pts') >= 0 ? (Number(valores[i][col('penalizacion_pts')]) || 0) : 0;
      return {
        ok: true,
        id: String(valores[i][col('id')]),
        actualizado: true,
        continuandoProgreso: true,
        registroVigente: true,
        fechaLimite: fechaLimLabel,
        entregasCount: entregasCount,
        penalizacionPts: penalGuardada
      };
    } else if (jRow && normCompact(gRow) === normCompact(grupo)) {
      // Evitar que el mismo jefe se registre en otro equipo distinto del mismo grupo
      if (normTextoEquipo(jRow) === normTextoEquipo(jefe)) {
        return {
          ok: false,
          registroBloqueado: true,
          error: jefe + ' ya tiene registro vigente en ' + grupo + ' · ' + eRow + '. Solo el profesor puede reiniciar ese registro.'
        };
      }
    }
  }

  if (filaLibreIdx > 0) {
    h.getRange(filaLibreIdx, col('jefe_equipo') + 1).setValue(jefe);
    h.getRange(filaLibreIdx, col('integrantes') + 1).setValue(integrantes);
    h.getRange(filaLibreIdx, col('ultimo_acceso') + 1).setValue(ahora);
    if (col('fecha_registro') >= 0) h.getRange(filaLibreIdx, col('fecha_registro') + 1).setValue(ahora);
    if (col('fecha_limite') >= 0) h.getRange(filaLibreIdx, col('fecha_limite') + 1).setValue(fechaLimiteGlobal);
    const penalPrev = col('penalizacion_pts') >= 0 ? (Number(valores[filaLibreIdx - 1][col('penalizacion_pts')]) || 0) : 0;
    return {
      ok: true,
      id: String(valores[filaLibreIdx - 1][col('id')]),
      actualizado: false,
      continuandoProgreso: false,
      registroVigente: true,
      fechaLimite: fechaLimiteGlobal,
      penalizacionPts: penalPrev
    };
  }

  const id = 'eq-' + Date.now();
  insertar('equipos_registro', {
    id: id,
    grupo: grupo,
    equipo: equipo,
    jefe_equipo: jefe,
    integrantes: integrantes,
    ultimo_acceso: ahora,
    fecha_registro: ahora,
    fecha_limite: fechaLimiteGlobal,
    reinicios: 0,
    penalizacion_pts: 0,
    ultimo_motivo: ''
  });
  return {
    ok: true,
    id: id,
    actualizado: false,
    continuandoProgreso: false,
    registroVigente: true,
    fechaLimite: fechaLimiteGlobal,
    penalizacionPts: 0
  };
}

function getEquiposRegistro(p) {
  if (!esProfesorAutorizado(p)) {
    return { ok: false, error: 'Solo el profesor autenticado puede consultar el registro de equipos.' };
  }
  asegurarPestanaEquipos();
  const filas = tabla('equipos_registro')
    .filter(function (f) {
      return String(f.jefe_equipo || '').trim() !== '' || (Number(f.penalizacion_pts) || 0) > 0;
    })
    .map(function (f) {
      const hasJefe = String(f.jefe_equipo || '').trim() !== '';
      const miembros = hasJefe ? conjuntoIntegrantesEquipo(f.jefe_equipo, f.integrantes) : [];
      return {
        id: String(f.id || ''),
        grupo: String(f.grupo || ''),
        equipo: String(f.equipo || ''),
        jefeEquipo: String(f.jefe_equipo || ''),
        integrantes: String(f.integrantes || ''),
        totalIntegrantes: miembros.length,
        ultimoAcceso: String(f.ultimo_acceso || ''),
        fechaRegistro: String(f.fecha_registro || ''),
        fechaLimite: String(f.fecha_limite || ''),
        reinicios: Number(f.reinicios) || 0,
        penalizacionPts: Number(f.penalizacion_pts) || 0,
        ultimoMotivoReinicio: String(f.ultimo_motivo || '')
      };
    });
  return { ok: true, equipos: filas };
}

function reescribirFilasConservadas(h, cab, filasConservadas) {
  const totalFilas = h.getLastRow();
  const totalCols = Math.max(1, cab.length, h.getLastColumn());
  if (totalFilas > 1) {
    h.getRange(2, 1, totalFilas - 1, totalCols).clearContent();
  }
  if (filasConservadas.length > 0) {
    h.getRange(2, 1, filasConservadas.length, cab.length).setValues(filasConservadas);
  }
}

function reiniciarAvanceEquipo(p) {
  if (!esProfesorAutorizado(p)) {
    return { ok: false, serverVersion: 'v2.8', error: 'Solo el profesor autenticado puede reiniciar o eliminar el registro de un equipo.' };
  }
  const norm = function (s) {
    return String(s || '')
      .trim()
      .normalize('NFD')
      .replace(/[\\u0300-\\u036f]/g, '')
      .toLowerCase()
      .replace(/\\s+/g, '');
  };
  const toIdMap = function (raw) {
    const map = {};
    String(raw || '')
      .split(',')
      .map(function (x) { return x.trim(); })
      .filter(Boolean)
      .forEach(function (id) { map[id] = true; });
    return map;
  };
  const regIdMap = toIdMap(p.registryIds);
  const subIdMap = toIdMap(p.submissionIds);
  const forumIdMap = toIdMap(p.forumIds);
  const projIdMap = toIdMap(p.projectIds);
  const hasExplicitIds =
    Object.keys(regIdMap).length > 0 ||
    Object.keys(subIdMap).length > 0 ||
    Object.keys(forumIdMap).length > 0 ||
    Object.keys(projIdMap).length > 0;

  const grupo = String(p.grupo || '').trim();
  const equipo = String(p.equipo || '').trim();
  if ((!grupo || !equipo) && !hasExplicitIds) {
    return { ok: false, serverVersion: 'v2.8', error: 'Indica grupo y equipo.' };
  }
  const rawModo = String(p.modo || '').trim().toLowerCase();
  const esProbando = rawModo === 'probando';
  const esJustificado =
    esProbando ||
    rawModo === 'justificado' ||
    (rawModo === '' && (p.justificado === true || String(p.justificado) === 'true'));
  const modoFinal = esProbando ? 'probando' : (esJustificado ? 'justificado' : 'injustificado');
  const deltaPenal = esJustificado ? 0 : 2;
  const motivoLabel = modoFinal;

  const grupoNorm = norm(grupo);
  const equipoNorm = norm(equipo);
  const esSinGrupo = !grupoNorm || grupoNorm === 'singrupo';
  const esSinEquipo = !equipoNorm || equipoNorm === 'sinequipo';
  const etiquetaNorm = norm(grupo + '·' + equipo);
  const etiquetaAltNorm = norm(grupo + equipo);
  const matchesTeamTag = function (txtNorm) {
    if (!txtNorm || esSinGrupo) return false;
    if (esSinEquipo) {
      const idxG = txtNorm.indexOf(grupoNorm);
      if (idxG < 0) return false;
      const nextG = txtNorm.charAt(idxG + grupoNorm.length);
      if (nextG && '0123456789'.indexOf(nextG) >= 0) return false;
      return !/equipo[1-8]/.test(txtNorm);
    }
    const idx1 = txtNorm.indexOf(etiquetaNorm);
    if (idx1 >= 0) {
      const nextCh = txtNorm.charAt(idx1 + etiquetaNorm.length);
      if (!nextCh || '0123456789'.indexOf(nextCh) < 0) return true;
    }
    const idx2 = txtNorm.indexOf(etiquetaAltNorm);
    if (idx2 >= 0) {
      const nextCh2 = txtNorm.charAt(idx2 + etiquetaAltNorm.length);
      if (!nextCh2 || '0123456789'.indexOf(nextCh2) < 0) return true;
    }
    const idxE = txtNorm.indexOf(equipoNorm);
    if (txtNorm.indexOf(grupoNorm) >= 0 && idxE >= 0) {
      const nextCh3 = txtNorm.charAt(idxE + equipoNorm.length);
      if (!nextCh3 || '0123456789'.indexOf(nextCh3) < 0) return true;
    }
    return false;
  };
  const matchesGroupTeamCols = function (gVal, eVal) {
    if (esSinGrupo) return false;
    const gN = norm(gVal);
    const eN = norm(eVal);
    if (gN !== grupoNorm) return false;
    if (eN === equipoNorm) return true;
    if (esSinEquipo) {
      return !eN || eN === 'sinequipo' || !/equipo[1-8]/.test(eN);
    }
    const idxE = eN.indexOf(equipoNorm);
    if (idxE >= 0) {
      const nextCh = eN.charAt(idxE + equipoNorm.length);
      if (!nextCh || '0123456789'.indexOf(nextCh) < 0) return true;
    }
    return false;
  };

  const usuariosPorId = {};
  tabla('usuarios').forEach(function (u) {
    usuariosPorId[String(u.id)] = String(u.nombre || '');
  });

  const hEnt = ss().getSheetByName('entregas');
  const deletedEntregaIds = {};
  let entregasEliminadas = 0;
  if (hEnt) {
    const valEnt = hEnt.getDataRange().getValues();
    if (valEnt.length > 1) {
      const cabEnt = valEnt[0];
      const idxId = cabEnt.indexOf('id');
      const idxEstId = cabEnt.indexOf('estudiante_id');
      const idxTexto = cabEnt.indexOf('texto');
      const keptEnt = [];
      for (let i = 1; i < valEnt.length; i++) {
        const entId = idxId >= 0 ? String(valEnt[i][idxId] || '').trim() : '';
        const rawTxt = idxTexto >= 0 ? String(valEnt[i][idxTexto] || '') : '';
        let tag = '';
        const trimmedTxt = rawTxt.trim();
        if (trimmedTxt.indexOf('[') === 0) {
          const cierre = trimmedTxt.indexOf(']');
          if (cierre > 1) tag = trimmedTxt.substring(1, cierre);
        }
        const tagNorm = norm(tag);
        const estIdRow = idxEstId >= 0 ? String(valEnt[i][idxEstId] || '').trim() : '';
        const fallbackNombre = (!tagNorm && estIdRow && usuariosPorId[estIdRow]) ? norm(usuariosPorId[estIdRow]) : '';
        const matchedById = Boolean(entId && subIdMap[entId]);
        const matchedByTag = Boolean((tagNorm && matchesTeamTag(tagNorm)) || (fallbackNombre && matchesTeamTag(fallbackNombre)));
        if (matchedById || matchedByTag) {
          if (entId) deletedEntregaIds[entId] = true;
          entregasEliminadas++;
        } else {
          keptEnt.push(valEnt[i]);
        }
      }
      if (entregasEliminadas > 0) {
        reescribirFilasConservadas(hEnt, cabEnt, keptEnt);
      }
    }
  }

  const hNot = ss().getSheetByName('notas');
  if (hNot && Object.keys(deletedEntregaIds).length > 0) {
    const valNot = hNot.getDataRange().getValues();
    if (valNot.length > 1) {
      const cabNot = valNot[0];
      const idxEntId = cabNot.indexOf('entrega_id');
      const keptNot = [];
      let notasEliminadas = 0;
      for (let i = 1; i < valNot.length; i++) {
        const eId = idxEntId >= 0 ? String(valNot[i][idxEntId] || '').trim() : '';
        if (deletedEntregaIds[eId]) {
          notasEliminadas++;
        } else {
          keptNot.push(valNot[i]);
        }
      }
      if (notasEliminadas > 0) {
        reescribirFilasConservadas(hNot, cabNot, keptNot);
      }
    }
  }

  if (esProbando) {
    const hForo = ss().getSheetByName('foro');
    if (hForo) {
      const valForo = hForo.getDataRange().getValues();
      if (valForo.length > 1) {
        const cabForo = valForo[0];
        const idxFId = cabForo.indexOf('id');
        const idxAutor = cabForo.indexOf('autor');
        if (idxAutor >= 0 || idxFId >= 0) {
          const keptForo = [];
          let foroEliminados = 0;
          for (let i = 1; i < valForo.length; i++) {
            const fId = idxFId >= 0 ? String(valForo[i][idxFId] || '').trim() : '';
            const autorNorm = idxAutor >= 0 ? norm(valForo[i][idxAutor]) : '';
            if ((fId && forumIdMap[fId]) || matchesTeamTag(autorNorm)) {
              foroEliminados++;
            } else {
              keptForo.push(valForo[i]);
            }
          }
          if (foroEliminados > 0) {
            reescribirFilasConservadas(hForo, cabForo, keptForo);
          }
        }
      }
    }

    const hProj = ss().getSheetByName('proyectos_finales');
    if (hProj) {
      const valProj = hProj.getDataRange().getValues();
      if (valProj.length > 1) {
        const cabProj = valProj[0];
        const idxPId = cabProj.indexOf('id');
        const idxPG = cabProj.indexOf('grupo');
        const idxPE = cabProj.indexOf('equipo');
        const idxFileId = cabProj.indexOf('archivo_id');
        if ((idxPG >= 0 && idxPE >= 0) || idxPId >= 0) {
          const keptProj = [];
          let projEliminados = 0;
          for (let i = 1; i < valProj.length; i++) {
            const pId = idxPId >= 0 ? String(valProj[i][idxPId] || '').trim() : '';
            const matchProj =
              Boolean(pId && projIdMap[pId]) ||
              (idxPG >= 0 && idxPE >= 0 && matchesGroupTeamCols(valProj[i][idxPG], valProj[i][idxPE]));
            if (matchProj) {
              projEliminados++;
              const fileId = idxFileId >= 0 ? String(valProj[i][idxFileId] || '') : '';
              if (fileId) {
                try {
                  const archivo = DriveApp.getFileById(fileId);
                  if (esArchivoDeCarpetaProyectos(archivo)) {
                    archivo.setTrashed(true);
                  }
                } catch (err) {
                  // Ignorar si ya fue eliminado en Drive
                }
              }
            } else {
              keptProj.push(valProj[i]);
            }
          }
          if (projEliminados > 0) {
            reescribirFilasConservadas(hProj, cabProj, keptProj);
          }
        }
      }
    }
  }

  const hEq = asegurarPestanaEquipos();
  const valEq = hEq.getDataRange().getValues();
  let penalTotal = esProbando ? 0 : deltaPenal;
  let encontrado = false;
  if (valEq.length > 1) {
    const cabEq = valEq[0];
    const idxEqId = cabEq.indexOf('id');
    const idxG = cabEq.indexOf('grupo');
    const idxE = cabEq.indexOf('equipo');
    const idxJ = cabEq.indexOf('jefe_equipo');
    const idxI = cabEq.indexOf('integrantes');
    const idxR = cabEq.indexOf('reinicios');
    const idxPen = cabEq.indexOf('penalizacion_pts');
    const idxMot = cabEq.indexOf('ultimo_motivo');
    if (esProbando) {
      const keptEq = [];
      let eqEliminados = 0;
      for (let i = 1; i < valEq.length; i++) {
        const eqId = idxEqId >= 0 ? String(valEq[i][idxEqId] || '').trim() : '';
        const matchEq =
          Boolean(eqId && regIdMap[eqId]) ||
          (idxG >= 0 && idxE >= 0 && matchesGroupTeamCols(valEq[i][idxG], valEq[i][idxE]));
        if (matchEq) {
          encontrado = true;
          eqEliminados++;
        } else {
          keptEq.push(valEq[i]);
        }
      }
      if (eqEliminados > 0) {
        reescribirFilasConservadas(hEq, cabEq, keptEq);
      }
    } else {
      for (let i = valEq.length - 1; i >= 1; i--) {
        const eqId = idxEqId >= 0 ? String(valEq[i][idxEqId] || '').trim() : '';
        const matchEq =
          Boolean(eqId && regIdMap[eqId]) ||
          (idxG >= 0 && idxE >= 0 && matchesGroupTeamCols(valEq[i][idxG], valEq[i][idxE]));
        if (matchEq) {
          encontrado = true;
          const curR = idxR >= 0 ? (Number(valEq[i][idxR]) || 0) : 0;
          const curPen = idxPen >= 0 ? (Number(valEq[i][idxPen]) || 0) : 0;
          penalTotal = curPen + deltaPenal;
          if (idxJ >= 0) hEq.getRange(i + 1, idxJ + 1).setValue('');
          if (idxI >= 0) hEq.getRange(i + 1, idxI + 1).setValue('');
          if (idxR >= 0) hEq.getRange(i + 1, idxR + 1).setValue(curR + 1);
          if (idxPen >= 0) hEq.getRange(i + 1, idxPen + 1).setValue(penalTotal);
          if (idxMot >= 0) hEq.getRange(i + 1, idxMot + 1).setValue(motivoLabel);
        }
      }
    }
  }
  if (!esProbando && !encontrado && deltaPenal > 0) {
    insertar('equipos_registro', {
      id: 'eq-' + Date.now(),
      grupo: grupo,
      equipo: equipo,
      jefe_equipo: '',
      integrantes: '',
      ultimo_acceso: new Date().toLocaleString('es-ES'),
      fecha_registro: '',
      fecha_limite: '',
      reinicios: 1,
      penalizacion_pts: deltaPenal,
      ultimo_motivo: motivoLabel
    });
  }

  SpreadsheetApp.flush();
  return {
    ok: true,
    serverVersion: 'v2.8',
    entregasEliminadas: entregasEliminadas,
    modo: modoFinal,
    justificado: esJustificado,
    penalizacionPts: esProbando ? 0 : penalTotal
  };
}

function quitarPenalizacionEquipo(p) {
  if (!esProfesorAutorizado(p)) {
    return { ok: false, error: 'Solo el profesor autenticado puede retirar una penalización.' };
  }
  const norm = function (s) { return String(s || '').trim().toLowerCase().replace(/\\s+/g, ''); };
  const grupo = String(p.grupo || '').trim();
  const equipo = String(p.equipo || '').trim();
  const hEq = asegurarPestanaEquipos();
  const valEq = hEq.getDataRange().getValues();
  if (valEq.length > 1) {
    const cabEq = valEq[0];
    const idxG = cabEq.indexOf('grupo');
    const idxE = cabEq.indexOf('equipo');
    const idxPen = cabEq.indexOf('penalizacion_pts');
    const idxMot = cabEq.indexOf('ultimo_motivo');
    for (let i = 1; i < valEq.length; i++) {
      if (norm(valEq[i][idxG]) === norm(grupo) && norm(valEq[i][idxE]) === norm(equipo)) {
        if (idxPen >= 0) hEq.getRange(i + 1, idxPen + 1).setValue(0);
        if (idxMot >= 0) hEq.getRange(i + 1, idxMot + 1).setValue('justificado');
      }
    }
  }
  return { ok: true, serverVersion: 'v2.8', penalizacionPts: 0 };
}

function limpiarTodosRegistros(p) {
  if (!esProfesorAutorizado(p)) {
    return { ok: false, serverVersion: 'v2.8', error: 'Solo el profesor autenticado puede borrar todos los registros.' };
  }

  let eqBorrados = 0;
  let entBorradas = 0;
  let notasBorradas = 0;
  let foroBorrados = 0;
  let projBorrados = 0;

  const hEq = asegurarPestanaEquipos();
  const valEq = hEq.getDataRange().getValues();
  if (valEq.length > 1) {
    eqBorrados = valEq.length - 1;
    reescribirFilasConservadas(hEq, valEq[0], []);
  }

  const hEnt = ss().getSheetByName('entregas');
  if (hEnt) {
    const valEnt = hEnt.getDataRange().getValues();
    if (valEnt.length > 1) {
      entBorradas = valEnt.length - 1;
      reescribirFilasConservadas(hEnt, valEnt[0], []);
    }
  }

  const hNot = ss().getSheetByName('notas');
  if (hNot) {
    const valNot = hNot.getDataRange().getValues();
    if (valNot.length > 1) {
      notasBorradas = valNot.length - 1;
      reescribirFilasConservadas(hNot, valNot[0], []);
    }
  }

  const hForo = ss().getSheetByName('foro');
  if (hForo) {
    const valForo = hForo.getDataRange().getValues();
    if (valForo.length > 1) {
      const cabForo = valForo[0];
      const idxRol = cabForo.indexOf('rol');
      const keptForo = [];
      for (let i = 1; i < valForo.length; i++) {
        const rolRow = idxRol >= 0 ? String(valForo[i][idxRol] || '').trim().toLowerCase() : '';
        if (rolRow === 'profesor') {
          keptForo.push(valForo[i]);
        } else {
          foroBorrados++;
        }
      }
      if (foroBorrados > 0) {
        reescribirFilasConservadas(hForo, cabForo, keptForo);
      }
    }
  }

  const hProj = ss().getSheetByName('proyectos_finales');
  if (hProj) {
    const valProj = hProj.getDataRange().getValues();
    if (valProj.length > 1) {
      const cabProj = valProj[0];
      const idxFileId = cabProj.indexOf('archivo_id');
      projBorrados = valProj.length - 1;
      if (idxFileId >= 0) {
        for (let i = 1; i < valProj.length; i++) {
          const fileId = String(valProj[i][idxFileId] || '');
          if (fileId) {
            try {
              const archivo = DriveApp.getFileById(fileId);
              if (esArchivoDeCarpetaProyectos(archivo)) {
                archivo.setTrashed(true);
              }
            } catch (err) {
              // Ignorar si ya fue eliminado en Drive
            }
          }
        }
      }
      reescribirFilasConservadas(hProj, cabProj, []);
    }
  }

  const nuevoEpoch = rotarSecretosEstudiantes();
  SpreadsheetApp.flush();
  return {
    ok: true,
    serverVersion: 'v2.8',
    serverEpoch: nuevoEpoch,
    limpiados: {
      equipos: eqBorrados,
      entregas: entBorradas,
      notas: notasBorradas,
      foro: foroBorrados,
      proyectos: projBorrados
    }
  };
}

/* ---------- PROYECTO FINAL EN GOOGLE DRIVE (WORD / PDF / PPT) ---------- */

function obtenerOCrearCarpetaProyectos() {
  const it = DriveApp.getFoldersByName(CARPETA_DRIVE);
  if (it.hasNext()) return it.next();
  return DriveApp.createFolder(CARPETA_DRIVE);
}

function asegurarPestanaProyectos() {
  let h = ss().getSheetByName('proyectos_finales');
  if (!h) {
    h = ss().insertSheet('proyectos_finales');
    h.appendRow([
      'id', 'curso_id', 'grupo', 'equipo', 'integrantes', 'subido_por', 'comentario',
      'archivo_id', 'archivo_nombre', 'archivo_url', 'archivo_tipo', 'archivo_tamano',
      'evidencia_moodle', 'fecha', 'estado',
      'nota_teoria', 'nota_practica', 'nota_total', 'clave_json', 'retroalimentacion'
    ]);
  }
  return h;
}

function getConfigSubidas() {
  const props = PropertiesService.getScriptProperties();
  const abiertaRaw = props.getProperty('SUBIDA_ABIERTA');
  const fechaLimite = props.getProperty('SUBIDA_FECHA_LIMITE') || '';
  const maxRaw = props.getProperty('SUBIDA_MAX_GRUPO');
  const maxPorGrupo = maxRaw !== null && maxRaw !== '' ? Math.max(0, Number(maxRaw) || 0) : 8;
  const cerradosRaw = props.getProperty('SUBIDA_GRUPOS_CERRADOS') || '[]';
  let gruposCerrados = [];
  try {
    const parsed = JSON.parse(cerradosRaw);
    if (Array.isArray(parsed)) gruposCerrados = parsed.map(x => String(x));
  } catch (err) {
    gruposCerrados = [];
  }
  return {
    abierta: abiertaRaw !== 'false',
    fechaLimite: fechaLimite,
    maxPorGrupo: maxPorGrupo,
    gruposCerrados: gruposCerrados
  };
}

function configurarSubidas(p) {
  if (!esProfesorAutorizado(p)) {
    return { ok: false, error: 'Solo el profesor autenticado puede controlar las subidas.' };
  }
  const props = PropertiesService.getScriptProperties();
  const abierta = p.abierta === true || String(p.abierta) === 'true';
  const fechaLimite = String(p.fechaLimite || '').trim().slice(0, 40);
  const maxPorGrupo = Math.max(0, Math.min(30, Number(p.maxPorGrupo !== undefined ? p.maxPorGrupo : 8) || 0));
  let gruposCerrados = [];
  if (Array.isArray(p.gruposCerrados)) {
    gruposCerrados = p.gruposCerrados.map(x => String(x));
  } else if (typeof p.gruposCerrados === 'string' && p.gruposCerrados.trim()) {
    try {
      const parsed = JSON.parse(p.gruposCerrados);
      if (Array.isArray(parsed)) gruposCerrados = parsed.map(x => String(x));
    } catch (err) {
      gruposCerrados = [];
    }
  }
  props.setProperty('SUBIDA_ABIERTA', abierta ? 'true' : 'false');
  props.setProperty('SUBIDA_FECHA_LIMITE', fechaLimite);
  props.setProperty('SUBIDA_MAX_GRUPO', String(maxPorGrupo));
  props.setProperty('SUBIDA_GRUPOS_CERRADOS', JSON.stringify(gruposCerrados));
  return { ok: true, configSubidas: getConfigSubidas() };
}

function subirProyectoFinal(p) {
  if (!esUsuarioAutenticado(p)) {
    return { ok: false, error: 'Inicia sesión con la contraseña de tu grupo en el servidor para subir archivos.' };
  }
  const esProf = esProfesorAutorizado(p);
  const norm = s => String(s || '').trim().toLowerCase().split(' ').join('');
  const grupoToken = obtenerGrupoDeToken(p);
  const grupoFinal = (!esProf && grupoToken) ? grupoToken : String(p.grupo || '').trim();

  if (!esProf && grupoToken && norm(p.grupo) && norm(p.grupo) !== norm(grupoToken)) {
    return { ok: false, error: 'Solo puedes subir el proyecto para tu propio grupo (' + grupoToken + ').' };
  }

  const cfg = getConfigSubidas();
  if (!cfg.abierta) {
    return { ok: false, error: 'El profesor cerró la subida de proyectos en este momento.' };
  }
  const grupoBloqueado = cfg.gruposCerrados.some(g => norm(g) === norm(grupoFinal));
  if (grupoBloqueado) {
    return { ok: false, error: 'El profesor cerró temporalmente las subidas para el grupo ' + grupoFinal + '.' };
  }
  if (cfg.fechaLimite) {
    const limiteMs = Date.parse(cfg.fechaLimite);
    if (!isNaN(limiteMs) && Date.now() > limiteMs) {
      return { ok: false, error: 'El plazo límite de entrega configurado por el profesor ya venció.' };
    }
  }
  if (!grupoFinal || !p.equipo || !p.integrantes) {
    return { ok: false, error: 'Indica grupo, número de equipo e integrantes.' };
  }
  if (!p.archivoBase64 || !p.archivoNombre) {
    return { ok: false, error: 'Adjunta un archivo Word, PDF o PowerPoint.' };
  }

  asegurarPestanaProyectos();
  const existentes = tabla('proyectos_finales').filter(f => norm(f.grupo) === norm(grupoFinal));
  if (cfg.maxPorGrupo > 0 && existentes.length >= cfg.maxPorGrupo) {
    return {
      ok: false,
      error: 'El grupo ' + grupoFinal + ' ya alcanzó el límite de ' + cfg.maxPorGrupo + ' entregas permitidas. Contacta al profesor si hace falta liberar un espacio.'
    };
  }
  const equipoYaSubio = existentes.some(f => norm(f.equipo) === norm(p.equipo));
  if (equipoYaSubio) {
    return {
      ok: false,
      error: 'Ya existe una entrega registrada para ' + String(p.equipo).trim() + ' de ' + grupoFinal + '. Si necesitan reemplazar el archivo, pídanle al profesor que elimine la entrega anterior.'
    };
  }

  const nombreOrig = String(p.archivoNombre).trim();
  const lower = nombreOrig.toLowerCase();
  const extPermitida =
    lower.endsWith('.pdf') ||
    lower.endsWith('.docx') ||
    lower.endsWith('.doc') ||
    lower.endsWith('.pptx') ||
    lower.endsWith('.ppt');
  if (!extPermitida) {
    return { ok: false, error: 'Formato no permitido. Usa Word (.doc/.docx), PDF o PowerPoint (.ppt/.pptx).' };
  }

  const bytes = Utilities.base64Decode(String(p.archivoBase64));
  if (bytes.length > 6 * 1024 * 1024) {
    return { ok: false, error: 'El archivo supera el límite de 6 MB.' };
  }

  const mime = String(p.archivoTipo || 'application/octet-stream');
  const prefijoGrupo = String(grupoFinal).trim().split(' ').join('');
  const nombreSeguro = prefijoGrupo + '_' + String(p.equipo).trim().slice(0, 30) + '_' + nombreOrig.slice(0, 80);

  const carpeta = obtenerOCrearCarpetaProyectos();
  const blob = Utilities.newBlob(bytes, mime, nombreSeguro);
  // Privado: solo el propietario de Google Drive (el profesor) puede abrir y leer este archivo
  const archivo = carpeta.createFile(blob);

  const id = 'pf-' + Date.now();
  const fecha = new Date().toLocaleString('es-ES');
  const urlArchivo = archivo.getUrl();
  const archivoId = archivo.getId();

  insertar('proyectos_finales', {
    id: id,
    curso_id: p.cursoId || 'ciberseguridad-ipu',
    grupo: limpiarTexto(grupoFinal, 30),
    equipo: limpiarTexto(p.equipo, 80),
    integrantes: limpiarTexto(p.integrantes, 300),
    subido_por: limpiarTexto(p.subidoPor || p.integrantes, 100),
    comentario: limpiarTexto(p.comentario || '', 400),
    archivo_id: archivoId,
    archivo_nombre: limpiarTexto(nombreOrig, 120),
    archivo_url: urlArchivo,
    archivo_tipo: limpiarTexto(mime, 100),
    archivo_tamano: limpiarTexto(p.archivoTamano || '', 30),
    evidencia_moodle: String(p.evidenciaMoodle || '{}').slice(0, 1500),
    fecha: fecha,
    estado: 'Enviado para calificar',
    nota_teoria: '',
    nota_practica: '',
    nota_total: '',
    clave_json: '[]',
    retroalimentacion: ''
  });

  return { ok: true, id: id, fecha: fecha };
}

function getProyectosFinales(p) {
  const esProf = esProfesorAutorizado({ rol: 'profesor', token: p.token });
  const cfg = getConfigSubidas();
  if (!esProf && !p.grupo) {
    return { ok: true, proyectos: [], configSubidas: cfg };
  }
  asegurarPestanaProyectos();
  let filas = tabla('proyectos_finales');
  if (!esProf && p.grupo) {
    const gNorm = String(p.grupo).trim().toLowerCase().split(' ').join('');
    filas = filas.filter(f => String(f.grupo || '').trim().toLowerCase().split(' ').join('') === gNorm);
  }
  const proyectos = filas.map(f => ({
    id: String(f.id),
    curso_id: f.curso_id,
    grupo: String(f.grupo || ''),
    equipo: String(f.equipo || ''),
    integrantes: String(f.integrantes || ''),
    subido_por: String(f.subido_por || ''),
    comentario: String(f.comentario || ''),
    archivo_id: esProf ? String(f.archivo_id || '') : '',
    archivo_nombre: String(f.archivo_nombre || ''),
    archivo_url: esProf ? String(f.archivo_url || '') : '',
    archivo_preview_url: (esProf && f.archivo_id) ? ('https://drive.google.com/file/d/' + String(f.archivo_id) + '/preview') : '',
    archivo_download_url: (esProf && f.archivo_id) ? ('https://drive.google.com/uc?export=download&id=' + String(f.archivo_id)) : '',
    archivo_tipo: String(f.archivo_tipo || ''),
    archivo_tamano: String(f.archivo_tamano || ''),
    evidencia_moodle: String(f.evidencia_moodle || '{}'),
    fecha: String(f.fecha || ''),
    estado: String(f.estado || 'Enviado para calificar'),
    nota_teoria: f.nota_teoria !== '' ? Number(f.nota_teoria) : null,
    nota_practica: f.nota_practica !== '' ? Number(f.nota_practica) : null,
    nota_total: f.nota_total !== '' ? Number(f.nota_total) : null,
    clave_json: String(f.clave_json || '[]'),
    retroalimentacion: String(f.retroalimentacion || '')
  }));
  return { ok: true, proyectos: proyectos, configSubidas: cfg };
}

function calificarProyectoFinal(p) {
  if (!esProfesorAutorizado(p)) {
    return { ok: false, error: 'Solo el profesor autenticado puede calificar proyectos.' };
  }
  const h = asegurarPestanaProyectos();
  const valores = h.getDataRange().getValues();
  if (valores.length < 2) return { ok: false, error: 'No hay proyectos registrados.' };

  const cab = valores[0];
  const col = name => cab.indexOf(name);
  const idxId = col('id');

  const notaTeoria = Math.max(0, Math.min(40, Number(p.notaTeoria) || 0));
  const notaPractica = Math.max(0, Math.min(60, Number(p.notaPractica) || 0));
  const notaTotal = Math.max(0, Math.min(100, notaTeoria + notaPractica));

  for (let i = 1; i < valores.length; i++) {
    if (String(valores[i][idxId]) === String(p.proyectoId)) {
      const fila = i + 1;
      h.getRange(fila, col('estado') + 1).setValue('Calificado');
      h.getRange(fila, col('nota_teoria') + 1).setValue(notaTeoria);
      h.getRange(fila, col('nota_practica') + 1).setValue(notaPractica);
      h.getRange(fila, col('nota_total') + 1).setValue(notaTotal);
      h.getRange(fila, col('clave_json') + 1).setValue(String(p.claveJson || '[]').slice(0, 8000));
      h.getRange(fila, col('retroalimentacion') + 1).setValue(limpiarTexto(p.retroalimentacion || '', 800));
      return { ok: true, nota_total: notaTotal };
    }
  }
  return { ok: false, error: 'Proyecto no encontrado.' };
}

function esArchivoDeCarpetaProyectos(file) {
  const padres = file.getParents();
  while (padres.hasNext()) {
    if (padres.next().getName() === CARPETA_DRIVE) return true;
  }
  return false;
}

function leerProyectoDrive(p) {
  if (!esProfesorAutorizado(p)) {
    return { ok: false, error: 'Solo el profesor autenticado puede analizar archivos de Google Drive.' };
  }
  const h = asegurarPestanaProyectos();
  const valores = h.getDataRange().getValues();
  if (valores.length < 2) return { ok: false, error: 'No hay proyectos registrados.' };
  const cab = valores[0];
  const idxId = cab.indexOf('id');
  const idxFileId = cab.indexOf('archivo_id');
  const idxNombre = cab.indexOf('archivo_nombre');
  const idxTipo = cab.indexOf('archivo_tipo');

  for (let i = 1; i < valores.length; i++) {
    if (String(valores[i][idxId]) === String(p.proyectoId)) {
      const fileId = idxFileId >= 0 ? String(valores[i][idxFileId] || '') : '';
      if (!fileId) {
        return { ok: false, error: 'Este proyecto no tiene un ID de archivo en Google Drive.' };
      }
      const archivo = DriveApp.getFileById(fileId);
      if (!esArchivoDeCarpetaProyectos(archivo)) {
        return { ok: false, error: 'Archivo fuera de la carpeta autorizada del curso.' };
      }
      const blob = archivo.getBlob();
      const bytes = blob.getBytes();
      if (bytes.length > 8 * 1024 * 1024) {
        return { ok: false, error: 'El archivo supera 8 MB para análisis automático.' };
      }
      return {
        ok: true,
        archivoNombre: String((idxNombre >= 0 ? valores[i][idxNombre] : '') || archivo.getName()),
        mimeType: String((idxTipo >= 0 ? valores[i][idxTipo] : '') || blob.getContentType() || ''),
        archivoBase64: Utilities.base64Encode(bytes)
      };
    }
  }
  return { ok: false, error: 'Proyecto no encontrado.' };
}

function eliminarProyectoFinal(p) {
  if (!esProfesorAutorizado(p)) {
    return { ok: false, error: 'Solo el profesor autenticado puede eliminar archivos.' };
  }
  const h = asegurarPestanaProyectos();
  const valores = h.getDataRange().getValues();
  if (valores.length < 2) return { ok: false, error: 'No hay proyectos.' };
  const cab = valores[0];
  const idxId = cab.indexOf('id');
  const idxFileId = cab.indexOf('archivo_id');

  for (let i = 1; i < valores.length; i++) {
    if (String(valores[i][idxId]) === String(p.proyectoId)) {
      const fileId = idxFileId >= 0 ? String(valores[i][idxFileId] || '') : '';
      if (fileId) {
        try {
          const archivo = DriveApp.getFileById(fileId);
          if (esArchivoDeCarpetaProyectos(archivo)) {
            archivo.setTrashed(true);
          }
        } catch (err) {
          // Si ya fue eliminado manualmente en Drive, continuar borrando la fila
        }
      }
      h.deleteRow(i + 1);
      return { ok: true };
    }
  }
  return { ok: false, error: 'Proyecto no encontrado.' };
}

function limpiarProyectosFinales(p) {
  if (!esProfesorAutorizado(p)) {
    return { ok: false, error: 'Solo el profesor autenticado puede limpiar entregas.' };
  }
  const h = asegurarPestanaProyectos();
  const valores = h.getDataRange().getValues();
  const cab = valores[0];
  const idxFileId = cab.indexOf('archivo_id');
  if (idxFileId >= 0) {
    for (let i = 1; i < valores.length; i++) {
      const fileId = String(valores[i][idxFileId] || '');
      if (fileId) {
        try {
          const archivo = DriveApp.getFileById(fileId);
          if (esArchivoDeCarpetaProyectos(archivo)) {
            archivo.setTrashed(true);
          }
        } catch (err) {
          // Ignorar si no existe
        }
      }
    }
  }
  const lastRow = h.getLastRow();
  if (lastRow > 1) {
    h.deleteRows(2, lastRow - 1);
  }
  return { ok: true };
}

/* EJECUTA ESTA FUNCION UNA SOLA VEZ EN APPS SCRIPT PARA DEJAR TODO LISTO */
function configurarDefinitivoIPU() {
  const pestanas = {
    usuarios:          ['id', 'nombre', 'usuario', 'clave', 'rol'],
    cursos:            ['id', 'titulo', 'descripcion', 'profesor_id'],
    matriculas:        ['id', 'estudiante_id', 'curso_id'],
    materiales:        ['id', 'curso_id', 'titulo', 'tipo', 'contenido'],
    tareas:            ['id', 'curso_id', 'titulo', 'instrucciones', 'fecha_entrega', 'puntos'],
    entregas:          ['id', 'tarea_id', 'estudiante_id', 'texto', 'fecha', 'estado'],
    notas:             ['id', 'entrega_id', 'puntos', 'retroalimentacion'],
    foro:              ['id', 'curso_id', 'autor', 'rol', 'fecha', 'mensaje'],
    equipos_registro:  ['id', 'grupo', 'equipo', 'jefe_equipo', 'integrantes', 'ultimo_acceso', 'fecha_registro', 'fecha_limite', 'reinicios', 'penalizacion_pts', 'ultimo_motivo'],
    proyectos_finales: ['id', 'curso_id', 'grupo', 'equipo', 'integrantes', 'subido_por', 'comentario', 'archivo_id', 'archivo_nombre', 'archivo_url', 'archivo_tipo', 'archivo_tamano', 'evidencia_moodle', 'fecha', 'estado', 'nota_teoria', 'nota_practica', 'nota_total', 'clave_json', 'retroalimentacion']
  };
  obtenerOCrearCarpetaProyectos();
  Object.keys(pestanas).forEach(nombre => {
    let h = ss().getSheetByName(nombre);
    if (!h) h = ss().insertSheet(nombre);
    if (h.getLastRow() === 0) h.appendRow(pestanas[nombre]);
  });

  const tablaUsuarios = tabla('usuarios');
  const tieneProf = tablaUsuarios.some(u => String(u.rol).trim().toLowerCase() === 'profesor');
  const existentes = tablaUsuarios.map(u => String(u.usuario).trim().toLowerCase());
  if (!tieneProf) {
    insertar('usuarios', { id: nuevoId('usuarios'), nombre: 'Eduardo Sanamé Durán', usuario: 'enrique', clave: '1234', rol: 'profesor' });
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
  return 'Configuracion definitiva IPU lista (v2.4)';
}

function ss() { return SpreadsheetApp.openById(ID_HOJA); }

function tabla(nombre) {
  const h = ss().getSheetByName(nombre);
  if (!h) throw new Error('No existe la pestana: ' + nombre);
  const valores = h.getDataRange().getValues();
  if (valores.length <= 1) return [];
  const cabeceras = valores.shift();
  return valores
    .filter(function (f) {
      return f.some(function (c) { return String(c === undefined || c === null ? '' : c).trim() !== ''; });
    })
    .map(function (f) {
      const o = {};
      cabeceras.forEach(function (c, i) { o[c] = f[i]; });
      return o;
    });
}

function insertar(nombre, obj) {
  const h = ss().getSheetByName(nombre);
  const cabeceras = h.getRange(1, 1, 1, h.getLastColumn()).getValues()[0];
  h.appendRow(cabeceras.map(c => (obj[c] !== undefined && obj[c] !== null) ? sanitizarCelda(obj[c]) : ''));
}

function nuevoId(nombre) {
  const datos = tabla(nombre);
  return datos.length ? Math.max(...datos.map(d => Number(d.id) || 0)) + 1 : 1;
}`;
