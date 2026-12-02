import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  RotateCcw,
  Award,
  Lock,
  ShieldAlert,
  Play,
  Clock,
  ArrowRight,
  Check,
  EyeOff,
} from 'lucide-react';
import type { QuizAttempt, QuizQuestion } from '../types/moodle';

interface QuizPlayerProps {
  lessonId: string;
  lessonTitle: string;
  questions: QuizQuestion[];
  teamSeed?: string;
  previousAttempt?: QuizAttempt;
  onSaveAttempt: (attempt: QuizAttempt) => void;
}

interface ShuffledOption {
  text: string;
  origIndex: number;
}

interface ShuffledQuestion extends QuizQuestion {
  displayOptions: ShuffledOption[];
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithRng<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export const QuizPlayer: React.FC<QuizPlayerProps> = ({
  lessonId,
  lessonTitle,
  questions,
  teamSeed = 'equipo-default',
  previousAttempt,
  onSaveAttempt,
}) => {
  // Barajado determinístico por equipo + lección: cambia orden de preguntas y opciones sin alterar índices reales
  const shuffledQuestions = useMemo<ShuffledQuestion[]>(() => {
    const baseSeed = hashSeed(`${teamSeed}::${lessonId}::v13`);
    const qOrderRng = mulberry32(baseSeed);
    const orderedQs = shuffleWithRng(questions, qOrderRng);

    return orderedQs.map((q) => {
      const optRng = mulberry32(hashSeed(`${teamSeed}::${lessonId}::${q.id}`));
      const indexed = q.opciones.map((text, origIndex) => ({ text, origIndex }));
      const displayOptions = shuffleWithRng(indexed, optRng);
      return {
        ...q,
        displayOptions,
      };
    });
  }, [questions, lessonId, teamSeed]);

  const [quizStarted, setQuizStarted] = useState<boolean>(!!previousAttempt);
  const [selected, setSelected] = useState<Record<string, number>>(
    previousAttempt?.answers || {}
  );
  const [submitted, setSubmitted] = useState<boolean>(!!previousAttempt);
  const [isRetryMode, setIsRetryMode] = useState<boolean>(false);
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [confirmedIds, setConfirmedIds] = useState<Record<string, boolean>>({});
  const [timeLeft, setTimeLeft] = useState<number>(() => questions.length * 60);

  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const retryModeRef = useRef(isRetryMode);
  retryModeRef.current = isRetryMode;
  const prevAttemptRef = useRef(previousAttempt);
  prevAttemptRef.current = previousAttempt;
  const autoSubmittedRef = useRef(false);

  const firstAttemptWrongIds = previousAttempt?.firstAttemptWrongIds || [];
  const prevEffective =
    previousAttempt?.effectiveScore ?? previousAttempt?.score ?? 0;
  const isLocked =
    !!previousAttempt &&
    (previousAttempt.locked === true ||
      (previousAttempt.attemptNumber ?? 1) >= 2 ||
      prevEffective >= questions.length);

  // En intento 2, la navegación secuencial recorre únicamente las preguntas falladas en intento 1
  const runQuestions = useMemo(() => {
    if (isRetryMode && firstAttemptWrongIds.length > 0) {
      return shuffledQuestions.filter((q) => firstAttemptWrongIds.includes(q.id));
    }
    return shuffledQuestions;
  }, [shuffledQuestions, isRetryMode, firstAttemptWrongIds]);

  useEffect(() => {
    if (previousAttempt) {
      setQuizStarted(true);
      setSelected(previousAttempt.answers || {});
      setSubmitted(true);
      setIsRetryMode(false);
      setActiveIndex(0);
      setConfirmedIds({});
      autoSubmittedRef.current = false;
    } else {
      setQuizStarted(false);
      setSelected({});
      setSubmitted(false);
      setIsRetryMode(false);
      setActiveIndex(0);
      setConfirmedIds({});
      setTimeLeft(questions.length * 60);
      autoSubmittedRef.current = false;
    }
  }, [previousAttempt, lessonId, questions.length]);

  const finalizeAttempt = useCallback(
    (answersSnapshot: Record<string, number>) => {
      if (isLocked) return;
      const fecha = new Date().toLocaleDateString('es-ES', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });

      const prevAtt = prevAttemptRef.current;
      const retrying = retryModeRef.current;

      if (!retrying || !prevAtt) {
        const qScores: Record<string, number> = {};
        const wrongIds: string[] = [];
        for (const q of questions) {
          if (answersSnapshot[q.id] === q.correcta) {
            qScores[q.id] = 100;
          } else {
            qScores[q.id] = 0;
            wrongIds.push(q.id);
          }
        }
        const effectiveScore = questions.length - wrongIds.length;
        const attempt: QuizAttempt = {
          lessonId,
          score: effectiveScore,
          effectiveScore,
          penalizedPoints: 0,
          total: questions.length,
          attemptNumber: 1,
          locked: wrongIds.length === 0,
          fecha,
          answers: answersSnapshot,
          questionScores: qScores,
          firstAttemptWrongIds: wrongIds,
        };
        setSubmitted(true);
        setIsRetryMode(false);
        onSaveAttempt(attempt);
        return;
      }

      const prevWrongIds = prevAtt.firstAttemptWrongIds || [];
      const qScores: Record<string, number> = {};
      const mergedAnswers: Record<string, number> = { ...answersSnapshot };
      let rawCorrect = 0;
      let totalWeighted = 0;

      for (const q of questions) {
        const wasWrongInFirst = prevWrongIds.includes(q.id);
        if (!wasWrongInFirst) {
          mergedAnswers[q.id] = prevAtt.answers[q.id] ?? q.correcta;
          qScores[q.id] = 100;
          rawCorrect += 1;
          totalWeighted += 1;
        } else if (answersSnapshot[q.id] === q.correcta) {
          qScores[q.id] = 50;
          rawCorrect += 1;
          totalWeighted += 0.5;
        } else {
          qScores[q.id] = 0;
        }
      }

      const effectiveScore = Math.round(totalWeighted * 10) / 10;
      const penalizedPoints = Math.round((rawCorrect - effectiveScore) * 10) / 10;

      const attempt: QuizAttempt = {
        ...prevAtt,
        lessonId,
        score: rawCorrect,
        effectiveScore,
        penalizedPoints,
        total: questions.length,
        attemptNumber: 2,
        locked: true,
        fecha,
        answers: mergedAnswers,
        questionScores: qScores,
        firstAttemptWrongIds: prevWrongIds,
      };
      setSubmitted(true);
      setIsRetryMode(false);
      onSaveAttempt(attempt);
    },
    [isLocked, lessonId, onSaveAttempt, questions]
  );

