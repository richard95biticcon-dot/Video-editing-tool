import { Fragment, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, DoorClosed } from 'lucide-react';
import { BRAND, type RegisterInput } from '@guild/shared';
import { errorMessage, fieldErrors, isApiError } from '@/lib/api.ts';
import { RedirectIfAuthenticated, postAuthPath, useAuth } from '@/lib/auth.tsx';
import { useConfig } from '@/lib/config.ts';
import { Alert, Button, EmptyState, ErrorState, Field, Input, PageLoader, PasswordInput } from '@/ui';
import { AuthLayout } from './AuthLayout.tsx';
import { EMAIL_RE, PASSWORD_MIN_LENGTH } from './validation.ts';

const FIELD_NAMES = ['name', 'email', 'password', 'inviteCode', 'setupCode'] as const;
type FieldName = (typeof FIELD_NAMES)[number];
type Errors = Partial<Record<FieldName, string>>;

function validate(values: Record<FieldName, string>, inviteOnly: boolean, setupRequired: boolean): Errors {
  const errors: Errors = {};
  if (!values.name.trim()) errors.name = 'Enter your name';
  else if (values.name.trim().length > 80) errors.name = 'Use 80 characters or fewer';
  if (!values.email.trim()) errors.email = 'Enter your email address';
  else if (!EMAIL_RE.test(values.email.trim())) errors.email = 'That does not look like an email address';
  if (!values.password) errors.password = 'Choose a password';
  else if (values.password.length < PASSWORD_MIN_LENGTH) errors.password = `Use at least ${PASSWORD_MIN_LENGTH} characters`;
  if (inviteOnly && !values.inviteCode.trim()) errors.inviteCode = 'Enter the invite code you were given';
  if (setupRequired && !values.setupCode.trim()) errors.setupCode = 'Enter the setup code from the server log';
  return errors;
}

/**
 * What a new member agrees to. The Terms and the Privacy Policy are the operator's own documents: they are
 * named only once the operator has published them, because nobody can agree to a page that does not exist.
 */
function agreements(legal: { terms: boolean; privacy: boolean } | undefined): { to: string; label: string }[] {
  return [
    ...(legal?.terms ? [{ to: '/terms', label: 'Terms' }] : []),
    ...(legal?.privacy ? [{ to: '/privacy', label: 'Privacy Policy' }] : []),
    { to: '/guidelines', label: 'Community Guidelines' },
  ];
}

const LINK = 'font-semibold text-brand-text underline decoration-brand-text/40 underline-offset-4 hover:decoration-current';

