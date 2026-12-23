import { useState } from 'react';
import { WEEKLY_GOAL_MAX, WEEKLY_GOAL_MIN, WEEKLY_GOAL_PRESETS } from '@guild/shared/onboarding';
import { Field, Input, RadioGroup, formatDuration, type RadioOption } from '@/ui';

export interface WeeklyGoalPickerProps {
  /** Lessons per week, as text (so a half-typed number is representable). */
  value: string;
  onChange: (value: string) => void;
  /** Validation message for the member's own number. */
  error?: string;
  /** Average reading time of one lesson in this library, in minutes: turns a goal into time. 0 hides the estimate. */
  averageMinutes?: number;
  disabled?: boolean;
}

const CUSTOM = 'custom';
const PRESET_VALUES = WEEKLY_GOAL_PRESETS.map((preset) => String(preset.value));

/** How much reading a weekly goal is, from the real average lesson length: "about 45 min a week". */
export function weeklyTime(lessons: number, averageMinutes: number): string | null {
  if (!Number.isFinite(lessons) || lessons <= 0 || averageMinutes <= 0) return null;
  return `about ${formatDuration(lessons * averageMinutes)} of reading a week`;
}

/** The weekly goal: a few sensible paces as radio cards, or the member's own number. */
export function WeeklyGoalPicker({ value, onChange, error, averageMinutes = 0, disabled = false }: WeeklyGoalPickerProps) {
  const [custom, setCustom] = useState(() => !PRESET_VALUES.includes(value.trim()));
  const selected = custom ? CUSTOM : value.trim();

  const options: RadioOption[] = [
    ...WEEKLY_GOAL_PRESETS.map((preset) => {
      const time = weeklyTime(preset.value, averageMinutes);
      return {
        value: String(preset.value),
        label: `${preset.label}: ${preset.value} lessons a week`,
        description: time ? `${preset.description} That is ${time}.` : preset.description,
      };
    }),
    { value: CUSTOM, label: 'My own number', description: `Anything from ${WEEKLY_GOAL_MIN} to ${WEEKLY_GOAL_MAX} lessons a week.` },
  ];

  const customTime = custom && /^\d+$/.test(value.trim()) ? weeklyTime(Number(value.trim()), averageMinutes) : null;

  return (
    <div className="flex flex-col gap-4">
      <RadioGroup
        label="Lessons per week"
        hideLabel
        variant="cards"
        columns={2}
        value={selected}
        disabled={disabled}
        options={options}
        onValueChange={(next) => {
          if (next === CUSTOM) {
            setCustom(true);
            return;
          }
          setCustom(false);
          onChange(next);
        }}
      />
      {custom ? (
        <Field
          label="Lessons per week"
          error={error}
          hint={customTime ? `That is ${customTime}.` : `A whole number from ${WEEKLY_GOAL_MIN} to ${WEEKLY_GOAL_MAX}.`}
          className="max-w-xs"
        >
          <Input
            name="weeklyGoal"
            inputMode="numeric"
            autoComplete="off"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            maxLength={3}
            disabled={disabled}
          />
        </Field>
      ) : null}
    </div>
  );
}
