import { BRAND } from '@guild/shared';
import { cn } from '@/lib/cn.ts';

export interface LogoMarkProps {
  /** Pixel size of the square mark. */
  size?: number;
  className?: string;
}

/** The mark: a seal-like "G" with an ember spark. Decorative on its own; pair it with the name or a label. */
export function LogoMark({ size = 32, className }: LogoMarkProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={cn('shrink-0', className)} aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="var(--brand)" />
      <path d="M43.5 24.5A14 14 0 1 0 46 34H33" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="47.5" cy="16.5" r="4.5" fill="#ff6a3d" />
    </svg>
  );
}

export interface LogoProps {
  size?: 'sm' | 'md' | 'lg';
  /** Hide the wordmark and keep the name for screen readers. */
  markOnly?: boolean;
  className?: string;
}

const MARK = { sm: 26, md: 32, lg: 40 } as const;
const WORD = { sm: 'text-base', md: 'text-[1.1875rem]', lg: 'text-2xl' } as const;

/** Mark plus the product name (from BRAND, never hard-coded). */
export function Logo({ size = 'md', markOnly = false, className }: LogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark size={MARK[size]} />
      <span className={cn('font-display leading-none font-semibold tracking-tight text-fg', WORD[size], markOnly && 'sr-only')}>{BRAND.name}</span>
    </span>
  );
}
