import type { ReactNode } from 'react';
import {
  AtSign,
  Award,
  Bell,
  CalendarDays,
  CircleCheckBig,
  Crown,
  Heart,
  Megaphone,
  MessageCircle,
  Reply,
  TrendingUp,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Notification, NotificationType } from '@guild/shared/messaging';
import { Avatar, RelativeTime, cn } from '@/ui';
import { isInternalLink } from '../format.tsx';

const ICONS: Record<NotificationType, LucideIcon> = {
  comment: MessageCircle,
  reply: Reply,
  mention: AtSign,
  reaction: Heart,
  follow: UserPlus,
  badge: Award,
  level: TrendingUp,
  track: CircleCheckBig,
  event: CalendarDays,
  tier: Crown,
  announcement: Megaphone,
};

const TONES: Record<NotificationType, string> = {
  comment: 'bg-brand-soft text-brand-text',
  reply: 'bg-brand-soft text-brand-text',
  mention: 'bg-info-soft text-info-text',
  reaction: 'bg-accent-soft text-accent-text',
  follow: 'bg-success-soft text-success-text',
  badge: 'bg-gold-soft text-gold-text',
  level: 'bg-gold-soft text-gold-text',
  track: 'bg-success-soft text-success-text',
  event: 'bg-info-soft text-info-text',
  tier: 'bg-gold-soft text-gold-text',
  announcement: 'bg-accent-soft text-accent-text',
};

export interface NotificationItemProps {
  notification: Notification;
  /** Called when the member opens it (before any navigation). */
  onOpen: (notification: Notification) => void;
  /** A tighter row for the dropdown under the bell. */
  compact?: boolean;
}

/** One notification: who or what, the sentence, when. The whole row opens it and marks it read. */
export function NotificationItem({ notification, onOpen, compact = false }: NotificationItemProps) {
  const Icon = ICONS[notification.type] ?? Bell;
  const unread = !notification.read;
  const className = cn(
    'flex w-full items-start gap-3 text-left transition-colors duration-(--duration-fast) hover:bg-fg/5 focus-visible:outline-offset-[-2px]',
    compact ? 'rounded-lg px-2.5 py-2.5' : 'px-4 py-3.5 sm:px-5',
    unread && !compact && 'bg-brand-soft/40',
  );

  const content: ReactNode = (
    <>
      {notification.actor ? (
        <Avatar
          name={notification.actor.name}
          src={notification.actor.avatarUrl}
          seed={notification.actor.id}
          size={compact ? 'sm' : 'md'}
          decorative
          badge={
            <span className={cn('grid size-4.5 place-items-center rounded-full ring-2 ring-surface', TONES[notification.type])}>
              <Icon className="size-2.5" aria-hidden="true" />
            </span>
          }
        />
      ) : (
        <span aria-hidden="true" className={cn('grid shrink-0 place-items-center rounded-full', compact ? 'size-8' : 'size-10', TONES[notification.type])}>
          <Icon className={compact ? 'size-4' : 'size-5'} />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className={cn('block text-fg', compact ? 'text-sm' : 'text-[0.9375rem]', unread ? 'font-semibold' : 'font-medium')}>{notification.title}</span>
        {notification.body ? <span className={cn('mt-0.5 block text-muted', compact ? 'line-clamp-2 text-xs' : 'text-sm')}>{notification.body}</span> : null}
        <RelativeTime date={notification.createdAt} className="mt-1 block text-xs text-faint" />
      </span>
      {unread ? (
        <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-accent">
          <span className="sr-only">Unread</span>
        </span>
      ) : null}
    </>
  );

  const open = () => onOpen(notification);
  if (notification.link && isInternalLink(notification.link)) {
    return (
      <Link to={notification.link} onClick={open} className={className}>
        {content}
      </Link>
    );
  }
  if (notification.link && /^https?:\/\//i.test(notification.link)) {
    return (
      <a href={notification.link} target="_blank" rel="noopener noreferrer" onClick={open} className={className}>
        {content}
      </a>
    );
  }
  return (
    <button type="button" onClick={open} className={className}>
      {content}
    </button>
  );
}
