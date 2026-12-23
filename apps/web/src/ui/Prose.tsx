import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn.ts';

export interface ProseProps extends HTMLAttributes<HTMLDivElement> {
  /** Tighter type for comments, chat messages and cards. */
  compact?: boolean;
}

/**
 * Long-form typography for content you render yourself (lesson bodies, policies, AI answers).
 * Headings use the display serif, links the brand colour, and the measure stays readable.
 * Inside it, mark app UI with `className="not-prose"` to opt out.
 */
export function Prose({ compact = false, className, children, ...rest }: ProseProps) {
  return (
    <div className={cn('prose prose-guild', compact && 'prose-compact', className)} {...rest}>
      {children}
    </div>
  );
}
