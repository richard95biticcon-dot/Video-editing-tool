import type { ReactNode } from 'react';
import { ArrowDown, ArrowRight, BookOpenCheck, CalendarDays, Flame, KeyRound, LibraryBig, MessagesSquare, Sparkles, UsersRound, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BRAND, FREE_MODULES, PLANS, planFor, type Catalog, type PublicConfig } from '@guild/shared';
import { AI_TOOLS, AI_TOOLS_TIER } from '@guild/shared/ai';
import { START_CONVERSATION_TIER } from '@guild/shared/messaging';
import { RedirectIfAuthenticated } from '@/lib/auth.tsx';
import { useCatalog, useConfig } from '@/lib/config.ts';
import { Alert, Button, Card, EmptyState, ErrorState, Skeleton, SkeletonGroup, formatNumber, pluralize } from '@/ui';
import { Faq, PlanFeatures, type FaqItem } from '../components/Faq.tsx';
import { PlanCards } from '../components/PlanCards.tsx';
import { PublicSection, TEXT_LINK } from '../components/PublicPage.tsx';
import { groupByCategory, libraryFacts, type LibraryFacts } from '../lib/catalog.ts';
import { useSupportEmail } from '../lib/hooks.ts';
import { ACTION_STEP_MINUTES, LESSON_PARTS } from '../lib/lesson.ts';

const freePlan = planFor('free');
const paidPlans = PLANS.filter((plan) => plan.tier !== 'free');

