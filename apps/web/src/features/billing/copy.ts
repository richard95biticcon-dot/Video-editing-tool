import { BRAND, planFor, type Tier } from '@guild/shared';
import type { Membership } from '@guild/shared/billing';
import { formatDate } from '@/ui';

/** "Monthly" / "Yearly", as shown next to prices and on the billing page. */
export const INTERVAL_LABELS = { month: 'Monthly', year: 'Yearly' } as const;

export const planName = (tier: Tier): string => planFor(tier).name;

/** One or two plain sentences saying why the member has the plan they have, and what happens next. */
export function describeMembership(membership: Membership): string {
  const plan = planName(membership.tier);
  const after = membership.tierAfterEnd ? planName(membership.tierAfterEnd) : null;
  const ending = membership.endsAt && after ? ` It ends on ${formatDate(membership.endsAt, 'long')}; after that you are on ${after}.` : '';

  switch (membership.source) {
    case 'free':
      return `You are on the free plan: the first module of every track, the community, and ${planFor('free').monthlyAiCredits} AI coach credits every month.`;
    case 'subscription': {
      const subscription = membership.subscription;
      const billed = subscription ? `, billed ${subscription.interval === 'year' ? 'yearly' : 'monthly'}` : '';
      if (membership.endsAt) {
        return `${plan}${billed}. You cancelled, so it will not renew: you keep ${plan} until ${formatDate(membership.endsAt, 'long')}${after ? `, then move to ${after}` : ''}.`;
      }
      if (membership.renewsAt) return `${plan}${billed}. It renews on ${formatDate(membership.renewsAt, 'long')}.`;
      return `${plan}${billed}.`;
    }
    case 'grant':
      return `The ${BRAND.name} team gave you ${plan}.${ending || ' It has no end date.'}`;
    case 'code':
      return `You unlocked ${plan} with a code.${ending || ' It has no end date.'}`;
    case 'included':
      return `${plan} is included with your account.`;
  }
}
