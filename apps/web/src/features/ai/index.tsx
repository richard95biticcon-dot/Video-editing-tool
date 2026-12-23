import { KeyRound, Sparkles, Wrench } from 'lucide-react';
import { lazyPage, type FeatureRoute, type NavItem } from '@/app/feature.tsx';

/** Pages inside the authenticated app shell. Routes with a dynamic title set it with useDocumentTitle(). */
export const routes: FeatureRoute[] = [
  // The coach owns its whole content area: a conversation list beside a chat that scrolls on its own.
  { path: '/coach', element: lazyPage(() => import('./pages/CoachPage.tsx')), handle: { title: 'AI coach', layout: 'full' } },
  {
    path: '/coach/:conversationId',
    element: lazyPage(() => import('./pages/CoachConversationPage.tsx')),
    handle: { title: 'AI coach', layout: 'full', hideTabBar: true },
  },
  { path: '/tools', element: lazyPage(() => import('./pages/ToolsPage.tsx')), handle: { title: 'AI tools' } },
  { path: '/tools/:toolId', element: lazyPage(() => import('./pages/ToolPage.tsx')), handle: { title: 'AI tools' } },
  { path: '/settings/ai', element: lazyPage(() => import('./pages/AiSettingsPage.tsx')), handle: { title: 'AI settings' } },
];

export const nav: NavItem[] = [
  { to: '/coach', label: 'AI coach', icon: Sparkles, group: 'coach', order: 10 },
  { to: '/tools', label: 'Tools', icon: Wrench, group: 'coach', order: 20 },
  { to: '/settings/ai', label: 'AI', icon: KeyRound, group: 'settings', order: 50 },
];
