import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { BRAND } from '@guild/shared';
import { errorMessage } from '@/lib/api.ts';
import { useAuth, useMe } from '@/lib/auth.tsx';
import { Alert, Button, Logo } from '@/ui';

/**
 * /welcome — where new members land after signing up. This stand-in greets them and marks
 * onboarding as done; the onboarding team replaces it with the full wizard.
 */
export default function WelcomePage() {
  const user = useMe();
  const { updateMe } = useAuth();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const firstName = user.name.trim().split(/\s+/)[0] || user.name;

  const finish = async () => {
    setSaving(true);
    setError(null);
    try {
      await updateMe({ onboarded: true });
      navigate('/home', { replace: true });
    } catch (cause) {
      setError(errorMessage(cause));
      setSaving(false);
    }
  };

  return (
    <div className="grid min-h-dvh place-items-center px-5 py-12">
      <div className="w-full max-w-xl">
        <Logo />
        <p className="mt-12 text-eyebrow text-accent-text">Welcome to {BRAND.name}</p>
        <h1 className="mt-3 text-display">
          Glad you are here, <span className="mark-ember">{firstName}</span>.
        </h1>
        <p className="mt-5 max-w-lg text-body text-muted">{BRAND.description}</p>
        {error ? (
          <Alert tone="danger" className="mt-6">
            {error}
          </Alert>
        ) : null}
        <Button size="lg" className="mt-8" iconRight={ArrowRight} loading={saving} onClick={() => void finish()}>
          Take me to my dashboard
        </Button>
      </div>
    </div>
  );
}
