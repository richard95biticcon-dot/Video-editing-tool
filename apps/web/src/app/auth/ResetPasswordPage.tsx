import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CircleCheck, LinkIcon } from 'lucide-react';
import type { PasswordResetStatus } from '@guild/shared';
import { api, errorMessage, fieldErrors, type ApiError } from '@/lib/api.ts';
import { useSupportEmail } from '@/lib/config.ts';
import { Alert, Button, EmptyState, ErrorState, Field, PageLoader, PasswordInput } from '@/ui';
import { AuthLayout } from './AuthLayout.tsx';
import { PASSWORD_MIN_LENGTH } from './validation.ts';

type Errors = Partial<Record<'newPassword' | 'confirm', string>>;

const LINK = 'font-semibold text-brand-text underline decoration-brand-text/40 underline-offset-4 hover:decoration-current';

/**
 * /reset/:token — where a one-time reset link leads. An admin of the community issues the link (the product
 * sends no email); here the member chooses a new password. A link works once, for 24 hours.
 */
export default function ResetPasswordPage() {
  const { token = '' } = useParams();
  const supportEmail = useSupportEmail();
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [spent, setSpent] = useState(false);

  const check = useQuery<PasswordResetStatus, ApiError>({
    queryKey: ['auth', 'reset', token],
    queryFn: ({ signal }) => api.get<PasswordResetStatus>(`/auth/reset/${encodeURIComponent(token)}`, { signal }),
    // The answer changes the moment the link is used: never show a remembered one.
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const found: Errors = {};
    if (!newPassword) found.newPassword = 'Choose a new password';
    else if (newPassword.length < PASSWORD_MIN_LENGTH) found.newPassword = `Use at least ${PASSWORD_MIN_LENGTH} characters`;
    if (!found.newPassword && confirm !== newPassword) found.confirm = 'The two passwords are not the same';
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    try {
      await api.post<unknown>('/auth/reset', { token, newPassword });
      setDone(true);
    } catch (error) {
      const reported = fieldErrors(error);
      if (reported.token) setSpent(true);
      else if (reported.newPassword) setErrors({ newPassword: reported.newPassword });
      else setFormError(errorMessage(error));
      setSubmitting(false);
    }
  };

  let body;
  if (done) {
    body = (
      <EmptyState
        size="sm"
        icon={CircleCheck}
        title="Your password has been changed"
        description="You have been signed out everywhere. Sign in with your new password to carry on."
        action={{ label: 'Sign in', to: '/login' }}
        className="rounded-xl border border-line bg-surface"
      />
    );
  } else if (check.isPending) {
    body = <PageLoader className="min-h-48" label="Checking your link" />;
  } else if (check.isError) {
    body = <ErrorState size="sm" title="We could not check this link" error={check.error} onRetry={() => void check.refetch()} />;
  } else if (!check.data.valid || spent) {
    body = (
      <EmptyState
        size="sm"
        icon={LinkIcon}
        title="This reset link no longer works"
        description={
          <>
            A reset link works once and for 24 hours. Ask an admin of the community for a new one: write to{' '}
            <a className={LINK} href={`mailto:${supportEmail}`}>
              {supportEmail}
            </a>{' '}
            from the address on your account.
          </>
        }
        action={{ label: 'Back to sign in', to: '/login' }}
        className="rounded-xl border border-line bg-surface"
      />
    );
  } else {
    body = (
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="flex flex-col gap-5">
        {formError ? <Alert tone="danger">{formError}</Alert> : null}
        <Field label="New password" error={errors.newPassword} hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}>
          <PasswordInput name="newPassword" autoComplete="new-password" autoFocus value={newPassword} onChange={(event) => setNewPassword(event.target.value)} />
        </Field>
        <Field label="Repeat the new password" error={errors.confirm}>
          <PasswordInput name="confirm" autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} />
        </Field>
        <Button type="submit" size="lg" fullWidth loading={submitting} iconRight={ArrowRight} className="mt-1">
          Change password
        </Button>
        <p className="text-caption text-muted">Changing your password signs you out on every device.</p>
      </form>
    );
  }

  return (
    <AuthLayout
      eyebrow="Reset your password"
      title="Choose a new password."
      description="This link was issued for your account by an admin of the community."
      footer={
        done ? (
          <>Every device that was signed in to your account now needs the new password.</>
        ) : (
          <>
            Remembered it?{' '}
            <Link to="/login" className={LINK}>
              Sign in
            </Link>
          </>
        )
      }
    >
      {body}
    </AuthLayout>
  );
}
