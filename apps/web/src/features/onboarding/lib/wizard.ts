import { TIERS, type Tier } from '@guild/shared';
import { storage } from '@/lib/storage.ts';

/** The welcome wizard's steps, in order. */
export const WIZARD_STEPS = [
  { id: 'goal', label: 'Goal' },
  { id: 'interests', label: 'Interests' },
  { id: 'business', label: 'Business' },
  { id: 'pace', label: 'Pace' },
  { id: 'plan', label: 'Your plan' },
] as const;

export type WizardStepId = (typeof WIZARD_STEPS)[number]['id'];

export const LAST_STEP = WIZARD_STEPS.length - 1;

/** Where a member left the wizard, per account, so closing the tab never loses their place. */
export const wizardStepKey = (userId: string): string => `onboarding.step.${userId}`;

export function clampStep(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) ? Math.min(LAST_STEP, Math.max(0, value)) : 0;
}

/**
 * The paid plan a visitor chose on the public pricing before they had an account.
 * The wizard's last step offers to continue to it; it is forgotten once onboarding ends.
 */
const PLAN_INTENT_KEY = 'onboarding.planIntent';

export function rememberPlanIntent(tier: Tier): void {
  if (tier === 'free') storage.remove(PLAN_INTENT_KEY);
  else storage.set(PLAN_INTENT_KEY, tier);
}

export function readPlanIntent(): Tier | null {
  const value = storage.get<unknown>(PLAN_INTENT_KEY, null);
  return typeof value === 'string' && (TIERS as ReadonlyArray<string>).includes(value) && value !== 'free' ? (value as Tier) : null;
}

export function forgetPlanIntent(): void {
  storage.remove(PLAN_INTENT_KEY);
}