  // Temporizador Moodle activo durante la ejecución de un intento
  useEffect(() => {
    if (!quizStarted || submitted || isLocked) return;
    if (timeLeft <= 0) {
      if (!autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        finalizeAttempt(selectedRef.current);
      }
      return;
    }
    const timer = window.setInterval(() => {
      setTimeLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [quizStarted, submitted, isLocked, timeLeft, finalizeAttempt]);

  const handleStartQuiz = () => {
    autoSubmittedRef.current = false;
    setActiveIndex(0);
    setConfirmedIds({});
    setTimeLeft(questions.length * 60);
    setQuizStarted(true);
  };

  const handleStartRetry = () => {
    if (!previousAttempt || isLocked || firstAttemptWrongIds.length === 0) return;
    const nextSelected: Record<string, number> = {};
    for (const q of questions) {
      if (!firstAttemptWrongIds.includes(q.id)) {
        nextSelected[q.id] = previousAttempt.answers[q.id];
      }
    }
    autoSubmittedRef.current = false;
    setSelected(nextSelected);
    setConfirmedIds({});
    setActiveIndex(0);
    setTimeLeft(firstAttemptWrongIds.length * 60);
    setIsRetryMode(true);
    setSubmitted(false);
  };

  const activeQ = runQuestions[activeIndex];
  const isLastStep = activeIndex >= runQuestions.length - 1;
  const activeChosen = activeQ ? selected[activeQ.id] !== undefined : false;

  const handleConfirmStep = () => {
    if (!activeQ || selected[activeQ.id] === undefined || submitted || isLocked) return;
    setConfirmedIds((prev) => ({ ...prev, [activeQ.id]: true }));
    if (isLastStep) {
      autoSubmittedRef.current = true;
      finalizeAttempt(selected);
    } else {
      setActiveIndex((prev) => Math.min(runQuestions.length - 1, prev + 1));
    }
  };

  const displayedEffectiveScore = previousAttempt
    ? previousAttempt.effectiveScore ?? previousAttempt.score
    : questions.reduce((acc, q) => (selected[q.id] === q.correcta ? acc + 1 : acc), 0);

  const displayedPct = Math.round(
    (displayedEffectiveScore / Math.max(1, questions.length)) * 100
  );
  const displayedPenalty = previousAttempt?.penalizedPoints ?? 0;
  const currentAttemptNum = previousAttempt?.attemptNumber ?? 1;

  if (!quizStarted) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h4 className="text-base font-bold text-slate-900">
              Cuestionario evaluativo estilo Moodle · {lessonTitle.split(':')[0]}
            </h4>
            <p className="text-xs leading-relaxed text-slate-700">
              Este cuestionario aporta al bloque oficial de los{' '}
              <strong>20 puntos de la Pregunta 4</strong> (<strong>~1.33 pts</strong> por módulo en los 6 módulos = 8 pts) y aplica reglas estrictas de evaluación real:
            </p>
          </div>
        </div>

        <ul className="space-y-1.5 rounded-lg border border-amber-200 bg-white p-3.5 text-xs text-slate-700">
          <li>
            • <strong>{questions.length} preguntas</strong> con orden y opciones{' '}
            <strong>barajadas para tu equipo</strong> (1 punto base c/u).
          </li>
          <li>
            • <strong>Navegación secuencial con toque definitivo:</strong> respondes{' '}
            <strong>1 pregunta a la vez</strong>. Al confirmar tu toque y pasar a la siguiente,{' '}
            <strong>no se puede retroceder ni editar</strong>.
          </li>
          <li>
            • <strong>Reloj Moodle activo:</strong> dispones de{' '}
            <strong>{questions.length}:00 minutos</strong>; al agotarse el tiempo, el intento se cierra automáticamente.
          </li>
          <li>
            • <strong>Penalización y respuestas ocultas:</strong> fallar en el 1.er intento resta{' '}
            <strong>1 punto completo</strong> y <strong>no revela cuál era la opción correcta</strong>. Tienes 1 único reintento sobre las falladas recuperando <strong>0.5 pts</strong> (<strong>-0.5 pts fijos</strong>); luego queda bloqueado hasta reinicio exclusivo del profesor.
          </li>
        </ul>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] font-medium text-amber-900">
            Debatan en equipo antes de iniciar: al pulsar el botón corre el reloj.
          </span>
          <button
            type="button"
            onClick={handleStartQuiz}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0F6CBF] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0B5699]"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            <span>Aceptar reglas e iniciar intento</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="flex flex-col gap-2 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h4 className="text-base font-bold text-[#1D2125]">
            Cuestionario de evaluación · {lessonTitle.split(':')[0]}
          </h4>
          <p className="text-xs text-[#6A737B]">
            {submitted
              ? `${questions.length} preguntas · ${
                  isLocked
                    ? `Cierre definitivo (${currentAttemptNum}/2 intentos)`
                    : 'Intento 1 completado · Tienes 1 único reintento pendiente'
                }`
              : isRetryMode
              ? `Último reintento (2/2) · ${runQuestions.length} pregunta(s) fallada(s) · tope 0.5 pts c/u`
              : `Intento 1 · Navegación secuencial con toque definitivo (sin retroceso)`}
          </p>
        </div>

