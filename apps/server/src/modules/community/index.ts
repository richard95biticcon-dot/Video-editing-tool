import {
  CommentListQuerySchema,
  CommunitySearchQuerySchema,
  CreateCommentSchema,
  CreatePostSchema,
  CreateSpaceSchema,
  HandleParamSchema,
  MemberListQuerySchema,
  ModeratePostSchema,
  PostListQuerySchema,
  ReactionParamSchema,
  SPACE_SLUG_RE,
  UpdateCommentSchema,
  UpdatePostSchema,
  UpdateSpaceSchema,
} from '@guild/shared/community';
import { z } from 'zod';
import { PageQuerySchema, authUser, defineModule, ok, parseBody, parseParams, parseQuery, requireAuth, requireRole } from '../../core/index.ts';
import { migrations } from './migrations.ts';
import { seedCommunity } from './seed.ts';
import { createCommunity } from './service.ts';

const IdParamSchema = z.object({ id: z.string().min(1).max(64) });
const SlugParamSchema = z.object({ slug: z.string().toLowerCase().max(40).regex(SPACE_SLUG_RE, 'That is not a space address') });

const MINUTE = 60_000;

/**
 * Community: spaces, posts, threaded comments, reactions, follows, the member directory and profiles.
 * The contract (routes, payloads, limits) is documented in `@guild/shared/community`.
 */
