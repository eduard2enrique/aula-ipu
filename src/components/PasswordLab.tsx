import React, { useMemo, useState } from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  Eye,
  EyeOff,
  CheckCircle2,
  XCircle,
  Lock,
} from 'lucide-react';

interface PasswordLabProps {
  onLabCompleted: () => void;
  labCompleted: boolean;
}

interface PhishingCase {
  id: string;
  canal: string;
  remitente: string;
  mensaje: string;
  esPhishing: boolean;
  explicacion: string;
}

const PHISHING_CASES: PhishingCase[] = [
  {
    id: 'phish-1',
    canal: 'SMS',
    remitente: '+53 5000-8812',
    mensaje:
      'AVISO URGENTE: Su cuenta bancaria y línea móvil serán bloqueadas en 2 horas. Confirme su PIN ahora en: http://seguridad-movil-verif.xyz/pin',
    esPhishing: true,
    explicacion:
      'Es phishing: crea falsa urgencia ("2 horas"), usa un número personal y un enlace extraño (.xyz) pidiendo tu PIN.',
  },
  {
    id: 'phish-2',
    canal: 'Aula Virtual',
    remitente: 'Prof. Eduardo Sanamé Durán',
    mensaje:
      'Recuerden entregar la Tarea 1 de Ciberseguridad antes del viernes a las 23:55 dentro del buzón de la plataforma. Nunca envíen su contraseña por mensaje.',
    esPhishing: false,
    explicacion:
      'Es legítimo: no pide contraseñas, no incluye enlaces sospechosos ni presiona con amenazas de bloqueo.',
  },
  {
    id: 'phish-3',
    canal: 'WhatsApp',
    remitente: 'Grupo Promociones',
    mensaje:
      '¡Felicidades! Ganaste un bono de 10 GB gratis. Para activarlo reenvía este mensaje a 5 grupos y escribe tu número aquí: bit.ly/bono-regalo-hoy',
    esPhishing: true,
    explicacion:
      'Es phishing / estafa viral: promete premios irreales, usa un enlace acortado oculto y pide reenviar a otros contactos.',
  },
];

