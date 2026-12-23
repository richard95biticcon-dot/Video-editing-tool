import { Flame, Star, Zap } from 'lucide-react';
import { useMe } from '@/lib/auth.tsx';
import { Button, Card, CardHeader, formatNumber } from '@/ui';

/** Slot: home dashboard. The member's level, XP and streak at a glance. */
export default function ProgressSummary() {
  const user = useMe();
  const stats = [
    { label: 'Level', value: formatNumber(user.level), icon: Star, tone: 'bg-brand-soft text-brand-text' },
    { label: 'XP', value: formatNumber(user.xp), icon: Zap, tone: 'bg-gold-soft text-gold-text' },
    { label: 'Day streak', value: formatNumber(user.streak), icon: Flame, tone: 'bg-accent-soft text-accent-text' },
  ];
  return (
    <Card>
      <CardHeader title="Your progress" />
      <dl className="grid grid-cols-3 gap-3">
        {stats.map((stat) => (
          <div key={stat.label} className="flex flex-col items-start gap-2">
            <span className={`grid size-9 place-items-center rounded-full ${stat.tone}`} aria-hidden="true">
              <stat.icon className="size-[1.125rem]" />
            </span>
            <dd className="font-display text-2xl leading-none font-semibold tabular-nums">{stat.value}</dd>
            <dt className="text-caption text-muted">{stat.label}</dt>
          </div>
        ))}
      </dl>
      <Button to="/achievements" variant="secondary" size="sm" className="mt-5">
        See achievements
      </Button>
    </Card>
  );
}
