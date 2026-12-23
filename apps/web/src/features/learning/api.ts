import {
  type InfiniteData,
  type QueryClient,
  type UseInfiniteQueryResult,
  type UseQueryResult,
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type { Page, SearchHit } from '@guild/shared';
import {
  type BookmarkState,
  type CompleteLessonResult,
  type ContinueLearning,
  LEARNING_REALTIME,
  type LearningPath,
  type LearningProgressMessage,
  type LearningSavedMessage,
  type LessonDetail,
  type LessonLevel,
  type LessonNote,
  type LessonProgress,
  type LessonSearchHit,
  type LibraryOverview,
  type MyLearningStats,
  type PublicLearningStats,
  type QuizResult,
  type Recommendation,
  type SavedBookmark,
  type SavedNote,
  type TrackDetail,
} from '@guild/shared/learning';
import { api, type ApiError } from '@/lib/api.ts';
import { useRealtime, useRealtimeReconnect } from '@/lib/realtime.ts';

/**
 * Data access for the learning feature. Every screen reads through these hooks, so the cache has one shape:
 *   ['learning', 'library' | 'track' | 'lesson' | 'paths' | 'continue' | 'recommendations' | 'stats' | ...]
 * The library never travels whole: an overview of tracks, one track, one lesson, one page of results.
 */
export const learningKeys = {
  all: ['learning'] as const,
  library: ['learning', 'library'] as const,
  track: (trackId: string) => ['learning', 'track', trackId] as const,
  lesson: (lessonId: string) => ['learning', 'lesson', lessonId] as const,
  paths: ['learning', 'paths'] as const,
  continue: ['learning', 'continue'] as const,
  recommendations: (limit: number) => ['learning', 'recommendations', limit] as const,
  stats: ['learning', 'stats'] as const,
  userStats: (userId: string) => ['learning', 'user-stats', userId] as const,
  bookmarks: ['learning', 'bookmarks'] as const,
  notes: ['learning', 'notes'] as const,
  search: (query: string, track: string, level: string, limit: number) => ['learning', 'search', query, track, level, limit] as const,
  communitySearch: (query: string) => ['learning', 'community-search', query] as const,
};

const lessonUrl = (lessonId: string, action = ''): string => `/learning/lessons/${lessonId}${action ? `/${action}` : ''}`;

// --- queries ---------------------------------------------------------------------------------------------------

export function useLibrary(): UseQueryResult<LibraryOverview, ApiError> {
  return useQuery<LibraryOverview, ApiError>({
    queryKey: learningKeys.library,
    queryFn: ({ signal }) => api.get<LibraryOverview>('/learning/library', { signal }),
  });
}

export function useTrack(trackId: string | undefined): UseQueryResult<TrackDetail, ApiError> {
  return useQuery<TrackDetail, ApiError>({
    queryKey: learningKeys.track(trackId ?? ''),
    queryFn: ({ signal }) => api.get<TrackDetail>(`/learning/tracks/${encodeURIComponent(trackId ?? '')}`, { signal }),
    enabled: Boolean(trackId),
  });
}

export function useLesson(lessonId: string | undefined): UseQueryResult<LessonDetail, ApiError> {
  return useQuery<LessonDetail, ApiError>({
    queryKey: learningKeys.lesson(lessonId ?? ''),
    queryFn: ({ signal }) => api.get<LessonDetail>(lessonUrl(lessonId ?? ''), { signal }),
    enabled: Boolean(lessonId),
    // A lesson body only changes when the library is republished: keep it for the whole reading session.
    staleTime: 5 * 60_000,
  });
}

export function usePaths(): UseQueryResult<LearningPath[], ApiError> {
  return useQuery<LearningPath[], ApiError>({
    queryKey: learningKeys.paths,
    queryFn: ({ signal }) => api.get<LearningPath[]>('/learning/paths', { signal }),
  });
}

export function useContinueLearning(): UseQueryResult<ContinueLearning, ApiError> {
  return useQuery<ContinueLearning, ApiError>({
    queryKey: learningKeys.continue,
    queryFn: ({ signal }) => api.get<ContinueLearning>('/learning/continue', { signal }),
  });
}

export function useRecommendations(limit = 6): UseQueryResult<Recommendation[], ApiError> {
  return useQuery<Recommendation[], ApiError>({
    queryKey: learningKeys.recommendations(limit),
    queryFn: ({ signal }) => api.get<Recommendation[]>('/learning/recommendations', { query: { limit }, signal }),
  });
}

export function useMyLearningStats(): UseQueryResult<MyLearningStats, ApiError> {
  return useQuery<MyLearningStats, ApiError>({
    queryKey: learningKeys.stats,
    queryFn: ({ signal }) => api.get<MyLearningStats>('/learning/stats', { signal }),
  });
}

export function useUserLearningStats(userId: string): UseQueryResult<PublicLearningStats, ApiError> {
  return useQuery<PublicLearningStats, ApiError>({
    queryKey: learningKeys.userStats(userId),
    queryFn: ({ signal }) => api.get<PublicLearningStats>(`/users/${encodeURIComponent(userId)}/learning-stats`, { signal }),
    enabled: userId !== '',
  });
}

const SAVED_PAGE_SIZE = 20;

export function useBookmarks(): UseInfiniteQueryResult<InfiniteData<Page<SavedBookmark>>, ApiError> {
  return useInfiniteQuery<Page<SavedBookmark>, ApiError, InfiniteData<Page<SavedBookmark>>, typeof learningKeys.bookmarks, string | null>({
    queryKey: learningKeys.bookmarks,
    queryFn: ({ pageParam, signal }) => api.get<Page<SavedBookmark>>('/learning/bookmarks', { query: { cursor: pageParam, limit: SAVED_PAGE_SIZE }, signal }),
    initialPageParam: null,
    getNextPageParam: (last) => last.nextCursor,
  });
}

export function useNotes(): UseInfiniteQueryResult<InfiniteData<Page<SavedNote>>, ApiError> {
  return useInfiniteQuery<Page<SavedNote>, ApiError, InfiniteData<Page<SavedNote>>, typeof learningKeys.notes, string | null>({
    queryKey: learningKeys.notes,
    queryFn: ({ pageParam, signal }) => api.get<Page<SavedNote>>('/learning/notes', { query: { cursor: pageParam, limit: SAVED_PAGE_SIZE }, signal }),
    initialPageParam: null,
    getNextPageParam: (last) => last.nextCursor,
  });
}

export interface LessonSearchOptions {
  track?: string;
  level?: LessonLevel | '';
  limit?: number;
  enabled?: boolean;
}

/** Full-text search over lessons (and track names). Nothing is requested for fewer than two characters. */
export function useLessonSearch(query: string, { track = '', level = '', limit = 20, enabled = true }: LessonSearchOptions = {}): UseQueryResult<LessonSearchHit[], ApiError> {
  const q = query.trim();
  return useQuery<LessonSearchHit[], ApiError>({
    queryKey: learningKeys.search(q, track, level, limit),
    queryFn: ({ signal }) => api.get<LessonSearchHit[]>('/search/lessons', { query: { q, track, level, limit }, signal }),
    enabled: enabled && q.length >= 2,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

/** Posts, members and spaces from the community feature. That endpoint may not exist or may be down: callers degrade. */
export function useCommunitySearch(query: string, enabled = true): UseQueryResult<SearchHit[], ApiError> {
  const q = query.trim();
  return useQuery<SearchHit[], ApiError>({
    queryKey: learningKeys.communitySearch(q),
    queryFn: async ({ signal }) => {
      const hits = await api.get<unknown>('/search/community', { query: { q }, signal });
      return Array.isArray(hits) ? (hits as SearchHit[]) : [];
    },
    enabled: enabled && q.length >= 2,
    placeholderData: keepPreviousData,
    retry: false,
    staleTime: 60_000,
  });
}

// --- cache upkeep ----------------------------------------------------------------------------------------------

/** Everything derived from progress: refreshed after the member starts, completes or passes something. */
function invalidateProgress(client: QueryClient, trackId: string): void {
  for (const queryKey of [
    learningKeys.library,
    learningKeys.track(trackId),
    learningKeys.paths,
    learningKeys.continue,
    ['learning', 'recommendations'],
    learningKeys.stats,
    ['learning', 'user-stats'],
    ['learning', 'search'],
  ]) {
    void client.invalidateQueries({ queryKey });
  }
}

function patchLesson(client: QueryClient, lessonId: string, patch: (detail: LessonDetail) => LessonDetail): void {
  client.setQueryData<LessonDetail>(learningKeys.lesson(lessonId), (detail) => (detail ? patch(detail) : detail));
}

const withProgress = (detail: LessonDetail, progress: LessonProgress): LessonDetail => ({
  ...detail,
  progress,
  lesson: { ...detail.lesson, state: progress.state, quizPassed: progress.quizPassed },
});

// --- realtime --------------------------------------------------------------------------------------------------

/**
 * The server announces a change on every open stream of the member, the tab that made the change included.
 * That tab has already updated its cache from the response, so it does nothing for the announcement of its own
 * write: one per write, expected from the moment the request leaves until a little after it returns (the
 * announcement and the response travel on different connections and arrive in either order). Not every write
 * is announced (a second completion is not), which is why an expectation expires.
 */
type OwnWrite = LearningProgressMessage['state'] | 'bookmark' | 'note';

/** Long enough for an announcement that trails its response; short, because one that never comes must not hide a real change. */
const ECHO_WAIT_MS = 3000;
/** Per cache (one per signed-in app): "<kind>:<lesson id>" -> the writes whose announcement has not arrived yet. */
const expectedEchoes = new WeakMap<QueryClient, Map<string, { until: number }[]>>();
/** A message is judged once, however many mounted screens are listening. */
const judged = new WeakMap<object, boolean>();

function ownWrite<T>(client: QueryClient, kind: OwnWrite, lessonId: string, request: () => Promise<T>): Promise<T> {
  const expected = expectedEchoes.get(client) ?? new Map<string, { until: number }[]>();
  expectedEchoes.set(client, expected);
  const key = `${kind}:${lessonId}`;
  const expectation = { until: Number.POSITIVE_INFINITY };
  expected.set(key, [...(expected.get(key) ?? []), expectation]);
  return request().finally(() => {
    expectation.until = Date.now() + ECHO_WAIT_MS;
  });
}

function isOwnEcho(client: QueryClient, kind: OwnWrite, lessonId: string, message: object): boolean {
  const known = judged.get(message);
  if (known !== undefined) return known;
  const expected = expectedEchoes.get(client);
  const key = `${kind}:${lessonId}`;
  const waiting = (expected?.get(key) ?? []).filter((expectation) => expectation.until > Date.now());
  const own = waiting.shift() !== undefined;
  if (waiting.length > 0) expected?.set(key, waiting);
  else expected?.delete(key);
  judged.set(message, own);
  return own;
}

/**
 * Keeps learning data fresh when it changes somewhere else: another tab or device (the server pushes
 * `learning.*`), or anything that happened while the realtime stream was down.
 *
 * Each message refreshes only what it changed. In particular a lesson that is open is downloaded again only when
 * something on that lesson changed elsewhere, never for the member's own writes in this tab.
 */
export function useLearningSync(): void {
  const client = useQueryClient();

  useRealtime<LearningProgressMessage>(LEARNING_REALTIME.progress, (data, message) => {
    if (isOwnEcho(client, data.state, data.lessonId, message)) return;
    void client.invalidateQueries({ queryKey: learningKeys.lesson(data.lessonId) });
    invalidateProgress(client, data.trackId);
  });

  useRealtime<LearningSavedMessage>(LEARNING_REALTIME.saved, (data, message) => {
    if (isOwnEcho(client, data.note === undefined ? 'bookmark' : 'note', data.lessonId, message)) return;
    if (data.note === undefined) {
      const { bookmarked } = data;
      patchLesson(client, data.lessonId, (detail) => ({ ...detail, bookmarked }));
      void client.invalidateQueries({ queryKey: learningKeys.bookmarks });
    } else {
      // The text of a note does not travel on the stream: a lesson that is open fetches it.
      if (data.note) void client.invalidateQueries({ queryKey: learningKeys.lesson(data.lessonId) });
      else patchLesson(client, data.lessonId, (detail) => ({ ...detail, note: null }));
      void client.invalidateQueries({ queryKey: learningKeys.notes });
    }
    void client.invalidateQueries({ queryKey: learningKeys.stats });
  });

  // Anything may have been missed while the stream was down.
  useRealtimeReconnect(() => void client.invalidateQueries({ queryKey: learningKeys.all }));
}

// --- mutations -------------------------------------------------------------------------------------------------

export function useStartLesson() {
  const client = useQueryClient();
  return useMutation<LessonProgress, ApiError, { lessonId: string; trackId: string; wasStarted: boolean }>({
    mutationFn: ({ lessonId }) => api.post<LessonProgress>(lessonUrl(lessonId, 'start')),
    onSuccess: (progress, { lessonId, trackId, wasStarted }) => {
      patchLesson(client, lessonId, (detail) => withProgress(detail, progress));
      // Re-opening a lesson only moves it to the front of "continue learning".
      if (wasStarted) void client.invalidateQueries({ queryKey: learningKeys.continue });
      else invalidateProgress(client, trackId);
    },
  });
}

export function useCompleteLesson() {
  const client = useQueryClient();
  return useMutation<CompleteLessonResult, ApiError, { lessonId: string; trackId: string }>({
    mutationFn: ({ lessonId }) => ownWrite(client, 'completed', lessonId, () => api.post<CompleteLessonResult>(lessonUrl(lessonId, 'complete'))),
    onSuccess: (result, { lessonId, trackId }) => {
      patchLesson(client, lessonId, (detail) => withProgress(detail, result.progress));
      invalidateProgress(client, trackId);
    },
  });
}

export function useSubmitQuiz() {
  const client = useQueryClient();
  return useMutation<QuizResult, ApiError, { lessonId: string; trackId: string; answers: number[] }>({
    mutationFn: ({ lessonId, answers }) => ownWrite(client, 'quiz-passed', lessonId, () => api.post<QuizResult>(lessonUrl(lessonId, 'quiz'), { answers })),
    onSuccess: (result, { lessonId, trackId }) => {
      patchLesson(client, lessonId, (detail) => ({ ...withProgress(detail, result.progress), lastQuiz: result }));
      invalidateProgress(client, trackId);
    },
  });
}

export function useSetBookmark() {
  const client = useQueryClient();
  return useMutation<BookmarkState, ApiError, { lessonId: string; bookmarked: boolean }, { previous: boolean | undefined }>({
    mutationFn: ({ lessonId, bookmarked }) =>
      ownWrite(client, 'bookmark', lessonId, () =>
        bookmarked ? api.put<BookmarkState>(lessonUrl(lessonId, 'bookmark')) : api.delete<BookmarkState>(lessonUrl(lessonId, 'bookmark')),
      ),
    // Optimistic: the icon flips at once and flips back if the server refuses.
    onMutate: ({ lessonId, bookmarked }) => {
      const previous = client.getQueryData<LessonDetail>(learningKeys.lesson(lessonId))?.bookmarked;
      patchLesson(client, lessonId, (detail) => ({ ...detail, bookmarked }));
      return { previous };
    },
    onError: (_error, { lessonId }, context) => {
      if (context?.previous !== undefined) {
        const previous = context.previous;
        patchLesson(client, lessonId, (detail) => ({ ...detail, bookmarked: previous }));
      }
    },
    onSuccess: (state) => {
      patchLesson(client, state.lessonId, (detail) => ({ ...detail, bookmarked: state.bookmarked }));
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: learningKeys.bookmarks });
      void client.invalidateQueries({ queryKey: learningKeys.stats });
    },
  });
}

export function useSaveNote() {
  const client = useQueryClient();
  return useMutation<LessonNote, ApiError, { lessonId: string; body: string }>({
    mutationFn: ({ lessonId, body }) => ownWrite(client, 'note', lessonId, () => api.put<LessonNote>(lessonUrl(lessonId, 'note'), { body })),
    onSuccess: (note) => {
      patchLesson(client, note.lessonId, (detail) => ({ ...detail, note }));
      void client.invalidateQueries({ queryKey: learningKeys.notes });
      void client.invalidateQueries({ queryKey: learningKeys.stats });
    },
  });
}

export function useDeleteNote() {
  const client = useQueryClient();
  return useMutation<unknown, ApiError, { lessonId: string }>({
    mutationFn: ({ lessonId }) => ownWrite(client, 'note', lessonId, () => api.delete<unknown>(lessonUrl(lessonId, 'note'))),
    onSuccess: (_result, { lessonId }) => {
      patchLesson(client, lessonId, (detail) => ({ ...detail, note: null }));
      void client.invalidateQueries({ queryKey: learningKeys.notes });
      void client.invalidateQueries({ queryKey: learningKeys.stats });
    },
  });
}