export const PasswordLab: React.FC<PasswordLabProps> = ({ onLabCompleted, labCompleted }) => {
  const [activeTab, setActiveTab] = useState<'password' | 'phishing'>('password');
  const [testPassword, setTestPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [answers, setAnswers] = useState<Record<string, boolean>>({});

  const analysis = useMemo(() => {
    const len = testPassword.length;
    const hasLower = /[a-z]/.test(testPassword);
    const hasUpper = /[A-Z]/.test(testPassword);
    const hasNum = /[0-9]/.test(testPassword);
    const hasSymbol = /[^A-Za-z0-9]/.test(testPassword);

    let pool = 0;
    if (hasLower) pool += 26;
    if (hasUpper) pool += 26;
    if (hasNum) pool += 10;
    if (hasSymbol) pool += 32;

    const entropy = len > 0 && pool > 0 ? Math.round(len * Math.log2(pool)) : 0;

    let nivel: 'Vacía' | 'Muy débil' | 'Mejorable' | 'Segura' | 'Muy robusta' = 'Vacía';
    let tiempo = '—';
    let barColor = 'bg-slate-200';
    let textColor = 'text-slate-600';
    let widthPct = 0;

    if (len > 0) {
      if (entropy < 35) {
        nivel = 'Muy débil';
        tiempo = 'Menos de 1 segundo';
        barColor = 'bg-red-600';
        textColor = 'text-red-700';
        widthPct = 22;
      } else if (entropy < 55) {
        nivel = 'Mejorable';
        tiempo = 'Unos minutos / horas';
        barColor = 'bg-amber-500';
        textColor = 'text-amber-700';
        widthPct = 50;
      } else if (entropy < 75) {
        nivel = 'Segura';
        tiempo = 'Varios años';
        barColor = 'bg-blue-600';
        textColor = 'text-blue-700';
        widthPct = 78;
      } else {
        nivel = 'Muy robusta';
        tiempo = 'Siglos de cómputo';
        barColor = 'bg-emerald-600';
        textColor = 'text-emerald-700';
        widthPct = 100;
      }
    }

    return {
      len,
      hasLower,
      hasUpper,
      hasNum,
      hasSymbol,
      entropy,
      nivel,
      tiempo,
      barColor,
      textColor,
      widthPct,
    };
  }, [testPassword]);

  const handlePhishingAnswer = (caseId: string, choiceIsPhishing: boolean) => {
    const next = { ...answers, [caseId]: choiceIsPhishing };
    setAnswers(next);

    const allCorrect = PHISHING_CASES.every((c) => next[c.id] === c.esPhishing);
    if (allCorrect && !labCompleted) {
      onLabCompleted();
    }
  };

  const correctCount = PHISHING_CASES.filter((c) => answers[c.id] === c.esPhishing).length;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h4 className="text-base font-bold text-slate-900">
            Laboratorio práctico de Ciberseguridad
          </h4>
          <p className="text-xs text-slate-500">
            Pon a prueba la fortaleza de contraseñas y entrena para detectar mensajes phishing
          </p>
        </div>
        <div className="flex flex-wrap rounded-lg bg-slate-100 p-1 self-start">
          <button
            type="button"
            onClick={() => setActiveTab('password')}
            className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
              activeTab === 'password'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            1. Claves seguras
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('phishing')}
            className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
              activeTab === 'phishing'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            2. Phishing ({correctCount}/{PHISHING_CASES.length})
          </button>
        </div>
      </div>

      {activeTab === 'password' && (
        <div className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="lab-password-input"
              className="block text-xs font-semibold text-slate-700"
            >
              Escribe una contraseña de prueba (no uses tu clave real)
            </label>
            <div className="relative mt-1.5">
              <Lock
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="lab-password-input"
                type={showPassword ? 'text' : 'password'}
                value={testPassword}
                onChange={(e) => setTestPassword(e.target.value)}
                placeholder="Ej. Cafe!Caliente#IPU2026"
                className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-slate-50 pr-12 pl-9 text-sm text-slate-900 focus:border-[#0F6CBF] focus:bg-white focus:outline-hidden"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                className="absolute top-1/2 right-1.5 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {['123456', 'antonio2026', 'Brisa!Norte#49'].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => {
                    setTestPassword(sample);
                    setShowPassword(true);
                  }}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs text-slate-700 hover:bg-slate-100"
                >
                  Probar: {sample}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600">Nivel de resistencia</span>
              <span className={`font-semibold ${analysis.textColor}`}>
                {analysis.nivel} · {analysis.entropy} bits
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className={`h-full transition-all duration-200 ${analysis.barColor}`}
                style={{ width: `${analysis.widthPct}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-slate-600">
              Tiempo estimado de descifrado por fuerza bruta:{' '}
              <strong className="font-mono text-slate-900">{analysis.tiempo}</strong>
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
            {[
              { ok: analysis.len >= 12, label: 'Al menos 12 caracteres' },
              { ok: analysis.hasUpper && analysis.hasLower, label: 'Mayúsculas y minúsculas' },
              { ok: analysis.hasNum, label: 'Incluye números' },
              { ok: analysis.hasSymbol, label: 'Incluye símbolos (! # $ @)' },
            ].map((req) => (
              <div
                key={req.label}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2 ${
                  req.ok
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                {req.ok ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                ) : (
                  <XCircle className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                )}
                <span>{req.label}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'phishing' && (
        <div className="mt-5 space-y-4">
          {PHISHING_CASES.map((item, idx) => {
            const selected = answers[item.id];
            const hasAnswered = selected !== undefined;
            const isCorrect = selected === item.esPhishing;

            return (
              <div key={item.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-slate-800">Caso {idx + 1}</span>
                  <span aria-hidden="true">·</span>
                  <span>{item.canal}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{item.remitente}</span>
                </div>
                <p className="mt-2 rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-800">
                  "{item.mensaje}"
                </p>

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handlePhishingAnswer(item.id, true)}
                    className={`min-h-[40px] rounded-lg border px-3.5 py-2 text-xs font-semibold transition ${
                      selected === true
                        ? 'border-red-600 bg-red-600 text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <AlertTriangle className="mr-1.5 inline h-3.5 w-3.5" aria-hidden="true" />
                    Es Phishing / Engaño
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePhishingAnswer(item.id, false)}
                    className={`min-h-[40px] rounded-lg border px-3.5 py-2 text-xs font-semibold transition ${
                      selected === false
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <ShieldCheck className="mr-1.5 inline h-3.5 w-3.5" aria-hidden="true" />
                    Es Seguro
                  </button>
                </div>

                {hasAnswered && (
                  <p
                    className={`mt-3 text-xs font-medium ${
                      isCorrect ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {isCorrect ? 'Correcto: ' : 'Revisa bien: '}
                    {item.explicacion}
                  </p>
                )}
              </div>
            );
          })}

          {labCompleted && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>¡Laboratorio completado! Identificaste correctamente todos los mensajes.</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
