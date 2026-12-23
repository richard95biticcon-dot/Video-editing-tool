import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Flame, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  GAMIFICATION_REALTIME,
  type BadgeEarnedMessage,
  type GoalReachedMessage,
  type LevelUpMessage,
  type XpAwardedMessage,
} from '@guild/shared/gamification';
import { useAuth } from '@/lib/auth.tsx';
import { cn } from '@/lib/cn.ts';
import { useRealtime, useRealtimeReconnect } from '@/lib/realtime.ts';
import { formatCompactNumber, formatNumber, pluralize, useToast } from '@/ui';
import { gamificationKeys } from './api.ts';
import { CelebrationBanner, type Celebration } from './components/Celebration.tsx';
import './gamification.css';

/** XP that arrives in a burst (a lesson, its quiz and the bonus) is reported in one toast. */
const XP_TOAST_WINDOW_MS = 600;

interface PendingXp {
  total: number;
  labels: string[];
  timer: ReturnType<typeof setTimeout>;
}

/**
 * Slot: app shell top bar. The member's streak and XP, linking to the achievements page.
 *
 * It is also where the feature listens to the realtime stream, because the top bar is on every page: XP gains
 * become a toast, level-ups and new badges a short celebration, and every gamification view is refreshed.
 */
export default function XpChip() {
  const { user, patchUser } = useAuth();
  const queryClient = useQueryClient();
  const toast = useToast();
  const pending = useRef<PendingXp | null>(null);
  const nextId = useRef(1);
  const [gain, setGain] = useState<{ id: number; amount: number } | null>(null);
  const [celebrations, setCelebrations] = useState<Celebration[]>([]);

  const refresh = useCallback(() => void queryClient.invalidateQueries({ queryKey: gamificationKeys.all }), [queryClient]);

  const flushXp = useCallback(() => {
    const batch = pending.current;
    pending.current = null;
    if (!batch) return;
    toast({ title: `+${formatNumber(batch.total)} XP`, description: [...new Set(batch.labels)].join(' · '), duration: 4000 });
    setGain({ id: nextId.current++, amount: batch.total });
    refresh();
  }, [toast, refresh]);

  useEffect(
    () => () => {
      if (pending.current) clearTimeout(pending.current.timer);
    },
    [],
  );

  useRealtime<XpAwardedMessage>(GAMIFICATION_REALTIME.xpAwarded, (data) => {
    if (typeof data?.amount !== 'number' || data.amount <= 0) return;
    // Show the new total at once; the account itself is refetched by the auth layer ("me.updated").
    patchUser({ xp: data.newXp, level: data.newLevel });
    if (pending.current) {
      pending.current.total += data.amount;
      pending.current.labels.push(data.label);
    } else {
      pending.current = { total: data.amount, labels: [data.label], timer: setTimeout(flushXp, XP_TOAST_WINDOW_MS) };
    }
  });

  useRealtime<LevelUpMessage>(GAMIFICATION_REALTIME.levelUp, (data) => {
    if (typeof data?.level !== 'number') return;
    setCelebrations((queue) => [...queue, { id: nextId.current++, kind: 'level', level: data.level, title: data.title }]);
    refresh();
  });

  useRealtime<BadgeEarnedMessage>(GAMIFICATION_REALTIME.badgeEarned, (data) => {
    if (!data?.badge) return;
    setCelebrations((queue) => [...queue, { id: nextId.current++, kind: 'badge', badge: data.badge }]);
    refresh();
  });

  useRealtime<GoalReachedMessage>(GAMIFICATION_REALTIME.goalReached, (data) => {
    if (typeof data?.goal !== 'number') return;
    toast.success('Weekly goal reached', `${formatNumber(data.completed)} of ${formatNumber(data.goal)} lessons this week.`);
    refresh();
  });

  useRealtimeReconnect(refresh);

  const dismissCelebration = useCallback(() => setCelebrations((queue) => queue.slice(1)), []);

  if (!user) return null;
  const celebration = celebrations[0];
  return (
    <>
      <Link
        to="/achievements"
        aria-label={`Level ${user.level}, ${formatNumber(user.xp)} XP, ${formatNumber(user.streak)}-${pluralize(user.streak, 'day')} streak. Open achievements`}
        className="touch-target relative inline-flex h-9 shrink-0 items-center gap-2.5 rounded-full border border-line bg-surface px-3 text-[0.8125rem] font-semibold tabular-nums shadow-xs transition-colors duration-(--duration-fast) hover:border-line-strong"
      >
        <span className="inline-flex items-center gap-1">
          <Flame className={cn('size-4', user.streak > 0 ? 'text-accent' : 'text-faint')} aria-hidden="true" />
          {formatNumber(user.streak)}
        </span>
        <span className="h-3.5 w-px bg-line-strong" aria-hidden="true" />
        <span key={gain?.id ?? 0} className={cn('inline-flex items-center gap-1', gain && 'gm-bump')}>
          <Zap className="size-4 text-gold" aria-hidden="true" />
          {formatCompactNumber(user.xp)}
          <span className="hidden font-medium text-muted sm:inline">XP</span>
        </span>
        {gain ? (
          <span key={`gain-${gain.id}`} aria-hidden="true" className="gm-float-up pointer-events-none absolute -bottom-4 right-2 text-xs font-bold text-gold-text">
            +{formatNumber(gain.amount)}
          </span>
        ) : null}
      </Link>
      {celebration ? <CelebrationBanner celebration={celebration} onDismiss={dismissCelebration} /> : null}
    </>
  );
}
