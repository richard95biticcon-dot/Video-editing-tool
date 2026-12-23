import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ExternalLink } from 'lucide-react';
import { PROFILE_LIMITS } from '@guild/shared/onboarding';
import { errorMessage } from '@/lib/api.ts';
import { useMe } from '@/lib/auth.tsx';
import { Avatar, Button, Field, Input, Spinner, Textarea, useToast } from '@/ui';
import { SettingsCard } from '../components/SettingsCard.tsx';
import { SettingsHub } from '../components/SettingsHub.tsx';
import { focusFirstInvalid, useHandleAvailability, useImageProbe } from '../lib/hooks.ts';
import { useSaveMe } from '../lib/useSaveMe.ts';
import {
  PROFILE_FIELDS,
  normalizeHandle,
  profilePatch,
  profileValuesOf,
  serverFieldErrors,
  validateAvatarUrl,
  validateProfile,
  type FieldErrors,
  type ProfileValues,
} from '../lib/validation.ts';

type FieldName = keyof ProfileValues;

/** /settings/profile — how the member appears to everyone else: name, handle, headline, bio and picture. */
export default function ProfileSettingsPage() {
  const user = useMe();
  const toast = useToast();
  const { save, saving } = useSaveMe();
  const form = useRef<HTMLDivElement>(null);

  // `draft` is null while the form shows what is saved, so a change made elsewhere (another device) appears here too.
  const [draft, setDraft] = useState<ProfileValues | null>(null);
  const [shown, setShown] = useState<ReadonlySet<FieldName>>(new Set());
  const [serverErrors, setServerErrors] = useState<FieldErrors<FieldName>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState(0);

  const saved = profileValuesOf(user);
  const values = draft ?? saved;
  const patch = profilePatch(values, user);
  const dirty = Object.keys(patch).length > 0;

  const availability = useHandleAvailability(values.handle, user);
  const picture = useImageProbe(values.avatarUrl);
  const found = validateProfile(values);
  if (!found.handle && availability === 'taken') found.handle = 'That handle is already taken';

  useEffect(() => {
    if (focusRequest > 0) focusFirstInvalid(form.current);
  }, [focusRequest]);

  const set = (field: FieldName, value: string) => {
    setDraft({ ...values, [field]: value });
    if (serverErrors[field]) setServerErrors(({ [field]: _cleared, ...rest }) => rest);
    setFormError(null);
  };
  const reset = () => {
    setDraft(null);
    setShown(new Set());
    setServerErrors({});
    setFormError(null);
  };
  const show = (field: FieldName) => setShown((current) => (current.has(field) ? current : new Set(current).add(field)));

  /** The handle reports problems as it is typed; the other fields wait until the member has left them. */
  const errorFor = (field: FieldName): string | undefined => {
    if (serverErrors[field]) return serverErrors[field];
    if (field === 'handle') return values.handle !== user.handle ? found.handle : undefined;
    return shown.has(field) ? found[field] : undefined;
  };

  const submit = async () => {
    setShown(new Set(PROFILE_FIELDS));
    setFormError(null);
    if (Object.keys(found).length > 0) {
      setFocusRequest((count) => count + 1);
      return;
    }
    const outcome = await save(patch);
    if (outcome.ok) {
      reset();
      toast.success('Profile saved');
      return;
    }
    // A refused save names its field (a handle taken a moment ago, a link the server will not accept).
    const fields = serverFieldErrors(outcome.error, PROFILE_FIELDS);
    if (Object.keys(fields).length > 0) {
      setServerErrors(fields);
      setFocusRequest((count) => count + 1);
    } else {
      setFormError(errorMessage(outcome.error));
    }
  };

  const previewUrl = validateAvatarUrl(values.avatarUrl) === null ? values.avatarUrl.trim() || null : null;

  let handleHint: ReactNode = 'Your address in the community. 3-24 lowercase letters, numbers or underscores.';
  if (values.handle !== user.handle && !found.handle) {
    if (availability === 'checking') {
      handleHint = (
        <span className="inline-flex items-center gap-1.5">
          <Spinner size="sm" label={null} /> Checking whether @{values.handle} is free
        </span>
      );
    } else if (availability === 'available') {
      handleHint = <span className="font-medium text-success-text">@{values.handle} is available.</span>;
    } else if (availability === 'unknown') {
      handleHint = 'We could not check that handle right now. You can still try to save it.';
    }
  }

  let pictureHint: ReactNode =
    'Pictures are added by link: there is no upload from your phone or computer. Paste the https:// address of a square image that is already online, or leave this empty to show your initials.';
  if (picture === 'failed') pictureHint = <span className="font-medium text-warning-text">We could not load a picture from that link. Check that it points straight at an image file.</span>;
  else if (picture === 'loaded') pictureHint = <span className="font-medium text-success-text">Picture found. This is how it will look.</span>;

  return (
    <div className="flex flex-col gap-6">
      <SettingsCard
        title="Public profile"
        description="This is what other members see next to your posts, on the leaderboard and on your profile page."
        onSubmit={() => void submit()}
        saving={saving}
        dirty={dirty}
        formError={formError}
        submitLabel="Save profile"
        footer={
          dirty && !saving ? (
            <Button variant="ghost" size="sm" onClick={reset}>
              Discard
            </Button>
          ) : null
        }
      >
        <div ref={form} className="flex flex-col gap-5">
          <div className="flex items-center gap-4 rounded-lg bg-wash p-4">
            <Avatar name={values.name.trim() || user.name} src={previewUrl} seed={user.id} size="xl" decorative />
            <div className="min-w-0">
              <p className="truncate text-subheading text-fg">{values.name.trim() || user.name}</p>
              <p className="truncate text-caption text-muted">@{values.handle || user.handle}</p>
              {values.headline.trim() ? <p className="mt-1 line-clamp-2 text-caption text-fg">{values.headline.trim()}</p> : null}
              <Button to={`/u/${user.handle}`} variant="link" size="sm" iconRight={ExternalLink} className="mt-1 h-auto py-1">
                View your public profile
              </Button>
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Name" required error={errorFor('name')}>
              <Input name="name" autoComplete="name" value={values.name} maxLength={PROFILE_LIMITS.name} onChange={(event) => set('name', event.target.value)} onBlur={() => show('name')} />
            </Field>
            <Field label="Handle" required error={errorFor('handle')} hint={handleHint}>
              <Input
                name="handle"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                leading={<span aria-hidden="true">@</span>}
                value={values.handle}
                maxLength={PROFILE_LIMITS.handleMax + 8}
                onChange={(event) => set('handle', normalizeHandle(event.target.value))}
              />
            </Field>
          </div>

          <Field
            label="Headline"
            optional
            error={errorFor('headline')}
            hint="One line on what you do: your role, your niche or what you are building."
            labelAction={<span aria-hidden="true">{values.headline.length} / {PROFILE_LIMITS.headline}</span>}
          >
            <Input name="headline" value={values.headline} maxLength={PROFILE_LIMITS.headline} onChange={(event) => set('headline', event.target.value)} onBlur={() => show('headline')} />
          </Field>

          <Field
            label="Bio"
            optional
            error={errorFor('bio')}
            hint="What you are working on and what you would like feedback on. It helps people give you useful answers."
            labelAction={<span aria-hidden="true">{values.bio.length} / {PROFILE_LIMITS.bio}</span>}
          >
            <Textarea name="bio" rows={5} value={values.bio} maxLength={PROFILE_LIMITS.bio} onChange={(event) => set('bio', event.target.value)} onBlur={() => show('bio')} />
          </Field>

          <Field label="Picture link" optional error={errorFor('avatarUrl')} hint={pictureHint}>
            <Input
              name="avatarUrl"
              type="url"
              inputMode="url"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="https://"
              value={values.avatarUrl}
              maxLength={PROFILE_LIMITS.avatarUrl}
              onChange={(event) => set('avatarUrl', event.target.value)}
              onBlur={() => show('avatarUrl')}
            />
          </Field>
        </div>
      </SettingsCard>

      <SettingsHub />
    </div>
  );
}
