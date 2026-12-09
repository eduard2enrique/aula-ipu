import type {
  Course,
  ForumPost,
  Participant,
  ProjectRubricCheckItem,
  ProjectRubricCriterion,
  ReferencePatternSection,
  Submission,
} from '../types/moodle';
import type { LmsTapCriterion } from '../lib/taskScoring';

export {
  type LmsTapCriterion,
  type Pregunta4Breakdown,
  PREGUNTA4_QUIZ_TOTAL,
  PREGUNTA4_TASK_TOTAL,
  PREGUNTA4_QUIZ_MAX_PTS,
  PREGUNTA4_TASK_MAX_PTS,
  PREGUNTA4_FORUM_MAX_PTS,
  PREGUNTA4_FORUM_UNIT_PTS,
  PREGUNTA4_QUIZ_UNIT_PTS,
  PREGUNTA4_TASK_UNIT_PTS,
  getPregunta4Breakdown,
  calculatePregunta4Base20,
  FORUM_LMS_CRITERIA,
  evaluateForumTeamScore,
  TASK_LMS_CRITERIA,
  TASK_REFERENCE_PATTERNS,
  DEFAULT_TASK_INSTRUCTIONS,
  evaluateTaskAutoScore,
} from '../lib/taskScoring';

export const APP_VERSION = 'v2.8';
export const INSTITUTION_NAME = 'IPU Antonio López Fernández';
export const PROFESSOR_NAME = 'Prof. Eduardo Sanamé Durán';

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
      'Vale 20 puntos exactos dentro del documento: Quizzes (8 pts) + Tareas (8 pts) + Foro (4 pts: 2 pts por aporte, máx. 2 aportes), recalificable por el docente.',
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
      'Quizzes 1–6 completados (hasta 8 pts; fallar o agotar el tiempo pierde 1 pt, el reintento recupera máx. 0.5 pts)',
      'Tareas 1–6 entregadas y evaluadas (hasta 8 pts; autoevaluadas y recalificables por el profesor)',
      'Participación activa en el Foro de debate (2 pts por aporte · máx. 2 aportes = 4 pts)',
    ],
    criterioCompleto:
      'Los 20 puntos salen de forma directa y transparente de Quizzes (8) + Tareas (8) + Foro (4), recalificable por el profesor.',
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

