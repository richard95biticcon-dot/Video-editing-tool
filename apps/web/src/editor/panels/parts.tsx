/** What the panels on the left are put together from. */
import { ChevronDown, Search, X } from 'lucide-react';
import { useLayoutEffect, useState, type ComponentProps, type ReactNode, type RefObject } from 'react';
import { cx } from '../../lib/format';
import { Input } from '../../ui';
import css from './parts.module.css';

export const Panel = ({ children, className, ...rest }: ComponentProps<'div'>) => <div className={cx(css.panel, className)} {...rest}>{children}</div>;
/** The part that scrolls. */
export const PanelBody = ({ children, className, ...rest }: ComponentProps<'div'>) => <div className={cx(css.body, className)} {...rest}>{children}</div>;

/** The views of one panel, along its top edge. `children` go to the right end. */
export function PanelTabs<T extends string>({ value, options, onChange, label, children }: { value: T; options: readonly { value: T; label: string }[]; onChange: (value: T) => void; label: string; children?: ReactNode }) {
  return (
    <div className={css.head}>
      <div className={css.tabs} role="tablist" aria-label={label}>
        {options.map((o) => <button key={o.value} type="button" role="tab" aria-selected={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>)}
      </div>
      {children}
    </div>
  );
}

/** Folded sections stay folded while the app is open, so people can hide what they never use. */
const folded = new Set<string>();

export function Section({ title, about, count, action, fold, children }: { title: string; about?: ReactNode; count?: number; action?: ReactNode; /** Lets the heading fold it away, and remembers that under this name. */ fold?: string; children: ReactNode }) {
  const [open, setOpen] = useState(!fold || !folded.has(fold));
  const toggle = () => {
    if (open) folded.add(fold!);
    else folded.delete(fold!);
    setOpen(!open);
  };
  const heading = <>{title}{count !== undefined && <small>{count}</small>}</>;
  return (
    <section className={css.section}>
      <div className={css.sectionHead}>
        <h3>{fold ? <button type="button" aria-expanded={open} onClick={toggle}><ChevronDown size={13} />{heading}</button> : heading}</h3>
        {action}
      </div>
      {open && about && <p className={css.about}>{about}</p>}
      {open && children}
    </section>
  );
}

export function SearchBox({ value, onChange, label, className, ...rest }: { value: string; onChange: (value: string) => void; label: string } & Omit<ComponentProps<'input'>, 'value' | 'onChange'>) {
  return (
    <div className={cx(css.search, className)}>
      <Search size={14} />
      <Input
        value={value}
        aria-label={label}
        placeholder={label}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return;
          e.stopPropagation();
          if (value) onChange('');
          else e.currentTarget.blur();
        }}
        {...rest}
      />
      {value && <button type="button" aria-label="Clear the search" onClick={() => onChange('')}><X size={13} /></button>}
    </div>
  );
}

/** Follows the size of an element. Zero until it has been measured. */
export function useSize(ref: RefObject<HTMLElement | null>): { width: number; height: number } {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const read = () => setSize({ width: element.clientWidth, height: element.clientHeight });
    read();
    const observer = new ResizeObserver(read);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}
