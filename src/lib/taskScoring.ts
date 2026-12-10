import type {
  ForumEvaluationResult,
  ForumPost,
  MoodleEvidenceSnapshot,
  ReferenceAnswerPattern,
} from '../types/moodle.ts';

export interface LmsTapCriterion {
  id: string;
  label: string;
  detail: string;
  maxPuntos: number;
}

export const PREGUNTA4_QUIZ_TOTAL = 6;
export const PREGUNTA4_TASK_TOTAL = 6;
export const PREGUNTA4_QUIZ_MAX_PTS = 8;
export const PREGUNTA4_TASK_MAX_PTS = 8;
export const PREGUNTA4_FORUM_MAX_PTS = 4;
export const PREGUNTA4_FORUM_UNIT_PTS = 2; // Referencia base: 2 pts por aporte sólido (máx. 4 pts por parámetros)
export const PREGUNTA4_QUIZ_UNIT_PTS = PREGUNTA4_QUIZ_MAX_PTS / PREGUNTA4_QUIZ_TOTAL;
export const PREGUNTA4_TASK_UNIT_PTS = PREGUNTA4_TASK_MAX_PTS / PREGUNTA4_TASK_TOTAL;

export const FORUM_LMS_CRITERIA: LmsTapCriterion[] = [
  {
    id: 'participacion',
    label: 'Participación y constancia',
    detail: 'Cantidad de aportes originales publicados (meta: 2+ intervenciones reales).',
    maxPuntos: 25,
  },
  {
    id: 'argumentacion',
    label: 'Argumentación y dominio técnico',
    detail: 'Desarrollo claro con conceptos propios de ciberseguridad o teleformación.',
    maxPuntos: 30,
  },
  {
    id: 'interaccion',
    label: 'Interacción en hilos y diálogo',
    detail: 'Respuestas dentro de hilos, estados pedagógicos (🤔/⏳/💡) y valoración útil del grupo.',
    maxPuntos: 25,
  },
  {
    id: 'ejemplos',
    label: 'Ejemplos y aporte práctico',
    detail: 'Expone situaciones concretas del aula, redes sociales, protocolos o contexto cubano.',
    maxPuntos: 20,
  },
];

