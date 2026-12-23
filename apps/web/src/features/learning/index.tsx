import { Bookmark, LibraryBig, Route } from 'lucide-react';
import { lazyPage, type FeatureRoute, type NavItem } from '@/app/feature.tsx';

/** Pages inside the authenticated app shell. Routes with a dynamic title set it with useDocumentTitle(). */
export const routes: FeatureRoute[] = [
  { path: '/learn', element: lazyPage(() => import('./pages/LibraryPage.tsx')), handle: { title: 'Library' } },
  { path: '/learn/paths', element: lazyPage(() => import('./pages/PathsPage.tsx')), handle: { title: 'Learning paths' } },
  { path: '/learn/:trackId', element: lazyPage(() => import('./pages/TrackPage.tsx')) },
  { path: '/learn/:trackId/:lessonSlug', element: lazyPage(() => import('./pages/LessonPage.tsx')) },
  { path: '/search', element: lazyPage(() => import('./pages/SearchPage.tsx')), handle: { title: 'Search' } },
  { path: '/saved', element: lazyPage(() => import('./pages/SavedPage.tsx')), handle: { title: 'Saved' } },
];

export const nav: NavItem[] = [
  { to: '/learn', label: 'Library', icon: LibraryBig, group: 'learn', order: 10, end: true },
  { to: '/learn/paths', label: 'Paths', icon: Route, group: 'learn', order: 20 },
  { to: '/saved', label: 'Saved', icon: Bookmark, group: 'learn', order: 30 },
];
