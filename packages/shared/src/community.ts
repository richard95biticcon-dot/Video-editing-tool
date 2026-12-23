import { z } from 'zod';
import { HANDLE_RE, type PublicUser, ROLES, TIERS, type Tier } from './core.ts';

/**
 * Community contracts: spaces, posts, comments, reactions, follows, the member directory and profiles.
 *
 *   GET    /api/spaces                              -> Space[]
 *   GET    /api/spaces/:slug                        -> Space            (402 below the space's tier)
 *   POST   /api/spaces            CreateSpaceInput  -> Space            (admin)
 *   PATCH  /api/spaces/:slug      UpdateSpaceInput  -> Space            (admin)
 *
 *   GET    /api/posts             PostListQuery     -> Page<PostSummary>
 *   POST   /api/posts             CreatePostInput   -> Post
 *   GET    /api/posts/:id                           -> Post
 *   PATCH  /api/posts/:id         UpdatePostInput   -> Post             (author)
 *   DELETE /api/posts/:id                           -> { }              (author, or moderator and above)
 *   PUT    /api/posts/:id/moderation ModeratePostInput -> Post          (moderator and above)
 *   PUT    /api/posts/:id/reactions/:reaction       -> ReactionSummary
 *   DELETE /api/posts/:id/reactions/:reaction       -> ReactionSummary
 *
 *   GET    /api/posts/:id/comments CommentListQuery -> Page<Comment>    (top-level comments, each with its replies)
 *   POST   /api/posts/:id/comments CreateCommentInput -> Comment
 *   PATCH  /api/comments/:id      UpdateCommentInput -> Comment         (author)
 *   DELETE /api/comments/:id                        -> { }              (author, or moderator and above)
 *   PUT    /api/comments/:id/reactions/:reaction    -> ReactionSummary
 *   DELETE /api/comments/:id/reactions/:reaction    -> ReactionSummary
 *
 *   GET    /api/members           MemberListQuery   -> Page<MemberSummary>
 *   GET    /api/members/:handle                     -> MemberProfile
 *   GET    /api/members/:handle/followers           -> Page<MemberSummary>
 *   GET    /api/members/:handle/following           -> Page<MemberSummary>
 *   PUT    /api/members/:handle/follow              -> FollowState
 *   DELETE /api/members/:handle/follow              -> FollowState
 *
 *   GET    /api/search/community  CommunitySearchQuery -> SearchHit[]   (posts, members, spaces)
 *
 * Realtime hints (refetch, never the only copy): `community.post.created` { postId, spaceId, spaceSlug, authorId },
 * `community.comment.created` { postId, commentId, authorId }.
 *
 * Who may open a post: members at or above the tier of its space and, when the post discusses a lesson
 * (`PostSummary.lesson`), with access to that lesson. Everyone else never receives it in a list, a profile, a
 * search result, a mention or a realtime hint, and every route under /api/posts/:id and /api/comments/:id
 * answers 402 `upgrade_required` with the tier that opens it. Moderators and admins open everything.
 *
 * Domain events: `post.created`, `comment.created`, `reaction.added`, `user.followed`, and after a delete has
 * committed `post.deleted` and `comment.deleted` (one for every comment that went with a deleted post, too).
 */

// ---------------------------------------------------------------------------
// Limits — shared so forms can show counters that match the server
// ---------------------------------------------------------------------------

export const COMMUNITY_LIMITS = {
  postTitleMin: 3,
  postTitleMax: 140,
  postBodyMax: 10_000,
  commentBodyMax: 4_000,
  /** members notified by one post or comment; further @handles stay plain text */
  mentionsMax: 10,
  spaceNameMax: 48,
  spaceDescriptionMax: 240,
  searchQueryMax: 80,
} as const;

// ---------------------------------------------------------------------------
// Spaces
// ---------------------------------------------------------------------------

/** Icon names a space can use. The web app maps each one to an icon; unknown names fall back to the first. */
export const SPACE_ICONS = [
  'messages',
  'hand',
  'trophy',
  'help',
  'search-check',
  'tag',
  'magnet',
  'pen',
  'megaphone',
  'share',
  'handshake',
  'briefcase',
  'gem',
  'crown',
  'lightbulb',
  'rocket',
  'chart',
  'target',
] as const;
export type SpaceIcon = (typeof SPACE_ICONS)[number];

export const SPACE_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export interface Space {
  id: string;
  slug: string;
  name: string;
  description: string;
  icon: SpaceIcon;
  /** the lowest tier that may read and write here */
  minTier: Tier;
  /** posts by active members (a suspended member's posts are hidden, so they are not counted) */
  postCount: number;
  /** true when the viewer's plan does not include this space */
  locked: boolean;
}

