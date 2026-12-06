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
            'Únicamente permite almacenar imágenes de mayor tamaño',
            'Integra secuenciación curricular, actividades interactivas, trazabilidad de progreso, rúbricas y control de roles',
            'Funciona exclusivamente sin navegador web ni cuentas de usuario',
            'Reemplaza el currículo escolar por videos recreativos',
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
            'Porque borra las entregas anteriores cada semana',
            'Porque permite verificar qué actividades se realizaron, la evolución de notas y la retroalimentación recibida',
            'Porque oculta las fechas límite de entrega',
            'Porque elimina la necesidad de estudiar los módulos teóricos',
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
            'Acceso anónimo compartido',
            'Compresión sin pérdida',
            'Publicación abierta sin autenticación',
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
            'Los archivos se vuelven demasiado fáciles de calificar con rúbrica',
            'Se dispersa la secuencia formativa, se pierden debates antiguos y no existe comprobación integrada ni libro de notas',
            'Los chats impiden escribir texto corto',
            'Obliga a todos los usuarios a usar computadoras de escritorio',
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
            'Mostrar solo un número final sin explicar criterios ni porcentajes',
            'Consolidar el desempeño por quizzes, tareas, foro y rúbricas con transparencia evaluativa',
            'Permitir que cada alumno cambie la puntuación de otros grupos',
            'Ocultar las observaciones escritas por el profesor',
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
            'Usar formatos PDF ligeros y permitir acceso desde teléfonos móviles',
            'Convertir el EVEA en un repositorio pasivo sin interactividad evaluativa y vulnerar la separación de roles exponiendo privilegios administrativos',
            'Organizar las clases por módulos numerados y habilitar entregas asincrónicas',
            'Registrar automáticamente la fecha y hora de cada participación estudiantil',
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
            'Que el aprendizaje ocurre únicamente leyendo en silencio sin dialogar',
            'Que el conocimiento se profundiza al interactuar, debatir, construir producciones propias y recibir retroalimentación',
            'Que todos los estudiantes deben memorizar exactamente las mismas frases literales',
            'Que las plataformas educativas no deben incluir evaluaciones',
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
            'Exige pagar una suscripción por cada estudiante matriculado cada mes',
            'Permite instalarlo, personalizarlo y escalarlo sin costos de licencia propietaria y con código auditable',
            'Impide que los docentes creen nuevos cursos o rúbricas',
            'Solo funciona conectado a redes sociales comerciales',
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
            'Porque permite agrupar dudas y respuestas por tema concreto, rastrear qué interrogantes siguen abiertas y evitar repetir preguntas',
            'Porque impide que el profesor responda a los estudiantes',
            'Porque reduce la extensión máxima a tres palabras por mensaje',
            'Porque oculta quién redactó cada participación',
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
            'Dificultar la lectura normal del enunciado',
            'Estimular la comprensión previa en equipo y evitar la copia mecánica de letras de respuesta',
            'Consumir mayor cantidad de datos móviles',
            'Eliminar la necesidad de retroalimentación tras finalizar',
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
            'Permite participar según disponibilidad real de conexión, analizar mejor los argumentos y reducir consumo de datos',
            'Obliga a que todos hablen al mismo segundo',
            'Elimina los plazos de entrega del curso',
            'Impide trabajar en equipos de 4 a 6 integrantes',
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
            'Porque fomenta la reflexión autónoma y la redacción original de cada equipo',
            'Porque convierte la evaluación en ensayo-error mecánico y copia literal sin apropiación conceptual, anulando la evidencia real de aprendizaje',
            'Porque reduce la cantidad de clics necesarios para navegar por el menú',
            'Porque exige que el profesor califique usando criterios objetivos',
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
            'Porque los teléfonos modernos no pueden abrir navegadores web',
            'Porque persisten la brecha económica de conectividad y la brecha de competencias para usar la tecnología de forma segura y productiva',
            'Porque ningún estudiante sabe encender una pantalla',
            'Porque la brecha digital solo existe en áreas rurales sin electricidad',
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
            'Obliga a descargar 2 GB de datos antes de mostrar la pantalla de inicio',
            'Guarda en caché local la interfaz y las lecciones para consultarlas offline consumiendo tráfico mínimo solo al sincronizar entregas',
            'Sustituye la base de datos del profesor por archivos en papel',
            'Desactiva el cifrado HTTPS en redes móviles',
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
            'Un video sin comprimir de 300 MB en reproducción automática',
            'Diagramas vectoriales ligeros (SVG) y tablas comparativas interactivas',
            'Cuarenta fotografías RAW de cámara profesional por lección',
            'Animaciones pesadas que requieren fibra óptica',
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
            'Borrar inmediatamente el formulario de la pantalla',
            'Una cola local de sincronización pendiente que conserva el texto y lo reintenta al recuperar conexión',
            'Reiniciar de fábrica el navegador',
            'Cambiar de cuenta cada cinco minutos',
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
            'Porque exige pagar licencias anuales costosas por estudiante',
            'Porque puede desplegarse sobre infraestructura accesible, consumiendo pocos recursos y adaptándose al trabajo en equipos',
            'Porque prohíbe acceder desde teléfonos Android',
            'Porque elimina la función orientadora del profesor',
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
            'La Asignatura A reduce mejor la brecha porque todo video consume menos datos que el texto',
            'La Asignatura B mitiga las brechas económica y de acceso mediante recursos ligeros asincrónicos, mientras el foro y tareas desarrollan la brecha de competencias',
            'Ambas asignaturas generan exactamente el mismo impacto sin importar el peso de los archivos',
            'La Asignatura B amplía la brecha digital al permitir trabajo colaborativo en equipos',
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
            'Aportar evidencias visuales verificables (capturas de quizzes, foro y tareas) que respaldan lo afirmado en el desarrollo',
            'Rellenar páginas con imágenes decorativas sin relación con el tema',
            'Reemplazar por completo las conclusiones y recomendaciones',
            'Ocultar los nombres de los integrantes del equipo',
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
            'Incluir bibliografía consultada al final del documento',
            'Copiar textualmente definiciones o capturas de otro equipo sin elaboración ni autoría propia',
            'Usar subtítulos numerados para organizar las respuestas',
            'Revisar la ortografía antes de exportar el documento',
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
            'Que un solo integrante lea rápidamente toda la presentación mientras los demás guardan silencio',
            'Distribuir equitativamente la exposición, explicar con ejemplos propios usando apoyos breves y responder preguntas con seguridad',
            'Memorizar tres definiciones sin entender qué significan las siglas',
            'Proyectar páginas enteras de texto minúsculo para leerlas completas',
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
            'La Introducción presenta el tema, su relevancia y objetivos; las Conclusiones sintetizan los resultados y aprendizajes alcanzados',
            'Ambos apartados deben copiar exactamente el mismo párrafo',
            'La Introducción solo enumera libros sin explicar el problema',
            'Las Conclusiones van antes de la portada',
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
            'Para dar crédito riguroso a las fuentes consultadas y permitir que el lector verifique o profundice los conceptos',
            'Porque ocupa espacio visual al final de la hoja',
            'Para evitar hacer portada institucional',
            'Para sustituir la participación en el foro del curso',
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
            'Haber exportado el archivo en formato PDF y utilizar subtítulos ordenados',
            'Incumplimiento de presentación formal, ausencia de elaboración propia contextualizada, falta de evidencia verificable en anexos y lectura mecánica sin apropiación oral',
            'Haber trabajado en un equipo de cinco estudiantes dentro del mismo grupo',
            'Incluir referencias bibliográficas y conclusiones coherentes con la introducción',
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
