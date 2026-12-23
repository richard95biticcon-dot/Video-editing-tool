import { useEffect, useRef, useState, type ComponentType, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { History, Sparkles, Trash2, Wrench } from 'lucide-react';
import { useParams, useSearchParams } from 'react-router-dom';
import type { Me, Page } from '@guild/shared';
import {
  type AiToolId,
  type AiToolRun,
  type AiToolRunResult,
  type ToolStreamEvent,
  AI_TOOLS_TIER,
  AI_TOOL_SCHEMAS,
  COPY_FORMATS,
  HOOK_PLATFORMS,
  HOOK_TONES,
  PLAN_TIMEFRAMES,
  aiTool,
  isAiToolId,
} from '@guild/shared/ai';
import { ApiError, api, errorMessage, fieldErrors, isApiError } from '@/lib/api.ts';
import { useAuth, useMe } from '@/lib/auth.tsx';
import { useCatalog } from '@/lib/config.ts';
import { useDocumentTitle } from '@/lib/title.ts';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  Input,
  PageHeader,
  RelativeTime,
  SegmentedControl,
  Select,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  Spinner,
  Textarea,
  UpgradePrompt,
  cn,
  preloadMarkdown,
  useToast,
} from '@/ui';
import { aiKeys, balanceAfterFailure, refreshAiAccount, useAiStatus, useLessonOptions, useToolRuns } from '../api.ts';
import { AiNotice, standingProblem } from '../components/AiNotice.tsx';
import { CreditMeter } from '../components/CreditMeter.tsx';
import { ToolResult } from '../components/ToolResult.tsx';
import { TOOL_ICONS, TOOL_RESULT_HINTS } from '../components/toolMeta.ts';
import { unit } from '../components/format.ts';

type Values = Record<string, string>;
type Errors = Record<string, string>;

interface FormProps {
  values: Values;
  errors: Errors;
  set: (name: string, value: string) => void;
  disabled: boolean;
}

const titleCase = (value: string): string => value.charAt(0).toUpperCase() + value.slice(1);

function OfferGraderFields({ values, errors, set, disabled }: FormProps) {
  return (
    <>
      <Field label="Your offer" required error={errors.offer} hint="What the buyer gets, for how much effort, and any guarantee. Paste it as a customer would read it.">
        <Textarea rows={7} value={values.offer ?? ''} onChange={(event) => set('offer', event.target.value)} disabled={disabled} maxLength={4000} />
      </Field>
      <Field label="Who it is for" optional error={errors.audience}>
        <Input value={values.audience ?? ''} onChange={(event) => set('audience', event.target.value)} disabled={disabled} maxLength={400} />
      </Field>
      <Field label="Price" optional error={errors.price} hint="Leave it empty and price is not assessed.">
        <Input value={values.price ?? ''} onChange={(event) => set('price', event.target.value)} disabled={disabled} maxLength={120} />
      </Field>
    </>
  );
}

function HookLabFields({ values, errors, set, disabled }: FormProps) {
  return (
    <>
      <Field label="What is the piece about?" required error={errors.topic} hint="The point you are making, not just the subject.">
        <Textarea rows={4} value={values.topic ?? ''} onChange={(event) => set('topic', event.target.value)} disabled={disabled} maxLength={600} />
      </Field>
      <Field label="Audience" optional error={errors.audience}>
        <Input value={values.audience ?? ''} onChange={(event) => set('audience', event.target.value)} disabled={disabled} maxLength={400} />
      </Field>
      <Field label="Where will it be published?" required error={errors.platform}>
        <Select
          value={values.platform ?? ''}
          onChange={(event) => set('platform', event.target.value)}
          disabled={disabled}
          placeholder="Choose a platform"
          options={HOOK_PLATFORMS.map((platform) => ({ value: platform.id, label: platform.label }))}
        />
      </Field>
      <Field label="Tone" error={errors.tone}>
        <Select value={values.tone ?? 'plain'} onChange={(event) => set('tone', event.target.value)} disabled={disabled} options={HOOK_TONES.map((tone) => ({ value: tone, label: titleCase(tone) }))} />
      </Field>
    </>
  );
}

