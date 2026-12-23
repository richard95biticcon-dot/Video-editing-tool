import {
  type InfiniteData,
  type QueryClient,
  type UseInfiniteQueryResult,
  type UseQueryResult,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type { Page } from '@guild/shared';
import {
  type Comment,
  type CreateCommentInput,
  type CreatePostInput,
  type CreateSpaceInput,
  type FollowState,
  type MemberListQuery,
  type MemberProfile,
  type MemberSummary,
  type ModeratePostInput,
  type Post,
  type PostListQuery,
  type PostSummary,
  type Reaction,
  type ReactionSummary,
  type Space,
  type UpdatePostInput,
  type UpdateSpaceInput,
  toggleReaction,
} from '@guild/shared/community';
import { type ApiError, api } from '@/lib/api.ts';

/**
 * The community feature's data layer: query keys, queries and mutations. Reactions and follows update the
 * cache optimistically and roll back if the server refuses; everything else invalidates and refetches.
 */

export type PostFilters = Omit<PostListQuery, 'cursor' | 'limit'> & { limit?: number };
export type MemberFilters = Omit<MemberListQuery, 'cursor' | 'limit'> & { limit?: number };

export const communityKeys = {
  all: ['community'] as const,
  spaces: ['community', 'spaces'] as const,
  posts: ['community', 'posts'] as const,
  postList: (filters: PostFilters) => ['community', 'posts', filters] as const,
  post: (id: string) => ['community', 'post', id] as const,
  comments: (postId: string) => ['community', 'comments', postId] as const,
  members: ['community', 'members'] as const,
  memberList: (filters: MemberFilters) => ['community', 'members', filters] as const,
  profiles: ['community', 'profile'] as const,
  profile: (handle: string) => ['community', 'profile', handle.toLowerCase()] as const,
  connections: (handle: string, direction: 'followers' | 'following') => ['community', 'connections', handle.toLowerCase(), direction] as const,
};

type Pages<T> = InfiniteData<Page<T>, string | undefined>;

const mapPages = <T>(data: Pages<T> | undefined, change: (item: T) => T): Pages<T> | undefined =>
  data ? { ...data, pages: data.pages.map((page) => ({ ...page, items: page.items.map(change) })) } : data;

// ---------------------------------------------------------------------------
// Spaces
// ---------------------------------------------------------------------------

export function useSpaces(): UseQueryResult<Space[], ApiError> {
  return useQuery<Space[], ApiError>({
    queryKey: communityKeys.spaces,
    queryFn: ({ signal }) => api.get<Space[]>('/spaces', { signal }),
    staleTime: 60_000,
  });
}

export function useSaveSpace(slug?: string) {
  const queryClient = useQueryClient();
  return useMutation<Space, ApiError, CreateSpaceInput | UpdateSpaceInput>({
    mutationFn: (input) => (slug ? api.patch<Space>(`/spaces/${slug}`, input) : api.post<Space>('/spaces', input)),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: communityKeys.spaces });
      void queryClient.invalidateQueries({ queryKey: communityKeys.posts });
    },
  });
}

// ---------------------------------------------------------------------------
// Posts
// ---------------------------------------------------------------------------

export function usePostFeed(filters: PostFilters, options: { enabled?: boolean } = {}): UseInfiniteQueryResult<Pages<PostSummary>, ApiError> {
  return useInfiniteQuery<Page<PostSummary>, ApiError, Pages<PostSummary>, readonly unknown[], string | undefined>({
    queryKey: communityKeys.postList(filters),
    queryFn: ({ pageParam, signal }) => api.get<Page<PostSummary>>('/posts', { query: { ...filters, cursor: pageParam }, signal }),
    initialPageParam: undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: options.enabled ?? true,
  });
}

export function usePost(id: string): UseQueryResult<Post, ApiError> {
  return useQuery<Post, ApiError>({
    queryKey: communityKeys.post(id),
    queryFn: ({ signal }) => api.get<Post>(`/posts/${encodeURIComponent(id)}`, { signal }),
  });
}

