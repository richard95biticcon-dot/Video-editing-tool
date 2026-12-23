import { ShieldCheck } from 'lucide-react';
import { lazyPage, type FeatureRoute, type NavItem } from '@/app/feature.tsx';

/**
 * Everything under /admin is wrapped by the router in <RequireRole role="moderator">,
 * so these pages only ever render for moderators and admins.
 */
export const routes: FeatureRoute[] = [
  { path: '/admin', element: lazyPage(() => import('./pages/AdminPage.tsx')), handle: { title: 'Admin', layout: 'wide' } },
  { path: '/admin/*', element: lazyPage(() => import('./pages/AdminPage.tsx')), handle: { title: 'Admin', layout: 'wide' } },
];

export const nav: NavItem[] = [{ to: '/admin', label: 'Admin', icon: ShieldCheck, group: 'manage', order: 10, minRole: 'moderator' }];
