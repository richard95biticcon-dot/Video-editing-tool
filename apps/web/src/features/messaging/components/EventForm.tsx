import { useEffect, useRef, useState, type FormEvent } from 'react';
import { PLANS, TIERS, type Tier } from '@guild/shared';
import {
  type CommunityEvent,
  type CreateEventInput,
  CreateEventSchema,
  EVENT_DESCRIPTION_MAX_LENGTH,
  EVENT_MAX_CAPACITY,
  EVENT_TITLE_MAX_LENGTH,
} from '@guild/shared/messaging';
import { errorMessage, fieldErrors } from '@/lib/api.ts';
import { useMe } from '@/lib/auth.tsx';
import { Alert, Button, Card, Field, Input, Markdown, SegmentedControl, Select, Textarea, preloadMarkdown } from '@/ui';
import { fromLocalInputValue, timeZoneName, toLocalInputValue } from '../format.tsx';

type FieldName = 'title' | 'description' | 'startsAt' | 'endsAt' | 'joinUrl' | 'hostHandle' | 'minTier' | 'capacity';
const FIELD_NAMES: FieldName[] = ['title', 'description', 'startsAt', 'endsAt', 'joinUrl', 'hostHandle', 'minTier', 'capacity'];
type Errors = Partial<Record<FieldName, string>>;

interface Values {
  title: string;
  description: string;
  /** datetime-local values, in the editor's own time zone */
  startsAt: string;
  endsAt: string;
  joinUrl: string;
  hostHandle: string;
  minTier: Tier;
  capacity: string;
}

const HOUR_MS = 60 * 60_000;

/** A sensible first suggestion: tomorrow at the next full hour, for one hour. */
function defaultTimes(): { startsAt: string; endsAt: string } {
  const start = new Date(Date.now() + 24 * HOUR_MS);
  start.setMinutes(0, 0, 0);
  start.setHours(start.getHours() + 1);
  return { startsAt: toLocalInputValue(start.toISOString()), endsAt: toLocalInputValue(new Date(start.getTime() + HOUR_MS).toISOString()) };
}

const TIER_OPTIONS = TIERS.map((tier) => {
  const plan = PLANS.find((item) => item.tier === tier);
  const name = plan?.name ?? tier;
  return { value: tier, label: tier === 'free' ? 'Every member' : tier === 'pro' ? `${name} members and up` : `${name} members only` };
});

export interface EventFormProps {
  /** the event being edited; omit to create one */
  event?: CommunityEvent;
  submitLabel: string;
  /** Saves the validated input. Reject with the ApiError to show the server's field messages. */
  onSubmit: (input: CreateEventInput) => Promise<void>;
  cancelTo: string;
}

