import React, { useState } from 'react';
import type { LessonDiagramType } from '../types/moodle';

interface DiagramNodeInfo {
  id: string;
  title: string;
  detail: string;
  tag: string;
}

interface LessonDiagramProps {
  type: LessonDiagramType;
}

const CIA_NODES: DiagramNodeInfo[] = [
  {
    id: 'confidencialidad',
    title: 'Confidencialidad',
    tag: 'Solo personal autorizado',
    detail:
      'Garantiza que tus claves, mensajes privados y notas no sean leídos por terceros. Se protege con contraseñas fuertes, cifrado y permisos mínimos.',
  },
  {
    id: 'integridad',
    title: 'Integridad',
    tag: 'Sin alteraciones',
    detail:
      'Asegura que nadie modifique notas, entregas o registros sin autorización. En el Aula Virtual se protege mediante tokens firmados y verificación en servidor.',
  },
  {
    id: 'disponibilidad',
    title: 'Disponibilidad',
    tag: 'Acceso continuo',
    detail:
      'Mantiene el aula y tus archivos accesibles cuando los necesitas mediante copias de respaldo, defensa contra caídas y modo de consulta offline.',
  },
];

const MITM_NODES: DiagramNodeInfo[] = [
  {
    id: 'estudiante',
    title: 'Tu teléfono o PC',
    tag: 'Origen de datos',
    detail:
      'Cuando escribes tu clave en HTTP o entras en una Wi-Fi pública abierta, el tráfico sin cifrar sale legible por la red local.',
  },
  {
    id: 'atacante',
    title: 'Atacante MitM / Phishing',
    tag: 'Intercepción en el medio',
    detail:
      'Un intruso en la misma red abierta o un enlace falso (typosquatting) captura contraseñas, cookies de sesión o códigos SMS antes de que lleguen al destino real.',
  },
  {
    id: 'tls',
    title: 'Escudo TLS + Dominio + 2FA',
    tag: 'Defensa combinada',
    detail:
      'Verificar el dominio exacto con HTTPS/TLS válido y exigir un segundo factor (2FA) bloquea el robo aunque alguien intente interceptar la red.',
  },
];

const PROTOCOL_NODES: DiagramNodeInfo[] = [
  {
    id: 'dns',
    title: '1. DNS (Agenda de Internet)',
    tag: 'Traduce nombre → IP',
    detail:
      'Convierte el nombre web legible en la dirección IP numérica del servidor real. Si alguien manipula esta respuesta ocurre un DNS Spoofing.',
  },
  {
    id: 'tls',
    title: '2. HTTPS + TLS (Puerto 443)',
    tag: 'Túnel cifrado + Certificado',
    detail:
      'Comprueba el certificado auténtico del servidor y cifra usuario, contraseña y entregas para impedir lectura por terceros en la red.',
  },
  {
    id: 'ssh',
    title: '3. SSH / SFTP (Puerto 22)',
    tag: 'Reemplazo seguro de Telnet y FTP',
    detail:
      'Permiten administrar servidores y transferir archivos de forma cifrada, evitando el envío en texto plano de Telnet (23) o FTP clásico (21).',
  },
];

const REGLA321_NODES: DiagramNodeInfo[] = [
  {
    id: 'copias3',
    title: '3 copias totales',
    tag: 'Original + 2 respaldos',
    detail:
      'Nunca dependas de un único archivo del Proyecto Final: guarda el original de trabajo y al menos dos copias verificadas que hayas comprobado que abren bien.',
  },
  {
    id: 'medios2',
    title: '2 soportes distintos',
    tag: 'Ej. Teléfono/PC + Memoria USB',
    detail:
      'Tener tres carpetas en el mismo teléfono NO cuenta como respaldo seguro: si se daña la memoria o entra ransomware, se pierden las tres a la vez.',
  },
  {
    id: 'externa1',
    title: '1 copia desconectada o en nube',
    tag: 'Aislada de fallos locales',
    detail:
      'Conserva una copia fuera del equipo principal (nube escolar o USB guardada aparte) para recuperar todo en minutos tras pérdida o infección.',
  },
];

const MOODLE_NODES: DiagramNodeInfo[] = [
  {
    id: 'contenidos',
    title: 'Clases + PDF Ligeros',
    tag: 'Acceso con pocos datos',
    detail:
      'Permiten estudiar el contenido desde el teléfono o laboratorio y conservar guías descargables para reducir el impacto de la brecha digital.',
  },
  {
    id: 'interaccion',
    title: 'Quiz · Tareas · Foro (Preg. 4)',
    tag: 'Evaluación activa (20 pts)',
    detail:
      'Combinan comprobación con límite de tiempo, entrega práctica evaluada por rúbrica y debate argumentado entre equipos (8 + 8 + 4 = 20 pts).',
  },
  {
    id: 'roles',
    title: 'Separación de Roles y Servidor',
    tag: 'Integridad académica',
    detail:
      'Cada estudiante y equipo solo accede a su progreso, mientras el profesor controla notas, recalificaciones, reinicios y cierres desde servidor.',
  },
];