export function evaluateForumTeamScore(
  teamPosts: ForumPost[],
  override?: { puntos100?: number; retroalimentacion?: string },
  allForumPosts?: ForumPost[]
): ForumEvaluationResult {
  if (override && typeof override.puntos100 === 'number' && !Number.isNaN(override.puntos100)) {
    const safe100 = Math.max(0, Math.min(100, Math.round(override.puntos100)));
    const safeBase4 = Math.round(((safe100 / 100) * PREGUNTA4_FORUM_MAX_PTS) * 10) / 10;
    return {
      puntos100: safe100,
      puntosBase4: safeBase4,
      criterios: {
        participacion: Math.round((safe100 / 100) * 25),
        argumentacion: Math.round((safe100 / 100) * 30),
        interaccion: Math.round((safe100 / 100) * 25),
        ejemplos: Math.max(
          0,
          safe100 -
            Math.round((safe100 / 100) * 25) -
            Math.round((safe100 / 100) * 30) -
            Math.round((safe100 / 100) * 25)
        ),
      },
      resumen:
        override.retroalimentacion?.trim() ||
        `Calificación recalificada por el profesor (${safeBase4} / ${PREGUNTA4_FORUM_MAX_PTS} pts).`,
      gradedByTeacher: true,
      teacherFeedback: override.retroalimentacion?.trim() || '',
    };
  }

  if (!teamPosts || teamPosts.length === 0) {
    return {
      puntos100: 0,
      puntosBase4: 0,
      criterios: { participacion: 0, argumentacion: 0, interaccion: 0, ejemplos: 0 },
      resumen: 'Sin intervenciones publicadas en el foro todavía.',
      gradedByTeacher: false,
    };
  }

  const count = teamPosts.length;
  const teamPostIds = new Set(teamPosts.map((p) => p.id));

  let totalWords = 0;
  let uniqueTokens = new Set<string>();
  let domainHits = 0;
  let hasExternalReply = false;
  let hasSelfReply = false;
  let hasPedagogicalState = false;
  let helpfulReactions = 0;
  let exampleHits = 0;

  const hasExternalEngagement =
    Array.isArray(allForumPosts) &&
    allForumPosts.some(
      (p) =>
        Boolean(p.parentId) &&
        teamPostIds.has(String(p.parentId)) &&
        !teamPostIds.has(p.id)
    );

  teamPosts.forEach((post) => {
    const clean = String(post.mensaje || '')
      .replace(/^\[\[reply:[^\]]+\]\]\s*/i, '')
      .replace(/^@[^:\n]+:\s*/i, '')
      .trim();
    const { normalized, words, contentTokens } = normalizeAndTokenize(clean);
    totalWords += words.length;
    contentTokens.forEach((t) => uniqueTokens.add(t));

    GENERAL_TECH_KEYWORDS.forEach((kw) => {
      if (normalized.includes(kw)) domainHits += 1;
    });

    if (post.parentId) {
      if (teamPostIds.has(String(post.parentId))) {
        hasSelfReply = true;
      } else {
        hasExternalReply = true;
      }
    }
    if (post.estado && post.estado !== 'debate') hasPedagogicalState = true;
    if (post.reacciones) {
      helpfulReactions +=
        (post.reacciones.entendi?.length || 0) +
        (post.reacciones.util?.length || 0) +
        (post.reacciones.duda?.length || 0);
    }
    if (
      /(?:ejemplo|caso|whatsapp|sms|correo|telegram|instagram|tiktok|moodle|wifi|escuela|ipu|cuba|grupo|telefono|apk|enlace|contrasena|contraseña)/i.test(
        normalized
      )
    ) {
      exampleHits += 1;
    }
  });

  const avgWords = totalWords / count;
  const hasRealSubstance =
    domainHits >= 1 || exampleHits >= 1 || (totalWords >= 10 && uniqueTokens.size >= 7);

  if (!hasRealSubstance) {
    const puntos100 = totalWords < 5 || uniqueTokens.size < 3 ? 0 : 8;
    const puntosBase4 =
      Math.round(((puntos100 / 100) * PREGUNTA4_FORUM_MAX_PTS) * 10) / 10;
    const participacion = puntos100 > 0 ? 5 : 0;
    const interaccion = puntos100 > 0 && hasExternalReply ? 3 : 0;
    return {
      puntos100,
      puntosBase4,
      criterios: {
        participacion,
        argumentacion: 0,
        interaccion,
        ejemplos: 0,
      },
      resumen: `Evaluación automática (${puntosBase4}/4 pts): Aporte muy breve o sin contenido técnico evaluable; amplía con argumentos de ciberseguridad y ejemplos reales.`,
      gradedByTeacher: false,
    };
  }

  const participacion =
    count >= 2 && totalWords >= 14 ? 25 : count >= 2 ? 16 : totalWords >= 10 ? 14 : 6;

  const argumentacion =
    avgWords >= 18 && uniqueTokens.size >= 16 && domainHits >= 2
      ? 30
      : avgWords >= 12 && uniqueTokens.size >= 10 && domainHits >= 1
      ? 24
      : avgWords >= 8 && uniqueTokens.size >= 6
      ? 16
      : domainHits >= 1
      ? 8
      : 3;

  const hasSelfReplyOnly = hasSelfReply && !hasExternalReply;
  let interaccion = hasExternalReply ? 12 : count >= 2 && !hasSelfReplyOnly ? 10 : 6;
  if (hasExternalReply) interaccion += 7;
  else if (hasExternalEngagement) interaccion += 4;
  if (hasPedagogicalState) interaccion += 4;
  if (helpfulReactions > 0) interaccion += Math.min(5, helpfulReactions * 2);
  interaccion = Math.min(25, interaccion);

  const ejemplos =
    exampleHits >= 2 && avgWords >= 14
      ? 20
      : exampleHits >= 1 && avgWords >= 10
      ? 16
      : exampleHits >= 1
      ? 9
      : avgWords >= 12 && domainHits >= 1
      ? 8
      : 0;

  const puntos100 = Math.max(
    0,
    Math.min(100, participacion + argumentacion + interaccion + ejemplos)
  );
  const puntosBase4 =
    Math.round(((puntos100 / 100) * PREGUNTA4_FORUM_MAX_PTS) * 10) / 10;

  const resumen =
    puntos100 >= 85
      ? `Evaluación automática (${puntosBase4}/4 pts): Participación activa, argumentos técnicos claros y diálogo efectivo en hilos.`
      : hasSelfReplyOnly
      ? `Evaluación automática (${puntosBase4}/4 pts): Autoresponder en tu propio hilo sirve para aclarar, pero responde en el hilo de otro equipo o del profesor para sumar interacción completa.`
      : puntos100 >= 60
      ? `Evaluación automática (${puntosBase4}/4 pts): Buen aporte; puedes responder en otro hilo o añadir un ejemplo práctico para llegar a 4 pts.`
      : `Evaluación automática (${puntosBase4}/4 pts): Aporte insuficiente; desarrolla ideas técnicas concretas y ejemplos reales para subir nota.`;

  return {
    puntos100,
    puntosBase4,
    criterios: { participacion, argumentacion, interaccion, ejemplos },
    resumen,
    gradedByTeacher: false,
  };
}

