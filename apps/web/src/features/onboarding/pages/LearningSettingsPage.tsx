import { useEffect, useRef, useState } from 'react';
import { LibraryBig, Wand2 } from 'lucide-react';
import type { BusinessProfile, UserSettings } from '@guild/shared';
import { EXPERIENCE_LEVELS } from '@guild/shared/onboarding';
import { errorMessage } from '@/lib/api.ts';
import { useMe } from '@/lib/auth.tsx';
import { useCatalog } from '@/lib/config.ts';
import { Button, EmptyState, ErrorState, RadioGroup, Skeleton, SkeletonGroup, pluralize, useToast, type RadioOption } from '@/ui';
import { BusinessFields } from '../components/BusinessFields.tsx';
import { SettingsCard } from '../components/SettingsCard.tsx';
import { TrackPicker } from '../components/TrackPicker.tsx';
import { WeeklyGoalPicker } from '../components/WeeklyGoalPicker.tsx';
import { libraryFacts } from '../lib/catalog.ts';
import { focusFirstInvalid } from '../lib/hooks.ts';
import { useSaveMe } from '../lib/useSaveMe.ts';
import { parseWeeklyGoal, serverFieldErrors, trimBusiness, validateBusiness, type FieldErrors } from '../lib/validation.ts';

type Experience = UserSettings['experience'];

const EXPERIENCE_OPTIONS: ReadonlyArray<RadioOption<Experience>> = [
  ...EXPERIENCE_LEVELS,
  { value: '', label: 'Prefer not to say', description: 'Recommendations will not take your experience into account.' },
];

/** Weekly goal and experience: how much the member wants to do, and where they are starting from. */
function PaceCard() {
  const user = useMe();
  const toast = useToast();
  const catalog = useCatalog();
  const { save, saving } = useSaveMe();
  const [draft, setDraft] = useState<{ weeklyGoal: string; experience: Experience } | null>(null);
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  const saved = { weeklyGoal: String(user.settings.weeklyGoal), experience: user.settings.experience };
  const values = draft ?? saved;
  const dirty = values.weeklyGoal.trim() !== saved.weeklyGoal || values.experience !== saved.experience;
  const averageMinutes = catalog.data ? libraryFacts(catalog.data).averageMinutes : 0;

  const submit = async () => {
    const goal = parseWeeklyGoal(values.weeklyGoal);
    setFormError(null);
    if (!goal.ok) {
      setError(goal.error);
      return;
    }
    const outcome = await save({ settings: { weeklyGoal: goal.value, experience: values.experience } });
    if (outcome.ok) {
      setDraft(null);
      toast.success('Learning pace saved');
      return;
    }
    const fields = serverFieldErrors(outcome.error, ['weeklyGoal'], 'settings.');
    if (fields.weeklyGoal) setError(fields.weeklyGoal);
    else setFormError(errorMessage(outcome.error));
  };

  return (
    <SettingsCard
      title="Weekly goal"
      description="How many lessons you aim to finish each week, and where you are starting from."
      onSubmit={() => void submit()}
      saving={saving}
      dirty={dirty}
      formError={formError}
      submitLabel="Save goal"
    >
      <WeeklyGoalPicker
        value={values.weeklyGoal}
        error={error}
        averageMinutes={averageMinutes}
        onChange={(weeklyGoal) => {
          setDraft({ ...values, weeklyGoal });
          setError(undefined);
        }}
      />
      <RadioGroup<Experience>
        label="Your experience"
        value={values.experience}
        onValueChange={(experience) => setDraft({ ...values, experience })}
        options={EXPERIENCE_OPTIONS}
      />
    </SettingsCard>
  );
}

function sameIds(a: ReadonlyArray<string>, b: ReadonlyArray<string>): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((id) => set.has(id));
}

