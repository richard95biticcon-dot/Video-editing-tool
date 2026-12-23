import type { ReactNode } from 'react';
import { BRAND, planFor } from '@guild/shared';
import type { AiStatus } from '@guild/shared/ai';
import { errorMessage } from '@/lib/api.ts';
import { useMe } from '@/lib/auth.tsx';
import { Alert, Button, formatDate, formatNumber } from '@/ui';
import { aiProblemOf, type AiProblem } from '../api.ts';

export interface AiNoticeProps {
  /** A failure to explain. Without one, the notice describes what the status already says is wrong. */
  error?: unknown;
  status: AiStatus | undefined;
  /** "Try again" for failures that may pass on a second attempt. */
  onRetry?: () => void;
  onDismiss?: () => void;
  className?: string;
}

/** What is wrong according to the status alone: nothing connected, a rejected key, or an empty balance. */
export function standingProblem(status: AiStatus | undefined, balance: number): AiProblem | null {
  if (!status) return null;
  if (status.ownKey?.status === 'invalid') return 'invalid_key';
  if (status.connection === null) return 'not_set_up';
  if (status.connection === 'platform' && balance <= 0) return 'out_of_credits';
  return null;
}

/**
 * The one place that words the AI states a member can be in: "AI is not set up", "invalid key" and
 * "out of credits", plus the plain failure. The coach, the lesson coach and the tools all use it, so the
 * same problem always reads the same and always offers the same way out.
 */
export function AiNotice({ error, status, onRetry, onDismiss, className }: AiNoticeProps) {
  const me = useMe();
  const problem = error !== undefined ? aiProblemOf(error) : standingProblem(status, me.aiCredits);
  if (problem === null) return null;

  const settings = (label: string): ReactNode => (
    <Button to="/settings/ai" size="sm" variant="secondary">
      {label}
    </Button>
  );

  if (problem === 'not_set_up') {
    return (
      <Alert tone="warning" title="AI is not set up yet" className={className} onDismiss={onDismiss} actions={settings(me.role === 'admin' ? 'Set up the connection' : 'Connect your key')}>
        {me.role === 'admin'
          ? `No API key is connected for ${BRAND.name}. Add one in AI settings and members can start using their credits.`
          : 'This community has not connected an AI account yet. You can connect your own Anthropic API key and start right away.'}
      </Alert>
    );
  }

  if (problem === 'invalid_key') {
    return (
      <Alert tone="danger" title="Your API key was rejected" className={className} onDismiss={onDismiss} actions={settings('Fix it in AI settings')}>
        Anthropic no longer accepts the key you connected. Replace it, or remove it to go back to your AI credits.
      </Alert>
    );
  }

  if (problem === 'community_key_rejected') {
    const admin = me.role === 'admin';
    return (
      <Alert
        tone="danger"
        title="The community's AI connection is not working"
        className={className}
        onDismiss={onDismiss}
        actions={settings(admin ? 'Update the API key' : 'Connect your own key')}
      >
        {errorMessage(error)} {admin ? 'You can replace it in AI settings.' : 'Until then, the coach works with your own Anthropic API key.'}
      </Alert>
    );
  }

  if (problem === 'out_of_credits') {
    const plan = planFor(me.tier);
    const topUp = status ? ` Your balance goes back up to ${formatNumber(plan.monthlyAiCredits)} on ${formatDate(status.credits.nextTopUpAt)}.` : '';
    return (
      <Alert
        tone="warning"
        title="You are out of AI credits"
        className={className}
        onDismiss={onDismiss}
        actions={
          <>
            {settings('Connect your own key')}
            {me.tier === 'elite' ? null : (
              <Button to={`/upgrade?plan=${me.tier === 'free' ? 'pro' : 'elite'}`} size="sm" variant="ghost">
                See plans
              </Button>
            )}
          </>
        }
      >
        {error !== undefined
          ? errorMessage(error)
          : `You have ${formatNumber(me.aiCredits)} credits left.${topUp} With your own API key there is no credit limit.`}
      </Alert>
    );
  }

  if (problem === 'upgrade') {
    return (
      <Alert
        tone="info"
        title="This is part of a paid plan"
        className={className}
        onDismiss={onDismiss}
        actions={
          <Button to="/upgrade?plan=pro" size="sm" variant="secondary">
            See plans
          </Button>
        }
      >
        {errorMessage(error)}
      </Alert>
    );
  }

  return (
    <Alert
      tone={problem === 'busy' ? 'warning' : 'danger'}
      title={problem === 'busy' ? 'The coach is busy' : 'That did not work'}
      className={className}
      onDismiss={onDismiss}
      actions={
        onRetry ? (
          <Button onClick={onRetry} size="sm" variant="secondary">
            Try again
          </Button>
        ) : undefined
      }
    >
      {errorMessage(error)}
    </Alert>
  );
}
