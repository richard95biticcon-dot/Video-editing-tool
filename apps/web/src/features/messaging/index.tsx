import { Bell, CalendarDays, Mail } from 'lucide-react';
import { lazyPage, type FeatureRoute, type NavItem } from '@/app/feature.tsx';

/** Pages inside the authenticated app shell. Routes with a dynamic title set it with useDocumentTitle(). */
export const routes: FeatureRoute[] = [
  { path: '/messages', element: lazyPage(() => import('./pages/MessagesPage.tsx')), handle: { title: 'Messages' } },
  { path: '/messages/:conversationId', element: lazyPage(() => import('./pages/ConversationPage.tsx')) },
  { path: '/notifications', element: lazyPage(() => import('./pages/NotificationsPage.tsx')), handle: { title: 'Notifications' } },
  { path: '/events', element: lazyPage(() => import('./pages/EventsPage.tsx')), handle: { title: 'Events' } },
  { path: '/events/:eventId', element: lazyPage(() => import('./pages/EventPage.tsx')) },
];

export const nav: NavItem[] = [
  { to: '/messages', label: 'Messages', icon: Mail, group: 'community', order: 30 },
  { to: '/events', label: 'Events', icon: CalendarDays, group: 'community', order: 40 },
  { to: '/notifications', label: 'Notifications', icon: Bell, group: 'community', order: 50 },
];
