import {
  type Page,
  type PublicUser,
  type SearchHit,
  TIERS,
  type Tier,
  canAccessLesson,
  planFor,
  requiredTierForLesson,
  roleAtLeast,
  tierAtLeast,
} from '@guild/shared';
import {
  COMMUNITY_LIMITS,
  type Comment,
  type FollowState,
  type MemberProfile,
  type MemberSummary,
  type Post,
  type PostKind,
  type PostLessonRef,
  type PostSummary,
  REACTIONS,
  type Reaction,
  type ReactionSummary,
  SPACE_ICONS,
  type Space,
  type SpaceIcon,
  type SpaceRef,
  emptyReactions,
  extractMentions,
} from '@guild/shared/community';
import { z } from 'zod';
import { AppError, type Ctx, type SqlParam, type User, decodeCursor, isoFromNow, newId, nowIso, toPage } from '../../core/index.ts';
import { excerptOf, ftsQuery, likePattern, placeholders, slugify } from './text.ts';

// ---------------------------------------------------------------------------
// Rows
// ---------------------------------------------------------------------------

interface SpaceRow {
  id: string;
  slug: string;
  name: string;
  description: string;
  icon: string;
  min_tier: Tier;
  position: number;
}

interface PostRow {
  id: string;
  space_id: string;
  user_id: string;
  title: string;
  /** empty in list queries, which only need the excerpt */
  body: string;
  excerpt: string;
  kind: PostKind;
  lesson_id: string | null;
  pinned: number;
  locked: number;
  edited_at: string | null;
  comment_count: number;
  score: number;
  mentions: string;
  last_activity_at: string;
  created_at: string;
  space_slug: string;
  space_name: string;
  space_icon: string;
  space_min_tier: Tier;
  author_status: string;
}

interface CommentRow {
  id: string;
  post_id: string;
  user_id: string;
  parent_id: string | null;
  body: string;
  mentions: string;
  edited_at: string | null;
  deleted_at: string | null;
  created_at: string;
}

const SPACE_COLUMNS = 'id, slug, name, description, icon, min_tier, position';

const postSelect = (withBody: boolean): string => `
  SELECT p.id, p.space_id, p.user_id, p.title, ${withBody ? 'p.body' : "'' AS body"}, p.excerpt, p.kind, p.lesson_id, p.pinned, p.locked,
         p.edited_at, p.comment_count, p.score, p.mentions, p.last_activity_at, p.created_at,
         s.slug AS space_slug, s.name AS space_name, s.icon AS space_icon, s.min_tier AS space_min_tier,
         u.status AS author_status
    FROM community_posts p
    JOIN community_spaces s ON s.id = p.space_id
    JOIN users u ON u.id = p.user_id`;

const COMMENT_COLUMNS = 'id, post_id, user_id, parent_id, body, mentions, edited_at, deleted_at, created_at';

const KeysetCursor = z.object({ k: z.union([z.number(), z.string()]).nullable(), id: z.string() });
const IdCursor = z.object({ id: z.string() });

const DAY_MS = 24 * 60 * 60 * 1000;
/** how many @handles of one text are resolved to members (and rendered as links) */
const MAX_LINKED_MENTIONS = 30;
const RECENT_POSTS_ON_PROFILE = 5;

// ---------------------------------------------------------------------------
// Inputs (the validated output of the schemas in @guild/shared/community)
// ---------------------------------------------------------------------------

export interface PostListInput {
  feed: 'everyone' | 'following';
  space?: string;
  sort: 'latest' | 'top';
  period: 'week' | 'month' | 'all';
  kind?: PostKind;
  lessonId?: string;
  author?: string;
  limit: number;
  cursor?: string;
}

export interface CreatePostData {
  space?: string;
  title: string;
  body: string;
  kind: PostKind;
  lessonId?: string;
}

export interface MemberListInput {
  q?: string;
  tier?: Tier;
  role?: User['role'];
  scope: 'all' | 'following' | 'followers';
  sort: 'newest' | 'active' | 'level' | 'name';
  limit: number;
  cursor?: string;
}

export interface CursorInput {
  limit: number;
  cursor?: string;
}

const isStaff = (user: Pick<User, 'role'>): boolean => roleAtLeast(user.role, 'moderator');

/** Moderators and admins read every space: they cannot moderate what they cannot see. */
const canRead = (viewer: Pick<User, 'role' | 'tier'>, minTier: Tier): boolean => isStaff(viewer) || tierAtLeast(viewer.tier, minTier);

const readableTiers = (viewer: Pick<User, 'role' | 'tier'>): Tier[] => TIERS.filter((tier) => canRead(viewer, tier));

const toIcon = (icon: string): SpaceIcon => ((SPACE_ICONS as readonly string[]).includes(icon) ? (icon as SpaceIcon) : SPACE_ICONS[0]);