export default function RegisterPage() {
  const { register } = useAuth();
  const config = useConfig();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('next');

  const [values, setValues] = useState<Record<FieldName, string>>({
    name: '',
    email: '',
    password: '',
    inviteCode: params.get('invite') ?? '',
    setupCode: params.get('setup') ?? '',
  });
  const [errors, setErrors] = useState<Errors>({});
  // Set when the server answered about a code this page was not showing a field for (the registration rules
  // changed after the page loaded): the field appears, so the message has a place and the visitor can act on it.
  const [revealed, setRevealed] = useState<{ inviteCode?: boolean; setupCode?: boolean }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const inviteOnly = config.data?.inviteOnly ?? false;
  // Someone who followed an invite link sees the code they are joining with, even when anyone may join.
  const cameWithInvite = params.has('invite');
  // A hosted server that nobody has set up yet: the first account is its admin and needs the code from the log.
  const setupRequired = config.data?.setupRequired === true;
  const showInvite = inviteOnly || cameWithInvite || revealed.inviteCode === true;
  const showSetup = setupRequired || revealed.setupCode === true;
  const legal = config.data?.legal;
  const set = (field: FieldName) => (event: { target: { value: string } }) => setValues((current) => ({ ...current, [field]: event.target.value }));

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const found = validate(values, inviteOnly, setupRequired);
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) return;

    const input: RegisterInput = { name: values.name.trim(), email: values.email.trim().toLowerCase(), password: values.password };
    if (showInvite && values.inviteCode.trim()) input.inviteCode = values.inviteCode.trim();
    if (showSetup && values.setupCode.trim()) input.setupCode = values.setupCode.trim();

    setSubmitting(true);
    try {
      const user = await register(input);
      navigate(postAuthPath(user, next), { replace: true });
    } catch (error) {
      // Validation issues and field conflicts (an email already in use) name their field: show them next to it.
      const reported = fieldErrors(error);
      const fields: Errors = {};
      for (const name of FIELD_NAMES) {
        if (reported[name]) fields[name] = reported[name];
      }
      if (Object.keys(fields).length === 0 && isApiError(error) && /invite/i.test(error.message)) fields.inviteCode = error.message;
      if (Object.keys(fields).length > 0) {
        setErrors(fields);
        setRevealed((current) => ({ inviteCode: current.inviteCode || fields.inviteCode !== undefined, setupCode: current.setupCode || fields.setupCode !== undefined }));
      } else {
        setFormError(errorMessage(error));
      }
      setSubmitting(false);
    }
  };

  const signInLink = (
    <>
      Already a member?{' '}
      <Link to={next ? `/login?next=${encodeURIComponent(next)}` : '/login'} className={LINK}>
        Sign in
      </Link>
    </>
  );

  let body;
  if (config.isPending) {
    body = <PageLoader className="min-h-48" label="Loading sign-up" />;
  } else if (config.isError) {
    body = <ErrorState size="sm" error={config.error} onRetry={() => void config.refetch()} />;
  } else if (!config.data.registrationOpen) {
    body = (
      <EmptyState
        size="sm"
        icon={DoorClosed}
        title="New memberships are closed right now"
        description={`${BRAND.name} is not taking new members at the moment. If you already have an account you can still sign in.`}
        action={{ label: 'Sign in', to: '/login' }}
        className="rounded-xl border border-line bg-surface"
      />
    );
  } else {
    body = (
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="flex flex-col gap-5">
        {formError ? <Alert tone="danger">{formError}</Alert> : null}
        {setupRequired ? (
          <Alert tone="info" title="First-time setup">
            This server has no admin yet. The account you create now becomes its admin. To prove the server is yours, enter the setup code it
            printed in its log when it started.
          </Alert>
        ) : inviteOnly ? (
          <Alert tone="info" title="Invitation only">
            {BRAND.name} is open by invitation for now. You will need the code from your invite.
          </Alert>
        ) : null}
        <Field label="Name" error={errors.name}>
          <Input name="name" autoComplete="name" autoFocus value={values.name} onChange={set('name')} placeholder="Your full name" maxLength={80} />
        </Field>
        <Field label="Email" error={errors.email}>
          <Input
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            value={values.email}
            onChange={set('email')}
            placeholder="you@example.com"
          />
        </Field>
        <Field label="Password" error={errors.password} hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}>
          <PasswordInput name="password" autoComplete="new-password" value={values.password} onChange={set('password')} />
        </Field>
        {showSetup ? (
          <Field label="Setup code" error={errors.setupCode} hint="Printed in the server log, in the line that starts with “This server has no admin account yet”.">
            <Input name="setupCode" autoComplete="off" autoCapitalize="characters" spellCheck={false} value={values.setupCode} onChange={set('setupCode')} maxLength={64} />
          </Field>
        ) : null}
        {showInvite ? (
          <Field
            label="Invite code"
            error={errors.inviteCode}
            optional={!inviteOnly}
            hint={inviteOnly ? undefined : 'From your invite link. If the code comes with a plan, the plan is added when you join.'}
          >
            <Input name="inviteCode" autoComplete="off" autoCapitalize="none" spellCheck={false} value={values.inviteCode} onChange={set('inviteCode')} maxLength={64} />
          </Field>
        ) : null}
        <Button type="submit" size="lg" fullWidth loading={submitting} iconRight={ArrowRight} className="mt-1">
          Create account
        </Button>
        <p className="text-caption text-muted">
          By creating an account you agree to{' '}
          {agreements(legal).map((document, index, all) => (
            <Fragment key={document.to}>
              {index === 0 ? '' : index === all.length - 1 ? ' and ' : ', '}the{' '}
              <Link to={document.to} className={LINK}>
                {document.label}
              </Link>
            </Fragment>
          ))}
          .
        </p>
      </form>
    );
  }

  return (
    <RedirectIfAuthenticated next={next}>
      <AuthLayout
        eyebrow={`Join ${BRAND.name}`}
        title="Start learning today."
        description="Free to join. The first module of every track is open to every member."
        footer={signInLink}
      >
        {body}
      </AuthLayout>
    </RedirectIfAuthenticated>
  );
}
