import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Page, PublicUser } from '@guild/shared';
import { type Comment, type MemberProfile, type MemberSummary, type Post, type PostSummary, type Space, emptyReactions } from '@guild/shared/community';
import { setPublicUrl, shareUrl } from '@/lib/links.ts';
import { realtime } from '@/lib/realtime.ts';
import type { ReactElement } from 'react';
import { RequireAuth } from '@/lib/auth.tsx';
import { type RenderAppOptions, fail, makeUser, mockApi, ok, renderApp as renderBare, requestsTo } from '@/test/utils.tsx';
import LessonDiscussion from './LessonDiscussion.tsx';
import FeedPage from './pages/FeedPage.tsx';
import MembersPage from './pages/MembersPage.tsx';
import PostPage from './pages/PostPage.tsx';
import ProfilePage from './pages/ProfilePage.tsx';
import SpacePage from './pages/SpacePage.tsx';
import LatestPosts from './widgets/LatestPosts.tsx';

// The real helper, wrapped so one test can stand in for a shell that knows no public address.
vi.mock('@/lib/links.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/links.ts')>();
  return { ...actual, shareUrl: vi.fn(actual.shareUrl) };
});

const me = makeUser({ id: 'u_me', handle: 'ada', name: 'Ada Lovelace' });

/** Pages and slots live inside the authenticated shell: render them behind the same guard. */
const renderApp = (ui: ReactElement, options?: RenderAppOptions) => renderBare(<RequireAuth>{ui}</RequireAuth>, options);

const grace: PublicUser = {
  id: 'u_grace',
  handle: 'grace_h',
  name: 'Grace Hopper',
  headline: 'Compilers and copywriting',
  bio: '',
  avatarUrl: null,
  role: 'member',
  tier: 'pro',
  xp: 420,
  level: 4,
  streak: 6,
  joinedAt: '2026-02-01T00:00:00.000Z',
};

const space = (overrides: Partial<Space> = {}): Space => ({
  id: 's_wins',
  slug: 'wins',
  name: 'Wins',
  description: 'Share results, large or small.',
  icon: 'trophy',
  minTier: 'free',
  postCount: 3,
  locked: false,
  ...overrides,
});

const SPACES: Space[] = [
  space(),
  space({ id: 's_questions', slug: 'questions', name: 'Questions', icon: 'help', description: 'Ask anything.' }),
  space({ id: 's_pro', slug: 'pro-lounge', name: 'Pro Lounge', icon: 'gem', minTier: 'pro', locked: true, postCount: 0, description: 'For Pro members.' }),
];

const summary = (overrides: Partial<PostSummary> = {}): PostSummary => ({
  id: 'p1',
  space: { id: 's_wins', slug: 'wins', name: 'Wins', icon: 'trophy', minTier: 'free' },
  author: grace,
  title: 'First paying customer',
  excerpt: 'A real invoice, paid in full.',
  kind: 'win',
  lesson: null,
  pinned: false,
  locked: false,
  edited: false,
  editedAt: null,
  commentCount: 2,
  reactions: { ...emptyReactions(), counts: { like: 3, insightful: 0, celebrate: 0, love: 0 }, total: 3 },
  createdAt: new Date(Date.now() - 3_600_000).toISOString(),
  lastActivityAt: new Date().toISOString(),
  viewer: { canEdit: false, canDelete: false, canModerate: false, canComment: true },
  ...overrides,
});

const fullPost = (overrides: Partial<Post> = {}): Post => ({
  ...summary(),
  body: 'It **happened**. Thank you @ada for the push, and not `@ada` in code.',
  mentions: ['ada'],
  ...overrides,
});

const comment = (overrides: Partial<Comment> = {}): Comment => ({
  id: 'c1',
  postId: 'p1',
  parentId: null,
  author: grace,
  body: 'Charge for the outcome.',
  deleted: false,
  edited: false,
  editedAt: null,
  mentions: [],
  reactions: emptyReactions(),
  createdAt: new Date(Date.now() - 600_000).toISOString(),
  viewer: { canEdit: false, canDelete: false },
  replies: [],
  ...overrides,
});

const page = <T,>(items: T[], nextCursor: string | null = null): Page<T> => ({ items, nextCursor });

