import type { ReactNode } from 'react';
import { cn } from '@/lib/cn.ts';

export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  align?: 'left' | 'right';
  /** Extra classes for the cells of this column (width, wrapping). */
  className?: string;
}

export interface DataTableProps<T> {
  /** Names the table for assistive technology, and the scrollable region around it. */
  label: string;
  columns: ReadonlyArray<Column<T>>;
  rows: ReadonlyArray<T>;
  rowKey: (row: T) => string;
  /** Narrowest the table may get before it scrolls sideways, in rem. */
  minWidth?: number;
  className?: string;
}

/**
 * A table that stays usable on a phone: it scrolls sideways inside its own region (the page never does) while
 * the first column, which identifies the row, stays pinned. The region is focusable, so it scrolls with the
 * arrow keys as well.
 */
export function DataTable<T>({ label, columns, rows, rowKey, minWidth = 44, className }: DataTableProps<T>) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      // `relative` makes this the containing block of visually hidden text inside the table (sr-only is
      // absolutely positioned); without it such text in a far column would widen the page itself.
      className={cn('relative overflow-x-auto rounded-xl border border-line bg-surface shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring', className)}
    >
      <table className="w-full border-separate border-spacing-0 text-sm" style={{ minWidth: `${minWidth}rem` }}>
        <caption className="sr-only">{label}</caption>
        <thead>
          <tr>
            {columns.map((column, index) => (
              <th
                key={column.key}
                scope="col"
                className={cn(
                  'border-b border-line bg-wash px-3 py-2.5 text-xs font-semibold whitespace-nowrap text-muted first:pl-4 last:pr-4',
                  column.align === 'right' ? 'text-right' : 'text-left',
                  index === 0 && 'sticky left-0 z-10 shadow-[1px_0_0_var(--line)]',
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)} className="group">
              {columns.map((column, index) => {
                const classes = cn(
                  'border-b border-line px-3 py-2.5 align-middle text-fg group-last:border-b-0 first:pl-4 last:pr-4',
                  column.align === 'right' ? 'text-right' : 'text-left',
                  column.className,
                );
                // The first column names the row: a row header that stays in view while the rest scrolls.
                return index === 0 ? (
                  <th key={column.key} scope="row" className={cn(classes, 'sticky left-0 z-10 max-w-[11.5rem] bg-surface font-normal shadow-[1px_0_0_var(--line)] sm:max-w-xs')}>
                    {column.cell(row)}
                  </th>
                ) : (
                  <td key={column.key} className={classes}>
                    {column.cell(row)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
