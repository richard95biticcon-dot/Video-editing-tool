import { CreditCard } from 'lucide-react';
import { lazyPage, type FeatureRoute, type NavItem } from '@/app/feature.tsx';

/** Pages inside the authenticated app shell. Routes with a dynamic title set it with useDocumentTitle(). */
export const routes: FeatureRoute[] = [
  { path: '/upgrade', element: lazyPage(() => import('./pages/UpgradePage.tsx')), handle: { title: 'Upgrade' } },
  { path: '/settings/billing', element: lazyPage(() => import('./pages/BillingSettingsPage.tsx')), handle: { title: 'Billing settings' } },
];

export const nav: NavItem[] = [
  { to: '/settings/billing', label: 'Billing', icon: CreditCard, group: 'settings', order: 60 },
];
