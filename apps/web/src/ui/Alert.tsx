import type { ReactNode } from 'react';
import { CircleAlert, CircleCheck, Info, TriangleAlert, X, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn.ts';

export type AlertTone = 'info' | 'success' | 'warning' | 'danger' | 'neutral';

const TONES: Record<AlertTone, { box: string; icon: string; Icon: LucideIcon }> = {
  info: { box: 'border-info/25 bg-info-soft', icon: 'text-info-text', Icon: Info },
  success: { box: 'border-success/25 bg-success-soft', icon: 'text-success-text', Icon: CircleCheck },
  warning: { box: 'border-warning/30 bg-warning-soft', icon: 'text-warning-text', Icon: TriangleAlert },
  danger: { box: 'border-danger/25 bg-danger-soft', icon: 'text-danger-text', Icon: CircleAlert },
  neutral: { box: 'border-line bg-wash', icon: 'text-muted', Icon: Info },
};

export interface AlertProps {
  tone?: AlertTone;
  title?: ReactNode;
  children?: ReactNode;
  icon?: LucideIcon;
  /** Buttons or links under the message. */
  actions?: ReactNode;
  onDismiss?: () => void;
  className?: string;
}

/** An inline message that belongs to the content around it (form errors, notices). For transient feedback use a toast. */
export function Alert({ tone = 'info', title, children, icon, actions, onDismiss, className }: AlertProps) {
  const styles = TONES[tone];
  const Icon = icon ?? styles.Icon;
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn('flex items-start gap-3 rounded-lg border p-3.5 text-[0.9375rem] text-fg', styles.box, className)}
    >
      <Icon className={cn('mt-0.5 size-[1.125rem] shrink-0', styles.icon)} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className={cn('text-sm leading-relaxed', title ? 'mt-0.5 text-muted' : 'text-fg')}>{children}</div> : null}
        {actions ? <div className="mt-3 flex flex-wrap gap-2">{actions}</div> : null}
      </div>
      {onDismiss ? (
        <button type="button" onClick={onDismiss} aria-label="Dismiss" className="touch-target -m-1 grid size-7 shrink-0 place-items-center rounded-full text-muted hover:bg-fg/10 hover:text-fg">
          <X className="size-4" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