const member = (overrides: Partial<MemberSummary> = {}): MemberSummary => ({ ...grace, isFollowing: false, followsYou: false, followerCount: 4, postCount: 7, ...overrides });

describe('FeedPage', () => {
  it('shows the feed and the spaces, and switches to the following feed', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      'GET /api/auth/me': ok(me),
      'GET /api/spaces': ok(SPACES),
      'GET /api/posts': ({ url }) =>
        ok(page(url.searchParams.get('feed') === 'following' ? [] : [summary(), summary({ id: 'p2', title: 'How do I price a workshop?', kind: 'question', pinned: true })])),
    });
    renderApp(<FeedPage />, { path: '/community' });

    expect(await screen.findByRole('heading', { level: 1, name: 'Community' })).toBeInTheDocument();
    const feed = await screen.findByRole('list', { name: 'Posts from every space' });
    expect(within(feed).getByRole('link', { name: 'First paying customer' })).toHaveAttribute('href', '/community/post/p1');
    expect(within(feed).getByRole('link', { name: 'How do I price a workshop?' })).toBeInTheDocument();
    expect(within(feed).getAllByRole('link', { name: "Grace Hopper's profile" })[0]).toHaveAttribute('href', '/u/grace_h');
    expect(within(feed).getAllByRole('link', { name: '2 comments' })[0]).toHaveAttribute('href', '/community/post/p1#comments');

    // Spaces are listed as links; a locked one says which plan it needs.
    const proLounge = screen.getAllByRole('link', { name: /Pro Lounge/ })[0];
    expect(proLounge).toHaveAttribute('href', '/community/s/pro-lounge');
    expect(within(proLounge as HTMLElement).getByRole('img', { name: 'Pro members only' })).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Following' }));
    expect(await screen.findByText('Your following feed is quiet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Find members' })).toHaveAttribute('href', '/members');
    expect(requestsTo(fetchMock, 'GET /api/posts').at(-1)?.url.searchParams.get('feed')).toBe('following');

    await user.click(screen.getByRole('radio', { name: 'Top' }));
    await waitFor(() => expect(requestsTo(fetchMock, 'GET /api/posts').at(-1)?.url.searchParams.get('sort')).toBe('top'));
    expect(screen.getByRole('combobox', { name: 'Top posts from' })).toHaveValue('month');
  });

  it('reacts optimistically and rolls back when the server refuses', async () => {
    const user = userEvent.setup();
    let release: (response: Response) => void = () => undefined;
    const fetchMock = mockApi({
      'GET /api/auth/me': ok(me),
      'GET /api/spaces': ok(SPACES),
      'GET /api/posts': ok(page([summary()])),
      'PUT /api/posts/p1/reactions/like': () => new Promise<Response>((resolve) => (release = resolve)),
      'PUT /api/posts/p1/reactions/love': fail(429, 'rate_limited', 'Too many requests. Please wait a moment and try again.'),
    });
    renderApp(<FeedPage />, { path: '/community' });

    const like = await screen.findByRole('button', { name: 'Like, 3' });
    expect(like).toHaveAttribute('aria-pressed', 'false');
    await user.click(like);
    // The count moves before the server has answered.
    expect(await screen.findByRole('button', { name: 'Like, 4' })).toHaveAttribute('aria-pressed', 'true');
    expect(requestsTo(fetchMock, 'PUT /api/posts/p1/reactions/like')).toHaveLength(1);
    await act(async () => {
      release(ok({ counts: { like: 5, insightful: 0, celebrate: 0, love: 0 }, total: 5, mine: ['like'] }));
    });
    // The server's summary (someone else reacted meanwhile) replaces the guess.
    expect(await screen.findByRole('button', { name: 'Like, 5' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'Love' }));
    await waitFor(() => expect(requestsTo(fetchMock, 'PUT /api/posts/p1/reactions/love')).toHaveLength(1));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Love' })).toHaveAttribute('aria-pressed', 'false'));
  });

  it('publishes a post from the composer and shows field errors first', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      'GET /api/auth/me': ok(me),
      'GET /api/spaces': ok(SPACES),
      'GET /api/posts': ok(page([])),
      'POST /api/posts': ({ body }) => ok(fullPost({ id: 'p9', ...(body as { title: string; body: string }) })),
    });
    renderApp(<FeedPage />, { path: '/community' });

    await user.click(await screen.findByRole('button', { name: 'New post' }));
    const dialog = await screen.findByRole('dialog', { name: 'New post' });
    // Spaces the plan does not include cannot be chosen.
    expect(within(dialog).getByRole('option', { name: 'Pro Lounge (Pro members)' })).toBeDisabled();

    await user.click(within(dialog).getByRole('button', { name: 'Publish' }));
    expect(await within(dialog).findByText('Choose a space for your post')).toBeInTheDocument();
    expect(within(dialog).getByText('Give your post a title of at least 3 characters')).toBeInTheDocument();
    expect(within(dialog).getByText('Write something before you post')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'POST /api/posts')).toHaveLength(0);

    await user.selectOptions(within(dialog).getByLabelText('Space'), 'questions');
    // Questions suggests the matching kind.
    expect(within(dialog).getByLabelText('Kind')).toHaveValue('question');
    await user.type(within(dialog).getByLabelText('Title'), 'How do I price a workshop?');
    await user.type(within(dialog).getByLabelText('Post'), 'Looking for a starting point.');
    await user.click(within(dialog).getByRole('button', { name: 'Publish' }));

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'New post' })).not.toBeInTheDocument());
    expect(requestsTo(fetchMock, 'POST /api/posts')[0]?.body).toEqual({
      space: 'questions',
      kind: 'question',
      title: 'How do I price a workshop?',
      body: 'Looking for a starting point.',
    });
    expect(await screen.findByText('Your post is live')).toBeInTheDocument();
  });

  it('offers new posts from other members without moving the list', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ 'GET /api/auth/me': ok(me), 'GET /api/spaces': ok(SPACES), 'GET /api/posts': ok(page([summary()])) });
    renderApp(<FeedPage />, { path: '/community' });
    await screen.findByRole('link', { name: 'First paying customer' });
    const before = requestsTo(fetchMock, 'GET /api/posts').length;

    act(() => {
      realtime.dispatch({ type: 'community.post.created', data: { postId: 'p5', spaceSlug: 'wins', authorId: me.id } });
    });
    // Your own post (from another tab) is not news.
    expect(screen.queryByRole('button', { name: /^Show/ })).not.toBeInTheDocument();
    act(() => {
      realtime.dispatch({ type: 'community.post.created', data: { postId: 'p6', spaceSlug: 'wins', authorId: 'u_other' } });
    });
    await user.click(await screen.findByRole('button', { name: 'Show 1 new post' }));
    await waitFor(() => expect(requestsTo(fetchMock, 'GET /api/posts').length).toBeGreaterThan(before));
    expect(screen.queryByRole('button', { name: 'Show 1 new post' })).not.toBeInTheDocument();
  });

  it('shows an error state with a retry when the feed fails', async () => {
    mockApi({ 'GET /api/auth/me': ok(me), 'GET /api/spaces': ok(SPACES), 'GET /api/posts': fail(400, 'bad_request', 'The cursor is not valid') });
    renderApp(<FeedPage />, { path: '/community' });
    expect(await screen.findByText('The cursor is not valid')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

describe('SpacePage', () => {
  it('shows one space and asks for its posts', async () => {
    const fetchMock = mockApi({ 'GET /api/auth/me': ok(me), 'GET /api/spaces': ok(SPACES), 'GET /api/posts': ok(page([summary({ pinned: true })])) });
    renderApp(<SpacePage />, { path: '/community/s/wins', route: '/community/s/:spaceSlug' });

    expect(await screen.findByRole('heading', { level: 1, name: 'Wins' })).toBeInTheDocument();
    expect(screen.getByText('Share results, large or small.')).toBeInTheDocument();
    expect(await screen.findByRole('list', { name: 'Posts in Wins' })).toBeInTheDocument();
    expect(screen.getByText('Pinned')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'GET /api/posts')[0]?.url.searchParams.get('space')).toBe('wins');
  });

  it('shows the upgrade prompt for a locked space and never asks for its posts', async () => {
    const fetchMock = mockApi({ 'GET /api/auth/me': ok(me), 'GET /api/spaces': ok(SPACES) });
    renderApp(<SpacePage />, { path: '/community/s/pro-lounge', route: '/community/s/:spaceSlug' });

    expect(await screen.findByRole('heading', { level: 1, name: 'Pro Lounge' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Pro Lounge is part of Pro' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See plans' })).toHaveAttribute('href', '/upgrade?plan=pro');
    expect(screen.queryByRole('button', { name: 'New post' })).not.toBeInTheDocument();
    expect(requestsTo(fetchMock, 'GET /api/posts')).toHaveLength(0);
  });

  it('says so when the space does not exist', async () => {
    mockApi({ 'GET /api/auth/me': ok(me), 'GET /api/spaces': ok(SPACES) });
    renderApp(<SpacePage />, { path: '/community/s/nope', route: '/community/s/:spaceSlug' });
    expect(await screen.findByRole('heading', { level: 1, name: 'This space does not exist' })).toBeInTheDocument();
  });
});

describe('PostPage', () => {
  const routes = (extra: Parameters<typeof mockApi>[0] = {}) =>
    mockApi({
      'GET /api/auth/me': ok(me),
      'GET /api/posts/p1': ok(fullPost()),
      'GET /api/posts/p1/comments': ok(page([comment({ replies: [comment({ id: 'c2', parentId: 'c1', author: { ...grace, id: 'u_me', handle: 'ada', name: 'Ada Lovelace' }, body: 'How do I measure that?', viewer: { canEdit: true, canDelete: true } })] })])),
      ...extra,
    });

  it('renders the post as Markdown with mention links, and its threaded comments', async () => {
    routes();
    renderApp(<PostPage />, { path: '/community/post/p1', route: '/community/post/:postId' });

    expect(await screen.findByRole('heading', { level: 1, name: 'First paying customer' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Wins' })).toHaveAttribute('href', '/community/s/wins');
    // Markdown is rendered (bold), the mention is a profile link, and the same text inside code is left alone.
    expect((await screen.findByText('happened')).tagName).toBe('STRONG');
    expect(await screen.findByRole('link', { name: '@ada' })).toHaveAttribute('href', '/u/ada');
    expect(screen.getByText('@ada', { selector: 'code' })).toBeInTheDocument();

    expect(await screen.findByRole('heading', { level: 2, name: '2 comments' })).toBeInTheDocument();
    const top = await screen.findByRole('article', { name: 'Comment by Grace Hopper' });
    expect(within(top).getByText('Charge for the outcome.')).toBeInTheDocument();
    const replies = screen.getByRole('list', { name: 'Replies to Grace Hopper' });
    expect(within(replies).getByText('How do I measure that?')).toBeInTheDocument();
  });

  it('adds a comment and a reply', async () => {
    const user = userEvent.setup();
    const fetchMock = routes({
      'POST /api/posts/p1/comments': ({ body }) => {
        const input = body as { body: string; parentId?: string };
        return ok(comment({ id: input.parentId ? 'c4' : 'c3', parentId: input.parentId ?? null, body: input.body, author: { ...grace, id: 'u_me', name: 'Ada Lovelace', handle: 'ada' } }));
      },
    });
    renderApp(<PostPage />, { path: '/community/post/p1', route: '/community/post/:postId' });

    const box = await screen.findByLabelText('Add a comment');
    expect(screen.getByRole('button', { name: 'Comment' })).toBeDisabled();
    await user.type(box, 'Congratulations!');
    await user.click(screen.getByRole('button', { name: 'Comment' }));
    await waitFor(() => expect(requestsTo(fetchMock, 'POST /api/posts/p1/comments')[0]?.body).toEqual({ body: 'Congratulations!' }));
    await waitFor(() => expect(box).toHaveValue(''));

    const top = await screen.findByRole('article', { name: 'Comment by Grace Hopper' });
    await user.click(within(top).getByRole('button', { name: 'Reply' }));
    const replyBox = await screen.findByLabelText('Reply to Grace Hopper');
    expect(replyBox).toHaveFocus();
    await user.type(replyBox, 'Agreed.');
    await user.click(within(replyBox.closest('form') as HTMLFormElement).getByRole('button', { name: 'Reply' }));
    await waitFor(() => expect(requestsTo(fetchMock, 'POST /api/posts/p1/comments')[1]?.body).toEqual({ body: 'Agreed.', parentId: 'c1' }));
    await waitFor(() => expect(screen.queryByLabelText('Reply to Grace Hopper')).not.toBeInTheDocument());
  });

  it('reports a post, and says so plainly when reports cannot be delivered', async () => {
    const user = userEvent.setup();
    let available = false;
    const fetchMock = routes({
      'POST /api/reports': () => (available ? ok({ id: 'r1' }) : fail(404, 'not_found', 'Not found')),
    });
    renderApp(<PostPage />, { path: '/community/post/p1', route: '/community/post/:postId' });

    await user.click(await screen.findByRole('button', { name: 'Post actions' }));
    // Someone else's post: no edit, no delete, no moderation.
    expect(screen.queryByRole('menuitem', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Delete' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Lock comments' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: 'Report' }));

    const dialog = await screen.findByRole('dialog', { name: 'Report this post' });
    await user.click(within(dialog).getByRole('radio', { name: 'Harassment or disrespect' }));
    await user.type(within(dialog).getByLabelText(/Details/), 'Personal attack in the second paragraph');
    await user.click(within(dialog).getByRole('button', { name: 'Send report' }));
    expect(await within(dialog).findByText('Reports cannot be sent right now. Please try again in a little while.')).toBeInTheDocument();
    // What was typed is still there for the retry.
    expect(within(dialog).getByLabelText(/Details/)).toHaveValue('Personal attack in the second paragraph');

    available = true;
    await user.click(within(dialog).getByRole('button', { name: 'Send report' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Report this post' })).not.toBeInTheDocument());
    expect(requestsTo(fetchMock, 'POST /api/reports')[1]?.body).toEqual({
      targetType: 'post',
      targetId: 'p1',
      reason: 'Harassment or disrespect: Personal attack in the second paragraph',
    });
    expect(await screen.findByText('Report sent')).toBeInTheDocument();
  });

  describe('Copy link', () => {
    afterEach(() => {
      setPublicUrl(null);
      vi.mocked(shareUrl).mockClear();
    });

    const copy = async (user: ReturnType<typeof userEvent.setup>) => {
      await user.click(await screen.findByRole('button', { name: 'Post actions' }));
      await user.click(screen.getByRole('menuitem', { name: 'Copy link' }));
      expect(await screen.findByText('Link copied')).toBeInTheDocument();
      return navigator.clipboard.readText();
    };

    it("copies the post's address on the community's public address, not the address of the shell", async () => {
      const user = userEvent.setup();
      setPublicUrl('https://community.example.com/');
      routes();
      renderApp(<PostPage />, { path: '/community/post/p1?from=feed#comment-c1', route: '/community/post/:postId' });

      expect(await copy(user)).toBe('https://community.example.com/community/post/p1');
    });

    it('falls back to the page origin in a browser', async () => {
      const user = userEvent.setup();
      routes();
      renderApp(<PostPage />, { path: '/community/post/p1', route: '/community/post/:postId' });

      expect(await copy(user)).toBe(`${window.location.origin}/community/post/p1`);
    });

    it('is not offered where no address would work for anyone else', async () => {
      const user = userEvent.setup();
      // What shareUrl returns inside a shell without a public address: the path alone.
      vi.mocked(shareUrl).mockImplementation((path) => path);
      routes();
      renderApp(<PostPage />, { path: '/community/post/p1', route: '/community/post/:postId' });

      await user.click(await screen.findByRole('button', { name: 'Post actions' }));
      expect(screen.getByRole('menuitem', { name: 'Report' })).toBeInTheDocument();
      expect(screen.queryByRole('menuitem', { name: 'Copy link' })).not.toBeInTheDocument();
      vi.mocked(shareUrl).mockRestore();
    });

    it('shows the link when the clipboard refuses, instead of pointing at an address bar the apps do not have', async () => {
      const user = userEvent.setup();
      setPublicUrl('https://community.example.com');
      vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('denied'));
      routes();
      renderApp(<PostPage />, { path: '/community/post/p1', route: '/community/post/:postId' });

      await user.click(await screen.findByRole('button', { name: 'Post actions' }));
      await user.click(screen.getByRole('menuitem', { name: 'Copy link' }));
      expect(await screen.findByText('Could not copy the link')).toBeInTheDocument();
      expect(screen.getByText('https://community.example.com/community/post/p1')).toBeInTheDocument();
      expect(screen.queryByText(/address bar/)).not.toBeInTheDocument();
    });
  });

  it('lets a moderator lock and delete, and leaves for the space after deleting', async () => {
    const user = userEvent.setup();
    const moderated = fullPost({ viewer: { canEdit: false, canDelete: true, canModerate: true, canComment: true } });
    const fetchMock = routes({
      'GET /api/posts/p1': ok(moderated),
      'PUT /api/posts/p1/moderation': ({ body }) => ok({ ...moderated, ...(body as object) }),
      'DELETE /api/posts/p1': ok({}),
    });
    renderApp(<PostPage />, {
      path: '/community/post/p1',
      route: '/community/post/:postId',
      routes: [{ path: '/community/s/:spaceSlug', element: <p>the space page</p> }],
    });

    await user.click(await screen.findByRole('button', { name: 'Post actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Lock comments' }));
    await waitFor(() => expect(requestsTo(fetchMock, 'PUT /api/posts/p1/moderation')[0]?.body).toEqual({ locked: true }));
    expect(await screen.findByText('Locked')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Post actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    const confirm = await screen.findByRole('dialog', { name: 'Delete this post?' });
    await user.click(within(confirm).getByRole('button', { name: 'Delete post' }));
    expect(await screen.findByText('the space page')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'DELETE /api/posts/p1')).toHaveLength(1);
  });

  it('closes the composer on a locked post and explains a missing or gated post', async () => {
    mockApi({
      'GET /api/auth/me': ok(me),
      'GET /api/posts/p1': ok(fullPost({ locked: true, viewer: { canEdit: false, canDelete: false, canModerate: false, canComment: false } })),
      'GET /api/posts/p1/comments': ok(page([])),
      'GET /api/posts/gone': fail(404, 'not_found', 'Post not found'),
      'GET /api/posts/gated': fail(402, 'upgrade_required', 'Pro Lounge is for Pro members', { requiredTier: 'pro' }),
    });
    const first = renderApp(<PostPage />, { path: '/community/post/p1', route: '/community/post/:postId' });
    expect(await screen.findByText('This post is locked')).toBeInTheDocument();
    expect(screen.queryByLabelText('Add a comment')).not.toBeInTheDocument();
    expect(await screen.findByText('Nobody commented before this post was locked.')).toBeInTheDocument();
    first.unmount();

    const second = renderApp(<PostPage />, { path: '/community/post/gone', route: '/community/post/:postId' });
    expect(await screen.findByRole('heading', { level: 1, name: 'This post is no longer here' })).toBeInTheDocument();
    second.unmount();

    renderApp(<PostPage />, { path: '/community/post/gated', route: '/community/post/:postId' });
    expect(await screen.findByRole('link', { name: 'See plans' })).toHaveAttribute('href', '/upgrade?plan=pro');
  });
});

describe('ProfilePage', () => {
  const profile = (overrides: Partial<MemberProfile> = {}): MemberProfile => ({
    user: grace,
    counts: { posts: 7, comments: 12, followers: 4, following: 2 },
    isMe: false,
    isFollowing: false,
    followsYou: true,
    recentPosts: [],
    ...overrides,
  });

  it('shows the header, the message link, tabs and the slots, and follows optimistically', async () => {
    const user = userEvent.setup();
    let release: (response: Response) => void = () => undefined;
    const fetchMock = mockApi({
      'GET /api/auth/me': ok(me),
      'GET /api/members/grace_h': ok(profile()),
      'GET /api/posts': ok(page([summary()])),
      'PUT /api/members/grace_h/follow': () => new Promise<Response>((resolve) => (release = resolve)),
    });
    renderApp(<ProfilePage />, { path: '/u/grace_h', route: '/u/:handle' });

    expect(await screen.findByRole('heading', { level: 1, name: 'Grace Hopper' })).toBeInTheDocument();
    expect(screen.getByText('Compilers and copywriting')).toBeInTheDocument();
    expect(screen.getByText('Level 4')).toBeInTheDocument();
    expect(screen.getByText('Follows you')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Message' })).toHaveAttribute('href', '/messages?to=grace_h');
    // The slots owned by gamification and learning.
    expect(screen.getByRole('heading', { name: 'Badges' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Learning' })).toBeInTheDocument();

    expect(await screen.findByRole('list', { name: 'Posts by Grace Hopper' })).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'GET /api/posts')[0]?.url.searchParams.get('author')).toBe('grace_h');

    await user.click(screen.getByRole('button', { name: 'Follow Grace Hopper' }));
    // The button and the count change before the server answers.
    expect(await screen.findByRole('button', { name: 'Following Grace Hopper. Press to unfollow' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '5 followers. Show the list' })).toBeInTheDocument();
    await act(async () => {
      release(ok({ following: true, followerCount: 5 }));
    });
    expect(screen.getByRole('button', { name: 'Following Grace Hopper. Press to unfollow' })).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'About' }));
    expect(await screen.findByText('Grace Hopper has not written a bio yet.')).toBeInTheDocument();
    expect(screen.getByText('Member since')).toBeInTheDocument();
  });

  it('rolls the follow back when the server refuses', async () => {
    const user = userEvent.setup();
    mockApi({
      'GET /api/auth/me': ok(me),
      'GET /api/members/grace_h': ok(profile()),
      'GET /api/posts': ok(page([])),
      'PUT /api/members/grace_h/follow': fail(429, 'rate_limited', 'Too many requests. Please wait a moment and try again.'),
    });
    renderApp(<ProfilePage />, { path: '/u/grace_h', route: '/u/:handle' });

    await user.click(await screen.findByRole('button', { name: 'Follow Grace Hopper' }));
    expect(await screen.findByText('Could not follow')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Follow Grace Hopper' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: '4 followers. Show the list' })).toBeInTheDocument();
  });

  it('shows your own profile without follow or message, and a missing member as not found', async () => {
    mockApi({
      'GET /api/auth/me': ok(me),
      'GET /api/members/ada': ok(profile({ user: { ...grace, id: me.id, handle: 'ada', name: 'Ada Lovelace' }, isMe: true, followsYou: false })),
      'GET /api/members/nobody': fail(404, 'not_found', 'Member not found'),
      'GET /api/posts': ok(page([])),
    });
    const own = renderApp(<ProfilePage />, { path: '/u/ada', route: '/u/:handle' });
    expect(await screen.findByRole('link', { name: 'Edit profile' })).toHaveAttribute('href', '/settings/profile');
    expect(screen.queryByRole('link', { name: 'Message' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Follow/ })).not.toBeInTheDocument();
    expect(await screen.findByText('You have not posted yet')).toBeInTheDocument();
    own.unmount();

    renderApp(<ProfilePage />, { path: '/u/nobody', route: '/u/:handle' });
    expect(await screen.findByRole('heading', { level: 1, name: 'No member with that handle' })).toBeInTheDocument();
  });
});

describe('MembersPage', () => {
  it('lists members, searches as you type and filters', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      'GET /api/auth/me': ok(me),
      'GET /api/members': ({ url }) => ok(page(url.searchParams.get('q') === 'zzz' ? [] : [member(), member({ id: 'u_me', handle: 'ada', name: 'Ada Lovelace', headline: '' })])),
    });
    renderApp(<MembersPage />, { path: '/members' });

    const list = await screen.findByRole('list', { name: 'Members' });
    expect(within(list).getByRole('link', { name: 'Grace Hopper' })).toHaveAttribute('href', '/u/grace_h');
    expect(within(list).getAllByText('7 posts · 4 followers')).toHaveLength(2);
    // You cannot follow yourself.
    expect(within(list).getAllByRole('button', { name: /^Follow / })).toHaveLength(1);
    expect(within(list).getByText('You')).toBeInTheDocument();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Plan' }), 'pro');
    await waitFor(() => expect(requestsTo(fetchMock, 'GET /api/members').at(-1)?.url.searchParams.get('tier')).toBe('pro'));
    await user.click(screen.getByRole('radio', { name: 'Following' }));
    await waitFor(() => expect(requestsTo(fetchMock, 'GET /api/members').at(-1)?.url.searchParams.get('scope')).toBe('following'));

    await user.type(screen.getByRole('searchbox', { name: 'Search members' }), 'zzz');
    expect(await screen.findByText('No members match')).toBeInTheDocument();
    const last = requestsTo(fetchMock, 'GET /api/members').at(-1)?.url.searchParams;
    expect(last?.get('q')).toBe('zzz');
    expect(last?.get('tier')).toBe('pro');

    await user.click(screen.getByRole('button', { name: 'Clear search and filters' }));
    expect(await screen.findByRole('list', { name: 'Members' })).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Search members' })).toHaveValue('');
  });
});

describe('LessonDiscussion', () => {
  it('lists the threads of a lesson and posts a new one with the lesson id', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      'GET /api/auth/me': ok(me),
      'GET /api/posts': ok(page([summary({ title: 'Stuck on the second exercise', kind: 'question', commentCount: 0 })])),
      'POST /api/posts': ({ body }) => ok(fullPost({ id: 'p7', ...(body as object), space: { id: 's_q', slug: 'questions', name: 'Questions', icon: 'help', minTier: 'free' } })),
    });
    renderApp(<LessonDiscussion lessonId="offers/offer-statement-basics" lessonTitle="Offer statement basics" />);

    const list = await screen.findByRole('list', { name: 'Posts about Offer statement basics' });
    expect(within(list).getByRole('link', { name: /Stuck on the second exercise/ })).toHaveAttribute('href', '/community/post/p1');
    expect(within(list).getByText('No replies yet')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'GET /api/posts')[0]?.url.searchParams.get('lessonId')).toBe('offers/offer-statement-basics');

    await user.click(screen.getByRole('button', { name: 'Ask or share' }));
    await user.click(screen.getByRole('button', { name: 'Post' }));
    expect(await screen.findByText('Give your post a title of at least 3 characters')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Title'), 'What counts as a lever?');
    await user.type(screen.getByLabelText('Details'), 'The lesson lists four.');
    await user.click(screen.getByRole('button', { name: 'Post' }));

    await waitFor(() =>
      expect(requestsTo(fetchMock, 'POST /api/posts')[0]?.body).toEqual({
        lessonId: 'offers/offer-statement-basics',
        kind: 'question',
        title: 'What counts as a lever?',
        body: 'The lesson lists four.',
      }),
    );
    expect(await screen.findByText('Posted to the discussion')).toBeInTheDocument();
    expect(screen.queryByLabelText('Details')).not.toBeInTheDocument();
  });

  it('invites the first post, and shows the upgrade prompt for a locked lesson', async () => {
    mockApi({ 'GET /api/auth/me': ok(me), 'GET /api/posts': ok(page([])) });
    const empty = renderApp(<LessonDiscussion lessonId="offers/a" lessonTitle="A" />);
    expect(await screen.findByText('No one has posted about this lesson yet')).toBeInTheDocument();
    empty.unmount();

    mockApi({ 'GET /api/auth/me': ok(me), 'GET /api/posts': fail(402, 'upgrade_required', 'This needs the pro plan', { requiredTier: 'pro' }) });
    renderApp(<LessonDiscussion lessonId="offers/b" lessonTitle="B" />);
    expect(await screen.findByRole('link', { name: 'See plans' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ask or share' })).not.toBeInTheDocument();
  });
});

describe('LatestPosts', () => {
  it('lists the newest posts, or invites the first one', async () => {
    const fetchMock = mockApi({ 'GET /api/auth/me': ok(me), 'GET /api/posts': ok(page([summary(), summary({ id: 'p2', title: 'A question', kind: 'question' })])) });
    const filled = renderApp(<LatestPosts />);
    expect(await screen.findByRole('link', { name: /First paying customer/ })).toHaveAttribute('href', '/community/post/p1');
    expect(screen.getByRole('link', { name: /A question/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the feed' })).toHaveAttribute('href', '/community');
    expect(requestsTo(fetchMock, 'GET /api/posts')[0]?.url.searchParams.get('limit')).toBe('4');
    filled.unmount();

    mockApi({ 'GET /api/auth/me': ok(me), 'GET /api/posts': ok(page([])) });
    renderApp(<LatestPosts />);
    expect(await screen.findByText('No conversations yet')).toBeInTheDocument();
  });
});
