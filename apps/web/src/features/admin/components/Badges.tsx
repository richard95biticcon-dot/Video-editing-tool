import { planFor, type Role, type Tier } from '@guild/shared';
import type { MemberStatus } from '@guild/shared/admin';
import { Badge } from '@/ui';
import { ROLE_LABELS, ROLE_TONES, TIER_TONES } from '../labels.ts';

export function TierBadge({ tier }: { tier: Tier }) {
  return <Badge tone={TIER_TONES[tier]} variant={tier === 'elite' ? 'solid' : 'soft'}>{planFor(tier).name}</Badge>;
}

export function RoleBadge({ role }: { role: Role }) {
  return <Badge tone={ROLE_TONES[role]}>{ROLE_LABELS[role]}</Badge>;
}

const STATUS_LABELS: Record<MemberStatus, string> = { active: 'Active', suspended: 'Suspended', deleted: 'Closed' };
const STATUS_TONES = { active: 'success', suspended: 'danger', deleted: 'neutral' } as const;

export function StatusBadge({ status }: { status: MemberStatus }) {
  return (
    <Badge tone={STATUS_TONES[status]} dot>
      {STATUS_LABELS[status]}
    </Badge>
  );
}
