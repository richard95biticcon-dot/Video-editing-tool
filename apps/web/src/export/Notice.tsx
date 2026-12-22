import { Info, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { cx } from '../lib/format';
import css from './export.module.css';

/** Something to know before the file is made, with what can be done about it. `quiet` is for what is no fault. */
export function Notice({ children, action, quiet }: { children: ReactNode; action?: ReactNode; quiet?: boolean }) {
  return (
    <div className={cx(css.notice, quiet && css.quiet)}>
      {quiet ? <Info size={14} /> : <TriangleAlert size={14} />}
      <p>{children}</p>
      {action}
    </div>
  );
}
