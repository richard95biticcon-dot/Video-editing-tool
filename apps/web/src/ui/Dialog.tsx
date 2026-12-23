import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn.ts';
import { Button, IconButton, type ButtonVariant } from './Button.tsx';
import { focusableWithin, useLatest, useScrollLock } from './internal/hooks.ts';
import { Portal } from './ThemeScope.tsx';

// Open modals, innermost last: only the top one reacts to Escape and traps focus.
const modalStack: symbol[] = [];

interface ModalShellProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  /** Hide the title visually (it still names the dialog). */
  hideTitle?: boolean;
  /** Sticky footer, usually the action buttons. */
  footer?: ReactNode;
  /** Set false for flows that must be completed or cancelled explicitly: no overlay click, no Escape, no close button. */
  dismissable?: boolean;
  /** Element to focus on open. Defaults to the first `[data-autofocus]`, else the first focusable control. */
  initialFocusRef?: RefObject<HTMLElement | null>;
  children?: ReactNode;
  /** Classes of the positioning layer and the panel, supplied by Dialog / Sheet. */
  layerClassName: string;
  panelClassName: string;
  bodyClassName?: string;
  handle?: boolean;
}

function ModalShell({
  open,
  onClose,
  title,
  description,
  hideTitle = false,
  footer,
  dismissable = true,
  initialFocusRef,
  children,
  layerClassName,
  panelClassName,
  bodyClassName,
  handle = false,
}: ModalShellProps) {
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const latestClose = useLatest(onClose);
  const [token] = useState(() => Symbol('modal'));

  useScrollLock(open);

  // Focus management: move focus in on open, give it back to the trigger on close.
  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    modalStack.push(token);

    const container = panel.current;
    if (container) {
      const target =
        initialFocusRef?.current ??
        container.querySelector<HTMLElement>('[data-autofocus]') ??
        focusableWithin(container).find((element) => !element.hasAttribute('data-modal-close')) ??
        container;
      target.focus({ preventScroll: true });
    }

    return () => {
      const index = modalStack.indexOf(token);
      if (index !== -1) modalStack.splice(index, 1);
      if (previouslyFocused?.isConnected) previouslyFocused.focus({ preventScroll: true });
    };
  }, [open, token, initialFocusRef]);

  // Focus that escapes (e.g. by a click on the page behind a portal) is pulled back in.
  useEffect(() => {
    if (!open) return;
    const onFocusIn = (event: FocusEvent) => {
      const container = panel.current;
      if (!container || modalStack.at(-1) !== token) return;
      const target = event.target as Node | null;
      if (target && !container.contains(target) && !(target instanceof Element && target.closest('[data-overlay-root]'))) {
        (focusableWithin(container)[0] ?? container).focus({ preventScroll: true });
      }
    };
    document.addEventListener('focusin', onFocusIn);
    return () => document.removeEventListener('focusin', onFocusIn);
  }, [open, token]);

  if (!open) return null;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (modalStack.at(-1) !== token) return;
    if (event.key === 'Escape') {
      event.stopPropagation();
      if (dismissable) latestClose.current();
      return;
    }
    if (event.key !== 'Tab') return;
    const container = panel.current;
    if (!container) return;
    const focusable = focusableWithin(container);
    const first = focusable[0];
    const last = focusable.at(-1);
    if (!first || !last) {
      event.preventDefault();
      container.focus();
      return;
    }
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === container)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <Portal>
      <div className={cn('fixed inset-0 z-50 flex', layerClassName)} onKeyDown={onKeyDown}>
        <div
          aria-hidden="true"
          data-testid="modal-overlay"
          className="absolute inset-0 animate-fade-in bg-overlay backdrop-blur-[2px]"
          onClick={dismissable ? () => latestClose.current() : undefined}
        />
        <div
          ref={panel}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={description ? descriptionId : undefined}
          tabIndex={-1}
          className={cn('relative flex max-h-full min-h-0 flex-col bg-raised text-fg shadow-xl outline-none', panelClassName)}
        >
          {handle ? <div aria-hidden="true" className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-line-strong" /> : null}
          <div className={cn('flex shrink-0 items-start justify-between gap-4 px-5 pt-5 sm:px-6', hideTitle && !dismissable && 'sr-only')}>
            <div className="min-w-0">
              <h2 id={titleId} className={cn('text-heading', hideTitle && 'sr-only')}>
                {title}
              </h2>
              {description ? (
                <p id={descriptionId} className={cn('mt-1 text-sm text-muted', hideTitle && 'sr-only')}>
                  {description}
                </p>
              ) : null}
            </div>
            {dismissable ? (
              <IconButton label="Close" icon={X} size="sm" className="-mt-1 -mr-2" onClick={() => latestClose.current()} data-modal-close="" />
            ) : null}
          </div>
          <div className={cn('min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6', bodyClassName)}>{children}</div>
          {footer ? (
            <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-line px-5 py-4 sm:flex-row sm:justify-end sm:px-6">{footer}</div>
          ) : null}
        </div>
      </div>
    </Portal>
  );
}

