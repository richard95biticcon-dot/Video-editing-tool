import { type Tier, tierAtLeast } from './core.ts';

export interface Plan {
  tier: Tier;
  name: string;
  tagline: string;
  /** whole currency units; 0 for the free plan. Placeholder pricing — set real prices before launch. */
  priceMonthly: number;
  priceYearly: number;
  /** AI coach credits: the balance is topped up to this at the start of every calendar month (UTC) and when the member moves up to the plan */
  monthlyAiCredits: number;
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
      'All member spaces and direct messages',
      'Live events and workshops',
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
      'Elite-only spaces and roundtables',
      'Priority feedback on your offers and funnels',
      '3,000 AI coach credits every month',
      'Early access to new tracks',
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
