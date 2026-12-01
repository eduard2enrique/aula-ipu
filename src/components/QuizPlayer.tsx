import React, { useState } from 'react';
import { CheckCircle2, XCircle, RotateCcw, Award } from 'lucide-react';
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
  const [selected, setSelected] = useState<Record<string, number>>(
    previousAttempt?.answers || {}
  );
  const [submitted, setSubmitted] = useState<boolean>(!!previousAttempt);

  const allAnswered = questions.every((q) => selected[q.id] !== undefined);
  const score = questions.reduce(
    (acc, q) => (selected[q.id] === q.correcta ? acc + 1 : acc),
    0
  );
  const percentage = Math.round((score / questions.length) * 100);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!allAnswered) return;
    setSubmitted(true);
    onSaveAttempt({
      lessonId,
      score,
      total: questions.length,
      fecha: new Date().toLocaleDateString('es-ES', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }),
      answers: selected,
    });
  };

  const handleReset = () => {
    setSelected({});
    setSubmitted(false);
  };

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
            {questions.length} preguntas de opción múltiple · Calificación automática sobre 100 pts
          </p>
        </div>
        {submitted && (
          <div className="flex flex-col items-start gap-1 sm:items-end">
            <div className="inline-flex items-center gap-2 rounded-lg border border-[#B8DAFF] bg-[#EBF4FD] px-3 py-1.5 text-xs font-semibold text-[#0F6CBF] tabular-nums">
              <Award className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {previousAttempt?.gradedByTeacher && previousAttempt.teacherScore !== undefined
                  ? `Nota docente: ${previousAttempt.teacherScore}/100 (auto: ${percentage}/100)`
                  : `Nota: ${percentage}/100 (${score}/${questions.length})`}
              </span>
            </div>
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
          return (
            <fieldset key={q.id} className="space-y-2.5">
              <legend className="text-sm font-semibold text-slate-900">
                {idx + 1}. {q.pregunta}
              </legend>
              <div className="space-y-2">
                {q.opciones.map((op, opIdx) => {
                  const isChosen = userAnswer === opIdx;
                  const isRightOption = q.correcta === opIdx;

                  let optionStyle =
                    'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100';
                  if (submitted) {
                    if (isRightOption) {
                      optionStyle = 'border-emerald-300 bg-emerald-50 text-emerald-900 font-medium';
                    } else if (isChosen && !isRightOption) {
                      optionStyle = 'border-red-300 bg-red-50 text-red-900';
                    } else {
                      optionStyle = 'border-slate-200 bg-white text-slate-500';
                    }
                  } else if (isChosen) {
                    optionStyle = 'border-[#0F6CBF] bg-[#EBF4FD] text-[#0F6CBF] font-medium';
                  }

                  return (
                    <label
                      key={opIdx}
                      className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm transition ${optionStyle}`}
                    >
                      <span className="flex items-center gap-3">
                        <input
                          type="radio"
                          name={q.id}
                          checked={isChosen}
                          disabled={submitted}
                          onChange={() =>
                            setSelected((prev) => ({ ...prev, [q.id]: opIdx }))
                          }
                          className="h-4 w-4 accent-[#0F6CBF]"
                        />
                        <span>{op}</span>
                      </span>
                      {submitted && isRightOption && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                      )}
                      {submitted && isChosen && !isRightOption && (
                        <XCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                      )}
                    </label>
                  );
                })}
              </div>
              {submitted && (
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  <strong className="text-slate-800">Retroalimentación:</strong> {q.explicacion}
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
            Enviar cuestionario y calificar
          </button>
        ) : (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reintentar cuestionario
          </button>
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
