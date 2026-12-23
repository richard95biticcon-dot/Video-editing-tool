import { cn } from '@/lib/cn.ts';

export interface SpinnerProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  /** Announced to screen readers. Pass null when a visible label sits next to the spinner. */
  label?: string | null;
  className?: string;
}

const SIZES = { xs: 'size-3.5', sm: 'size-4', md: 'size-5', lg: 'size-8' } as const;

export function Spinner({ size = 'md', label = 'Loading', className }: SpinnerProps) {
  return (
    <span role={label ? 'status' : undefined} className={cn('inline-flex shrink-0', className)}>
      <svg className={cn('animate-spin', SIZES[size])} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.2" strokeWidth="3" />
        <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </svg>
      {label ? <span className="sr-only">{label}</span> : null}
    </span>
  );
}

/** Centered loader for a whole page or a large region (route transitions, auth check). */
export function PageLoader({ label = 'Loading', className }: { label?: string; className?: string }) {
  return (
    <div role="status" className={cn('grid min-h-[50dvh] place-items-center p-8 text-brand-text', className)}>
      <Spinner size="lg" label={null} />
      <span className="sr-only">{label}</span>
    </div>
  );
}
