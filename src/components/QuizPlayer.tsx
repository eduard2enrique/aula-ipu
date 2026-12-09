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
  Eye,
  EyeOff,
  TimerOff,
  ChevronDown,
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

const SECONDS_PER_QUESTION = 60;

function getQuestionTimeLimit(q?: Pick<QuizQuestion, 'nivel' | 'tiempoSegundos'>): number {
  if (!q) return SECONDS_PER_QUESTION;
  if (typeof q.tiempoSegundos === 'number' && q.tiempoSegundos >= 30) {
    return q.tiempoSegundos;
  }
  return q.nivel === 'integrador' ? 90 : SECONDS_PER_QUESTION;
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
  // Barajado determinístico por equipo + lección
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
  const [timedOutIds, setTimedOutIds] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    (previousAttempt?.timedOutQuestionIds || []).forEach((id) => {
      map[id] = true;
    });
    return map;
  });
  const [submitted, setSubmitted] = useState<boolean>(!!previousAttempt);
  const [isRetryMode, setIsRetryMode] = useState<boolean>(false);
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [confirmedIds, setConfirmedIds] = useState<Record<string, boolean>>({});
  const [questionTimeLeft, setQuestionTimeLeft] = useState<number>(SECONDS_PER_QUESTION);
  const [timeoutNotice, setTimeoutNotice] = useState<string | null>(null);
  const [showDetails, setShowDetails] = useState<boolean>(false);

  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const timedOutRef = useRef(timedOutIds);
  timedOutRef.current = timedOutIds;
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

  const lastSyncedAttemptKeyRef = useRef<string>('');
  const lastLessonIdRef = useRef<string>(lessonId);

  // En intento 2, recorre únicamente las preguntas falladas o sin tiempo en intento 1
  const runQuestions = useMemo(() => {
    if (isRetryMode && firstAttemptWrongIds.length > 0) {
      return shuffledQuestions.filter((q) => firstAttemptWrongIds.includes(q.id));
    }
    return shuffledQuestions;
  }, [shuffledQuestions, isRetryMode, firstAttemptWrongIds]);

  useEffect(() => {
    const lessonChanged = lastLessonIdRef.current !== lessonId;
    lastLessonIdRef.current = lessonId;

    const attemptKey = previousAttempt
      ? `${lessonId}::${previousAttempt.attemptNumber ?? 1}::${Boolean(previousAttempt.locked)}::${previousAttempt.score}::${previousAttempt.effectiveScore ?? ''}::${previousAttempt.teacherScore ?? ''}`
      : `${lessonId}::none`;

    // No interrumpir un reintento activo cuando no cambió de lección ni llegó un intento 2 nuevo
    if (!lessonChanged && retryModeRef.current && attemptKey === lastSyncedAttemptKeyRef.current) {
      return;
    }

    if (!lessonChanged && attemptKey === lastSyncedAttemptKeyRef.current) {
      return;
    }

    lastSyncedAttemptKeyRef.current = attemptKey;
    const firstLimit = getQuestionTimeLimit(shuffledQuestions[0]);

    if (previousAttempt) {
      setQuizStarted(true);
      setSelected(previousAttempt.answers || {});
      const map: Record<string, boolean> = {};
      (previousAttempt.timedOutQuestionIds || []).forEach((id) => {
        map[id] = true;
      });
      setTimedOutIds(map);
      setSubmitted(true);
      setIsRetryMode(false);
      setActiveIndex(0);
      setConfirmedIds({});
      setQuestionTimeLeft(firstLimit);
      setTimeoutNotice(null);
      if (lessonChanged) {
        setShowDetails(false);
      }
      autoSubmittedRef.current = false;
    } else {
      setQuizStarted(false);
      setSelected({});
      setTimedOutIds({});
      setSubmitted(false);
      setIsRetryMode(false);
      setActiveIndex(0);
      setConfirmedIds({});
      setQuestionTimeLeft(firstLimit);
      setTimeoutNotice(null);
      setShowDetails(false);
      autoSubmittedRef.current = false;
    }
  }, [previousAttempt, lessonId, questions.length, shuffledQuestions]);

  const finalizeAttempt = useCallback(
    (answersSnapshot: Record<string, number>, timedOutSnapshot: Record<string, boolean>) => {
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
        const finalTimedOutIds: string[] = [];
        for (const q of questions) {
          if (timedOutSnapshot[q.id]) {
            qScores[q.id] = 0;
            wrongIds.push(q.id);
            finalTimedOutIds.push(q.id);
          } else if (answersSnapshot[q.id] === q.correcta) {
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
          penalizedPoints: wrongIds.length,
          total: questions.length,
          attemptNumber: 1,
          locked: wrongIds.length === 0,
          fecha,
          answers: answersSnapshot,
          questionScores: qScores,
          firstAttemptWrongIds: wrongIds,
          timedOutQuestionIds: finalTimedOutIds,
        };
        setSubmitted(true);
        setIsRetryMode(false);
        onSaveAttempt(attempt);
        return;
      }

      const prevWrongIds = prevAtt.firstAttemptWrongIds || [];
      const qScores: Record<string, number> = {};
      const mergedAnswers: Record<string, number> = { ...answersSnapshot };
      const finalTimedOutIds: string[] = [];
      let rawCorrect = 0;
      let totalWeighted = 0;

      for (const q of questions) {
        const wasWrongInFirst = prevWrongIds.includes(q.id);
        if (!wasWrongInFirst) {
          mergedAnswers[q.id] = prevAtt.answers[q.id] ?? q.correcta;
          qScores[q.id] = 100;
          rawCorrect += 1;
          totalWeighted += 1;
        } else if (timedOutSnapshot[q.id]) {
          delete mergedAnswers[q.id];
          qScores[q.id] = 0;
          finalTimedOutIds.push(q.id);
        } else if (answersSnapshot[q.id] === q.correcta) {
          qScores[q.id] = 50;
          rawCorrect += 1;
          totalWeighted += 0.5;
        } else {
          qScores[q.id] = 0;
        }
      }

      const effectiveScore = Math.round(totalWeighted * 10) / 10;
      const penalizedPoints = Math.round((questions.length - effectiveScore) * 10) / 10;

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
        timedOutQuestionIds: finalTimedOutIds,
      };
      setSubmitted(true);
      setIsRetryMode(false);
      onSaveAttempt(attempt);
    },
    [isLocked, lessonId, onSaveAttempt, questions]
  );

  const activeQ = runQuestions[activeIndex];
  const activeTimeLimit = getQuestionTimeLimit(activeQ);
  const isLastStep = activeIndex >= runQuestions.length - 1;
  const activeChosen = activeQ ? selected[activeQ.id] !== undefined : false;

  // Reinicia el reloj individual según el nivel/tiempo de la pregunta activa (60s estándar, 90s desafío integrador)
  useEffect(() => {
    if (quizStarted && !submitted && !isLocked && activeQ) {
      setQuestionTimeLeft(getQuestionTimeLimit(activeQ));
    }
  }, [activeIndex, quizStarted, submitted, isLocked, activeQ]);

  // Temporizador estricto por pregunta (60s): si llega a 0, tumba 1 punto y avanza automáticamente
  useEffect(() => {
    if (!quizStarted || submitted || isLocked || !activeQ) return;

    if (questionTimeLeft <= 0) {
      const nextAnswers = { ...selectedRef.current };
      delete nextAnswers[activeQ.id];
      const nextTimedOut = { ...timedOutRef.current, [activeQ.id]: true };

      setSelected(nextAnswers);
      setTimedOutIds(nextTimedOut);
      setConfirmedIds((prev) => ({ ...prev, [activeQ.id]: true }));

      if (isLastStep) {
        if (!autoSubmittedRef.current) {
          autoSubmittedRef.current = true;
          finalizeAttempt(nextAnswers, nextTimedOut);
        }
      } else {
        const nextIndex = Math.min(runQuestions.length - 1, activeIndex + 1);
        setTimeoutNotice(
          `Tiempo agotado en la pregunta ${activeIndex + 1} (-1 punto). Pasando a la siguiente...`
        );
        setActiveIndex(nextIndex);
        setQuestionTimeLeft(getQuestionTimeLimit(runQuestions[nextIndex]));
      }
      return;
    }

    const timer = window.setInterval(() => {
      setQuestionTimeLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [
    quizStarted,
    submitted,
    isLocked,
    activeQ,
    questionTimeLeft,
    isLastStep,
    activeIndex,
    runQuestions,
    finalizeAttempt,
  ]);

  const handleStartQuiz = () => {
    autoSubmittedRef.current = false;
    setActiveIndex(0);
    setConfirmedIds({});
    setTimedOutIds({});
    setTimeoutNotice(null);
    setQuestionTimeLeft(getQuestionTimeLimit(runQuestions[0]));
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
    const retryFirst = shuffledQuestions.find((q) => firstAttemptWrongIds.includes(q.id));
    autoSubmittedRef.current = false;
    setSelected(nextSelected);
    setConfirmedIds({});
    setTimedOutIds({});
    setTimeoutNotice(null);
    setActiveIndex(0);
    setQuestionTimeLeft(getQuestionTimeLimit(retryFirst));
    setIsRetryMode(true);
    setSubmitted(false);
  };

  const handleConfirmStep = () => {
    if (!activeQ || selected[activeQ.id] === undefined || submitted || isLocked) return;
    setTimeoutNotice(null);
    setConfirmedIds((prev) => ({ ...prev, [activeQ.id]: true }));
    if (isLastStep) {
      autoSubmittedRef.current = true;
      finalizeAttempt(selected, timedOutIds);
    } else {
      const nextIndex = Math.min(runQuestions.length - 1, activeIndex + 1);
      setActiveIndex(nextIndex);
      setQuestionTimeLeft(getQuestionTimeLimit(runQuestions[nextIndex]));
    }
  };

  const displayedEffectiveScore = previousAttempt
    ? previousAttempt.effectiveScore ?? previousAttempt.score
    : questions.reduce((acc, q) => (selected[q.id] === q.correcta ? acc + 1 : acc), 0);

  const displayedPct = Math.round(
    (displayedEffectiveScore / Math.max(1, questions.length)) * 100
  );
  const currentAttemptNum = previousAttempt?.attemptNumber ?? 1;
  const lostPoints = Math.max(0, Math.round((questions.length - displayedEffectiveScore) * 10) / 10);

  if (!quizStarted) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h4 className="text-base font-bold text-slate-900">
              Cuestionario evaluativo · {lessonTitle.split(':')[0]}
            </h4>
            <p className="text-xs leading-relaxed text-slate-700">
              Este cuestionario suma puntos directos al bloque de{' '}
              <strong>Quizzes (8 pts máx.)</strong> de la <strong>Pregunta 4 (20 pts)</strong>:
            </p>
          </div>
        </div>

        <ul className="space-y-1.5 rounded-lg border border-amber-200 bg-white p-3.5 text-xs text-slate-700">
          <li>
            • <strong>{questions.length} preguntas prácticas</strong> (<strong>1 punto</strong> cada acierto al primer intento; orden y opciones barajadas para tu equipo).
          </li>
          <li>
            • <strong>Límite de {SECONDS_PER_QUESTION} s por pregunta</strong>{' '}
            {questions.some((q) => getQuestionTimeLimit(q) > SECONDS_PER_QUESTION)
              ? '(y 90 s en el desafío integrador complejo):'
              : ':'}{' '}
            si el reloj de la pregunta llega a 00:00, <strong>pierdes 1 punto completo</strong> en ella y pasa automáticamente a la siguiente.
          </li>
          <li>
            • <strong>Error y único reintento (+0.5 pts máx.):</strong> cada respuesta incorrecta pierde <strong>1 punto</strong> sin revelar la solución. Solo tienes <strong>1 reintento</strong> en las preguntas falladas o sin tiempo para recuperar <strong>0.5 pts</strong> por pregunta.
          </li>
          <li>
            • <strong>Toque definitivo:</strong> confirmas una pregunta a la vez y no puedes volver atrás.
          </li>
        </ul>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] font-medium text-amber-900">
            Debatan en equipo antes de iniciar: al comenzar corre el reloj individual de la pregunta 1.
          </span>
          <button
            type="button"
            onClick={handleStartQuiz}
            className="inline-flex min-h-[44px] shrink-0 whitespace-nowrap items-center gap-2 rounded-lg bg-[#0F6CBF] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0B5699]"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            <span>Iniciar intento ({questions.length} preguntas)</span>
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
            Cuestionario · {lessonTitle.split(':')[0]}
          </h4>
          <p className="text-xs text-[#6A737B]">
            {submitted
              ? `${questions.length} preguntas · ${
                  isLocked
                    ? `Cierre definitivo (${currentAttemptNum}/2 intentos)`
                    : 'Intento 1 completado · Tienes 1 reintento (máx. 0.5 pts c/u)'
                }`
              : isRetryMode
              ? `Reintento único (2/2) · ${runQuestions.length} pregunta(s) · máx. +0.5 pts c/u`
              : `Intento 1 · 1 punto por acierto · ${activeTimeLimit}s para esta pregunta`}
          </p>
        </div>

        {!submitted ? (
          <div
            className={`inline-flex items-center gap-1.5 self-start rounded-lg border px-3 py-1.5 font-mono text-xs font-bold tabular-nums ${
              questionTimeLeft <= 15
                ? 'border-red-300 bg-red-50 text-red-700 animate-pulse'
                : 'border-blue-200 bg-blue-50 text-[#0F6CBF]'
            }`}
          >
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Pregunta: {formatTimer(questionTimeLeft)}</span>
          </div>
        ) : (
          <div className="flex flex-col items-start gap-1 sm:items-end">
            <div className="inline-flex items-center gap-2 rounded-lg border border-[#B8DAFF] bg-[#EBF4FD] px-3 py-1.5 text-xs font-bold text-[#0F6CBF] tabular-nums">
              <Award className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {previousAttempt?.gradedByTeacher && previousAttempt.teacherScore !== undefined
                  ? `Nota docente: ${previousAttempt.teacherScore}/100`
                  : `${displayedEffectiveScore} / ${questions.length} pts (${displayedPct}%)`}
              </span>
            </div>
            {lostPoints > 0 && (
              <p className="text-[11px] font-medium text-amber-800 tabular-nums">
                Puntos perdidos por fallos o tiempo agotado: -{lostPoints} pts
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

      {/* MODO ACTIVO: 1 pregunta por vez con 60s individuales */}
      {!submitted && activeQ && (
        <div className="mt-5 space-y-5">
          {timeoutNotice && (
            <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-800">
              <TimerOff className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
              <span>{timeoutNotice}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <span className="text-xs font-bold text-slate-800 tabular-nums">
              Pregunta {activeIndex + 1} de {runQuestions.length}
            </span>
            <div className="flex flex-wrap items-center gap-1.5" aria-label="Progreso secuencial">
              {runQuestions.map((rq, idx) => {
                const isTimedOut = Boolean(timedOutIds[rq.id]);
                const isConfirmed = Boolean(confirmedIds[rq.id]) || idx < activeIndex;
                const isCurrent = idx === activeIndex;
                return (
                  <span
                    key={rq.id}
                    className={`flex h-6 w-6 items-center justify-center rounded-md text-[11px] font-bold tabular-nums ${
                      isCurrent
                        ? 'bg-[#0F6CBF] text-white ring-2 ring-[#0F6CBF]/25'
                        : isTimedOut
                        ? 'border border-red-300 bg-red-100 text-red-700'
                        : isConfirmed
                        ? 'border border-emerald-300 bg-emerald-100 text-emerald-800'
                        : 'border border-slate-200 bg-white text-slate-400'
                    }`}
                  >
                    {isTimedOut ? (
                      '0'
                    ) : isConfirmed ? (
                      <Check className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      idx + 1
                    )}
                  </span>
                );
              })}
            </div>
          </div>

          <fieldset className="space-y-3">
            {activeQ.nivel === 'integrador' && (
              <p className="text-xs font-semibold text-amber-800">
                Desafío integrador · Nivel avanzado · {activeTimeLimit}s de análisis
              </p>
            )}
            {activeQ.nivel === 'analisis' && (
              <p className="text-xs font-semibold text-[#0F6CBF]">
                Análisis crítico · Razonamiento aplicado
              </p>
            )}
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
              Tienes {questionTimeLeft}s en esta pregunta. Si vence el reloj pierdes 1 pt automáticamente.
            </span>
            <button
              type="button"
              disabled={!activeChosen}
              onClick={handleConfirmStep}
              className="inline-flex min-h-[44px] shrink-0 whitespace-nowrap items-center gap-2 rounded-lg bg-[#0F6CBF] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0B5699] disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              <span>
                {isLastStep
                  ? isRetryMode
                    ? 'Confirmar y finalizar reintento'
                    : 'Confirmar y finalizar intento'
                  : 'Confirmar y siguiente'}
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
                <strong>Soluciones ocultas hasta el reintento:</strong> tienes{' '}
                <strong>{firstAttemptWrongIds.length} pregunta(s)</strong> fallada(s) o vencida(s) por tiempo (-1 pt c/u). Puedes recuperar hasta{' '}
                <strong>0.5 pts</strong> por cada una en tu único reintento.
              </p>
            </div>
          )}

          {isLocked ? (
            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3.5 text-xs text-emerald-950">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                  <div>
                    <p className="font-bold">
                      Cuestionario resuelto y cerrado ({currentAttemptNum}/2 intentos
                      {previousAttempt?.fecha ? ` · ${previousAttempt.fecha}` : ''})
                    </p>
                    <p className="mt-0.5 text-emerald-900">
                      Tu calificación ya está registrada para el cálculo de la Pregunta 4. Solo el
                      profesor puede reiniciar este intento.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDetails((prev) => !prev)}
                  className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-emerald-900 transition hover:bg-emerald-100 whitespace-nowrap"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{showDetails ? 'Ocultar detalles' : 'Ver detalle y retroalimentación'}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${showDetails ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              </div>

              {showDetails && (
                <div className="space-y-5 border-t border-slate-200 pt-4">
                  {shuffledQuestions.map((q, idx) => {
                    const userAnswer = selected[q.id];
                    const qPct = previousAttempt?.questionScores?.[q.id];
                    const wasTimedOut =
                      Boolean(timedOutIds[q.id]) ||
                      Boolean(previousAttempt?.timedOutQuestionIds?.includes(q.id));
                    const isCorrectNow = qPct !== undefined ? qPct > 0 : userAnswer === q.correcta;

                    return (
                      <fieldset
                        key={q.id}
                        className="space-y-2.5 border-b border-slate-100 pb-4 last:border-b-0 last:pb-0"
                      >
                        <legend className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                          <span>
                            {idx + 1}. {q.pregunta}
                          </span>
                          {qPct === 100 && (
                            <span className="rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                              +1.0 pt
                            </span>
                          )}
                          {qPct === 50 && (
                            <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                              +0.5 pts (reintento)
                            </span>
                          )}
                          {qPct === 0 && (
                            <span className="rounded bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-800">
                              {wasTimedOut
                                ? '0 pts · Tiempo agotado (-1 pt)'
                                : '0 pts · Incorrecta (-1 pt)'}
                            </span>
                          )}
                        </legend>

                        <div className="space-y-2">
                          {q.displayOptions.map((op) => {
                            const isChosen = userAnswer === op.origIndex;
                            const isRightOption = q.correcta === op.origIndex;

                            let optionStyle = 'border-slate-200 bg-white text-slate-500';
                            if (isRightOption) {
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
                                        : isRightOption
                                        ? 'bg-emerald-500'
                                        : 'bg-slate-300'
                                    }`}
                                  />
                                  <span>{op.text}</span>
                                </span>
                                {isRightOption && (
                                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                                )}
                                {isChosen && !isRightOption && (
                                  <XCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                                )}
                              </div>
                            );
                          })}
                        </div>

                        <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                          <strong className="text-slate-800">Retroalimentación:</strong> {q.explicacion}
                        </p>
                      </fieldset>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="mt-5 space-y-5">
                {shuffledQuestions.map((q, idx) => {
                  const userAnswer = selected[q.id];
                  const qPct = previousAttempt?.questionScores?.[q.id];
                  const wasTimedOut =
                    Boolean(timedOutIds[q.id]) ||
                    Boolean(previousAttempt?.timedOutQuestionIds?.includes(q.id));
                  const isCorrectNow = qPct !== undefined ? qPct > 0 : userAnswer === q.correcta;
                  const showSolution = qPct === 100;

                  return (
                    <fieldset
                      key={q.id}
                      className="space-y-2.5 border-b border-slate-100 pb-4 last:border-b-0 last:pb-0"
                    >
                      <legend className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                        <span>
                          {idx + 1}. {q.pregunta}
                        </span>
                        {qPct === 100 && (
                          <span className="rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                            +1.0 pt
                          </span>
                        )}
                        {qPct === 0 && (
                          <span className="rounded bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-800">
                            {wasTimedOut
                              ? '0 pts · Tiempo agotado (-1 pt)'
                              : '0 pts · Incorrecta (-1 pt)'}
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
                          {wasTimedOut || userAnswer === undefined
                            ? `Tiempo de ${getQuestionTimeLimit(q)}s agotado antes de confirmar esta pregunta (-1 pt).`
                            : 'Respuesta incorrecta en el 1.er intento (-1 pt).'}{' '}
                          Usa tu reintento para recuperar 0.5 pts.
                        </p>
                      )}
                    </fieldset>
                  );
                })}
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                {firstAttemptWrongIds.length > 0 && currentAttemptNum === 1 ? (
                  <button
                    type="button"
                    onClick={handleStartRetry}
                    className="inline-flex min-h-[44px] shrink-0 whitespace-nowrap items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>
                      Reintentar {firstAttemptWrongIds.length} pregunta(s) (recupera máx. +0.5 pts c/u)
                    </span>
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700">
                    <Lock className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                    <span>
                      Cuestionario cerrado ({currentAttemptNum}/2 intentos). Solo el profesor puede reiniciar este intento.
                    </span>
                  </div>
                )}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
};