export interface Pregunta4Breakdown {
  quizzesPts8: number;
  tareasPts8: number;
  foroPts4: number;
  penalizacionPts: number;
  totalBase20: number;
}

export function getPregunta4Breakdown(ev: MoodleEvidenceSnapshot): Pregunta4Breakdown {
  const totalQuizzesRef = Math.max(PREGUNTA4_QUIZ_TOTAL, Number(ev.totalClases) || PREGUNTA4_QUIZ_TOTAL);
  const completedQuizzesRatio = Math.min(1, Math.max(0, Number(ev.cuestionariosHechos) || 0) / totalQuizzesRef);
  const quizPerformance = Math.max(0, Math.min(100, Number(ev.promedioCuestionarios) || 0)) / 100;
  const quizzesPts8 = Math.round(completedQuizzesRatio * quizPerformance * PREGUNTA4_QUIZ_MAX_PTS * 10) / 10;

  const completedTasksRatio = Math.min(1, Math.max(0, Number(ev.tareasEntregadas) || 0) / PREGUNTA4_TASK_TOTAL);
  const taskPerformance =
    ev.promedioTareas !== undefined && ev.promedioTareas !== null
      ? Math.max(0, Math.min(100, Number(ev.promedioTareas) || 0)) / 100
      : 0;
  const tareasPts8 = Math.round(completedTasksRatio * taskPerformance * PREGUNTA4_TASK_MAX_PTS * 10) / 10;

  const foroPts4 =
    typeof ev.foroPuntosBase4 === 'number' && !Number.isNaN(ev.foroPuntosBase4)
      ? Math.round(Math.max(0, Math.min(PREGUNTA4_FORUM_MAX_PTS, ev.foroPuntosBase4)) * 10) / 10
      : 0;
  const penalizacionPts = Math.round(Math.max(0, Number(ev.penalizacionReiniciosPts) || 0) * 10) / 10;

  const rawTotal = quizzesPts8 + tareasPts8 + foroPts4 - penalizacionPts;
  const totalBase20 =
    typeof ev.notaPregunta4Base20 === 'number' && !Number.isNaN(ev.notaPregunta4Base20)
      ? Math.max(0, Math.min(20, Math.round(ev.notaPregunta4Base20 * 10) / 10))
      : Math.max(0, Math.min(20, Math.round(rawTotal * 10) / 10));

  return {
    quizzesPts8,
    tareasPts8,
    foroPts4,
    penalizacionPts,
    totalBase20,
  };
}