/** Applies a change to one post wherever it is cached: its own page, every feed and every profile. */
function patchPost(queryClient: QueryClient, postId: string, change: (post: PostSummary) => PostSummary): void {
  const apply = <T extends PostSummary>(post: T): T => (post.id === postId ? ({ ...post, ...change(post) } as T) : post);
  queryClient.setQueryData<Post>(communityKeys.post(postId), (post) => (post ? apply(post) : post));
  queryClient.setQueriesData<Pages<PostSummary>>({ queryKey: communityKeys.posts }, (data) => mapPages(data, apply));
  queryClient.setQueriesData<MemberProfile>({ queryKey: communityKeys.profiles }, (profile) =>
    profile ? { ...profile, recentPosts: profile.recentPosts.map(apply) } : profile,
  );
}

function invalidatePostLists(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: communityKeys.posts });
  void queryClient.invalidateQueries({ queryKey: communityKeys.spaces });
  void queryClient.invalidateQueries({ queryKey: communityKeys.profiles });
}

export function useCreatePost() {
  const queryClient = useQueryClient();
  return useMutation<Post, ApiError, CreatePostInput>({
    mutationFn: (input) => api.post<Post>('/posts', input),
    onSuccess: (post) => {
      queryClient.setQueryData(communityKeys.post(post.id), post);
      invalidatePostLists(queryClient);
    },
  });
}

export function useUpdatePost(postId: string) {
  const queryClient = useQueryClient();
  return useMutation<Post, ApiError, UpdatePostInput>({
    mutationFn: (input) => api.patch<Post>(`/posts/${postId}`, input),
    onSuccess: (post) => {
      queryClient.setQueryData(communityKeys.post(post.id), post);
      invalidatePostLists(queryClient);
    },
  });
}

export function useModeratePost(postId: string) {
  const queryClient = useQueryClient();
  return useMutation<Post, ApiError, ModeratePostInput>({
    mutationFn: (input) => api.put<Post>(`/posts/${postId}/moderation`, input),
    onSuccess: (post) => {
      queryClient.setQueryData(communityKeys.post(post.id), post);
      invalidatePostLists(queryClient);
    },
  });
}

export function useDeletePost(postId: string) {
  const queryClient = useQueryClient();
  return useMutation<unknown, ApiError, void>({
    mutationFn: () => api.delete(`/posts/${postId}`),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: communityKeys.post(postId) });
      queryClient.removeQueries({ queryKey: communityKeys.comments(postId) });
      invalidatePostLists(queryClient);
    },
  });
}

// ---------------------------------------------------------------------------
// Reactions (optimistic)
// ---------------------------------------------------------------------------

export interface ReactionChange {
  reaction: Reaction;
  on: boolean;
}

export function usePostReaction(postId: string) {
  const queryClient = useQueryClient();
  return useMutation<ReactionSummary, ApiError, ReactionChange, { revert: ReactionChange }>({
    mutationFn: ({ reaction, on }) => api.request<ReactionSummary>(`/posts/${postId}/reactions/${reaction}`, { method: on ? 'PUT' : 'DELETE' }),
    onMutate: ({ reaction, on }) => {
      patchPost(queryClient, postId, (post) => ({ ...post, reactions: toggleReaction(post.reactions, reaction, on) }));
      return { revert: { reaction, on: !on } };
    },
    onError: (_error, _change, context) => {
      if (!context) return;
      patchPost(queryClient, postId, (post) => ({ ...post, reactions: toggleReaction(post.reactions, context.revert.reaction, context.revert.on) }));
    },
    // The server's summary also carries what other members did in the meantime.
    onSuccess: (reactions) => patchPost(queryClient, postId, (post) => ({ ...post, reactions })),
  });
}

function patchComment(queryClient: QueryClient, postId: string, commentId: string, change: (comment: Comment) => Comment): void {
  const apply = (comment: Comment): Comment => {
    if (comment.id === commentId) return change(comment);
    return comment.replies.length > 0 ? { ...comment, replies: comment.replies.map(apply) } : comment;
  };
  queryClient.setQueryData<Pages<Comment>>(communityKeys.comments(postId), (data) => mapPages(data, apply));
}

