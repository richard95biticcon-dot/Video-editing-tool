import { CountBadge } from '@/ui';
import { useUnreadCounts } from '../data.ts';

/** Navigation badge: conversations with unread messages. Renders nothing when there are none. */
export function MessagesBadge() {
  const count = useUnreadCounts().data?.conversations ?? 0;
  return <CountBadge count={count} label={count === 1 ? 'unread conversation' : 'unread conversations'} />;
}

/** Navigation badge: unread notifications. */
export function NotificationsBadge() {
  const count = useUnreadCounts().data?.notifications ?? 0;
  return <CountBadge count={count} label={count === 1 ? 'unread notification' : 'unread notifications'} />;
}