        {!submitted ? (
          <div
            className={`inline-flex items-center gap-1.5 self-start rounded-lg border px-3 py-1.5 font-mono text-xs font-bold tabular-nums ${
              timeLeft <= 45
                ? 'border-red-300 bg-red-50 text-red-700 animate-pulse'
                : 'border-blue-200 bg-blue-50 text-[#0F6CBF]'
            }`}
          >
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tiempo: {formatTimer(timeLeft)}</span>
          </div>
        ) : (
          <div className="flex flex-col items-start gap-1 sm:items-end">
            <div className="inline-flex items-center gap-2 rounded-lg border border-[#B8DAFF] bg-[#EBF4FD] px-3 py-1.5 text-xs font-semibold text-[#0F6CBF] tabular-nums">
              <Award className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {previousAttempt?.gradedByTeacher && previousAttempt.teacherScore !== undefined
                  ? `Nota docente: ${previousAttempt.teacherScore}/100 (auto: ${displayedPct}/100)`
                  : `Nota: ${displayedPct}/100 (${displayedEffectiveScore}/${questions.length} pts)`}
              </span>
            </div>
            {displayedPenalty > 0 && (
              <p className="text-[11px] font-semibold text-amber-700 tabular-nums">
                Penalización aplicada por reintento: -{displayedPenalty} pts
              </p>
            )}
            {previousAttempt?.teacherFeedback && (
              <p className="text-[11px] font-medium text-emerald-700">
                Docente: {previousAttempt.teacherFeedback}
              </p>
            )}
          </div>
        )}
      </div>

