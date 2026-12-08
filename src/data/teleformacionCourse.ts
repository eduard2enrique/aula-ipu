import type { Course } from '../types/moodle';
import { PROFESSOR_NAME } from './cybersecurityCourse';

export const TELEFORMACION_COURSE: Course = {
  id: 'teleformacion-moodle-ipu',
  titulo: 'Plataformas de Teleformación, Moodle y Cultura Digital',
  descripcion:
    'Programa formativo complementario orientado a comprender la arquitectura pedagógica de los Entornos Virtuales de Enseñanza-Aprendizaje (EVEA), el diseño de actividades en Moodle, la equidad tecnológica en Cuba y el rigor metodológico en informes y exposiciones académicas.',
  profesor: PROFESSOR_NAME,
  profesor_id: 1,
  codigo: 'CIT-102',
  categoria: 'Teleformación y EVEA · 12mo Grado',
  origen: 'local',
  modalidad: 'Virtual asincrónica con trabajo colaborativo por equipos',
  cargaHoraria: '12 horas académicas (4 módulos)',
  nivel: 'Preuniversitario Avanzado (12mo Grado)',
  objetivosGenerales: [
    'Diferenciar con precisión conceptual un Sistema de Gestión del Aprendizaje (LMS/EVEA) de los repositorios documentales y chats informales.',
    'Comprender el enfoque del constructivismo social en Moodle y la función evaluativa de foros, cuestionarios, rúbricas y laboratorios.',
    'Evaluar soluciones técnicas ligeras y resilientes ante limitaciones de conectividad para reducir la brecha digital.',
    'Estructurar informes académicos con rigor documental, citas verificables, anexos de evidencia y argumentación oral sólida.',
  ],
  clases: [
    {
      id: 'lms-modulo-1',
      numero: 1,
      titulo: 'Módulo 1: Fundamentos de la Teleformación y Arquitectura EVEA',
      resumen:
        'Analiza qué define a un Sistema de Gestión del Aprendizaje (LMS), sus componentes estructurales, el ciclo de trazabilidad académica y la gobernanza de roles educativos.',
      duracion: '45 min',
      objetivos: [
        'Definir teleformación y Sistema de Gestión del Aprendizaje (LMS) con terminología pedagógica formal.',
        'Distinguir las capacidades de trazabilidad, evaluación y control de roles frente a carpetas compartidas o grupos de mensajería.',
      ],
      competencias: [
        'Comprensión de arquitectura EVEA',
        'Gestión académica por roles',
        'Evaluación de plataformas educativas',
      ],
      contenido: [
        {
          subtitulo: '1. Del intercambio informal de archivos a un Entorno Virtual de Enseñanza-Aprendizaje',
          texto:
            'La teleformación moderna no consiste simplemente en enviar documentos PDF mediante una aplicación de mensajería o alojar presentaciones en un enlace genérico. Un Entorno Virtual de Enseñanza-Aprendizaje (EVEA) o LMS (Learning Management System) organiza el proceso docente bajo una secuencia estructurada de objetivos, contenidos interactivos, actividades evaluativas, retroalimentación continua y registro histórico verificable.',
          diagrama: 'moodle',
          puntosClave: [
            'Secuenciación pedagógica: Cada módulo articula lectura guiada, comprobación conceptual, aplicación práctica y autoevaluación en un itinerario coherente.',
            'Trazabilidad académica: La plataforma registra cuándo se completó cada actividad, los intentos realizados, la evolución de calificaciones y la autoría de los aportes.',
            'Persistencia institucional: A diferencia de un chat donde los mensajes se pierden con el flujo diario, el aula virtual conserva recursos, rúbricas y debates ordenados durante todo el curso.',
          ],
        },
        {
          subtitulo: '2. Gobernanza de privilegios: por qué la separación de roles es irrenunciable',
          texto:
            'En toda plataforma profesional de teleformación existen niveles diferenciados de autorización (RBAC: Control de Acceso Basado en Roles). Esta separación protege tanto la equidad académica como la integridad de los registros institucionales.',
          comparativa: {
            encabezadoRiesgo: 'Gestión informal sin plataforma LMS',
            encabezadoDefensa: 'Arquitectura EVEA estructurada',
            filas: [
              {
                riesgo: 'Archivos duplicados sin versión oficial ni fechas claras en chats',
                defensa: 'Biblioteca centralizada de módulos, PDFs oficiales y plazos auditables',
              },
              {
                riesgo: 'Notas anotadas manualmente sin historial de retroalimentación',
                defensa: 'Libro de calificaciones con rúbricas desglosadas y revisión docente',
              },
              {
                riesgo: 'Mezcla de permisos entre quien administra y quien cursa la asignatura',
                defensa: 'Aislamiento estricto entre consola administrativa docente y aula estudiantil',
              },
            ],
          },
        },
      ],
      autoevaluacion: [
        'Puedo explicar tres diferencias verificables entre un grupo de mensajería y un LMS universitario.',
        'Comprendo por qué la separación entre entorno docente y entorno estudiantil protege la integridad académica.',
      ],
      quiz: [
        {
          id: 'qlms1-1',
          pregunta: '¿Qué caracteriza esencialmente a un LMS (Learning Management System) frente a una carpeta compartida en la nube?',
          opciones: [
            'Centraliza archivos multimedia pesados sin requerir cuentas individuales ni roles diferenciados',
            'Articula secuencia curricular, actividades interactivas, trazabilidad de progreso y control de roles',
            'Permite editar documentos en tiempo real sin almacenar historial de calificaciones ni entregas',
            'Distribuye enlaces de descarga directa únicamente mediante canales sincrónicos de mensajería',
          ],
          correcta: 1,
          explicacion:
            'Un LMS articula contenidos, interacción, evaluación y seguimiento académico con roles definidos.',
          nivel: 'basico',
        },
        {
          id: 'qlms1-2',
          pregunta: '¿Por qué la trazabilidad en un EVEA es valiosa tanto para el docente como para el estudiante?',
          opciones: [
            'Porque depura automáticamente las entregas antiguas al cerrar cada módulo semanal',
            'Porque registra actividades completadas, evolución de notas y retroalimentación recibida',
            'Porque restringe la visibilidad de las fechas límite hasta el cierre del curso',
            'Porque sustituye el estudio de los contenidos teóricos por promedios automáticos',
          ],
          correcta: 1,
          explicacion:
            'La trazabilidad documenta objetivamente el avance, las calificaciones y los criterios de mejora.',
          nivel: 'basico',
        },
        {
          id: 'qlms1-3',
          pregunta: '¿Qué principio de seguridad informática respalda que los estudiantes y el profesor utilicen entornos o permisos separados?',
          opciones: [
            'Control de acceso basado en roles (RBAC) y mínimo privilegio',
            'Acceso federado compartido con permisos equivalentes de edición',
            'Cifrado simétrico de sesiones sin verificación de identidad',
            'Autenticación delegada abierta para facilitar la administración conjunta',
          ],
          correcta: 0,
          explicacion:
            'Cada perfil recibe únicamente las facultades necesarias para su función académica.',
          nivel: 'analisis',
        },
        {
          id: 'qlms1-4',
          pregunta: '¿Cuál es el principal límite pedagógico de distribuir clases únicamente como archivos adjuntos en un chat grupal?',
          opciones: [
            'Los documentos adjuntos pierden formato visual al descargarse desde teléfonos móviles',
            'Se diluye la secuencia formativa, los debates se pierden y falta libro de calificaciones',
            'Las aplicaciones de mensajería impiden adjuntar documentos PDF de más de una página',
            'Solo permite compartir textos breves sin posibilidad de incluir diagramas o tablas',
          ],
          correcta: 1,
          explicacion:
            'Los chats no ofrecen estructura modular, libro de calificaciones ni seguimiento de evaluaciones.',
          nivel: 'basico',
        },
        {
          id: 'qlms1-5',
          pregunta: 'En un entorno de teleformación profesional, ¿qué papel cumple el libro de calificaciones desglosado?',
          opciones: [
            'Promediar automáticamente las entregas ocultando los criterios de cada rúbrica',
            'Consolidar el desempeño por quizzes, tareas, foro y rúbricas con transparencia',
            'Permitir que cada equipo ajuste sus puntajes antes del cierre del período lectivo',
            'Generar un único porcentaje global sin conservar observaciones escritas por actividad',
          ],
          correcta: 1,
          explicacion:
            'El desglose por bloques evaluativos permite comprender fortalezas y aspectos por mejorar.',
          nivel: 'analisis',
        },
        {
          id: 'qlms1-6',
          pregunta:
            'CASO INTEGRADOR: Una institución educativa decide migrar sus asignaturas de 12mo grado desde grupos informales de mensajería hacia un EVEA institucional. Al evaluar el primer mes detectan que los docentes suben PDFs sin fechas, sin foros ni cuestionarios y comparten una única clave administrativa con dos monitores estudiantiles. ¿Qué dos fallos críticos contradicen el modelo LMS profesional?',
          opciones: [
            'Publicar documentos en formato PDF optimizado y habilitar el acceso desde teléfonos móviles',
            'Usar el EVEA como repositorio pasivo sin evaluación interactiva y romper la separación de roles',
            'Estructurar los contenidos en módulos numerados y admitir entregas asincrónicas escalonadas',
            'Registrar automáticamente marcas de fecha y hora en cada participación del grupo estudiantil',
          ],
          correcta: 1,
          explicacion:
            'Subir documentos sin actividades interactivas desaprovecha el modelo LMS, y compartir claves docentes rompe la integridad y confidencialidad de las evaluaciones.',
          nivel: 'integrador',
          tiempoSegundos: 90,
        },
      ],
    },
    {
      id: 'lms-modulo-2',
      numero: 2,
      titulo: 'Módulo 2: Moodle, Constructivismo Social y Didáctica Interactiva',
      resumen:
        'Profundiza en la filosofía pedagógica del constructivismo social, las ventajas del software libre en Moodle y la combinación equilibrada de métodos sincrónicos y asincrónicos.',
      duracion: '50 min',
      objetivos: [
        'Relacionar los principios del constructivismo social con las herramientas colaborativas de Moodle.',
        'Evaluar por qué los métodos interactivos combinan comprobación cronometrada, debate argumentado y retroalimentación docente.',
      ],
      competencias: [
        'Diseño didáctico en Moodle',
        'Argumentación en foros académicos',
        'Comprensión del software libre educativo',
      ],
      contenido: [
        {
          subtitulo: '1. Constructivismo social aplicado al aprendizaje en red',
          texto:
            'Moodle fue concebido bajo el paradigma pedagógico del constructivismo social: las personas consolidan el conocimiento con mayor profundidad cuando no se limitan a memorizar definiciones aisladas, sino que construyen explicaciones, contrastan puntos de vista con pares, reciben observaciones oportunas y aplican conceptos en problemas reales.',
          puntosClave: [
            'Aprendizaje activo: El estudiante investiga, redacta respuestas originales y justifica decisiones frente a su equipo.',
            'Construcción colaborativa: Los debates en hilos permiten aclarar dudas colectivas y contrastar enfoques entre distintos grupos.',
            'Software libre y soberanía tecnológica: Su licencia abierta elimina dependencias de pagos en divisas por alumno y permite auditar o adaptar el código a las necesidades de cada escuela.',
          ],
        },
        {
          subtitulo: '2. Orquestación de actividades: asincronía reflexiva vs. evaluación cronometrada',
          texto:
            'Un curso sólido equilibra actividades asincrónicas —que permiten pensar con calma, investigar fuentes y redactar argumentos cuidados— con comprobaciones cronometradas que miden dominio real sin margen para copias mecánicas.',
          ejemploReal: {
            titulo: 'Caso aplicado: diseño equilibrado de una unidad temática',
            escenario:
              'En una semana de estudio, el docente combina una lectura estructurada con diagrama conceptual, un foro de debate sobre casos reales, un cuestionario cronometrado por pregunta y una tarea práctica evaluada por criterios.',
            riesgo:
              'Si se suprimieran el foro y la tarea abierta dejando solo preguntas de selección múltiple repetibles infinitamente, muchos equipos memorizarían respuestas sin comprender el fundamento.',
            defensa:
              'La articulación entre foro argumentativo, límite de intentos en cuestionarios y tareas con análisis anti-copia evalúa tanto comprensión conceptual como capacidad de aplicación.',
          },
        },
      ],
      autoevaluacion: [
        'Puedo explicar qué aporta el constructivismo social frente al estudio puramente memorístico.',
        'Distingo la función formativa específica del foro, el cuestionario y la tarea con rúbrica.',
      ],
      quiz: [
        {
          id: 'qlms2-1',
          pregunta: '¿Qué plantea el constructivismo social en el diseño pedagógico de Moodle?',
          opciones: [
            'El aprendizaje mejora cuando cada alumno estudia de forma aislada antes de ser evaluado',
            'El conocimiento se consolida al debatir, elaborar explicaciones propias y recibir guía',
            'La comprensión depende principalmente de repetir definiciones literales del material guía',
            'Las aulas virtuales deben sustituir las evaluaciones calificadas por lecturas libres',
          ],
          correcta: 1,
          explicacion:
            'El constructivismo social prioriza la participación activa y la construcción compartida de significado.',
          nivel: 'basico',
        },
        {
          id: 'qlms2-2',
          pregunta: '¿Qué ventaja institucional ofrece el carácter de software libre de Moodle?',
          opciones: [
            'Establece una cuota fija por cada estudiante matriculado que garantiza soporte externo',
            'Permite adaptarlo y escalarlo con código auditable sin licencias propietarias por usuario',
            'Centraliza los cursos en servidores comerciales externos para evitar administración local',
            'Estandariza una interfaz cerrada que impide añadir nuevos módulos o rúbricas propias',
          ],
          correcta: 1,
          explicacion:
            'El software libre otorga autonomía tecnológica y sostenibilidad económica a centros educativos.',
          nivel: 'basico',
        },
        {
          id: 'qlms2-3',
          pregunta: '¿Por qué un foro académico en hilos supera pedagógicamente a un hilo único desordenado?',
          opciones: [
            'Agrupa dudas y réplicas por tema, mostrando qué consultas siguen abiertas sin repetirlas',
            'Asigna automáticamente igual calificación a todo mensaje publicado en cualquier tema',
            'Limita las participaciones a respuestas breves sin posibilidad de citar aportes previos',
            'Desvincula el autor de cada intervención para evaluar exclusivamente por fecha de envío',
          ],
          correcta: 0,
          explicacion:
            'Los hilos mantienen el debate organizado por asunto y facilitan seguir la resolución de dudas.',
          nivel: 'analisis',
        },
        {
          id: 'qlms2-4',
          pregunta: '¿Cuál es el propósito didáctico de limitar intentos y barajar orden y opciones en un cuestionario en línea?',
          opciones: [
            'Reducir el tiempo total disponible de lectura mediante cambios aleatorios de formato',
            'Fomentar el razonamiento previo en equipo y frenar el intercambio mecánico de incisos',
            'Incrementar el intercambio de solicitudes de red para validar sesiones activas por aula',
            'Suprimir la necesidad de revisar explicaciones o retroalimentación al concluir el intento',
          ],
          correcta: 1,
          explicacion:
            'Barajar preguntas y opciones obliga a razonar cada enunciado en lugar de intercambiar códigos de respuesta.',
          nivel: 'analisis',
        },
        {
          id: 'qlms2-5',
          pregunta: '¿Qué ventaja aporta la modalidad asincrónica en un foro o entrega de tareas frente a exigir videollamadas continuas?',
          opciones: [
            'Facilita participar según disponibilidad real de red, reflexionar mejor y ahorrar datos',
            'Asegura que todos los equipos debatan simultáneamente en tiempo real sin demoras',
            'Elimina los plazos institucionales de entrega para permitir envíos sin calendario fijo',
            'Prioriza el estudio individual aislado sobre la coordinación en equipos de trabajo',
          ],
          correcta: 0,
          explicacion:
            'La asincronía favorece la reflexión profunda y la equidad de acceso en contextos de conectividad diversa.',
          nivel: 'basico',
        },
        {
          id: 'qlms2-6',
          pregunta:
            'CASO INTEGRADOR: Un grupo debate en el foro del curso cómo evaluar competencias reales en línea. Un estudiante sostiene que basta con habilitar pegado libre en tareas y permitir 10 intentos ilimitados mostrando las respuestas correctas desde el primer fallo. Desde la didáctica de Moodle, ¿por qué esa propuesta debilita el aprendizaje?',
          opciones: [
            'Porque exige mayor preparación previa en equipo y limita la redacción original en cada tarea',
            'Porque reduce la evaluación a ensayo-error y copia literal, perdiendo evidencia de dominio real',
            'Porque restringe el acceso asincrónico a las lecturas teóricas y complica la navegación móvil',
            'Porque obliga al docente a definir rúbricas analíticas detalladas para recalificar entregas',
          ],
          correcta: 1,
          explicacion:
            'Si se revelan soluciones tras el primer fallo con intentos infinitos y se acepta texto copiado, la nota deja de reflejar dominio conceptual auténtico.',
          nivel: 'integrador',
          tiempoSegundos: 90,
        },
      ],
    },
    {
      id: 'lms-modulo-3',
      numero: 3,
      titulo: 'Módulo 3: Brecha Digital en Cuba y Teleformación Resiliente',
      resumen:
        'Examina las tres dimensiones de la brecha digital y cómo las arquitecturas web ligeras, el caché offline y el trabajo colaborativo democratizan el acceso educativo.',
      duracion: '45 min',
      objetivos: [
        'Analizar la brecha digital más allá del acceso físico a internet, incorporando costos y alfabetización digital.',
        'Evaluar decisiones técnicas que permiten estudiar con bajo consumo de datos y resiliencia sin conexión.',
      ],
      competencias: [
        'Análisis crítico de la brecha digital',
        'Criterios de accesibilidad y bajo consumo',
        'Trabajo colaborativo inclusivo',
      ],
      contenido: [
        {
          subtitulo: '1. Las tres dimensiones de la brecha digital',
          texto:
            'Reducir la brecha digital a "tener o no tener señal" simplifica en exceso un fenómeno multidimensional. En el ámbito educativo contemporáneo se identifican tres brechas superpuestas que todo proyecto de teleformación responsable debe considerar.',
          puntosClave: [
            'Brecha de acceso e infraestructura: Disponibilidad real de teléfonos inteligentes, computadoras en laboratorios escolares y cobertura estable.',
            'Brecha económica de conectividad: Costo relativo de los paquetes de datos móviles frente al peso de los recursos educativos publicados.',
            'Brecha de uso y competencias digitales: Capacidad para navegar con criterio crítico, proteger la privacidad, discernir fuentes fiables y producir contenido técnico propio.',
          ],
        },
        {
          subtitulo: '2. Ingeniería educativa ligera: PWA, almacenamiento local y lectura offline',
          texto:
            'En el contexto cubano, diseñar plataformas educativas eficientes implica optimizar cada kilobyte transmitido: priorizar texto estructurado y gráficos vectoriales SVG sobre videos masivos obligatorios, habilitar funcionamiento como Aplicación Web Progresiva (PWA) para consultar lecciones descargadas sin señal y permitir sincronización automática de borradores cuando regresa la conectividad.',
          comparativa: {
            encabezadoRiesgo: 'Práctica excluyente en teleformación',
            encabezadoDefensa: 'Diseño inclusivo de bajo consumo',
            filas: [
              {
                riesgo: 'Exigir transmisión de video HD en tiempo real de 60 minutos por clase',
                defensa: 'Contenidos textuales estructurados, diagramas ligeros y guías PDF optimizadas',
              },
              {
                riesgo: 'Perder todo el avance escrito si cae la conexión móvil al enviar una tarea',
                defensa: 'Resguardo local temporal y cola de sincronización automática al reconectar',
              },
              {
                riesgo: 'Trabajo exclusivamente individual sin apoyo de equipos en el aula',
                defensa: 'Equipos colaborativos equilibrados donde todos aportan al análisis común',
              },
            ],
          },
        },
      ],
      autoevaluacion: [
        'Identifico las tres dimensiones de la brecha digital con ejemplos concretos del nivel preuniversitario.',
        'Comprendo cómo el modo offline y los formatos ligeros amplían la participación real.',
      ],
      quiz: [
        {
          id: 'qlms3-1',
          pregunta: '¿Por qué es impreciso afirmar que la brecha digital desaparece con solo entregar un teléfono móvil?',
          opciones: [
            'Porque la conectividad escolar depende únicamente de computadoras de escritorio con cable',
            'Porque persisten los costos de datos y la falta de competencias críticas para aprovechar la red',
            'Porque los navegadores móviles actuales no soportan estándares web educativos ni formularios',
            'Porque la brecha digital se limita exclusivamente a zonas sin cobertura de telefonía básica',
          ],
          correcta: 1,
          explicacion:
            'El acceso al hardware es solo la primera capa; importan el costo de los datos y las habilidades digitales.',
          nivel: 'basico',
        },
        {
          id: 'qlms3-2',
          pregunta: '¿Qué ventaja directa ofrece una Aplicación Web Progresiva (PWA) bien optimizada para estudiantes con datos limitados?',
          opciones: [
            'Descarga de forma automática todos los paquetes multimedia en alta definición al iniciar sesión',
            'Guarda lecciones en caché local para estudiar offline y sincroniza entregas con tráfico mínimo',
            'Almacena las calificaciones únicamente en memoria temporal sin enviar respaldos al servidor',
            'Desactiva la verificación de certificados TLS para acelerar la apertura en redes celulares',
          ],
          correcta: 1,
          explicacion:
            'Una PWA ligera reduce descargas repetidas y mantiene disponibles los contenidos sin conexión permanente.',
          nivel: 'analisis',
        },
        {
          id: 'qlms3-3',
          pregunta: '¿Qué recurso gráfico resulta más eficiente en consumo de datos para explicar esquemas técnicos dentro de un aula virtual?',
          opciones: [
            'Secuencias de video comprimido de diez minutos integradas al inicio de cada unidad teórica',
            'Diagramas vectoriales ligeros (SVG) y tablas comparativas de texto estructurado',
            'Galerías de capturas fotográficas en alta resolución incrustadas directamente en cada bloque',
            'Animaciones interactivas externas cargadas en tiempo real desde servidores multimedia remotos',
          ],
          correcta: 1,
          explicacion:
            'Los gráficos vectoriales pesan apenas unos kilobytes y mantienen nitidez perfecta en cualquier pantalla.',
          nivel: 'basico',
        },
        {
          id: 'qlms3-4',
          pregunta: 'Si un equipo redacta una respuesta en el aula y se interrumpe brevemente la señal móvil al pulsar Enviar, ¿qué mecanismo protege su esfuerzo?',
          opciones: [
            'Restablecer el formulario vacío en el navegador para evitar registros duplicados en caché',
            'Conservar el envío en una cola local pendiente que reintenta sincronizar al volver la red',
            'Cerrar la sesión estudiantil automáticamente hasta comprobar estabilidad total en la red móvil',
            'Solicitar que el usuario vuelva a escribir el texto en una ventana nueva de modo incógnito',
          ],
          correcta: 1,
          explicacion:
            'La sincronización diferida evita pérdida de trabajo académico ante caídas momentáneas de red.',
          nivel: 'analisis',
        },
        {
          id: 'qlms3-5',
          pregunta: '¿Por qué el software educativo ligero y gratuito como Moodle resulta estratégico en escuelas cubanas?',
          opciones: [
            'Porque incluye licencias institucionales de almacenamiento ilimitado en nubes comerciales privadas',
            'Porque opera en infraestructura accesible, consume pocos datos y soporta trabajo colaborativo',
            'Porque funciona únicamente dentro de redes locales escolares desconectadas de navegadores móviles',
            'Porque automatiza toda la docencia eliminando la necesidad de tutoría y revisión del profesor',
          ],
          correcta: 1,
          explicacion:
            'La combinación de código libre y bajo consumo hace viable la teleformación masiva y sostenible.',
          nivel: 'basico',
        },
        {
          id: 'qlms3-6',
          pregunta:
            'CASO INTEGRADOR: Dos asignaturas publican su curso virtual para 12mo grado. La Asignatura A exige descargar cinco videos de 400 MB semanales y conectarse en horario fijo nocturno; la Asignatura B ofrece guías ligeras disponibles sin conexión, foros asincrónicos y entregas en equipo sincronizables. Considerando las tres dimensiones de la brecha digital en Cuba, ¿qué evaluación técnica es más exacta?',
          opciones: [
            'La Asignatura A reduce mejor la brecha porque el video continuo reemplaza la lectura offline',
            'La Asignatura B atenúa acceso y costos con formatos ligeros, y fortalece competencias activas',
            'Ambas asignaturas impactan igual la inclusión si los estudiantes poseen teléfonos recientes',
            'La Asignatura B amplía la brecha digital al organizar actividades colaborativas por equipos',
          ],
          correcta: 1,
          explicacion:
            'Optimizar peso y asincronía atiende la conectividad y costos, mientras las actividades activas fortalecen las competencias digitales.',
          nivel: 'integrador',
          tiempoSegundos: 90,
        },
      ],
    },
    {
      id: 'lms-modulo-4',
      numero: 4,
      titulo: 'Módulo 4: Metodología de Informes Técnicos, Evidencias y Defensa Oral',
      resumen:
        'Consolida criterios universitarios de presentación formal, redacción original sin plagio, documentación visual de anexos y preparación efectiva para la defensa oral.',
      duracion: '45 min',
      objetivos: [
        'Aplicar normas formales de portada, introducción, desarrollo argumentado, conclusiones y bibliografía.',
        'Organizar evidencias verificables en Anexos y preparar exposiciones orales colaborativas sin lectura mecánica.',
      ],
      competencias: [
        'Redacción técnico-académica',
        'Documentación de evidencias en anexos',
        'Comunicación oral científica',
      ],
      contenido: [
        {
          subtitulo: '1. Estructura rigurosa de un informe académico técnico',
          texto:
            'Un trabajo final universitario o preuniversitario destacado se distingue tanto por la solidez de sus argumentos como por su coherencia formal. Cada sección cumple una función precisa dentro del documento y no debe improvisarse a última hora.',
          puntosClave: [
            'Portada institucional completa: Incluye centro educativo, título exacto de la investigación, asignatura, docente, grupo, equipo e integrantes, con diseño sobrio y equilibrado.',
            'Introducción con propósito claro: Contextualiza el tema, plantea el objetivo del equipo y anticipa la estructura del informe.',
            'Desarrollo analítico con voz propia: Responde cada interrogante con definiciones rigurosas, ejemplos contextualizados y sin copiar bloques literales de internet ni de otros equipos.',
            'Conclusiones y recomendaciones aplicables: Sintetiza hallazgos reales y propone acciones viables para la comunidad estudiantil.',
          ],
        },
        {
          subtitulo: '2. Evidencias verificables en Anexos y preparación de la exposición oral',
          texto:
            'En los informes vinculados a plataformas virtuales, las afirmaciones sobre participación se respaldan con capturas nítidas en el apartado de Anexos (calificaciones de cuestionarios, intervenciones en foro y tareas entregadas) junto a la bibliografía consultada. En la defensa oral —que concentra el mayor peso evaluativo— el tribunal valora la comprensión genuina, la distribución equitativa del tiempo entre integrantes y la capacidad de responder preguntas imprevistas.',
          ejemploReal: {
            titulo: 'Diferencia entre leer diapositivas y defender un proyecto con dominio',
            escenario:
              'Durante la exposición final, un equipo lee palabra por palabra párrafos largos proyectados en pantalla sin explicar ejemplos; otro equipo presenta esquemas breves y responde cómo aplicaron la regla 3-2-1 y la privacidad móvil en su grupo.',
            riesgo:
              'La lectura mecánica revela falta de apropiación real y penaliza severamente la calificación oral aunque el documento escrito esté bien maquetado.',
            defensa:
              'Sintetizar ideas clave en apoyos visuales limpios, ensayar transiciones entre los miembros del equipo y preparar respuestas concretas para posibles preguntas del docente.',
          },
        },
      ],
      autoevaluacion: [
        'Verifico que mi informe incluya portada diseñada, introducción, desarrollo amplio, conclusiones, anexos con capturas y bibliografía.',
        'Preparo la defensa oral explicando conceptos con ejemplos propios en lugar de leer párrafos de memoria.',
      ],
      quiz: [
        {
          id: 'qlms4-1',
          pregunta: '¿Qué función académica cumple la sección de Anexos en un informe técnico sobre plataformas virtuales?',
          opciones: [
            'Aportar evidencias verificables de quizzes, foro y tareas que respaldan el desarrollo',
            'Duplicar íntegramente las conclusiones finales para reforzar el cierre del informe',
            'Sustituir la bibliografía formal mediante enlaces genéricos sin descripción técnica',
            'Reemplazar las respuestas teóricas por capturas de pantalla sin contexto explicativo',
          ],
          correcta: 0,
          explicacion:
            'Los anexos documentan con pruebas concretas el trabajo práctico realizado en la plataforma.',
          nivel: 'basico',
        },
        {
          id: 'qlms4-2',
          pregunta: '¿Qué error compromete gravemente tanto el informe escrito como su validez ética académica?',
          opciones: [
            'Ordenar las referencias bibliográficas consultadas al cierre del trabajo investigativo',
            'Copiar fragmentos o evidencias de terceros sin elaboración analítica ni autoría propia',
            'Estructurar el desarrollo mediante subtítulos numerados vinculados a cada pregunta guía',
            'Revisar redacción y ortografía en equipo antes de exportar la versión final en PDF',
          ],
          correcta: 1,
          explicacion:
            'El plagio invalida la autoría intelectual y demuestra ausencia de comprensión real.',
          nivel: 'basico',
        },
        {
          id: 'qlms4-3',
          pregunta: 'En una defensa oral por equipos, ¿qué práctica demuestra mayor dominio del tema ante el docente?',
          opciones: [
            'Asignar al integrante con mejor memoria la lectura completa mientras el resto apoya visualmente',
            'Repartir turnos, explicar con ejemplos propios y responder preguntas usando apoyos breves',
            'Recitar definiciones literales del glosario para garantizar precisión terminológica absoluta',
            'Proyectar el desarrollo textual íntegro para leer cada párrafo frente al tribunal evaluador',
          ],
          correcta: 1,
          explicacion:
            'La defensa oral evalúa comprensión individual y colectiva, claridad expresiva y capacidad de argumentación.',
          nivel: 'analisis',
        },
        {
          id: 'qlms4-4',
          pregunta: '¿Cuál es el propósito específico de la Introducción en comparación con las Conclusiones?',
          opciones: [
            'La Introducción sitúa tema y objetivos; las Conclusiones sintetizan hallazgos alcanzados',
            'La Introducción resume la bibliografía; las Conclusiones reproducen los objetivos iniciales',
            'La Introducción describe capturas de anexos; las Conclusiones enumeran los autores del equipo',
            'Ambos apartados cumplen igual función resumen antes y después de la portada institucional',
          ],
          correcta: 0,
          explicacion:
            'La introducción abre el marco y propósito del trabajo, mientras las conclusiones cierran sintetizando lo demostrado.',
          nivel: 'basico',
        },
        {
          id: 'qlms4-5',
          pregunta: '¿Por qué es importante incluir una sección formal de Bibliografía al cierre del informe?',
          opciones: [
            'Para acreditar las fuentes consultadas y permitir verificar o ampliar la base teórica',
            'Para demostrar que el informe superó el mínimo de páginas exigido por la rúbrica oficial',
            'Para compensar la ausencia de ejemplos prácticos propios dentro del desarrollo temático',
            'Para reemplazar las evidencias de participación en el foro y cuestionarios de la plataforma',
          ],
          correcta: 0,
          explicacion:
            'Citar fuentes demuestra rigor investigativo, honestidad académica y trazabilidad documental.',
          nivel: 'basico',
        },
        {
          id: 'qlms4-6',
          pregunta:
            'CASO INTEGRADOR: Un equipo entrega un informe en PDF cuya portada es una hoja blanca con solo dos nombres, responde las preguntas teóricas en párrafos breves copiados de un blog sin mencionar Moodle ni ejemplos cubanos, omite capturas en los anexos y durante la exposición oral dos integrantes leen directamente del teléfono. ¿Qué combinación de fallos explica una evaluación deficiente en ambos bloques?',
          opciones: [
            'Exportar el documento final en PDF estándar y dividir los temas con subtítulos numerados',
            'Deficiente presentación formal, ausencia de análisis propio, falta de anexos y lectura mecánica',
            'Trabajar de manera colaborativa en un equipo de cinco estudiantes pertenecientes al mismo grupo',
            'Incluir referencias bibliográficas al cierre y alinear las conclusiones con los objetivos iniciales',
          ],
          correcta: 1,
          explicacion:
            'La evaluación integral exige forma cuidada, análisis propio contextualizado, pruebas reales en anexos y dominio demostrado en la defensa oral.',
          nivel: 'integrador',
          tiempoSegundos: 90,
        },
      ],
    },
  ],
  tareas: [
    {
      id: 'tarea-lms-1',
      curso_id: 'teleformacion-moodle-ipu',
      titulo: 'Actividad 1: Arquitectura EVEA frente a canales informales',
      instrucciones:
        'Explica con rigor académico qué distingue a una plataforma de teleformación (LMS/EVEA) de un simple repositorio de archivos en la nube o chat escolar, y detalla tres ventajas institucionales de adoptar Moodle en la enseñanza preuniversitaria.',
      fecha_entrega: 'Viernes · 23:55',
      puntos: 100,
    },
    {
      id: 'tarea-lms-2',
      curso_id: 'teleformacion-moodle-ipu',
      titulo: 'Actividad 2: Constructivismo social y herramientas interactivas',
      instrucciones:
        'Analiza cómo se articulan el constructivismo social y al menos tres recursos interactivos de Moodle (foro de debate, cuestionario cronometrado y tarea con rúbrica) para transformar al estudiante de lector pasivo en protagonista activo.',
      fecha_entrega: 'Martes · 23:55',
      puntos: 100,
    },
    {
      id: 'tarea-lms-3',
      curso_id: 'teleformacion-moodle-ipu',
      titulo: 'Actividad 3: Estrategias ante la brecha digital educativa',
      instrucciones:
        'Identifica las tres dimensiones de la brecha digital (infraestructura, acceso económico y competencias) en el contexto educativo cubano y propón dos medidas técnicas concretas para garantizar inclusión desde dispositivos con conectividad limitada.',
      fecha_entrega: 'Jueves · 23:55',
      puntos: 100,
    },
    {
      id: 'tarea-lms-4',
      curso_id: 'teleformacion-moodle-ipu',
      titulo: 'Actividad 4: Estándares de informe técnico y defensa oral',
      instrucciones:
        'Redacta una pauta metodológica breve para estructurar un informe científico-técnico y su defensa oral (portada institucional, rigor argumentativo, evidencias verificables en anexos y bibliografía), señalando qué errores formales restan calidad académica.',
      fecha_entrega: 'Próximo Lunes · 23:55',
      puntos: 100,
    },
  ],
};