function CopyCritiqueFields({ values, errors, set, disabled }: FormProps) {
  return (
    <>
      <Field label="Your copy" required error={errors.copy} hint="Paste it as it will be published.">
        <Textarea rows={10} value={values.copy ?? ''} onChange={(event) => set('copy', event.target.value)} disabled={disabled} maxLength={6000} />
      </Field>
      <Field label="What kind of copy is it?" required error={errors.format}>
        <Select
          value={values.format ?? ''}
          onChange={(event) => set('format', event.target.value)}
          disabled={disabled}
          placeholder="Choose a format"
          options={COPY_FORMATS.map((format) => ({ value: format.id, label: format.label }))}
        />
      </Field>
      <Field label="What should the reader do?" optional error={errors.goal} hint="For example: book a call, start a trial, reply.">
        <Input value={values.goal ?? ''} onChange={(event) => set('goal', event.target.value)} disabled={disabled} maxLength={300} />
      </Field>
      <Field label="Reader" optional error={errors.audience}>
        <Input value={values.audience ?? ''} onChange={(event) => set('audience', event.target.value)} disabled={disabled} maxLength={400} />
      </Field>
    </>
  );
}

function ActionPlanFields({ values, errors, set, disabled }: FormProps) {
  const catalog = useCatalog();
  const trackId = values.trackId ?? '';
  const lessons = useLessonOptions(trackId);
  const tracks = (catalog.data?.tracks ?? []).filter((track) => track.lessons > 0);

  return (
    <>
      <Field label="Track" required error={catalog.isError ? errorMessage(catalog.error) : undefined}>
        <Select
          value={trackId}
          onChange={(event) => {
            set('trackId', event.target.value);
            set('lessonId', '');
          }}
          disabled={disabled || catalog.isPending}
          placeholder={catalog.isPending ? 'Loading tracks…' : 'Choose a track'}
          options={tracks.map((track) => ({ value: track.id, label: track.title }))}
        />
      </Field>
      <Field
        label="Lesson"
        required
        error={errors.lessonId ?? (lessons.isError ? errorMessage(lessons.error) : undefined)}
        hint={trackId === '' ? 'Choose a track first.' : 'Lessons marked as locked are part of a paid plan.'}
      >
        <Select
          value={values.lessonId ?? ''}
          onChange={(event) => set('lessonId', event.target.value)}
          disabled={disabled || trackId === '' || lessons.isPending}
          placeholder={trackId !== '' && lessons.isPending ? 'Loading lessons…' : 'Choose a lesson'}
          options={(lessons.data ?? []).map((lesson) => ({
            value: lesson.id,
            label: `${lesson.module}.${lesson.order} ${lesson.title}${lesson.locked ? ' (locked)' : ''}`,
            disabled: lesson.locked,
          }))}
        />
      </Field>
      <div>
        <p className="mb-1.5 text-sm font-semibold text-fg" aria-hidden="true">
          Timeframe
        </p>
        <SegmentedControl
          label="Timeframe"
          value={values.timeframe ?? 'this_week'}
          onValueChange={(value) => set('timeframe', value)}
          options={PLAN_TIMEFRAMES.map((timeframe) => ({ value: timeframe.id, label: timeframe.label }))}
          fullWidth
        />
      </div>
      <Field label="Anything to focus on?" optional error={errors.focus} hint="A product, a channel or a constraint the plan should respect.">
        <Textarea rows={3} value={values.focus ?? ''} onChange={(event) => set('focus', event.target.value)} disabled={disabled} maxLength={500} />
      </Field>
    </>
  );
}

const FORMS: Record<AiToolId, { Fields: ComponentType<FormProps>; submit: string }> = {
  'offer-grader': { Fields: OfferGraderFields, submit: 'Grade my offer' },
  'hook-lab': { Fields: HookLabFields, submit: 'Write hooks' },
  'copy-critique': { Fields: CopyCritiqueFields, submit: 'Critique my copy' },
  'lesson-action-plan': { Fields: ActionPlanFields, submit: 'Build my plan' },
};

function initialValues(toolId: AiToolId, me: Me, lesson: string): Values {
  switch (toolId) {
    case 'offer-grader':
      return { offer: me.business.offer, audience: me.business.audience, price: '' };
    case 'hook-lab':
      return { topic: '', audience: me.business.audience, platform: '', tone: 'plain' };
    case 'copy-critique':
      return { copy: '', format: '', goal: '', audience: me.business.audience };
    case 'lesson-action-plan':
      return { trackId: lesson.split('/')[0] ?? '', lessonId: lesson, timeframe: 'this_week', focus: '' };
  }
}

/** A short label for a past run, taken from what the member typed. */
function runLabel(run: AiToolRun): string {
  const text = run.toolId === 'offer-grader' ? run.input.offer : run.toolId === 'hook-lab' ? run.input.topic : run.toolId === 'copy-critique' ? run.input.copy : run.subject || run.input.lessonId;
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > 70 ? `${clean.slice(0, 69).trimEnd()}…` : clean;
}

