import { Suspense, useEffect, useState } from 'react';
import { Outlet, useLocation, useMatches } from 'react-router-dom';
import { useMe } from '@/lib/auth.tsx';
import { cn } from '@/lib/cn.ts';
import { Alert, Button, PageLoader } from '@/ui';
import { ErrorBoundary } from '../ErrorBoundary.tsx';
import type { RouteHandle } from '../feature.tsx';
import { BottomTabs } from './BottomTabs.tsx';
import { OfflineBanner } from './OfflineBanner.tsx';
import { Sidebar } from './Sidebar.tsx';
import { TopBar } from './TopBar.tsx';

/** The merged `handle` of the matched routes: the deepest route that sets a key wins. */
export function useRouteHandle(): RouteHandle {
  const matches = useMatches();
  return matches.reduce<RouteHandle>((merged, match) => ({ ...merged, ...(match.handle as RouteHandle | undefined) }), {});
}

function OnboardingNudge() {
  const user = useMe();
  const [dismissed, setDismissed] = useState(false);
  if (user.onboarded || dismissed) return null;
  return (
    <Alert
      tone="info"
      title="Finish setting up your account"
      onDismiss={() => setDismissed(true)}
      className="mb-6"
      actions={
        <Button to="/welcome" size="sm">
          Continue setup
        </Button>
      }
    >
      Tell us what you are working on and we will line up the right lessons for you.
    </Alert>
  );
}

/**
 * The authenticated frame: sidebar + top bar on large screens, compact top bar + bottom tab bar on small ones.
 * The document scrolls (not an inner pane), so scroll restoration and mobile browser chrome behave natively.
 */
export function AppShell() {
  const location = useLocation();
  const handle = useRouteHandle();
  const layout = handle.layout ?? 'default';
  const bare = handle.chrome === 'none';
  const tabBarHidden = bare || handle.hideTabBar === true;

  // Lets global CSS (toasts, full-bleed pages) know how much room the tab bar takes.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.shell = tabBarHidden ? 'bare' : 'app';
    return () => {
      delete root.dataset.shell;
    };
  }, [tabBarHidden]);

  const page = (
    <ErrorBoundary resetKey={location.pathname}>
      <Suspense fallback={<PageLoader />}>
        <Outlet />
      </Suspense>
    </ErrorBoundary>
  );

  if (bare) {
    return (
      <main id="main" tabIndex={-1} className="min-h-dvh outline-none">
        {page}
      </main>
    );
  }

  return (
    <div className="min-h-dvh lg:pl-(--shell-sidebar-w)">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-inverse focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-on-inverse"
      >
        Skip to content
      </a>
      <Sidebar />
      <TopBar />
      <OfflineBanner />
      <main
        id="main"
        tabIndex={-1}
        className={cn(
          'outline-none',
          layout === 'full'
            ? 'shell-full'
            : cn(
                'pt-6 pb-[calc(var(--shell-bottom)+2.5rem)] lg:pt-10',
                layout === 'wide' ? 'pr-[max(var(--safe-right),var(--page-gutter))] pl-[max(var(--safe-left),var(--page-gutter))]' : 'page-container',
              ),
        )}
      >
        {layout === 'full' ? null : <OnboardingNudge />}
        {page}
      </main>
      {tabBarHidden ? null : <BottomTabs />}
    </div>
  );
}
