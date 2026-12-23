import { useEffect, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { X } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { EarnedBadge } from '@guild/shared/gamification';
import { Portal } from '@/ui';
import { BadgeMedal } from './BadgeMedal.tsx';
import '../gamification.css';

export type Celebration =
  | { id: number; kind: 'level'; level: number; title: string }
  | { id: number; kind: 'badge'; badge: EarnedBadge };

const VISIBLE_MS = 8000;
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function subscribeToMotionPreference(listener: () => void): () => void {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener('change', listener);
  return () => query.removeEventListener('change', listener);
}

/** True when the member asked their system for less motion. */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeToMotionPreference,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
}

const CONFETTI_COLOURS = ['var(--brand)', 'var(--accent)', 'var(--gold)', 'var(--success)', 'var(--info)'] as const;
const CONFETTI_PIECES = 18;

/** A short burst of paper from behind the medal. Decorative only, and never rendered with reduced motion. */
function Confetti() {
  return (
    <span aria-hidden="true" data-testid="confetti" className="pointer-events-none absolute inset-0 overflow-visible">
      {Array.from({ length: CONFETTI_PIECES }, (_, index) => {
        // Pieces fan out over the upper half-circle, alternating near and far so the burst has depth.
        const angle = Math.PI * (0.08 + (0.84 * index) / (CONFETTI_PIECES - 1));
        const distance = index % 2 === 0 ? 150 : 95;
        const style = {
          '--gm-x': `${Math.round(-Math.cos(angle) * distance)}px`,
          '--gm-y': `${Math.round(-Math.sin(angle) * distance * 0.7 + 40)}px`,
          '--gm-r': `${(index % 2 === 0 ? 1 : -1) * (180 + index * 25)}deg`,
          backgroundColor: CONFETTI_COLOURS[index % CONFETTI_COLOURS.length],
          animationDelay: `${(index % 6) * 30}ms`,
        } as CSSProperties;
        return <span key={index} className="gm-confetti-piece" style={style} />;
      })}
    </span>
  );
}

export interface CelebrationBannerProps {
  celebration: Celebration;
  onDismiss: () => void;
}

/**
 * A level-up or a new badge, announced in a card under the top bar. It never takes focus or blocks the page (the
 * member may be in the middle of a lesson): it is a polite live region that leaves by itself, pausing while it
 * is hovered or focused.
 */
export function CelebrationBanner({ celebration, onDismiss }: CelebrationBannerProps) {
  const reducedMotion = usePrefersReducedMotion();
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(onDismiss, VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [paused, onDismiss, celebration.id]);

  const isLevel = celebration.kind === 'level';
  const eyebrow = isLevel ? 'Level up' : 'New badge';
  const title = isLevel ? `Level ${celebration.level}` : celebration.badge.name;
  const text = isLevel ? `You are now a level ${celebration.level} ${celebration.title}.` : celebration.badge.description;

  return (
    <Portal>
      <div
        data-overlay-root=""
        className="pointer-events-none fixed inset-x-0 top-[calc(var(--safe-top)+var(--shell-topbar-h)+0.625rem)] z-[75] flex justify-center px-3"
      >
        <div
          key={celebration.id}
          role="status"
          aria-atomic="true"
          onPointerEnter={() => setPaused(true)}
          onPointerLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
          className="pointer-events-auto relative flex w-full max-w-sm animate-pop-in items-center gap-3.5 rounded-2xl border border-line bg-raised p-3.5 pr-2.5 text-fg shadow-xl"
        >
          {reducedMotion ? null : <Confetti />}
          {isLevel ? (
            <span
              aria-hidden="true"
              className="relative grid size-14 shrink-0 place-items-center rounded-full bg-brand font-display text-2xl font-semibold text-on-brand tabular-nums"
            >
              {celebration.level}
            </span>
          ) : (
            <BadgeMedal badge={celebration.badge} earned className="relative" />
          )}
          <div className="relative min-w-0 flex-1">
            <p className="text-eyebrow text-accent-text">{eyebrow}</p>
            <p className="mt-0.5 truncate text-subheading">{title}</p>
            <p className="mt-0.5 text-caption text-muted">{text}</p>
            <Link
              to="/achievements"
              onClick={onDismiss}
              className="mt-1.5 inline-flex min-h-8 items-center rounded-sm text-sm font-semibold text-brand-text underline decoration-brand-text/40 underline-offset-4 hover:decoration-current"
            >
              See your achievements
            </Link>
          </div>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={onDismiss}
            className="touch-target relative grid size-8 shrink-0 place-items-center self-start rounded-full text-muted hover:bg-fg/10 hover:text-fg"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </Portal>
  );
}