/** The part of a space that travels with every post. */
export interface SpaceRef {
  id: string;
  slug: string;
  name: string;
  icon: SpaceIcon;
  minTier: Tier;
}

const SpaceNameSchema = z
  .string()
  .trim()
  .min(2, 'Give the space a name')
  .max(COMMUNITY_LIMITS.spaceNameMax, `Use ${COMMUNITY_LIMITS.spaceNameMax} characters or fewer`);
const SpaceDescriptionSchema = z
  .string()
  .trim()
  .max(COMMUNITY_LIMITS.spaceDescriptionMax, `Use ${COMMUNITY_LIMITS.spaceDescriptionMax} characters or fewer`);

export const CreateSpaceSchema = z.object({
  name: SpaceNameSchema,
  slug: z.string().trim().toLowerCase().min(2, 'Use at least 2 characters').max(40).regex(SPACE_SLUG_RE, 'Use lowercase letters, numbers and dashes').optional(),
  description: SpaceDescriptionSchema.default(''),
  icon: z.enum(SPACE_ICONS).default('messages'),
  minTier: z.enum(TIERS).default('free'),
});
export type CreateSpaceInput = z.input<typeof CreateSpaceSchema>;

export const UpdateSpaceSchema = z.object({
  name: SpaceNameSchema.optional(),
  description: SpaceDescriptionSchema.optional(),
  icon: z.enum(SPACE_ICONS).optional(),
  minTier: z.enum(TIERS).optional(),
});
export type UpdateSpaceInput = z.input<typeof UpdateSpaceSchema>;

// ---------------------------------------------------------------------------
// Reactions
// ---------------------------------------------------------------------------

export const REACTIONS = ['like', 'insightful', 'celebrate', 'love'] as const;
export type Reaction = (typeof REACTIONS)[number];

export const REACTION_LABELS: Record<Reaction, string> = {
  like: 'Like',
  insightful: 'Insightful',
  celebrate: 'Celebrate',
  love: 'Love',
};

export interface ReactionSummary {
  counts: Record<Reaction, number>;
  total: number;
  /** the reactions the viewer has added */
  mine: Reaction[];
}

export const ReactionParamSchema = z.object({
  id: z.string().min(1).max(64),
  reaction: z.enum(REACTIONS, 'That reaction is not available'),
});

export const emptyReactions = (): ReactionSummary => ({
  counts: { like: 0, insightful: 0, celebrate: 0, love: 0 },
  total: 0,
  mine: [],
});

/** The summary after the viewer adds or removes one reaction; used for optimistic updates. */
export function toggleReaction(summary: ReactionSummary, reaction: Reaction, on: boolean): ReactionSummary {
  const had = summary.mine.includes(reaction);
  if (had === on) return summary;
  const delta = on ? 1 : -1;
  return {
    counts: { ...summary.counts, [reaction]: Math.max(0, summary.counts[reaction] + delta) },
    total: Math.max(0, summary.total + delta),
    mine: on ? [...summary.mine, reaction] : summary.mine.filter((item) => item !== reaction),
  };
}

// ---------------------------------------------------------------------------
// Posts
// ---------------------------------------------------------------------------

export const POST_KINDS = ['discussion', 'question', 'win', 'teardown'] as const;
export type PostKind = (typeof POST_KINDS)[number];

export const POST_KIND_LABELS: Record<PostKind, string> = {
  discussion: 'Discussion',
  question: 'Question',
  win: 'Win',
  teardown: 'Teardown',
};

/** The lesson a post discusses. `title` is null when the lesson is no longer in the library. */
export interface PostLessonRef {
  id: string;
  trackId: string;
  slug: string;
  title: string | null;
}

export interface PostViewer {
  /** the author may edit */
  canEdit: boolean;
  /** the author, or a moderator and above */
  canDelete: boolean;
  /** pin and lock: moderators and above */
  canModerate: boolean;
  /** false when the post is locked */
  canComment: boolean;
}

/** A post as it appears in a feed: everything except the full body. */
export interface PostSummary {
  id: string;
  space: SpaceRef;
  author: PublicUser;
  title: string;
  /** plain text, at most 280 characters */
  excerpt: string;
  kind: PostKind;
  lesson: PostLessonRef | null;
  pinned: boolean;
  locked: boolean;
  edited: boolean;
  editedAt: string | null;
  /** the comments the viewer can read: those of suspended members are counted for staff only */
  commentCount: number;
  /** reactions of active members */
  reactions: ReactionSummary;
  createdAt: string;
  lastActivityAt: string;
  viewer: PostViewer;
}

export interface Post extends PostSummary {
  /** Markdown */
  body: string;
  /** handles mentioned in the body that belong to members; render these as profile links */
  mentions: string[];
}

