import { useEffect, useId, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bell, BellRing, CheckCheck } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import type { Page } from '@guild/shared';
import type { Notification } from '@guild/shared/messaging';
import { type ApiError, errorMessage } from '@/lib/api.ts';
import { Button, CountBadge, EmptyState, ErrorState, Skeleton, SkeletonGroup, cn, useToast } from '@/ui';
import { NotificationItem } from './components/NotificationItem.tsx';
import { messagingApi, messagingKeys, useUnreadCounts } from './data.ts';
import { useMarkNotificationsRead } from './notifications.ts';
import { useMessagingSync } from './sync.ts';

const PREVIEW_COUNT = 6;

const TRIGGER_CLASSES =
  'touch-target relative grid size-10 shrink-0 place-items-center rounded-full text-muted transition-colors duration-(--duration-fast) hover:bg-fg/7 hover:text-fg';

function BellIcon({ unread }: { unread: number }) {
  return (
    <>
      <Bell className="size-[1.125rem]" aria-hidden="true" />
      <CountBadge count={unread} className="pointer-events-none absolute -top-0.5 -right-0.5 ring-2 ring-canvas" />
    </>
  );
}

function Panel({ id, labelledBy, onClose }: { id: string; labelledBy: string; onClose: () => void }) {
  const toast = useToast();
  const { markRead, markAllRead } = useMarkNotificationsRead();
  const unread = useUnreadCounts().data?.notifications ?? 0;
  const query = useQuery<Page<Notification>, ApiError>({
    queryKey: messagingKeys.notificationPreview,
    queryFn: ({ signal }) => messagingApi.notifications('all', null, PREVIEW_COUNT, signal),
    staleTime: 0,
  });

  const readAll = () => {
    markAllRead().catch((error: unknown) => toast.error('Could not mark everything as read', errorMessage(error)));
  };

  return (
    <div
      id={id}
      role="region"
      aria-labelledby={labelledBy}
      className="absolute top-[calc(100%+0.5rem)] right-0 z-40 flex max-h-[min(34rem,calc(100dvh-6rem))] w-96 animate-pop-in flex-col overflow-hidden rounded-xl border border-line bg-raised text-fg shadow-lg"
    >
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line py-2 pr-2 pl-4">
        <h2 id={labelledBy} className="text-subheading">
          Notifications
        </h2>
        <Button variant="ghost" size="sm" icon={CheckCheck} onClick={readAll} disabled={unread === 0}>
          Mark all read
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5">
        {query.isPending ? (
          <SkeletonGroup label="Loading notifications" className="flex flex-col gap-3 p-2.5">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="flex items-center gap-3">
                <Skeleton circle className="size-8 shrink-0" />
                <div className="flex flex-1 flex-col gap-2">
                  <Skeleton className="h-3.5 w-4/5" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
              </div>
            ))}
          </SkeletonGroup>
        ) : query.isError ? (
          <ErrorState size="sm" error={query.error} onRetry={() => void query.refetch()} />
        ) : query.data.items.length === 0 ? (
          <EmptyState size="sm" headingLevel={3} icon={BellRing} title="Nothing new" description="Replies, mentions and reminders show up here." />
        ) : (
          <ul className="flex flex-col">
            {query.data.items.map((notification) => (
              <li key={notification.id}>
                <NotificationItem
                  compact
                  notification={notification}
                  onOpen={(opened) => {
                    markRead(opened);
                    onClose();
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="shrink-0 border-t border-line p-1.5">
        <Link
          to="/notifications"
          onClick={onClose}
          className="flex min-h-10 items-center justify-center rounded-lg text-sm font-semibold text-brand-text hover:bg-fg/5"
        >
          See all notifications
        </Link>
      </div>
    </div>
  );
}

/**
 * Slot: app shell top bar. The bell with the unread count, fed by the realtime stream.
 * On large screens it opens a panel with the latest notifications; on phones it is a link to /notifications.
 */
export default function NotificationBell() {
  useMessagingSync();
  const unread = useUnreadCounts().data?.notifications ?? 0;
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const headingId = useId();
  const { pathname } = useLocation();
  const label = unread > 0 ? `Notifications, ${unread} unread` : 'Notifications';

  // Close when the member clicks or tabs elsewhere, presses Escape, or navigates.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    const onFocusIn = (event: FocusEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const [openedAt, setOpenedAt] = useState(pathname);
  if (open && openedAt !== pathname) setOpen(false);

  return (
    <>
      <Link to="/notifications" aria-label={label} className={cn(TRIGGER_CLASSES, 'lg:hidden')}>
        <BellIcon unread={unread} />
      </Link>
      <div ref={container} className="relative hidden lg:block">
        <button
          ref={trigger}
          type="button"
          aria-label={label}
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          onClick={() => {
            setOpenedAt(pathname);
            setOpen((current) => !current);
          }}
          className={cn(TRIGGER_CLASSES, open && 'bg-fg/7 text-fg')}
        >
          <BellIcon unread={unread} />
        </button>
        {open ? <Panel id={panelId} labelledBy={headingId} onClose={() => setOpen(false)} /> : null}
      </div>
    </>
  );
}
