import type { BusinessProfile } from '@guild/shared';
import { BUSINESS_LIMITS, BUSINESS_STAGES } from '@guild/shared/onboarding';
import { Field, Input, Select, Textarea } from '@/ui';
import type { FieldErrors } from '../lib/validation.ts';

export interface BusinessFieldsProps {
  value: BusinessProfile;
  onChange: (patch: Partial<BusinessProfile>) => void;
  errors?: FieldErrors<keyof BusinessProfile>;
  /** The wizard asks for the goal on its own step; the settings screen shows it with the rest. */
  includeGoals?: boolean;
  disabled?: boolean;
}

const STAGE_OPTIONS = [{ value: '', label: 'Prefer not to say' }, ...BUSINESS_STAGES];

function Count({ value, max }: { value: string; max: number }) {
  // Only worth showing once the member is getting close to the limit.
  if (value.length < max * 0.8) return null;
  return (
    <span className={value.length > max ? 'font-semibold text-danger-text' : undefined} aria-hidden="true">
      {value.length} / {max}
    </span>
  );
}

/**
 * The business profile: what the member sells, to whom, and where they are. Every field is optional.
 * It is private to the member, and it is what lets recommendations and the AI coach talk about
 * their business instead of a generic one.
 */
export function BusinessFields({ value, onChange, errors = {}, includeGoals = false, disabled = false }: BusinessFieldsProps) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field label="Business or project name" optional error={errors.businessName}>
        <Input
          name="businessName"
          autoComplete="organization"
          value={value.businessName}
          onChange={(event) => onChange({ businessName: event.target.value })}
          maxLength={BUSINESS_LIMITS.businessName}
          placeholder="e.g. Northside Physio"
          disabled={disabled}
        />
      </Field>
      <Field label="Industry or niche" optional error={errors.industry}>
        <Input
          name="industry"
          value={value.industry}
          onChange={(event) => onChange({ industry: event.target.value })}
          maxLength={BUSINESS_LIMITS.industry}
          placeholder="e.g. Physiotherapy clinic"
          disabled={disabled}
        />
      </Field>
      <Field
        label="Who you sell to"
        optional
        error={errors.audience}
        hint="The more specific, the better the coaching: who they are and what they are trying to fix."
        labelAction={<Count value={value.audience} max={BUSINESS_LIMITS.audience} />}
        className="sm:col-span-2"
      >
        <Textarea
          name="audience"
          rows={3}
          value={value.audience}
          onChange={(event) => onChange({ audience: event.target.value })}
          maxLength={BUSINESS_LIMITS.audience}
          placeholder="e.g. Runners over 40 with a recurring knee or hip injury who want to keep training"
          disabled={disabled}
        />
      </Field>
      <Field
        label="What you sell"
        optional
        error={errors.offer}
        hint="Your main offer and its price, in a sentence or two."
        labelAction={<Count value={value.offer} max={BUSINESS_LIMITS.offer} />}
        className="sm:col-span-2"
      >
        <Textarea
          name="offer"
          rows={3}
          value={value.offer}
          onChange={(event) => onChange({ offer: event.target.value })}
          maxLength={BUSINESS_LIMITS.offer}
          placeholder="e.g. A six-week return-to-running programme: assessment, weekly sessions and a training plan"
          disabled={disabled}
        />
      </Field>
      <Field label="Stage" optional error={errors.stage} className={includeGoals ? undefined : 'sm:col-span-2 sm:max-w-sm'}>
        <Select
          name="stage"
          value={value.stage}
          onChange={(event) => onChange({ stage: event.target.value as BusinessProfile['stage'] })}
          options={STAGE_OPTIONS}
          disabled={disabled}
        />
      </Field>
      {includeGoals ? (
        <Field
          label="Your goal"
          optional
          error={errors.goals}
          hint="What you want marketing to do for you in the next few months."
          labelAction={<Count value={value.goals} max={BUSINESS_LIMITS.goals} />}
          className="sm:col-span-2"
        >
          <Textarea
            name="goals"
            rows={3}
            value={value.goals}
            onChange={(event) => onChange({ goals: event.target.value })}
            maxLength={BUSINESS_LIMITS.goals}
            placeholder="e.g. Fill the programme every month without relying on referrals"
            disabled={disabled}
          />
        </Field>
      ) : null}
    </div>
  );
}