function parseHandles(json: string): string[] {
  try {
    const value: unknown = JSON.parse(json);
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function lessonRef(ctx: Ctx, lessonId: string | null): PostLessonRef | null {
  if (lessonId === null) return null;
  const [trackId = '', slug = ''] = lessonId.split('/');
  // The library can change between requests, so the title is looked up every time.
  return { id: lessonId, trackId, slug, title: ctx.content.getLesson(lessonId)?.title ?? null };
}

export type Community = ReturnType<typeof createCommunity>;

/** The community's rules and queries. Routes validate and authorize the request shape; everything else is here. */
export function createCommunity(ctx: Ctx) {
  const { db, users, content, bus, realtime } = ctx;

  /** Lesson discussions started from a lesson page land here unless the composer names another space. */
  const lessonSpace = ctx.settings.define('community.lessonSpace', z.string().min(1).max(40), 'questions');

  // -------------------------------------------------------------------------
  // Spaces
  // -------------------------------------------------------------------------

  const spaceLockedError = (space: Pick<SpaceRow, 'name' | 'min_tier'>): AppError =>
    AppError.upgradeRequired(space.min_tier, `${space.name} is for ${planFor(space.min_tier).name} members`);

  const toSpace = (row: SpaceRow, postCount: number, viewer: User): Space => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    icon: toIcon(row.icon),
    minTier: row.min_tier,
    postCount,
    locked: !canRead(viewer, row.min_tier),
  });

  const spaceBySlug = (slug: string): SpaceRow => {
    const row = db.get<SpaceRow>(`SELECT ${SPACE_COLUMNS} FROM community_spaces WHERE slug = ?`, slug);
    if (!row) throw AppError.notFound('Space not found');
    return row;
  };

  const postCountOf = (spaceId: string): number =>
    db.get<{ n: number }>(
      `SELECT COUNT(*) AS n FROM community_posts p JOIN users u ON u.id = p.user_id WHERE p.space_id = ? AND u.status = 'active'`,
      spaceId,
    )?.n ?? 0;

  function listSpaces(viewer: User): Space[] {
    const counts = new Map(
      db
        .all<{ space_id: string; n: number }>(
          `SELECT p.space_id, COUNT(*) AS n FROM community_posts p JOIN users u ON u.id = p.user_id
            WHERE u.status = 'active' GROUP BY p.space_id`,
        )
        .map((row) => [row.space_id, row.n]),
    );
    return db
      .all<SpaceRow>(`SELECT ${SPACE_COLUMNS} FROM community_spaces ORDER BY position, name`)
      .map((row) => toSpace(row, counts.get(row.id) ?? 0, viewer));
  }

  function getSpace(viewer: User, slug: string): Space {
    const row = spaceBySlug(slug);
    if (!canRead(viewer, row.min_tier)) throw spaceLockedError(row);
    return toSpace(row, postCountOf(row.id), viewer);
  }

  function createSpace(viewer: User, input: { name: string; slug?: string; description: string; icon: SpaceIcon; minTier: Tier }): Space {
    const slug = input.slug ?? slugify(input.name);
    if (slug.length < 2) throw AppError.fieldConflict('slug', 'Give the space a name with letters or numbers');
    const position = (db.get<{ last: number | null }>('SELECT MAX(position) AS last FROM community_spaces')?.last ?? 0) + 10;
    const inserted = db.run(
      `INSERT OR IGNORE INTO community_spaces (id, slug, name, description, icon, min_tier, position, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      newId(),
      slug,
      input.name,
      input.description,
      input.icon,
      input.minTier,
      position,
      nowIso(),
    );
    if (inserted.changes === 0) throw AppError.fieldConflict(input.slug === undefined ? 'name' : 'slug', 'A space with that address already exists');
    return toSpace(spaceBySlug(slug), 0, viewer);
  }

  function updateSpace(viewer: User, slug: string, patch: { name?: string; description?: string; icon?: SpaceIcon; minTier?: Tier }): Space {
    const row = spaceBySlug(slug);
    db.run(
      'UPDATE community_spaces SET name = ?, description = ?, icon = ?, min_tier = ? WHERE id = ?',
      patch.name ?? row.name,
      patch.description ?? row.description,
      patch.icon ?? row.icon,
      patch.minTier ?? row.min_tier,
      row.id,
    );
    return toSpace(spaceBySlug(slug), postCountOf(row.id), viewer);
  }

  // -------------------------------------------------------------------------
  // Shared pieces: reactions, mentions, "only once" events, realtime
  // -------------------------------------------------------------------------

  function reactionSummaries(targetType: 'post' | 'comment', ids: string[], viewerId: string): Map<string, ReactionSummary> {
    const out = new Map<string, ReactionSummary>();
    if (ids.length === 0) return out;
    const rows = db.all<{ target_id: string; reaction: string; n: number; mine: number }>(
      `SELECT target_id, reaction, COUNT(*) AS n, MAX(user_id = ?) AS mine
         FROM community_reactions
        WHERE target_type = ? AND target_id IN (${placeholders(ids.length)})
        GROUP BY target_id, reaction`,
      viewerId,
      targetType,
      ...ids,
    );
    for (const row of rows) {
      if (!(REACTIONS as readonly string[]).includes(row.reaction)) continue;
      const reaction = row.reaction as Reaction;
      const summary = out.get(row.target_id) ?? emptyReactions();
      summary.counts[reaction] = row.n;
      summary.total += row.n;
      if (row.mine === 1) summary.mine.push(reaction);
      out.set(row.target_id, summary);
    }
    return out;
  }

  /** Who a text mentions: the handles to render as links, and the members to tell about it. */
  function resolveMentions(body: string, author: User, minTier: Tier): { handles: string[]; notifyIds: string[] } {
    const handles: string[] = [];
    const notifyIds: string[] = [];
    for (const handle of extractMentions(body).slice(0, MAX_LINKED_MENTIONS)) {
      const member = users.getByHandle(handle);
      if (!member || member.status !== 'active') continue;
      handles.push(member.handle);
      // Never tell a member about something they cannot open, and never about their own writing.
      if (member.id !== author.id && canRead(member, minTier) && notifyIds.length < COMMUNITY_LIMITS.mentionsMax) notifyIds.push(member.id);
    }
    return { handles, notifyIds };
  }

  /** True the first time `actor` does `kind` to `target`; false on every repeat. */
  const firstTime = (kind: 'reaction' | 'follow', actorId: string, targetId: string): boolean =>
    db.run('INSERT OR IGNORE INTO community_emitted (kind, actor_id, target_id, created_at) VALUES (?, ?, ?, ?)', kind, actorId, targetId, nowIso())
      .changes > 0;

  /** A refetch hint for everyone who is online and may read the space. */
  function broadcastToSpace(minTier: Tier, type: string, data: Record<string, unknown>): void {
    if (minTier === 'free') {
      realtime.broadcast({ type, data });
      return;
    }
    const online = users.getMany(realtime.onlineUserIds());
    realtime.broadcast({ type, data }, (userId) => {
      const member = online.get(userId);
      return member !== undefined && canRead(member, minTier);
    });
  }

  // -------------------------------------------------------------------------
  // Posts
  // -------------------------------------------------------------------------

  const spaceRefOf = (row: PostRow): SpaceRef => ({
    id: row.space_id,
    slug: row.space_slug,
    name: row.space_name,
    icon: toIcon(row.space_icon),
    minTier: row.space_min_tier,
  });

  function toSummary(row: PostRow, author: PublicUser, reactions: ReactionSummary, viewer: User): PostSummary {
    const mine = row.user_id === viewer.id;
    const staff = isStaff(viewer);
    const locked = row.locked === 1;
    return {
      id: row.id,
      space: spaceRefOf(row),
      author,
      title: row.title,
      excerpt: row.excerpt,
      kind: row.kind,
      lesson: lessonRef(ctx, row.lesson_id),
      pinned: row.pinned === 1,
      locked,
      edited: row.edited_at !== null,
      editedAt: row.edited_at,
      commentCount: row.comment_count,
      reactions,
      createdAt: row.created_at,
      lastActivityAt: row.last_activity_at,
      viewer: { canEdit: mine && (!locked || staff), canDelete: mine || staff, canModerate: staff, canComment: !locked || staff },
    };
  }

  function toSummaries(rows: PostRow[], viewer: User): PostSummary[] {
    const authors = users.publicByIds(rows.map((row) => row.user_id));
    const reactions = reactionSummaries(
      'post',
      rows.map((row) => row.id),
      viewer.id,
    );
    return rows.flatMap((row) => {
      const author = authors.get(row.user_id);
      return author ? [toSummary(row, author, reactions.get(row.id) ?? emptyReactions(), viewer)] : [];
    });
  }

  /** The post, if the viewer may open it: 404 when it does not exist (or its author is suspended), 402 below the space's tier. */
  function loadPost(viewer: User, id: string): PostRow {
    const row = db.get<PostRow>(`${postSelect(true)} WHERE p.id = ?`, id);
    if (!row || (row.author_status !== 'active' && !isStaff(viewer))) throw AppError.notFound('Post not found');
    if (!canRead(viewer, row.space_min_tier)) throw spaceLockedError({ name: row.space_name, min_tier: row.space_min_tier });
    return row;
  }

  function toPost(row: PostRow, viewer: User): Post {
    const author = users.getById(row.user_id);
    if (!author) throw AppError.notFound('Post not found');
    const reactions = reactionSummaries('post', [row.id], viewer.id).get(row.id) ?? emptyReactions();
    return { ...toSummary(row, users.toPublic(author), reactions, viewer), body: row.body, mentions: parseHandles(row.mentions) };
  }

  const getPost = (viewer: User, id: string): Post => toPost(loadPost(viewer, id), viewer);

  function listPosts(viewer: User, query: PostListInput): Page<PostSummary> {
    const tiers = readableTiers(viewer);
    const where: string[] = ["u.status = 'active'", `s.min_tier IN (${placeholders(tiers.length)})`];
    const params: SqlParam[] = [...tiers];

    if (query.space !== undefined) {
      const space = spaceBySlug(query.space);
      if (!canRead(viewer, space.min_tier)) throw spaceLockedError(space);
      where.push('p.space_id = ?');
      params.push(space.id);
    }
    if (query.lessonId !== undefined) {
      const lesson = content.getLesson(query.lessonId);
      // A discussion quotes and explains its lesson, so it is as locked as the lesson itself.
      if (lesson && !canAccessLesson(viewer.tier, lesson)) throw AppError.upgradeRequired(requiredTierForLesson(lesson));
      where.push('p.lesson_id = ?');
      params.push(query.lessonId);
    }
    if (query.author !== undefined) {
      const author = users.getByHandle(query.author);
      if (!author || author.status !== 'active') throw AppError.notFound('Member not found');
      where.push('p.user_id = ?');
      params.push(author.id);
    }
    if (query.kind !== undefined) {
      where.push('p.kind = ?');
      params.push(query.kind);
    }
    if (query.feed === 'following') {
      where.push('p.user_id IN (SELECT followee_id FROM community_follows WHERE follower_id = ?)');
      params.push(viewer.id);
    }

    // "Top" orders by engagement inside a time window; a space shows its pinned posts first; everything else is newest first.
    const key = query.sort === 'top' ? 'p.score' : query.space !== undefined ? 'p.pinned' : null;
    if (query.sort === 'top' && query.period !== 'all') {
      where.push('p.created_at >= ?');
      params.push(isoFromNow(-(query.period === 'week' ? 7 : 30) * DAY_MS));
    }
    const cursor = decodeCursor(query.cursor, KeysetCursor);
    if (cursor) {
      if (key && typeof cursor.k === 'number') {
        where.push(`(${key} < ? OR (${key} = ? AND p.id < ?))`);
        params.push(cursor.k, cursor.k, cursor.id);
      } else {
        where.push('p.id < ?');
        params.push(cursor.id);
      }
    }

    const rows = db.all<PostRow>(
      `${postSelect(false)} WHERE ${where.join(' AND ')} ORDER BY ${key ? `${key} DESC, ` : ''}p.id DESC LIMIT ?`,
      ...params,
      query.limit + 1,
    );
    const page = toPage(rows, query.limit, (last) => ({ k: key === 'p.score' ? last.score : key === 'p.pinned' ? last.pinned : null, id: last.id }));
    return { items: toSummaries(page.items, viewer), nextCursor: page.nextCursor };
  }

  function createPost(viewer: User, input: CreatePostData): Post {
    const slug = input.space ?? (input.lessonId !== undefined ? lessonSpace.get() : undefined);
    if (slug === undefined) {
      throw AppError.badRequest('space: Choose a space for your post', [{ path: ['space'], message: 'Choose a space for your post', code: 'custom' }]);
    }
    const space = spaceBySlug(slug);
    if (!canRead(viewer, space.min_tier)) throw spaceLockedError(space);

    if (input.lessonId !== undefined) {
      const lesson = content.getLesson(input.lessonId);
      if (!lesson) throw AppError.notFound('Lesson not found');
      if (!canAccessLesson(viewer.tier, lesson)) throw AppError.upgradeRequired(requiredTierForLesson(lesson));
    }

    const mentions = resolveMentions(input.body, viewer, space.min_tier);
    const id = newId();
    const now = nowIso();
    db.transaction(() => {
      db.run(
        `INSERT INTO community_posts (id, space_id, user_id, title, body, excerpt, kind, lesson_id, mentions, last_activity_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        space.id,
        viewer.id,
        input.title,
        input.body,
        excerptOf(input.body),
        input.kind,
        input.lessonId ?? null,
        JSON.stringify(mentions.handles),
        now,
        now,
      );
      db.run('INSERT INTO community_posts_fts (post_id, title, body) VALUES (?, ?, ?)', id, input.title, input.body);
    });

    // Announce only after the write is committed, so subscribers read the new post.
    bus.emit('post.created', { userId: viewer.id, postId: id, spaceId: space.id, lessonId: input.lessonId ?? null, mentionedUserIds: mentions.notifyIds });
    broadcastToSpace(space.min_tier, 'community.post.created', { postId: id, spaceId: space.id, spaceSlug: space.slug, authorId: viewer.id });
    return getPost(viewer, id);
  }

  function updatePost(viewer: User, id: string, patch: { title?: string; body?: string; kind?: PostKind }): Post {
    const row = loadPost(viewer, id);
    if (row.user_id !== viewer.id) throw AppError.forbidden('You can only edit your own posts');
    if (row.locked === 1 && !isStaff(viewer)) throw AppError.forbidden('This post is locked and can no longer be edited');

    const title = patch.title ?? row.title;
    const body = patch.body ?? row.body;
    const textChanged = title !== row.title || body !== row.body;
    const mentions = body !== row.body ? JSON.stringify(resolveMentions(body, viewer, row.space_min_tier).handles) : row.mentions;
    db.transaction(() => {
      db.run(
        'UPDATE community_posts SET title = ?, body = ?, excerpt = ?, kind = ?, mentions = ?, edited_at = ? WHERE id = ?',
        title,
        body,
        excerptOf(body),
        patch.kind ?? row.kind,
        mentions,
        textChanged ? nowIso() : row.edited_at,
        id,
      );
      if (textChanged) {
        db.run('DELETE FROM community_posts_fts WHERE post_id = ?', id);
        db.run('INSERT INTO community_posts_fts (post_id, title, body) VALUES (?, ?, ?)', id, title, body);
      }
    });
    return getPost(viewer, id);
  }

  function deletePost(viewer: User, id: string): void {
    const row = loadPost(viewer, id);
    if (row.user_id !== viewer.id && !isStaff(viewer)) throw AppError.forbidden('You can only delete your own posts');
    db.transaction(() => {
      db.run('DELETE FROM community_posts_fts WHERE post_id = ?', id);
      // Comments and every reaction under the post go with it (foreign keys).
      db.run('DELETE FROM community_posts WHERE id = ?', id);
    });
  }

  function moderatePost(viewer: User, id: string, patch: { pinned?: boolean; locked?: boolean }): Post {
    const row = loadPost(viewer, id);
    db.run('UPDATE community_posts SET pinned = ?, locked = ? WHERE id = ?', patch.pinned ?? row.pinned === 1, patch.locked ?? row.locked === 1, id);
    return getPost(viewer, id);
  }

  // -------------------------------------------------------------------------
  // Comments
  // -------------------------------------------------------------------------

  /** Turns comment rows into API comments for one viewer: authors and reactions are loaded once for all of them. */
  function commentBuilder(rows: CommentRow[], post: PostRow, viewer: User) {
    const authors = users.getMany(rows.map((row) => row.user_id));
    const reactions = reactionSummaries(
      'comment',
      rows.filter((row) => row.deleted_at === null).map((row) => row.id),
      viewer.id,
    );
    const staff = isStaff(viewer);
    const open = post.locked === 0 || staff;

    /** Null for a deleted comment and for one whose author is suspended (staff still see the latter). */
    const visibleAuthor = (row: CommentRow): PublicUser | null => {
      const author = authors.get(row.user_id);
      if (row.deleted_at !== null || !author || (author.status !== 'active' && !staff)) return null;
      return users.toPublic(author);
    };

    const build = (row: CommentRow, author: PublicUser | null, replies: Comment[]): Comment => {
      const base = { id: row.id, postId: row.post_id, parentId: row.parent_id, createdAt: row.created_at, replies };
      if (!author) {
        return {
          ...base,
          author: null,
          body: '',
          deleted: true,
          edited: false,
          editedAt: null,
          mentions: [],
          reactions: emptyReactions(),
          viewer: { canEdit: false, canDelete: false },
        };
      }
      const mine = row.user_id === viewer.id;
      return {
        ...base,
        author,
        body: row.body,
        deleted: false,
        edited: row.edited_at !== null,
        editedAt: row.edited_at,
        mentions: parseHandles(row.mentions),
        reactions: reactions.get(row.id) ?? emptyReactions(),
        viewer: { canEdit: mine && open, canDelete: mine || staff },
      };
    };
    return { visibleAuthor, build };
  }

  /** Threads for a list: a hidden top-level comment that still has visible replies stays as a placeholder. */
  function toThreads(top: CommentRow[], replies: CommentRow[], post: PostRow, viewer: User): Comment[] {
    const { visibleAuthor, build } = commentBuilder([...top, ...replies], post, viewer);
    const byParent = new Map<string, Comment[]>();
    for (const row of replies) {
      const author = visibleAuthor(row);
      if (!author || row.parent_id === null) continue;
      const list = byParent.get(row.parent_id) ?? [];
      list.push(build(row, author, []));
      byParent.set(row.parent_id, list);
    }
    return top.flatMap((row) => {
      const children = byParent.get(row.id) ?? [];
      const author = visibleAuthor(row);
      return author || children.length > 0 ? [build(row, author, children)] : [];
    });
  }

  /** One comment the viewer just wrote or changed (its replies are not loaded). */
  function toComment(row: CommentRow, post: PostRow, viewer: User): Comment {
    const { visibleAuthor, build } = commentBuilder([row], post, viewer);
    return build(row, visibleAuthor(row), []);
  }

  function listComments(viewer: User, postId: string, query: CursorInput): Page<Comment> {
    const post = loadPost(viewer, postId);
    const after = decodeCursor(query.cursor, IdCursor)?.id ?? null;
    const rows = db.all<CommentRow>(
      `SELECT ${COMMENT_COLUMNS} FROM community_comments
        WHERE post_id = ? AND parent_id IS NULL AND (? IS NULL OR id > ?)
        ORDER BY id LIMIT ?`,
      postId,
      after,
      after,
      query.limit + 1,
    );
    const page = toPage(rows, query.limit, (last) => ({ id: last.id }));
    const replies =
      page.items.length === 0
        ? []
        : db.all<CommentRow>(
            `SELECT ${COMMENT_COLUMNS} FROM community_comments WHERE parent_id IN (${placeholders(page.items.length)}) ORDER BY id`,
            ...page.items.map((row) => row.id),
          );
    return { items: toThreads(page.items, replies, post, viewer), nextCursor: page.nextCursor };
  }

  /** A comment that still exists (not a deleted placeholder) and the post it belongs to, if the viewer may open it. */
  function loadComment(viewer: User, id: string): { comment: CommentRow; post: PostRow } {
    const comment = db.get<CommentRow>(`SELECT ${COMMENT_COLUMNS} FROM community_comments WHERE id = ?`, id);
    if (!comment || comment.deleted_at !== null) throw AppError.notFound('Comment not found');
    return { comment, post: loadPost(viewer, comment.post_id) };
  }

  /** One comment by id, without its replies: what a moderator reads before deciding on a report about it. */
  function getComment(viewer: User, id: string): Comment {
    const { comment, post } = loadComment(viewer, id);
    const built = toComment(comment, post, viewer);
    // Hidden from this viewer (its author is suspended): the same answer as a comment that is gone.
    if (built.deleted) throw AppError.notFound('Comment not found');
    return built;
  }

  function createComment(viewer: User, postId: string, input: { body: string; parentId?: string }): Comment {
    const post = loadPost(viewer, postId);
    if (post.locked === 1 && !isStaff(viewer)) throw AppError.forbidden('This post is locked, so new comments are closed');

    let parentId: string | null = null;
    let parentAuthorId: string | null = null;
    if (input.parentId !== undefined) {
      const parent = db.get<CommentRow>(`SELECT ${COMMENT_COLUMNS} FROM community_comments WHERE id = ? AND post_id = ?`, input.parentId, postId);
      if (!parent) throw AppError.notFound('The comment you are replying to is no longer there');
      // Threads are one level deep: a reply to a reply joins the same thread.
      parentId = parent.parent_id ?? parent.id;
      parentAuthorId = parent.deleted_at === null ? parent.user_id : null;
    }

    const mentions = resolveMentions(input.body, viewer, post.space_min_tier);
    const row: CommentRow = {
      id: newId(),
      post_id: postId,
      user_id: viewer.id,
      parent_id: parentId,
      body: input.body,
      mentions: JSON.stringify(mentions.handles),
      edited_at: null,
      deleted_at: null,
      created_at: nowIso(),
    };
    db.transaction(() => {
      db.run(
        'INSERT INTO community_comments (id, post_id, user_id, parent_id, body, mentions, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        row.id,
        row.post_id,
        row.user_id,
        row.parent_id,
        row.body,
        row.mentions,
        row.created_at,
      );
      db.run('UPDATE community_posts SET comment_count = comment_count + 1, score = score + 2, last_activity_at = ? WHERE id = ?', row.created_at, postId);
    });

    bus.emit('comment.created', {
      userId: viewer.id,
      commentId: row.id,
      postId,
      postAuthorId: post.user_id,
      parentCommentAuthorId: parentAuthorId,
      mentionedUserIds: mentions.notifyIds,
    });
    broadcastToSpace(post.space_min_tier, 'community.comment.created', { postId, commentId: row.id, authorId: viewer.id });

    return toComment(row, post, viewer);
  }

  function updateComment(viewer: User, id: string, input: { body: string }): Comment {
    const { comment, post } = loadComment(viewer, id);
    if (comment.user_id !== viewer.id) throw AppError.forbidden('You can only edit your own comments');
    if (post.locked === 1 && !isStaff(viewer)) throw AppError.forbidden('This post is locked, so its comments can no longer be edited');
    const updated: CommentRow = {
      ...comment,
      body: input.body,
      mentions: JSON.stringify(resolveMentions(input.body, viewer, post.space_min_tier).handles),
      edited_at: input.body === comment.body ? comment.edited_at : nowIso(),
    };
    db.run('UPDATE community_comments SET body = ?, mentions = ?, edited_at = ? WHERE id = ?', updated.body, updated.mentions, updated.edited_at, id);
    return toComment(updated, post, viewer);
  }

  function deleteComment(viewer: User, id: string): void {
    const { comment } = loadComment(viewer, id);
    if (comment.user_id !== viewer.id && !isStaff(viewer)) throw AppError.forbidden('You can only delete your own comments');
    db.transaction(() => {
      db.run("DELETE FROM community_reactions WHERE target_type = 'comment' AND target_id = ?", id);
      const hasReplies = db.get<{ n: number }>('SELECT COUNT(*) AS n FROM community_comments WHERE parent_id = ?', id)?.n ?? 0;
      if (hasReplies > 0) {
        // Other members' replies stay readable: the comment becomes an empty placeholder.
        db.run("UPDATE community_comments SET body = '', mentions = '[]', deleted_at = ? WHERE id = ?", nowIso(), id);
      } else {
        db.run('DELETE FROM community_comments WHERE id = ?', id);
        // The last reply under a placeholder takes the placeholder with it.
        if (comment.parent_id !== null) {
          db.run(
            `DELETE FROM community_comments
              WHERE id = ? AND deleted_at IS NOT NULL
                AND NOT EXISTS (SELECT 1 FROM community_comments r WHERE r.parent_id = community_comments.id)`,
            comment.parent_id,
          );
        }
      }
      db.run('UPDATE community_posts SET comment_count = MAX(0, comment_count - 1), score = MAX(0, score - 2) WHERE id = ?', comment.post_id);
    });
  }

  // -------------------------------------------------------------------------
  // Reactions
  // -------------------------------------------------------------------------

  function setReaction(viewer: User, targetType: 'post' | 'comment', targetId: string, reaction: Reaction, on: boolean): ReactionSummary {
    let post: PostRow;
    let authorId: string;
    if (targetType === 'post') {
      post = loadPost(viewer, targetId);
      authorId = post.user_id;
    } else {
      const loaded = loadComment(viewer, targetId);
      post = loaded.post;
      authorId = loaded.comment.user_id;
    }

    let announce = false;
    db.transaction(() => {
      const changed = on
        ? db.run(
            'INSERT OR IGNORE INTO community_reactions (target_type, target_id, user_id, reaction, post_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
            targetType,
            targetId,
            viewer.id,
            reaction,
            post.id,
            nowIso(),
          ).changes > 0
        : db.run(
            'DELETE FROM community_reactions WHERE target_type = ? AND target_id = ? AND user_id = ? AND reaction = ?',
            targetType,
            targetId,
            viewer.id,
            reaction,
          ).changes > 0;
      if (!changed) return;
      if (targetType === 'post') {
        const delta = on ? 1 : -1;
        db.run('UPDATE community_posts SET reaction_count = MAX(0, reaction_count + ?), score = MAX(0, score + ?) WHERE id = ?', delta, delta, post.id);
      }
      // One announcement per member and target, however many reactions they add, remove and add again;
      // reacting to your own writing is never announced.
      if (on && authorId !== viewer.id) announce = firstTime('reaction', viewer.id, `${targetType}:${targetId}`);
    });

    if (announce) bus.emit('reaction.added', { userId: viewer.id, targetType, targetId, targetAuthorId: authorId, postId: post.id });
    return reactionSummaries(targetType, [targetId], viewer.id).get(targetId) ?? emptyReactions();
  }

  // -------------------------------------------------------------------------
  // Members: directory, profiles, follows
  // -------------------------------------------------------------------------

  const activeMember = (handle: string): User => {
    const member = users.getByHandle(handle);
    if (!member || member.status !== 'active') throw AppError.notFound('Member not found');
    return member;
  };

  const followerCountOf = (userId: string): number =>
    db.get<{ n: number }>(
      `SELECT COUNT(*) AS n FROM community_follows f JOIN users u ON u.id = f.follower_id WHERE f.followee_id = ? AND u.status = 'active'`,
      userId,
    )?.n ?? 0;

  const followingCountOf = (userId: string): number =>
    db.get<{ n: number }>(
      `SELECT COUNT(*) AS n FROM community_follows f JOIN users u ON u.id = f.followee_id WHERE f.follower_id = ? AND u.status = 'active'`,
      userId,
    )?.n ?? 0;

  const follows = (followerId: string, followeeId: string): boolean =>
    db.get('SELECT 1 AS yes FROM community_follows WHERE follower_id = ? AND followee_id = ?', followerId, followeeId) !== undefined;

  /** Members in the given order, with what the viewer needs to render a card. */
  function memberSummaries(ids: string[], viewer: User): MemberSummary[] {
    if (ids.length === 0) return [];
    const list = placeholders(ids.length);
    const people = users.publicByIds(ids);
    const followers = new Map(
      db
        .all<{ id: string; n: number }>(
          `SELECT f.followee_id AS id, COUNT(*) AS n FROM community_follows f JOIN users u ON u.id = f.follower_id
            WHERE u.status = 'active' AND f.followee_id IN (${list}) GROUP BY f.followee_id`,
          ...ids,
        )
        .map((row) => [row.id, row.n]),
    );
    const posts = new Map(
      db
        .all<{ id: string; n: number }>(`SELECT user_id AS id, COUNT(*) AS n FROM community_posts WHERE user_id IN (${list}) GROUP BY user_id`, ...ids)
        .map((row) => [row.id, row.n]),
    );
    const following = new Set(
      db
        .all<{ id: string }>(`SELECT followee_id AS id FROM community_follows WHERE follower_id = ? AND followee_id IN (${list})`, viewer.id, ...ids)
        .map((row) => row.id),
    );
    const followsViewer = new Set(
      db
        .all<{ id: string }>(`SELECT follower_id AS id FROM community_follows WHERE followee_id = ? AND follower_id IN (${list})`, viewer.id, ...ids)
        .map((row) => row.id),
    );
    return ids.flatMap((id) => {
      const person = people.get(id);
      if (!person) return [];
      return [
        {
          ...person,
          isFollowing: following.has(id),
          followsYou: followsViewer.has(id),
          followerCount: followers.get(id) ?? 0,
          postCount: posts.get(id) ?? 0,
        },
      ];
    });
  }

  function listMembers(viewer: User, query: MemberListInput): Page<MemberSummary> {
    const where: string[] = ["u.status = 'active'"];
    const params: SqlParam[] = [];
    if (query.q) {
      const pattern = likePattern(query.q.replace(/^@/, ''));
      where.push(`(u.name LIKE ? ESCAPE '\\' OR u.handle LIKE ? ESCAPE '\\' OR u.headline LIKE ? ESCAPE '\\')`);
      params.push(pattern, pattern, pattern);
    }
    if (query.tier) {
      where.push('u.tier = ?');
      params.push(query.tier);
    }
    if (query.role) {
      where.push('u.role = ?');
      params.push(query.role);
    }
    if (query.scope === 'following') {
      where.push('u.id IN (SELECT followee_id FROM community_follows WHERE follower_id = ?)');
      params.push(viewer.id);
    } else if (query.scope === 'followers') {
      where.push('u.id IN (SELECT follower_id FROM community_follows WHERE followee_id = ?)');
      params.push(viewer.id);
    }

    // Keyset pagination on (sort key, id). Ids are time-ordered, so "newest" needs no extra key.
    const sorts = {
      newest: { key: null, direction: 'DESC' },
      active: { key: "COALESCE(u.last_seen_at, '')", direction: 'DESC' },
      level: { key: 'u.xp', direction: 'DESC' },
      name: { key: 'u.name COLLATE NOCASE', direction: 'ASC' },
    } as const;
    const { key, direction } = sorts[query.sort];
    const compare = direction === 'DESC' ? '<' : '>';
    const cursor = decodeCursor(query.cursor, KeysetCursor);
    if (cursor) {
      if (key && cursor.k !== null) {
        where.push(`(${key} ${compare} ? OR (${key} = ? AND u.id ${compare} ?))`);
        params.push(cursor.k, cursor.k, cursor.id);
      } else {
        where.push(`u.id ${compare} ?`);
        params.push(cursor.id);
      }
    }

    const rows = db.all<{ id: string; k: string | number | null }>(
      `SELECT u.id, ${key ?? 'NULL'} AS k FROM users u
        WHERE ${where.join(' AND ')}
        ORDER BY ${key ? `${key} ${direction}, ` : ''}u.id ${direction} LIMIT ?`,
      ...params,
      query.limit + 1,
    );
    const page = toPage(rows, query.limit, (last) => ({ k: last.k, id: last.id }));
    return {
      items: memberSummaries(
        page.items.map((row) => row.id),
        viewer,
      ),
      nextCursor: page.nextCursor,
    };
  }

  function getProfile(viewer: User, handle: string): MemberProfile {
    const member = activeMember(handle);
    const tiers = readableTiers(viewer);
    const recent = db.all<PostRow>(
      `${postSelect(false)} WHERE p.user_id = ? AND s.min_tier IN (${placeholders(tiers.length)}) ORDER BY p.id DESC LIMIT ?`,
      member.id,
      ...tiers,
      RECENT_POSTS_ON_PROFILE,
    );
    return {
      user: users.toPublic(member),
      counts: {
        posts: db.get<{ n: number }>('SELECT COUNT(*) AS n FROM community_posts WHERE user_id = ?', member.id)?.n ?? 0,
        comments: db.get<{ n: number }>('SELECT COUNT(*) AS n FROM community_comments WHERE user_id = ? AND deleted_at IS NULL', member.id)?.n ?? 0,
        followers: followerCountOf(member.id),
        following: followingCountOf(member.id),
      },
      isMe: member.id === viewer.id,
      isFollowing: follows(viewer.id, member.id),
      followsYou: follows(member.id, viewer.id),
      recentPosts: toSummaries(recent, viewer),
    };
  }

  /** The members who follow `handle` ("followers") or whom `handle` follows ("following"), most recent first. */
  function listConnections(viewer: User, handle: string, direction: 'followers' | 'following', query: CursorInput): Page<MemberSummary> {
    const member = activeMember(handle);
    const [other, self] = direction === 'followers' ? ['follower_id', 'followee_id'] : ['followee_id', 'follower_id'];
    const before = decodeCursor(query.cursor, IdCursor)?.id ?? null;
    const rows = db.all<{ id: string; member_id: string }>(
      `SELECT f.id, f.${other} AS member_id FROM community_follows f JOIN users u ON u.id = f.${other}
        WHERE f.${self} = ? AND u.status = 'active' AND (? IS NULL OR f.id < ?)
        ORDER BY f.id DESC LIMIT ?`,
      member.id,
      before,
      before,
      query.limit + 1,
    );
    const page = toPage(rows, query.limit, (last) => ({ id: last.id }));
    return {
      items: memberSummaries(
        page.items.map((row) => row.member_id),
        viewer,
      ),
      nextCursor: page.nextCursor,
    };
  }

  function setFollow(viewer: User, handle: string, on: boolean): FollowState {
    const member = activeMember(handle);
    if (member.id === viewer.id) throw AppError.badRequest('You cannot follow yourself');
    let announce = false;
    if (on) {
      db.transaction(() => {
        const inserted = db.run(
          'INSERT OR IGNORE INTO community_follows (id, follower_id, followee_id, created_at) VALUES (?, ?, ?, ?)',
          newId(),
          viewer.id,
          member.id,
          nowIso(),
        );
        if (inserted.changes > 0) announce = firstTime('follow', viewer.id, member.id);
      });
    } else {
      db.run('DELETE FROM community_follows WHERE follower_id = ? AND followee_id = ?', viewer.id, member.id);
    }
    if (announce) bus.emit('user.followed', { followerId: viewer.id, followeeId: member.id });
    return { following: on, followerCount: followerCountOf(member.id) };
  }

  // -------------------------------------------------------------------------
  // Search
  // -------------------------------------------------------------------------

  function search(viewer: User, text: string, limit: number): SearchHit[] {
    if (text.length < 2) return [];
    const hits: SearchHit[] = [];
    const pattern = likePattern(text);

    for (const space of db.all<SpaceRow>(
      `SELECT ${SPACE_COLUMNS} FROM community_spaces
        WHERE name LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\'
        ORDER BY (name LIKE ? ESCAPE '\\') DESC, position LIMIT ?`,
      pattern,
      pattern,
      pattern,
      limit,
    )) {
      const locked = !canRead(viewer, space.min_tier);
      hits.push({
        kind: 'space',
        id: space.id,
        title: space.name,
        subtitle: locked ? `${planFor(space.min_tier).name} members · ${space.description}` : space.description,
        url: `/community/s/${space.slug}`,
      });
    }

    const match = ftsQuery(text);
    if (match) {
      const tiers = readableTiers(viewer);
      const rows = db.all<{ id: string; title: string; space_name: string; user_id: string }>(
        `SELECT p.id, p.title, s.name AS space_name, p.user_id
           FROM community_posts_fts
           JOIN community_posts p ON p.id = community_posts_fts.post_id
           JOIN community_spaces s ON s.id = p.space_id
           JOIN users u ON u.id = p.user_id
          WHERE community_posts_fts MATCH ? AND u.status = 'active' AND s.min_tier IN (${placeholders(tiers.length)})
          ORDER BY bm25(community_posts_fts, 0.0, 4.0, 1.0), p.id DESC
          LIMIT ?`,
        match,
        ...tiers,
        limit,
      );
      const authors = users.publicByIds(rows.map((row) => row.user_id));
      for (const row of rows) {
        const author = authors.get(row.user_id);
        hits.push({
          kind: 'post',
          id: row.id,
          title: row.title,
          subtitle: author ? `${row.space_name} · ${author.name}` : row.space_name,
          url: `/community/post/${row.id}`,
        });
      }
    }

    const memberPattern = likePattern(text.replace(/^@/, ''));
    const memberIds = db
      .all<{ id: string }>(
        `SELECT u.id FROM users u
          WHERE u.status = 'active' AND (u.name LIKE ? ESCAPE '\\' OR u.handle LIKE ? ESCAPE '\\' OR u.headline LIKE ? ESCAPE '\\')
          ORDER BY (u.handle LIKE ? ESCAPE '\\') DESC, u.xp DESC, u.id LIMIT ?`,
        memberPattern,
        memberPattern,
        memberPattern,
        memberPattern,
        limit,
      )
      .map((row) => row.id);
    const people = users.publicByIds(memberIds);
    for (const id of memberIds) {
      const person = people.get(id);
      if (!person) continue;
      hits.push({
        kind: 'member',
        id: person.id,
        title: person.name,
        subtitle: person.headline ? `@${person.handle} · ${person.headline}` : `@${person.handle}`,
        url: `/u/${person.handle}`,
      });
    }
    return hits;
  }

  // -------------------------------------------------------------------------
  // Counters for the admin overview
  // -------------------------------------------------------------------------

  const count = (sql: string, ...params: SqlParam[]): number => db.get<{ n: number }>(sql, ...params)?.n ?? 0;

  const stats = (): Record<string, number> => ({
    posts: count('SELECT COUNT(*) AS n FROM community_posts'),
    comments: count('SELECT COUNT(*) AS n FROM community_comments WHERE deleted_at IS NULL'),
    reactions: count('SELECT COUNT(*) AS n FROM community_reactions'),
    follows: count('SELECT COUNT(*) AS n FROM community_follows'),
    postsLast7Days: count('SELECT COUNT(*) AS n FROM community_posts WHERE created_at >= ?', isoFromNow(-7 * DAY_MS)),
  });

  return {
    listSpaces,
    getSpace,
    createSpace,
    updateSpace,
    listPosts,
    getPost,
    createPost,
    updatePost,
    deletePost,
    moderatePost,
    listComments,
    getComment,
    createComment,
    updateComment,
    deleteComment,
    setReaction,
    listMembers,
    getProfile,
    listConnections,
    setFollow,
    search,
    stats,
  };
}
