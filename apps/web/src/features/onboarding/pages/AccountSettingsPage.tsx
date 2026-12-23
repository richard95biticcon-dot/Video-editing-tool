import { useEffect, useRef, useState, type FormEvent } from 'react';
import { LogOut, Trash2 } from 'lucide-react';
import { BRAND, planFor } from '@guild/shared';
import { useSignOut } from '@/app/shell/AvatarMenu.tsx';
import { PASSWORD_MIN_LENGTH } from '@/app/auth/validation.ts';
import { api, errorMessage } from '@/lib/api.ts';
import { useMe } from '@/lib/auth.tsx';
import { Alert, Badge, Button, Dialog, Field, Input, PasswordInput, formatDate, useToast } from '@/ui';
import { SettingsCard } from '../components/SettingsCard.tsx';
import { focusFirstInvalid, useSupportEmail } from '../lib/hooks.ts';
import { serverFieldErrors, validatePasswordChange, type FieldErrors, type PasswordValues } from '../lib/validation.ts';

const EMPTY: PasswordValues = { currentPassword: '', newPassword: '', confirmPassword: '' };
const PASSWORD_FIELDS = ['currentPassword', 'newPassword', 'confirmPassword'] as const;
const LINK = 'font-semibold text-brand-text underline decoration-brand-text/40 underline-offset-4 hover:decoration-current';

function PasswordCard() {
  const user = useMe();
  const toast = useToast();
  const form = useRef<HTMLDivElement>(null);
  const [values, setValues] = useState<PasswordValues>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors<keyof PasswordValues>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [focusRequest, setFocusRequest] = useState(0);

  useEffect(() => {
    if (focusRequest > 0) focusFirstInvalid(form.current);
  }, [focusRequest]);

  const set = (field: keyof PasswordValues) => (event: { target: { value: string } }) => {
    setValues((current) => ({ ...current, [field]: event.target.value }));
    if (errors[field]) setErrors(({ [field]: _cleared, ...rest }) => rest);
  };

  const submit = async () => {
    const found = validatePasswordChange(values);
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) {
      setFocusRequest((count) => count + 1);
      return;
    }
    setSaving(true);
    try {
      await api.post<unknown>('/me/password', { currentPassword: values.currentPassword, newPassword: values.newPassword });
      setValues(EMPTY);
      toast.success('Password changed', 'Your other devices have been signed out.');
    } catch (error) {
      const fields = serverFieldErrors(error, PASSWORD_FIELDS);
      if (Object.keys(fields).length > 0) {
        setErrors(fields);
        setFocusRequest((count) => count + 1);
      } else {
        setFormError(errorMessage(error));
      }
    } finally {
      setSaving(false);
    }
  };

  const dirty = values.currentPassword !== '' || values.newPassword !== '' || values.confirmPassword !== '';

  return (
    <SettingsCard
      title="Password"
      description="Changing your password signs you out everywhere except this device."
      onSubmit={() => void submit()}
      saving={saving}
      dirty={dirty}
      formError={formError}
      submitLabel="Change password"
    >
      <div ref={form} className="flex max-w-md flex-col gap-5">
        {/* Lets a password manager attach the new password to the right account. */}
        <input type="email" name="username" autoComplete="username" value={user.email} readOnly hidden />
        <Field label="Current password" error={errors.currentPassword}>
          <PasswordInput name="currentPassword" autoComplete="current-password" value={values.currentPassword} onChange={set('currentPassword')} />
        </Field>
        <Field label="New password" error={errors.newPassword} hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}>
          <PasswordInput name="newPassword" autoComplete="new-password" value={values.newPassword} onChange={set('newPassword')} />
        </Field>
        <Field label="Repeat the new password" error={errors.confirmPassword}>
          <PasswordInput name="confirmPassword" autoComplete="new-password" value={values.confirmPassword} onChange={set('confirmPassword')} />
        </Field>
      </div>
    </SettingsCard>
  );
}

/** What closing an account erases. Each line is something the server does when DELETE /api/me succeeds. */
const REMOVED: ReadonlyArray<string> = [
  'Your name, handle, email address, picture, headline, bio and business profile are erased. Where you appeared, people see "Deleted member".',
  'Your conversations with the AI coach, and the API key you connected if you connected one, are deleted.',
  'You are signed out on every device and this account can never be signed in to again.',
  'A plan you pay for by card is cancelled, so nothing further is charged.',
  'Your seats at upcoming events are given back, and notifications that told other members about you are withdrawn.',
];

/** What is kept, and how it looks afterwards. */
const KEPT: ReadonlyArray<string> = [
  'Messages you sent stay in the conversations of the people you wrote to, marked as from "Deleted member".',
  'Your posts and comments are hidden from other members. They stay on record for the moderators, attributed to "Deleted member".',
  'Your lesson progress, points and badges stay on record with the anonymous account and are no longer shown to members.',
];