/** "a, b and c" */
const listOf = (items: ReadonlyArray<string>): string => (items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items.at(-1)}` : (items[0] ?? ''));

// ---------------------------------------------------------------------------
// Hero
// ---------------------------------------------------------------------------

function Stat({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt className="text-eyebrow text-faint">{label}</dt>
      <dd className="mt-1 font-display text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">
        {value ?? <Skeleton className="mt-2 h-8 w-16" />}
      </dd>
    </div>
  );
}

interface LibrarySources {
  facts: LibraryFacts | null;
  config: PublicConfig | undefined;
  /** The catalog request is still under way: its numbers may yet arrive. */
  catalogLoading: boolean;
  configLoading: boolean;
}

/** The size of the library, as the server reports it. Nothing is shown for a number the server did not give. */
function LibraryStats({ facts, config, catalogLoading, configLoading }: LibrarySources) {
  const lessons = facts?.lessons ?? config?.library.lessons ?? null;
  const tracks = facts?.tracks ?? config?.library.tracks ?? null;
  const waiting = lessons === null && (catalogLoading || configLoading);
  if (!waiting && (lessons === null || lessons === 0)) return null;

  const stats: Array<{ label: string; value: string | null }> = [
    { label: 'Lessons', value: lessons === null ? null : formatNumber(lessons) },
    { label: 'Tracks', value: tracks === null ? null : formatNumber(tracks) },
  ];
  if (facts ? facts.hours > 0 : catalogLoading) stats.push({ label: 'Hours of reading', value: facts ? formatNumber(facts.hours) : null });
  if (facts ? facts.people > 0 : catalogLoading) stats.push({ label: 'Thinkers credited', value: facts ? formatNumber(facts.people) : null });

  return (
    <dl className="mt-12 grid grid-cols-2 gap-x-8 gap-y-6 border-t border-line pt-8 sm:flex sm:flex-wrap sm:gap-x-12" aria-busy={catalogLoading || undefined}>
      {stats.map((stat) => (
        <Stat key={stat.label} {...stat} />
      ))}
    </dl>
  );
}

/** What a lesson is made of, shown as the table of contents a member sees. */
function LessonAnatomy({ averageMinutes }: { averageMinutes: number }) {
  return (
    <Card as="aside" variant="raised" padding="none" aria-labelledby="anatomy-title" className="overflow-hidden">
      <div className="border-b border-line bg-wash px-5 py-4 sm:px-6">
        <p className="text-eyebrow text-accent-text">Inside every lesson</p>
        <h2 id="anatomy-title" className="mt-1.5 text-heading">
          Eight parts, in the same order, every time
        </h2>
        <p className="mt-1 text-caption text-muted">
          {averageMinutes > 0 ? `About ${averageMinutes} minutes to read, then ${ACTION_STEP_MINUTES} minutes to apply.` : `A short read, then ${ACTION_STEP_MINUTES} minutes to apply.`}
        </p>
      </div>
      <ol className="divide-y divide-line">
        {LESSON_PARTS.map((part, index) => {
          const key = part.name === 'The Baseline' || part.name === 'The Upgrade';
          return (
            <li key={part.name} className={key ? 'flex gap-3.5 bg-brand-soft/60 px-5 py-3 sm:px-6' : 'flex gap-3.5 px-5 py-3 sm:px-6'}>
              <span className="w-5 shrink-0 pt-0.5 font-mono text-xs font-semibold text-faint tabular-nums" aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-fg">{part.name}</span>
                <span className="block text-caption text-muted">{part.job}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

function Hero({ facts, config, catalogLoading, configLoading }: LibrarySources) {
  const registrationOpen = config?.registrationOpen ?? true;
  const inviteOnly = config?.inviteOnly ?? false;
  const lessons = facts?.lessons ?? config?.library.lessons ?? 0;

  return (
    <section className="relative overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -top-40 -right-32 size-[30rem] rounded-full bg-brand opacity-[0.12] blur-[110px]" />
        <div className="absolute top-64 -left-40 size-[24rem] rounded-full bg-accent opacity-[0.10] blur-[110px]" />
      </div>
      <div className="page-container relative grid gap-12 pt-14 pb-16 sm:pt-20 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-center lg:gap-14 lg:pt-24 lg:pb-24">
        <div>
          <p className="text-eyebrow text-accent-text">A membership for people who love marketing</p>
          <h1 className="mt-4 text-display">
            Learn what the best marketers worked out. Then go <span className="mark-ember">one step further</span>.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
            {BRAND.name} is {lessons > 0 ? `a library of ${formatNumber(lessons)} short lessons` : 'a library of short lessons'}, an AI coach and a community for
            marketers. Every lesson teaches one proven idea, credits where it came from, upgrades it for today, and ends with something you make in{' '}
            {ACTION_STEP_MINUTES} minutes.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            {registrationOpen ? (
              <Button to="/register" size="lg" iconRight={ArrowRight}>
                {inviteOnly ? 'Join with your invite' : 'Join free'}
              </Button>
            ) : (
              <Button to="/login" size="lg" iconRight={ArrowRight}>
                Sign in
              </Button>
            )}
            <Button to={{ hash: '#how-it-works' }} size="lg" variant="secondary" iconRight={ArrowDown}>
              See how it works
            </Button>
          </div>
          <p className="mt-4 max-w-xl text-caption text-muted">
            {registrationOpen
              ? `Free to join, no card needed. Module ${FREE_MODULES} of every track is open on the free plan.`
              : 'New memberships are closed right now. Members can still sign in.'}
          </p>
          <LibraryStats facts={facts} config={config} catalogLoading={catalogLoading} configLoading={configLoading} />
        </div>
        <LessonAnatomy averageMinutes={facts?.averageMinutes ?? 0} />
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// The problem and the mechanism
// ---------------------------------------------------------------------------

const PROBLEMS: ReadonlyArray<{ title: string; body: string }> = [
  {
    title: 'Ideas without a next step',
    body: 'A great marketing book leaves you with a highlight, not a headline. Every lesson here ends with an action step that produces something you can use the same day.',
  },
  {
    title: 'Advice frozen in the year it was written',
    body: 'The classics were written for print, direct mail and television. Each lesson adds the upgrade: what changed, where the original breaks, and the version that holds up now.',
  },
  {
    title: 'Nobody to check your work',
    body: 'Usually you find out whether a page works after you have paid for the traffic. Here the AI coach and other members read it first.',
  },
];

const STEPS: ReadonlyArray<{ title: string; body: string }> = [
  {
    title: 'Learn the baseline',
    body: 'Each lesson starts from a named source, the person and the work an idea comes from, and teaches it accurately in plain words. You get the real idea, not a summary of a summary.',
  },
  {
    title: 'Get the upgrade',
    body: 'Then the lesson goes one step further: what the original leaves out, where it breaks today, and how to adapt it to the channels and buyers you actually have.',
  },
  {
    title: 'Apply it with the AI coach',
    body: `A ${ACTION_STEP_MINUTES}-minute action step turns the idea into something of yours: a headline, an offer, an outreach message. Ask the coach to read your draft against the lesson and tell you what to fix.`,
  },
  {
    title: 'Get feedback from peers',
    body: 'Post the result in the community. Other members tell you what landed, what did not, and what they would test next.',
  },
];

function HowItWorks() {
  return (
    <PublicSection
      id="how-it-works"
      eyebrow="How it works"
      title="Four steps, repeated until the craft is yours"
      lead="The same loop runs through every lesson. It is the difference between knowing an idea and being able to use it on Monday."
    >
      <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((step, index) => (
          <Card as="li" key={step.title} className="flex flex-col">
            <span className="font-display text-4xl font-semibold tracking-tight text-accent-text" aria-hidden="true">
              {String(index + 1).padStart(2, '0')}
            </span>
            <h3 className="mt-3 text-heading">{step.title}</h3>
            <p className="mt-2 text-body text-muted">{step.body}</p>
          </Card>
        ))}
      </ol>
    </PublicSection>
  );
}

// ---------------------------------------------------------------------------
// What is inside: the catalog
// ---------------------------------------------------------------------------

function CategoryGrid({ catalog }: { catalog: Catalog }) {
  const groups = groupByCategory(catalog);
  if (groups.length === 0) {
    return (
      <Card padding="none">
        <EmptyState icon={LibraryBig} title="The library is being stocked" description="Tracks will be listed here as soon as they are published." />
      </Card>
    );
  }
  return (
    // Columns rather than a grid: categories differ a lot in length, and columns pack them without gaps.
    <ul className="gap-4 sm:columns-2 lg:columns-3">
      {groups.map((group) => (
        <Card as="li" key={group.category.id} className="mb-4 break-inside-avoid">
          <h3 className="text-heading">{group.category.title}</h3>
          <p className="mt-1 text-caption text-muted">
            {pluralize(group.tracks.length, 'track')}
            {group.lessons > 0 ? ` · ${pluralize(group.lessons, 'lesson')}` : ''}
          </p>
          <ul className="mt-4 flex flex-col gap-2 border-t border-line pt-4">
            {group.tracks.map((track) => (
              <li key={track.id} className="text-sm text-fg">
                <span className="font-semibold">{track.title}</span>
                {/* Phones get the titles only: 48 taglines make a very long scroll on a small screen. */}
                <span className="hidden text-caption text-muted sm:block">{track.tagline}</span>
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </ul>
  );
}

function Inside({ facts }: { facts: LibraryFacts | null }) {
  const catalog = useCatalog();
  let body: ReactNode;
  if (catalog.isPending) {
    body = (
      <SkeletonGroup label="Loading the library" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((item) => (
          <Skeleton key={item} className="h-56 rounded-xl" />
        ))}
      </SkeletonGroup>
    );
  } else if (catalog.isError) {
    body = (
      <Card padding="none">
        <ErrorState size="sm" title="The library overview could not load" error={catalog.error} onRetry={() => void catalog.refetch()} retrying={catalog.isRefetching} />
      </Card>
    );
  } else {
    body = <CategoryGrid catalog={catalog.data} />;
  }

  const title =
    facts && facts.lessons > 0
      ? `${formatNumber(facts.lessons)} lessons in ${formatNumber(facts.tracks)} tracks, from the first offer to the last renewal`
      : 'A library that runs from the first offer to the last renewal';

  return (
    <PublicSection
      id="inside"
      band
      eyebrow="What is inside"
      title={title}
      lead={
        <>
          Every track builds on the people who shaped its subject, and says so.{' '}
          <Link to="/sources" className={TEXT_LINK}>
            See who each track credits
          </Link>
          .
        </>
      }
    >
      {body}
    </PublicSection>
  );
}

// ---------------------------------------------------------------------------
// The AI coach and the community
// ---------------------------------------------------------------------------

function Feature({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-text" aria-hidden="true">
        <Icon className="size-5" strokeWidth={1.75} />
      </span>
      <div className="min-w-0">
        <h3 className="text-subheading text-fg">{title}</h3>
        <p className="mt-1 text-body text-muted">{children}</p>
      </div>
    </li>
  );
}

function Coach({ config }: { config: PublicConfig | undefined }) {
  const creditsLine = listOf(PLANS.map((plan) => `${formatNumber(plan.monthlyAiCredits)} on ${plan.name}`));
  return (
    <PublicSection
      id="coach"
      eyebrow="The AI coach"
      title="A coach that knows the lesson, and your business"
      lead="Reading an idea is the easy half. The coach is there for the other half: applying it to your offer, your buyer and your draft."
    >
      <div className="grid gap-10 lg:grid-cols-2 lg:gap-14">
        <ul className="flex flex-col gap-7">
          <Feature icon={BookOpenCheck} title="Ask about the lesson you are reading">
            The coach opens next to any lesson. Ask it to explain a step, give another example, or show how the idea applies to a business like yours.
          </Feature>
          <Feature icon={Sparkles} title="Have your draft critiqued">
            Paste a headline, an offer or an email and get specific notes on what to change. {planFor(AI_TOOLS_TIER).name} adds dedicated tools (
            {listOf(AI_TOOLS.map((tool) => tool.name))}); with your own API key they work on any plan.
          </Feature>
          <Feature icon={UsersRound} title="Advice about your business, not a generic one">
            Tell the coach what you sell, to whom, and what you are aiming for. That profile is optional, private to you, and yours to change or clear at any
            time.
          </Feature>
        </ul>

        <div className="flex flex-col gap-4">
          <Card>
            <p className="text-eyebrow text-accent-text">Option one</p>
            <h3 className="mt-2 text-heading">Use the credits in your plan</h3>
            <p className="mt-2 text-body text-muted">
              Every plan includes AI coach credits that refill each month: {creditsLine}. A conversation with the coach spends credits; reading lessons and
              using the community never does.
            </p>
          </Card>
          <Card variant="brand">
            <p className="flex items-center gap-2 text-eyebrow text-brand-text">
              <KeyRound className="size-3.5" aria-hidden="true" />
              Option two
            </p>
            <h3 className="mt-2 text-heading">Connect your own API credits</h3>
            <p className="mt-2 text-body text-muted">
              The coach runs on Claude, the AI model made by Anthropic. If you have your own Anthropic API key, connect it in Settings and the coach uses it
              instead of your credits, on any plan, with no monthly cap from us. You pay Anthropic directly for what you use.
            </p>
            <p className="mt-2 text-body text-muted">Your key is stored encrypted and is only ever displayed masked. You can remove it whenever you like.</p>
          </Card>
          {config && !config.features.ai ? (
            <Alert tone="neutral" title="Shared credits are not switched on here yet">
              This community has not connected its own AI account, so for now the coach works with your own key.
            </Alert>
          ) : null}
        </div>
      </div>
    </PublicSection>
  );
}

function Community() {
  return (
    <PublicSection
      id="community"
      band
      eyebrow="The community"
      title="Marketing is a craft. Practise it with people who care."
      lead="A lesson gives you the idea. Other marketers tell you how it survived contact with a real market."
    >
      <ul className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
        <Feature icon={MessagesSquare} title="A feed and spaces by topic">
          Share what you shipped, ask for a teardown, compare notes. The feed and the open spaces are on every plan. The team can reserve a space for{' '}
          {listOf(paidPlans.map((plan) => plan.name)).replace(' and ', ' or ')} members, and starting a direct conversation needs{' '}
          {planFor(START_CONVERSATION_TIER).name}; everyone can reply.
        </Feature>
        <Feature icon={BookOpenCheck} title="A discussion under every lesson">
          Questions, examples and results stay next to the idea they belong to, so the next reader learns from them too.
        </Feature>
        <Feature icon={CalendarDays} title="Live events and workshops">
          Sessions the team schedules, listed in the app with the link to join and a file for your own calendar. Each event says which plans it is open
          to.
        </Feature>
        <Feature icon={Flame} title="Progress you can see">
          Experience points, daily streaks, badges and a leaderboard. One lesson a day adds up quickly.
        </Feature>
      </ul>
      <p className="mt-10 max-w-2xl text-body text-muted">
        The community runs on a short set of rules: be useful, share honest numbers, no pitching in other people's threads.{' '}
        <Link to="/guidelines" className={TEXT_LINK}>
          Read the community guidelines
        </Link>
        .
      </p>
    </PublicSection>
  );
}

// ---------------------------------------------------------------------------
// Plans, questions and the closing call
// ---------------------------------------------------------------------------

function Plans({ config }: { config: PublicConfig | undefined }) {
  return (
    <PublicSection
      id="plans"
      eyebrow="Plans"
      title="Start free. Upgrade when the first module has earned it."
      lead={`The ${freePlan.name} plan is the proof: module ${FREE_MODULES} of every track, the community feed and ${formatNumber(freePlan.monthlyAiCredits)} AI coach credits a month, for nothing. If those lessons do not change how you work, nothing behind the paywall will.`}
    >
      <PlanCards period="monthly" user={null} config={config} />
      <p className="mt-6 text-body text-muted">
        Every account starts on {freePlan.name}; you upgrade from inside the app.{' '}
        <Link to="/pricing" className={TEXT_LINK}>
          Compare the plans in detail
        </Link>
        .
      </p>
    </PublicSection>
  );
}

function faqItems(facts: LibraryFacts | null, supportEmail: string): FaqItem[] {
  const length = facts && facts.averageMinutes > 0 ? `about ${facts.averageMinutes} minutes` : 'a few minutes';
  return [
    {
      question: 'Who is this for?',
      answer: (
        <p>
          People who market something and want to get better at it: founders, freelancers, in-house marketers and creators. Beginners get the fundamentals in
          order; experienced marketers get the upgrade on ideas they already use.
        </p>
      ),
    },
    {
      question: 'Is it really free to start?',
      answer: (
        <>
          <p>Yes. The {freePlan.name} plan costs nothing, needs no card, and you can stay on it as long as you like. It includes:</p>
          <PlanFeatures plan={freePlan} />
        </>
      ),
    },
    {
      question: 'What does a lesson look like?',
      answer: (
        <>
          <p>
            Every lesson has the same {LESSON_PARTS.length} parts: {LESSON_PARTS.map((part) => part.name).join(', ')}. Reading one takes {length}; the action
            step takes about {ACTION_STEP_MINUTES} more and leaves you with something tangible.
          </p>
          <p>The quiz has three questions that test judgment and application, not recall.</p>
        </>
      ),
    },
    {
      question: 'Whose ideas are these? Are you connected to the authors?',
      answer: (
        <>
          <p>
            No. {BRAND.name} is independent. Lessons are original writing: each one names the person and the work its baseline idea comes from, explains that
            idea in its own words, and never reproduces the source text.
          </p>
          <p>
            The <Link to="/sources">sources and credits page</Link> lists who every track builds on. If a lesson makes you want the full argument, read the
            original.
          </p>
        </>
      ),
    },
    {
      question: 'How do AI credits work?',
      answer: (
        <p>
          Each plan includes AI coach credits that refill every month ({PLANS.map((plan) => `${formatNumber(plan.monthlyAiCredits)} on ${plan.name}`).join(', ')}
          ). Conversations with the coach spend them. Lessons, quizzes and the community never do.
        </p>
      ),
    },
    {
      question: 'Can I use my own API key instead?',
      answer: (
        <p>
          Yes, on any plan. Connect your own Anthropic API key in Settings and the coach uses it instead of your credits. You pay Anthropic directly for your
          usage; the key is stored encrypted and only ever displayed masked.
        </p>
      ),
    },
    {
      question: 'Does it work on my phone?',
      answer: (
        <p>
          Yes. {BRAND.name} runs in any modern browser on a phone, a tablet or a computer, and where your browser supports it you can install it to your home
          screen from Settings.
        </p>
      ),
    },
    {
      question: 'Will it email me or send notifications?',
      answer: (
        <p>
          No email, and no push notifications. Replies, mentions, event reminders and news from the team appear inside the app, on the bell. If you allow it,
          your browser or the desktop app can also show a system notification while {BRAND.name} is open in the background. Nothing reaches you while it is
          closed, so put an event you care about in your own calendar: an event you can attend offers a calendar file.
        </p>
      ),
    },
    {
      question: 'What if I forget my password, or want to leave?',
      answer: (
        <p>
          {BRAND.name} does not send email, so a forgotten password is reset with a one-time link that an admin of the community issues: write to{' '}
          <a href={`mailto:${supportEmail}`}>{supportEmail}</a> and ask for one. You can close your account yourself, at any time, under Settings, Account.
        </p>
      ),
    },
    {
      question: 'What do I get when I upgrade?',
      answer: (
        <>
          {paidPlans.map((plan) => (
            <div key={plan.tier} className="mt-3 first:mt-0">
              <p>{plan.name} includes:</p>
              <PlanFeatures plan={plan} />
            </div>
          ))}
          <p className="mt-3">
            <Link to="/pricing">The pricing page</Link> compares the plans side by side.
          </p>
        </>
      ),
    },
  ];
}

function ClosingCall({ config }: { config: PublicConfig | undefined }) {
  const registrationOpen = config?.registrationOpen ?? true;
  return (
    <section aria-labelledby="closing-title" className="page-container pb-16 sm:pb-24">
      <Card variant="inverse" padding="lg" className="relative overflow-hidden [--mark-color:rgb(255_106_61/0.78)]">
        <div aria-hidden="true" className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-brand opacity-50 blur-[90px]" />
        <div className="relative max-w-2xl">
          <h2 id="closing-title" className="text-title">
            Pick one track. Finish module {FREE_MODULES}. <span className="mark-ember">Judge us on that.</span>
          </h2>
          <p className="mt-4 text-body opacity-80">
            It costs nothing. By the end you will have read the baseline, seen the upgrade and made something with it, which is everything the membership
            is.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            {registrationOpen ? (
              <Button to="/register" size="lg" variant="accent" iconRight={ArrowRight}>
                Create your free account
              </Button>
            ) : null}
            <Button to="/login" size="lg" variant="ghost" className="text-on-inverse hover:bg-on-inverse/10">
              I already have an account
            </Button>
          </div>
        </div>
      </Card>
    </section>
  );
}

/**
 * "/" — the public start page. Signed-in visitors go straight to /home.
 * Every number on it comes from the server (GET /api/catalog and GET /api/config) and every plan detail
 * from PLANS; nothing about members, results or endorsements is claimed.
 */
export default function LandingPage() {
  const config = useConfig();
  const catalog = useCatalog();
  const facts = catalog.data ? libraryFacts(catalog.data) : null;
  const supportEmail = useSupportEmail();

  return (
    <RedirectIfAuthenticated>
      <Hero facts={facts} config={config.data} catalogLoading={catalog.isPending} configLoading={config.isPending} />

      <PublicSection
        band
        eyebrow="Why it exists"
        title="You have read the books. Using them is the hard part."
        lead="Most marketing education stops at the idea. That is where the work starts."
      >
        <ul className="grid gap-8 md:grid-cols-3">
          {PROBLEMS.map((problem) => (
            <li key={problem.title} className="border-l-2 border-accent pl-5">
              <h3 className="text-heading">{problem.title}</h3>
              <p className="mt-2 text-body text-muted">{problem.body}</p>
            </li>
          ))}
        </ul>
      </PublicSection>

      <HowItWorks />
      <Inside facts={facts} />
      <Coach config={config.data} />
      <Community />
      <Plans config={config.data} />

      <PublicSection id="questions" band eyebrow="Questions" title="Before you join">
        <Faq items={faqItems(facts, supportEmail)} />
      </PublicSection>

      <div className="pt-14 sm:pt-20">
        <ClosingCall config={config.data} />
      </div>
    </RedirectIfAuthenticated>
  );
}