const PostTitleSchema = z
  .string()
  .trim()
  .min(COMMUNITY_LIMITS.postTitleMin, 'Give your post a title of at least 3 characters')
  .max(COMMUNITY_LIMITS.postTitleMax, `Keep the title to ${COMMUNITY_LIMITS.postTitleMax} characters or fewer`);
const PostBodySchema = z
  .string()
  .trim()
  .min(1, 'Write something before you post')
  .max(COMMUNITY_LIMITS.postBodyMax, `Keep the post to ${COMMUNITY_LIMITS.postBodyMax.toLocaleString('en-US')} characters or fewer`);
const LessonIdSchema = z
  .string()
  .trim()
  .min(3)
  .max(200)
  .regex(/^[a-z0-9-]+\/[a-z0-9-]+$/, 'That is not a lesson id');

export const CreatePostSchema = z.object({
  /** slug of the space; lesson discussions may omit it and land in the default discussion space */
  space: z.string().trim().toLowerCase().max(40).optional(),
  title: PostTitleSchema,
  body: PostBodySchema,
  kind: z.enum(POST_KINDS).default('discussion'),
  lessonId: LessonIdSchema.optional(),
});
export type CreatePostInput = z.input<typeof CreatePostSchema>;

export const UpdatePostSchema = z
  .object({
    title: PostTitleSchema.optional(),
    body: PostBodySchema.optional(),
    kind: z.enum(POST_KINDS).optional(),
  })
  .refine((value) => value.title !== undefined || value.body !== undefined || value.kind !== undefined, 'Nothing to change');
export type UpdatePostInput = z.input<typeof UpdatePostSchema>;

export const ModeratePostSchema = z
  .object({
    pinned: z.boolean().optional(),
    locked: z.boolean().optional(),
  })
  .refine((value) => value.pinned !== undefined || value.locked !== undefined, 'Nothing to change');
export type ModeratePostInput = z.input<typeof ModeratePostSchema>;

export const FEEDS = ['everyone', 'following'] as const;
export type Feed = (typeof FEEDS)[number];
export const POST_SORTS = ['latest', 'top'] as const;
export type PostSort = (typeof POST_SORTS)[number];
export const TOP_PERIODS = ['week', 'month', 'all'] as const;
export type TopPeriod = (typeof TOP_PERIODS)[number];

/** Filters of GET /api/posts. They combine: `space` + `feed=following` is "people I follow, in this space". */
export const PostListQuerySchema = z.object({
  feed: z.enum(FEEDS).default('everyone'),
  /** slug of one space */
  space: z.string().trim().toLowerCase().max(40).optional(),
  sort: z.enum(POST_SORTS).default('latest'),
  /** how far back "top" looks */
  period: z.enum(TOP_PERIODS).default('month'),
  kind: z.enum(POST_KINDS).optional(),
  /** posts that discuss one lesson ("<track>/<slug>") */
  lessonId: LessonIdSchema.optional(),
  /** handle of the author */
  author: z.string().trim().toLowerCase().regex(HANDLE_RE, 'That is not a member handle').optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().max(500).optional(),
});
export type PostListQuery = z.input<typeof PostListQuerySchema>;

// ---------------------------------------------------------------------------
// Comments
// ---------------------------------------------------------------------------

export interface CommentViewer {
  canEdit: boolean;
  canDelete: boolean;
}

export interface Comment {
  id: string;
  postId: string;
  /** the top-level comment this one replies to; null for a top-level comment */
  parentId: string | null;
  /** null once the comment was deleted but kept as a placeholder because it has replies */
  author: PublicUser | null;
  /** Markdown; empty for a deleted placeholder */
  body: string;
  deleted: boolean;
  edited: boolean;
  editedAt: string | null;
  mentions: string[];
  reactions: ReactionSummary;
  createdAt: string;
  viewer: CommentViewer;
  /** replies, oldest first; always empty on a reply (threads are one level deep) */
  replies: Comment[];
}

const CommentBodySchema = z
  .string()
  .trim()
  .min(1, 'Write a comment first')
  .max(COMMUNITY_LIMITS.commentBodyMax, `Keep the comment to ${COMMUNITY_LIMITS.commentBodyMax.toLocaleString('en-US')} characters or fewer`);

export const CreateCommentSchema = z.object({
  body: CommentBodySchema,
  /** reply to this comment; a reply to a reply is attached to the same top-level comment */
  parentId: z.string().min(1).max(64).optional(),
});
export type CreateCommentInput = z.input<typeof CreateCommentSchema>;

export const UpdateCommentSchema = z.object({ body: CommentBodySchema });
export type UpdateCommentInput = z.input<typeof UpdateCommentSchema>;

export const CommentListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(30),
  cursor: z.string().max(500).optional(),
});
export type CommentListQuery = z.input<typeof CommentListQuerySchema>;

