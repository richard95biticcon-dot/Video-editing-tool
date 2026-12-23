import { Suspense, useEffect, useState } from 'react';
import { Outlet, ScrollRestoration, useLocation, useMatches } from 'react-router-dom';
import { useConfig } from '@/lib/config.ts';
import { setRouteTitle } from '@/lib/title.ts';
import { PageLoader } from '@/ui';
import type { RouteHandle } from './feature.tsx';
import { ThemeAccountSync } from './ThemeAccountSync.tsx';

/** Applies the static title of the deepest matched route and announces navigation to screen readers. */
function RouteTitle() {
  const matches = useMatches();
  const location = useLocation();
  const title = matches.reduce<string | null>((found, match) => (match.handle as RouteHandle | undefined)?.title ?? found, null);
  const [announcement, setAnnouncement] = useState('');

  useEffect(() => {
    setRouteTitle(title);
  }, [title]);

  useEffect(() => {
    // Wait a beat so a page that sets its own title (useDocumentTitle) has done so.
    const timer = setTimeout(() => setAnnouncement(document.title), 150);
    return () => clearTimeout(timer);
  }, [location.pathname]);

  return (
    <div aria-live="polite" aria-atomic="true" className="sr-only">
      {announcement}
    </div>
  );
}

/** The root route: everything that must exist exactly once, around every page. */
export function RootLayout() {
  // Loaded here, for every page: links that members copy (shareUrl) need the community's public address.
  useConfig();
  return (
    <>
      <RouteTitle />
      <ThemeAccountSync />
      <ScrollRestoration />
      <Suspense fallback={<PageLoader className="min-h-dvh" />}>
        <Outlet />
      </Suspense>
    </>
  );
}
