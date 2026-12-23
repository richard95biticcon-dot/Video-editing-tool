import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn.ts';
import { Button } from './Button.tsx';

/** [1, '…', 4, 5, 6, '…', 20] */
export function pageRange(page: number, pageCount: number, siblings = 1): Array<number | 'gap-start' | 'gap-end'> {
  const total = Math.max(1, pageCount);
  const current = Math.min(Math.max(1, page), total);
  const first = Math.max(2, current - siblings);
  const last = Math.min(total - 1, current + siblings);
  const result: Array<number | 'gap-start' | 'gap-end'> = [1];
  if (first > 2) result.push('gap-start');
  for (let p = first; p <= last; p += 1) result.push(p);
  if (last < total - 1) result.push('gap-end');
  if (total > 1) result.push(total);
  return result;
}

export interface PaginationProps {
  /** 1-based current page. */
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  /** Accessible name of the navigation landmark. */
  label?: string;
  className?: string;
}

const PAGE_BUTTON =
  'touch-target grid h-9 min-w-9 place-items-center rounded-full px-2 text-sm font-semibold tabular-nums transition-colors duration-(--duration-fast) disabled:pointer-events-none disabled:opacity-40';

/** Numbered pages, for lists with a known length (admin tables, search results). Feeds use <LoadMore>. */
export function Pagination({ page, pageCount, onPageChange, label = 'Pagination', className }: PaginationProps) {
  if (pageCount <= 1) return null;
  const current = Math.min(Math.max(1, page), pageCount);
  return (
    <nav aria-label={label} className={cn('flex items-center justify-center gap-1', className)}>
      <button type="button" className={cn(PAGE_BUTTON, 'text-muted hover:bg-fg/7 hover:text-fg')} disabled={current <= 1} onClick={() => onPageChange(current - 1)} aria-label="Previous page">
        <ChevronLeft className="size-4" aria-hidden="true" />
      </button>
      {pageRange(current, pageCount).map((item) =>
        typeof item === 'number' ? (
          <button
            key={item}
            type="button"
            className={cn(PAGE_BUTTON, item === current ? 'bg-inverse text-on-inverse' : 'text-muted hover:bg-fg/7 hover:text-fg')}
            aria-current={item === current ? 'page' : undefined}
            aria-label={`Page ${item}`}
            onClick={() => onPageChange(item)}
          >
            {item}
          </button>
        ) : (
          <span key={item} className="grid h-9 w-6 place-items-center text-faint" aria-hidden="true">
            …
          </span>
        ),
      )}
      <button type="button" className={cn(PAGE_BUTTON, 'text-muted hover:bg-fg/7 hover:text-fg')} disabled={current >= pageCount} onClick={() => onPageChange(current + 1)} aria-label="Next page">
        <ChevronRight className="size-4" aria-hidden="true" />
      </button>
    </nav>
  );
}

export interface LoadMoreProps {
  /** False once `nextCursor` is null: the component then renders `endLabel` or nothing. */
  hasMore: boolean;
  loading: boolean;
  onLoadMore: () => void;
  label?: string;
  /** Shown at the end of the list, e.g. "You are all caught up". */
  endLabel?: string;
  /** Load the next page automatically when the button scrolls into view. */
  auto?: boolean;
  className?: string;
}

/**
 * The control under every cursor-paginated list (Page<T> from @guild/shared):
 *   <LoadMore hasMore={query.hasNextPage} loading={query.isFetchingNextPage} onLoadMore={() => query.fetchNextPage()} />
 */
export function LoadMore({ hasMore, loading, onLoadMore, label = 'Load more', endLabel, auto = false, className }: LoadMoreProps) {
  const sentinel = useRef<HTMLDivElement>(null);
  const latest = useRef(onLoadMore);
  useEffect(() => {
    latest.current = onLoadMore;
  });

  useEffect(() => {
    const element = sentinel.current;
    if (!auto || !hasMore || loading || !element || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) latest.current();
      },
      { rootMargin: '400px 0px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [auto, hasMore, loading]);

  if (!hasMore) {
    return endLabel ? <p className={cn('py-6 text-center text-caption text-faint', className)}>{endLabel}</p> : null;
  }
  return (
    <div ref={sentinel} className={cn('flex justify-center py-4', className)}>
      <Button variant="secondary" onClick={onLoadMore} loading={loading}>
        {loading ? 'Loading' : label}
      </Button>
    </div>
  );
}
