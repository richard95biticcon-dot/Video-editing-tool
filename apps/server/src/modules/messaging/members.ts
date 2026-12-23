import type { PublicUser } from '@guild/shared';
import type { MessagingMember } from '@guild/shared/messaging';
import type { Db, User } from '../../core/index.ts';

/** The public fields the messaging screens show about a member. */
export function toMember(user: User | PublicUser): MessagingMember {
  return {
    id: user.id,
    handle: user.handle,
    name: user.name,
    headline: user.headline,
    avatarUrl: user.avatarUrl,
    role: user.role,
    tier: user.tier,
  };
}

/** Stands in for an account that no longer exists, so old rows still render. */
export function formerMember(id: string): MessagingMember {
  return { id, handle: '', name: 'Former member', headline: '', avatarUrl: null, role: 'member', tier: 'free' };
}

/** True when `blockerId` has blocked `blockedId`. */
export function hasBlocked(db: Db, blockerId: string, blockedId: string): boolean {
  return db.get('SELECT 1 AS hit FROM messaging_blocks WHERE blocker_id = ? AND blocked_id = ?', blockerId, blockedId) !== undefined;
}

/** Escapes the wildcards of a LIKE pattern (use with `ESCAPE '\'`). */
export const escapeLike = (value: string): string => value.replace(/[\\%_]/g, (char) => `\\${char}`);

export const countOf = (db: Db, sql: string, ...params: (string | number | null)[]): number => db.get<{ n: number }>(sql, ...params)?.n ?? 0;