export function useCommentReaction(postId: string) {
  const queryClient = useQueryClient();
  return useMutation<ReactionSummary, ApiError, ReactionChange & { commentId: string }>({
    mutationFn: ({ commentId, reaction, on }) =>
      api.request<ReactionSummary>(`/comments/${commentId}/reactions/${reaction}`, { method: on ? 'PUT' : 'DELETE' }),
    onMutate: ({ commentId, reaction, on }) => {
      patchComment(queryClient, postId, commentId, (comment) => ({ ...comment, reactions: toggleReaction(comment.reactions, reaction, on) }));
    },
    onError: (_error, { commentId, reaction, on }) => {
      patchComment(queryClient, postId, commentId, (comment) => ({ ...comment, reactions: toggleReaction(comment.reactions, reaction, !on) }));
    },
    onSuccess: (reactions, { commentId }) => patchComment(queryClient, postId, commentId, (comment) => ({ ...comment, reactions })),
  });
}

// ---------------------------------------------------------------------------
// Comments
// ---------------------------------------------------------------------------

export function useComments(postId: string): UseInfiniteQueryResult<Pages<Comment>, ApiError> {
  return useInfiniteQuery<Page<Comment>, ApiError, Pages<Comment>, readonly unknown[], string | undefined>({
    queryKey: communityKeys.comments(postId),
    queryFn: ({ pageParam, signal }) => api.get<Page<Comment>>(`/posts/${encodeURIComponent(postId)}/comments`, { query: { cursor: pageParam }, signal }),
    initialPageParam: undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

function afterCommentChange(queryClient: QueryClient, postId: string, countDelta: number): void {
  if (countDelta !== 0) patchPost(queryClient, postId, (post) => ({ ...post, commentCount: Math.max(0, post.commentCount + countDelta) }));
  void queryClient.invalidateQueries({ queryKey: communityKeys.comments(postId) });
}

export function useCreateComment(postId: string) {
  const queryClient = useQueryClient();
  return useMutation<Comment, ApiError, CreateCommentInput>({
    mutationFn: (input) => api.post<Comment>(`/posts/${postId}/comments`, input),
    onSuccess: (comment) => {
      // Show the new comment at once (when its place in the thread is already loaded), then reconcile.
      queryClient.setQueryData<Pages<Comment>>(communityKeys.comments(postId), (data) => {
        if (!data) return data;
        if (comment.parentId !== null) {
          return mapPages(data, (item) => (item.id === comment.parentId ? { ...item, replies: [...item.replies, comment] } : item));
        }
        const lastIndex = data.pages.length - 1;
        const last = data.pages[lastIndex];
        if (!last || last.nextCursor !== null) return data;
        return { ...data, pages: [...data.pages.slice(0, lastIndex), { ...last, items: [...last.items, comment] }] };
      });
      afterCommentChange(queryClient, postId, 1);
    },
  });
}

export function useUpdateComment(postId: string) {
  const queryClient = useQueryClient();
  return useMutation<Comment, ApiError, { commentId: string; body: string }>({
    mutationFn: ({ commentId, body }) => api.patch<Comment>(`/comments/${commentId}`, { body }),
    onSuccess: (updated) => {
      patchComment(queryClient, postId, updated.id, (comment) => ({ ...updated, replies: comment.replies }));
    },
  });
}

export function useDeleteComment(postId: string) {
  const queryClient = useQueryClient();
  return useMutation<unknown, ApiError, { commentId: string }>({
    mutationFn: ({ commentId }) => api.delete(`/comments/${commentId}`),
    onSuccess: () => afterCommentChange(queryClient, postId, -1),
  });
}

// ---------------------------------------------------------------------------
// Members, profiles and follows
// ---------------------------------------------------------------------------

export function useMembers(filters: MemberFilters, options: { enabled?: boolean } = {}): UseInfiniteQueryResult<Pages<MemberSummary>, ApiError> {
  return useInfiniteQuery<Page<MemberSummary>, ApiError, Pages<MemberSummary>, readonly unknown[], string | undefined>({
    queryKey: communityKeys.memberList(filters),
    queryFn: ({ pageParam, signal }) => api.get<Page<MemberSummary>>('/members', { query: { ...filters, cursor: pageParam }, signal }),
    initialPageParam: undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: options.enabled ?? true,
    placeholderData: (previous) => previous,
  });
}

export function useConnections(handle: string, direction: 'followers' | 'following', enabled: boolean): UseInfiniteQueryResult<Pages<MemberSummary>, ApiError> {
  return useInfiniteQuery<Page<MemberSummary>, ApiError, Pages<MemberSummary>, readonly unknown[], string | undefined>({
    queryKey: communityKeys.connections(handle, direction),
    queryFn: ({ pageParam, signal }) => api.get<Page<MemberSummary>>(`/members/${encodeURIComponent(handle)}/${direction}`, { query: { cursor: pageParam }, signal }),
    initialPageParam: undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled,
  });
}

export function useProfile(handle: string): UseQueryResult<MemberProfile, ApiError> {
  return useQuery<MemberProfile, ApiError>({
    queryKey: communityKeys.profile(handle),
    queryFn: ({ signal }) => api.get<MemberProfile>(`/members/${encodeURIComponent(handle)}`, { signal }),
  });
}

/** Applies a follow or unfollow of one member to every cached list and profile. */
function patchFollow(queryClient: QueryClient, target: { id: string; handle: string }, following: boolean, followerCount?: number): void {
  const apply = (member: MemberSummary): MemberSummary => {
    if (member.id !== target.id || (member.isFollowing === following && followerCount === undefined)) return member;
    const delta = member.isFollowing === following ? 0 : following ? 1 : -1;
    return { ...member, isFollowing: following, followerCount: followerCount ?? Math.max(0, member.followerCount + delta) };
  };
  queryClient.setQueriesData<Pages<MemberSummary>>({ queryKey: communityKeys.members }, (data) => mapPages(data, apply));
  queryClient.setQueriesData<Pages<MemberSummary>>({ queryKey: ['community', 'connections'] }, (data) => mapPages(data, apply));
  queryClient.setQueryData<MemberProfile>(communityKeys.profile(target.handle), (profile) => {
    if (!profile) return profile;
    const delta = profile.isFollowing === following ? 0 : following ? 1 : -1;
    return {
      ...profile,
      isFollowing: following,
      counts: { ...profile.counts, followers: followerCount ?? Math.max(0, profile.counts.followers + delta) },
    };
  });
}

export function useFollow(target: { id: string; handle: string }) {
  const queryClient = useQueryClient();
  return useMutation<FollowState, ApiError, boolean>({
    mutationFn: (follow) => api.request<FollowState>(`/members/${target.handle}/follow`, { method: follow ? 'PUT' : 'DELETE' }),
    onMutate: (follow) => patchFollow(queryClient, target, follow),
    onError: (_error, follow) => patchFollow(queryClient, target, !follow),
    onSuccess: (state) => {
      patchFollow(queryClient, target, state.following, state.followerCount);
      // The following feed and the viewer's own counts change with every follow.
      void queryClient.invalidateQueries({ queryKey: communityKeys.posts, predicate: (query) => (query.queryKey[2] as PostFilters | undefined)?.feed === 'following' });
      void queryClient.invalidateQueries({ queryKey: communityKeys.profiles, predicate: (query) => query.queryKey[2] !== target.handle.toLowerCase() });
    },
  });
}

// ---------------------------------------------------------------------------
// Reports (implemented by the admin module)
// ---------------------------------------------------------------------------

export type ReportTarget = 'post' | 'comment' | 'user';

export function useReport() {
  return useMutation<unknown, ApiError, { targetType: ReportTarget; targetId: string; reason: string }>({
    mutationFn: (input) => api.post('/reports', input),
  });
}