      {/* MODO ACTIVO: Navegación secuencial 1 pregunta por vez con toque definitivo */}
      {!submitted && activeQ && (
        <div className="mt-5 space-y-5">
          {/* Indicador no retrocedible de avance */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <span className="text-xs font-bold text-slate-800 tabular-nums">
              Pregunta {activeIndex + 1} de {runQuestions.length}
            </span>
            <div className="flex items-center gap-1.5" aria-label="Progreso secuencial">
              {runQuestions.map((rq, idx) => {
                const isConfirmed = Boolean(confirmedIds[rq.id]) || idx < activeIndex;
                const isCurrent = idx === activeIndex;
                return (
                  <span
                    key={rq.id}
                    className={`flex h-6 w-6 items-center justify-center rounded-md text-[11px] font-bold tabular-nums ${
                      isCurrent
                        ? 'bg-[#0F6CBF] text-white ring-2 ring-[#0F6CBF]/25'
                        : isConfirmed
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        : 'bg-white text-slate-400 border border-slate-200'
                    }`}
                    title={
                      isConfirmed
                        ? 'Toque confirmado (bloqueada)'
                        : isCurrent
                        ? 'Pregunta actual'
                        : 'Pendiente'
                    }
                  >
                    {isConfirmed ? <Check className="h-3 w-3" aria-hidden="true" /> : idx + 1}
                  </span>
                );
              })}
            </div>
          </div>

          <fieldset className="space-y-3">
            <legend className="text-sm font-semibold leading-snug text-slate-900 sm:text-base">
              {activeIndex + 1}. {activeQ.pregunta}
            </legend>

            <div className="space-y-2">
              {activeQ.displayOptions.map((op) => {
                const isChosen = selected[activeQ.id] === op.origIndex;
                return (
                  <label
                    key={`${activeQ.id}-${op.origIndex}`}
                    className={`flex min-h-[48px] cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-2.5 text-sm transition ${
                      isChosen
                        ? 'border-[#0F6CBF] bg-[#EBF4FD] text-[#0F6CBF] font-medium'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <input
                      type="radio"
                      name={`active-${activeQ.id}`}
                      checked={isChosen}
                      onChange={() =>
                        setSelected((prev) => ({ ...prev, [activeQ.id]: op.origIndex }))
                      }
                      className="h-4 w-4 shrink-0 accent-[#0F6CBF]"
                    />
                    <span>{op.text}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
            <span className="text-[11px] text-slate-500">
              Al tocar confirmar, la respuesta queda fija y avanzas sin poder retroceder.
            </span>
            <button
              type="button"
              disabled={!activeChosen}
              onClick={handleConfirmStep}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0F6CBF] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0B5699] disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              <span>
                {isLastStep
                  ? isRetryMode
                    ? 'Confirmar toque y finalizar reintento'
                    : 'Confirmar toque y finalizar intento'
                  : 'Confirmar toque y siguiente'}
              </span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* MODO RESUMEN POST-INTENTO */}
      {submitted && (
        <>
          {!isLocked && firstAttemptWrongIds.length > 0 && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              <EyeOff className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
              <p>
                <strong>Respuestas correctas ocultas (modo Moodle):</strong> para proteger la validez del único reintento, no se muestran las soluciones ni las explicaciones de las{' '}
                <strong>{firstAttemptWrongIds.length} pregunta(s) fallada(s)</strong> hasta completar o cerrar el intento 2.
              </p>
            </div>
          )}

          <div className="mt-5 space-y-5">
            {shuffledQuestions.map((q, idx) => {
              const userAnswer = selected[q.id];
              const qPct = previousAttempt?.questionScores?.[q.id];
              const isCorrectNow = qPct !== undefined ? qPct > 0 : userAnswer === q.correcta;
              const showSolution = isLocked || qPct === 100;

              return (
                <fieldset key={q.id} className="space-y-2.5 border-b border-slate-100 pb-4 last:border-b-0 last:pb-0">
                  <legend className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                    <span>
                      {idx + 1}. {q.pregunta}
                    </span>
                    {qPct === 100 && (
                      <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        Acertada (+1.0 pt)
                      </span>
                    )}
                    {qPct === 50 && (
                      <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        Corregida en reintento (+0.5 pt)
                      </span>
                    )}
                    {qPct === 0 && (
                      <span className="rounded bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-800">
                        {isLocked ? 'Fallada (0 pts)' : 'Fallada en 1.er intento (-1 pt)'}
                      </span>
                    )}
                  </legend>

                  <div className="space-y-2">
                    {q.displayOptions.map((op) => {
                      const isChosen = userAnswer === op.origIndex;
                      const isRightOption = q.correcta === op.origIndex;

                      let optionStyle = 'border-slate-200 bg-white text-slate-500';
                      if (showSolution && isRightOption) {
                        optionStyle =
                          'border-emerald-300 bg-emerald-50 text-emerald-900 font-medium';
                      } else if (isChosen && !isRightOption) {
                        optionStyle = 'border-red-300 bg-red-50 text-red-900';
                      } else if (isChosen && isCorrectNow) {
                        optionStyle =
                          'border-emerald-300 bg-emerald-50 text-emerald-900 font-medium';
                      }

                      return (
                        <div
                          key={`${q.id}-res-${op.origIndex}`}
                          className={`flex min-h-[42px] items-center justify-between gap-3 rounded-lg border px-3.5 py-2 text-sm ${optionStyle}`}
                        >
                          <span className="flex items-center gap-2.5">
                            <span
                              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                                isChosen
                                  ? isRightOption
                                    ? 'bg-emerald-600'
                                    : 'bg-red-600'
                                  : showSolution && isRightOption
                                  ? 'bg-emerald-500'
                                  : 'bg-slate-300'
                              }`}
                            />
                            <span>{op.text}</span>
                          </span>
                          {showSolution && isRightOption && (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                          )}
                          {isChosen && !isRightOption && (
                            <XCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {showSolution ? (
                    <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                      <strong className="text-slate-800">Retroalimentación:</strong> {q.explicacion}
                    </p>
                  ) : (
                    <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">
                      {userAnswer === undefined
                        ? 'Tiempo agotado antes de confirmar esta pregunta (-1 pt).'
                        : 'Respuesta incorrecta en el 1.er intento (-1 pt).'}{' '}
                      Usa tu único reintento para recuperarla por 0.5 pts.
                    </p>
                  )}
                </fieldset>
              );
            })}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
            {!isLocked && firstAttemptWrongIds.length > 0 && currentAttemptNum === 1 ? (
              <button
                type="button"
                onClick={handleStartRetry}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>
                  Usar único reintento en {firstAttemptWrongIds.length} pregunta(s) fallada(s) (-0.5 pts c/u)
                </span>
              </button>
            ) : (
              <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700">
                <Lock className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                <span>
                  Cuestionario bloqueado ({currentAttemptNum}/2 intentos). Solo el profesor puede reiniciar el avance de tu equipo.
                </span>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
