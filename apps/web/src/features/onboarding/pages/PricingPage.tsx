import { useState } from 'react';
import { Check, Minus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BRAND, CURRENCY, FREE_MODULES, PLANS, planFor, tierAtLeast, type Plan, type Tier } from '@guild/shared';
import { useAuth } from '@/lib/auth.tsx';
import { useConfig } from '@/lib/config.ts';
import { Alert, SegmentedControl, formatNumber, formatPercent } from '@/ui';
import { Faq, type FaqItem } from '../components/Faq.tsx';
import { PlanCards, sharedYearlySaving, type BillingPeriod } from '../components/PlanCards.tsx';
import { PublicHeader, PublicSection, TEXT_LINK } from '../components/PublicPage.tsx';

const freePlan = planFor('free');
const proPlan = planFor('pro');

/**
 * The comparison table. A row is either a value per plan or a feature that starts at one tier and is
 * included from there up. The wording follows the feature lists in PLANS, so the table and the cards agree.
 */
type Row = { label: string; value: (plan: Plan) => string } | { label: string; from: Tier };

const GROUPS: ReadonlyArray<{ title: string; rows: ReadonlyArray<Row> }> = [
  {
    title: 'The library',
    rows: [
      { label: 'Lessons in every track', value: (plan) => (plan.tier === 'free' ? `Module ${FREE_MODULES}` : 'All') },
      { label: 'Progress tracking, streaks and badges', from: 'free' },
      { label: 'Early access to new tracks', from: 'elite' },
    ],
  },
  {
    title: 'The AI coach',
    rows: [
      { label: 'Coach credits every month', value: (plan) => formatNumber(plan.monthlyAiCredits) },
      { label: 'Connect your own AI key for unlimited coaching', from: 'free' },
      { label: 'AI tools: offer grader, hook lab and copy critique', from: 'pro' },
    ],
  },
  {
    title: 'The community',
    rows: [
      { label: 'Community feed and open spaces', from: 'free' },
      { label: 'All member spaces and direct messages', from: 'pro' },
      { label: 'Live events and workshops', from: 'pro' },
      { label: 'Elite-only spaces and roundtables', from: 'elite' },
      { label: 'Priority feedback on your offers and funnels', from: 'elite' },
    ],
  },
];

function Cell({ row, plan }: { row: Row; plan: Plan }) {
  if ('value' in row) return <span className="font-semibold text-fg tabular-nums">{row.value(plan)}</span>;
  const included = tierAtLeast(plan.tier, row.from);
  return included ? (
    <>
      <Check className="mx-auto size-[1.125rem] text-success-text" aria-hidden="true" />
      <span className="sr-only">Included</span>
    </>
  ) : (
    <>
      <Minus className="mx-auto size-4 text-faint" aria-hidden="true" />
      <span className="sr-only">Not included</span>
    </>
  );
}

