import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  RotateCcw,
  Award,
  Lock,
  ShieldAlert,
  Play,
} from 'lucide-react';
import type { QuizAttempt, QuizQuestion } from '../types/moodle';

interface QuizPlayerProps {
  lessonId: string;
  lessonTitle: string;
  questions: QuizQuestion[];
  previousAttempt?: QuizAttempt;
  onSaveAttempt: (attempt: QuizAttempt) => void;
}

export const QuizPlayer: React.FC<QuizPlayerProps> = ({
  lessonId,
  lessonTitle,
  questions,
  previousAttempt,
  onSaveAttempt,
}) => {
  const [quizStarted, setQuizStarted] = useState<boolean>(!!previousAttempt);
  const [selected, setSelected] = useState<Record<string, number>>(
    previousAttempt?.answers || {}
  );
  const [submitted, setSubmitted] = useState<boolean>(!!previousAttempt);
  const [isRetryMode, setIsRetryMode] = useState<boolean>(false);

  useEffect(() => {
    if (previousAttempt) {
      setQuizStarted(true);
      setSelected(previousAttempt.answers || {});
      setSubmitted(true);
      setIsRetryMode(false);
    } else {
      setQuizStarted(false);
      setSelected({});
      setSubmitted(false);
      setIsRetryMode(false);
    }
  }, [previousAttempt, lessonId]);

  const firstAttemptWrongIds = previousAttempt?.firstAttemptWrongIds || [];
  const prevEffective =
    previousAttempt?.effectiveScore ?? previousAttempt?.score ?? 0;
  const isLocked =
    !!previousAttempt &&
    (previousAttempt.locked === true ||
      (previousAttempt.attemptNumber ?? 1) >= 2 ||
      prevEffective >= questions.length);

  const allAnswered = questions.every((q) => selected[q.id] !== undefined);

  const displayedEffectiveScore = previousAttempt
    ? previousAttempt.effectiveScore ?? previousAttempt.score
    : questions.reduce((acc, q) => (selected[q.id] === q.correcta ? acc + 1 : acc), 0);

  const displayedPct = Math.round(
    (displayedEffectiveScore / Math.max(1, questions.length)) * 100
  );
  const displayedPenalty = previousAttempt?.penalizedPoints ?? 0;
  const currentAttemptNum = previousAttempt?.attemptNumber ?? 1;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!allAnswered || isLocked) return;

    const fecha = new Date().toLocaleDateString('es-ES', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });

    if (!isRetryMode || !previousAttempt) {
      // Intento 1: acierto = 1.0 pt (100), error = 0 pts (pierde 1 pt completo)
      const qScores: Record<string, number> = {};
      const wrongIds: string[] = [];
      for (const q of questions) {
        if (selected[q.id] === q.correcta) {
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
        answers: selected,
        questionScores: qScores,
        firstAttemptWrongIds: wrongIds,
      };
      setSubmitted(true);
      setIsRetryMode(false);
      onSaveAttempt(attempt);
      return;
    }

    // Intento 2 (último): preguntas acertadas en 1.er intento siguen en 100 (1.0 pt).
    // Preguntas falladas en 1.er intento que acierte ahora valen 50 (0.5 pts, penalización -0.5).
    const qScores: Record<string, number> = {};
    const mergedAnswers: Record<string, number> = { ...selected };
    let rawCorrect = 0;
    let totalWeighted = 0;

    for (const q of questions) {
      const wasWrongInFirst = firstAttemptWrongIds.includes(q.id);
      if (!wasWrongInFirst) {
        mergedAnswers[q.id] = previousAttempt.answers[q.id] ?? q.correcta;
        qScores[q.id] = 100;
        rawCorrect += 1;
        totalWeighted += 1;
      } else if (selected[q.id] === q.correcta) {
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
      ...previousAttempt,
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
      firstAttemptWrongIds,
    };
    setSubmitted(true);
    setIsRetryMode(false);
    onSaveAttempt(attempt);
  };

  const handleStartRetry = () => {
    if (!previousAttempt || isLocked || firstAttemptWrongIds.length === 0) return;
    const nextSelected: Record<string, number> = {};
    for (const q of questions) {
      if (!firstAttemptWrongIds.includes(q.id)) {
        nextSelected[q.id] = previousAttempt.answers[q.id];
      }
    }
    setSelected(nextSelected);
    setIsRetryMode(true);
    setSubmitted(false);
  };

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
              Este cuestionario forma parte oficial de los <strong>20 puntos de la Pregunta 4</strong>{' '}
              (<strong>1.6 pts</strong> de nota por cada quiz en los 5 módulos) y cuenta con{' '}
              <strong>blindaje anti-curiosear estilo Moodle</strong>:
            </p>
          </div>
        </div>

        <ul className="space-y-1.5 rounded-lg border border-amber-200 bg-white p-3.5 text-xs text-slate-700">
          <li>
            • <strong>{questions.length} preguntas</strong> de análisis (1 punto base c/u).
          </li>
          <li>
            • <strong>1.er intento:</strong> cada respuesta incorrecta pierde <strong>1 punto completo</strong> en la calificación inicial.
          </li>
          <li>
            • <strong>Único reintento permitido:</strong> si fallas alguna pregunta, solo puedes reintentar las preguntas falladas recuperando <strong>0.5 pts</strong> por cada corrección acertada (<strong>penalización fija de -0.5 pts</strong>).
          </li>
          <li>
            • <strong>Cierre definitivo:</strong> al terminar o usar tu único reintento, la nota queda bloqueada. <strong>Únicamente el profesor titular puede reiniciar el avance de un equipo.</strong>
          </li>
        </ul>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] font-medium text-amber-900">
            Asegúrate de haber leído la clase completa antes de abrir las preguntas.
          </span>
          <button
            type="button"
            onClick={() => setQuizStarted(true)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0F6CBF] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0B5699]"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            <span>Aceptar reglas e iniciar cuestionario</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
    >
      <div className="flex flex-col gap-2 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h4 className="text-base font-bold text-[#1D2125]">
            Cuestionario de evaluación · {lessonTitle.split(':')[0]}
          </h4>
          <p className="text-xs text-[#6A737B]">
            {questions.length} preguntas ·{' '}
            {isRetryMode
              ? 'Último reintento (acertadas previas bloqueadas; corregidas valen 0.5 pts)'
              : 'Intento 1 (1 pt/pregunta · máx. 1 reintento con penalización -0.5 pts)'}
          </p>
        </div>
        {submitted && (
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

      <div className="mt-5 space-y-6">
        {questions.map((q, idx) => {
          const userAnswer = selected[q.id];
          const wasCorrectFirst =
            isRetryMode && previousAttempt && !firstAttemptWrongIds.includes(q.id);
          const qPct = previousAttempt?.questionScores?.[q.id];

          return (
            <fieldset key={q.id} className="space-y-2.5">
              <legend className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                <span>
                  {idx + 1}. {q.pregunta}
                </span>
                {wasCorrectFirst && (
                  <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    Acertada en 1.er intento · Bloqueada (1.0 pt)
                  </span>
                )}
                {submitted && qPct === 50 && (
                  <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                    Corregida en reintento (0.5 / 1.0 pt)
                  </span>
                )}
              </legend>
              <div className="space-y-2">
                {q.opciones.map((op, opIdx) => {
                  const isChosen = userAnswer === opIdx;
                  const isRightOption = q.correcta === opIdx;

                  let optionStyle =
                    'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100';
                  if (submitted) {
                    if (isRightOption && (isLocked || isChosen)) {
                      optionStyle = 'border-emerald-300 bg-emerald-50 text-emerald-900 font-medium';
                    } else if (isChosen && !isRightOption) {
                      optionStyle = 'border-red-300 bg-red-50 text-red-900';
                    } else {
                      optionStyle = 'border-slate-200 bg-white text-slate-500';
                    }
                  } else if (wasCorrectFirst && isChosen) {
                    optionStyle = 'border-emerald-300 bg-emerald-50 text-emerald-900 font-medium';
                  } else if (isChosen) {
                    optionStyle = 'border-[#0F6CBF] bg-[#EBF4FD] text-[#0F6CBF] font-medium';
                  }

                  return (
                    <label
                      key={opIdx}
                      className={`flex min-h-[44px] items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm transition ${
                        submitted || wasCorrectFirst ? 'cursor-default' : 'cursor-pointer'
                      } ${optionStyle}`}
                    >
                      <span className="flex items-center gap-3">
                        <input
                          type="radio"
                          name={q.id}
                          checked={isChosen}
                          disabled={submitted || wasCorrectFirst}
                          onChange={() =>
                            setSelected((prev) => ({ ...prev, [q.id]: opIdx }))
                          }
                          className="h-4 w-4 accent-[#0F6CBF]"
                        />
                        <span>{op}</span>
                      </span>
                      {submitted && isRightOption && (isLocked || isChosen) && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                      )}
                      {submitted && isChosen && !isRightOption && (
                        <XCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                      )}
                    </label>
                  );
                })}
              </div>
              {submitted && (isLocked || qPct === 100) && (
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  <strong className="text-slate-800">Retroalimentación:</strong> {q.explicacion}
                </p>
              )}
              {submitted && !isLocked && qPct === 0 && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">
                  Pregunta fallada en el 1.er intento (-1 pt). Tienes 1 único reintento para recuperarla por 0.5 pts antes del cierre definitivo.
                </p>
              )}
            </fieldset>
          );
        })}
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
        {!submitted ? (
          <button
            type="submit"
            disabled={!allAnswered}
            className="min-h-[44px] rounded-lg bg-[#0F6CBF] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0B5699] disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            {isRetryMode
              ? 'Enviar último reintento (cierre definitivo)'
              : 'Enviar intento 1 y calificar'}
          </button>
        ) : !isLocked && firstAttemptWrongIds.length > 0 && currentAttemptNum === 1 ? (
          <button
            type="button"
            onClick={handleStartRetry}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>
              Reintentar {firstAttemptWrongIds.length} pregunta(s) fallada(s) (-0.5 pts c/u)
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
        {!submitted && !allAnswered && (
          <span className="text-xs text-slate-500">
            Responde todas las preguntas para enviar tu intento.
          </span>
        )}
      </div>
    </form>
  );
};

