import {
  BriefcaseBusiness,
  ChartLine,
  CircleHelp,
  Crown,
  Gem,
  Hand,
  Handshake,
  Lightbulb,
  Magnet,
  Megaphone,
  MessagesSquare,
  PenLine,
  Rocket,
  SearchCheck,
  Share2,
  Tag as TagIcon,
  Target,
  Trophy,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { planFor, type PublicUser, type Role, type Tier } from '@guild/shared';
import { POST_KIND_LABELS, type PostKind, type SpaceIcon } from '@guild/shared/community';
import { cn } from '@/lib/cn.ts';
import { Avatar, Badge, type AvatarSize, type Tone } from '@/ui';

/** Small presentational pieces shared by the community screens. */

const SPACE_ICONS: Record<SpaceIcon, LucideIcon> = {
  messages: MessagesSquare,
  hand: Hand,
  trophy: Trophy,
  help: CircleHelp,
  'search-check': SearchCheck,
  tag: TagIcon,
  magnet: Magnet,
  pen: PenLine,
  megaphone: Megaphone,
  share: Share2,
  handshake: Handshake,
  briefcase: BriefcaseBusiness,
  gem: Gem,
  crown: Crown,
  lightbulb: Lightbulb,
  rocket: Rocket,
  chart: ChartLine,
  target: Target,
};

export const spaceIconOf = (icon: SpaceIcon): LucideIcon => SPACE_ICONS[icon] ?? MessagesSquare;

/** The icon of a space on a tinted tile. Decorative: the space's name is always next to it. */
export function SpaceGlyph({ icon, size = 'md', className }: { icon: SpaceIcon; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const Icon = spaceIconOf(icon);
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid shrink-0 place-items-center bg-brand-soft text-brand-text',
        size === 'sm' && 'size-7 rounded-md [&>svg]:size-4',
        size === 'md' && 'size-9 rounded-lg [&>svg]:size-[1.125rem]',
        size === 'lg' && 'size-12 rounded-xl [&>svg]:size-6',
        className,
      )}
    >
      <Icon strokeWidth={1.9} />
    </span>
  );
}

/** The paid plan of a member or a space. Renders nothing for the free tier. */
export function TierBadge({ tier, size = 'sm' }: { tier: Tier; size?: 'sm' | 'md' }) {
  if (tier === 'free') return null;
  return (
    <Badge tone="gold" variant={tier === 'elite' ? 'solid' : 'soft'} size={size} icon={tier === 'elite' ? Crown : Gem}>
      {planFor(tier).name}
    </Badge>
  );
}

const ROLE_LABELS: Record<Exclude<Role, 'member'>, string> = { moderator: 'Moderator', admin: 'Admin' };

/** Marks staff, so members know who speaks for the community. Renders nothing for ordinary members. */
export function RoleBadge({ role, size = 'sm' }: { role: Role; size?: 'sm' | 'md' }) {
  if (role === 'member') return null;
  return (
    <Badge tone="info" size={size}>
      {ROLE_LABELS[role]}
    </Badge>
  );
}

const KIND_STYLES: Record<PostKind, { tone: Tone; icon: LucideIcon }> = {
  discussion: { tone: 'neutral', icon: MessagesSquare },
  question: { tone: 'info', icon: CircleHelp },
  win: { tone: 'success', icon: Trophy },
  teardown: { tone: 'accent', icon: SearchCheck },
};

/** The kind of a post. Plain discussions are the default and carry no badge. */
export function KindBadge({ kind }: { kind: PostKind }) {
  if (kind === 'discussion') return null;
  const style = KIND_STYLES[kind];
  return (
    <Badge tone={style.tone} size="sm" icon={style.icon}>
      {POST_KIND_LABELS[kind]}
    </Badge>
  );
}

/** A member's avatar that links to their profile. The link is named after the member. */
export function AuthorAvatar({ author, size = 'md', className }: { author: PublicUser; size?: AvatarSize; className?: string }) {
  return (
    <Link to={`/u/${author.handle}`} aria-label={`${author.name}'s profile`} className={cn('touch-target shrink-0 rounded-full', className)}>
      <Avatar name={author.name} src={author.avatarUrl} seed={author.id} size={size} decorative />
    </Link>
  );
}

/** A member's name as a profile link, with their staff and plan badges. */
export function AuthorName({ author, className }: { author: PublicUser; className?: string }) {
  return (
    <span className={cn('inline-flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5', className)}>
      <Link to={`/u/${author.handle}`} className="truncate text-sm font-semibold text-fg hover:underline">
        {author.name}
      </Link>
      <RoleBadge role={author.role} />
      <TierBadge tier={author.tier} />
    </span>
  );
}
