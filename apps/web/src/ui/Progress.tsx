import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/cn.ts';

export type ProgressTone = 'brand' | 'accent' | 'success' | 'gold';

const BAR_TONES: Record<ProgressTone, string> = {
  brand: 'bg-brand',
  accent: 'bg-accent',
  success: 'bg-success',
  gold: 'bg-gold',
};

const RING_TONES: Record<ProgressTone, string> = {
  brand: 'var(--brand)',
  accent: 'var(--accent)',
  success: 'var(--success)',
  gold: 'var(--gold)',
};

function ratioOf(value: number, max: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return 0;
  return Math.min(1, Math.max(0, value / max));
}

export interface ProgressBarProps {
  value: number;
  max?: number;
  /** Accessible name, e.g. "Track progress". Rendered above the bar unless `hideLabel`. */
  label: string;
  hideLabel?: boolean;
  /** Text on the right of the label row. Defaults to the percentage when `showValue` is set. */
  valueText?: string;
  showValue?: boolean;
  tone?: ProgressTone;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const BAR_SIZES = { sm: 'h-1.5', md: 'h-2.5', lg: 'h-3.5' } as const;

export function ProgressBar({ value, max = 100, label, hideLabel = false, valueText, showValue = false, tone = 'brand', size = 'md', className }: ProgressBarProps) {
  const ratio = ratioOf(value, max);
  const percent = Math.round(ratio * 100);
  const text = valueText ?? `${percent}%`;
  const showRow = !hideLabel || showValue || valueText !== undefined;
  return (
    <div className={cn('w-full', className)}>
      {showRow ? (
        <div className="mb-1.5 flex items-baseline justify-between gap-3 text-caption">
          <span className={cn('font-medium text-fg', hideLabel && 'sr-only')}>{label}</span>
          {showValue || valueText !== undefined ? <span className="text-muted tabular-nums">{text}</span> : null}
        </div>
      ) : null}
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={Math.min(max, Math.max(0, value))}
        aria-valuetext={text}
        className={cn('w-full overflow-hidden rounded-full bg-fg/10', BAR_SIZES[size])}
      >
        <div
          className={cn('h-full rounded-full transition-[width] duration-(--duration-slow) ease-standard', BAR_TONES[tone])}
          style={{ width: `${ratio * 100}%`, minWidth: ratio > 0 ? '0.375rem' : undefined }}
        />
      </div>
    </div>
  );
}

export interface ProgressRingProps {
  value: number;
  max?: number;
  /** Accessible name, e.g. "Weekly goal". */
  label: string;
  /** Diameter in pixels. */
  size?: number;
  /** Stroke width in pixels. */
  thickness?: number;
  tone?: ProgressTone;
  /** Blend from the brand colour into the tone along the arc. */
  gradient?: boolean;
  /** Centre content; defaults to the percentage. Pass null for an empty centre. */
  children?: ReactNode;
  className?: string;
}

export function ProgressRing({ value, max = 100, label, size = 72, thickness = 7, tone = 'brand', gradient = false, children, className }: ProgressRingProps) {
  const gradientId = useId();
  const ratio = ratioOf(value, max);
  const percent = Math.round(ratio * 100);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.min(max, Math.max(0, value))}
      aria-valuetext={`${percent}%`}
      className={cn('relative inline-grid shrink-0 place-items-center', className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        {gradient ? (
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="var(--brand)" />
              <stop offset="100%" stopColor={RING_TONES[tone === 'brand' ? 'accent' : tone]} />
            </linearGradient>
          </defs>
        ) : null}
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--fg)" strokeOpacity="0.1" strokeWidth={thickness} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={gradient ? `url(#${gradientId})` : RING_TONES[tone]}
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - ratio)}
          style={{ transition: 'stroke-dashoffset var(--duration-slow) var(--easing-standard)' }}
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-center">
        {children === undefined ? (
          <span className="font-bold tabular-nums" style={{ fontSize: Math.max(11, size * 0.24) }}>
            {percent}
            <span className="text-[0.7em] font-semibold text-muted">%</span>
          </span>
        ) : (
          children
        )}
      </span>
    </div>
  );
}
