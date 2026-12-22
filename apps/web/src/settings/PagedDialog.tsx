import { useEffect, useRef, type ReactNode } from 'react';
import { Dialog } from '../ui';
import css from './paged.module.css';

/**
 * A window with its pages listed on the left. It keeps its size while the pages change, and only the page scrolls.
 * `page` names the one that is open, so it starts at its top.
 */
export function PagedDialog({ title, list, page, onClose, width, footer, children }: { title: string; list: ReactNode; page: string; onClose: () => void; width: number; footer?: ReactNode; children: ReactNode }) {
  const body = useRef<HTMLDivElement>(null);
  // Newer browsers answer scrollTo with a promise, which React would take for a clean-up.
  useEffect(() => void body.current?.scrollTo(0, 0), [page]);
  return (
    <Dialog open onClose={onClose} title={title} width={width} footer={footer}>
      <div className={css.window} data-footer={footer ? true : undefined}>
        <nav className={css.list} aria-label={title}>{list}</nav>
        <div ref={body} className={css.page}>{children}</div>
      </div>
    </Dialog>
  );
}
