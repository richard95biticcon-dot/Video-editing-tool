import { Flame, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/lib/auth.tsx';
import { formatCompactNumber, formatNumber } from '@/ui';

/** Slot: app shell top bar. The member's streak and XP; opens the achievements page. */
export default function XpChip() {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <Link
      to="/achievements"
      aria-label={`Level ${user.level}, ${formatNumber(user.xp)} XP, ${user.streak}-day streak. Open achievements`}
      className="touch-target inline-flex h-9 shrink-0 items-center gap-2.5 rounded-full border border-line bg-surface px-3 text-[0.8125rem] font-semibold tabular-nums shadow-xs transition-colors duration-(--duration-fast) hover:border-line-strong"
    >
      <span className="inline-flex items-center gap-1">
        <Flame className="size-4 text-accent" aria-hidden="true" />
        {formatNumber(user.streak)}
      </span>
      <span className="h-3.5 w-px bg-line-strong" aria-hidden="true" />
      <span className="inline-flex items-center gap-1">
        <Zap className="size-4 text-gold" aria-hidden="true" />
        {formatCompactNumber(user.xp)}
        <span className="hidden font-medium text-muted sm:inline">XP</span>
      </span>
    </Link>
  );
}