export const CYBERSECURITY_COURSE: Course = {
  id: 'ciberseguridad-ipu',
  titulo: 'Ciberseguridad y Teleformación Segura',
  descripcion:
    'Programa formativo teórico-práctico sobre seguridad de la información, defensa frente a ingeniería social, protocolos cifrados de red, resiliencia de respaldos, protección de la identidad digital y arquitectura segura de entornos virtuales Moodle para 12mo grado.',
  profesor: PROFESSOR_NAME,
  profesor_id: 1,
  codigo: 'CIB-101',
  categoria: 'Informática y Ciberseguridad · 12mo Grado',
  origen: 'local',
  modalidad: 'Virtual asincrónica con laboratorio práctico y debate colaborativo',
  cargaHoraria: '16 horas académicas (6 módulos)',
  nivel: 'Preuniversitario Avanzado (12mo Grado)',
  objetivosGenerales: [
    'Aplicar los principios de Confidencialidad, Integridad y Disponibilidad (Tríada CIA) al diagnóstico de riesgos cotidianos en dispositivos móviles y cuentas educativas.',
    'Detectar fraudes de ingeniería social, suplantación de identidad y enlaces maliciosos aplicando autenticación robusta en dos pasos.',
    'Diferenciar protocolos seguros con cifrado TLS/SSH de protocolos heredados en texto claro dentro de redes compartidas.',
    'Ejecutar estrategias de respaldo 3-2-1, respuesta temprana ante incidentes y auditoría de privacidad en redes sociales.',
  ],
  recursosPdf: [
    {
      id: 'pdf-proyecto-final-12mo',
      curso_id: 'ciberseguridad-ipu',
      titulo: 'Orientaciones Oficiales · Proyecto Final Teórico-Práctico (12mo)',
      descripcion:
        'Guía oficial del proyecto "Moodle: plataforma de teleformación" (100 pts totales: Informe 40 + Exposición oral 60; Pregunta 4 = 20 pts en Moodle).',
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
        'Domina la Tríada CIA, evalúa la superficie de ataque del teléfono móvil, distingue malware cotidiano y aplica el principio de mínimo privilegio en casos reales.',
      duracion: '45 min',
      objetivos: [
        'Identificar qué propiedad de la Tríada CIA protege o compromete cada incidente informático.',
        'Evaluar permisos excesivos en aplicaciones móviles aplicando el principio de mínimo privilegio.',
      ],
      competencias: ['Diagnóstico mediante Tríada CIA', 'Control de superficie de ataque', 'Higiene preventiva móvil'],
      contenido: [
        {
          subtitulo: '1. La Tríada CIA: cómo se sostiene cualquier sistema seguro',
          texto:
            'La ciberseguridad no consiste en instalar un antivirus y olvidarse: es la práctica continua de proteger dispositivos, redes, aplicaciones y datos frente a accesos indebidos, alteraciones o interrupciones. Todo sistema confiable —desde tu teléfono personal hasta una plataforma educativa como Moodle— se apoya en tres pilares complementarios conocidos como la Tríada CIA. Cuando falla uno solo de esos pilares, los atacantes aprovechan la grieta para comprometer toda la cuenta o institución.',
          diagrama: 'cia',
          puntosClave: [
            'Confidencialidad: Garantiza que la información sensible (contraseñas, mensajes privados, borradores del proyecto o códigos SMS) solo sea visible para quienes tienen autorización explícita. Se logra mediante cifrado, contraseñas únicas y permisos bien cerrados.',
            'Integridad: Asegura que los datos no sean alterados, falsificados ni manipulados durante su envío o almacenamiento. Por ejemplo, impide que un estudiante modifique sus propias notas o altere las preguntas de un cuestionario en el navegador.',
            'Disponibilidad: Garantiza que las clases, entregas, servidores y archivos sigan accesibles cuando estudiantes y profesores los necesiten, resistiendo caídas, saturación de tráfico o borrados accidentales.',
          ],
        },
        {
          subtitulo: '2. Amenazas cotidianas en teléfonos Android/iOS y redes estudiantiles',
          texto:
            'En el entorno preuniversitario la mayoría de los incidentes no ocurre por ataques sofisticados de laboratorio, sino por descuidos cotidianos: instalar paquetes APK reenviados por chats, aceptar todos los permisos sin leer o confiar en mensajes urgentes de desconocidos. Cada programa adicional que instalas amplía tu superficie de ataque, es decir, la cantidad de puertas posibles que un intruso puede probar para entrar a tu equipo.',
          puntosClave: [
            'Troyanos y Spyware: Programas que prometen utilidades atractivas (juegos modificados, calculadoras gratuitas, supuestos "bonos" de datos) mientras en segundo plano leen contactos, micrófono, SMS o historial sin consentimiento.',
            'Ransomware: Software dañino que cifra todos tus documentos, fotos y trabajos académicos, bloqueando el acceso y exigiendo pagos o rescates para liberarlos.',
            'Adware intrusivo y stalkerware: Aplicaciones que bombardean con ventanas publicitarias engañosas o rastrean ubicación y actividad diaria desde cuentas ajenas.',
            'Principio de Mínimo Privilegio: Toda aplicación o usuario debe disponer únicamente de los permisos indispensables para cumplir su función real. Una calculadora jamás necesita leer tus mensajes SMS ni acceder a tu cámara.',
          ],
        },
        {
          subtitulo: '3. Caso práctico del IPU y análisis comparativo',
          texto:
            'Analicemos cómo un incidente real empieza con una acción aparentemente inofensiva dentro de un grupo estudiantil y cómo diferenciar una práctica vulnerable de una defensa profesional.',
          ejemploReal: {
            titulo: 'Caso real: la falsa "CalculadoraPro.apk" en el grupo de aula',
            escenario:
              'Un contacto reenvía por WhatsApp un archivo "CalculadoraCientíficaPro.apk" de 18 MB asegurando que resuelve ecuaciones sin internet. Al instalarla, el teléfono muestra un aviso pidiendo activar "Fuentes desconocidas" y luego solicita permiso a SMS, Contactos y Almacenamiento.',
            riesgo:
              'Aunque la interfaz calcula sumas reales para disimular, un módulo oculto lee los SMS entrantes con códigos de verificación (WhatsApp, correo o banca móvil) y copia la agenda de contactos para seguir propagándose.',
            defensa:
              'Desconfiar de archivos APK fuera de tiendas oficiales, mantener bloqueada la instalación desde orígenes desconocidos y negar permisos incoherentes antes de abrir la aplicación.',
          },
          comparativa: {
            encabezadoRiesgo: 'Hábito riesgoso frecuente',
            encabezadoDefensa: 'Defensa correcta (Mínimo Privilegio)',
            filas: [
              {
                riesgo: 'Instalar APK enviados por chats anónimos o enlaces acortados',
                defensa: 'Descargar solo desde tiendas verificadas y comprobar el desarrollador real',
              },
              {
                riesgo: 'Pulsar "Permitir a todo" al abrir una app por primera vez',
                defensa: 'Conceder cámara, ubicación o archivos solo "Mientras se usa" o denegar si no aplica',
              },
              {
                riesgo: 'Postergar meses las actualizaciones del sistema y navegador',
                defensa: 'Aplicar parches de seguridad periódicos para cerrar fallos conocidos',
              },
            ],
          },
        },
        {
          subtitulo: '4. Higiene preventiva diaria antes de compartir o instalar',
          texto:
            'Proteger un equipo no requiere conocimientos avanzados de programación, sino disciplina sistemática: revisar qué aplicaciones corren en segundo plano, vigilar qué sesiones siguen abiertas en el navegador y mantener actualizada la base del sistema operativo. Cuando el teléfono pierde rendimiento de repente, se calienta sin uso o envía mensajes que no redactaste, suele existir una señal temprana de compromiso.',
          puntosClave: [
            'Audita cada mes tu lista de aplicaciones instaladas y elimina las que no uses hace más de 30 días.',
            'Verifica el uso de batería y datos en Ajustes para detectar apps ocultas enviando información en segundo plano.',
            'Mantén separado tu correo principal de recuperación respecto a registros temporales en juegos o páginas de prueba.',
          ],
        },
      ],
      autoevaluacion: [
        'Sé diferenciar con ejemplos propios qué protege Confidencialidad, Integridad y Disponibilidad.',
        'Entiendo por qué el principio de mínimo privilegio me obliga a negar permisos injustificados.',
        'Identifico señales de un troyano o archivo APK malicioso antes de instalarlo en mi móvil.',
      ],
      quiz: [
        {
          id: 'q1-1',
          pregunta: '¿Qué principio de la Tríada CIA garantiza que solo tú puedas leer tus mensajes privados?',
          opciones: ['Disponibilidad', 'Confidencialidad', 'Integridad', 'Trazabilidad'],
          correcta: 1,
          explicacion:
            'La Confidencialidad protege los datos para que únicamente usuarios autorizados puedan acceder a ellos.',
        },
        {
          id: 'q1-2',
          pregunta: 'Si alguien modifica sin permiso una nota en un documento compartido, ¿qué principio se vulneró?',
          opciones: ['Integridad', 'Disponibilidad', 'Confidencialidad', 'Redundancia'],
          correcta: 0,
          explicacion:
            'La Integridad asegura que la información se mantenga exacta y sin alteraciones no autorizadas.',
        },
        {
          id: 'q1-3',
          pregunta: '¿Cómo se llama el engaño que manipula psicológicamente a una persona para que revele su contraseña?',
          opciones: ['Fuerza Bruta', 'Ingeniería Social', 'Inyección SQL', 'Escaneo de Puertos'],
          correcta: 1,
          explicacion:
            'La Ingeniería Social explota la confianza o urgencia humana en lugar de una falla técnica.',
        },
        {
          id: 'q1-4',
          pregunta: 'Un archivo APK de un enlace desconocido promete saldo gratis, pero roba tus contactos. Es un ejemplo de:',
          opciones: ['Cortafuegos móvil', 'Troyano / Malware', 'Certificado TLS', 'Autenticación 2FA'],
          correcta: 1,
          explicacion:
            'Un troyano aparenta ser una aplicación útil mientras ejecuta acciones ocultas maliciosas.',
        },
        {
          id: 'q1-5',
          pregunta: 'Si un servidor escolar cae por exceso de tráfico y nadie puede entrar a clases, ¿qué pilar falla?',
          opciones: ['Confidencialidad', 'Disponibilidad', 'Integridad', 'Autenticación'],
          correcta: 1,
          explicacion:
            'La Disponibilidad garantiza que el servicio esté accesible cuando los usuarios autorizados lo necesiten.',
        },
        {
          id: 'q1-6',
          pregunta: '¿Cuál es la defensa más efectiva para recuperar tus documentos si un ransomware cifra tu equipo?',
          opciones: [
            'Negociar el pago parcial tras verificar la clave de descifrado ofrecida',
            'Mantener copias de seguridad periódicas aisladas en soporte externo seguro',
            'Reiniciar el sistema en modo seguro para restaurar extensiones antiguas',
            'Ejecutar un limpiador de archivos temporales desde el navegador web',
          ],
          correcta: 1,
          explicacion:
            'Las copias de seguridad (regla 3-2-1) permiten restaurar archivos limpios sin ceder ante extorsiones.',
        },
        {
          id: 'q1-7',
          pregunta: 'Una aplicación de linterna pide acceso a tus SMS y lista de contactos. ¿Qué principio aplicas al negarle esos permisos?',
          opciones: [
            'Principio de mínimo privilegio',
            'Control de redundancia operativa',
            'Cifrado asimétrico de transporte',
            'Segmentación por subred privada',
          ],
          correcta: 0,
          explicacion:
            'El principio de mínimo privilegio indica que cada app o usuario solo debe tener los permisos estrictamente necesarios para su función.',
        },
        {
          id: 'q1-8',
          pregunta: 'ANÁLISIS CRÍTICO: Un estudiante instala una app pirata que intercepta sus SMS sin alterar notas ni tumbar el servidor escolar, logrando leer códigos bancarios. ¿Qué pilar se rompe primero?',
          opciones: [
            'La Disponibilidad, porque las aplicaciones ocultas consumen ancho de banda móvil continuo',
            'La Confidencialidad, porque un tercero no autorizado accede a información privada del titular',
            'La Integridad, porque el sistema modifica los permisos internos de la tarjeta SIM',
            'La Redundancia, porque los mensajes dejan de respaldarse automáticamente en la nube',
          ],
          correcta: 1,
          explicacion:
            'Leer códigos secretos sin autorización vulnera directamente la confidencialidad y habilita fraudes posteriores.',
        },
        {
          id: 'q1-9',
          pregunta: '¿Qué significa reducir la "superficie de ataque" en tu teléfono o computadora personal?',
          opciones: [
            'Aumentar el tamaño de las claves sin revisar permisos de aplicaciones instaladas',
            'Eliminar apps sin uso, cerrar puertos y desactivar cuentas o accesos innecesarios',
            'Compartir un único perfil administrador para simplificar la gestión de archivos',
            'Pausar actualizaciones automáticas del sistema para evitar reinicios inesperados',
          ],
          correcta: 1,
          explicacion:
            'Cuantas menos apps, servicios y accesos innecesarios existan, menos vías tendrá un atacante para comprometer el dispositivo.',
        },
        {
          id: 'q1-10',
          pregunta: 'En el Aula Virtual, las entregas autocalificadas se recalculan en el servidor para evitar que alguien edite su nota en el navegador. ¿Qué pilar de la Tríada CIA protege esta medida?',
          opciones: [
            'Integridad de las calificaciones',
            'Disponibilidad de red en horarios pico',
            'Confidencialidad de las lecturas PDF',
            'Latencia reducida en sesiones móviles',
          ],
          correcta: 0,
          explicacion:
            'Validar la nota en el servidor protege la integridad evaluativa frente a manipulaciones en el cliente.',
          nivel: 'analisis',
        },
        {
          id: 'q1-11',
          pregunta:
            'DESAFÍO INTEGRADOR: Un estudiante descarga fuera de tienda oficial una supuesta app educativa gratuita que solicita permisos de SMS, Accesibilidad y Almacenamiento. Días después, no falla la pantalla ni cae la red, pero sus compañeros reciben mensajes fraudulentos desde su cuenta y sus archivos escolares quedan cifrados exigiendo pago. ¿Qué secuencia técnica explica el incidente completo?',
          opciones: [
            'Una caída temporal del proveedor móvil interrumpió la disponibilidad local sin alterar ni exponer los archivos',
            'Al ceder permisos excesivos a un APK sin verificar, un troyano rompió confidencialidad e integridad/disponibilidad',
            'El sistema operativo comprimió archivos escolares automáticamente tras actualizar las políticas del almacenamiento',
            'El navegador invalidó los certificados locales de la red impidiendo abrir documentos descargados en el equipo',
          ],
          correcta: 1,
          explicacion:
            'Un único error de entrada (instalar APK dudoso con permisos excesivos) desencadena fallos simultáneos en los tres pilares de la Tríada CIA: robo de códigos, suplantación y secuestro de archivos.',
          nivel: 'integrador',
          tiempoSegundos: 90,
        },
      ],
    },
    {
      id: 'clase-2',
      numero: 2,
      titulo: 'Clase 2: Contraseñas Seguras, Phishing y Protección en Redes',
      resumen:
        'Comprende la entropía real de las contraseñas, frena ataques Credential Stuffing y MitM, detecta suplantación por SMS/WhatsApp y entrena en el Laboratorio interactivo.',
      duracion: '50 min',
      objetivos: [
        'Construir frases clave con alta entropía y administrar credenciales únicas mediante gestores seguros.',
        'Reconocer ataques de typosquatting, smishing y secuestro de códigos OTP en redes y mensajería.',
      ],
      competencias: ['Gestión de identidad digital', 'Detección de phishing y typosquatting', 'Implementación de 2FA TOTP'],
      tieneLaboratorio: true,
      contenido: [
        {
          subtitulo: '1. Entropía de contraseñas y el peligro de repetir claves',
          texto:
            'Muchas personas creen que cambiar una letra por un número ("eduardo2008" o "Pass123!") hace segura su cuenta. Hoy los programas automatizados prueban miles de millones de combinaciones por segundo usando diccionarios filtrados, fechas comunes y nombres propios. La seguridad real nace de la entropía: longitud amplia (mínimo 12 a 14 caracteres), variedad impredecible y ausencia total de reutilización entre servicios.',
          puntosClave: [
            'Frases clave mnemotécnicas: Combinar 3 o 4 palabras no relacionadas con símbolos y números ("Rio!Verde#Café48") supera ampliamente en resistencia a claves cortas difíciles de recordar.',
            'Credential Stuffing (relleno de credenciales): Si utilizas la misma clave en un juego secundario y en tu correo personal, cuando filtran el juego los atacantes automatizan esa misma pareja usuario/clave en correo, Moodle y redes.',
            'Gestores de contraseñas (Bitwarden, KeePass): Permiten guardar claves largas y únicas para cada plataforma recordando únicamente una frase maestra robusta.',
          ],
        },
        {
          subtitulo: '2. Phishing, Typosquatting y ataques Hombre en el Medio (MitM)',
          texto:
            'Incluso la mejor contraseña cae en segundos si la escribes voluntariamente en una página imitada (phishing) o si la envías sin cifrado en una red inalámbrica comprometida. Los atacantes suelen aprovechar el typosquatting —registrar dominios visualmente casi iguales cambiando una "l" por un "1" o una "o" por un "0"— junto a mensajes alarmantes que exigen actuar de inmediato para evitar el cierre de una cuenta.',
          diagrama: 'mitm',
          puntosClave: [
            'Verifica siempre el dominio exacto en la barra del navegador antes de pulsar "Entrar", aunque veas el icono de candado HTTPS.',
            'Desconfía de enlaces acortados (bit.ly, tinyurl) que ocultan la dirección real del servidor final.',
            'Autenticación en Dos Pasos (2FA): Actívala primero en tu correo principal y mensajería. Una aplicación autenticadora (código TOTP cada 30 segundos) es más resistente que el SMS ante interceptación o clonación de SIM.',
          ],
        },
        {
          subtitulo: '3. Smishing, Vishing y robo de cuentas por WhatsApp',
          texto:
            'El fraude digital actual rara vez llega en inglés o con errores evidentes: circula en español perfecto por SMS (smishing), llamadas falsas haciéndose pasar por soporte técnico (vishing) o mensajes desde el número ya secuestrado de un compañero pidiendo dinero o códigos de verificación.',
          ejemploReal: {
            titulo: 'Caso real: el "código enviado por error" en WhatsApp',
            escenario:
              'Un amigo te escribe por WhatsApp: "Oye, me bloqueé el teléfono y puse tu número sin querer, pásame el código de 6 dígitos que te acaba de llegar por SMS para recuperar mi cuenta".',
            riesgo:
              'Ese código NO es de tu amigo: el atacante está registrando TU número en su teléfono y si le entregas los 6 dígitos tomará posesión inmediata de tu WhatsApp y escribirá a tus contactos.',
            defensa:
              'Jamás compartas códigos OTP o de 6 dígitos con nadie, llama por voz tradicional para confirmar si es real y activa el PIN interno de verificación en dos pasos en Ajustes.',
          },
          comparativa: {
            encabezadoRiesgo: 'Señal de engaño (Phishing/Smishing)',
            encabezadoDefensa: 'Acción correcta de verificación',
            filas: [
              {
                riesgo: '"Tu cuenta será eliminada en 2 horas, entra ya"',
                defensa: 'Ignorar el enlace y abrir manualmente la app o web oficial',
              },
              {
                riesgo: 'Dominio "m00dle-escuela-login.xyz" con candado verde',
                defensa: 'Leer la dirección completa; un atacante también puede tener candado en su dominio falso',
              },
              {
                riesgo: 'Wi-Fi pública "Gratis_Parque" para abrir tu correo principal',
                defensa: 'Usar datos móviles o evitar cuentas sensibles en redes abiertas sin confianza',
              },
            ],
          },
        },
      ],
      autoevaluacion: [
        'Entiendo por qué la longitud (>12 caracteres) y no repetir claves frena el Credential Stuffing.',
        'Sé comprobar tanto el candado HTTPS como el dominio real letra por letra.',
        'Identifico el robo de códigos de 6 dígitos en WhatsApp/SMS antes de responder.',
      ],
      quiz: [
        {
          id: 'q2-1',
          pregunta: '¿Cuál de estas contraseñas ofrece mayor resistencia frente a un ataque por fuerza bruta?',
          opciones: ['Eduardo*2008', 'ClaveSegura12', 'Brisa!Norte#49', 'Qwerty!123456'],
          correcta: 2,
          explicacion:
            'Brisa!Norte#49 tiene 14 caracteres y mezcla mayúsculas, minúsculas, números y símbolos sin patrones triviales.',
        },
        {
          id: 'q2-2',
          pregunta: 'Recibes un SMS diciendo "Su línea será bloqueada en 2 horas, confirme aquí: bit.ly/3xFake". ¿Qué debes hacer?',
          opciones: [
            'Abrir el enlace en modo incógnito para comprobar si el dominio coincide con el operador',
            'Reenviar la captura a otros grupos para consultar si alguien recibió el mismo aviso',
            'Ignorar el enlace acortado, verificar en canales oficiales y eliminar el mensaje',
            'Responder el SMS solicitando el número de caso técnico antes de ingresar credenciales',
          ],
          correcta: 2,
          explicacion:
            'Los atacantes usan urgencia artificial y enlaces acortados o falsos; siempre se verifica en el sitio oficial.',
        },
        {
          id: 'q2-3',
          pregunta: '¿Qué ventaja principal aporta activar la verificación en dos pasos (2FA)?',
          opciones: [
            'Cifra automáticamente las contraseñas guardadas dentro del historial del navegador',
            'Exige un código temporal adicional incluso si alguien descubre tu contraseña real',
            'Evita tener que usar frases clave largas en cuentas escolares o redes sociales',
            'Detecta y bloquea enlaces de phishing antes de que lleguen a la bandeja SMS',
          ],
          correcta: 1,
          explicacion:
            'El 2FA añade una segunda capa de comprobación independiente de la contraseña.',
        },
        {
          id: 'q2-4',
          pregunta: '¿Por qué es riesgoso conectarse sin precaución a una red Wi-Fi pública abierta?',
          opciones: [
            'Porque desactiva el bloqueador de ventanas emergentes del navegador móvil',
            'Porque terceros en la misma red pueden espiar tráfico sin cifrar o suplantar accesos',
            'Porque modifica los certificados TLS instalados de fábrica en el teléfono',
            'Porque sincroniza automáticamente tus contactos locales con dispositivos cercanos',
          ],
          correcta: 1,
          explicacion:
            'En redes abiertas un atacante puede intentar espiar conexiones no cifradas o montar portales falsos.',
        },
        {
          id: 'q2-5',
          pregunta: '¿Cómo se denomina el ataque en el que un intruso se interpone entre tu dispositivo y el router para espiar o alterar la comunicación?',
          opciones: [
            'Ataque Hombre en el Medio (Man-in-the-Middle)',
            'Relleno de Credenciales (Credential Stuffing)',
            'Suplantación por Typosquatting',
            'Secuestro de Código TOTP',
          ],
          correcta: 0,
          explicacion:
            'En un ataque Man-in-the-Middle (MitM) el atacante intercepta el tráfico en tránsito entre dos puntos.',
        },
        {
          id: 'q2-6',
          pregunta: '¿Qué demuestra el candado o certificado digital válido junto a una dirección HTTPS auténtica?',
          opciones: [
            'Que la página pertenece necesariamente a una institución oficial libre de engaños',
            'Que la conexión viaja cifrada y el sitio validó su dominio con certificado TLS',
            'Que todos los archivos alojados en ese servidor fueron revisados contra malware',
            'Que las contraseñas escritas en el formulario quedan protegidas sin usar 2FA',
          ],
          correcta: 1,
          explicacion:
            'El certificado TLS garantiza que el canal entre tu navegador y el servidor está cifrado e identifica al dominio real.',
        },
        {
          id: 'q2-7',
          pregunta: 'ANÁLISIS CRÍTICO: Un sitio falso tiene candado HTTPS válido pero la dirección dice "aulavirtua1-ipu.com" (con un número 1 en lugar de l). ¿Es seguro iniciar sesión ahí?',
          opciones: [
            'Sí, porque el certificado TLS impide que un dominio fraudulento obtenga el candado',
            'No, porque HTTPS cifra el envío hacia un dominio falso creado por typosquatting',
            'Sí, siempre que la dirección muestre el candado y se abra en navegación privada',
            'No, porque el navegador desactiva automáticamente el cifrado cuando hay números en la URL',
          ],
          correcta: 1,
          explicacion:
            'Un sitio fraudulento puede tener certificado HTTPS propio para su dominio falso; hay que validar siempre dominio y candado.',
        },
        {
          id: 'q2-8',
          pregunta: 'Un conocido te escribe por chat pidiendo el código de 6 dígitos que acaba de llegar por SMS a tu número porque "lo envió por error". ¿Qué está ocurriendo realmente?',
          opciones: [
            'Un desfase temporal del servidor SMS al sincronizar contactos repetidos en la agenda',
            'Un intento de secuestrar tu cuenta de mensajería capturando ese código de activación',
            'Una verificación rutinaria del operador para validar que el número sigue activo',
            'Una copia de respaldo cifrada que requiere autorización mutua entre dos dispositivos',
          ],
          correcta: 1,
          explicacion:
            'Los códigos de 6 dígitos por SMS son de uso personal exclusivo para verificar tu dispositivo; compartirlos entrega tu cuenta.',
        },
        {
          id: 'q2-9',
          pregunta: '¿Qué ataque ocurre cuando los delincuentes toman pares usuario/clave filtrados de una web y los prueban automáticamente en correos, Moodle o bancos?',
          opciones: [
            'Credential Stuffing (relleno de credenciales)',
            'Envenenamiento de caché DNS (DNS Spoofing)',
            'Ataque Hombre en el Medio (MitM)',
            'Ingeniería Social por Vishing',
          ],
          correcta: 0,
          explicacion:
            'El Credential Stuffing explota la mala costumbre de reutilizar la misma contraseña en múltiples servicios.',
        },
        {
          id: 'q2-10',
          pregunta: '¿Cuál opción ofrece un segundo factor (2FA) más robusto frente a ataques donde interceptan mensajes telefónicos?',
          opciones: [
            'Cambiar el código PIN de acceso cada mes usando combinaciones numéricas personales',
            'Usar una app autenticadora TOTP o llave física independiente de la red celular',
            'Solicitar los códigos temporales por correo electrónico de respaldo en vez de SMS',
            'Ocultar el número telefónico del perfil manteniendo activo el envío por SMS clásico',
          ],
          correcta: 1,
          explicacion:
            'Las apps autenticadoras (TOTP) generan los códigos localmente sin viajar por la red SMS vulnerable.',
          nivel: 'analisis',
        },
        {
          id: 'q2-11',
          pregunta:
            'DESAFÍO INTEGRADOR: Un alumno utiliza la misma contraseña fuerte de 14 caracteres en un foro de videojuegos y en su correo escolar, y activa 2FA solo por SMS con vista previa visible en pantalla bloqueada. Tras filtrarse el foro de juegos, recibe una alerta de inicio de sesión mientras está en una red Wi-Fi abierta y un conocido le pide por chat "un código de 6 dígitos que llegó por error". ¿Qué combinación de defensas habría cerrado todas las brechas a la vez?',
          opciones: [
            'Conservar la misma contraseña de 14 caracteres por su alta entropía y ocultar alertas solo en Wi-Fi pública',
            'Usar claves únicas con gestor, activar app autenticadora TOTP y nunca reenviar códigos OTP',
            'Verificar únicamente que las páginas muestren candado HTTPS y responder solo a contactos agendados',
            'Cambiar el 2FA por códigos enviados al correo escolar manteniendo la frase maestra compartida en ambos sitios',
          ],
          correcta: 1,
          explicacion:
            'Ni una clave larga basta si se reutiliza entre servicios, y ni el 2FA protege si se entrega el código por ingeniería social o se deja expuesto en SMS.',
          nivel: 'integrador',
          tiempoSegundos: 90,
        },
      ],
    },
    {
      id: 'clase-3',
      numero: 3,
      titulo: 'Clase 3: Protocolos de Red Seguros y Defensa en Internet',
      resumen:
        'Comprende TCP/IP, HTTP vs. HTTPS/TLS, DNS Spoofing, SSH, SFTP y correo seguro, y analiza qué sucede técnicamente desde que envías una tarea hasta que se guarda en el servidor.',
      duracion: '45 min',
      objetivos: [
        'Contrastar protocolos heredados en texto plano (HTTP, Telnet, FTP) frente a sus equivalentes cifrados (HTTPS, SSH, SFTP).',
        'Explicar el papel del DNS, los certificados TLS y las cookies HttpOnly en sesiones web autenticadas.',
      ],
      competencias: ['Lectura crítica de protocolos', 'Validación de certificados TLS', 'Protección de sesión web'],
      contenido: [
        {
          subtitulo: '1. Qué es un protocolo y por qué el texto plano es peligroso',
          texto:
            'Un protocolo de red es el conjunto estandarizado de reglas que permite a dispositivos distintos entenderse, solicitar páginas, enviar archivos o autenticar sesiones. Los primeros protocolos de Internet fueron diseñados confiando en que todos en la red cooperaban; por eso enviaban contraseñas y mensajes en texto plano (legible directamente por cualquier equipo intermedio que capture los paquetes). Hoy la regla profesional es cifrar de extremo a servidor cualquier comunicación académica o personal.',
          diagrama: 'protocolos',
          puntosClave: [
            'TCP/IP es la base del transporte: divide la información en paquetes numerados (TCP) y los enruta mediante direcciones numéricas únicas (IP) hasta su destino sin pérdida silenciosa.',
            'HTTP (puerto 80) transmite texto y formularios sin cifrado; HTTPS (puerto 443) añade cifrado TLS y verifica la identidad del servidor mediante certificados digitales.',
            'Telnet (puerto 23) y FTP clásico (puerto 21) transmiten usuario y contraseña totalmente legibles; deben reemplazarse siempre por SSH y SFTP (puerto 22).',
          ],
        },
        {
          subtitulo: '2. DNS, correo electrónico y validación de identidad por tokens',
          texto:
            'Cada vez que entras a una plataforma educativa o envías una consulta ocurren varias negociaciones invisibles antes de ver la pantalla de inicio. Entenderlas permite reconocer alertas tempranas cuando alguien intenta interceptar la ruta de red.',
          puntosClave: [
            'DNS (Sistema de Nombres de Dominio): Traduce nombres fáciles de recordar (ej. aula.escuela.cu) en direcciones IP numéricas. Un ataque de DNS Spoofing intenta responder una IP falsa para llevarte a una página clonada.',
            'Correo electrónico (SMTP, IMAP, POP3): SMTP se encarga de enviar correos salientes; IMAP y POP3 sincronizan o descargan la bandeja de entrada. Hoy deben operar con cifrado STARTTLS o SSL/TLS para evitar lectura en tránsito.',
            'Tokens de sesión firmados (HMAC) y cookies seguras: Tras iniciar sesión, el navegador no reenvía tu contraseña en cada clic; utiliza un token temporal firmado criptográficamente en el servidor y marcado como HttpOnly para que ningún script malicioso pueda leerlo.',
          ],
        },
        {
          subtitulo: '3. Firewall, puertos estándar y caso real de certificado inválido',
          texto:
            'Cuando el navegador muestra una pantalla roja advirtiendo "Su conexión no es privada", no es una molestia estética: significa que la firma criptográfica del servidor no coincide con el dominio real o fue alterada en el camino.',
          ejemploReal: {
            titulo: 'Caso real: alerta roja de certificado en una red compartida',
            escenario:
              'Conectado a una red compartida, intentas entrar a tu aula virtual y el navegador detiene la carga indicando "ERR_CERT_AUTHORITY_INVALID" con un botón oculto de "Continuar de todos modos (no seguro)".',
            riesgo:
              'Un router alterado o ataque DNS/MitM puede estar entregando un certificado falso para capturar la contraseña apenas pulses Continuar.',
            defensa:
              'Nunca omitir advertencias de certificado inválido al iniciar sesión; cambia a red de datos confiable o comprueba la fecha/hora exacta del dispositivo antes de reintentar.',
          },
          comparativa: {
            encabezadoRiesgo: 'Protocolo en texto plano (Inseguro)',
            encabezadoDefensa: 'Equivalente cifrado (Seguro)',
            filas: [
              {
                riesgo: 'HTTP (puerto 80) — credenciales visibles en la red local',
                defensa: 'HTTPS con TLS (puerto 443) — canal cifrado e identidad verificada',
              },
              {
                riesgo: 'Telnet (puerto 23) — consola remota sin cifrado',
                defensa: 'SSH (puerto 22) — administración remota cifrada',
              },
              {
                riesgo: 'FTP clásico (puerto 21) — clave y archivos expuestos',
                defensa: 'SFTP (puerto 22) — transferencia de archivos dentro de túnel SSH',
              },
            ],
          },
        },
      ],
      autoevaluacion: [
        'Puedo explicar qué hacen DNS, HTTPS/TLS y TCP/IP cuando abro una página educativa.',
        'Sé por qué SSH y SFTP sustituyen a Telnet y FTP en servidores modernos.',
        'Reconozco qué riesgo indica una advertencia de certificado TLS inválido en el navegador.',
      ],
      quiz: [
        {
          id: 'q3-1',
          pregunta: '¿Cuál es la diferencia fundamental de seguridad entre los protocolos HTTP y HTTPS?',
          opciones: [
            'HTTP cifra únicamente los formularios mientras HTTPS cifra también las direcciones DNS',
            'HTTPS añade cifrado TLS y verifica la identidad del servidor mediante certificado',
            'HTTP opera sobre puerto 443 con cookies seguras mientras HTTPS usa el puerto 80',
            'HTTPS comprime los archivos enviados sin verificar la autenticidad del sitio destino',
          ],
          correcta: 1,
          explicacion:
            'HTTPS combina HTTP con cifrado TLS/SSL, asegurando confidencialidad e integridad en el tránsito por la red.',
        },
        {
          id: 'q3-2',
          pregunta: '¿Qué función cumple el protocolo DNS cuando escribes una dirección web en el navegador?',
          opciones: [
            'Verifica la validez criptográfica del certificado TLS emitido por el servidor',
            'Traduce el nombre de dominio legible a la dirección IP numérica del servidor',
            'Divide la información saliente en paquetes numerados para evitar pérdidas de red',
            'Cifra los encabezados HTTP antes de salir por la conexión Wi-Fi o datos móviles',
          ],
          correcta: 1,
          explicacion:
            'El DNS funciona como la agenda de Internet: convierte nombres de dominio legibles en direcciones IP.',
        },
        {
          id: 'q3-3',
          pregunta: 'Si necesitas administrar un servidor de forma remota por consola, ¿qué protocolo seguro debes elegir en lugar de Telnet?',
          opciones: ['SFTP (puerto 21)', 'SSH (Secure Shell)', 'SMTP (con STARTTLS)', 'IMAP (sobre TLS)'],
          correcta: 1,
          explicacion:
            'SSH cifra toda la sesión remota y las credenciales, mientras que Telnet las transmite en texto legible.',
        },
        {
          id: 'q3-4',
          pregunta: '¿Qué protocolos participan principalmente en el envío y la sincronización del correo electrónico?',
          opciones: [
            'SMTP para enviar e IMAP/POP3 para recibir y sincronizar mensajes',
            'SSH para enviar y SFTP/FTP para descargar la bandeja de entrada',
            'HTTP para enviar y TCP/DNS para sincronizar carpetas remotas',
            'TLS para enviar y HTTP/UDP para almacenar adjuntos en el buzón',
          ],
          correcta: 0,
          explicacion:
            'SMTP gestiona el envío saliente, mientras que IMAP y POP3 sincronizan o descargan el correo recibido.',
        },
        {
          id: 'q3-5',
          pregunta: '¿Por qué es peligroso subir archivos o enviar contraseñas mediante FTP clásico o HTTP sin TLS?',
          opciones: [
            'Porque duplican la dirección IP pública del usuario en los registros del servidor',
            'Porque las credenciales y datos viajan en texto claro legibles por terceros en red',
            'Porque bloquean la resolución automática de nombres DNS en navegadores móviles',
            'Porque impiden validar el límite de tiempo en formularios web de evaluación',
          ],
          correcta: 1,
          explicacion:
            'Sin cifrado TLS o SFTP, cualquier interceptor en la red puede leer la información transmitida tal cual.',
        },
        {
          id: 'q3-6',
          pregunta: 'Si un administrador quiere transferir archivos cifrados hacia un servidor Moodle, ¿qué reemplazo directo de FTP debe configurar?',
          opciones: [
            'Telnet (Remote Terminal Console)',
            'SFTP (SSH File Transfer Protocol)',
            'SMTP (Simple Mail Transfer Protocol)',
            'HTTP (Hypertext Transfer Protocol)',
          ],
          correcta: 1,
          explicacion:
            'SFTP encapsula la transferencia de archivos sobre una sesión SSH cifrada.',
        },
        {
          id: 'q3-7',
          pregunta: 'ANÁLISIS CRÍTICO: Al abrir un aula web escribes el dominio correcto, pero un atacante envenena el DNS local devolviendo su propia IP sin certificado válido. ¿Qué protege al estudiante?',
          opciones: [
            'El protocolo TCP/IP rechaza automáticamente cualquier paquete procedente de una IP distinta',
            'El navegador detecta que el certificado TLS no coincide con el dominio y alerta antes',
            'Las cookies del navegador se borran solas antes de establecer la conexión con el router',
            'El servidor DNS oficial bloquea el puerto 80 impidiendo cargar la pantalla de aviso',
          ],
          correcta: 1,
          explicacion:
            'La validación del certificado TLS en HTTPS verifica que el servidor realmente corresponde al dominio solicitado.',
        },
        {
          id: 'q3-8',
          pregunta: '¿Para qué sirve un cortafuegos (Firewall) en un servidor escolar o computadora personal?',
          opciones: [
            'Para traducir automáticamente dominios locales en direcciones IP cifradas',
            'Para filtrar qué puertos y conexiones entrantes o salientes están permitidos',
            'Para generar códigos temporales de verificación en dos pasos sin conexión',
            'Para comprimir las copias de seguridad antes de enviarlas por correo electrónico',
          ],
          correcta: 1,
          explicacion:
            'Un firewall actúa como filtro de tráfico de red cerrando puertos expuestos que no deberían aceptar tráfico externo.',
        },
        {
          id: 'q3-9',
          pregunta: '¿Por qué las plataformas web seguras guardan el token de sesión en una cookie con bandera HttpOnly?',
          opciones: [
            'Para impedir que scripts maliciosos en la página lean el token desde JavaScript',
            'Para garantizar que la sesión funcione sin cifrado TLS en redes Wi-Fi abiertas',
            'Para permitir que el token permanezca activo indefinidamente sin fecha de expiración',
            'Para almacenar la contraseña original del estudiante cifrada dentro del historial',
          ],
          correcta: 0,
          explicacion:
            'Una cookie HttpOnly es enviada por el navegador al servidor automáticamente pero queda invisible para scripts en la página.',
        },
        {
          id: 'q3-10',
          pregunta: '¿Qué par de puertos corresponde correctamente a los protocolos seguros HTTPS y SSH/SFTP?',
          opciones: [
            'HTTP 80 y Telnet 23',
            'HTTPS 443 y SSH/SFTP 22',
            'FTP 21 y SMTP 25',
            'DNS 53 y POP3 110',
          ],
          correcta: 1,
          explicacion:
            'HTTPS opera de forma estándar en el puerto 443 y tanto SSH como SFTP utilizan el puerto 22.',
          nivel: 'basico',
        },
        {
          id: 'q3-11',
          pregunta:
            'DESAFÍO INTEGRADOR: Un administrador escolar configura el servidor del aula cerrando el puerto 23 (Telnet) y el puerto 21 (FTP) en el firewall, habilita únicamente el puerto 443 (HTTPS) y el puerto 22 (SSH/SFTP), y emite tokens de sesión en cookies HttpOnly. Días más tarde un estudiante intenta conectarse desde una cafetería y recibe "ERR_CERT_AUTHORITY_INVALID". ¿Cuál análisis técnico es completamente correcto?',
          opciones: [
            'El firewall cerró las cookies HttpOnly en redes públicas; basta continuar manualmente para restablecer TLS',
            'El servidor protege tránsito y consola con 443, 22 y HttpOnly; la alerta indica riesgo en esa red',
            'Las cookies HttpOnly exigen abrir nuevamente el puerto 80 cuando el servidor resuelve nombres por DNS',
            'Deshabilitar Telnet y FTP bloquea automáticamente el envío de correos por SMTP con cifrado STARTTLS',
          ],
          correcta: 1,
          explicacion:
            'Cada capa cumple su función: puertos cifrados en el servidor, cookies HttpOnly contra robo por scripts y verificación estricta del certificado TLS antes de enviar credenciales.',
          nivel: 'integrador',
          tiempoSegundos: 90,
        },
      ],
    },
    {
      id: 'clase-4',
      numero: 4,
      titulo: 'Clase 4: Respaldos 3-2-1, Privacidad Móvil y Respuesta ante Incidentes',
      resumen:
        'Aplica correctamente la estrategia 3-2-1 para salvar tu Proyecto Final, prueba la restauración real de copias y ejecuta el protocolo de los primeros 10 minutos ante incidentes.',
      duracion: '45 min',
      objetivos: [
        'Diseñar un esquema de respaldo 3-2-1 verificable en soportes independientes y fuera del dispositivo principal.',
        'Aplicar en secuencia correcta el protocolo de contención y recuperación durante los primeros 10 minutos tras un incidente.',
      ],
      competencias: ['Planificación de continuidad 3-2-1', 'Respuesta temprana ante incidentes', 'Seguridad física en laboratorios'],
      contenido: [
        {
          subtitulo: '1. La regla 3-2-1: mucho más que duplicar carpetas',
          texto:
            'Un fallo repentino en la memoria del teléfono, una pérdida física del equipo camino a la escuela o una infección por ransomware puede destruir semanas de investigación del Proyecto Final en segundos. La regla profesional 3-2-1 existe para asegurar que ninguna falla única —ni siquiera el robo o cifrado de tu equipo principal— borre todas tus copias al mismo tiempo.',
          diagrama: 'regla321',
          puntosClave: [
            '3 copias totales de tus archivos críticos: el documento activo donde trabajas más 2 respaldos completos.',
            '2 soportes físicos diferentes: por ejemplo, almacenamiento de la computadora/teléfono + una memoria USB o disco externo (guardar 3 copias dentro de 3 carpetas del mismo teléfono NO cumple la regla).',
            '1 copia fuera del dispositivo principal o desconectada de Internet: nube educativa verificada o memoria USB guardada en otro lugar, protegida contra malware o apagones.',
          ],
        },
        {
          subtitulo: '2. Protocolo de los primeros 10 minutos ante un incidente real',
          texto:
            'Cuando alguien sospecha que su cuenta fue comprometida o instaló un archivo malicioso, el error más grave es entrar en pánico, borrar las pruebas o esperar varios días "a ver si pasa algo". Actuar en orden durante los primeros minutos frena el daño antes de que escalen el robo de identidad o los reenvíos fraudulentos.',
          puntosClave: [
            'Paso 1 (Contención inmediata): Si el problema está en el teléfono o PC por una app maliciosa, desconecta Wi-Fi y datos móviles de inmediato para detener el envío oculto de información.',
            'Paso 2 (Recuperación desde equipo limpio): Desde otro dispositivo seguro, cambia primero la contraseña de tu correo principal, luego las cuentas afectadas (Moodle, redes) y activa 2FA.',
            'Paso 3 (Cierre de sesiones y aviso): Pulsa "Cerrar todas las sesiones abiertas" o "Dispositivos vinculados", verifica tus copias limpias y avisa al docente si afecta entregas escolares.',
          ],
        },
        {
          subtitulo: '3. Seguridad física del dispositivo, versionado y pruebas de copia',
          texto:
            'La ciberseguridad también depende de hábitos físicos en el aula o laboratorio compartidos y de verificar antes del día de la entrega que tus archivos respaldados abren sin errores.',
          ejemploReal: {
            titulo: 'Caso real: la USB corrupta el mismo día de la exposición',
            escenario:
              'Un equipo de 12mo grado termina el documento Word del Proyecto Final a medianoche, lo copia en una sola memoria USB vieja sin probar si abre y al llegar al laboratorio la memoria pide "Formatear disco".',
            riesgo:
              'Al depender de un solo soporte sin copia desconectada en la nube ni prueba previa de apertura, pierden el informe completo horas antes de la defensa oral.',
            defensa:
              'Mantener versión fechada en el teléfono de respaldo, otra en la USB verificando que abre correctamente en otro equipo y una copia adicional en la nube del curso.',
          },
          comparativa: {
            encabezadoRiesgo: 'Error común de respaldo e higiene',
            encabezadoDefensa: 'Práctica segura profesional',
            filas: [
              {
                riesgo: 'Guardar 3 copias en "Descargas", "Documentos" y "WhatsApp" del mismo móvil',
                defensa: 'Distribuir en PC/móvil + USB independiente + nube educativa (regla 3-2-1)',
              },
              {
                riesgo: 'Dejar abierta la sesión en una PC compartida del laboratorio',
                defensa: 'Usar navegación privada y pulsar Cerrar sesión antes de levantarse',
              },
              {
                riesgo: 'Bloquear pantalla tras 10 minutos con PIN de "0000"',
                defensa: 'Bloqueo automático en 30 segundos con PIN largo o biometría y ocultando notificaciones SMS',
              },
            ],
          },
        },
      ],
      autoevaluacion: [
        'Sé explicar por qué 3 carpetas en un mismo dispositivo NO cumplen la regla 3-2-1.',
        'Recuerdo el orden exacto de respuesta ante cuenta vulnerada: aislar, cambiar clave desde equipo limpio y cerrar sesiones.',
        'Mantengo bloqueo rápido y versiones verificadas de mi Proyecto Final.',
      ],
      quiz: [
        {
          id: 'q4-1',
          pregunta: 'En la regla de respaldo 3-2-1, ¿qué significa el número "1"?',
          opciones: [
            'Guardar al menos una versión diaria dentro de una carpeta oculta del mismo dispositivo',
            'Mantener al menos una copia aislada fuera del equipo principal o en nube segura',
            'Crear un único archivo comprimido que reúna todos los documentos del proyecto final',
            'Utilizar exclusivamente un soporte físico extraíble para evitar copias duplicadas',
          ],
          correcta: 1,
          explicacion:
            'Una copia aislada o fuera del equipo impide que un ransomware o falla local destruya todos los respaldos a la vez.',
        },
        {
          id: 'q4-2',
          pregunta: '¿Qué debes hacer primero si entregaste por error tu contraseña en una página phishing?',
          opciones: [
            'Eliminar el historial del navegador y cambiar la clave desde el mismo enlace recibido',
            'Cambiar la clave desde un equipo limpio, revocar sesiones abiertas y activar 2FA',
            'Esperar la notificación de acceso sospechoso para confirmar si la clave fue probada',
            'Desinstalar el navegador móvil manteniendo abierta la sesión hasta expirar el token',
          ],
          correcta: 1,
          explicacion:
            'Cambiar la contraseña de inmediato y revocar sesiones activas corta el acceso del atacante.',
        },
        {
          id: 'q4-3',
          pregunta: '¿Por qué es riesgoso dejar sesiones abiertas en computadoras compartidas del laboratorio?',
          opciones: [
            'Porque el usuario siguiente puede acceder a tu cuenta o alterar tus entregas',
            'Porque consume la memoria caché del navegador impidiendo abrir nuevos enlaces',
            'Porque bloquea el acceso simultáneo del mismo equipo en la red del laboratorio',
            'Porque deshabilita la verificación de certificados TLS al reiniciar el equipo',
          ],
          correcta: 0,
          explicacion:
            'En equipos compartidos siempre se debe cerrar sesión al terminar para proteger tu identidad y trabajos.',
        },
        {
          id: 'q4-4',
          pregunta: 'Al guardar copias de tu Proyecto Final, ¿cuál es la estrategia más segura?',
          opciones: [
            'Mantener tres copias organizadas por fecha dentro de carpetas distintas del mismo teléfono',
            'Conservar copia en el equipo, memoria USB verificada y respaldo en la nube escolar',
            'Enviar el documento terminado únicamente al grupo de mensajería para consultarlo en línea',
            'Comprimir el archivo con contraseña en el escritorio sin copiarlo a soportes externos',
          ],
          correcta: 1,
          explicacion:
            'Tener copias verificadas en más de un medio protege tu proyecto ante pérdidas o fallos.',
        },
        {
          id: 'q4-5',
          pregunta: 'Si una app de calculadora pide permiso para leer tus mensajes SMS y cámara, ¿qué debes hacer?',
          opciones: [
            'Conceder los permisos de forma temporal y revocarlos manualmente al cerrar la aplicación',
            'Denegar esos permisos innecesarios y desinstalar la app si no proviene de fuente confiable',
            'Permitir el acceso únicamente a los SMS manteniendo bloqueada la cámara del teléfono',
            'Instalar la aplicación en modo sin conexión para evitar que lea notificaciones previas',
          ],
          correcta: 1,
          explicacion:
            'Las aplicaciones legítimas solo solicitan permisos coherentes con su función real.',
        },
        {
          id: 'q4-6',
          pregunta: 'ANÁLISIS CRÍTICO: Un estudiante guarda 3 copias de su proyecto final en tres carpetas distintas dentro del MISMO teléfono. ¿Cumple la regla 3-2-1?',
          opciones: [
            'Sí, porque conserva tres archivos independientes que permiten restaurar versiones previas',
            'No, porque usa un único soporte sin copia externa y un fallo o ransomware borra todo',
            'Sí, siempre que una de las carpetas permanezca comprimida y protegida con contraseña local',
            'No, porque la regla exige obligatoriamente cuatro copias distribuidas en nubes comerciales',
          ],
          correcta: 1,
          explicacion:
            'La regla 3-2-1 exige al menos 2 soportes distintos y 1 copia fuera del dispositivo principal.',
        },
        {
          id: 'q4-7',
          pregunta: 'Si reutilizabas la misma contraseña en el correo y en una red social filtrada, al enterarte de la brecha debes:',
          opciones: [
            'Cambiar únicamente la clave de la red social afectada para mantener acceso en las demás',
            'Cambiar todas las cuentas donde repetías esa clave usando frases únicas y 2FA activo',
            'Activar la autenticación en dos pasos manteniendo la contraseña original en el correo',
            'Esperar a recibir alertas de inicio de sesión antes de modificar cuentas secundarias',
          ],
          correcta: 1,
          explicacion:
            'Los atacantes prueban claves filtradas en todos los servicios populares; cada cuenta requiere clave única.',
        },
        {
          id: 'q4-8',
          pregunta: '¿Por qué es importante ocultar la vista previa de mensajes SMS cuando la pantalla del teléfono está bloqueada?',
          opciones: [
            'Porque reduce el consumo en segundo plano de las aplicaciones de mensajería y datos',
            'Porque evita que terceros lean códigos OTP temporales sin desbloquear el dispositivo',
            'Porque cifra automáticamente los mensajes entrantes antes de guardarlos en la tarjeta SIM',
            'Porque impide que aplicaciones externas soliciten permisos de lectura sobre el historial SMS',
          ],
          correcta: 1,
          explicacion:
            'Si los códigos SMS aparecen completos en la pantalla bloqueada, cualquiera con acceso físico temporal puede robar cuentas.',
        },
        {
          id: 'q4-9',
          pregunta: '¿Cuál es el primer paso de contención técnica si notas que instalaste un archivo APK malicioso en tu teléfono?',
          opciones: [
            'Desconectar Wi-Fi y datos móviles para cortar el envío oculto de información al exterior',
            'Abrir la banca móvil y el correo desde ese equipo para verificar si hubo transferencias',
            'Reiniciar el navegador web y limpiar cookies manteniendo activas las redes disponibles',
            'Compartir el instalador con otro dispositivo del grupo para analizar si pide los mismos permisos',
          ],
          correcta: 0,
          explicacion:
            'Aislar el dispositivo de la red corta la comunicación del malware mientras cambias tus claves desde otro equipo limpio.',
        },
        {
          id: 'q4-10',
          pregunta: '¿Qué hábito garantiza que un respaldo del Proyecto Final realmente servirá si falla tu computadora?',
          opciones: [
            'Copiar el archivo en dos carpetas locales distintas manteniendo el mismo nombre original',
            'Comprobar que la copia en USB o nube abre íntegra en otro dispositivo antes de entregar',
            'Comprimir el documento en formato ZIP sin verificar si el archivo interno quedó dañado',
            'Guardar el enlace web del borrador en el historial del navegador del equipo principal',
          ],
          correcta: 1,
          explicacion:
            'Un respaldo no probado puede estar vacío o dañado; comprobar su apertura garantiza recuperación real.',
          nivel: 'basico',
        },
        {
          id: 'q4-11',
          pregunta:
            'DESAFÍO INTEGRADOR: Tres horas antes de defender su Proyecto Final, una estudiante nota en el laboratorio escolar que abrió un enlace phishing en su teléfono, dejó su sesión del correo abierta en la PC compartida y solo tiene su informe en una memoria USB que aún no ha probado. ¿Cuál secuencia de respuesta protege simultáneamente sus cuentas y su proyecto?',
          opciones: [
            'Limpiar el historial del navegador compartido, desconectar la USB y cambiar la clave al terminar el día',
            'Cerrar la PC, cambiar claves y activar 2FA desde equipo limpio, y probar/duplicar la USB',
            'Apagar el monitor del laboratorio y copiar el informe en tres carpetas diferentes dentro de la misma USB',
            'Cambiar únicamente la clave del teléfono manteniendo abierta la sesión del correo en la PC escolar',
          ],
          correcta: 1,
          explicacion:
            'La respuesta correcta combina cierre físico en equipo compartido, rotación inmediata de credenciales desde dispositivo limpio y verificación/duplicación inmediata del archivo en soportes independientes.',
          nivel: 'integrador',
          tiempoSegundos: 90,
        },
      ],
    },
    {
      id: 'clase-5',
      numero: 5,
      titulo: 'Clase 5: Teleformación, Moodle y Brecha Digital en Cuba',
      resumen:
        'Domina la base teórica y práctica del Proyecto Final: qué es un LMS, arquitectura de Moodle, métodos interactivos, roles, resiliencia offline y brecha digital en Cuba.',
      duracion: '50 min',
      objetivos: [
        'Explicar el fundamento del constructivismo social en Moodle y la función pedagógica de sus métodos interactivos.',
        'Evaluar cómo los diseños web ligeros con soporte offline contribuyen a reducir la brecha digital en el contexto cubano.',
      ],
      competencias: ['Conceptualización de LMS/EVEA', 'Uso formativo de Moodle', 'Análisis de brecha digital'],
      contenido: [
        {
          subtitulo: '1. Qué es una plataforma de teleformación (LMS) y por qué destaca Moodle',
          texto:
            'Una plataforma de teleformación o LMS (Learning Management System) es un sistema web diseñado para distribuir contenidos educativos, organizar actividades evaluativas, registrar calificaciones y mantener la interacción docente-estudiante más allá del horario físico del aula. Moodle (Modular Object-Oriented Dynamic Learning Environment) se basa en el modelo pedagógico del constructivismo social: el conocimiento se construye mejor colaborando, debatiendo y aplicando lo aprendido.',
          diagrama: 'moodle',
          puntosClave: [
            'Código abierto (Software Libre): Cualquier universidad o IPU puede instalarlo, personalizarlo y traducirlo sin pagar licencias comerciales costosas.',
            'Estructura modular y escalable: Organiza cursos por temas o clases, recursos descargables (PDF), cuestionarios, tareas y foros.',
            'Separación estricta de roles: Distingue privilegios entre Docente (configura evaluaciones, recalifica entregas, controla accesos y reinicios) y Estudiante/Equipo (estudia, debate y envía evidencias).',
          ],
        },
        {
          subtitulo: '2. Métodos interactivos de Moodle: del consumo pasivo al aprendizaje activo',
          texto:
            'Una plataforma educativa fracasa si se limita a colgar archivos PDF planos. Lo que convierte a Moodle en un aula virtual auténtica es la combinación de sus métodos interactivos, cada uno con un objetivo formativo diferente:',
          puntosClave: [
            'Foro de debate: Permite argumentación asincrónica en hilos donde cada equipo reflexiona sobre casos reales, formula dudas, responde a compañeros y construye criterio propio.',
            'Cuestionarios (Quizzes): Miden comprensión con tiempo limitado por pregunta, barajado por equipo, pérdida real ante fallos o tiempo vencido y reintento parcial, evitando copias mecánicas.',
            'Tareas autoevaluables y recalificables: Exigen redacción propia analizada por criterios pedagógicos y sujeta a revisión directa del profesor.',
            'Laboratorios, glosarios y chats educativos: Practican habilidades concretas (como analizar la seguridad de contraseñas) y consolidan vocabulario técnico.',
          ],
        },
        {
          subtitulo: '3. Teleformación en Cuba y superación de la brecha digital',
          texto:
            'La brecha digital no se refiere únicamente a tener o no internet: comprende tres dimensiones clave —acceso físico a dispositivos/conectividad, costo asequible de los datos y habilidades reales para utilizar la tecnología de manera productiva y segura—. En Cuba, Moodle es la plataforma estándar de los Entornos Virtuales de Enseñanza-Aprendizaje (EVEA) universitarios y resulta estratégica en el nivel preuniversitario.',
          ejemploReal: {
            titulo: 'Caso real: estudio colaborativo por equipos con conectividad limitada',
            escenario:
              'En un grupo de 12mo grado del IPU solo uno o dos estudiantes del equipo tienen datos móviles disponibles en el aula, mientras la entrega final pide capturas reales de participación.',
            riesgo:
              'Si la plataforma exigiera videollamadas continuas o videos pesados en vivo, los equipos con menos recursos quedarían excluidos.',
            defensa:
              'Un aula ligera con clases textuales descargables, esquemas vectoriales, modo offline en la app y organización por equipos de 4–6 integrantes permite trabajar juntos consumiendo datos mínimos.',
          },
          comparativa: {
            encabezadoRiesgo: 'Enfoque que amplía la brecha digital',
            encabezadoDefensa: 'Estrategia Moodle inclusiva y segura',
            filas: [
              {
                riesgo: 'Subir solo videos pesados de 500 MB imposibles de abrir por datos',
                defensa: 'Texto estructurado, esquemas ligeros y PDF optimizados para lectura offline',
              },
              {
                riesgo: 'Evaluar sin control de acceso ni separación de roles',
                defensa: 'Tokens autenticados por grupo, registro de equipo y respaldo en servidor',
              },
              {
                riesgo: 'Permitir copiar y pegar consignas sin análisis',
                defensa: 'Detección anti-copia, límite de tiempo por pregunta y recalificación docente',
              },
            ],
          },
        },
        {
          subtitulo: '4. Cómo conectar esta clase directamente con tu Proyecto Final',
          texto:
            'Las Preguntas 1, 2, 3 y 4 del Proyecto Final evalúan exactamente lo trabajado aquí: definir teleformación y Moodle (Preg. 1), explicar sus características y métodos interactivos (Preg. 2), argumentar su papel frente a la brecha digital en Cuba (Preg. 3) y demostrar tu participación real mediante los 20 puntos acumulados en Quizzes (8), Tareas (8) y Foro (4) más capturas en los Anexos.',
          puntosClave: [
            'Redacta las Preguntas 1, 2 y 3 con explicaciones amplias y ejemplos propios; evita definiciones de dos líneas.',
            'Incluye en los Anexos capturas nítidas de tus calificaciones, foro y tareas dentro de esta aplicación.',
            'Recuerda que la exposición oral el día de la discusión vale 60 de los 100 puntos finales.',
          ],
        },
      ],
      autoevaluacion: [
        'Puedo explicar con claridad qué es un LMS, el constructivismo social de Moodle y sus ventajas de software libre.',
        'Conozco la función pedagógica de Foro, Quiz, Tareas y Laboratorios dentro del aula virtual.',
        'Comprendo las dimensiones de la brecha digital en Cuba y cómo entornos ligeros ayudan a reducirla.',
      ],
      quiz: [
        {
          id: 'q5-1',
          pregunta: '¿Qué define con mayor precisión a Moodle dentro del ámbito educativo?',
          opciones: [
            'Un repositorio documental para almacenar archivos PDF compartidos sin seguimiento',
            'Un sistema LMS de código abierto orientado a aulas virtuales y constructivismo social',
            'Una plataforma de videoconferencias sincrónicas pensada para sustituir libros impresos',
            'Un gestor administrativo de expedientes escolares desconectado de evaluaciones en línea',
          ],
          correcta: 1,
          explicacion:
            'Moodle es un LMS libre y modular creado para gestionar cursos, interacción educativa, evaluaciones y seguimiento académico.',
        },
        {
          id: 'q5-2',
          pregunta: '¿Por qué es incompleto decir que los métodos interactivos de Moodle son "solo foro y quiz"?',
          opciones: [
            'Porque en Moodle todas las actividades utilizan exactamente el mismo tipo de calificación fija',
            'Porque articula debate (foro), medición cronometrada (quiz), tareas con rúbrica y práctica',
            'Porque únicamente el profesor puede iniciar hilos de debate y modificar entregas enviadas',
            'Porque los cuestionarios cumplen una función meramente recreativa sin peso en el curso',
          ],
          correcta: 1,
          explicacion:
            'En Moodle cada método interactivo impulsa procesos cognitivos distintos: debate, autoevaluación, producción y retroalimentación docente.',
        },
        {
          id: 'q5-3',
          pregunta: '¿Qué abarca realmente el concepto de "brecha digital" en el contexto educativo?',
          opciones: [
            'Únicamente las diferencias de velocidad de procesador entre teléfonos y computadoras',
            'Desigualdades en acceso físico, costo de datos y competencias digitales formativas',
            'Solo la distancia geográfica entre los centros escolares y las torres de telefonía móvil',
            'El contraste entre quienes utilizan software propietario y quienes usan aplicaciones móviles',
          ],
          correcta: 1,
          explicacion:
            'La brecha digital incluye tanto la infraestructura y conectividad como las competencias tecnológicas reales.',
        },
        {
          id: 'q5-4',
          pregunta: '¿Por qué Moodle resulta estratégico para escuelas e institutos preuniversitarios en Cuba?',
          opciones: [
            'Porque exige servidores comerciales externos con licencias pagadas por matrícula anual',
            'Porque es software libre sin costo de licencia, adaptable a redes locales y móviles ligeros',
            'Porque sustituye el acompañamiento pedagógico del docente por respuestas automáticas fijas',
            'Porque obliga a transmitir clases en video HD continuo como requisito de acreditación',
          ],
          correcta: 1,
          explicacion:
            'Su carácter libre, modular y ligero permite desplegar aulas virtuales accesibles desde redes educativas cubanas y móviles.',
        },
        {
          id: 'q5-5',
          pregunta: '¿Qué principio de seguridad justifica que en un aula virtual solo el profesor pueda reiniciar intentos o recalificar entregas?',
          opciones: [
            'Integridad evaluativa y control de acceso basado en roles (RBAC)',
            'Redundancia de copias locales mediante sincronización asíncrona',
            'Cifrado simétrico de sesiones entre navegadores móviles del grupo',
            'Compresión de recursos multimedia en caché sin conexión permanente',
          ],
          correcta: 0,
          explicacion:
            'Separar privilegios entre estudiante y docente protege la integridad de las calificaciones.',
        },
        {
          id: 'q5-6',
          pregunta: 'ANÁLISIS CRÍTICO: En un grupo de 12mo grado, varios equipos tienen pocos datos móviles y comparten un teléfono por equipo. ¿Cuál combinación en Moodle ayuda más a reducir la brecha digital?',
          opciones: [
            'Transmitir sesiones diarias de video en vivo manteniendo los textos solo en línea',
            'Combinar guías descargables offline con trabajo en equipos y envíos ligeros',
            'Sustituir todas las tareas evaluadas por lecturas extensas sin interacción grupal',
            'Permitir compartir una misma contraseña única entre los distintos equipos del aula',
          ],
          correcta: 1,
          explicacion:
            'El estudio con materiales ligeros descargables unido al trabajo por equipo optimiza la conectividad limitada.',
        },
        {
          id: 'q5-7',
          pregunta: 'En el Proyecto Final de este curso, la Pregunta 4 vale 20 puntos exactos. ¿Cómo se distribuyen esos 20 puntos en Moodle?',
          opciones: [
            'De Portada (4 pts), Introducción (8 pts) y Bibliografía formal (8 pts)',
            'De Quizzes (8 pts), Tareas (8 pts) y Foro evaluado por parámetros (4 pts)',
            'De Defensa oral (10 pts), Anexos visuales (6 pts) y Asistencia (4 pts)',
            'De Laboratorio de claves (10 pts), Foro (5 pts) y Portada creativa (5 pts)',
          ],
          correcta: 1,
          explicacion:
            'La distribución exacta es 8 + 8 + 4 = 20 puntos evaluados por la interacción real del equipo.',
        },
        {
          id: 'q5-8',
          pregunta: '¿En qué se apoya el enfoque pedagógico del "constructivismo social" sobre el que está diseñado Moodle?',
          opciones: [
            'En estudiar lecturas de manera individual y memorizar definiciones sin intervención grupal',
            'En construir conocimiento debatiendo con pares, aplicando conceptos y recibiendo guía',
            'En limitar la interacción al envío unilateral de cuestionarios de opción múltiple',
            'En reemplazar el seguimiento del docente por evaluaciones totalmente anónimas',
          ],
          correcta: 1,
          explicacion:
            'El constructivismo social sostiene que el aprendizaje se profundiza al debatir ideas, resolver problemas y compartir producciones.',
        },
        {
          id: 'q5-9',
          pregunta: 'Si en el Proyecto Final entregas un informe con portada en hoja blanca sin estética ni datos completos, ¿qué ocurre según la rúbrica oficial?',
          opciones: [
            'Se evalúa únicamente el desarrollo teórico sin afectar el puntaje de estructura',
            'Se aplican descuentos directos en Portada (-3 pts por hoja blanca) y faltan criterios',
            'Se transfiere automáticamente la penalización al bloque de la defensa oral de 60 pts',
            'No recibe descuento siempre que las conclusiones y anexos estén correctamente ordenados',
          ],
          correcta: 1,
          explicacion:
            'La portada exige escuela, título, grupo e integrantes junto a un diseño cuidado; una hoja blanca simple pierde 3 pts.',
        },
        {
          id: 'q5-10',
          pregunta: '¿Qué valor real tienen los "Anexos propuestos" dentro del informe del Proyecto Final?',
          opciones: [
            'Valen igual que Introducción o Conclusiones (10/100) y demuestran el trabajo con capturas',
            'Son opcionales dentro de la rúbrica y solo suman puntos si faltan respuestas teóricas',
            'Tienen un valor simbólico de 2 puntos y no requieren evidencias de quizzes ni foro',
            'Sustituyen la calificación obtenida en la Pregunta 4 cuando el documento se envía en PDF',
          ],
          correcta: 0,
          explicacion:
            'Los anexos aportan evidencia visual verificable de quizzes, foro y tareas junto a la bibliografía consultada.',
          nivel: 'basico',
        },
        {
          id: 'q5-11',
          pregunta:
            'DESAFÍO INTEGRADOR: Un departamento docente evalúa dos estrategias para su aula virtual de 12mo grado: la Estrategia X distribuye únicamente archivos PDF por un canal de mensajería sin separación de roles ni control de copias; la Estrategia Y implementa un entorno modular tipo Moodle con acceso ligero offline, aislamiento entre consola docente y aula estudiantil, foro en hilos con anti-copia y cuestionarios cronometrados. ¿Qué diagnóstico académico-técnico es rigurosamente cierto?',
          opciones: [
            'La Estrategia X cumple mejor el constructivismo social porque los chats ordenan entregas por fecha',
            'La Estrategia Y asegura trazabilidad, integridad y aprendizaje activo mitigando brechas digitales',
            'Ambas estrategias ofrecen equivalente integridad sobre calificaciones y autoría estudiantil real',
            'La Estrategia Y amplía la brecha digital al habilitar lectura offline y límite de intentos',
          ],
          correcta: 1,
          explicacion:
            'Un EVEA genuino une arquitectura didáctica interactiva, control estricto de roles e integridad evaluativa con optimización ligera para contextos de datos limitados.',
          nivel: 'integrador',
          tiempoSegundos: 90,
        },
      ],
    },
    {
      id: 'clase-6',
      numero: 6,
      titulo: 'Clase 6: Redes Sociales, Huella Digital y Privacidad en la Adolescencia',
      resumen:
        'Protege tu identidad en WhatsApp, Telegram, Instagram y TikTok: controla metadatos EXIF y huella digital, evita oversharing y doxing, y aplica el protocolo frente al ciberacoso.',
      duracion: '50 min',
      objetivos: [
        'Auditar los ajustes críticos de privacidad, metadatos y dispositivos vinculados en mensajería y redes sociales.',
        'Aplicar el protocolo ético y seguro de preservación de evidencia, bloqueo y denuncia frente a doxing, suplantación o ciberacoso.',
      ],
      competencias: ['Auditoría de privacidad en redes', 'Gestión de huella digital y EXIF', 'Protocolo ante ciberacoso y sextorsión'],
      contenido: [
        {
          subtitulo: '1. Huella digital activa, pasiva y metadatos ocultos',
          texto:
            'Cada fotografía subida a un estado, cada nota de voz, comentario público o clic en redes sociales construye tu huella digital. Aunque borres una historia a los pocos minutos, otras personas pueden haber tomado capturas de pantalla o reenviado el archivo, perdiendo tú el control definitivo sobre esa información. Además, existe una huella invisible compuesta por los metadatos que las aplicaciones registran automáticamente.',
          diagrama: 'privacidad',
          puntosClave: [
            'Huella digital activa vs. pasiva: La activa incluye lo que publicas voluntariamente (fotos, estados, comentarios); la pasiva reúne horarios de conexión, búsquedas, ubicaciones y preferencias rastreadas en segundo plano.',
            'Oversharing (sobreexposición): Subir fotos con el uniforme del IPU, credenciales escolares, ubicación en tiempo real o rutinas familiares permite reconstruir dónde vives, estudias y a qué hora estás solo.',
            'Metadatos EXIF en imágenes: Muchas fotos originales enviadas como documento conservan el modelo exacto del teléfono, la hora y coordenadas GPS si no se filtran.',
          ],
        },
        {
          subtitulo: '2. Auditoría real de privacidad en WhatsApp, Telegram, Instagram y TikTok',
          texto:
            'Las redes sociales vienen configuradas de fábrica para maximizar el alcance público y la recolección de datos, no tu seguridad. Dedicar 10 minutos a revisar estos ajustes reduce drásticamente los riesgos de secuestro de cuentas y contacto no deseado.',
          puntosClave: [
            'Cuenta privada y aprobación manual: Configura tus perfiles para que solo seguidores aprobados vean historias, descarguen videos o puedan etiquetarte.',
            'WhatsApp y Telegram blindados: Limita "Última vez y en línea", "Foto de perfil" e invitaciones a grupos a "Mis contactos", y activa el PIN de Verificación en dos pasos interno de la app.',
            'Sesiones y apps conectadas: Revisa mensualmente "Dispositivos vinculados" para cerrar sesiones abiertas en PCs prestadas y revoca permisos a test virales o juegos que piden tu correo y lista de amigos.',
          ],
        },
        {
          subtitulo: '3. Riesgos críticos: Doxing, Suplantación, Sextorsión y Ciberacoso',
          texto:
            'En la etapa preuniversitaria pueden surgir agresiones digitales que cruzan la línea entre el mundo virtual y el daño emocional o físico real. Identificar cada táctica te permite frenar la cadena a tiempo.',
          ejemploReal: {
            titulo: 'Caso real: invitación anónima a grupo + difusión humillante',
            escenario:
              'Un número extranjero desconocido mete a varios estudiantes en un grupo de WhatsApp con el título "Pack o chismes del IPU" y empieza a pedir fotos privadas o a reenviar capturas burlescas de un compañero.',
            riesgo:
              'Participar, comentar o reenviar ese contenido convierte a quien lo comparte en cómplice de ciberacoso o difusión no consentida; además esos grupos suelen robar fotos de perfil para suplantaciones o extorsión.',
            defensa:
              'Configurar "Grupos -> Mis contactos" para impedir que desconocidos te agreguen, guardar captura de evidencia del número agresor, salir y reportar inmediatamente en la app y con adultos/docentes.',
          },
          comparativa: {
            encabezadoRiesgo: 'Exposición común en redes',
            encabezadoDefensa: 'Ajuste o respuesta correcta',
            filas: [
              {
                riesgo: 'Foto de perfil y grupos abiertos a "Todos"',
                defensa: 'Restringir foto de perfil, info y grupos a "Mis contactos"',
              },
              {
                riesgo: 'Reenviar capturas o memes privados para "opinar en el grupo"',
                defensa: 'Cortar la difusión, no reenviar, apoyar a la víctima y reportar',
              },
              {
                riesgo: 'Borrar chats amenazantes por miedo antes de pedir ayuda',
                defensa: 'Conservar capturas con enlaces/números antes de bloquear y denunciar',
              },
            ],
          },
        },
        {
          subtitulo: '4. Protocolo seguro si sufren acoso, doxing o suplantación',
          texto:
            'Si descubres un perfil falso usando tu foto y nombre, recibes amenazas de publicar datos personales (doxing) o intentan extorsionarte por imágenes (sextorsión), jamás cedas ni pagues: quien extorsiona siempre pide más. Actúa siguiendo estos tres pasos:',
          puntosClave: [
            '1) Preserva evidencia sin responder provocaciones: Captura perfil, URL exacta, número telefónico y mensajes recibidos antes de bloquear.',
            '2) Bloquea accesos y alerta a tu círculo: Cambia contraseñas, revisa 2FA y avisa a tus contactos cercanos para que nadie caiga en estafas desde el perfil falso.',
            '3) Reporta y pide respaldo adulto: Utiliza la denuncia oficial dentro de la plataforma y acude de inmediato a tu familia o profesores del IPU.',
          ],
        },
      ],
      autoevaluacion: [
        'Distingo huella digital activa, huella pasiva y el riesgo real de los metadatos y el oversharing.',
        'Tengo revisados mis ajustes de foto, grupos, sesiones vinculadas y PIN 2FA en mensajería.',
        'Sé preservar evidencia, bloquear y buscar ayuda adulta sin ceder ante doxing o sextorsión.',
      ],
      quiz: [
        {
          id: 'q6-1',
          pregunta: '¿Qué describe con mayor exactitud el concepto de "huella digital"?',
          opciones: [
            'Los datos biométricos almacenados localmente para desbloquear aplicaciones bancarias',
            'El rastro permanente de publicaciones, metadatos y actividad al navegar e interactuar',
            'El historial temporal de navegación que desaparece al cerrar una ventana privada',
            'La dirección IP asignada por el router mientras el equipo permanece conectado al Wi-Fi',
          ],
          correcta: 1,
          explicacion:
            'Tu huella digital abarca tanto lo que compartes (fotos, mensajes) como los registros y metadatos generados al navegar.',
        },
        {
          id: 'q6-2',
          pregunta: '¿Por qué es riesgoso publicar historias en tiempo real mostrando el frente de tu escuela, tu horario fijo o documentos personales (oversharing)?',
          opciones: [
            'Porque permite que las aplicaciones indexen tus contactos locales en buscadores públicos',
            'Porque revela tus rutinas, ubicación física y datos privados facilitando suplantación o acoso',
            'Porque desactiva automáticamente el cifrado de extremo a extremo en los chats vinculados',
            'Porque incrementa la recopilación de metadatos EXIF cuando el video supera los 30 segundos',
          ],
          correcta: 1,
          explicacion:
            'La sobreexposición de rutinas, uniformes y ubicaciones facilita tanto ataques físicos como ingeniería social dirigida.',
        },
        {
          id: 'q6-3',
          pregunta: '¿Qué ajuste básico en WhatsApp o Telegram impide que un atacante secuestre tu cuenta aunque logre leer tu SMS de activación?',
          opciones: [
            'Restringir la visibilidad de foto de perfil y última conexión a "Solo mis contactos"',
            'Activar la verificación en dos pasos mediante un PIN propio dentro de la aplicación',
            'Desactivar las notificaciones emergentes cuando la pantalla del equipo está bloqueada',
            'Cerrar manualmente los chats recientes antes de conectarse a redes Wi-Fi compartidas',
          ],
          correcta: 1,
          explicacion:
            'El PIN de verificación en dos pasos dentro de WhatsApp o Telegram añade una clave independiente del SMS.',
        },
        {
          id: 'q6-4',
          pregunta: '¿Cómo se llama la práctica maliciosa de investigar y publicar en redes datos privados de una persona (dirección, teléfono real, familia) para intimidarla?',
          opciones: ['Oversharing', 'Doxing', 'Typosquatting', 'Sextorsión'],
          correcta: 1,
          explicacion:
            'El doxing consiste en exponer públicamente información privada de alguien sin su consentimiento para acosar o extorsionar.',
        },
        {
          id: 'q6-5',
          pregunta: 'Si en un grupo estudiantil circula un video o captura humillante de un compañero, ¿cuál es la conducta ética y segura?',
          opciones: [
            'Consultar en el mismo grupo quién originó la imagen para advertirle en privado',
            'No reenviarlo, rechazar el ciberacoso, reportar el contenido y avisar a un docente o adulto',
            'Guardar la captura sin comentarla y silenciar el chat hasta que los demás la eliminen',
            'Reenviar el aviso a otro grupo cercano alertando sobre el perfil que publicó la imagen',
          ],
          correcta: 1,
          explicacion:
            'Reenviar contenido humillante o íntimo sin permiso amplifica el daño del ciberacoso; frenar la difusión corta la agresión.',
        },
        {
          id: 'q6-6',
          pregunta: '¿Por qué conviene configurar en tus redes quién puede agregarte a grupos y ver tu foto de perfil como "Solo mis contactos"?',
          opciones: [
            'Para impedir que desconocidos te agreguen a grupos maliciosos o usen tu foto para clonar',
            'Para cifrar de extremo a extremo los metadatos EXIF de todas las imágenes enviadas',
            'Para evitar que las aplicaciones externas soliciten permisos sobre tu correo electrónico',
            'Para bloquear automáticamente enlaces acortados enviados desde números agendados',
          ],
          correcta: 0,
          explicacion:
            'Limitar foto, última conexión e invitaciones a contactos reduce enormemente la suplantación y el contacto no deseado.',
        },
        {
          id: 'q6-7',
          pregunta: 'Un "test de personalidad" en una red social te pide iniciar sesión con tu cuenta principal y conceder permiso para ver correo, amigos y publicaciones privadas. ¿Qué debes hacer?',
          opciones: [
            'Conceder el acceso de lectura y revocar el permiso al finalizar el test en unos minutos',
            'Rechazar los permisos porque esas apps recolectan datos y contactos para spam o engaños',
            'Iniciar sesión con modo incógnito para impedir que la plataforma registre tu correo real',
            'Aceptar únicamente el acceso a tu lista de amigos manteniendo oculto el correo principal',
          ],
          correcta: 1,
          explicacion:
            'Aplicar el principio de mínimo privilegio en redes implica negar permisos excesivos a apps externas dudosas.',
        },
        {
          id: 'q6-8',
          pregunta: 'ANÁLISIS CRÍTICO: Un estudiante borra hoy de Instagram una foto comprometedora que subió hace 10 minutos, convencido de que desapareció de Internet. ¿Por qué esa idea es falsa?',
          opciones: [
            'Porque las plataformas conservan copias públicas visibles en buscadores por 30 días',
            'Porque terceros pudieron capturar pantalla o reenviar la imagen perdiendo el control',
            'Porque al eliminar una publicación solo se oculta el texto manteniendo la imagen visible',
            'Porque los metadatos EXIF replican la fotografía original dentro de la galería del grupo',
          ],
          correcta: 1,
          explicacion:
            'En Internet, una vez publicado un contenido pierdes control sobre copias locales o reenvíos hechos por terceros.',
        },
        {
          id: 'q6-9',
          pregunta: '¿Qué información oculta suelen contener los metadatos EXIF cuando envías una foto original tomada con el teléfono como "Documento"?',
          opciones: [
            'El historial de ediciones recientes y el listado de dispositivos vinculados a tu cuenta',
            'Fecha, hora, modelo exacto de dispositivo y posibles coordenadas GPS de la toma',
            'Los contactos etiquetados en la imagen junto al número telefónico del propietario',
            'Las contraseñas guardadas en caché y el identificador de red Wi-Fi del laboratorio',
          ],
          correcta: 1,
          explicacion:
            'Los metadatos EXIF pueden revelar ubicación exacta y modelo de cámara si la imagen se envía sin compresión ni filtrado.',
        },
        {
          id: 'q6-10',
          pregunta: 'Si alguien sufre extorsión en redes sociales bajo amenaza de difundir una foto si no entrega dinero o más fotos (sextorsión), ¿qué debe hacer primero?',
          opciones: [
            'Responder pidiendo una prórroga mientras borra inmediatamente toda la conversación previa',
            'No ceder ni pagar, guardar capturas de prueba, bloquear y buscar apoyo adulto para denunciar',
            'Cambiar su foto de perfil y nombre de usuario sin conservar capturas del agresor',
            'Crear una cuenta secundaria para intentar negociar la eliminación definitiva del archivo',
          ],
          correcta: 1,
          explicacion:
            'Ceder a la extorsión nunca detiene al atacante; guardar evidencia y apoyarse en adultos/autoridades permite actuar y protegerse.',
          nivel: 'analisis',
        },
        {
          id: 'q6-11',
          pregunta:
            'DESAFÍO INTEGRADOR: Un estudiante envía por chat como "Documento" sin comprimir una fotografía con uniforme escolar tomada frente a su edificio; además tiene la foto de perfil abierta a "Todos" y no activó el PIN interno de 2FA en WhatsApp. Semanas después un desconocido crea un perfil clonado con su foto, deduce su horario y exige dinero amenazando con difundir datos familiares (doxing). ¿Qué cadena de fallos y respuesta correcta explica el caso?',
          opciones: [
            'El envío como documento eliminó el GPS, pero el modo público habilitó la suplantación; debe borrar el chat y cambiar número',
            'Los EXIF intactos, el oversharing y el perfil abierto facilitaron doxing y clonación; debe guardar pruebas, no pagar, activar PIN 2FA y denunciar',
            'La falta de 2FA permitió leer su historial EXIF; basta configurar los grupos en "Mis contactos" y responder una advertencia formal',
            'Al borrar la foto original desaparecen los metadatos difundidos; luego conviene cerrar sesiones y negociar sin bloquear la cuenta',
          ],
          correcta: 1,
          explicacion:
            'La prevención exige controlar EXIF, visibilidad de perfil y 2FA interno; ante agresión ya iniciada, la regla absoluta es no ceder, conservar pruebas y buscar apoyo adulto/institucional.',
          nivel: 'integrador',
          tiempoSegundos: 90,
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
    titulo: 'Debate inaugural: Amenazas digitales cotidianas y valor pedagógico de Moodle',
    estado: 'debate',
    fijado: true,
    reacciones: {
      duda: [],
      suspenso: [],
      entendi: [],
      util: [],
    },
    mensaje:
      '¡Bienvenidos al foro académico del IPU Antonio López Fernández! Tras completar las lecciones, participen con criterio propio en este hilo o abran nuevas consultas: ¿qué caso real de ingeniería social o exposición en redes han identificado recientemente y qué ventajas concretas aporta una plataforma EVEA como Moodle frente a los chats informales?',
  },
  {
    id: 'foro-2',
    curso_id: 'ciberseguridad-ipu',
    autor: 'Estudiante Ejemplo (12mo 1)',
    rol: 'estudiante',
    fecha: 'Hace 2 días',
    parentId: 'foro-1',
    estado: 'entendi',
    reacciones: {
      duda: [],
      suspenso: [],
      entendi: [],
      util: [],
    },
    mensaje:
      'Profesor, la semana pasada recibí por WhatsApp un enlace acortado prometiendo un bono de datos si lo reenviaba a cinco grupos. Lo descarté sin abrirlo porque usaba urgencia artificial y un dominio extraño (phishing). En comparación con un chat común, Moodle ordena clases, dudas y calificaciones en un solo lugar.',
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
  '4. Práctica en Moodle (20 puntos exactos dentro de los 100 del informe): Interacción real del equipo en el Aula Virtual resolviendo los 6 cuestionarios (8 pts máx., perdiendo 1 pt por error o tiempo vencido y recuperando 0.5 pts en reintento), entregando las 6 tareas (8 pts máx.) y aportando en el foro de debate (4 pts máx.: 2 pts por aporte).';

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
      'Respuestas amplias y fundamentadas a las preguntas 1, 2 y 3 (40 pts) + Pregunta 4 (20 pts exactos = Quizzes 8 + Tareas 8 + Foro 4) en este Moodle.',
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
    descripcion: 'Nota automática de 6 Quizzes, 6 Tareas y Foro (20/100 → 8/40) más Anexos reales y Bibliografía (10/100 → 4/40).',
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