export default defineModule({
  name: 'community',
  migrations,

  register(app, ctx) {
    const community = createCommunity(ctx);

    // Writing is limited per member. Reading is not: feeds are cheap, indexed queries.
    const postLimit = ctx.rateLimit({
      name: 'community.post',
      limit: 8,
      windowMs: 10 * MINUTE,
      message: 'You are posting very quickly. Take a few minutes before you post again.',
    });
    const commentLimit = ctx.rateLimit({
      name: 'community.comment',
      limit: 30,
      windowMs: 5 * MINUTE,
      message: 'You are commenting very quickly. Take a moment before you reply again.',
    });
    const editLimit = ctx.rateLimit({ name: 'community.edit', limit: 60, windowMs: 5 * MINUTE });
    const reactLimit = ctx.rateLimit({ name: 'community.react', limit: 120, windowMs: MINUTE });
    const followLimit = ctx.rateLimit({ name: 'community.follow', limit: 60, windowMs: MINUTE });
    const searchLimit = ctx.rateLimit({ name: 'community.search', limit: 90, windowMs: MINUTE });

    // --- spaces ---------------------------------------------------------------------------------------------

    app.get('/api/spaces', requireAuth, (c) => ok(c, community.listSpaces(authUser(c))));

    app.get('/api/spaces/:slug', requireAuth, (c) => ok(c, community.getSpace(authUser(c), parseParams(c, SlugParamSchema).slug)));

    app.post('/api/spaces', requireRole('admin'), async (c) => {
      const input = await parseBody(c, CreateSpaceSchema);
      return ok(c, community.createSpace(authUser(c), input), 201);
    });

    app.patch('/api/spaces/:slug', requireRole('admin'), async (c) => {
      const { slug } = parseParams(c, SlugParamSchema);
      return ok(c, community.updateSpace(authUser(c), slug, await parseBody(c, UpdateSpaceSchema)));
    });

    // --- posts ----------------------------------------------------------------------------------------------

    app.get('/api/posts', requireAuth, (c) => ok(c, community.listPosts(authUser(c), parseQuery(c, PostListQuerySchema))));

    app.post('/api/posts', requireAuth, postLimit, async (c) => {
      const input = await parseBody(c, CreatePostSchema);
      return ok(c, community.createPost(authUser(c), input), 201);
    });

    app.get('/api/posts/:id', requireAuth, (c) => ok(c, community.getPost(authUser(c), parseParams(c, IdParamSchema).id)));

    app.patch('/api/posts/:id', requireAuth, editLimit, async (c) => {
      const { id } = parseParams(c, IdParamSchema);
      return ok(c, community.updatePost(authUser(c), id, await parseBody(c, UpdatePostSchema)));
    });

    app.delete('/api/posts/:id', requireAuth, (c) => {
      community.deletePost(authUser(c), parseParams(c, IdParamSchema).id);
      return ok(c, {});
    });

    app.put('/api/posts/:id/moderation', requireRole('moderator'), async (c) => {
      const { id } = parseParams(c, IdParamSchema);
      return ok(c, community.moderatePost(authUser(c), id, await parseBody(c, ModeratePostSchema)));
    });

    app.put('/api/posts/:id/reactions/:reaction', requireAuth, reactLimit, (c) => {
      const { id, reaction } = parseParams(c, ReactionParamSchema);
      return ok(c, community.setReaction(authUser(c), 'post', id, reaction, true));
    });

    app.delete('/api/posts/:id/reactions/:reaction', requireAuth, (c) => {
      const { id, reaction } = parseParams(c, ReactionParamSchema);
      return ok(c, community.setReaction(authUser(c), 'post', id, reaction, false));
    });

    // --- comments -------------------------------------------------------------------------------------------

    app.get('/api/posts/:id/comments', requireAuth, (c) => {
      const { id } = parseParams(c, IdParamSchema);
      return ok(c, community.listComments(authUser(c), id, parseQuery(c, CommentListQuerySchema)));
    });

    app.post('/api/posts/:id/comments', requireAuth, commentLimit, async (c) => {
      const { id } = parseParams(c, IdParamSchema);
      return ok(c, community.createComment(authUser(c), id, await parseBody(c, CreateCommentSchema)), 201);
    });

    app.get('/api/comments/:id', requireAuth, (c) => ok(c, community.getComment(authUser(c), parseParams(c, IdParamSchema).id)));

    app.patch('/api/comments/:id', requireAuth, editLimit, async (c) => {
      const { id } = parseParams(c, IdParamSchema);
      return ok(c, community.updateComment(authUser(c), id, await parseBody(c, UpdateCommentSchema)));
    });

    app.delete('/api/comments/:id', requireAuth, (c) => {
      community.deleteComment(authUser(c), parseParams(c, IdParamSchema).id);
      return ok(c, {});
    });

    app.put('/api/comments/:id/reactions/:reaction', requireAuth, reactLimit, (c) => {
      const { id, reaction } = parseParams(c, ReactionParamSchema);
      return ok(c, community.setReaction(authUser(c), 'comment', id, reaction, true));
    });

    app.delete('/api/comments/:id/reactions/:reaction', requireAuth, (c) => {
      const { id, reaction } = parseParams(c, ReactionParamSchema);
      return ok(c, community.setReaction(authUser(c), 'comment', id, reaction, false));
    });

    // --- members --------------------------------------------------------------------------------------------

    app.get('/api/members', requireAuth, (c) => ok(c, community.listMembers(authUser(c), parseQuery(c, MemberListQuerySchema))));

    app.get('/api/members/:handle', requireAuth, (c) => ok(c, community.getProfile(authUser(c), parseParams(c, HandleParamSchema).handle)));

    app.get('/api/members/:handle/followers', requireAuth, (c) => {
      const { handle } = parseParams(c, HandleParamSchema);
      return ok(c, community.listConnections(authUser(c), handle, 'followers', parseQuery(c, PageQuerySchema)));
    });

    app.get('/api/members/:handle/following', requireAuth, (c) => {
      const { handle } = parseParams(c, HandleParamSchema);
      return ok(c, community.listConnections(authUser(c), handle, 'following', parseQuery(c, PageQuerySchema)));
    });

    app.put('/api/members/:handle/follow', requireAuth, followLimit, (c) =>
      ok(c, community.setFollow(authUser(c), parseParams(c, HandleParamSchema).handle, true)),
    );

    app.delete('/api/members/:handle/follow', requireAuth, (c) =>
      ok(c, community.setFollow(authUser(c), parseParams(c, HandleParamSchema).handle, false)),
    );

    // --- search ---------------------------------------------------------------------------------------------

    app.get('/api/search/community', requireAuth, searchLimit, (c) => {
      const { q, limit } = parseQuery(c, CommunitySearchQuerySchema);
      return ok(c, community.search(authUser(c), q, limit));
    });

    // --- members who stop or start being active ----------------------------------------------------------------
    // There is no event for a suspension as such: the admin console announces what it did to a member as an
    // audit entry, and the core announces a closed account. Either may have changed whether the member's
    // writing is shown, and the counters that leave hidden writing out follow.
    ctx.bus.on('admin.action', ({ targetType, targetId }) => {
      if (targetType === 'user' && targetId !== null) community.syncMember(targetId);
    });
    ctx.bus.on('user.deleted', ({ userId }) => community.syncMember(userId));

    ctx.stats.register('community', community.stats);
  },

  seed: seedCommunity,
});
