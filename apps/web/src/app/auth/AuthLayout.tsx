import type { ReactNode } from 'react';
import { BookOpenText, MessagesSquare, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BRAND } from '@guild/shared';
import { useConfig } from '@/lib/config.ts';
import { Logo, LogoMark, formatNumber } from '@/ui';

export interface AuthLayoutProps {
  eyebrow: string;
  title: ReactNode;
  description: ReactNode;
  children: ReactNode;
  /** The line under the form that links to the other auth screen. */
  footer: ReactNode;
}

/** What the library holds, from the server's public config. Nothing is shown until the real numbers arrive. */
function LibraryFacts() {
  const { data } = useConfig();
  const facts = [
    {
      icon: BookOpenText,
      title: data && data.library.lessons > 0 ? `${formatNumber(data.library.lessons)} lessons in ${formatNumber(data.library.tracks)} tracks` : 'A library of practical lessons',
      body: 'Offers, copy, funnels, content, paid media and more, written to be used the same day.',
    },
    {
      icon: Sparkles,
      title: 'An AI coach that knows the material',
      body: 'Ask about a lesson, get feedback on your offer or pressure-test a headline.',
    },
    {
      icon: MessagesSquare,
      title: 'People who do the work',
      body: 'Share what you ship, compare notes and learn from other members.',
    },
  ];
  return (
    <ul className="grid gap-5">
      {facts.map((fact) => (
        <li key={fact.title} className="flex gap-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/10 text-[#ffb59d]" aria-hidden="true">
            <fact.icon className="size-5" strokeWidth={1.75} />
          </span>
          <div>
            <p className="font-semibold text-white">{fact.title}</p>
            <p className="mt-0.5 text-sm leading-relaxed text-white/70">{fact.body}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * The frame of /login and /register: an editorial brand panel beside the form on large screens,
 * a compact masthead above it on phones.
 */
export function AuthLayout({ eyebrow, title, description, children, footer }: AuthLayoutProps) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)]">
      <aside className="relative hidden overflow-hidden bg-[#141236] text-white lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="absolute -top-40 -right-40 size-[34rem] rounded-full bg-[#4f46e5] opacity-55 blur-[110px]" />
          <div className="absolute -bottom-48 -left-32 size-[28rem] rounded-full bg-[#ff6a3d] opacity-25 blur-[120px]" />
          <div className="absolute inset-0 bg-[linear-gradient(rgb(255_255_255/0.045)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255/0.045)_1px,transparent_1px)] bg-[size:3.5rem_3.5rem] [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_72%)]" />
        </div>

        <Link to="/" className="relative inline-flex items-center gap-2.5 self-start rounded-lg" aria-label={`${BRAND.name} home`}>
          <LogoMark size={36} />
          <span className="font-display text-xl font-semibold tracking-tight">{BRAND.name}</span>
        </Link>

        <div className="relative my-12 max-w-xl">
          <p className="text-eyebrow text-[#ffb59d]">The members' library</p>
          <p className="mt-5 text-display text-white">
            Marketing is a <span className="mark-ember italic">craft</span>. Practise it with people who care.
          </p>
          <div className="mt-10 border-t border-white/15 pt-8">
            <LibraryFacts />
          </div>
        </div>

        <p className="relative max-w-xl text-xs leading-relaxed text-white/55">{BRAND.independenceNotice}</p>
      </aside>

      <div className="flex min-h-dvh flex-col pt-(--safe-top) pb-(--safe-bottom)">
        <header className="flex items-center justify-between px-5 py-4 sm:px-8 lg:hidden">
          <Link to="/" className="rounded-lg" aria-label={`${BRAND.name} home`}>
            <Logo />
          </Link>
        </header>
        <div aria-hidden="true" className="h-1 bg-[linear-gradient(90deg,var(--brand),var(--accent))] lg:hidden" />

        <main id="main" className="flex flex-1 items-center justify-center px-5 py-10 sm:px-8">
          <div className="w-full max-w-[26rem]">
            <p className="text-eyebrow text-accent-text">{eyebrow}</p>
            <h1 className="mt-3 text-title">{title}</h1>
            <p className="mt-2.5 text-body text-muted">{description}</p>
            <div className="mt-8">{children}</div>
            <p className="mt-8 border-t border-line pt-6 text-sm text-muted">{footer}</p>
          </div>
        </main>
      </div>
    </div>
  );
}
