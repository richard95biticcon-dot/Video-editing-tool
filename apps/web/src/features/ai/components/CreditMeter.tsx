import { CircleAlert, Coins, KeyRound, PlugZap } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { AiStatus } from '@guild/shared/ai';
import { useMe } from '@/lib/auth.tsx';
import { Skeleton, cn, formatNumber } from '@/ui';
import { useAiStatus } from '../api.ts';
import { unit } from './format.ts';

/** Below this share of the monthly allowance the meter turns to its warning colour. */
const LOW_SHARE = 0.15;

export function isLowOnCredits(status: AiStatus, balance: number): boolean {
  return status.connection === 'platform' && balance <= Math.max(3, Math.floor(status.credits.monthlyAllowance * LOW_SHARE));
}

/**
 * The live connection indicator and credit meter. It links to AI settings, where the member can see what the
 * numbers mean and change the connection. The balance comes from the signed-in member, which the server keeps
 * current over the realtime stream, so it moves as replies are charged.
 */
export function CreditMeter({ className }: { className?: string }) {
  const me = useMe();
  const { data: status, isPending } = useAiStatus();

  if (isPending) return <Skeleton className={cn('h-8 w-28 rounded-full', className)} />;
  if (!status) return null;

  const base = 'touch-target inline-flex h-8 max-w-full items-center gap-1.5 rounded-full border px-3 text-[0.8125rem] font-medium transition-colors';

  if (status.ownKey) {
    const rejected = status.ownKey.status === 'invalid';
    return (
      <Link
        to="/settings/ai"
        className={cn(base, rejected ? 'border-danger/30 bg-danger-soft text-danger-text' : 'border-line bg-surface text-fg hover:bg-wash', className)}
        aria-label={rejected ? 'Your API key was rejected. Open AI settings.' : 'Using your own API key: no credits are spent. Open AI settings.'}
      >
        {rejected ? <CircleAlert className="size-4 shrink-0" aria-hidden="true" /> : <KeyRound className="size-4 shrink-0 text-success-text" aria-hidden="true" />}
        <span className="truncate">{rejected ? 'Key rejected' : 'Your own key'}</span>
      </Link>
    );
  }

  if (status.connection === null) {
    return (
      <Link to="/settings/ai" className={cn(base, 'border-warning/40 bg-warning-soft text-warning-text', className)} aria-label="AI is not set up. Open AI settings.">
        <PlugZap className="size-4 shrink-0" aria-hidden="true" />
        <span className="truncate">Not set up</span>
      </Link>
    );
  }

  const balance = me.aiCredits;
  const low = isLowOnCredits(status, balance);
  const share = status.credits.monthlyAllowance > 0 ? Math.min(1, balance / status.credits.monthlyAllowance) : 0;
  return (
    <Link
      to="/settings/ai"
      className={cn(base, low ? 'border-warning/40 bg-warning-soft text-warning-text' : 'border-line bg-surface text-fg hover:bg-wash', className)}
      aria-label={`${formatNumber(balance)} AI ${unit(balance, 'credit')} left of ${formatNumber(status.credits.monthlyAllowance)} a month. Open AI settings.`}
    >
      <Coins className={cn('size-4 shrink-0', low ? '' : 'text-gold-text')} aria-hidden="true" />
      <span className="tabular-nums">{formatNumber(balance)}</span>
      <span className="hidden text-muted sm:inline">{unit(balance, 'credit')}</span>
      <span aria-hidden="true" className="ml-0.5 h-1.5 w-10 overflow-hidden rounded-full bg-fg/10">
        <span className={cn('block h-full rounded-full', low ? 'bg-warning' : 'bg-gold')} style={{ width: `${Math.max(share * 100, balance > 0 ? 8 : 0)}%` }} />
      </span>
    </Link>
  );
}
