import {
  cloneElement,
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
import { Check, type LucideIcon } from 'lucide-react';
import { Link, type To } from 'react-router-dom';
import { cn } from '@/lib/cn.ts';
import { useFloating, useOutsidePointer, type FloatingAlign, type FloatingSide } from './internal/hooks.ts';
import { Portal } from './ThemeScope.tsx';

interface MenuContextValue {
  close: (returnFocus?: boolean) => void;
}
const MenuContext = createContext<MenuContextValue | null>(null);

function useMenu(): MenuContextValue {
  const context = use(MenuContext);
  if (!context) throw new Error('Menu items must be used inside <DropdownMenu>');
  return context;
}

interface TriggerProps {
  ref?: Ref<HTMLElement>;
  id?: string;
  onClick?: (event: MouseEvent<HTMLElement>) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void;
  'aria-haspopup'?: 'menu';
  'aria-expanded'?: boolean;
  'aria-controls'?: string;
}

export interface DropdownMenuProps {
  /** The element that opens the menu: a <Button>, an <IconButton> or any element that forwards ref and handlers. */
  trigger: ReactElement<TriggerProps>;
  /** Accessible name of the menu. Defaults to the trigger's own name. */
  label?: string;
  side?: FloatingSide;
  align?: FloatingAlign;
  /** Minimum width of the menu in rem. */
  minWidth?: number;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}

const ITEM_SELECTOR = '[role^="menuitem"]:not([aria-disabled="true"])';

/**
 * A menu of actions attached to a button (WAI-ARIA menu button pattern):
 * Enter / Space / ArrowDown open it, arrows and Home / End move, typing jumps to a matching item, Escape closes.
 *
 *   <DropdownMenu trigger={<IconButton icon={Ellipsis} label="Post actions" />} align="end">
 *     <DropdownMenuItem icon={Pencil} onSelect={edit}>Edit</DropdownMenuItem>
 *     <DropdownMenuSeparator />
 *     <DropdownMenuItem icon={Trash2} danger onSelect={remove}>Delete</DropdownMenuItem>
 *   </DropdownMenu>
 */
export function DropdownMenu({ trigger, label, side = 'bottom', align = 'start', minWidth = 13, onOpenChange, children }: DropdownMenuProps) {
  const [open, setOpenState] = useState(false);
  const triggerRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const focusOnOpen = useRef<'first' | 'last'>('first');
  const typeahead = useRef({ text: '', at: 0 });
  const menuId = useId();
  const triggerId = useId();

  const setOpen = useCallback(
    (next: boolean) => {
      setOpenState(next);
      onOpenChange?.(next);
    },
    [onOpenChange],
  );

  const close = useCallback(
    (returnFocus = true) => {
      setOpen(false);
      if (returnFocus) triggerRef.current?.focus({ preventScroll: true });
    },
    [setOpen],
  );

  const style = useFloating(open, triggerRef, menuRef, { side, align, offset: 6 });
  useOutsidePointer(open, [triggerRef, menuRef], () => close(false));

  const items = () => [...(menuRef.current?.querySelectorAll<HTMLElement>(ITEM_SELECTOR) ?? [])];

  // The menu is rendered hidden until it has been positioned, and a hidden element cannot take focus:
  // move focus in only once it is on screen.
  const positioned = open && style.visibility === 'visible';
  useEffect(() => {
    if (!positioned) return;
    const list = items();
    (focusOnOpen.current === 'last' ? list.at(-1) : list[0])?.focus({ preventScroll: true });
  }, [positioned]);

  const context = useMemo(() => ({ close }), [close]);

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const list = items();
    const index = list.findIndex((item) => item === document.activeElement);
    const focusAt = (i: number) => list[(i + list.length) % list.length]?.focus({ preventScroll: true });

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        focusAt(index + 1);
        return;
      case 'ArrowUp':
        event.preventDefault();
        focusAt(index === -1 ? list.length - 1 : index - 1);
        return;
      case 'Home':
        event.preventDefault();
        focusAt(0);
        return;
      case 'End':
        event.preventDefault();
        focusAt(list.length - 1);
        return;
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        close();
        return;
      case 'Tab':
        close(false);
        return;
      default:
    }

    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && event.key !== ' ') {
      const now = Date.now();
      const buffer = now - typeahead.current.at > 600 ? event.key : typeahead.current.text + event.key;
      typeahead.current = { text: buffer, at: now };
      const match = list.find((item) => item.textContent?.trim().toLowerCase().startsWith(buffer.toLowerCase()));
      match?.focus({ preventScroll: true });
    }
  };

  const triggerProps = trigger.props;
  const triggerElement = cloneElement(trigger, {
    ref: triggerRef,
    id: triggerProps.id ?? triggerId,
    'aria-haspopup': 'menu',
    'aria-expanded': open,
    'aria-controls': open ? menuId : undefined,
    onClick: (event: MouseEvent<HTMLElement>) => {
      triggerProps.onClick?.(event);
      focusOnOpen.current = 'first';
      setOpen(!open);
    },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      triggerProps.onKeyDown?.(event);
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        focusOnOpen.current = event.key === 'ArrowUp' ? 'last' : 'first';
        setOpen(true);
      }
    },
  });

  return (
    <>
      {triggerElement}
      {open ? (
        <Portal>
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            data-overlay-root=""
            aria-label={label}
            aria-labelledby={label ? undefined : (triggerProps.id ?? triggerId)}
            aria-orientation="vertical"
            tabIndex={-1}
            onKeyDown={onMenuKeyDown}
            style={{ ...style, minWidth: `${minWidth}rem` }}
            className="z-[60] max-h-[min(28rem,calc(100dvh-1rem))] max-w-[calc(100vw-1rem)] animate-pop-in overflow-y-auto overscroll-contain rounded-lg border border-line bg-raised p-1.5 text-fg shadow-lg outline-none"
          >
            <MenuContext value={context}>{children}</MenuContext>
          </div>
        </Portal>
      ) : null}
    </>
  );
}

