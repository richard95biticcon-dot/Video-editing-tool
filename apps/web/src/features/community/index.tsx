import { MessagesSquare, UsersRound } from 'lucide-react';
import { lazyPage, type FeatureRoute, type NavItem } from '@/app/feature.tsx';

/** Pages inside the authenticated app shell. Routes with a dynamic title set it with useDocumentTitle(). */
export const routes: FeatureRoute[] = [
  { path: '/community', element: lazyPage(() => import('./pages/FeedPage.tsx')), handle: { title: 'Community' } },
  { path: '/community/s/:spaceSlug', element: lazyPage(() => import('./pages/SpacePage.tsx')) },
  { path: '/community/post/:postId', element: lazyPage(() => import('./pages/PostPage.tsx')) },
  { path: '/members', element: lazyPage(() => import('./pages/MembersPage.tsx')), handle: { title: 'Members' } },
  { path: '/u/:handle', element: lazyPage(() => import('./pages/ProfilePage.tsx')) },
];

export const nav: NavItem[] = [
  { to: '/community', label: 'Feed', icon: MessagesSquare, group: 'community', order: 10 },
  { to: '/members', label: 'Members', icon: UsersRound, group: 'community', order: 20 },
];