export function calculatePregunta4Base20(ev: MoodleEvidenceSnapshot): number {
  return getPregunta4Breakdown(ev).totalBase20;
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

export const DEFAULT_TASK_INSTRUCTIONS: Record<string, string> = {
  'tarea-cib-1':
    'Describe 3 medidas concretas que puedes aplicar hoy en tu teléfono o cuenta de estudios para proteger tu privacidad (ej. cambiar una clave débil, quitar permisos a apps o activar 2FA). Explica por qué cada medida reduce un riesgo.',
  'tarea-cib-2':
    'Describe un mensaje sospechoso que hayas recibido o visto (por SMS, WhatsApp o correo) e indica al menos 2 señales de alerta que demuestran que es ingeniería social o phishing.',
  'tarea-cib-3':
    'Revisa 2 sitios o aplicaciones que utilices para estudiar: indica si usan HTTPS, explica brevemente qué hace el protocolo DNS al abrirlos y por qué SFTP o SSH son más seguros que FTP o Telnet.',
  'tarea-cib-4':
    'Explica con tus palabras cómo funciona la verificación en dos pasos (2FA), indica 2 cuentas donde deberías activarla primero y propón un método práctico para crear contraseñas distintas y seguras sin olvidarlas.',
  'tarea-cib-5':
    'Diseña un plan breve para proteger tu Proyecto Final aplicando la regla 3-2-1 (dónde guardarías tus 3 copias) y enumera 3 acciones inmediatas si detectas un acceso sospechoso en tu cuenta.',
  'tarea-cib-6':
    'Revisa una red social o app de mensajería que uses (WhatsApp, Telegram, Instagram o TikTok): enumera 3 ajustes concretos de privacidad que revisarías (ej. foto de perfil, grupos, PIN 2FA, sesiones vinculadas) y explica cómo previenen el oversharing, el doxing o la suplantación.',
  'tarea-lms-1':
    'Explica con rigor académico qué distingue a una plataforma de teleformación (LMS/EVEA) de un simple repositorio de archivos en la nube o chat escolar, y detalla tres ventajas institucionales de adoptar Moodle en la enseñanza preuniversitaria.',
  'tarea-lms-2':
    'Analiza cómo se articulan el constructivismo social y al menos tres recursos interactivos de Moodle (foro de debate, cuestionario cronometrado y tarea con rúbrica) para transformar al estudiante de lector pasivo en protagonista activo.',
  'tarea-lms-3':
    'Identifica las tres dimensiones de la brecha digital (infraestructura, acceso económico y competencias) en el contexto educativo cubano y propón dos medidas técnicas concretas para garantizar inclusión desde dispositivos con conectividad limitada.',
  'tarea-lms-4':
    'Redacta una pauta metodológica breve para estructurar un informe científico-técnico y su defensa oral (portada institucional, rigor argumentativo, evidencias verificables en anexos y bibliografía), señalando qué errores formales restan calidad académica.',
};

const TASK_SPECIFIC_KEYWORDS: Record<string, string[]> = {
  'tarea-cib-1': ['permiso', 'clave', 'contrase', '2fa', 'privacidad', 'apk', 'riesgo', 'bloqueo'],
  'tarea-cib-2': ['phishing', 'urgencia', 'enlace', 'sms', 'whatsapp', 'correo', 'ingenieria social', 'estafa'],
  'tarea-cib-3': ['https', 'tls', 'cifr', 'dns', 'ip', 'ssh', 'sftp', 'ftp', 'telnet'],
  'tarea-cib-4': ['2fa', 'doble', 'codigo', 'frase', 'gestor', 'caracter', 'cuenta', 'clave'],
  'tarea-cib-5': ['3-2-1', 'copia', 'respaldo', 'nube', 'desconect', 'incidente', 'sesion', 'cambiar'],
  'tarea-cib-6': ['privacidad', 'huella', 'perfil', 'doxing', 'ciberacoso', 'geolocaliz', 'redes', 'oversharing', 'sharenting', '2fa'],
  'tarea-lms-1': ['lms', 'evea', 'moodle', 'teleformacion', 'repositorio', 'trazabilidad', 'roles', 'evaluacion'],
  'tarea-lms-2': ['constructivismo', 'foro', 'cuestionario', 'rubrica', 'retroalimentacion', 'interactivo', 'debate', 'activo'],
  'tarea-lms-3': ['brecha digital', 'conectividad', 'offline', 'datos', 'habilidades', 'inclusion', 'ligero', 'equipo'],
  'tarea-lms-4': ['portada', 'introduccion', 'conclusiones', 'anexos', 'bibliografia', 'evidencia', 'defensa', 'oral'],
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
  'tarea-lms-1': [
    {
      id: 'pat-lms-1a',
      enfoque: 'Diferenciación entre repositorio estático y sistema EVEA/LMS integral',
      conceptosClave: [
        ['lms', 'teleformacion', 'evea', 'gestion', 'aprendizaje'],
        ['repositorio', 'trazabilidad', 'calificacion', 'seguimiento', 'chat'],
        ['moodle', 'codigo abierto', 'licencia', 'modular'],
        ['roles', 'docente', 'estudiante', 'evaluacion'],
      ],
      respuestaModelo:
        'A diferencia de un repositorio de archivos o chat donde solo se acumulan documentos dispersos, un LMS como Moodle integra trazabilidad académica, libro de calificaciones, control de roles y actividades evaluativas. Su carácter de código abierto permite adaptarlo al preuniversitario sin costos de licencia comercial.',
    },
  ],
  'tarea-lms-2': [
    {
      id: 'pat-lms-2a',
      enfoque: 'Constructivismo social e interacción evaluativa en Moodle',
      conceptosClave: [
        ['constructivismo', 'colabor', 'criterio', 'conocimiento'],
        ['foro', 'debate', 'hilo', 'argument'],
        ['cuestionario', 'quiz', 'tiempo', 'autoevaluacion'],
        ['tarea', 'rubrica', 'retroalimentacion', 'docente'],
      ],
      respuestaModelo:
        'El constructivismo social sostiene que el aprendizaje se consolida al debatir y producir soluciones en comunidad. En Moodle el foro fomenta argumentación asincrónica en hilos, los cuestionarios cronometrados comprueban dominio conceptual y las tareas evaluadas por rúbrica permiten retroalimentación docente precisa.',
    },
  ],
  'tarea-lms-3': [
    {
      id: 'pat-lms-3a',
      enfoque: 'Dimensiones de la brecha digital y estrategias ligeras offline',
      conceptosClave: [
        ['infraestructura', 'acceso', 'conectividad', 'dispositivo'],
        ['costo', 'datos', 'asequible', 'competencia', 'habilidad'],
        ['offline', 'ligero', 'pdf', 'cache', 'sincroniz'],
        ['equipo', 'inclusion', 'colaborativo', 'cuba'],
      ],
      respuestaModelo:
        'La brecha digital abarca acceso a equipos y redes, asequibilidad de datos y competencias digitales reales. En nuestro contexto conviene combinar materiales textuales ligeros con lectura offline, sincronización diferida y organización en equipos para asegurar inclusión tecnológica sin excluir a nadie.',
    },
  ],
  'tarea-lms-4': [
    {
      id: 'pat-lms-4a',
      enfoque: 'Rigor estructural del informe escrito y defensa oral',
      conceptosClave: [
        ['portada', 'introduccion', 'desarrollo', 'conclusiones'],
        ['anexos', 'captura', 'evidencia', 'bibliografia'],
        ['defensa', 'oral', 'argument', 'equipo'],
        ['plagio', 'copia', 'coherencia', 'formato'],
      ],
      respuestaModelo:
        'Un informe técnico sólido exige portada institucional completa, introducción contextualizada, desarrollo argumentado sin copiar definiciones aisladas, conclusiones coherentes, anexos con evidencias verificables y bibliografía citada. En la exposición oral cada integrante debe dominar el tema sin depender de lectura textual.',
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

  const specificList = TASK_SPECIFIC_KEYWORDS[String(tareaId)] || GENERAL_TECH_KEYWORDS;
  const specificHits = specificList.filter((kw) => normalized.includes(kw)).length;
  const generalHits = GENERAL_TECH_KEYWORDS.filter((kw) => normalized.includes(kw)).length;

  if (wordCount < 10 || uniqueWordCount < 7) {
    const hasMinDomainHit = wordCount >= 5 && uniqueWordCount >= 4 && (specificHits >= 1 || generalHits >= 1);
    const pts = hasMinDomainHit ? 12 : 0;
    return {
      puntos: pts,
      retroalimentacion:
        'Evaluación automática: Respuesta demasiado breve o sin desarrollo técnico suficiente (recalificable por el profesor).',
      criterios: {
        claridad: hasMinDomainHit ? 4 : 0,
        dominio: hasMinDomainHit ? 4 : 0,
        ejemplos: 0,
        cumplimiento: hasMinDomainHit ? 4 : 0,
      },
    };
  }

  const instructionsRef = taskInstructions || DEFAULT_TASK_INSTRUCTIONS[String(tareaId)];
  if (instructionsRef) {
    const promptTokens = new Set(normalizeAndTokenize(instructionsRef).contentTokens);
    if (contentTokens.length > 0 && promptTokens.size > 0) {
      const novelTokens = contentTokens.filter((t) => !promptTokens.has(t));
      const overlapRatio = 1 - novelTokens.length / contentTokens.length;
      if (overlapRatio > 0.72 && novelTokens.length < 6) {
        return {
          puntos: 10,
          retroalimentacion:
            'Evaluación automática (10/100): El texto repite casi textualmente las palabras de la consigna sin aportar explicación propia. Redacta argumentos y soluciones originales (recalificable por el profesor).',
          criterios: { claridad: 4, dominio: 2, ejemplos: 2, cumplimiento: 2 },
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
    bestConceptRatio = Math.min(1, Math.max(specificHits / 4, generalHits / 5));
    bestModelOverlap = Math.min(1, generalHits / 6);
    bestPatternLabel = 'Criterios técnicos generales';
  }

  const hasAnyDomainRelevance =
    bestConceptRatio > 0 || specificHits >= 1 || generalHits >= 1 || bestModelOverlap >= 0.12;
  const lexicalDiversity = uniqueWordCount / Math.max(1, wordCount);

  if (!hasAnyDomainRelevance || lexicalDiversity < 0.42) {
    const offTopicPts = lexicalDiversity >= 0.45 && wordCount >= 12 ? 8 : 0;
    return {
      puntos: offTopicPts,
      retroalimentacion: `Evaluación automática (${offTopicPts}/100): La entrega no aborda los conceptos técnicos solicitados en la tarea (recalificable por el docente).`,
      criterios: {
        claridad: offTopicPts > 0 ? 5 : 0,
        dominio: 0,
        ejemplos: 0,
        cumplimiento: offTopicPts > 0 ? 3 : 0,
      },
      patronCoincidente: bestPatternLabel,
    };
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
      ? 16
      : 10;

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
      ? 18
      : wordCount >= 15 && bestConceptRatio >= 0.25
      ? 12
      : 4;

  const compliancePts =
    wordCount >= 32 && bestConceptRatio >= 0.5
      ? 20
      : wordCount >= 20 && bestConceptRatio >= 0.25
      ? 16
      : bestConceptRatio >= 0.25
      ? 10
      : 4;

  const total = Math.max(
    0,
    Math.min(100, clarityPts + domainPts + examplesPts + compliancePts)
  );

  const patternNote = bestPatternLabel ? ` [Criterio: ${bestPatternLabel}]` : '';
  const retro =
    total >= 90
      ? `Evaluación automática (${total}/100)${patternNote}: Respuesta completa, bien argumentada y alineada con las medidas clave.`
      : total >= 70
      ? `Evaluación automática (${total}/100)${patternNote}: Respuesta sólida; puedes precisar aún más los mecanismos técnicos concretos.`
      : `Evaluación automática (${total}/100)${patternNote}: Desarrollo parcial o insuficiente frente a los criterios esperados (recalificable por el docente).`;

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
