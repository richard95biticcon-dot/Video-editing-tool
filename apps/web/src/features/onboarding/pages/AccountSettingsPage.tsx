import { useEffect, useRef, useState } from 'react';
import { LogOut } from 'lucide-react';
import { BRAND, planFor } from '@guild/shared';
import { useSignOut } from '@/app/shell/AvatarMenu.tsx';
import { PASSWORD_MIN_LENGTH } from '@/app/auth/validation.ts';
import { api, errorMessage } from '@/lib/api.ts';
import { useMe } from '@/lib/auth.tsx';
import { Badge, Button, Field, Input, PasswordInput, formatDate, useToast } from '@/ui';
import { SettingsCard } from '../components/SettingsCard.tsx';
import { focusFirstInvalid } from '../lib/hooks.ts';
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

/** /settings/account — the sign-in details: the email on the account, the password, and signing out. */
export default function AccountSettingsPage() {
  const user = useMe();
  const signOut = useSignOut();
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
                To change the address on your account, or to close your account, write to{' '}
                <a className={LINK} href={`mailto:${BRAND.supportEmail}`}>
                  {BRAND.supportEmail}
                </a>{' '}
                from this address.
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
    </div>
  );
}
