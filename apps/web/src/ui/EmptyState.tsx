import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { To } from 'react-router-dom';
import { cn } from '@/lib/cn.ts';
import { Button, type ButtonVariant } from './Button.tsx';

export interface StateAction {
  label: string;
  /** Navigate with the router… */
  to?: To;
  /** …or run a handler. */
  onClick?: () => void;
  icon?: LucideIcon;
  variant?: ButtonVariant;
}

export function StateActionButton({ action, size, fallbackVariant }: { action: StateAction; size: 'sm' | 'md'; fallbackVariant: ButtonVariant }) {
  const variant = action.variant ?? fallbackVariant;
  if (action.to !== undefined) {
    return (
      <Button to={action.to} variant={variant} size={size} icon={action.icon}>
        {action.label}
      </Button>
    );
  }
  return (
    <Button onClick={action.onClick} variant={variant} size={size} icon={action.icon}>
      {action.label}
    </Button>
  );
}

export interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: StateAction;
  secondaryAction?: StateAction;
  /** "sm" fits inside cards and widgets; "md" is for whole pages and sections. */
  size?: 'sm' | 'md';
  /** Heading level of the title, to keep the document outline honest. Use 1 when the state is the whole page. */
  headingLevel?: 1 | 2 | 3 | 4;
  className?: string;
  children?: ReactNode;
}

/** What a view shows when there is nothing to show yet: say what belongs here and offer the next step. */
export function EmptyState({ icon: Icon, title, description, action, secondaryAction, size = 'md', headingLevel = 2, className, children }: EmptyStateProps) {
  const Heading = `h${headingLevel}` as 'h1' | 'h2' | 'h3' | 'h4';
  const small = size === 'sm';
  return (
    <div className={cn('mx-auto flex max-w-md flex-col items-center text-center', small ? 'gap-2 px-4 py-6' : 'gap-3 px-6 py-12', className)}>
      {Icon ? (
        <span
          aria-hidden="true"
          className={cn(
            'grid place-items-center rounded-2xl bg-brand-soft text-brand-text',
            small ? 'mb-1 size-10 [&>svg]:size-5' : 'mb-2 size-14 -rotate-3 [&>svg]:size-7',
          )}
        >
          <Icon strokeWidth={1.75} />
        </span>
      ) : null}
      <Heading className={small ? 'text-subheading' : 'text-heading'}>{title}</Heading>
      {description ? <p className={cn('text-muted', small ? 'text-caption' : 'text-body')}>{description}</p> : null}
      {children}
      {action || secondaryAction ? (
        <div className={cn('flex flex-wrap items-center justify-center gap-2', small ? 'mt-2' : 'mt-3')}>
          {action ? <StateActionButton action={action} size={small ? 'sm' : 'md'} fallbackVariant="primary" /> : null}
          {secondaryAction ? <StateActionButton action={secondaryAction} size={small ? 'sm' : 'md'} fallbackVariant="ghost" /> : null}
        </div>
      ) : null}
    </div>
  );
}
