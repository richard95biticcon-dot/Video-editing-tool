import type { CSSProperties, ReactNode } from 'react';
import { cn } from '@/lib/cn.ts';

export interface SkeletonProps {
  className?: string;
  /** Use for avatars and icon placeholders. */
  circle?: boolean;
  style?: CSSProperties;
}

/** A shimmering placeholder. Size it with utility classes: <Skeleton className="h-5 w-40" /> */
export function Skeleton({ className, circle = false, style }: SkeletonProps) {
  return (
    <span
      aria-hidden="true"
      style={style}
      className={cn(
        'block animate-shimmer bg-[linear-gradient(90deg,var(--sunken)_25%,var(--wash)_50%,var(--sunken)_75%)] bg-[length:200%_100%]',
        circle ? 'rounded-full' : 'rounded-md',
        className,
      )}
    />
  );
}

const LINE_WIDTHS = ['100%', '92%', '97%', '84%', '95%', '70%'] as const;

/** Several text-height lines; the last one is shorter, like a real paragraph. */
export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <span aria-hidden="true" className={cn('flex flex-col gap-2.5', className)}>
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton
          key={index}
          className="h-3.5"
          style={{ width: index === lines - 1 && lines > 1 ? '60%' : LINE_WIDTHS[index % LINE_WIDTHS.length] }}
        />
      ))}
    </span>
  );
}

/**
 * Wrap a loading region so assistive technology hears "Loading" once instead of nothing:
 * <SkeletonGroup label="Loading lessons"><Skeleton … /><Skeleton … /></SkeletonGroup>
 */
export function SkeletonGroup({ label = 'Loading', className, children }: { label?: string; className?: string; children: ReactNode }) {
  return (
    <div role="status" aria-busy="true" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}
