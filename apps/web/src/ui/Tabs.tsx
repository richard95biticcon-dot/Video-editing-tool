import { createContext, use, useId, useMemo, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { NavLink, useLocation, type To } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn.ts';
import { useControllableState, useScrollReveal } from './internal/hooks.ts';

interface TabsContextValue {
  value: string;
  select: (value: string) => void;
  baseId: string;
}

const TabsContext = createContext<TabsContextValue | null>(null);

function useTabs(component: string): TabsContextValue {
  const context = use(TabsContext);
  if (!context) throw new Error(`<${component}> must be used inside <Tabs>`);
  return context;
}

const safeId = (value: string) => value.replace(/[^a-zA-Z0-9_-]/g, '_');

export interface TabsProps {
  /** Controlled selected tab. */
  value?: string;
  /** Initially selected tab when uncontrolled. */
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  className?: string;
  children: ReactNode;
}

/**
 * In-page tabs (WAI-ARIA tabs pattern: arrow keys move between tabs, Home / End jump, selection follows focus).
 *
 *   <Tabs defaultValue="overview">
 *     <TabList label="Track sections">
 *       <Tab value="overview">Overview</Tab>
 *       <Tab value="lessons">Lessons</Tab>
 *     </TabList>
 *     <TabPanel value="overview">…</TabPanel>
 *     <TabPanel value="lessons">…</TabPanel>
 *   </Tabs>
 *
 * For tabs that are separate URLs, use <NavTabs>.
 */
export function Tabs({ value, defaultValue = '', onValueChange, className, children }: TabsProps) {
  const [current, setCurrent] = useControllableState(value, defaultValue, onValueChange);
  const baseId = useId();
  const context = useMemo(() => ({ value: current, select: setCurrent, baseId }), [current, setCurrent, baseId]);
  return (
    <TabsContext value={context}>
      <div className={className}>{children}</div>
    </TabsContext>
  );
}

const TAB_LIST = 'scrollbar-none -mb-px flex gap-1 overflow-x-auto';
const TAB_BASE =
  'relative inline-flex h-11 shrink-0 items-center gap-2 px-3 text-sm font-semibold whitespace-nowrap text-muted ' +
  'transition-colors duration-(--duration-fast) hover:text-fg ' +
  'after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-transparent after:transition-colors ' +
  'focus-visible:outline-offset-[-2px] disabled:pointer-events-none disabled:opacity-40';
const TAB_ACTIVE = 'text-fg after:bg-accent';

export interface TabListProps {
  /** Accessible name of the tab list. */
  label: string;
  className?: string;
  children: ReactNode;
}

export function TabList({ label, className, children }: TabListProps) {
  const { select } = useTabs('TabList');
  const list = useRef<HTMLDivElement>(null);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const tabs = [...(list.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]:not(:disabled)') ?? [])];
    const index = tabs.findIndex((tab) => tab === document.activeElement);
    if (index === -1) return;
    let next = index;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault();
    const target = tabs[next];
    if (!target) return;
    target.focus();
    target.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    const value = target.dataset.value;
    if (value !== undefined) select(value);
  };

  return (
    <div className={cn('border-b border-line', className)}>
      <div ref={list} role="tablist" aria-label={label} aria-orientation="horizontal" onKeyDown={onKeyDown} className={TAB_LIST}>
        {children}
      </div>
    </div>
  );
}

export interface TabProps {
  value: string;
  icon?: LucideIcon;
  /** Count or badge after the label. */
  trailing?: ReactNode;
  disabled?: boolean;
  children: ReactNode;
}

export function Tab({ value, icon: Icon, trailing, disabled = false, children }: TabProps) {
  const { value: current, select, baseId } = useTabs('Tab');
  const selected = current === value;
  return (
    <button
      type="button"
      role="tab"
      id={`${baseId}-tab-${safeId(value)}`}
      aria-selected={selected}
      aria-controls={`${baseId}-panel-${safeId(value)}`}
      tabIndex={selected ? 0 : -1}
      data-value={value}
      disabled={disabled}
      onClick={() => select(value)}
      className={cn(TAB_BASE, selected && TAB_ACTIVE)}
    >
      {Icon ? <Icon className="size-4" aria-hidden="true" /> : null}
      {children}
      {trailing}
    </button>
  );
}

export interface TabPanelProps {
  value: string;
  /** Keep the panel mounted (hidden) when it is not selected, to preserve its state. */
  keepMounted?: boolean;
  className?: string;
  children: ReactNode;
}

export function TabPanel({ value, keepMounted = false, className, children }: TabPanelProps) {
  const { value: current, baseId } = useTabs('TabPanel');
  const selected = current === value;
  if (!selected && !keepMounted) return null;
  return (
    <div
      role="tabpanel"
      id={`${baseId}-panel-${safeId(value)}`}
      aria-labelledby={`${baseId}-tab-${safeId(value)}`}
      hidden={!selected}
      tabIndex={0}
      className={cn('pt-5 focus-visible:outline-offset-4', className)}
    >
      {children}
    </div>
  );
}

export interface NavTabItem {
  to: To;
  label: ReactNode;
  icon?: LucideIcon;
  /** Match only the exact path (use for the index tab of a section). */
  end?: boolean;
}

/** Tabs where every tab is its own route (settings sections, profile sub-pages). Rendered as links with aria-current. */
export function NavTabs({ label, items, className }: { label: string; items: ReadonlyArray<NavTabItem>; className?: string }) {
  // On a phone the row scrolls sideways: keep the tab of the current page in view and fade the edge that hides more.
  const { pathname } = useLocation();
  const { ref, style } = useScrollReveal<HTMLDivElement>(pathname);
  return (
    <nav aria-label={label} className={cn('border-b border-line', className)}>
      <div ref={ref} style={style} className={TAB_LIST}>
        {items.map((item, index) => {
          const Icon = item.icon;
          return (
            <NavLink key={index} to={item.to} end={item.end} className={({ isActive }) => cn(TAB_BASE, isActive && TAB_ACTIVE)}>
              {Icon ? <Icon className="size-4" aria-hidden="true" /> : null}
              {item.label}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
