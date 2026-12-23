import { Outlet, createBrowserRouter, type RouteObject } from 'react-router-dom';
import { RequireAuth, RequireRole } from '@/lib/auth.tsx';
import { lazyPage, type FeatureRoute } from './feature.tsx';
import { featurePublicRoutes, featureRoutes } from './registry.ts';
import NotFoundPage from './NotFoundPage.tsx';
import { RootLayout } from './RootLayout.tsx';
import { RouteError } from './RouteError.tsx';
import { SettingsLayout } from './settings/SettingsLayout.tsx';
import { AppShell } from './shell/AppShell.tsx';
import { PublicLayout } from './shell/PublicLayout.tsx';

/**
 * The route tree. Features are composed from src/app/registry.ts; nothing here needs editing to add a page.
 *
 *   RootLayout
 *   ├─ PublicLayout                    every feature's `publicRoutes`
 *   ├─ /login, /register, /reset/:token  the auth screens
 *   ├─ RequireAuth › AppShell          /home, /me and every feature's `routes`
 *   │    ├─ SettingsLayout             …routes under /settings (shared header and tabs)
 *   │    └─ RequireRole moderator      …routes under /admin
 *   ├─ /dev/ui                         the component gallery (development builds)
 *   └─ *                               not found
 */

const UI_GALLERY_ENABLED = import.meta.env.DEV || import.meta.env.VITE_ENABLE_UI_GALLERY === 'true';

function under(prefix: string) {
  return (route: FeatureRoute): boolean => route.path === prefix || (route.path?.startsWith(`${prefix}/`) ?? false);
}

const isSettings = under('/settings');
const isAdmin = under('/admin');

export function buildRoutes(): RouteObject[] {
  const settingsRoutes = featureRoutes.filter(isSettings);
  const adminRoutes = featureRoutes.filter(isAdmin);
  const appRoutes = featureRoutes.filter((route) => !isSettings(route) && !isAdmin(route));

  return [
    {
      element: <RootLayout />,
      errorElement: <RouteError />,
      children: [
        { element: <PublicLayout />, children: featurePublicRoutes },
        { path: '/login', element: lazyPage(() => import('./auth/LoginPage.tsx')), handle: { title: 'Sign in' } },
        { path: '/register', element: lazyPage(() => import('./auth/RegisterPage.tsx')), handle: { title: 'Create your account' } },
        { path: '/reset/:token', element: lazyPage(() => import('./auth/ResetPasswordPage.tsx')), handle: { title: 'Reset your password' } },
        {
          element: (
            <RequireAuth>
              <AppShell />
            </RequireAuth>
          ),
          children: [
            { path: '/home', element: lazyPage(() => import('./home/HomePage.tsx')), handle: { title: 'Home' } },
            { path: '/me', element: lazyPage(() => import('./shell/MePage.tsx')), handle: { title: 'Me' } },
            ...appRoutes,
            { element: <SettingsLayout />, children: settingsRoutes },
            {
              element: (
                <RequireRole role="moderator">
                  <Outlet />
                </RequireRole>
              ),
              children: adminRoutes,
            },
          ],
        },
        ...(UI_GALLERY_ENABLED
          ? [{ path: '/dev/ui/*', element: lazyPage(() => import('./dev/UiGallery.tsx')), handle: { title: 'UI gallery' } }]
          : []),
        { path: '*', element: <NotFoundPage /> },
      ],
    },
  ];
}

export function createAppRouter() {
  return createBrowserRouter(buildRoutes());
}