type SharedModalProps = Omit<ModalShellProps, 'layerClassName' | 'panelClassName' | 'handle'>;

export interface DialogProps extends SharedModalProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const DIALOG_SIZES = { sm: 'sm:max-w-sm', md: 'sm:max-w-lg', lg: 'sm:max-w-2xl', xl: 'sm:max-w-4xl' } as const;

/**
 * A modal dialog: traps focus, closes on Escape or an overlay click, locks page scroll and returns
 * focus to the element that opened it.
 *
 *   <Dialog open={open} onClose={() => setOpen(false)} title="New post"
 *           footer={<><Button variant="ghost" onClick={close}>Cancel</Button><Button onClick={save}>Publish</Button></>}>
 *     …
 *   </Dialog>
 */
export function Dialog({ size = 'md', ...rest }: DialogProps) {
  return (
    <ModalShell
      {...rest}
      layerClassName="items-end justify-center p-0 sm:items-center sm:p-6"
      panelClassName={cn(
        'w-full animate-sheet-up rounded-t-2xl pb-(--safe-bottom) sm:animate-pop-in sm:rounded-2xl sm:pb-0',
        'max-h-[92dvh] sm:max-h-[min(44rem,calc(100dvh-3rem))]',
        DIALOG_SIZES[size],
      )}
    />
  );
}

export interface SheetProps extends SharedModalProps {
  /** Edge the sheet slides from. "bottom" is the mobile default; "right" suits detail panels on desktop. */
  side?: 'bottom' | 'right' | 'left';
}

const SHEET_LAYERS = { bottom: 'items-end justify-center', right: 'justify-end', left: 'justify-start' } as const;
const SHEET_PANELS = {
  bottom: 'w-full max-h-[92dvh] animate-sheet-up rounded-t-2xl pb-(--safe-bottom) sm:max-w-2xl',
  right: 'h-full w-[min(26rem,calc(100vw-2.5rem))] animate-sheet-right pt-(--safe-top) pb-(--safe-bottom)',
  left: 'h-full w-[min(20rem,calc(100vw-2.5rem))] animate-sheet-left pt-(--safe-top) pb-(--safe-bottom)',
} as const;

/** A panel that slides in from an edge. Same behaviour as Dialog; use it for menus, filters and pickers on phones. */
export function Sheet({ side = 'bottom', ...rest }: SheetProps) {
  return <ModalShell {...rest} handle={side === 'bottom'} layerClassName={SHEET_LAYERS[side]} panelClassName={SHEET_PANELS[side]} />;
}

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** "danger" for destructive actions. */
  tone?: 'default' | 'danger';
  /** May return a promise: the confirm button shows a spinner until it settles, then the dialog closes. */
  onConfirm: () => void | Promise<void>;
}

/** "Are you sure?" with the safe choice focused first. */
export function ConfirmDialog({ open, onClose, title, description, confirmLabel = 'Confirm', cancelLabel = 'Cancel', tone = 'default', onConfirm }: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false);
  const cancel = useRef<HTMLButtonElement>(null);
  const confirmVariant: ButtonVariant = tone === 'danger' ? 'danger' : 'primary';

  const confirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={busy ? () => undefined : onClose}
      title={title}
      size="sm"
      initialFocusRef={cancel}
      footer={
        <>
          <Button ref={cancel} variant="secondary" onClick={onClose} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button variant={confirmVariant} onClick={() => void confirm()} loading={busy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {description ? <div className="text-body text-muted">{description}</div> : null}
    </Dialog>
  );
}