function Tool({ toolId }: { toolId: AiToolId }) {
  const tool = aiTool(toolId);
  const Icon = TOOL_ICONS[toolId];
  const { Fields, submit: submitLabel } = FORMS[toolId];
  const me = useMe();
  const { patchUser } = useAuth();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const status = useAiStatus();
  const runs = useToolRuns(toolId);
  useDocumentTitle(tool.name);

  // The form starts from the profile as it was when the page opened; later profile edits must not wipe what was typed.
  const [values, setValues] = useState<Values>(() => initialValues(toolId, me, searchParams.get('lesson') ?? ''));
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState<unknown>(undefined);
  const [running, setRunning] = useState(false);
  const [shown, setShown] = useState<AiToolRun | null>(null);
  const controller = useRef<AbortController | null>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    preloadMarkdown();
    // Leaving the page cancels a request that is still running.
    return () => controller.current?.abort();
  }, []);

  const set = (name: string, value: string): void => {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => {
      if (!(name in current)) return current;
      const { [name]: _removed, ...rest } = current;
      return rest;
    });
  };

  const blocked = standingProblem(status.data, me.aiCredits) !== null;

  const run = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (running) return;
    const { trackId: _trackId, ...input } = values;
    const parsed = AI_TOOL_SCHEMAS[toolId].input.safeParse(input);
    if (!parsed.success) {
      const found: Errors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join('.');
        if (key && !(key in found)) found[key] = issue.message;
      }
      setErrors(found);
      return;
    }
    setErrors({});
    setFailure(undefined);
    setRunning(true);
    const abort = new AbortController();
    controller.current = abort;
    try {
      // The answer is a stream that stays open while the model works; the result is its last event.
      let result: AiToolRunResult | null = null;
      const events = api.stream<ToolStreamEvent['data']>(`/ai/tools/${toolId}/run`, { body: parsed.data, signal: abort.signal });
      for await (const event of events as AsyncGenerator<ToolStreamEvent>) {
        if (event.event === 'done') result = event.data;
      }
      if (!result) throw new ApiError('network', 'The connection dropped before the result was ready. Please run it again.');
      setShown(result.run);
      if (result.connection === 'platform') patchUser({ aiCredits: result.credits.balance });
      queryClient.setQueryData<Page<AiToolRun>>(aiKeys.toolRuns(toolId), (current) => (current ? { ...current, items: [result.run, ...current.items].slice(0, 10) } : current));
      refreshAiAccount(queryClient);
      requestAnimationFrame(() => resultHeading.current?.focus());
    } catch (error) {
      if (abort.signal.aborted) return;
      const fields = fieldErrors(error);
      if (isApiError(error, 'bad_request') && Object.keys(fields).length > 0) setErrors(fields);
      else setFailure(error);
      // A failed run may still have cost credits: show what is left at once, then bring the rest up to date.
      const balance = balanceAfterFailure(error);
      if (balance !== null) patchUser({ aiCredits: balance });
      refreshAiAccount(queryClient);
    } finally {
      if (controller.current === abort) controller.current = null;
      setRunning(false);
    }
  };

  const cancel = (): void => {
    controller.current?.abort();
    setRunning(false);
  };

  const remove = async (id: string): Promise<void> => {
    try {
      await api.delete(`/ai/tools/runs/${id}`);
      if (shown?.id === id) setShown(null);
      queryClient.setQueryData<Page<AiToolRun>>(aiKeys.toolRuns(toolId), (current) => (current ? { ...current, items: current.items.filter((item) => item.id !== id) } : current));
      toast.success('Result deleted');
    } catch (error) {
      toast.error('Could not delete the result', errorMessage(error));
    }
  };

  const locked = status.data !== undefined && !status.data.toolsAccess;

  return (
    <>
      <PageHeader back={{ to: '/tools', label: 'All tools' }} eyebrow="AI tool" title={tool.name} description={tool.description} actions={<CreditMeter />} />

      {status.isPending ? (
        <SkeletonGroup label="Loading the tool" className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
          <Skeleton className="h-96 rounded-xl" />
          <SkeletonText lines={6} />
        </SkeletonGroup>
      ) : status.isError ? (
        <ErrorState error={status.error} onRetry={() => void status.refetch()} />
      ) : locked ? (
        <div className="flex flex-col gap-4">
          <UpgradePrompt tier={AI_TOOLS_TIER} feature={tool.name} />
          <p className="text-center text-[0.9375rem] text-muted">
            Have an Anthropic API key?{' '}
            <Button to="/settings/ai" variant="link">
              Connect it
            </Button>{' '}
            and the tools work on any plan.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-8 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-6">
            <Card as="section" aria-label={`${tool.name} input`}>
              <form onSubmit={(event) => void run(event)} className="flex flex-col gap-5" noValidate>
                <Fields values={values} errors={errors} set={set} disabled={running} />
                <AiNotice status={status.data} />
                <div className="flex flex-wrap items-center gap-3">
                  <Button type="submit" icon={Sparkles} loading={running} disabled={blocked}>
                    {running ? 'Working…' : submitLabel}
                  </Button>
                  {running ? (
                    <Button variant="ghost" onClick={cancel}>
                      Cancel
                    </Button>
                  ) : null}
                </div>
                <p className="text-caption text-muted">
                  {status.data.connection === 'own'
                    ? 'Runs on your own API key. No credits are used.'
                    : 'Uses AI credits: the exact cost depends on the length of your text and of the result, and is shown in your credit history.'}
                </p>
              </form>
            </Card>

            <section aria-labelledby="tool-history">
              <h2 id="tool-history" className="flex items-center gap-2 text-subheading text-fg">
                <History className="size-4 text-muted" aria-hidden="true" />
                Earlier results
              </h2>
              {runs.isPending ? (
                <SkeletonGroup label="Loading earlier results" className="mt-3 flex flex-col gap-2">
                  <Skeleton className="h-12 rounded-lg" />
                  <Skeleton className="h-12 rounded-lg" />
                </SkeletonGroup>
              ) : runs.isError ? (
                <ErrorState size="sm" error={runs.error} onRetry={() => void runs.refetch()} />
              ) : runs.data.items.length === 0 ? (
                <p className="mt-2 text-[0.9375rem] text-muted">Nothing yet. Your results are kept here so you can come back to them.</p>
              ) : (
                <ul className="mt-3 flex flex-col gap-1.5">
                  {runs.data.items.map((item) => (
                    <li key={item.id} className={cn('flex items-center gap-1 rounded-lg border pr-1', shown?.id === item.id ? 'border-brand bg-brand-soft/50' : 'border-line bg-surface')}>
                      <button
                        type="button"
                        onClick={() => {
                          setShown(item);
                          setFailure(undefined);
                        }}
                        aria-current={shown?.id === item.id ? 'true' : undefined}
                        className="flex min-h-11 min-w-0 flex-1 flex-col items-start rounded-lg px-3 py-2 text-left"
                      >
                        <span className="w-full truncate text-sm font-medium text-fg">{runLabel(item)}</span>
                        <span className="flex items-center gap-2 text-caption text-muted">
                          <RelativeTime date={item.createdAt} />
                          {item.credits > 0 ? (
                            <span className="tabular-nums">
                              {item.credits} {unit(item.credits, 'credit')}
                            </span>
                          ) : null}
                          {item.demo ? (
                            <Badge size="sm" tone="neutral">
                              Demo
                            </Badge>
                          ) : null}
                        </span>
                      </button>
                      <IconButton icon={Trash2} label="Delete this result" size="sm" onClick={() => void remove(item.id)} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section aria-labelledby="tool-result" aria-busy={running} className="min-w-0">
            <h2 id="tool-result" ref={resultHeading} tabIndex={-1} className="text-heading text-fg outline-none">
              Result
            </h2>
            <div className="mt-4" aria-live="polite">
              {running ? (
                <Card variant="sunken" className="flex items-start gap-3">
                  <Spinner label={null} className="mt-0.5 text-brand-text" />
                  <div>
                    <p className="text-sm font-semibold text-fg">Working on it…</p>
                    <p className="mt-1 text-[0.9375rem] text-muted">The result arrives in one piece once the model has finished. If you cancel or leave this page, the request stops and you pay for the work the model had done by then.</p>
                  </div>
                </Card>
              ) : failure !== undefined ? (
                <AiNotice error={failure} status={status.data} onDismiss={() => setFailure(undefined)} />
              ) : shown ? (
                <ToolResult run={shown} />
              ) : (
                <EmptyState icon={Icon} headingLevel={3} title="Your result will appear here" description={TOOL_RESULT_HINTS[toolId]} />
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}

/** /tools/:toolId: one tool, with its form, its result and the results from earlier runs. */
export default function ToolPage() {
  const { toolId } = useParams();
  if (!isAiToolId(toolId)) {
    return <EmptyState headingLevel={1} icon={Wrench} title="That tool does not exist" description="It may have been renamed. All the tools are listed on one page." action={{ label: 'See all tools', to: '/tools' }} />;
  }
  return <Tool key={toolId} toolId={toolId} />;
}
