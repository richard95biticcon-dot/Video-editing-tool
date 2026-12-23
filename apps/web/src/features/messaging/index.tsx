import { Bell, CalendarDays, Mail } from 'lucide-react';
import { lazyPage, type FeatureRoute, type NavItem } from '@/app/feature.tsx';
import { MessagesBadge, NotificationsBadge } from './components/badges.tsx';

/** Pages inside the authenticated app shell. Routes with a dynamic title set it with useDocumentTitle(). */
export const routes: FeatureRoute[] = [
  // The inbox and a conversation share one frame that owns the whole content area (two panes on large screens).
  { path: '/messages', element: lazyPage(() => import('./pages/MessagesPage.tsx')), handle: { title: 'Messages', layout: 'full' } },
  {
    path: '/messages/:conversationId',
    element: lazyPage(() => import('./pages/ConversationPage.tsx')),
    handle: { title: 'Messages', layout: 'full', hideTabBar: true },
  },
  { path: '/notifications', element: lazyPage(() => import('./pages/NotificationsPage.tsx')), handle: { title: 'Notifications' } },
  { path: '/events', element: lazyPage(() => import('./pages/EventsPage.tsx')), handle: { title: 'Events' } },
  // The editor, for moderators and admins. "/events/new" is more specific than "/events/:eventId", so it wins.
  { path: '/events/new', element: lazyPage(() => import('./pages/EventEditorPage.tsx')), handle: { title: 'New event' } },
  { path: '/events/:eventId', element: lazyPage(() => import('./pages/EventPage.tsx')), handle: { title: 'Event' } },
  { path: '/events/:eventId/edit', element: lazyPage(() => import('./pages/EventEditorPage.tsx')), handle: { title: 'Edit event' } },
];

export const nav: NavItem[] = [
  { to: '/messages', label: 'Messages', icon: Mail, group: 'community', order: 30, badge: MessagesBadge },
  { to: '/events', label: 'Events', icon: CalendarDays, group: 'community', order: 40 },
  { to: '/notifications', label: 'Notifications', icon: Bell, group: 'community', order: 50, badge: NotificationsBadge },
];
