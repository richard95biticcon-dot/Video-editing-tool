import { useEffect, useRef, useState, type FormEvent, type ReactNode, type Ref } from 'react';
import { ArrowLeft, ArrowRight, LibraryBig, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { BRAND, FREE_MODULES, planFor, tierRank, type BusinessProfile, type Me, type UpdateMeInput, type UserSettings } from '@guild/shared';
import { EXPERIENCE_LEVELS, GOAL_NOTE_MAX, ONBOARDING_GOALS, formatGoal, parseGoal } from '@guild/shared/onboarding';
import { errorMessage } from '@/lib/api.ts';
import { useMe } from '@/lib/auth.tsx';
import { cn } from '@/lib/cn.ts';
import { useCatalog } from '@/lib/config.ts';
import { storage, useStoredState } from '@/lib/storage.ts';
import {
  Alert,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  Logo,
  PageLoader,
  RadioGroup,
  Skeleton,
  SkeletonGroup,
  Textarea,
  formatDuration,
  pluralize,
} from '@/ui';
import { BusinessFields } from '../components/BusinessFields.tsx';
import { TrackPicker } from '../components/TrackPicker.tsx';
import { WeeklyGoalPicker } from '../components/WeeklyGoalPicker.tsx';
import { libraryFacts } from '../lib/catalog.ts';
import { focusFirstInvalid } from '../lib/hooks.ts';
import { recommendTracks } from '../lib/recommend.ts';
import { useSaveMe } from '../lib/useSaveMe.ts';
import { parseWeeklyGoal, serverFieldErrors, trimBusiness, validateBusiness, type FieldErrors } from '../lib/validation.ts';
import { LAST_STEP, WIZARD_STEPS, clampStep, forgetPlanIntent, readPlanIntent, wizardStepKey } from '../lib/wizard.ts';

type Experience = UserSettings['experience'];
type BusinessErrors = FieldErrors<keyof BusinessProfile>;

/** Everything the wizard collects. It starts from what the account already holds, so a returning member sees their answers. */
interface Answers {
  goalId: string | null;
  goalNote: string;
  experience: Experience;
  interests: string[];
  business: BusinessProfile;
  weeklyGoal: string;
}

function answersOf(user: Me): Answers {
  const goal = parseGoal(user.business.goals);
  return {
    goalId: goal.goalId,
    goalNote: goal.note,
    experience: user.settings.experience,
    interests: user.settings.interests,
    business: user.business,
    weeklyGoal: String(user.settings.weeklyGoal),
  };
}

const WIZARD_BUSINESS_FIELDS = ['businessName', 'industry', 'audience', 'offer', 'stage'] as const satisfies ReadonlyArray<keyof BusinessProfile>;

// ---------------------------------------------------------------------------
// Frame: progress, heading, the step's form and its actions
// ---------------------------------------------------------------------------

function Progress({ step, onJump }: { step: number; onJump: (index: number) => void }) {
  return (
    <nav aria-label="Setup progress">
      <ol className="flex gap-1.5">
        {WIZARD_STEPS.map((item, index) => {
          const state = index < step ? 'done' : index === step ? 'current' : 'ahead';
          const bar = <span aria-hidden="true" className={cn('block h-1.5 rounded-full transition-colors duration-(--duration-base)', state === 'ahead' ? 'bg-fg/10' : 'bg-brand')} />;
          // One label: read by screen readers at every size, shown from the `sm` breakpoint up.
          const label = (
            <span className={cn('sr-only sm:not-sr-only sm:mt-2 sm:block sm:text-caption', state === 'current' ? 'sm:font-semibold sm:text-fg' : 'sm:text-muted')}>
              {item.label}
            </span>
          );
          return (
            <li key={item.id} className="min-w-0 flex-1" aria-current={state === 'current' ? 'step' : undefined}>
              {state === 'done' ? (
                <button
                  type="button"
                  onClick={() => onJump(index)}
                  aria-label={`Go back to step ${index + 1}: ${item.label}`}
                  className="touch-target block w-full rounded-sm text-left"
                >
                  {bar}
                  {label}
                </button>
              ) : (
                <>
                  {bar}
                  <span className="sr-only">
                    Step {index + 1}
                    {state === 'current' ? ', current' : ''}:{' '}
                  </span>
                  {label}
                </>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

interface StepFrameProps {
  step: number;
  title: ReactNode;
  lead: ReactNode;
  headingRef: Ref<HTMLHeadingElement>;
  formRef: Ref<HTMLFormElement>;
  formError: string | null;
  onSubmit: () => void;
  children: ReactNode;
  actions: ReactNode;
}

function StepFrame({ step, title, lead, headingRef, formRef, formError, onSubmit, children, actions }: StepFrameProps) {
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit();
  };
  return (
    <form ref={formRef} onSubmit={submit} noValidate className="animate-rise-in">
      <p className="text-eyebrow text-accent-text">
        Step {step + 1} of {WIZARD_STEPS.length}
      </p>
      <h1 ref={headingRef} tabIndex={-1} className="mt-3 text-title outline-none">
        {title}
      </h1>
      <div className="mt-3 max-w-xl text-body text-muted">{lead}</div>
      {formError ? (
        <Alert tone="danger" className="mt-6">
          {formError}
        </Alert>
      ) : null}
      <div className="mt-8">{children}</div>
      {/* On a phone the actions stay within reach of the thumb, however long the step is. */}
      <div className="sticky bottom-0 z-10 -mx-5 mt-8 border-t border-line bg-canvas/90 px-5 pt-3 pb-[max(0.75rem,var(--safe-bottom))] backdrop-blur-md sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0 sm:pb-0 sm:backdrop-blur-none">
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// The last step: recommended tracks and the first lesson
// ---------------------------------------------------------------------------

interface PlanStepProps {
  user: Me;
  answers: Answers;
  /** The path being opened while onboarding is marked as done; null when idle. */
  leaving: string | null;
  busy: boolean;
  onFinish: (to: string) => void;
}

function PlanStep({ user, answers, leaving, busy, onFinish }: PlanStepProps) {
  const catalog = useCatalog();
  const intent = readPlanIntent();
  const intendedPlan = intent && tierRank(intent) > tierRank(user.tier) ? planFor(intent) : null;
  const goal = ONBOARDING_GOALS.find((candidate) => candidate.id === answers.goalId);
  const weeklyGoal = parseWeeklyGoal(answers.weeklyGoal);

  const recap = [
    goal ? `Goal: ${goal.label.toLowerCase()}` : null,
    weeklyGoal.ok ? `${pluralize(weeklyGoal.value, 'lesson')} a week` : null,
    answers.interests.length > 0 ? `${pluralize(answers.interests.length, 'track')} picked` : null,
  ].filter((item): item is string => item !== null);

  let body: ReactNode;
  if (catalog.isPending) {
    body = (
      <SkeletonGroup label="Choosing your starting tracks" className="flex flex-col gap-3">
        {[0, 1, 2].map((row) => (
          <Skeleton key={row} className="h-24 rounded-xl" />
        ))}
      </SkeletonGroup>
    );
  } else if (catalog.isError) {
    body = (
      <Card padding="none">
        <ErrorState
          size="sm"
          title="Your recommendations could not load"
          description="You can try again, or go to your dashboard and browse the library from there."
          error={catalog.error}
          onRetry={() => void catalog.refetch()}
          retrying={catalog.isRefetching}
        />
      </Card>
    );
  } else {
    const recommendations = recommendTracks(catalog.data, answers);
    const first = recommendations[0];
    if (!first) {
      body = (
        <Card padding="none">
          <EmptyState
            size="sm"
            icon={LibraryBig}
            title="The library is still being stocked"
            description="There are no published lessons to recommend yet. Your answers are saved, and your dashboard will show the first tracks as soon as they open."
          />
        </Card>
      );
    } else {
      const firstPath = `/learn/${first.track.id}`;
      body = (
        <>
          <ol className="flex flex-col gap-3">
            {recommendations.map((item, index) => {
              const path = `/learn/${item.track.id}`;
              return (
                <Card as="li" key={item.track.id} variant={index === 0 ? 'brand' : 'surface'} padding="sm" className="flex gap-4">
                  <span
                    aria-hidden="true"
                    className={cn(
                      'grid size-9 shrink-0 place-items-center rounded-full font-display text-lg font-semibold',
                      index === 0 ? 'bg-brand text-on-brand' : 'bg-fg/8 text-fg',
                    )}
                  >
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-subheading text-fg">{item.track.title}</h2>
                    <p className="mt-0.5 text-sm text-muted">{item.track.tagline}</p>
                    <p className="mt-2 text-caption text-muted">
                      {pluralize(item.track.lessons, 'lesson')}
                      {item.track.minutes > 0 ? ` · ${formatDuration(item.track.minutes)} of reading` : ''} · {item.reason}
                    </p>
                    {index > 0 ? (
                      <Button
                        variant="link"
                        size="sm"
                        className="mt-1 h-auto py-1"
                        disabled={busy}
                        onClick={() => onFinish(path)}
                        aria-label={`Start with ${item.track.title} instead`}
                      >
                        Start here instead
                      </Button>
                    ) : null}
                  </div>
                </Card>
              );
            })}
          </ol>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
            <Button size="lg" iconRight={ArrowRight} loading={leaving === firstPath} disabled={busy} onClick={() => onFinish(firstPath)}>
              Start your first lesson
            </Button>
            <p className="text-caption text-muted">
              Opens {first.track.title}. Module {FREE_MODULES} of every track is open on every plan.
            </p>
          </div>
        </>
      );
    }
  }

  return (
    <>
      {recap.length > 0 ? (
        <ul className="mb-5 flex flex-wrap gap-2" aria-label="Your answers">
          {recap.map((item) => (
            <li key={item} className="rounded-full bg-fg/8 px-3 py-1 text-caption font-medium text-fg">
              {item}
            </li>
          ))}
        </ul>
      ) : null}
      {body}
      {intendedPlan ? (
        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-gold/40 bg-gold-soft p-4">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gold text-black" aria-hidden="true">
            <Sparkles className="size-[1.125rem]" />
          </span>
          <div className="min-w-0 flex-1 basis-48">
            <p className="text-subheading text-fg">You were looking at {intendedPlan.name}</p>
            <p className="text-caption text-muted">{intendedPlan.tagline} Your account starts on the free plan; you can upgrade now or any time later.</p>
          </div>
          <Button
            variant="inverse"
            size="sm"
            loading={leaving === `/upgrade?plan=${intendedPlan.tier}`}
            disabled={busy}
            onClick={() => onFinish(`/upgrade?plan=${intendedPlan.tier}`)}
          >
            Finish and see {intendedPlan.name}
          </Button>
        </div>
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// The wizard
// ---------------------------------------------------------------------------

/**
 * /welcome — the setup wizard for new members: goal and experience, interests, business profile,
 * weekly goal, then a starting plan. Each step is saved with PATCH /api/me as the member moves on, the
 * current step is remembered per account, and every step (or the whole thing) can be skipped.
 */
export default function WelcomePage() {
  const user = useMe();
  const navigate = useNavigate();
  const catalog = useCatalog();
  const { save, saving } = useSaveMe();

  const stepKey = wizardStepKey(user.id);
  const [storedStep, setStoredStep] = useStoredState<number>(stepKey, 0);
  const step = clampStep(storedStep);
  const current = WIZARD_STEPS[step] ?? WIZARD_STEPS[0];

  const [answers, setAnswers] = useState<Answers>(() => answersOf(user));
  const [businessErrors, setBusinessErrors] = useState<BusinessErrors>({});
  const [paceError, setPaceError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const heading = useRef<HTMLHeadingElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const shownStep = useRef(step);
  const [focusRequest, setFocusRequest] = useState(0);

  // A new step starts at the top with its heading focused, so keyboard and screen-reader users land on it.
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [step]);

  useEffect(() => {
    if (focusRequest > 0) focusFirstInvalid(form.current);
  }, [focusRequest]);

  const update = (patch: Partial<Answers>) => setAnswers((previous) => ({ ...previous, ...patch }));

  const goTo = (index: number) => {
    setFormError(null);
    setBusinessErrors({});
    setPaceError(undefined);
    setStoredStep(clampStep(index));
  };

  /** Marks onboarding as done and leaves the wizard. */
  const finish = async (to: string) => {
    setFormError(null);
    setLeaving(to);
    const outcome = await save({ onboarded: true });
    if (!outcome.ok) {
      setFormError(errorMessage(outcome.error));
      setLeaving(null);
      return;
    }
    setDone(true);
    storage.remove(stepKey);
    forgetPlanIntent();
    navigate(to, { replace: true });
  };

  /** A member who finished earlier and came back to redo the setup can leave without saving anything. */
  const leave = () => {
    if (!user.onboarded) {
      void finish('/home');
      return;
    }
    setDone(true);
    storage.remove(stepKey);
    navigate('/home', { replace: true });
  };

  /** What the current step saves, or null when its input is not valid yet. */
  const patchForStep = (): UpdateMeInput | null => {
    switch (current.id) {
      case 'goal':
        return { settings: { experience: answers.experience }, business: { goals: formatGoal(answers.goalId, answers.goalNote) } };
      case 'interests':
        return { settings: { interests: answers.interests.slice(0, 48) } };
      case 'business': {
        const { goals: _askedOnTheGoalStep, ...profile } = answers.business;
        const found = validateBusiness(profile);
        setBusinessErrors(found);
        return Object.keys(found).length > 0 ? null : { business: trimBusiness(profile) };
      }
      case 'pace': {
        const goal = parseWeeklyGoal(answers.weeklyGoal);
        setPaceError(goal.ok ? undefined : goal.error);
        return goal.ok ? { settings: { weeklyGoal: goal.value } } : null;
      }
      default:
        // The last step has nothing to save: leaving it is what finishes onboarding.
        return null;
    }
  };

  const submitStep = async () => {
    if (saving) return;
    setFormError(null);
    const patch = patchForStep();
    if (!patch) {
      setFocusRequest((count) => count + 1);
      return;
    }
    const outcome = await save(patch);
    if (outcome.ok) {
      goTo(step + 1);
      return;
    }
    const fields = current.id === 'business' ? serverFieldErrors(outcome.error, WIZARD_BUSINESS_FIELDS, 'business.') : {};
    const weeklyGoal = current.id === 'pace' ? serverFieldErrors(outcome.error, ['weeklyGoal'], 'settings.').weeklyGoal : undefined;
    if (Object.keys(fields).length > 0) {
      setBusinessErrors(fields);
      setFocusRequest((count) => count + 1);
    } else if (weeklyGoal) {
      setPaceError(weeklyGoal);
      setFocusRequest((count) => count + 1);
    } else {
      setFormError(errorMessage(outcome.error));
    }
  };

  if (done) return <PageLoader className="min-h-dvh" label="Opening your account" />;

  const firstName = user.name.trim().split(/\s+/)[0] || user.name;
  const facts = catalog.data ? libraryFacts(catalog.data) : null;
  const isLast = step === LAST_STEP;

  // "Skip" on a phone, where the row also holds Back and Continue; the full wording everywhere else and for screen readers.
  const skipStep = (
    <Button variant="ghost" className="px-3.5 sm:px-5" onClick={() => goTo(step + 1)} disabled={saving} aria-label="Skip this step">
      <span aria-hidden="true" className="sm:hidden">
        Skip
      </span>
      <span aria-hidden="true" className="hidden sm:inline">
        Skip this step
      </span>
    </Button>
  );

  const stepActions = (
    <>
      {step > 0 ? <IconButton icon={ArrowLeft} label="Back" variant="secondary" size="lg" onClick={() => goTo(step - 1)} disabled={saving} /> : null}
      <span className="flex-1" />
      {skipStep}
      <Button type="submit" loading={saving} iconRight={ArrowRight}>
        Continue
      </Button>
    </>
  );

  let frame: ReactNode;
  if (current.id === 'goal') {
    frame = (
      <StepFrame
        step={step}
        headingRef={heading}
        formRef={form}
        formError={formError}
        onSubmit={() => void submitStep()}
        actions={stepActions}
        title={
          <>
            Welcome, <span className="mark-ember">{firstName}</span>. What should marketing do for you?
          </>
        }
        lead={`Four short questions, then ${BRAND.name} lines up the tracks to start with. Every answer is optional and can be changed later in Settings.`}
      >
        <div className="flex flex-col gap-8">
          <RadioGroup
            label="Your main goal for the next few months"
            variant="cards"
            columns={2}
            value={answers.goalId}
            onValueChange={(goalId) => update({ goalId })}
            options={ONBOARDING_GOALS.map((goal) => ({ value: goal.id, label: goal.label, description: goal.description }))}
          />
          <Field
            label="In your own words"
            optional
            hint="A number and a date make a goal real: ten new clients by March, a first sale this month."
            labelAction={answers.goalNote.length > GOAL_NOTE_MAX * 0.8 ? <span aria-hidden="true">{answers.goalNote.length} / {GOAL_NOTE_MAX}</span> : null}
          >
            <Textarea name="goalNote" rows={2} value={answers.goalNote} maxLength={GOAL_NOTE_MAX} onChange={(event) => update({ goalNote: event.target.value })} />
          </Field>
          <RadioGroup<Experience>
            label="Your experience with marketing"
            variant="cards"
            columns={3}
            value={answers.experience || null}
            onValueChange={(experience) => update({ experience })}
            options={EXPERIENCE_LEVELS}
          />
        </div>
      </StepFrame>
    );
  } else if (current.id === 'interests') {
    let picker: ReactNode;
    if (catalog.isPending) {
      picker = (
        <SkeletonGroup label="Loading the tracks" className="flex flex-col gap-6">
          {[0, 1, 2, 3].map((row) => (
            <div key={row}>
              <Skeleton className="mb-3 h-5 w-48" />
              <div className="flex flex-wrap gap-2">
                {[112, 144, 96, 128, 104].map((width, index) => (
                  <Skeleton key={index} className="h-9 rounded-full" style={{ width }} />
                ))}
              </div>
            </div>
          ))}
        </SkeletonGroup>
      );
    } else if (catalog.isError) {
      picker = (
        <Card padding="none">
          <ErrorState
            size="sm"
            title="The tracks could not load"
            description="Try again, or skip this step and pick your interests later in Settings."
            error={catalog.error}
            onRetry={() => void catalog.refetch()}
            retrying={catalog.isRefetching}
          />
        </Card>
      );
    } else if (catalog.data.tracks.length === 0) {
      picker = (
        <Card padding="none">
          <EmptyState size="sm" icon={LibraryBig} title="No tracks to pick from yet" description="The library is still being stocked. You can pick your interests later in Settings." />
        </Card>
      );
    } else {
      picker = <TrackPicker catalog={catalog.data} value={answers.interests} onChange={(interests) => update({ interests })} disabled={saving} />;
    }
    frame = (
      <StepFrame
        step={step}
        headingRef={heading}
        formRef={form}
        formError={formError}
        onSubmit={() => void submitStep()}
        title="Which topics pull you in?"
        lead={
          facts && facts.tracks > 0
            ? `Pick as many of the ${facts.tracks} tracks as you like. They decide which tracks you start with and what is suggested to you next.`
            : 'Pick as many tracks as you like. They decide which tracks you start with and what is suggested to you next.'
        }
        actions={
          <>
            <IconButton icon={ArrowLeft} label="Back" variant="secondary" size="lg" onClick={() => goTo(step - 1)} disabled={saving} />
            {/* Its own line above the buttons on a phone; between Back and Skip from the `sm` breakpoint up. */}
            <p className="order-first basis-full text-caption text-muted sm:order-none sm:flex-1 sm:basis-auto sm:pl-1" role="status">
              {answers.interests.length > 0 ? `${answers.interests.length} picked` : 'Nothing picked yet'}
            </p>
            <span className="flex-1 sm:hidden" />
            {skipStep}
            <Button type="submit" loading={saving} iconRight={ArrowRight}>
              Continue
            </Button>
          </>
        }
      >
        {picker}
      </StepFrame>
    );
  } else if (current.id === 'business') {
    frame = (
      <StepFrame
        step={step}
        headingRef={heading}
        formRef={form}
        formError={formError}
        onSubmit={() => void submitStep()}
        actions={stepActions}
        title="Tell us about your business"
        lead={
          <>
            <p>
              All of this is optional. It does two things: it personalises the tracks and lessons we recommend, and it gives the AI coach the context to
              talk about your buyer and your offer instead of a generic one.
            </p>
            <p className="mt-2">
              It is private to you, and you can change or clear it any time in Settings, under Learning. No business yet? Describe the one you are
              planning, or skip this step.
            </p>
          </>
        }
      >
        <BusinessFields
          value={answers.business}
          errors={businessErrors}
          disabled={saving}
          onChange={(patch) => {
            update({ business: { ...answers.business, ...patch } });
            setBusinessErrors((previous) => {
              const next = { ...previous };
              for (const key of Object.keys(patch) as Array<keyof BusinessProfile>) delete next[key];
              return next;
            });
          }}
        />
      </StepFrame>
    );
  } else if (current.id === 'pace') {
    frame = (
      <StepFrame
        step={step}
        headingRef={heading}
        formRef={form}
        formError={formError}
        onSubmit={() => void submitStep()}
        actions={stepActions}
        title="How much can you commit to each week?"
        lead={
          facts && facts.averageMinutes > 0
            ? `A lesson is about ${facts.averageMinutes} minutes of reading and ends with a 15-minute action step. A goal you keep beats one that only sounds impressive.`
            : 'A lesson is a short read that ends with a 15-minute action step. A goal you keep beats one that only sounds impressive.'
        }
      >
        <WeeklyGoalPicker
          value={answers.weeklyGoal}
          error={paceError}
          averageMinutes={facts?.averageMinutes ?? 0}
          disabled={saving}
          onChange={(weeklyGoal) => {
            update({ weeklyGoal });
            setPaceError(undefined);
          }}
        />
      </StepFrame>
    );
  } else {
    frame = (
      <StepFrame
        step={step}
        headingRef={heading}
        formRef={form}
        formError={formError}
        onSubmit={() => undefined}
        title="Your starting plan"
        lead="Chosen from your goal, your experience and the tracks you picked. Start with the first one; the others will be waiting in your library."
        actions={
          <>
            <IconButton icon={ArrowLeft} label="Back" variant="secondary" size="lg" onClick={() => goTo(step - 1)} disabled={saving} />
            <span className="flex-1" />
            <Button variant="secondary" loading={leaving === '/home'} disabled={saving} onClick={() => void finish('/home')}>
              Go to my dashboard
            </Button>
          </>
        }
      >
        <PlanStep user={user} answers={answers} leaving={leaving} busy={saving} onFinish={(to) => void finish(to)} />
      </StepFrame>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col pt-(--safe-top)">
      <header className="page-container flex h-(--shell-topbar-h) items-center justify-between gap-4">
        {/* The mark alone on a phone: the name and the skip button do not fit side by side at 360px. */}
        <Logo markOnly className="sm:hidden" />
        <Logo className="hidden sm:inline-flex" />
        {isLast ? null : (
          <Button variant="ghost" size="sm" loading={leaving === '/home'} disabled={saving} onClick={leave}>
            {user.onboarded ? 'Back to my dashboard' : 'Skip to my dashboard'}
          </Button>
        )}
      </header>
      <div className="mx-auto w-full max-w-2xl flex-1 px-5 pt-4 pb-10 sm:pt-10">
        <Progress step={step} onJump={goTo} />
        {/* Keyed by step, so each step is a fresh form: its fields, focus and entrance animation start over. */}
        <div key={current.id} className="mt-8 sm:mt-10">
          {frame}
        </div>
      </div>
    </div>
  );
}
