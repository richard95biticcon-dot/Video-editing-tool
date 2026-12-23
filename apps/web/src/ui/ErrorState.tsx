import type { ReactNode } from 'react';
import { CloudOff, RefreshCw, TriangleAlert } from 'lucide-react';
import type { Tier } from '@guild/shared';
import { TIERS } from '@guild/shared';
import { ApiError, errorMessage } from '@/lib/api.ts';
import { cn } from '@/lib/cn.ts';
import { Button } from './Button.tsx';
import { UpgradePrompt } from './UpgradePrompt.tsx';

export interface ErrorStateProps {
  /** Whatever was thrown (usually an ApiError from a query). Drives the message and the icon. */
  error?: unknown;
  title?: string;
  /** Overrides the message derived from `error`. */
  description?: ReactNode;
  /** Shows a "Try again" button. Pass the query's refetch. */
  onRetry?: () => void;
  retrying?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

function requiredTierOf(error: unknown): Tier | null {
  if (!(error instanceof ApiError) || error.code !== 'upgrade_required') return null;
  const tier = (error.details as { requiredTier?: unknown } | null | undefined)?.requiredTier;
  return TIERS.includes(tier as Tier) ? (tier as Tier) : 'pro';
}

/**
 * The failure state of a data view. Give it the error and a retry handler:
 *   if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
 * Network failures get their own wording, and `upgrade_required` renders the upgrade prompt instead.
 */
export function ErrorState({ error, title, description, onRetry, retrying = false, size = 'md', className }: ErrorStateProps) {
  const requiredTier = requiredTierOf(error);
  if (requiredTier) return <UpgradePrompt tier={requiredTier} compact={size === 'sm'} className={className} />;

  const offline = error instanceof ApiError && error.code === 'network';
  const notFound = error instanceof ApiError && error.code === 'not_found';
  const Icon = offline ? CloudOff : TriangleAlert;
  const heading = title ?? (offline ? 'You appear to be offline' : notFound ? 'We could not find that' : 'Something went wrong');
  const small = size === 'sm';

  return (
    <div role="alert" className={cn('mx-auto flex max-w-md flex-col items-center text-center', small ? 'gap-2 px-4 py-6' : 'gap-3 px-6 py-12', className)}>
      <span
        aria-hidden="true"
        className={cn('grid place-items-center rounded-2xl bg-danger-soft text-danger-text', small ? 'mb-1 size-10 [&>svg]:size-5' : 'mb-2 size-14 [&>svg]:size-7')}
      >
        <Icon strokeWidth={1.75} />
      </span>
      <p className={small ? 'text-subheading' : 'text-heading'}>{heading}</p>
      <p className={cn('text-muted', small ? 'text-caption' : 'text-body')}>{description ?? errorMessage(error)}</p>
      {onRetry ? (
        <Button onClick={onRetry} loading={retrying} variant="secondary" size={small ? 'sm' : 'md'} icon={RefreshCw} className={small ? 'mt-2' : 'mt-3'}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}