const ITEM_CLASSES =
  'flex min-h-11 w-full cursor-pointer items-center sm:min-h-10 gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium text-fg outline-none select-none ' +
  'hover:bg-fg/7 focus:bg-fg/7 aria-disabled:pointer-events-none aria-disabled:opacity-45';

export interface DropdownMenuItemProps {
  children: ReactNode;
  icon?: LucideIcon;
  /** Runs when the item is chosen with the pointer or the keyboard. */
  onSelect?: () => void;
  /** Makes the item a router link. */
  to?: To;
  /** Makes the item an external link (opens in a new tab). */
  href?: string;
  danger?: boolean;
  disabled?: boolean;
  /** Right-aligned hint: a shortcut, a count, the current value. */
  trailing?: ReactNode;
  /** Keep the menu open after selecting (rare: toggles inside a menu). */
  keepOpen?: boolean;
}

export function DropdownMenuItem({ children, icon: Icon, onSelect, to, href, danger = false, disabled = false, trailing, keepOpen = false }: DropdownMenuItemProps) {
  const { close } = useMenu();
  const classes = cn(ITEM_CLASSES, danger && 'text-danger-text hover:bg-danger-soft focus:bg-danger-soft');
  const content = (
    <>
      {Icon ? <Icon className={cn('size-4 shrink-0', danger ? 'text-danger-text' : 'text-muted')} aria-hidden="true" /> : null}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {trailing ? <span className="shrink-0 text-xs text-faint">{trailing}</span> : null}
    </>
  );
  const activate = () => {
    if (disabled) return;
    onSelect?.();
    if (!keepOpen) close(to === undefined && href === undefined);
  };

  if (to !== undefined && !disabled) {
    return (
      <Link role="menuitem" tabIndex={-1} to={to} className={classes} onClick={activate}>
        {content}
      </Link>
    );
  }
  if (href !== undefined && !disabled) {
    return (
      <a role="menuitem" tabIndex={-1} href={href} target="_blank" rel="noopener noreferrer" className={classes} onClick={activate}>
        {content}
      </a>
    );
  }
  return (
    <button type="button" role="menuitem" tabIndex={-1} aria-disabled={disabled || undefined} className={classes} onClick={activate}>
      {content}
    </button>
  );
}

interface RadioGroupContextValue {
  value: string;
  onValueChange: (value: string) => void;
}
const MenuRadioContext = createContext<RadioGroupContextValue | null>(null);

/** A group of mutually exclusive choices inside a menu (theme, sort order). */
export function DropdownMenuRadioGroup<T extends string>({ label, value, onValueChange, children }: { label: string; value: T; onValueChange: (value: T) => void; children: ReactNode }) {
  const context = useMemo(() => ({ value, onValueChange: onValueChange as (value: string) => void }), [value, onValueChange]);
  return (
    <div role="group" aria-label={label}>
      <DropdownMenuLabel>{label}</DropdownMenuLabel>
      <MenuRadioContext value={context}>{children}</MenuRadioContext>
    </div>
  );
}

export function DropdownMenuRadioItem({ value, icon: Icon, children }: { value: string; icon?: LucideIcon; children: ReactNode }) {
  const group = use(MenuRadioContext);
  if (!group) throw new Error('<DropdownMenuRadioItem> must be used inside <DropdownMenuRadioGroup>');
  const checked = group.value === value;
  return (
    <button type="button" role="menuitemradio" aria-checked={checked} tabIndex={-1} className={ITEM_CLASSES} onClick={() => group.onValueChange(value)}>
      {Icon ? <Icon className="size-4 shrink-0 text-muted" aria-hidden="true" /> : null}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      <Check className={cn('size-4 shrink-0 text-brand-text', !checked && 'invisible')} aria-hidden="true" />
    </button>
  );
}

export function DropdownMenuLabel({ children }: { children: ReactNode }) {
  return <div className="px-2.5 pt-2 pb-1 text-eyebrow text-faint">{children}</div>;
}

export function DropdownMenuSeparator() {
  return <div role="separator" className="-mx-1.5 my-1.5 h-px bg-line" />;
}
