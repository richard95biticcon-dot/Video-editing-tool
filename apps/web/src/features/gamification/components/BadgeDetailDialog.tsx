import { BADGE_CATEGORIES, type BadgeDefinition } from '@guild/shared/gamification';
import { Badge, Button, Dialog, ProgressBar, formatDate, formatNumber } from '@/ui';
import { BadgeMedal, TIER_LABELS } from './BadgeMedal.tsx';

/** What the dialog can show: any badge, optionally with when it was earned and how far along the member is. */
export interface BadgeDetail extends BadgeDefinition {
  earnedAt?: string | null;
  progress?: { current: number; target: number };
}

const TIER_TONES = { bronze: 'accent', silver: 'neutral', gold: 'gold' } as const;

export interface BadgeDetailDialogProps {
  /** The badge to show; null keeps the dialog closed. */
  badge: BadgeDetail | null;
  onClose: () => void;
  /** Whose badge it is, for the wording: "You earned…" or "Earned…". */
  own?: boolean;
}

/** Everything about one badge: what it is for, how it is earned, and the member's progress towards it. */
export function BadgeDetailDialog({ badge, onClose, own = true }: BadgeDetailDialogProps) {
  if (!badge) return null;
  const earned = typeof badge.earnedAt === 'string';
  const category = BADGE_CATEGORIES.find((item) => item.id === badge.category);
  return (
    <Dialog
      open
      onClose={onClose}
      title={badge.name}
      size="sm"
      footer={
        <Button variant="secondary" onClick={onClose} data-autofocus="">
          Close
        </Button>
      }
    >
      <div className="flex flex-col items-center gap-4 text-center">
        <BadgeMedal badge={badge} earned={earned} size="lg" />
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Badge tone={TIER_TONES[badge.tier]}>{TIER_LABELS[badge.tier]}</Badge>
          {category ? <Badge tone="neutral" variant="outline">{category.title}</Badge> : null}
        </div>
        <p className="text-body text-fg">{earned ? badge.description : badge.criteria}</p>
        {earned && badge.earnedAt ? (
          <p className="text-caption text-muted">
            {own ? 'You earned this on' : 'Earned on'} {formatDate(badge.earnedAt, 'long')}.
          </p>
        ) : null}
        {!earned && badge.progress ? (
          <ProgressBar
            className="text-left"
            label="Progress"
            value={badge.progress.current}
            max={badge.progress.target}
            valueText={`${formatNumber(badge.progress.current)} of ${formatNumber(badge.progress.target)}`}
          />
        ) : null}
      </div>
    </Dialog>
  );
}
