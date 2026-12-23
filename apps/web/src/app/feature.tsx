import { lazy, type ComponentType, type ReactElement } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { RouteObject } from 'react-router-dom';
import type { Role, Tier } from '@guild/shared';

/**
 * The feature contract.
 *
 * Every directory in src/features/<name>/ has an index.tsx that exports:
 *
 *   export const routes: FeatureRoute[]         // pages inside the authenticated app shell
 *   export const publicRoutes?: FeatureRoute[]  // pages for signed-out visitors (marketing, legal)
 *   export const nav?: NavItem[]                // entries for the sidebar, the "Me" hub and the settings tabs
 *
 * src/app/registry.ts lists the features and src/app/router.tsx composes them. A feature team only
 * edits its own directory: adding a route or a nav item never requires touching the router or the shell.
 */

export interface RouteHandle {
  /** Document title and the screen-reader route announcement. Dynamic pages call useDocumentTitle() as well. */
  title?: string;
  /**
   * How the shell frames the page:
   *   "default"  centred column, max 72rem, standard gutters and vertical padding
   *   "wide"     full width with gutters (tables, boards)
   *   "full"     no padding at all; the page owns the whole content area (chat, lesson reader)
   */
  layout?: 'default' | 'wide' | 'full';
  /** Hide the bottom tab bar on small screens for immersive pages (a conversation, a quiz). */
  hideTabBar?: boolean;
  /** "none" renders the page without the surrounding chrome (app shell or public header and footer). */
  chrome?: 'default' | 'none';
}

export type FeatureRoute = RouteObject & { handle?: RouteHandle };

/** Sidebar sections, in display order. "settings" items become tabs on /settings instead of sidebar links. */
export const NAV_GROUPS = [
  { id: 'learn', label: 'Learn' },
  { id: 'community', label: 'Community' },
  { id: 'coach', label: 'Coach' },
  { id: 'progress', label: 'Progress' },
  { id: 'manage', label: 'Manage' },
  { id: 'settings', label: 'Settings' },
] as const;

export type NavGroupId = (typeof NAV_GROUPS)[number]['id'];

export interface NavItem {
  /** Route to open. */
  to: string;
  label: string;
  icon: LucideIcon;
  group: NavGroupId;
  /** Position inside the group; lower comes first. Defaults to 100. */
  order?: number;
  /** Highlight only on an exact path match (for a section index such as "/learn"). */
  end?: boolean;
  /** Hide the item from members below this role. */
  minRole?: Role;
  /** Show the item with a lock for members below this tier (the page itself decides what they see). */
  minTier?: Tier;
  /** A tiny live element rendered at the end of the row, e.g. an unread count. */
  badge?: ComponentType;
}

export interface FeatureModule {
  routes: FeatureRoute[];
  publicRoutes?: FeatureRoute[];
  nav?: NavItem[];
}

/**
 * Route-level code splitting: the page is downloaded the first time its route is opened.
 * The shell provides the Suspense boundary and the loading state.
 *
 *   { path: '/learn', element: lazyPage(() => import('./pages/LibraryPage.tsx')), handle: { title: 'Library' } }
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- any props-less page component is acceptable here
export function lazyPage(load: () => Promise<{ default: ComponentType<any> }>): ReactElement {
  const Page = lazy(load);
  return <Page />;
}
