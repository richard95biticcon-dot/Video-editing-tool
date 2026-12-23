// Onboarding and settings: the vocabulary of the welcome wizard and the learning settings.
// Everything here is stored through the core contract (PATCH /api/me with UpdateMeSchema): this file only
// names the choices, so the wizard, the settings screens and anything that describes a member agree on them.
import type { BusinessProfile, UserSettings } from './core.ts';

// ---------------------------------------------------------------------------
// Field limits, mirrored from UpdateMeSchema so forms can count characters before the server refuses.
// ---------------------------------------------------------------------------

export const PROFILE_LIMITS = {
  name: 80,
  headline: 120,
  bio: 1000,
  avatarUrl: 500,
  handleMin: 3,
  handleMax: 24,
} as const;

export const BUSINESS_LIMITS = {
  businessName: 120,
  industry: 120,
  audience: 400,
  offer: 600,
  goals: 600,
} as const satisfies Record<Exclude<keyof BusinessProfile, 'stage'>, number>;

// ---------------------------------------------------------------------------
// Experience and business stage
// ---------------------------------------------------------------------------

export type Experience = Exclude<UserSettings['experience'], ''>;

export const EXPERIENCE_LEVELS: ReadonlyArray<{ value: Experience; label: string; description: string }> = [
  { value: 'beginner', label: 'New to marketing', description: 'I am learning the fundamentals or have never run a campaign.' },
  { value: 'intermediate', label: 'Practising', description: 'I run campaigns or write copy already and want better results.' },
  { value: 'advanced', label: 'Experienced', description: 'I lead marketing, or do it for clients, and want sharper tools.' },
];

export type BusinessStage = Exclude<BusinessProfile['stage'], ''>;

export const BUSINESS_STAGES: ReadonlyArray<{ value: BusinessStage; label: string }> = [
  { value: 'idea', label: 'Idea: nothing for sale yet' },
  { value: 'pre-revenue', label: 'Building: for sale, no revenue yet' },
  { value: 'first-customers', label: 'First customers' },
  { value: 'growing', label: 'Growing: steady revenue' },
  { value: 'scaling', label: 'Scaling: adding people and channels' },
];

// ---------------------------------------------------------------------------
// Weekly goal (settings.weeklyGoal: lessons per week)
// ---------------------------------------------------------------------------

export const WEEKLY_GOAL_MIN = 1;
export const WEEKLY_GOAL_MAX = 50;
export const WEEKLY_GOAL_DEFAULT = 5;

export const WEEKLY_GOAL_PRESETS: ReadonlyArray<{ value: number; label: string; description: string }> = [
  { value: 3, label: 'Steady', description: 'Three lessons a week. Easy to keep up next to a full workload.' },
  { value: 5, label: 'Committed', description: 'One lesson every working day.' },
  { value: 7, label: 'Daily', description: 'One lesson every day of the week.' },
  { value: 10, label: 'Intense', description: 'Ten lessons a week, for a sprint on one skill.' },
];

// ---------------------------------------------------------------------------
// Goals: what a new member wants from the next few months. A goal points at library categories and
// tracks (ids from content/tracks.json); ids the running library does not have are simply ignored.
// ---------------------------------------------------------------------------

export interface OnboardingGoal {
  id: string;
  label: string;
  description: string;
  /** category ids, most relevant first */
  categories: string[];
  /** track ids to start with, best first */
  tracks: string[];
}

export const ONBOARDING_GOALS: ReadonlyArray<OnboardingGoal> = [
  {
    id: 'first-customers',
    label: 'Win my first customers',
    description: 'Pick a market, shape an offer and make the first sales.',
    categories: ['offers-monetization', 'strategy-brand', 'acquisition'],
    tracks: ['market-selection', 'offers', 'lead-generation'],
  },
  {
    id: 'more-leads',
    label: 'Get more leads and traffic',
    description: 'Fill the top of the funnel with the right people, predictably.',
    categories: ['acquisition', 'content-audience'],
    tracks: ['lead-generation', 'paid-social', 'seo'],
  },
  {
    id: 'convert-more',
    label: 'Turn more attention into sales',
    description: 'Sharper copy, pages and funnels for the traffic I already have.',
    categories: ['copy-persuasion', 'conversion-sales'],
    tracks: ['copywriting', 'conversion-optimization', 'funnels'],
  },
  {
    id: 'build-audience',
    label: 'Build an audience with content',
    description: 'Publish with a plan and grow a following that trusts me.',
    categories: ['content-audience', 'copy-persuasion'],
    tracks: ['content-marketing', 'social-organic', 'short-form-video'],
  },
  {
    id: 'grow-revenue',
    label: 'Earn more from the customers I have',
    description: 'Pricing, retention and offers that raise lifetime value.',
    categories: ['retention-growth', 'offers-monetization'],
    tracks: ['retention-ltv', 'money-models', 'pricing'],
  },
  {
    id: 'sharpen-craft',
    label: 'Become a stronger marketer',
    description: 'Strategy and fundamentals for my job, my clients or my next role.',
    categories: ['strategy-brand', 'modern-edge', 'masters'],
    tracks: ['marketing-strategy', 'customer-research', 'marketer-career'],
  },
];

/** Room left for the member's own words when a goal is stored in `business.goals`. */
export const GOAL_NOTE_MAX = 480;

const GOAL_SEPARATOR = ': ';

/**
 * The text stored in `business.goals`: the chosen goal's label, the member's own words, or both
 * ("Win my first customers: ten paying clients by March").
 */
export function formatGoal(goalId: string | null, note: string): string {
  const goal = ONBOARDING_GOALS.find((candidate) => candidate.id === goalId);
  const words = note.trim();
  const text = goal ? (words ? `${goal.label}${GOAL_SEPARATOR}${words}` : goal.label) : words;
  return text.slice(0, BUSINESS_LIMITS.goals);
}

/** The reverse of formatGoal: which goal a stored text starts with, and the member's own words. */
export function parseGoal(text: string): { goalId: string | null; note: string } {
  const stored = text.trim();
  for (const goal of ONBOARDING_GOALS) {
    if (stored === goal.label) return { goalId: goal.id, note: '' };
    if (stored.startsWith(goal.label + GOAL_SEPARATOR)) {
      return { goalId: goal.id, note: stored.slice(goal.label.length + GOAL_SEPARATOR.length).trim() };
    }
  }
  return { goalId: null, note: stored };
}
