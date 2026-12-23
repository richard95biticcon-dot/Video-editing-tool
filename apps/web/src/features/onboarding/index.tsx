import { GraduationCap, KeyRound, Palette, UserRound } from 'lucide-react';
import { lazyPage, type FeatureRoute, type NavItem } from '@/app/feature.tsx';

/** Pages for signed-out visitors, framed by the public header and footer. */
export const publicRoutes: FeatureRoute[] = [
  { path: '/', element: lazyPage(() => import('./pages/LandingPage.tsx')) },
  { path: '/pricing', element: lazyPage(() => import('./pages/PricingPage.tsx')), handle: { title: 'Pricing' } },
  { path: '/terms', element: lazyPage(() => import('./pages/TermsPage.tsx')), handle: { title: 'Terms of Service' } },
  { path: '/privacy', element: lazyPage(() => import('./pages/PrivacyPage.tsx')), handle: { title: 'Privacy Policy' } },
  { path: '/guidelines', element: lazyPage(() => import('./pages/GuidelinesPage.tsx')), handle: { title: 'Community Guidelines' } },
  { path: '/sources', element: lazyPage(() => import('./pages/SourcesPage.tsx')), handle: { title: 'Sources and credits' } },
];

/** Pages inside the authenticated app. /welcome is a full-screen wizard, so it opts out of the shell chrome. */
export const routes: FeatureRoute[] = [
  { path: '/welcome', element: lazyPage(() => import('./pages/WelcomePage.tsx')), handle: { title: 'Welcome', chrome: 'none' } },
  { path: '/settings', element: lazyPage(() => import('./pages/SettingsIndexPage.tsx')), handle: { title: 'Settings' } },
  { path: '/settings/profile', element: lazyPage(() => import('./pages/ProfileSettingsPage.tsx')), handle: { title: 'Profile settings' } },
  { path: '/settings/account', element: lazyPage(() => import('./pages/AccountSettingsPage.tsx')), handle: { title: 'Account settings' } },
  { path: '/settings/appearance', element: lazyPage(() => import('./pages/AppearanceSettingsPage.tsx')), handle: { title: 'Appearance settings' } },
  { path: '/settings/learning', element: lazyPage(() => import('./pages/LearningSettingsPage.tsx')), handle: { title: 'Learning settings' } },
];

/** `group: 'settings'` items become the tabs of the shared settings layout. */
export const nav: NavItem[] = [
  { to: '/settings/profile', label: 'Profile', icon: UserRound, group: 'settings', order: 10 },
  { to: '/settings/account', label: 'Account', icon: KeyRound, group: 'settings', order: 20 },
  { to: '/settings/appearance', label: 'Appearance', icon: Palette, group: 'settings', order: 30 },
  { to: '/settings/learning', label: 'Learning', icon: GraduationCap, group: 'settings', order: 40 },
];
