import { useState, type FormEvent } from 'react';
import { PLANS, type Tier } from '@guild/shared';
import { COMMUNITY_LIMITS, CreateSpaceSchema, SPACE_ICONS, type Space, type SpaceIcon } from '@guild/shared/community';
import { errorMessage, fieldErrors } from '@/lib/api.ts';
import { cn } from '@/lib/cn.ts';
import { Alert, Button, Dialog, Field, Input, Select, Textarea, useToast } from '@/ui';
import { useSaveSpace } from '../api.ts';
import { spaceIconOf } from './bits.tsx';

const TIER_OPTIONS = PLANS.map((plan) => ({ value: plan.tier, label: plan.tier === 'free' ? 'Every member' : `${plan.name} members and above` }));

const ICON_LABELS: Record<SpaceIcon, string> = {
  messages: 'Conversation',
  hand: 'Wave',
  trophy: 'Trophy',
  help: 'Question mark',
  'search-check': 'Magnifier',
  tag: 'Price tag',
  magnet: 'Magnet',
  pen: 'Pen',
  megaphone: 'Megaphone',
  share: 'Share',
  handshake: 'Handshake',
  briefcase: 'Briefcase',
  gem: 'Gem',
  crown: 'Crown',
  lightbulb: 'Lightbulb',
  rocket: 'Rocket',
  chart: 'Chart',
  target: 'Target',
};

type Errors = Partial<Record<'name' | 'description' | 'slug', string>>;

export interface SpaceSettingsProps {
  open: boolean;
  onClose: () => void;
  /** The space to edit; omit to create one. */
  space?: Space;
  onSaved?: (space: Space) => void;
}

/** Admins: create a space, or change the name, description, icon and plan of an existing one. */
export function SpaceSettings({ open, onClose, space, onSaved }: SpaceSettingsProps) {
  const [name, setName] = useState(space?.name ?? '');
  const [description, setDescription] = useState(space?.description ?? '');
  const [icon, setIcon] = useState<SpaceIcon>(space?.icon ?? 'messages');
  const [minTier, setMinTier] = useState<Tier>(space?.minTier ?? 'free');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const save = useSaveSpace(space?.slug);
  const toast = useToast();

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (save.isPending) return;
    setFormError(null);
    const parsed = CreateSpaceSchema.safeParse({ name, description, icon, minTier });
    if (!parsed.success) {
      const found: Errors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if ((field === 'name' || field === 'description') && !found[field]) found[field] = issue.message;
      }
      setErrors(found);
      return;
    }
    setErrors({});
    save.mutate(parsed.data, {
      onSuccess: (saved) => {
        onClose();
        toast.success(space ? 'Space updated' : 'Space created', saved.name);
        onSaved?.(saved);
      },
      onError: (error) => {
        const reported = fieldErrors(error) as Errors;
        if (reported.name || reported.description || reported.slug) setErrors({ ...reported, name: reported.name ?? reported.slug });
        else setFormError(errorMessage(error));
      },
    });
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={space ? `Edit ${space.name}` : 'New space'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => submit()} loading={save.isPending}>
            {space ? 'Save changes' : 'Create space'}
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {formError ? <Alert tone="danger">{formError}</Alert> : null}
        <Field label="Name" error={errors.name}>
          <Input value={name} onChange={(event) => setName(event.target.value)} maxLength={COMMUNITY_LIMITS.spaceNameMax} data-autofocus="" />
        </Field>
        <Field label="Description" error={errors.description} hint="One line that tells members what belongs here.">
          <Textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={COMMUNITY_LIMITS.spaceDescriptionMax} rows={2} />
        </Field>
        <fieldset className="min-w-0">
          <legend className="mb-2 text-sm font-semibold text-fg">Icon</legend>
          <div className="flex flex-wrap gap-1.5">
            {SPACE_ICONS.map((value) => {
              const Icon = spaceIconOf(value);
              const selected = value === icon;
              return (
                <label
                  key={value}
                  title={ICON_LABELS[value]}
                  className={cn(
                    'grid size-11 cursor-pointer place-items-center rounded-lg border transition-colors duration-(--duration-fast)',
                    'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring',
                    selected ? 'border-brand bg-brand-soft text-brand-text' : 'border-line-strong text-muted hover:bg-wash hover:text-fg',
                  )}
                >
                  <input type="radio" name="space-icon" value={value} checked={selected} onChange={() => setIcon(value)} className="sr-only" aria-label={ICON_LABELS[value]} />
                  <Icon className="size-5" aria-hidden="true" />
                </label>
              );
            })}
          </div>
        </fieldset>
        <Field label="Who can read and post" hint={space && minTier !== space.minTier ? 'Posts already in this space follow the new setting at once.' : undefined}>
          <Select value={minTier} onChange={(event) => setMinTier(event.target.value as Tier)} options={TIER_OPTIONS} />
        </Field>
        <button type="submit" hidden tabIndex={-1} aria-hidden="true" />
      </form>
    </Dialog>
  );
}
