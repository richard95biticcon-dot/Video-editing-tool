import { ShieldCheck } from 'lucide-react';
import { lazyPage, type FeatureRoute, type NavItem } from '@/app/feature.tsx';

/**
 * Everything under /admin is wrapped by the router in <RequireRole role="moderator">,
 * so these pages only ever render for moderators and admins.
 */
// One element for both paths: moving between /admin and /admin/<section> keeps the console mounted.
const adminPage = lazyPage(() => import('./pages/AdminPage.tsx'));

export const routes: FeatureRoute[] = [
  { path: '/admin', element: adminPage, handle: { title: 'Admin', layout: 'wide' } },
  { path: '/admin/*', element: adminPage, handle: { title: 'Admin', layout: 'wide' } },
];

export const nav: NavItem[] = [{ to: '/admin', label: 'Admin', icon: ShieldCheck, group: 'manage', order: 10, minRole: 'moderator' }];
