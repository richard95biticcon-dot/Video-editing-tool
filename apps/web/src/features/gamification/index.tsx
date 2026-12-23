import { Award, Trophy } from 'lucide-react';
import { lazyPage, type FeatureRoute, type NavItem } from '@/app/feature.tsx';

/** Pages inside the authenticated app shell. Routes with a dynamic title set it with useDocumentTitle(). */
export const routes: FeatureRoute[] = [
  { path: '/leaderboard', element: lazyPage(() => import('./pages/LeaderboardPage.tsx')), handle: { title: 'Leaderboard' } },
  { path: '/achievements', element: lazyPage(() => import('./pages/AchievementsPage.tsx')), handle: { title: 'Achievements' } },
];

export const nav: NavItem[] = [
  { to: '/leaderboard', label: 'Leaderboard', icon: Trophy, group: 'progress', order: 10 },
  { to: '/achievements', label: 'Achievements', icon: Award, group: 'progress', order: 20 },
];
