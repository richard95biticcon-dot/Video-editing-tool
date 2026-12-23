import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CircleAlert, CircleCheck, Info, X, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn.ts';
import { Portal } from './ThemeScope.tsx';

export type ToastVariant = 'default' | 'success' | 'error' | 'info';

export interface ToastOptions {
  title: string;
  description?: string;
  variant?: ToastVariant;
  /** Milliseconds before it disappears. 0 keeps it until dismissed. Defaults to 5s (8s for errors). */
  duration?: number;
  /** One optional action, e.g. Undo. The toast closes when it is used. */
  action?: { label: string; onClick: () => void };
}

interface ToastRecord extends ToastOptions {
  id: number;
}

export interface ToastApi {
  /** Show a toast. Returns its id. */
  (options: ToastOptions): number;
  success: (title: string, description?: string) => number;
  error: (title: string, description?: string) => number;
  info: (title: string, description?: string) => number;
  dismiss: (id: number) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

const MAX_VISIBLE = 4;

const ICONS: Record<ToastVariant, LucideIcon | null> = { default: null, success: CircleCheck, error: CircleAlert, info: Info };
const ICON_TONES: Record<ToastVariant, string> = {
  default: '',
  success: 'text-success-text',
  error: 'text-danger-text',
  info: 'text-info-text',
};

function ToastItem({ toast, onDismiss }: { toast: ToastRecord; onDismiss: (id: number) => void }) {
  const variant = toast.variant ?? 'default';
  const duration = toast.duration ?? (variant === 'error' ? 8000 : 5000);
  const [paused, setPaused] = useState(false);
  const Icon = ICONS[variant];

  useEffect(() => {
    if (duration <= 0 || paused) return;
    const timer = setTimeout(() => onDismiss(toast.id), duration);
    return () => clearTimeout(timer);
  }, [duration, paused, onDismiss, toast.id]);

  return (
    <li
      role={variant === 'error' ? 'alert' : 'status'}
      aria-atomic="true"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="pointer-events-auto flex w-full animate-rise-in items-start gap-3 rounded-xl border border-line bg-raised p-3.5 pr-2.5 text-fg shadow-lg"
    >
      {Icon ? <Icon className={cn('mt-0.5 size-5 shrink-0', ICON_TONES[variant])} aria-hidden="true" /> : null}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{toast.title}</p>
        {toast.description ? <p className="mt-0.5 text-caption text-muted">{toast.description}</p> : null}
        {toast.action ? (
          <button
            type="button"
            className="mt-2 rounded-sm text-sm font-semibold text-brand-text underline decoration-brand-text/40 underline-offset-4 hover:decoration-current"
            onClick={() => {
              toast.action?.onClick();
              onDismiss(toast.id);
            }}
          >
            {toast.action.label}
          </button>
        ) : null}
      </div>
      <button
        type="button"
        aria-label="Dismiss notification"
        onClick={() => onDismiss(toast.id)}
        className="touch-target grid size-7 shrink-0 place-items-center rounded-full text-muted hover:bg-fg/10 hover:text-fg"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </li>
  );
}

/**
 * Mount once near the root. Toasts stack at the bottom of the screen: above the tab bar on phones,
 * bottom-right on large screens.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastRecord[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const api = useMemo<ToastApi>(() => {
    const show = (options: ToastOptions): number => {
      const id = nextId.current;
      nextId.current += 1;
      setToasts((current) => [...current, { ...options, id }].slice(-MAX_VISIBLE));
      return id;
    };
    return Object.assign(show, {
      success: (title: string, description?: string) => show({ title, description, variant: 'success' }),
      error: (title: string, description?: string) => show({ title, description, variant: 'error' }),
      info: (title: string, description?: string) => show({ title, description, variant: 'info' }),
      dismiss,
    });
  }, [dismiss]);

  return (
    <ToastContext value={api}>
      {children}
      <Portal>
        <section
          aria-label="Notifications"
          data-overlay-root=""
          className="pointer-events-none fixed inset-x-0 bottom-0 z-[80] flex justify-center px-3 pb-[calc(var(--toast-offset,0px)+var(--safe-bottom)+0.75rem)] sm:justify-end sm:px-6 sm:pb-6"
        >
          <ol className="flex w-full max-w-sm flex-col gap-2">
            {toasts.map((toast) => (
              <ToastItem key={toast.id} toast={toast} onDismiss={dismiss} />
            ))}
          </ol>
        </section>
      </Portal>
    </ToastContext>
  );
}

/**
 *   const toast = useToast();
 *   toast.success('Lesson saved');
 *   toast.error('Could not publish', errorMessage(error));
 *   toast({ title: 'Post deleted', action: { label: 'Undo', onClick: restore } });
 */
export function useToast(): ToastApi {
  const context = use(ToastContext);
  if (!context) throw new Error('useToast must be used inside <ToastProvider>');
  return context;
}
