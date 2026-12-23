import { useMemo } from 'react';
import { roleAtLeast } from '@guild/shared';
import { useAuth } from '@/lib/auth.tsx';
import * as admin from '@/features/admin/index.tsx';
import * as ai from '@/features/ai/index.tsx';
import * as billing from '@/features/billing/index.tsx';
import * as community from '@/features/community/index.tsx';
import * as gamification from '@/features/gamification/index.tsx';
import * as learning from '@/features/learning/index.tsx';
import * as messaging from '@/features/messaging/index.tsx';
import * as onboarding from '@/features/onboarding/index.tsx';
import { NAV_GROUPS, type FeatureModule, type FeatureRoute, type NavGroupId, type NavItem } from './feature.tsx';

/** Every feature, in the order their nav items appear when `order` ties. */
export const features: ReadonlyArray<FeatureModule> = [onboarding, learning, community, messaging, gamification, ai, billing, admin];

export const featureRoutes: FeatureRoute[] = features.flatMap((feature) => feature.routes);
export const featurePublicRoutes: FeatureRoute[] = features.flatMap((feature) => feature.publicRoutes ?? []);

const allNav: NavItem[] = features
  .flatMap((feature) => feature.nav ?? [])
  .map((item, index) => ({ item, index }))
  .sort((a, b) => (a.item.order ?? 100) - (b.item.order ?? 100) || a.index - b.index)
  .map(({ item }) => item);

export interface NavSection {
  id: NavGroupId;
  label: string;
  items: NavItem[];
}

/** Nav items the signed-in member may see, grouped into sections (empty sections are dropped). */
export function useNavSections(): NavSection[] {
  const { user } = useAuth();
  const role = user?.role ?? 'member';
  return useMemo(
    () =>
      NAV_GROUPS.map((group) => ({
        id: group.id,
        label: group.label,
        items: allNav.filter((item) => item.group === group.id && (!item.minRole || roleAtLeast(role, item.minRole))),
      })).filter((section) => section.items.length > 0),
    [role],
  );
}

/** The visible items of one group, e.g. useNavItems('settings') for the settings tabs. */
export function useNavItems(group: NavGroupId): NavItem[] {
  const sections = useNavSections();
  return useMemo(() => sections.find((section) => section.id === group)?.items ?? [], [sections, group]);
}
