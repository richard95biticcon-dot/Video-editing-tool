import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BRAND, CURRENCY, FREE_MODULES, PLANS, canAccessLesson, planFor, tierAtLeast, type Plan } from '@guild/shared';
import { AI_CREDITS_RULE, AI_TOOLS_TIER } from '@guild/shared/ai';
import { START_CONVERSATION_TIER } from '@guild/shared/messaging';
import { useAuth } from '@/lib/auth.tsx';
import { useConfig } from '@/lib/config.ts';
import { Alert, SegmentedControl, formatNumber, formatPercent } from '@/ui';
import { Faq, PlanFeatures, type FaqItem } from '../components/Faq.tsx';
import { PlanCards, sharedYearlySaving, type BillingPeriod } from '../components/PlanCards.tsx';
import { PublicHeader, PublicSection, TEXT_LINK } from '../components/PublicPage.tsx';
import { useSupportEmail } from '../lib/hooks.ts';

const freePlan = planFor('free');
const paidPlans = PLANS.filter((plan) => plan.tier !== 'free');

/**
 * The comparison table states the rules the server enforces, computed from the constants that decide them:
 * lesson access from canAccessLesson, credits from PLANS, the AI tools from AI_TOOLS_TIER, direct messages from
 * START_CONVERSATION_TIER, and the tier ladder for spaces and events. Nothing here repeats a plan's feature
 * list: the cards above show those, straight from PLANS.
 */
interface Row {
  label: string;
  value: (plan: Plan) => string;
}

/** A lesson after the free modules: whoever may open it may open every lesson. */
const PAID_LESSON = { module: FREE_MODULES + 1 };

/** The paid plans whose reserved spaces and events a plan opens: "None", "Pro", "Pro and Elite". Open ones are for everyone. */
function reservedFor(plan: Plan): string {
  const names = PLANS.filter((other) => other.tier !== 'free' && tierAtLeast(plan.tier, other.tier)).map((other) => other.name);
  return names.length === 0 ? 'None' : names.join(' and ');
}

const ROWS: ReadonlyArray<Row> = [
  { label: 'Lessons in every track', value: (plan) => (canAccessLesson(plan.tier, PAID_LESSON) ? 'All' : `Module ${FREE_MODULES}`) },
  { label: 'AI coach credits every month', value: (plan) => formatNumber(plan.monthlyAiCredits) },
  { label: 'AI coach on your own API key, with no cap from us', value: () => 'Yes' },
  { label: 'AI tools', value: (plan) => (tierAtLeast(plan.tier, AI_TOOLS_TIER) ? 'Included' : 'Own key only') },
  { label: 'Direct messages', value: (plan) => (tierAtLeast(plan.tier, START_CONVERSATION_TIER) ? 'Start and reply' : 'Reply only') },
  { label: 'Open community spaces and live events', value: () => 'Yes' },
  { label: 'Spaces and events the team reserves for a plan', value: reservedFor },
];

function ComparisonTable() {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface">
      <table className="w-full table-fixed border-collapse text-left text-sm">
        <caption className="sr-only">What each plan opens</caption>
        <colgroup>
          <col />
          {PLANS.map((plan) => (
            <col key={plan.tier} className="w-[20%] sm:w-[18%]" />
          ))}
        </colgroup>
        <thead>
          <tr className="border-b border-line-strong bg-wash">
            <th scope="col" className="px-3 py-3 text-eyebrow text-muted sm:px-5">
              What you can do
            </th>
            {PLANS.map((plan) => (
              <th key={plan.tier} scope="col" className="px-1.5 py-3 text-center text-xs font-bold break-words text-fg sm:text-sm">
                {plan.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => (
            <tr key={row.label} className="border-b border-line last:border-b-0">
              <th scope="row" className="px-3 py-3 text-[0.8125rem] leading-snug font-medium text-fg sm:px-5 sm:text-sm">
                {row.label}
              </th>
              {PLANS.map((plan) => (
                <td key={plan.tier} className="px-1.5 py-3 text-center text-[0.8125rem] leading-snug font-semibold break-words text-fg tabular-nums sm:text-sm">
                  {row.value(plan)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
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
        Credits are what conversations with the AI coach spend when they run on this community's AI account. {AI_CREDITS_RULE} Reading lessons, taking
        quizzes and using the community never spends credits.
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
  ...paidPlans.map(
    (plan): FaqItem => ({
      question: `What does ${plan.name} include?`,
      answer: (
        <>
          <p>{plan.tagline} It includes:</p>
          <PlanFeatures plan={plan} />
        </>
      ),
    }),
  ),
  {
    question: 'Are these the prices I will be charged?',
    answer: (
      <p>
        These are the list prices. Where this community takes card payments, the upgrade page inside the app shows the exact amount before you pay, and
        that is the amount you are charged.
      </p>
    ),
  },
  {
    question: 'Can I leave?',
    answer: (
      <p>
        Yes. You can close your account yourself at any time, under Settings, Account. That erases what identifies you, cancels a plan paid by card and
        cannot be undone; the same screen lists exactly what is removed and what stays.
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
  const supportEmail = useSupportEmail();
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

      <PublicSection id="compare" title="Compare the plans" lead="What each plan opens, side by side. The team can reserve a space or an event for a paid plan.">
        <ComparisonTable />
      </PublicSection>

      <PublicSection id="questions" band title="Questions about plans">
        <Faq items={QUESTIONS} />
        <p className="mt-8 text-body text-muted">
          Something else? Write to{' '}
          <a className={TEXT_LINK} href={`mailto:${supportEmail}`}>
            {supportEmail}
          </a>
          .
        </p>
      </PublicSection>
    </>
  );
}
