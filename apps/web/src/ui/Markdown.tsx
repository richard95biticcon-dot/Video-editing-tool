import { Suspense, lazy } from 'react';
import { cn } from '@/lib/cn.ts';
import { SkeletonGroup, SkeletonText } from './Skeleton.tsx';

export interface MarkdownProps {
  /** Markdown source (GitHub-flavoured). Raw HTML in the source is never rendered. */
  children: string;
  /** Tighter type for comments, chat messages and cards. */
  compact?: boolean;
  className?: string;
}

const loadRenderer = () => import('./internal/MarkdownRenderer.tsx');
const MarkdownRenderer = lazy(loadRenderer);

/**
 * Downloads the Markdown renderer ahead of time, so the first <Markdown> on a page paints without a placeholder.
 * Call it from a page that is about to show Markdown (a lesson, a post, a chat).
 */
export function preloadMarkdown(): void {
  void loadRenderer().catch(() => undefined);
}

/**
 * Renders member- and library-authored Markdown safely: GFM tables, task lists and strikethrough,
 * no raw HTML, sanitised URLs, external links in a new tab with `noopener`, tables that scroll on
 * phones and code blocks with a copy button. Pictures are shown only when the app itself hosts them;
 * a picture on any other server is rendered as a link, so reading a post never contacts a third party.
 *
 * The parser is a separate chunk that loads the first time Markdown is shown; until then a text
 * skeleton of roughly the right height holds the space.
 */
export function Markdown({ children, compact = false, className }: MarkdownProps) {
  const lines = Math.min(6, Math.max(1, Math.ceil(children.length / 90)));
  return (
    <Suspense
      fallback={
        <SkeletonGroup label="Loading text" className={cn('max-w-[68ch] py-1', className)}>
          <SkeletonText lines={lines} />
        </SkeletonGroup>
      }
    >
      <MarkdownRenderer compact={compact} className={className}>
        {children}
      </MarkdownRenderer>
    </Suspense>
  );
}
