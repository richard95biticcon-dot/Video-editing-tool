import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn.ts';
import { hashString, initialsOf } from './format.ts';

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';

const SIZES: Record<AvatarSize, string> = {
  xs: 'size-6 text-[0.625rem]',
  sm: 'size-8 text-xs',
  md: 'size-10 text-sm',
  lg: 'size-14 text-lg',
  xl: 'size-20 text-2xl',
  '2xl': 'size-28 text-4xl',
};

/**
 * Twelve hues spread around the wheel, each with a lightness at which white initials keep a contrast
 * ratio of at least 4.5:1 (greens, teals and yellows need to be darker than blues and reds).
 */
const PALETTE: ReadonlyArray<readonly [hue: number, lightness: number]> = [
  [248, 40],
  [14, 40],
  [158, 33],
  [32, 38],
  [322, 40],
  [192, 34],
  [268, 40],
  [4, 40],
  [138, 33],
  [212, 40],
  [292, 40],
  [48, 33],
];

/** The same seed always gets the same colour, on every device. */
export function avatarColor(seed: string): string {
  const [hue, lightness] = PALETTE[hashString(seed) % PALETTE.length] ?? [248, 40];
  return `hsl(${hue} 52% ${lightness}%)`;
}

export interface AvatarProps {
  /** Member name: used for the initials and the accessible name. */
  name: string;
  src?: string | null;
  /** Stable value for the fallback colour (user id or handle). Defaults to the name. */
  seed?: string;
  size?: AvatarSize;
  /** Rounded square instead of a circle (spaces, organisations). */
  square?: boolean;
  /** Decorative avatars next to a visible name should hide themselves from assistive technology. */
  decorative?: boolean;
  /** Small element pinned to the bottom-right corner (presence dot, level). */
  badge?: ReactNode;
  className?: string;
}

/** A member picture with an initials fallback whose colour is derived deterministically from the seed. */
export function Avatar({ name, src, seed, size = 'md', square = false, decorative = false, badge, className }: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(src) && failedSrc !== src;
  const shape = square ? 'rounded-lg' : 'rounded-full';

  return (
    <span
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : name}
      aria-hidden={decorative || undefined}
      className={cn('relative inline-grid shrink-0 place-items-center font-bold text-white select-none', shape, SIZES[size], className)}
      style={showImage ? undefined : { backgroundColor: avatarColor(seed ?? name) }}
    >
      {showImage && src ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(src)}
          className={cn('size-full bg-sunken object-cover', shape)}
        />
      ) : (
        <span aria-hidden="true" className="leading-none tracking-wide">
          {initialsOf(name)}
        </span>
      )}
      {badge ? <span className="absolute -right-0.5 -bottom-0.5">{badge}</span> : null}
    </span>
  );
}

export interface AvatarGroupProps {
  people: ReadonlyArray<{ id: string; name: string; avatarUrl?: string | null }>;
  /** How many faces to show before collapsing into "+N". */
  max?: number;
  size?: AvatarSize;
  className?: string;
}

/** Overlapping avatars for "who is in this": attendees, participants, people who reacted. */
export function AvatarGroup({ people, max = 4, size = 'sm', className }: AvatarGroupProps) {
  const shown = people.slice(0, max);
  const hidden = people.length - shown.length;
  const names = people.map((p) => p.name);
  return (
    <span role="img" aria-label={names.join(', ')} className={cn('inline-flex items-center', className)}>
      {shown.map((person) => (
        <Avatar
          key={person.id}
          name={person.name}
          src={person.avatarUrl}
          seed={person.id}
          size={size}
          decorative
          className="-ml-2 ring-2 ring-surface first:ml-0"
        />
      ))}
      {hidden > 0 ? (
        <span className={cn('-ml-2 inline-grid place-items-center rounded-full bg-sunken font-semibold text-muted ring-2 ring-surface', SIZES[size])} aria-hidden="true">
          +{hidden}
        </span>
      ) : null}
    </span>
  );
}
