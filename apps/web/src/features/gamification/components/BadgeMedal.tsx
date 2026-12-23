import {
  BookOpen,
  CalendarDays,
  CircleCheck,
  Compass,
  Crosshair,
  Crown,
  Flame,
  Footprints,
  GraduationCap,
  Heart,
  Library,
  Lock,
  Map as MapIcon,
  Medal,
  Megaphone,
  MessagesSquare,
  PenLine,
  Route,
  Sparkles,
  Target,
  type LucideIcon,
} from 'lucide-react';
import type { BadgeDefinition, BadgeIcon, BadgeTier } from '@guild/shared/gamification';
import { cn } from '@/lib/cn.ts';

const ICONS: Record<BadgeIcon, LucideIcon> = {
  footprints: Footprints,
  'book-open': BookOpen,
  library: Library,
  'graduation-cap': GraduationCap,
  flame: Flame,
  route: Route,
  map: MapIcon,
  compass: Compass,
  check: CircleCheck,
  target: Target,
  crosshair: Crosshair,
  pen: PenLine,
  megaphone: Megaphone,
  messages: MessagesSquare,
  heart: Heart,
  sparkles: Sparkles,
  calendar: CalendarDays,
  medal: Medal,
  crown: Crown,
};

export const TIER_LABELS: Record<BadgeTier, string> = { bronze: 'Bronze', silver: 'Silver', gold: 'Gold' };

/** Bronze borrows the ember accent, silver the ink neutrals and gold the gold token, so medals work in both themes. */
const EARNED: Record<BadgeTier, string> = {
  bronze: 'bg-accent-soft text-accent-text ring-accent/45',
  silver: 'bg-fg/8 text-fg ring-fg/30',
  gold: 'bg-gold-soft text-gold-text ring-gold/70',
};

const SIZES = {
  sm: { box: 'size-11', icon: 'size-5', lock: 'size-4 [&>svg]:size-2.5' },
  md: { box: 'size-14', icon: 'size-6', lock: 'size-5 [&>svg]:size-3' },
  lg: { box: 'size-20', icon: 'size-9', lock: 'size-6 [&>svg]:size-3.5' },
} as const;

export interface BadgeMedalProps {
  badge: Pick<BadgeDefinition, 'icon' | 'tier'>;
  earned: boolean;
  size?: keyof typeof SIZES;
  className?: string;
}

/** The round medal of a badge. Purely visual: the caller provides the name next to it or as an accessible label. */
export function BadgeMedal({ badge, earned, size = 'md', className }: BadgeMedalProps) {
  const Icon = ICONS[badge.icon] ?? Medal;
  const dims = SIZES[size];
  return (
    <span
      aria-hidden="true"
      className={cn(
        'relative inline-grid shrink-0 place-items-center rounded-full',
        dims.box,
        earned ? cn('ring-2 ring-inset', EARNED[badge.tier]) : 'border border-dashed border-line-strong bg-sunken text-faint',
        className,
      )}
    >
      <Icon className={dims.icon} strokeWidth={earned ? 2 : 1.5} />
      {earned ? null : (
        <span className={cn('absolute -right-0.5 -bottom-0.5 grid place-items-center rounded-full border border-line bg-surface text-muted', dims.lock)}>
          <Lock strokeWidth={2.25} />
        </span>
      )}
    </span>
  );
}
