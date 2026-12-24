import { Check, ChevronDown, CircleAlert, CircleCheck, Info, Sparkles, X } from 'lucide-react';
import { ContextMenu, Dialog as RDialog, DropdownMenu, Popover as RPopover, Select as RSelect, Tooltip } from 'radix-ui';
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { useShownKey } from '../keys/store';
import { printCombo } from '../lib/shortcuts';
import { closeToast, holdToasts, useApp } from '../state/app';
import css from './overlay.module.css';
import { quietPlace, type Place, type Pressed } from './quiet';

function Key({ of }: { of: string }) {
  const key = useShownKey(of);
  return key && <kbd>{printCombo(key)}</kbd>;
}

/** `shortcut` is an action of keys/catalog.ts, whose key a person can change, or a combination that never changes, e.g. "enter". */
export function Tip({ label, shortcut, side = 'bottom', children }: { label: ReactNode; shortcut?: string; side?: 'top' | 'bottom' | 'left' | 'right'; children: ReactElement }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className={css.tip} side={side} sideOffset={6} collisionPadding={8}>
          {label}
          {shortcut && <Key of={shortcut} />}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

/**
 * Who has the focus when something opens: the field with autoFocus, or else the window itself, not its first button, whose hint would cover what is beside
 * it. A dialog that lies below takes the focus back from the field until the new window is in charge, so the field gets it once more here.
 */
function giveFocus(e: Event): void {
  e.preventDefault();
  const own = e.currentTarget as HTMLElement;
  (own.querySelector<HTMLElement>('[data-wants-focus]') ?? own).focus();
}

/** A `width` of "full" takes the whole page and leaves no margin around what is inside. With `bare`, the title is only read out and the window sits near the top. */
export function Dialog({ open, onClose, title, about, width = 520, bare, footer, children }: { open: boolean; onClose: () => void; title: string; about?: ReactNode; width?: number | 'full'; bare?: boolean; footer?: ReactNode; children: ReactNode }) {
  const full = width === 'full';
  return (
    <RDialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <RDialog.Portal>
        <RDialog.Overlay className={css.scrim} />
        {/* A press on a message is meant for the message. */}
        <RDialog.Content className={css.dialog} data-full={full || undefined} data-bare={bare || undefined} style={full ? undefined : { maxWidth: width }} onOpenAutoFocus={giveFocus} onInteractOutside={(e) => { if ((e.target as Element).closest(`.${css.toast}`)) e.preventDefault(); }} {...(about ? {} : { 'aria-describedby': undefined })}>
          <header>
            <div>
              <RDialog.Title asChild>
                <h2>{title}</h2>
              </RDialog.Title>
              {about && (
                <RDialog.Description asChild>
                  <p>{about}</p>
                </RDialog.Description>
              )}
            </div>
            <RDialog.Close aria-label="Close" className={css.close}>
              <X size={16} />
            </RDialog.Close>
          </header>
          <div className={css.body}>{children}</div>
          {footer && <footer>{footer}</footer>}
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

export function Popover({ trigger, children, side = 'bottom', align = 'start', width, open, onOpenChange }: { trigger: ReactElement; children: ReactNode; side?: 'top' | 'bottom' | 'left' | 'right'; align?: 'start' | 'center' | 'end'; width?: number; open?: boolean; onOpenChange?: (open: boolean) => void }) {
  return (
    <RPopover.Root {...(open === undefined ? {} : { open })} {...(onOpenChange ? { onOpenChange } : {})}>
      <RPopover.Trigger asChild>{trigger}</RPopover.Trigger>
      <RPopover.Portal>
        <RPopover.Content className={css.popover} side={side} align={align} sideOffset={6} collisionPadding={8} style={width ? { width } : undefined} onOpenAutoFocus={giveFocus}>
          {children}
        </RPopover.Content>
      </RPopover.Portal>
    </RPopover.Root>
  );
}

export type MenuEntry =
  /** `why` says what is missing while it is disabled. `face`: a small picture of what is meant, in place of an icon. */
  | { label: string; icon?: ReactNode; face?: ReactNode; shortcut?: string; tone?: 'danger' | 'ai'; disabled?: boolean; why?: string; checked?: boolean; run: () => void }
  /** `clear`: what lies in it says everything without the name of this menu. */
  | { label: string; icon?: ReactNode; items: MenuEntry[]; disabled?: boolean; tone?: 'ai'; clear?: true }
  | { heading: string }
  | 'line'
  | false
  | null
  | undefined;

function renderEntries(entries: MenuEntry[], M: typeof DropdownMenu | typeof ContextMenu): ReactNode {
  return entries.map((entry, i) => {
    if (!entry) return null;
    if (entry === 'line') return <hr key={i} />;
    if ('heading' in entry) return <div key={i} className={css.menuLabel}>{entry.heading}</div>;
    if ('items' in entry) {
      return (
        <M.Sub key={i}>
          <M.SubTrigger className={css.item} data-tone={entry.tone} disabled={entry.disabled}>
            {entry.icon}
            <span>{entry.label}</span>
            <ChevronDown size={13} style={{ transform: 'rotate(-90deg)' }} />
          </M.SubTrigger>
          <M.Portal>
            <M.SubContent className={css.menu} sideOffset={6} collisionPadding={8}>
              {renderEntries(entry.items, M)}
            </M.SubContent>
          </M.Portal>
        </M.Sub>
      );
    }
    return (
      <M.Item key={i} className={css.item} data-tone={entry.tone} disabled={entry.disabled} title={entry.disabled ? entry.why : undefined} onSelect={entry.run}>
        {entry.checked !== undefined ? entry.checked ? <Check size={14} /> : <i style={{ width: 14 }} /> : entry.icon}
        {entry.face && <i className={css.face}>{entry.face}</i>}
        <span>{entry.label}</span>
        {entry.shortcut && <Key of={entry.shortcut} />}
      </M.Item>
    );
  });
}

/** `entries` may be a function; it runs once, each time the menu opens. */
export function Menu({ trigger, entries, align = 'start', side = 'bottom' }: { trigger: ReactElement; entries: MenuEntry[] | (() => MenuEntry[]); align?: 'start' | 'center' | 'end'; side?: 'top' | 'bottom' | 'left' | 'right' }) {
  const [made, setMade] = useState<MenuEntry[]>([]);
  return (
    <DropdownMenu.Root modal={false} onOpenChange={(open) => open && typeof entries === 'function' && setMade(entries())}>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className={css.menu} align={align} side={side} sideOffset={5} collisionPadding={8} onCloseAutoFocus={(e) => e.preventDefault()}>
          {renderEntries(typeof entries === 'function' ? made : entries, DropdownMenu)}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Right-click menu for whatever it wraps. `entries` is only worked out when it opens. */
export function RightClick({ children, entries, onOpen }: { children: ReactElement; entries: () => MenuEntry[]; onOpen?: (open: boolean) => void }) {
  const [made, setMade] = useState<MenuEntry[]>([]);
  return (
    <ContextMenu.Root
      modal={false}
      onOpenChange={(open) => {
        if (open) setMade(entries());
        onOpen?.(open);
      }}
    >
      <ContextMenu.Trigger asChild>{children}</ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Content className={css.menu} collisionPadding={8}>
          {renderEntries(made, ContextMenu)}
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}

export interface SelectOption {
  value: string;
  label: string;
  about?: string | undefined;
  disabled?: boolean;
  /** Options of one group stand together under its name. */
  group?: string;
  /** A small drawing of it. */
  icon?: ReactNode;
  /** Font to preview the option in, or other styling. */
  style?: React.CSSProperties;
}

export function Select({ value, options, onChange, label, placeholder = 'Choose', id, className }: { value: string | null; options: SelectOption[]; onChange: (value: string) => void; label: string; placeholder?: string; id?: string; className?: string }) {
  return (
    <RSelect.Root value={value ?? ''} onValueChange={(v) => v && onChange(v)}>
      <RSelect.Trigger className={`${css.select} ${className ?? ''}`} aria-label={label} id={id}>
        <RSelect.Value placeholder={placeholder}>{options.find((o) => o.value === value)?.label}</RSelect.Value>
        <ChevronDown size={13} />
      </RSelect.Trigger>
      <RSelect.Portal>
        <RSelect.Content className={css.options} position="popper" sideOffset={4} collisionPadding={8}>
          <RSelect.Viewport>
            {options.map((o, i) => (
              <Fragment key={o.value}>
                {o.group && o.group !== options[i - 1]?.group && <div className={css.optionGroup}>{o.group}</div>}
                <RSelect.Item value={o.value} disabled={o.disabled} className={css.option}>
                  {o.icon}
                  <div>
                    <RSelect.ItemText>
                      <span style={o.style}>{o.label}</span>
                    </RSelect.ItemText>
                    {o.about && <small>{o.about}</small>}
                  </div>
                  <RSelect.ItemIndicator>
                    <Check size={13} />
                  </RSelect.ItemIndicator>
                </RSelect.Item>
              </Fragment>
            ))}
          </RSelect.Viewport>
        </RSelect.Content>
      </RSelect.Portal>
    </RSelect.Root>
  );
}

const TOAST_ICONS = { info: Info, ok: CircleCheck, error: CircleAlert, ai: Sparkles };

export function Toasts() {
  const toasts = useApp((s) => s.toasts);
  const stack = useRef<HTMLDivElement>(null);
  const pressed = useRef<Pressed | null>(null);
  const [place, setPlace] = useState<Place | null>(null);
  useEffect(() => {
    const note = ({ clientX: x, clientY: y }: PointerEvent) => (pressed.current = { x, y });
    window.addEventListener('pointerup', note, true);
    return () => window.removeEventListener('pointerup', note, true);
  }, []);
  useLayoutEffect(() => {
    if (!toasts.length) return setPlace(null);
    const settle = () => stack.current && !stack.current.matches(':hover') && setPlace((now) => quietPlace(stack.current!, now, pressed.current));
    settle();
    // A window or a list that opens meanwhile may have its buttons right there.
    const again = setInterval(settle, 600);
    return () => clearInterval(again);
  }, [toasts]);
  useEffect(() => {
    if (!toasts.length) holdToasts(document.hidden);
  }, [toasts]);
  useEffect(() => {
    const seen = () => holdToasts(document.hidden);
    document.addEventListener('visibilitychange', seen);
    return () => document.removeEventListener('visibilitychange', seen);
  }, []);
  return (
    <div ref={stack} className={css.toasts} data-high={place?.high || undefined} style={place ? { left: place.left } : undefined} role="status" aria-live="polite" onPointerEnter={() => holdToasts(true)} onPointerLeave={() => holdToasts(document.hidden)}>
      {toasts.map((t) => {
        const Icon = TOAST_ICONS[t.tone];
        return (
          <div key={t.id} className={css.toast} data-tone={t.tone}>
            <Icon size={16} />
            <div>
              <strong>{t.title}</strong>
              {t.detail && <p>{t.detail}</p>}
              {t.action && (
                <button
                  className={css.action}
                  onClick={() => {
                    t.action!.run();
                    closeToast(t.id);
                  }}
                >
                  {t.action.label}
                </button>
              )}
            </div>
            <button className={css.close} onClick={() => closeToast(t.id)} aria-label="Dismiss">
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export const OverlayProvider = ({ children }: { children: ReactNode }) => (
  <Tooltip.Provider delayDuration={450} skipDelayDuration={200}>
    {children}
  </Tooltip.Provider>
);
