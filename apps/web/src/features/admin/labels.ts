import type { Role, Tier } from '@guild/shared';
import type { ReportAction, ReportTargetType } from '@guild/shared/admin';
import type { CodeStatus } from '@guild/shared/billing';
import type { Tone } from '@/ui';

export const ROLE_LABELS: Record<Role, string> = { member: 'Member', moderator: 'Moderator', admin: 'Admin' };
export const ROLE_TONES: Record<Role, Tone> = { member: 'neutral', moderator: 'info', admin: 'brand' };
export const TIER_TONES: Record<Tier, Tone> = { free: 'neutral', pro: 'gold', elite: 'gold' };

export const TARGET_LABELS: Record<ReportTargetType, string> = { post: 'Post', comment: 'Comment', user: 'Member' };

export const ACTION_LABELS: Record<ReportAction, string> = {
  none: 'No action was needed',
  content_removed: 'The content was removed',
  member_warned: 'The member was warned',
  member_suspended: 'The member was suspended',
};

export const CODE_STATUS_LABELS: Record<CodeStatus, string> = { active: 'Active', disabled: 'Disabled', expired: 'Expired', used_up: 'Used up' };
export const CODE_STATUS_TONES: Record<CodeStatus, Tone> = { active: 'success', disabled: 'neutral', expired: 'warning', used_up: 'neutral' };

export const REGISTRATION_LABELS = { open: 'Open to everyone', invite: 'Invite only', closed: 'Closed' } as const;

/** "activeSubscriptions" -> "Active subscriptions"; "joinedLast7Days" -> "Joined last 7 days". */
export function humanize(key: string): string {
  const words = key
    .replace(/[_.-]+/g, ' ')
    .replace(/([a-z])([A-Z0-9])/g, '$1 $2')
    .replace(/([0-9])([A-Za-z])/g, '$1 $2')
    .trim()
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