function ComparisonTable() {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface">
      <table className="w-full table-fixed border-collapse text-left text-sm">
        <caption className="sr-only">What each plan includes</caption>
        <colgroup>
          <col />
          {PLANS.map((plan) => (
            <col key={plan.tier} className="w-[18%] sm:w-[16%]" />
          ))}
        </colgroup>
        <thead>
          <tr className="border-b border-line-strong bg-wash">
            <th scope="col" className="px-3 py-3 text-eyebrow text-muted sm:px-5">
              Feature
            </th>
            {PLANS.map((plan) => (
              <th key={plan.tier} scope="col" className="px-1 py-3 text-center text-xs font-bold break-words text-fg sm:text-sm">
                {plan.name}
              </th>
            ))}
          </tr>
        </thead>
        {GROUPS.map((group) => (
          <tbody key={group.title}>
            <tr className="border-b border-line">
              <th scope="colgroup" colSpan={PLANS.length + 1} className="bg-wash/60 px-3 pt-4 pb-2 text-eyebrow text-accent-text sm:px-5">
                {group.title}
              </th>
            </tr>
            {group.rows.map((row) => (
              <tr key={row.label} className="border-b border-line last:border-b-0">
                <th scope="row" className="px-3 py-3 text-[0.8125rem] leading-snug font-medium text-fg sm:px-5 sm:text-sm">
                  {row.label}
                </th>
                {PLANS.map((plan) => (
                  <td key={plan.tier} className="px-1 py-3 text-center text-[0.8125rem] sm:text-sm">
                    <Cell row={row} plan={plan} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

const QUESTIONS: ReadonlyArray<FaqItem> = [
  {
    question: 'Do I need a card to join?',
    answer: (
      <p>
        No. Every account starts on the {freePlan.name} plan, which is free and asks for nothing but a name, an email address and a password. You only enter
        payment details if you decide to upgrade.
      </p>
    ),
  },
  {
    question: 'How do I upgrade?',
    answer: (
      <p>
        From inside the app. Create your account, look around on {freePlan.name}, and open the upgrade page when you want the rest. Your progress, posts and
        settings carry over.
      </p>
    ),
  },
  {
    question: 'What is an AI coach credit?',
    answer: (
      <p>
        Credits are what conversations with the AI coach spend when they run on this community's AI account. Each plan refills its credits at the start of
        every calendar month, and tops them up at once when you move to a higher plan. Reading lessons, taking quizzes and using the community never spends credits.
      </p>
    ),
  },
  {
    question: 'What does connecting my own AI key change?',
    answer: (
      <p>
        The coach runs on Claude, the AI model made by Anthropic. With your own Anthropic API key connected in Settings, the coach uses your key instead of
        your credits, so there is no monthly cap from us. You pay Anthropic directly for your usage. It works on every plan, including {freePlan.name}.
      </p>
    ),
  },
  {
    question: `What does ${proPlan.name} unlock that ${freePlan.name} does not?`,
    answer: (
      <p>
        {freePlan.name} opens module {FREE_MODULES} of every track. {proPlan.name} opens every module of every track, plus all member spaces, direct messages,
        live events and the AI tools, with {formatNumber(proPlan.monthlyAiCredits)} coach credits a month instead of {formatNumber(freePlan.monthlyAiCredits)}.
      </p>
    ),
  },
];

/** /pricing — the public plan comparison, built from PLANS in @guild/shared. */
export default function PricingPage() {
  const { user } = useAuth();
  const config = useConfig();
  const [period, setPeriod] = useState<BillingPeriod>('monthly');
  const saving = sharedYearlySaving();
  const billingOff = config.data !== undefined && !config.data.features.billing;
  const closed = !user && config.data !== undefined && !config.data.registrationOpen;

  return (
    <>
      <PublicHeader
        eyebrow="Pricing"
        title={
          <>
            Start free. Pay when you want <span className="mark-ember">all of it</span>.
          </>
        }
        lead={`Module ${FREE_MODULES} of every track is free, for as long as you like. The paid plans open the rest of the library, the rest of the community and more of the AI coach.`}
      >
        <SegmentedControl<BillingPeriod>
          label="Billing period"
          value={period}
          onValueChange={setPeriod}
          options={[
            { value: 'monthly', label: 'Pay monthly' },
            { value: 'yearly', label: saving ? `Pay yearly, save ${formatPercent(saving)}` : 'Pay yearly' },
          ]}
        />
      </PublicHeader>

      <div className="page-container pb-6">
        {closed ? (
          <Alert tone="info" title="New memberships are closed right now" className="mb-6">
            {BRAND.name} is not taking new members at the moment. If you already have an account you can{' '}
            <Link to="/login" className={TEXT_LINK}>
              sign in
            </Link>
            .
          </Alert>
        ) : null}
        {billingOff ? (
          <Alert tone="neutral" title="Card payments are not switched on here yet" className="mb-6">
            Until this community turns them on, every account runs on the {freePlan.name} plan and paid plans cannot be bought online.
          </Alert>
        ) : null}
        <PlanCards period={period} user={user} config={config.data} headingLevel={2} />
        <p className="mt-5 text-caption text-muted">
          Prices are in {CURRENCY.toUpperCase()}. {user ? null : `Every account starts on ${freePlan.name}; you choose a paid plan from inside the app.`}
        </p>
      </div>

      <PublicSection id="compare" title="Compare the plans" lead="Everything each plan includes, line by line.">
        <ComparisonTable />
      </PublicSection>

      <PublicSection id="questions" band title="Questions about plans">
        <Faq items={QUESTIONS} />
        <p className="mt-8 text-body text-muted">
          Something else? Write to{' '}
          <a className={TEXT_LINK} href={`mailto:${BRAND.supportEmail}`}>
            {BRAND.supportEmail}
          </a>
          .
        </p>
      </PublicSection>
    </>
  );
}