/** The moderators' event editor: one form for creating and for editing. */
export function EventForm({ event, submitLabel, onSubmit, cancelTo }: EventFormProps) {
  const me = useMe();
  const [values, setValues] = useState<Values>(() => ({
    title: event?.title ?? '',
    description: event?.description ?? '',
    ...(event ? { startsAt: toLocalInputValue(event.startsAt), endsAt: toLocalInputValue(event.endsAt) } : defaultTimes()),
    joinUrl: event?.joinUrl ?? '',
    hostHandle: event ? (event.host?.handle ?? '') : me.handle,
    minTier: event?.minTier ?? 'free',
    capacity: event?.capacity != null ? String(event.capacity) : '',
  }));
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState<'write' | 'preview'>('write');
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => preloadMarkdown(), []);

  const set =
    <K extends keyof Values>(name: K) =>
    (value: Values[K]) => {
      setValues((current) => ({ ...current, [name]: value }));
      setErrors((current) => (current[name as FieldName] ? { ...current, [name]: undefined } : current));
    };

  /** Moving the start keeps the length of the event, which is what an editor almost always wants. */
  const setStart = (value: string) => {
    const previousStart = fromLocalInputValue(values.startsAt);
    const previousEnd = fromLocalInputValue(values.endsAt);
    const nextStart = fromLocalInputValue(value);
    set('startsAt')(value);
    if (previousStart && previousEnd && nextStart) {
      const length = Math.max(15 * 60_000, Date.parse(previousEnd) - Date.parse(previousStart));
      set('endsAt')(toLocalInputValue(new Date(Date.parse(nextStart) + length).toISOString()));
    }
  };

  const focusFirstError = (found: Errors) => {
    const first = FIELD_NAMES.find((name) => found[name]);
    if (first) form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
  };

  const submit = async (submitEvent: FormEvent) => {
    submitEvent.preventDefault();
    if (saving) return;
    const found: Errors = {};

    const startsAt = fromLocalInputValue(values.startsAt);
    const endsAt = fromLocalInputValue(values.endsAt);
    if (!startsAt) found.startsAt = 'Choose when it starts';
    if (!endsAt) found.endsAt = 'Choose when it ends';

    const capacityText = values.capacity.trim();
    const capacity = capacityText === '' ? null : Number(capacityText);
    if (capacity !== null && (!Number.isInteger(capacity) || capacity < 1)) found.capacity = 'Enter a whole number, or leave it empty for no limit';

    const hostHandle = values.hostHandle.trim().replace(/^@/, '').toLowerCase();
    const parsed = CreateEventSchema.safeParse({
      title: values.title,
      description: values.description,
      startsAt: startsAt ?? '',
      endsAt: endsAt ?? '',
      joinUrl: values.joinUrl,
      hostHandle: hostHandle === '' ? undefined : hostHandle,
      minTier: values.minTier,
      capacity: found.capacity ? null : capacity,
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (typeof field === 'string' && (FIELD_NAMES as string[]).includes(field) && !found[field as FieldName]) found[field as FieldName] = issue.message;
      }
    }
    if (Object.values(found).some(Boolean) || !parsed.success) {
      setErrors(found);
      setFormError(Object.values(found).some(Boolean) ? null : 'Some of the details are not valid. Check the form and try again.');
      focusFirstError(found);
      return;
    }

    setSaving(true);
    setErrors({});
    setFormError(null);
    try {
      await onSubmit(parsed.data);
    } catch (error) {
      const reported = fieldErrors(error);
      const fields: Errors = {};
      for (const name of FIELD_NAMES) if (reported[name]) fields[name] = reported[name];
      if (Object.keys(fields).length > 0) {
        setErrors(fields);
        focusFirstError(fields);
      } else {
        setFormError(errorMessage(error));
      }
      setSaving(false);
    }
  };

  return (
    <form ref={form} onSubmit={(submitEvent) => void submit(submitEvent)} noValidate className="flex max-w-3xl flex-col gap-6">
      {formError ? <Alert tone="danger">{formError}</Alert> : null}

      <Card className="flex flex-col gap-5">
        <Field label="Title" required error={errors.title}>
          <Input name="title" value={values.title} onChange={(e) => set('title')(e.target.value)} maxLength={EVENT_TITLE_MAX_LENGTH} placeholder="Live offer teardown" />
        </Field>

        <Field
          label="Description"
          optional
          error={errors.description}
          hint="Markdown works: **bold**, lists, links. Say who it is for and what people will leave with."
          labelAction={
            <SegmentedControl<'write' | 'preview'>
              label="Write or preview"
              size="sm"
              value={mode}
              onValueChange={setMode}
              options={[
                { value: 'write', label: 'Write' },
                { value: 'preview', label: 'Preview' },
              ]}
            />
          }
        >
          {mode === 'write' ? (
            <Textarea name="description" value={values.description} onChange={(e) => set('description')(e.target.value)} rows={8} maxLength={EVENT_DESCRIPTION_MAX_LENGTH} />
          ) : (
            <div className="min-h-24 rounded-lg border border-line bg-wash px-3.5 py-2.5">
              {values.description.trim() === '' ? <p className="text-sm text-muted">Nothing to preview yet.</p> : <Markdown>{values.description}</Markdown>}
            </div>
          )}
        </Field>
      </Card>

      <Card className="flex flex-col gap-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Starts" required error={errors.startsAt}>
            <Input name="startsAt" type="datetime-local" value={values.startsAt} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label="Ends" required error={errors.endsAt}>
            <Input name="endsAt" type="datetime-local" value={values.endsAt} min={values.startsAt || undefined} onChange={(e) => set('endsAt')(e.target.value)} />
          </Field>
        </div>
        <p className="-mt-2 text-caption text-muted">
          You are entering times in your own time zone ({timeZoneName().replace(/_/g, ' ')}). Members see them converted to theirs.
        </p>

        <Field label="Join link" optional error={errors.joinUrl} hint="The video call or livestream. Only members who may attend see it. You can add it later.">
          <Input name="joinUrl" type="url" inputMode="url" value={values.joinUrl} onChange={(e) => set('joinUrl')(e.target.value)} placeholder="https://" autoComplete="off" />
        </Field>

        <Field label="Host" error={errors.hostHandle} hint="The handle of the member who runs the session.">
          <Input
            name="hostHandle"
            value={values.hostHandle}
            onChange={(e) => set('hostHandle')(e.target.value)}
            leading={<span aria-hidden="true">@</span>}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
        </Field>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Open to" error={errors.minTier}>
            <Select name="minTier" value={values.minTier} onChange={(e) => set('minTier')(e.target.value as Tier)} options={TIER_OPTIONS} />
          </Field>
          <Field label="Seats" optional error={errors.capacity} hint="Leave empty for no limit.">
            <Input
              name="capacity"
              type="number"
              inputMode="numeric"
              min={1}
              max={EVENT_MAX_CAPACITY}
              step={1}
              value={values.capacity}
              onChange={(e) => set('capacity')(e.target.value)}
            />
          </Field>
        </div>
      </Card>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button to={cancelTo} variant="ghost">
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