// ---------------------------------------------------------------------------
// Members: directory, profiles, follows
// ---------------------------------------------------------------------------

export interface MemberSummary extends PublicUser {
  /** the viewer follows this member */
  isFollowing: boolean;
  /** this member follows the viewer */
  followsYou: boolean;
  followerCount: number;
  postCount: number;
}

export interface MemberCounts {
  posts: number;
  comments: number;
  followers: number;
  following: number;
}

export interface MemberProfile {
  user: PublicUser;
  counts: MemberCounts;
  isMe: boolean;
  isFollowing: boolean;
  followsYou: boolean;
  /** the member's latest posts in spaces the viewer can read */
  recentPosts: PostSummary[];
}

export interface FollowState {
  following: boolean;
  followerCount: number;
}

export const MEMBER_SORTS = ['newest', 'active', 'level', 'name'] as const;
export type MemberSort = (typeof MEMBER_SORTS)[number];
export const MEMBER_SCOPES = ['all', 'following', 'followers'] as const;
export type MemberScope = (typeof MEMBER_SCOPES)[number];

export const MemberListQuerySchema = z.object({
  /** matches name, handle and headline */
  q: z.string().trim().max(COMMUNITY_LIMITS.searchQueryMax).optional(),
  tier: z.enum(TIERS).optional(),
  role: z.enum(ROLES).optional(),
  /** everyone, the members the viewer follows, or the viewer's followers */
  scope: z.enum(MEMBER_SCOPES).default('all'),
  sort: z.enum(MEMBER_SORTS).default('newest'),
  limit: z.coerce.number().int().min(1).max(100).default(24),
  cursor: z.string().max(500).optional(),
});
export type MemberListQuery = z.input<typeof MemberListQuerySchema>;

export const HandleParamSchema = z.object({
  handle: z.string().trim().toLowerCase().regex(HANDLE_RE, 'That is not a member handle'),
});

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

/**
 * Posts match when they contain every word; the last word also matches as the start of a longer one once it has
 * three characters ("pri" finds "pricing", "pr" only the word "pr").
 */
export const CommunitySearchQuerySchema = z.object({
  q: z.string().trim().max(COMMUNITY_LIMITS.searchQueryMax).default(''),
  /** most hits of each kind */
  limit: z.coerce.number().int().min(1).max(20).default(6),
});
export type CommunitySearchQuery = z.input<typeof CommunitySearchQuerySchema>;

// ---------------------------------------------------------------------------
// Mentions
// ---------------------------------------------------------------------------

/**
 * `@handle` at the start of the text or after a character that cannot be part of a handle, an email address or a
 * URL. A handle that already is the text of a Markdown link (`[@ada](...)`) is left alone.
 */
const MENTION_RE = /(^|[^a-z0-9_@./\\[-])@([a-z0-9_]{3,24})(?![a-z0-9_])/gi;

/** Splits Markdown into prose and code (fenced blocks and inline spans), so mentions inside code are left alone. */
function splitCode(markdown: string): { text: string; code: boolean }[] {
  const parts: { text: string; code: boolean }[] = [];
  const pattern = /(^|\n)(```|~~~)[^\n]*\n[\s\S]*?(?:\n\2[^\n]*(?=\n|$)|$)|`[^`\n]+`/g;
  let last = 0;
  for (const match of markdown.matchAll(pattern)) {
    if (match.index > last) parts.push({ text: markdown.slice(last, match.index), code: false });
    parts.push({ text: match[0], code: true });
    last = match.index + match[0].length;
  }
  if (last < markdown.length) parts.push({ text: markdown.slice(last), code: false });
  return parts;
}

/** The distinct handles mentioned in a piece of Markdown, lowercase, in order of appearance. Code is ignored. */
export function extractMentions(markdown: string): string[] {
  const found = new Set<string>();
  for (const part of splitCode(markdown)) {
    if (part.code) continue;
    for (const match of part.text.matchAll(MENTION_RE)) {
      const handle = match[2];
      if (handle) found.add(handle.toLowerCase());
    }
  }
  return [...found];
}

/** Turns `@handle` into a Markdown link to the member's profile, for the handles that belong to members. */
export function linkMentions(markdown: string, handles: readonly string[]): string {
  if (handles.length === 0) return markdown;
  const known = new Set(handles.map((handle) => handle.toLowerCase()));
  return splitCode(markdown)
    .map((part) =>
      part.code
        ? part.text
        : part.text.replace(MENTION_RE, (whole: string, before: string, handle: string) => {
            const lower = handle.toLowerCase();
            return known.has(lower) ? `${before}[@${lower}](/u/${lower})` : whole;
          }),
    )
    .join('');
}