/** Interests: the tracks the member wants more of. */
function InterestsCard() {
  const user = useMe();
  const toast = useToast();
  const catalog = useCatalog();
  const { save, saving } = useSaveMe();
  const [draft, setDraft] = useState<string[] | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const saved = user.settings.interests;
  const values = draft ?? saved;
  const dirty = !sameIds(values, saved);

  const submit = async () => {
    setFormError(null);
    const outcome = await save({ settings: { interests: values } });
    if (outcome.ok) {
      setDraft(null);
      toast.success('Interests saved');
    } else {
      setFormError(errorMessage(outcome.error));
    }
  };

  let body;
  if (catalog.isPending) {
    body = (
      <SkeletonGroup label="Loading the tracks" className="flex flex-col gap-5">
        {[0, 1, 2].map((row) => (
          <div key={row}>
            <Skeleton className="mb-3 h-5 w-44" />
            <div className="flex flex-wrap gap-2">
              {[28, 36, 24, 32].map((width, index) => (
                <Skeleton key={index} className="h-9 rounded-full" style={{ width: `${width * 4}px` }} />
              ))}
            </div>
          </div>
        ))}
      </SkeletonGroup>
    );
  } else if (catalog.isError) {
    body = <ErrorState size="sm" title="The tracks could not load" error={catalog.error} onRetry={() => void catalog.refetch()} retrying={catalog.isRefetching} />;
  } else if (catalog.data.tracks.length === 0) {
    body = <EmptyState size="sm" icon={LibraryBig} title="No tracks yet" description="The library has no tracks to choose from right now. Check back soon." />;
  } else {
    body = <TrackPicker catalog={catalog.data} value={values} onChange={setDraft} disabled={saving} />;
  }

  return (
    <SettingsCard
      title="Interests"
      description={
        values.length > 0
          ? `${pluralize(values.length, 'track')} picked. They shape which lessons are suggested to you first.`
          : 'Pick the tracks you want more of. They shape which lessons are suggested to you first.'
      }
      onSubmit={() => void submit()}
      saving={saving}
      dirty={dirty}
      formError={formError}
      submitLabel="Save interests"
    >
      {body}
    </SettingsCard>
  );
}

const BUSINESS_FIELDS = ['businessName', 'industry', 'audience', 'offer', 'stage', 'goals'] as const satisfies ReadonlyArray<keyof BusinessProfile>;

function sameBusiness(a: BusinessProfile, b: BusinessProfile): boolean {
  return BUSINESS_FIELDS.every((field) => a[field].trim() === b[field].trim());
}

/** The business profile: optional context for recommendations and the AI coach. */
function BusinessCard() {
  const user = useMe();
  const toast = useToast();
  const { save, saving } = useSaveMe();
  const form = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<BusinessProfile | null>(null);
  const [errors, setErrors] = useState<FieldErrors<keyof BusinessProfile>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState(0);

  useEffect(() => {
    if (focusRequest > 0) focusFirstInvalid(form.current);
  }, [focusRequest]);

  const saved = user.business;
  const values = draft ?? saved;
  const dirty = !sameBusiness(values, saved);

  const submit = async () => {
    const found = validateBusiness(values);
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) {
      setFocusRequest((count) => count + 1);
      return;
    }
    const outcome = await save({ business: trimBusiness(values) });
    if (outcome.ok) {
      setDraft(null);
      toast.success('Business profile saved');
      return;
    }
    const fields = serverFieldErrors(outcome.error, BUSINESS_FIELDS, 'business.');
    if (Object.keys(fields).length > 0) {
      setErrors(fields);
      setFocusRequest((count) => count + 1);
    } else {
      setFormError(errorMessage(outcome.error));
    }
  };

  return (
    <SettingsCard
      title="Business profile"
      description="Optional, and private to you. It personalises your recommendations and is the context the AI coach uses, so its feedback is about your business rather than a generic one. Clear a field to remove it."
      onSubmit={() => void submit()}
      saving={saving}
      dirty={dirty}
      formError={formError}
      submitLabel="Save business profile"
    >
      <div ref={form}>
        <BusinessFields
          value={values}
          errors={errors}
          includeGoals
          disabled={saving}
          onChange={(patch) => {
            setDraft({ ...values, ...patch });
            setErrors((current) => {
              const next = { ...current };
              for (const key of Object.keys(patch) as Array<keyof BusinessProfile>) delete next[key];
              return next;
            });
          }}
        />
      </div>
    </SettingsCard>
  );
}

/** /settings/learning — the weekly goal, experience, interests and the business profile. */
export default function LearningSettingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PaceCard />
      <InterestsCard />
      <BusinessCard />
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-wash p-4 sm:p-5">
        <div className="min-w-0 flex-1 basis-56">
          <p className="text-subheading text-fg">Want a fresh starting plan?</p>
          <p className="text-caption text-muted">Run the setup again to get new track recommendations from your current answers.</p>
        </div>
        <Button to="/welcome" variant="secondary" icon={Wand2}>
          Run setup again
        </Button>
      </div>
    </div>
  );
}