const PRIVACY_NODES: DiagramNodeInfo[] = [
  {
    id: 'activa',
    title: 'Huella Activa',
    tag: 'Lo que publicas',
    detail:
      'Fotos con uniforme, estados con ubicación, comentarios y reenvíos permanecen capturados por terceros aunque los borres minutos después.',
  },
  {
    id: 'pasiva',
    title: 'Huella Pasiva y Metadatos',
    tag: 'Lo que se registra',
    detail:
      'Datos EXIF de cámara/GPS, horarios de conexión y permisos excesivos concedidos a juegos o test virales revelan rutinas y contactos.',
  },
  {
    id: 'escudo',
    title: 'Ajuste de Privacidad + PIN 2FA',
    tag: 'Control en tus cuentas',
    detail:
      'Perfil privado, foto/grupos solo para contactos, PIN propio en WhatsApp/Telegram y no difundir contenido humillante frenan doxing y suplantación.',
  },
];

const DIAGRAM_CONFIG: Record<
  LessonDiagramType,
  { heading: string; subtitle: string; nodes: DiagramNodeInfo[] }
> = {
  cia: {
    heading: 'Esquema interactivo · Tríada CIA',
    subtitle: 'Toca cada pilar para ver qué protege y cómo defenderlo.',
    nodes: CIA_NODES,
  },
  mitm: {
    heading: 'Esquema interactivo · Interceptación vs. Conexión Cifrada',
    subtitle: 'Toca cada punto de la ruta para analizar dónde ocurre el robo y cómo frenarlo.',
    nodes: MITM_NODES,
  },
  protocolos: {
    heading: 'Esquema interactivo · Capas de Protocolos Seguros',
    subtitle: 'Toca cada protocolo para revisar su función y puerto estándar.',
    nodes: PROTOCOL_NODES,
  },
  regla321: {
    heading: 'Esquema interactivo · Estrategia de Respaldo 3-2-1',
    subtitle: 'Toca cada nivel de la regla para comprobar si tus copias cumplen el estándar.',
    nodes: REGLA321_NODES,
  },
  moodle: {
    heading: 'Esquema interactivo · Arquitectura Pedagógica Moodle',
    subtitle: 'Toca cada bloque para entender cómo reduce la brecha digital y evalúa la Pregunta 4.',
    nodes: MOODLE_NODES,
  },
  privacidad: {
    heading: 'Esquema interactivo · Capas de Huella Digital y Privacidad',
    subtitle: 'Toca cada capa para auditar lo que expones en redes sociales.',
    nodes: PRIVACY_NODES,
  },
};

export const LessonDiagram: React.FC<LessonDiagramProps> = ({ type }) => {
  const cfg = DIAGRAM_CONFIG[type];
  const [activeId, setActiveId] = useState<string>(cfg.nodes[0].id);
  const activeNode = cfg.nodes.find((n) => n.id === activeId) || cfg.nodes[0];

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-[#0F6CBF]">
            {cfg.heading}
          </p>
          <p className="text-xs text-slate-600">{cfg.subtitle}</p>
        </div>
      </div>

      {/* Responsive Interactive Diagram SVG + Selectors */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {cfg.nodes.map((node, idx) => {
          const isActive = node.id === activeNode.id;
          return (
            <button
              key={node.id}
              type="button"
              onClick={() => setActiveId(node.id)}
              className={`group relative flex flex-col items-start rounded-xl border p-3 text-left transition ${
                isActive
                  ? 'border-[#0F6CBF] bg-white ring-2 ring-[#0F6CBF]/15'
                  : 'border-slate-200 bg-white/80 hover:border-slate-300 hover:bg-white'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span
                  className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-xs font-bold tabular-nums ${
                    isActive
                      ? 'bg-[#0F6CBF] text-white'
                      : 'bg-slate-100 text-slate-600 group-hover:bg-slate-200'
                  }`}
                >
                  {idx + 1}
                </span>
                <span className="text-[11px] font-medium text-slate-500">{node.tag}</span>
              </div>
              <p className="mt-2 text-xs font-bold text-slate-900">{node.title}</p>
            </button>
          );
        })}
      </div>

      {/* Bespoke Inline SVG Flow Connector Visual */}
      <div className="hidden sm:block px-2" aria-hidden="true">
        <svg viewBox="0 0 600 28" className="h-6 w-full">
          <line x1="90" y1="14" x2="510" y2="14" stroke="#CBD5E1" strokeWidth="2" strokeDasharray="5 4" />
          {[100, 300, 500].map((cx, i) => {
            const isSel = cfg.nodes[i]?.id === activeNode.id;
            return (
              <g key={cx}>
                <circle
                  cx={cx}
                  cy="14"
                  r={isSel ? 8 : 5}
                  fill={isSel ? '#0F6CBF' : '#94A3B8'}
                />
                {isSel && (
                  <circle
                    cx={cx}
                    cy="14"
                    r="12"
                    fill="none"
                    stroke="#0F6CBF"
                    strokeWidth="1.5"
                    strokeOpacity="0.35"
                  />
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Selected Node Detail Card */}
      <div className="rounded-lg border border-blue-200 bg-white px-4 py-3 text-xs leading-relaxed text-slate-700">
        <span className="font-bold text-[#0F6CBF]">{activeNode.title}: </span>
        <span>{activeNode.detail}</span>
      </div>
    </div>
  );
};
