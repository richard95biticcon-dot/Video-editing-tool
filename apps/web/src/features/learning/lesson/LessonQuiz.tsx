import { useId, useRef, useState, type FormEvent } from 'react';
import { Check, CircleCheck, CircleX, RotateCcw, X } from 'lucide-react';
import { type QuizQuestionResult, type QuizQuestionView, type QuizResult, quizPassMark } from '@guild/shared/learning';
import { errorMessage } from '@/lib/api.ts';
import { cn } from '@/lib/cn.ts';
import { Alert, Badge, Button } from '@/ui';
import { useSubmitQuiz } from '../api.ts';

const OPTION_LETTERS = 'ABCDEFGHIJ';

interface QuestionProps {
  index: number;
  total: number;
  question: QuizQuestionView;
  selected: number | null;
  result: QuizQuestionResult | null;
  onSelect: (option: number) => void;
}

function Question({ index, total, question, selected, result, onSelect }: QuestionProps) {
  const name = useId();
  const explanationId = useId();
  return (
    <fieldset className="min-w-0" aria-describedby={result ? explanationId : undefined}>
      <legend className="mb-3 w-full">
        <span className="flex items-center gap-2 text-eyebrow text-faint">
          Question {index + 1} of {total}
          {result ? (
            <Badge tone={result.correct ? 'success' : 'danger'} size="sm" icon={result.correct ? Check : X}>
              {result.correct ? 'Correct' : 'Not quite'}
            </Badge>
          ) : null}
        </span>
        <span className="mt-1.5 block text-[1.0625rem] leading-snug font-semibold text-fg">{question.question}</span>
      </legend>
      <div className="grid grid-cols-1 gap-2">
        {question.options.map((option, optionIndex) => {
          const chosen = selected === optionIndex;
          const isAnswer = result?.answer === optionIndex;
          const wrongChoice = result !== null && chosen && !isAnswer;
          return (
            <label
              key={optionIndex}
              className={cn(
                'flex min-h-12 items-start gap-3 rounded-lg border px-3.5 py-3 text-[0.9375rem] leading-snug transition-colors duration-(--duration-fast)',
                'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring',
                result === null && 'cursor-pointer',
                result === null && (chosen ? 'border-brand bg-brand-soft text-fg' : 'border-line-strong bg-surface text-fg hover:border-fg/40 hover:bg-wash'),
                result !== null && isAnswer && 'border-success bg-success-soft text-fg',
                wrongChoice && 'border-danger bg-danger-soft text-fg',
                result !== null && !isAnswer && !wrongChoice && 'border-line bg-surface text-muted',
              )}
            >
              <input
                type="radio"
                name={name}
                value={optionIndex}
                checked={chosen}
                disabled={result !== null}
                onChange={() => onSelect(optionIndex)}
                className="mt-0.5 size-[1.125rem] shrink-0 accent-(--brand)"
              />
              <span className="min-w-0 flex-1">
                <span className="mr-1.5 font-semibold text-muted" aria-hidden="true">
                  {OPTION_LETTERS[optionIndex]}.
                </span>
                {option}
                {result !== null && isAnswer ? <span className="sr-only"> (correct answer)</span> : null}
                {wrongChoice ? <span className="sr-only"> (your answer)</span> : null}
              </span>
              {result !== null && isAnswer ? <CircleCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden="true" /> : null}
              {wrongChoice ? <CircleX className="mt-0.5 size-5 shrink-0 text-danger" aria-hidden="true" /> : null}
            </label>
          );
        })}
      </div>
      {result ? (
        <p id={explanationId} className="mt-3 rounded-lg bg-sunken px-3.5 py-3 text-[0.9375rem] leading-relaxed text-fg">
          <span className="font-semibold">Why: </span>
          {result.explanation}
        </p>
      ) : null}
    </fieldset>
  );
}

export interface LessonQuizProps {
  lessonId: string;
  trackId: string;
  questions: QuizQuestionView[];
  /** The member's latest graded attempt, shown as the starting state. */
  lastResult: QuizResult | null;
}

/**
 * The three-question check at the end of a lesson. Answers are graded on the server; the response says which
 * were right and why, and the best score is kept. Passing takes two of three.
 */
export function LessonQuiz({ lessonId, trackId, questions, lastResult }: LessonQuizProps) {
  const submit = useSubmitQuiz();
  const [result, setResult] = useState<QuizResult | null>(lastResult);
  const [answers, setAnswers] = useState<(number | null)[]>(() => lastResult?.questions.map((question) => question.selected) ?? questions.map(() => null));
  const summary = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLDivElement>(null);

  const total = questions.length;
  const passMark = quizPassMark(total);
  const answered = answers.filter((answer) => answer !== null).length;
  const complete = answered === total;

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!complete || submit.isPending) return;
    submit.mutate(
      { lessonId, trackId, answers: answers.map((answer) => answer ?? 0) },
      {
        onSuccess: (graded) => {
          setResult(graded);
          // Move focus to the verdict so it is read out and the explanations follow in order.
          requestAnimationFrame(() => summary.current?.focus());
        },
      },
    );
  };

  const retry = () => {
    setResult(null);
    setAnswers(questions.map(() => null));
    submit.reset();
    requestAnimationFrame(() => first.current?.querySelector<HTMLInputElement>('input')?.focus());
  };

  return (
    <form onSubmit={onSubmit} noValidate>
      {result ? (
        <div
          ref={summary}
          tabIndex={-1}
          role="status"
          className={cn(
            'mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border px-4 py-3.5 outline-none',
            result.passed ? 'border-success/40 bg-success-soft' : 'border-warning/40 bg-warning-soft',
          )}
        >
          <span
            aria-hidden="true"
            className={cn('grid size-10 shrink-0 place-items-center rounded-full', result.passed ? 'bg-success text-on-success' : 'bg-warning text-on-warning')}
          >
            {result.passed ? <Check className="size-5" /> : <RotateCcw className="size-5" />}
          </span>
          <div className="min-w-0 flex-1 basis-48">
            <p className="text-subheading text-fg">
              {result.passed ? 'Passed' : 'Not yet'}: {result.score} of {result.total} correct
            </p>
            <p className="text-caption text-muted">
              {result.passed
                ? result.score === result.total
                  ? 'A clean sweep. The explanations below are still worth a read.'
                  : 'You passed. Read the explanation for the one you missed.'
                : `You need ${passMark} of ${total}. Read the explanations, then try again.`}
              {result.attempts > 1 ? ` Best score so far: ${result.bestScore} of ${result.total}.` : ''}
            </p>
          </div>
        </div>
      ) : null}

      <div ref={first} className="grid grid-cols-1 gap-8">
        {questions.map((question, index) => (
          <Question
            key={index}
            index={index}
            total={total}
            question={question}
            selected={answers[index] ?? null}
            result={result?.questions[index] ?? null}
            onSelect={(option) => setAnswers((current) => current.map((answer, position) => (position === index ? option : answer)))}
          />
        ))}
      </div>

      {submit.isError ? (
        <Alert tone="danger" className="mt-6" title="Your answers were not checked">
          {errorMessage(submit.error)}
        </Alert>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        {result ? (
          <Button type="button" variant="secondary" icon={RotateCcw} onClick={retry}>
            Try again
          </Button>
        ) : (
          <>
            <Button type="submit" loading={submit.isPending} disabled={!complete}>
              Check answers
            </Button>
            <p className="text-caption text-muted" aria-live="polite">
              {complete ? `Pass mark: ${passMark} of ${total}.` : `${answered} of ${total} answered`}
            </p>
          </>
        )}
      </div>
    </form>
  );
}
