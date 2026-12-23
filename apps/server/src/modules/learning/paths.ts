import type { LessonLevel } from '@guild/shared/learning';

/**
 * Curated learning paths: routes across tracks for one goal.
 *
 * A step points at a track and some of its modules (by number), never at lesson slugs, so a path stays valid
 * while lessons are added, renamed or rewritten. Steps are resolved against the library on every request;
 * a step whose track or modules are not published is left out, and a path with no published step is hidden.
 */
export interface PathStepDefinition {
  track: string;
  modules: number[];
  /** why the step is on the path, in one sentence */
  why: string;
}

export interface PathDefinition {
  id: string;
  title: string;
  tagline: string;
  description: string;
  audience: string;
  level: LessonLevel;
  steps: PathStepDefinition[];
}

export const LEARNING_PATHS: PathDefinition[] = [
  {
    id: 'first-customers',
    title: 'Your First Customers',
    tagline: 'From an idea to people paying you.',
    description:
      'The shortest honest route from "I have something to sell" to a first handful of customers: pick a market that can pay, shape an offer worth saying yes to, price it, find leads without a budget and hold a sales conversation that helps.',
    audience: 'New founders, freelancers and side projects that have not sold yet',
    level: 'beginner',
    steps: [
      { track: 'market-selection', modules: [1, 2], why: 'Who you serve decides how hard everything after it will be.' },
      { track: 'offers', modules: [1, 2], why: 'Turn what you do into an offer a stranger can understand and want.' },
      { track: 'pricing', modules: [1], why: 'Set a first price on purpose instead of copying a competitor.' },
      { track: 'lead-generation', modules: [1, 4], why: 'Get your first leads from warm outreach and free content before you spend on ads.' },
      { track: 'copywriting', modules: [1], why: 'Learn what copy has to do before you write your first page or message.' },
      { track: 'sales-closing', modules: [1, 2], why: 'Run a first sales conversation built on diagnosis, not pressure.' },
    ],
  },
  {
    id: 'offer-engine',
    title: 'The Offer Engine',
    tagline: 'Make the thing you sell easier to buy and worth more.',
    description:
      'A deep pass through the part of marketing with the most leverage: the offer itself. Build it, de-risk it, price it with evidence, then add the upsells and continuity that let you afford to acquire customers.',
    audience: 'Operators with a product or service that sells, but not easily or not profitably',
    level: 'intermediate',
    steps: [
      { track: 'offers', modules: [1, 2, 3, 4, 5], why: 'Design the core offer: outcome, delivery, stack and guarantee.' },
      { track: 'pricing', modules: [1, 2, 3], why: 'Find what buyers will pay and present the price so it is read fairly.' },
      { track: 'money-models', modules: [1, 2, 4, 6], why: 'Sequence offers so the first thirty days fund the next customer.' },
      { track: 'sales-pages-vsl', modules: [1, 5], why: 'Present the offer, the price and the close on the page.' },
      { track: 'offers', modules: [8], why: 'Test the offer and keep it current.' },
    ],
  },
  {
    id: 'words-that-sell',
    title: 'Words That Sell',
    tagline: 'Copy, story and psychology, in working order.',
    description:
      'Persuasive writing from research to the finished page: how copy works, how people decide, how to structure a story, and how the direct-response greats approached the same problems.',
    audience: 'Copywriters, founders who write their own marketing and anyone whose pages are not converting',
    level: 'intermediate',
    steps: [
      { track: 'copywriting', modules: [1, 2, 3, 4], why: 'Research first, then headlines, leads and structure.' },
      { track: 'persuasion-psychology', modules: [1, 2], why: 'Understand how people decide so persuasion stays honest and effective.' },
      { track: 'storytelling', modules: [1, 2, 4], why: 'Use story structure with the customer as the hero.' },
      { track: 'sales-pages-vsl', modules: [1, 2, 4], why: 'Assemble a long-form sales asset with proof and a clear mechanism.' },
      { track: 'email-marketing', modules: [3], why: 'Carry the craft into subject lines and emails people open.' },
      { track: 'legends-direct-response', modules: [1, 4], why: 'See where the craft came from and what still holds.' },
    ],
  },
  {
    id: 'paid-acquisition',
    title: 'Profitable Paid Acquisition',
    tagline: 'Buy customers at a price your numbers can carry.',
    description:
      'Start with the unit economics, then learn the creative that earns attention, the platforms that deliver it and the landing pages that turn clicks into customers. Ends with the measurement that tells you what the ads really caused.',
    audience: 'Marketers and founders about to spend, or already spending, on ads',
    level: 'intermediate',
    steps: [
      { track: 'analytics-attribution', modules: [1, 3], why: 'Know what a customer is worth and what you can pay before you spend.' },
      { track: 'ad-creative', modules: [1, 3, 4], why: 'Creative is the biggest lever you control: angles, big ideas and hooks.' },
      { track: 'paid-social', modules: [1, 2, 5], why: 'Structure an account and run a creative testing process.' },
      { track: 'paid-search', modules: [1, 2], why: 'Capture the demand that is already searching.' },
      { track: 'conversion-optimization', modules: [1, 3], why: 'Send paid clicks to a page that is clear before it is clever.' },
      { track: 'analytics-attribution', modules: [7], why: 'Prove what your marketing caused, not what a dashboard claims.' },
    ],
  },
  {
    id: 'audience-builder',
    title: 'Audience Builder',
    tagline: 'Earn attention you do not have to rent.',
    description:
      'Build an audience that compounds: a content system, platform-native writing, short-form video, a point of view worth following and an email list you own. Finishes with the first steps of turning an audience into a community.',
    audience: 'Creators, experts and brands growing through organic content',
    level: 'beginner',
    steps: [
      { track: 'content-marketing', modules: [1, 2, 3], why: 'Treat content as a system with topics buyers care about.' },
      { track: 'social-organic', modules: [1, 2, 3], why: 'Set up a profile that works as a funnel and write natively for each platform.' },
      { track: 'short-form-video', modules: [1, 2], why: 'Understand the feed and win the first second.' },
      { track: 'personal-brand', modules: [1, 2], why: 'Develop a point of view people can recognize and repeat.' },
      { track: 'email-marketing', modules: [1, 7], why: 'Move followers onto a list you own and run it like a media asset.' },
      { track: 'community-building', modules: [1, 2], why: 'Decide whether a community fits, and find its first members.' },
    ],
  },
  {
    id: 'keep-and-grow',
    title: 'Keep and Grow',
    tagline: 'Retention, repeat purchase and referrals.',
    description:
      'Growth that comes from the customers you already have. Learn the economics of keeping customers, design onboarding that reaches a first win, diagnose churn, automate the lifecycle and turn happy customers into the next ones.',
    audience: 'Subscription, service and repeat-purchase businesses with customers who leave too soon',
    level: 'intermediate',
    steps: [
      { track: 'retention-ltv', modules: [1, 2, 3, 5], why: 'Learn why customers stay, where they stick and why they really leave.' },
      { track: 'email-marketing', modules: [2, 5], why: 'Welcome, nurture and segment so messages stay relevant.' },
      { track: 'marketing-automation', modules: [1, 3, 6], why: 'Put lifecycle stages and triggered messages on rails.' },
      { track: 'money-models', modules: [6], why: 'Design recurring revenue customers choose to keep.' },
      { track: 'referrals-wom', modules: [1, 4, 5], why: 'Ask for referrals well and build a program people use.' },
      { track: 'retention-ltv', modules: [7, 8], why: 'Win back, expand and know who is worth keeping.' },
    ],
  },
  {
    id: 'b2b-pipeline',
    title: 'B2B Pipeline',
    tagline: 'Positioning, demand and outbound for considered purchases.',
    description:
      'A complete B2B go-to-market spine: research the buyer, position against real alternatives, create and capture demand, run outbound that earns replies, and hand sales conversations that are worth having.',
    audience: 'B2B founders, first marketing hires and demand generation teams',
    level: 'intermediate',
    steps: [
      { track: 'customer-research', modules: [1, 2, 3], why: 'Interview customers and learn the job they hire you for.' },
      { track: 'positioning', modules: [1, 2, 3], why: 'Position against the alternatives your best-fit customers actually consider.' },
      { track: 'b2b-marketing', modules: [1, 2, 4], why: 'Understand how buying groups buy; create demand, then capture it.' },
      { track: 'cold-outreach', modules: [1, 3, 6], why: 'Write cold email that earns a reply and follow up without pestering.' },
      { track: 'product-marketing', modules: [1, 2], why: 'Turn the position into messaging and a go-to-market plan.' },
      { track: 'sales-closing', modules: [2, 3], why: 'Diagnose before you prescribe, then present the offer.' },
    ],
  },
  {
    id: 'strategy-and-brand',
    title: 'Strategy and Brand',
    tagline: 'Think like a strategist before you pick a tactic.',
    description:
      'The decisions that sit above every channel: diagnosis, targeting, positioning and the evidence on how brands grow. For marketers who want to lead the plan rather than execute someone else’s.',
    audience: 'Marketing leads, senior generalists and founders planning the next year',
    level: 'advanced',
    steps: [
      { track: 'marketing-strategy', modules: [1, 2, 3, 4], why: 'Diagnose, segment, target and set objectives that steer the work.' },
      { track: 'positioning', modules: [1, 4], why: 'Choose the context and the category you want to be judged in.' },
      { track: 'brand-strategy', modules: [1, 2, 3, 5], why: 'Build memory structures and balance brand with activation.' },
      { track: 'growth-strategy', modules: [1, 3], why: 'Model growth as a system with one number that matters.' },
      { track: 'modern-masters', modules: [6, 7, 8], why: 'Study three strategists whose ideas shape the tracks above.' },
      { track: 'marketing-strategy', modules: [6, 7], why: 'Budget, plan and keep a planning rhythm.' },
    ],
  },
];
