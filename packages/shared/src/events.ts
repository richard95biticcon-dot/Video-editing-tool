import type { Tier } from './core.ts';

/**
 * Domain events published on the server's in-process event bus.
 *
 * Modules never import each other. A module announces what happened by emitting one of
 * these events; any other module may subscribe. For example the learning module emits
 * `lesson.completed`; gamification awards XP for it and messaging raises a notification.
 */
export interface DomainEvents {
  'user.registered': { userId: string };
  'user.onboarded': { userId: string };
  /** a member closed their account; the core has already anonymised the user row and revoked their sessions */
  'user.deleted': { userId: string };

  /** emitted by community after the delete commits, so reports and notifications can let go of the item */
  'post.deleted': { postId: string; authorId: string; deletedBy: string };
  'comment.deleted': { commentId: string; postId: string; authorId: string; deletedBy: string };

  'lesson.completed': { userId: string; lessonId: string; trackId: string; firstTime: boolean };
  'quiz.passed': { userId: string; lessonId: string; trackId: string; score: number; total: number; firstTime: boolean };
  'track.completed': { userId: string; trackId: string };

  'post.created': { userId: string; postId: string; spaceId: string; lessonId: string | null; mentionedUserIds: string[] };
  'comment.created': {
    userId: string;
    commentId: string;
    postId: string;
    postAuthorId: string;
    parentCommentAuthorId: string | null;
    mentionedUserIds: string[];
  };
  'reaction.added': { userId: string; targetType: 'post' | 'comment'; targetId: string; targetAuthorId: string; postId: string };
  'user.followed': { followerId: string; followeeId: string };

  'message.sent': { senderId: string; conversationId: string; messageId: string; recipientIds: string[]; preview: string };
  'event.rsvp': { userId: string; eventId: string };
  /** an admin broadcast that should reach every member at or above `minTier` */
  'announcement.created': { title: string; body: string; link: string | null; minTier: Tier };

  'ai.used': { userId: string; feature: string; model: string; inputTokens: number; outputTokens: number; credits: number };
  'tier.changed': { userId: string; from: Tier; to: Tier; source: string };
  /**
   * A member's AI credit balance was changed by something other than the AI module: a plan change that set the
   * new allowance together with the tier, or an admin correcting a balance. Emit it after the write; the AI
   * module records it in the member's credit ledger so the history has no gaps. `delta` is the change (never 0),
   * `balance` the balance after it, `note` one plain sentence the member will read.
   */
  'credits.adjusted': { userId: string; delta: number; balance: number; reason: 'plan_change' | 'admin'; note: string };

  /**
   * Something a staff member did that belongs in the audit log. Any module may emit it (after its own write
   * is committed); the admin module records it. `action` is namespaced by the emitter: "billing.code_created".
   * `summary` is one plain sentence without secrets; `actorId` is null for an action the system took itself.
   */
  'admin.action': {
    actorId: string | null;
    action: string;
    targetType: string | null;
    targetId: string | null;
    summary: string;
  };

  'xp.awarded': { userId: string; amount: number; reason: string; newXp: number; newLevel: number; leveledUp: boolean };
  'badge.earned': { userId: string; badgeId: string; badgeName: string };
  'streak.updated': { userId: string; streak: number };
}

export type DomainEventName = keyof DomainEvents;
