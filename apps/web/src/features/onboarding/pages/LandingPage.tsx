import { ArrowRight } from 'lucide-react';
import { BRAND } from '@guild/shared';
import { RedirectIfAuthenticated } from '@/lib/auth.tsx';
import { useConfig } from '@/lib/config.ts';
import { Button, formatNumber } from '@/ui';

/**
 * "/" — the public start page. Signed-in visitors go straight to /home.
 * This stand-in states what the product is, with the real size of the library from the server;
 * the onboarding team replaces it with the full landing page.
 */
export default function LandingPage() {
  const config = useConfig();
  const library = config.data?.library;
  const registrationOpen = config.data?.registrationOpen ?? true;

  return (
    <RedirectIfAuthenticated>
      <section className="page-container py-16 sm:py-24 lg:py-32">
        <p className="text-eyebrow text-accent-text">A membership for marketers</p>
        <h1 className="mt-4 max-w-4xl text-display">
          The community for people who <span className="mark-ember">love</span> marketing.
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-muted">{BRAND.description}</p>
        <div className="mt-9 flex flex-wrap items-center gap-3">
          {registrationOpen ? (
            <Button to="/register" size="lg" iconRight={ArrowRight}>
              Join free
            </Button>
          ) : null}
          <Button to="/login" size="lg" variant="secondary">
            Sign in
          </Button>
        </div>
        {library && library.lessons > 0 ? (
          <dl className="mt-14 flex flex-wrap gap-x-12 gap-y-6 border-t border-line pt-8">
            <div>
              <dt className="text-eyebrow text-faint">Lessons</dt>
              <dd className="mt-1 font-display text-4xl font-semibold tracking-tight">{formatNumber(library.lessons)}</dd>
            </div>
            <div>
              <dt className="text-eyebrow text-faint">Tracks</dt>
              <dd className="mt-1 font-display text-4xl font-semibold tracking-tight">{formatNumber(library.tracks)}</dd>
            </div>
          </dl>
        ) : null}
      </section>
    </RedirectIfAuthenticated>
  );
}
