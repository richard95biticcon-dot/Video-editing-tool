import { Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/lib/auth.tsx';
import { useDocumentTitle } from '@/lib/title.ts';
import { EmptyState, Logo } from '@/ui';

/** Any URL that matches no route. Works signed in or out. */
export default function NotFoundPage() {
  const { user } = useAuth();
  useDocumentTitle('Page not found');
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="page-container flex h-(--shell-topbar-h) items-center pt-(--safe-top)">
        <Link to={user ? '/home' : '/'} className="touch-target rounded-lg" aria-label="Home">
          <Logo />
        </Link>
      </header>
      <main id="main" className="grid flex-1 place-items-center pb-16">
        <div>
          <p className="text-center font-display text-[5.5rem] leading-none font-semibold tracking-tighter text-line-strong" aria-hidden="true">
            404
          </p>
          <EmptyState
            icon={Compass}
            headingLevel={1}
            title="This page does not exist"
            description="The link may be old, or the address may have a typo."
            action={user ? { label: 'Go to home', to: '/home' } : { label: 'Go to the start page', to: '/' }}
            secondaryAction={user ? { label: 'Browse the library', to: '/learn' } : { label: 'Sign in', to: '/login' }}
            className="py-6"
          />
        </div>
      </main>
    </div>
  );
}