/** Closing the account for good: what goes, what stays, then the password as confirmation. */
function CloseAccountCard() {
  const signOut = useSignOut();
  const toast = useToast();
  const user = useMe();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const [focusRequest, setFocusRequest] = useState(0);

  // The password field sits below the two lists: a problem with it must scroll it into view, not hide under the fold.
  useEffect(() => {
    if (focusRequest > 0) focusFirstInvalid(form.current);
  }, [focusRequest]);

  const cancel = () => {
    if (closing) return;
    setOpen(false);
    setPassword('');
    setFieldError(undefined);
    setFormError(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (closing) return;
    setFormError(null);
    if (password === '') {
      setFieldError('Enter your password to confirm');
      setFocusRequest((count) => count + 1);
      return;
    }
    setClosing(true);
    try {
      await api.delete<unknown>('/me', { body: { password } });
    } catch (error) {
      const field = serverFieldErrors(error, ['password'] as const).password;
      if (field) {
        setFieldError(field);
        setFocusRequest((count) => count + 1);
      } else {
        setFormError(errorMessage(error));
        form.current?.scrollIntoView({ block: 'start' });
      }
      setClosing(false);
      return;
    }
    // The server has already ended every session; this clears what the device still holds and leaves the app.
    await signOut();
    toast.success('Your account is closed', 'You have been signed out.');
  };

  return (
    <SettingsCard
      title="Close my account"
      description={`Closes your ${BRAND.name} account for good and erases what identifies you. This cannot be undone.`}
    >
      <Button variant="danger" icon={Trash2} onClick={() => setOpen(true)}>
        Close my account
      </Button>
      <Dialog
        open={open}
        onClose={cancel}
        title="Close your account?"
        description="This cannot be undone, by you or by the team. Read what happens first."
        dismissable={!closing}
        footer={
          <>
            <Button variant="ghost" onClick={cancel} disabled={closing}>
              Keep my account
            </Button>
            <Button type="submit" form="close-account-form" variant="danger" loading={closing}>
              Close my account for good
            </Button>
          </>
        }
      >
        <form ref={form} id="close-account-form" onSubmit={(event) => void submit(event)} noValidate className="flex flex-col gap-5">
          {formError ? <Alert tone="danger">{formError}</Alert> : null}
          <section aria-labelledby="close-removed-title">
            {/* Focus starts on the explanation, not on the password field: on a phone the keyboard would cover what must be read first. */}
            <h3 id="close-removed-title" tabIndex={-1} data-autofocus="" className="text-subheading text-fg outline-none">
              What is removed
            </h3>
            <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-sm text-muted">
              {REMOVED.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="close-kept-title">
            <h3 id="close-kept-title" className="text-subheading text-fg">
              What stays
            </h3>
            <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-sm text-muted">
              {KEPT.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
          {/* Lets a password manager offer the right password. */}
          <input type="email" name="username" autoComplete="username" value={user.email} readOnly hidden />
          <Field label="Your password" error={fieldError} hint="Enter it to confirm that it is you.">
            <PasswordInput
              name="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                setFieldError(undefined);
              }}
            />
          </Field>
        </form>
      </Dialog>
    </SettingsCard>
  );
}

/** /settings/account — the sign-in details: the email on the account, the password, signing out, and closing the account. */
export default function AccountSettingsPage() {
  const user = useMe();
  const signOut = useSignOut();
  const supportEmail = useSupportEmail();
  const [signingOut, setSigningOut] = useState(false);
  const plan = planFor(user.tier);

  return (
    <div className="flex flex-col gap-6">
      <SettingsCard title="Email" description="The address you sign in with. Other members never see it.">
        <div className="flex max-w-md flex-col gap-4">
          <Field
            label="Email address"
            hint={
              <>
                You cannot change this address yourself: an admin of the community does it for you. Write to{' '}
                <a className={LINK} href={`mailto:${supportEmail}`}>
                  {supportEmail}
                </a>{' '}
                from this address and say which one you want to use.
              </>
            }
          >
            <Input type="email" name="email" value={user.email} readOnly autoComplete="email" />
          </Field>
          <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm">
            <dt className="text-muted">Member since</dt>
            <dd className="font-medium text-fg">{formatDate(user.joinedAt)}</dd>
            <dt className="text-muted">Plan</dt>
            <dd>
              <Badge tone={user.tier === 'free' ? 'neutral' : 'gold'}>{plan.name}</Badge>
            </dd>
            {user.role !== 'member' ? (
              <>
                <dt className="text-muted">Role</dt>
                <dd>
                  <Badge tone="brand">{user.role === 'admin' ? 'Admin' : 'Moderator'}</Badge>
                </dd>
              </>
            ) : null}
          </dl>
        </div>
      </SettingsCard>

      <PasswordCard />

      <SettingsCard title="Sign out" description="Signs you out on this device. Your progress, posts and settings stay on your account.">
        <Button
          variant="secondary"
          icon={LogOut}
          loading={signingOut}
          onClick={() => {
            setSigningOut(true);
            void signOut();
          }}
        >
          Sign out
        </Button>
      </SettingsCard>

      <CloseAccountCard />
    </div>
  );
}
