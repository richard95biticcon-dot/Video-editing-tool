import { useId, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { BRAND } from '@guild/shared';
import { errorMessage, fieldErrors, isApiError } from '@/lib/api.ts';
import { RedirectIfAuthenticated, postAuthPath, useAuth } from '@/lib/auth.tsx';
import { useConfig, useSupportEmail } from '@/lib/config.ts';
import { Alert, Button, Field, Input, PasswordInput } from '@/ui';
import { AuthLayout } from './AuthLayout.tsx';
import { EMAIL_RE } from './validation.ts';

type Errors = Partial<Record<'email' | 'password', string>>;

function validate(email: string, password: string): Errors {
  const errors: Errors = {};
  if (!email.trim()) errors.email = 'Enter your email address';
  else if (!EMAIL_RE.test(email.trim())) errors.email = 'That does not look like an email address';
  if (!password) errors.password = 'Enter your password';
  return errors;
}

export default function LoginPage() {
  const { login } = useAuth();
  const config = useConfig();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('next');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showRecovery, setShowRecovery] = useState(false);
  const recoveryId = useId();
  const supportEmail = useSupportEmail();

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const found = validate(email, password);
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    try {
      const user = await login({ email: email.trim().toLowerCase(), password });
      navigate(postAuthPath(user, next), { replace: true });
    } catch (error) {
      const fields = fieldErrors(error) as Errors;
      if (isApiError(error, 'bad_request') && (fields.email || fields.password)) setErrors(fields);
      else if (isApiError(error, 'unauthorized')) setFormError(error.message || 'That email and password do not match an account.');
      else setFormError(errorMessage(error));
      setSubmitting(false);
    }
  };

  const registrationOpen = config.data?.registrationOpen ?? true;

  return (
    <RedirectIfAuthenticated next={next}>
      <AuthLayout
        eyebrow="Sign in"
        title="Welcome back."
        description="Pick up where you left off."
        footer={
          registrationOpen ? (
            <>
              New to {BRAND.name}?{' '}
              <Link to={next ? `/register?next=${encodeURIComponent(next)}` : '/register'} className="font-semibold text-brand-text underline decoration-brand-text/40 underline-offset-4 hover:decoration-current">
                Create an account
              </Link>
            </>
          ) : (
            <>New memberships are closed at the moment.</>
          )
        }
      >
        <form onSubmit={(event) => void onSubmit(event)} noValidate className="flex flex-col gap-5">
          {formError ? <Alert tone="danger">{formError}</Alert> : null}
          <Field label="Email" error={errors.email}>
            <Input
              type="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
            />
          </Field>
          <Field label="Password" error={errors.password}>
            <PasswordInput name="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} />
          </Field>
          <Button type="submit" size="lg" fullWidth loading={submitting} iconRight={ArrowRight} className="mt-1">
            Sign in
          </Button>
          <div>
            <Button type="button" variant="link" aria-expanded={showRecovery} aria-controls={recoveryId} onClick={() => setShowRecovery((open) => !open)}>
              Forgot your password?
            </Button>
            <div id={recoveryId} hidden={!showRecovery} className="mt-3">
              <Alert tone="info" title="How to get back in">
                {BRAND.name} does not send email, so there is no automatic reset. An admin of this community can issue you a one-time reset link,
                valid for 24 hours, that lets you choose a new password. Write to{' '}
                <a className="font-semibold underline underline-offset-2" href={`mailto:${supportEmail}`}>
                  {supportEmail}
                </a>{' '}
                from the address on your account and ask for one.
              </Alert>
            </div>
          </div>
        </form>
      </AuthLayout>
    </RedirectIfAuthenticated>
  );
}
