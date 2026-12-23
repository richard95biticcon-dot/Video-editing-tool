import { Suspense } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { BRAND } from '@guild/shared';
import { useAuth } from '@/lib/auth.tsx';
import { useConfig } from '@/lib/config.ts';
import { Button, Logo, PageLoader } from '@/ui';
import { ErrorBoundary } from '../ErrorBoundary.tsx';
import { useRouteHandle } from './AppShell.tsx';

const FOOTER_LINKS = [
  { to: '/pricing', label: 'Pricing' },
  { to: '/guidelines', label: 'Community guidelines' },
  { to: '/sources', label: 'Sources and credits' },
  { to: '/terms', label: 'Terms' },
  { to: '/privacy', label: 'Privacy' },
] as const;

/** Frame for signed-out pages: a light header, the page, and the legal footer with the independence notice. */
export function PublicLayout() {
  const { user } = useAuth();
  const config = useConfig();
  const location = useLocation();
  const handle = useRouteHandle();
  const registrationOpen = config.data?.registrationOpen ?? true;
  const supportEmail = config.data?.supportEmail || BRAND.supportEmail;

  const page = (
    <ErrorBoundary resetKey={location.pathname}>
      <Suspense fallback={<PageLoader />}>
        <Outlet />
      </Suspense>
    </ErrorBoundary>
  );

  if (handle.chrome === 'none') {
    return (
      <main id="main" tabIndex={-1} className="min-h-dvh outline-none">
        {page}
      </main>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-canvas/85 pt-(--safe-top) backdrop-blur-md">
        <div className="page-container flex h-(--shell-topbar-h) items-center justify-between gap-4">
          <Link to="/" className="touch-target rounded-lg" aria-label={`${BRAND.name} home`}>
            <Logo />
          </Link>
          <nav aria-label="Site" className="flex items-center gap-1 sm:gap-2">
            <Button to="/pricing" variant="ghost" size="sm" className="hidden sm:inline-flex">
              Pricing
            </Button>
            {user ? (
              <Button to="/home" size="sm">
                Open the app
              </Button>
            ) : (
              <>
                <Button to="/login" variant="ghost" size="sm">
                  Sign in
                </Button>
                {registrationOpen ? (
                  <Button to="/register" size="sm">
                    Join
                  </Button>
                ) : null}
              </>
            )}
          </nav>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        {page}
      </main>

      <footer className="border-t border-line bg-wash pb-(--safe-bottom)">
        <div className="page-container grid gap-8 py-10 md:grid-cols-[1fr_auto]">
          <div className="max-w-xl">
            <Logo size="sm" />
            <p className="mt-4 text-caption text-muted">{BRAND.independenceNotice}</p>
          </div>
          <nav aria-label="Footer">
            <ul className="flex flex-wrap gap-x-6 gap-y-1 md:flex-col md:gap-y-0">
              {FOOTER_LINKS.map((link) => (
                <li key={link.to}>
                  <Link to={link.to} className="touch-target inline-flex min-h-9 items-center text-sm font-medium text-muted hover:text-fg">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <p className="text-caption text-faint md:col-span-2">
            © {new Date().getFullYear()} {BRAND.legalName}. Questions? <a className="underline underline-offset-2 hover:text-fg" href={`mailto:${supportEmail}`}>{supportEmail}</a>
          </p>
        </div>
      </footer>
    </div>
  );
}
