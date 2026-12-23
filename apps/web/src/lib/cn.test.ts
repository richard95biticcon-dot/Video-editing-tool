import { describe, expect, it } from 'vitest';
import { cn } from './cn.ts';

describe('cn', () => {
  it('joins truthy values', () => {
    expect(cn('a', false, null, undefined, ['b', { c: true, d: false }])).toBe('a b c');
  });

  it('lets a later Tailwind class override an earlier one of the same kind', () => {
    expect(cn('mb-6 sm:mb-8', 'mb-0 sm:mb-0')).toBe('mb-0 sm:mb-0');
    expect(cn('rounded-lg border-line-strong bg-surface shadow-xs', 'rounded-full border-line bg-wash shadow-none')).toBe(
      'rounded-full border-line bg-wash shadow-none',
    );
    expect(cn('min-h-[50dvh] p-8', 'min-h-24')).toBe('p-8 min-h-24');
    expect(cn('after:bg-transparent text-muted', 'text-fg after:bg-accent')).toBe('text-fg after:bg-accent');
  });

  it('keeps the type-scale utilities next to text colours and each other apart', () => {
    expect(cn('text-heading text-fg')).toBe('text-heading text-fg');
    expect(cn('text-eyebrow text-accent-text', 'text-faint')).toBe('text-eyebrow text-faint');
    expect(cn('text-body', 'text-caption')).toBe('text-caption');
    expect(cn('text-sm text-muted', 'text-title')).toBe('text-muted text-title');
  });

  it('does not confuse unrelated utilities that share a prefix', () => {
    expect(cn('bg-[linear-gradient(90deg,red,blue)] bg-[length:200%_100%] bg-surface')).toBe(
      'bg-[linear-gradient(90deg,red,blue)] bg-[length:200%_100%] bg-surface',
    );
    expect(cn('border border-line border-t')).toBe('border border-line border-t');
    expect(cn('shadow-xs ring-1 ring-line')).toBe('shadow-xs ring-1 ring-line');
    expect(cn('touch-target relative page-container mark-ember scrollbar-none')).toBe('touch-target relative page-container mark-ember scrollbar-none');
  });
});
