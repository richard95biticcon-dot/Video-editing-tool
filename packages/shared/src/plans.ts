import { type Tier, tierAtLeast } from './core.ts';

export interface Plan {
  tier: Tier;
  name: string;
  tagline: string;
  /**
   * The list price in whole currency units (0 for the free plan): what the public pricing pages show.
   * When card payments are switched on, the amount a member is charged is the Stripe price behind the plan; the
   * upgrade page shows that amount, and the admin console warns when it differs from the list price here.
   */
  priceMonthly: number;
  priceYearly: number;
  /** AI coach credits: the balance is topped up to this at the start of every calendar month (UTC) and when the member moves up to the plan */
  monthlyAiCredits: number;
  /**
   * What the plan includes, as shown on every plan card. Each line must name something the product enforces
   * today (a lesson rule, a space or event restricted by plan, a credit allowance, a gated tool): never a promise
   * that depends on work nobody has built.
   */
  features: string[];
  highlighted?: boolean;
}

export const CURRENCY = 'usd';

export const PLANS: Plan[] = [
  {
    tier: 'free',
    name: 'Explorer',
    tagline: 'Start learning and meet the community.',
    priceMonthly: 0,
    priceYearly: 0,
    monthlyAiCredits: 25,
    features: [
      'The first module of every track',
      'Community feed and open spaces',
      'Progress tracking, streaks and badges',
      '25 AI coach credits every month',
      'Connect your own AI key for unlimited coaching',
    ],
  },
  {
    tier: 'pro',
    name: 'Pro',
    tagline: 'The full library and the full community.',
    priceMonthly: 49,
    priceYearly: 468,
    monthlyAiCredits: 600,
    highlighted: true,
    features: [
      'Every track and every lesson',
      'Pro member spaces, and direct messages you start yourself',
      'Live events, including any the team reserves for Pro members',
      '600 AI coach credits every month',
      'AI tools: offer grader, hook lab and copy critique',
    ],
  },
  {
    tier: 'elite',
    name: 'Elite',
    tagline: 'For operators who want the inner circle.',
    priceMonthly: 149,
    priceYearly: 1428,
    monthlyAiCredits: 3000,
    features: [
      'Everything in Pro',
      'The Elite Roundtable, a space only Elite members can open',
      'Live events the team reserves for Elite members',
      '3,000 AI coach credits every month',
    ],
  },
];

export const planFor = (tier: Tier): Plan => PLANS.find((p) => p.tier === tier) ?? PLANS[0];

// ---------------------------------------------------------------------------
// Access rules — the one place that decides what each tier can open.
// ---------------------------------------------------------------------------

/** Modules 1..FREE_MODULES of every track are open to every member. */
export const FREE_MODULES = 1;

export const requiredTierForLesson = (lesson: { module: number }): Tier => (lesson.module <= FREE_MODULES ? 'free' : 'pro');

export const canAccessLesson = (tier: Tier, lesson: { module: number }): boolean => tierAtLeast(tier, requiredTierForLesson(lesson));
