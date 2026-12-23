import { Heart, Lightbulb, PartyPopper, ThumbsUp, type LucideIcon } from 'lucide-react';
import { REACTIONS, REACTION_LABELS, type Reaction, type ReactionSummary } from '@guild/shared/community';
import { cn } from '@/lib/cn.ts';
import { formatCompactNumber } from '@/ui';

const ICONS: Record<Reaction, LucideIcon> = { like: ThumbsUp, insightful: Lightbulb, celebrate: PartyPopper, love: Heart };

export interface ReactionBarProps {
  reactions: ReactionSummary;
  onToggle: (reaction: Reaction, on: boolean) => void;
  /** What is being reacted to, for the accessible name of the group: "this post", "Ada's comment". */
  subject: string;
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * The fixed set of reactions as toggle buttons with counts. The caller updates the summary optimistically,
 * so a press is reflected at once.
 */
export function ReactionBar({ reactions, onToggle, subject, size = 'md', className }: ReactionBarProps) {
  return (
    <div role="group" aria-label={`Reactions to ${subject}`} className={cn('flex flex-wrap items-center gap-1', className)}>
      {REACTIONS.map((reaction) => {
        const Icon = ICONS[reaction];
        const count = reactions.counts[reaction];
        const mine = reactions.mine.includes(reaction);
        return (
          <button
            key={reaction}
            type="button"
            aria-pressed={mine}
            aria-label={count > 0 ? `${REACTION_LABELS[reaction]}, ${count}` : REACTION_LABELS[reaction]}
            title={REACTION_LABELS[reaction]}
            onClick={() => onToggle(reaction, !mine)}
            className={cn(
              'touch-target inline-flex items-center justify-center gap-1 rounded-full border font-semibold tabular-nums select-none',
              'transition-[background-color,border-color,color,transform] duration-(--duration-fast) ease-standard active:scale-95',
              size === 'sm' ? 'h-8 min-w-8 px-2 text-xs' : 'h-9 min-w-9 px-2.5 text-[0.8125rem]',
              mine ? 'border-brand/30 bg-brand-soft text-brand-text' : 'border-transparent text-muted hover:bg-fg/7 hover:text-fg',
            )}
          >
            <Icon className={size === 'sm' ? 'size-3.5' : 'size-4'} aria-hidden="true" fill={mine && reaction === 'love' ? 'currentColor' : 'none'} />
            {count > 0 ? <span>{formatCompactNumber(count)}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
