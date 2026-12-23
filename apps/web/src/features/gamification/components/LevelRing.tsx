import type { LevelProgress } from '@guild/shared/gamification';
import { ProgressRing, formatNumber } from '@/ui';

export interface LevelRingProps {
  level: LevelProgress;
  size?: number;
  className?: string;
}

/** The member's level inside a ring that fills as they approach the next one. */
export function LevelRing({ level, size = 88, className }: LevelRingProps) {
  const label =
    level.nextLevelXp === null
      ? `Level ${level.level}, the highest level`
      : `Level ${level.level}: ${formatNumber(level.xpIntoLevel)} of ${formatNumber(level.xpForThisLevel)} XP towards level ${level.level + 1}`;
  return (
    <ProgressRing
      value={level.nextLevelXp === null ? 1 : level.xpIntoLevel}
      max={level.nextLevelXp === null ? 1 : level.xpForThisLevel}
      label={label}
      size={size}
      thickness={Math.max(6, Math.round(size / 11))}
      gradient
      className={className}
    >
      <span className="flex flex-col items-center leading-none">
        <span className="text-[0.625rem] font-semibold tracking-wide text-muted uppercase">Level</span>
        <span className="mt-0.5 font-display font-semibold tabular-nums" style={{ fontSize: Math.round(size * 0.36) }}>
          {level.level}
        </span>
      </span>
    </ProgressRing>
  );
}
