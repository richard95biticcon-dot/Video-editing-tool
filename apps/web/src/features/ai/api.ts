import { useLayoutEffect, useRef } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient, type InfiniteData, type QueryClient, type UseInfiniteQueryResult, type UseQueryResult } from '@tanstack/react-query';
import type { Page } from '@guild/shared';
import type {
  AiAdminConnection,
  AiErrorDetails,
  AiLessonOption,
  AiStatus,
  AiToolId,
  AiToolRun,
  AiUsageSummary,
  CoachConversation,
  CoachConversationDetail,
  CreditLedgerEntry,
} from '@guild/shared/ai';
import { api, isApiError, type ApiError } from '@/lib/api.ts';
import { useAuth } from '@/lib/auth.tsx';
import { useRealtime, useRealtimeReconnect } from '@/lib/realtime.ts';

/** Query keys of the AI feature. Everything starts with "ai". */
export const aiKeys = {
  all: ['ai'] as const,
  status: ['ai', 'status'] as const,
  conversations: ['ai', 'conversations'] as const,
  conversationList: (lessonId?: string) => ['ai', 'conversations', lessonId ?? 'all'] as const,
  conversation: (id: string) => ['ai', 'conversation', id] as const,
  ledger: ['ai', 'ledger'] as const,
  usage: (days: number) => ['ai', 'usage', days] as const,
  adminConnection: ['ai', 'admin', 'connection'] as const,
  toolRuns: (toolId: AiToolId) => ['ai', 'tools', toolId, 'runs'] as const,
  toolRun: (id: string) => ['ai', 'tools', 'run', id] as const,
  lessons: (trackId: string) => ['ai', 'lessons', trackId] as const,
};

/** Status responses whose balance has been written through to the signed-in member. */
const writtenThrough = new WeakSet<AiStatus>();

/**
 * Which connection the member's next request uses, their credits and whether the tools are open to them.
 *
 * The balance every screen shows lives on the signed-in member. A status response carries the balance as the
 * server has it at that moment (asking for the status is also what applies the monthly top-up), so each
 * response is written through to the member. Without that, a top-up whose realtime event was missed would
 * leave the coach saying "out of credits" next to a full balance.
 */
export function useAiStatus(): UseQueryResult<AiStatus, ApiError> {
  const queryClient = useQueryClient();
  const { user, patchUser } = useAuth();
  // The balance and the plan live on the member: when they change, the status changed too.
  useRealtime('me.updated', () => void queryClient.invalidateQueries({ queryKey: aiKeys.status }));
  useRealtimeReconnect(() => void queryClient.invalidateQueries({ queryKey: aiKeys.status }));
  const query = useQuery<AiStatus, ApiError>({
    queryKey: aiKeys.status,
    queryFn: ({ signal }) => api.get<AiStatus>('/ai/status', { signal }),
  });

  const known = useRef<number | null>(null);
  known.current = user?.aiCredits ?? null;
  const status = query.data;
  // Before the browser paints, so no screen shows "out of credits" for a moment next to a balance that is full.
  useLayoutEffect(() => {
    // Each response once, when it arrives: a cached status shown again later must not overwrite a newer balance.
    if (!status || writtenThrough.has(status)) return;
    writtenThrough.add(status);
    if (known.current !== null && known.current !== status.credits.balance) patchUser({ aiCredits: status.credits.balance });
  }, [status, patchUser]);
  return query;
}

export function useConversations(lessonId?: string, options: { enabled?: boolean } = {}): UseInfiniteQueryResult<InfiniteData<Page<CoachConversation>>, ApiError> {
  return useInfiniteQuery<Page<CoachConversation>, ApiError, InfiniteData<Page<CoachConversation>>, readonly unknown[], string | null>({
    queryKey: aiKeys.conversationList(lessonId),
    queryFn: ({ pageParam, signal }) => api.get<Page<CoachConversation>>('/ai/conversations', { query: { lessonId, cursor: pageParam, limit: 20 }, signal }),
    initialPageParam: null,
    getNextPageParam: (last) => last.nextCursor,
    enabled: options.enabled ?? true,
  });
}

export function useConversation(id: string | null): UseQueryResult<CoachConversationDetail, ApiError> {
  return useQuery<CoachConversationDetail, ApiError>({
    queryKey: aiKeys.conversation(id ?? 'none'),
    queryFn: ({ signal }) => api.get<CoachConversationDetail>(`/ai/conversations/${id}`, { signal }),
    enabled: id !== null,
  });
}

export function useCreditLedger(): UseInfiniteQueryResult<InfiniteData<Page<CreditLedgerEntry>>, ApiError> {
  return useInfiniteQuery<Page<CreditLedgerEntry>, ApiError, InfiniteData<Page<CreditLedgerEntry>>, readonly unknown[], string | null>({
    queryKey: aiKeys.ledger,
    queryFn: ({ pageParam, signal }) => api.get<Page<CreditLedgerEntry>>('/ai/credits/ledger', { query: { cursor: pageParam, limit: 15 }, signal }),
    initialPageParam: null,
    getNextPageParam: (last) => last.nextCursor,
  });
}

export function useAiUsage(days: number): UseQueryResult<AiUsageSummary, ApiError> {
  return useQuery<AiUsageSummary, ApiError>({
    queryKey: aiKeys.usage(days),
    queryFn: ({ signal }) => api.get<AiUsageSummary>('/ai/usage', { query: { days }, signal }),
  });
}

export function useAdminConnection(enabled: boolean): UseQueryResult<AiAdminConnection, ApiError> {
  return useQuery<AiAdminConnection, ApiError>({
    queryKey: aiKeys.adminConnection,
    queryFn: ({ signal }) => api.get<AiAdminConnection>('/ai/admin/connection', { signal }),
    enabled,
  });
}

export function useToolRuns<T extends AiToolId>(toolId: T): UseQueryResult<Page<AiToolRun<T>>, ApiError> {
  return useQuery<Page<AiToolRun<T>>, ApiError>({
    queryKey: aiKeys.toolRuns(toolId),
    queryFn: ({ signal }) => api.get<Page<AiToolRun<T>>>(`/ai/tools/${toolId}/runs`, { query: { limit: 10 }, signal }),
  });
}

export function useLessonOptions(trackId: string): UseQueryResult<AiLessonOption[], ApiError> {
  return useQuery<AiLessonOption[], ApiError>({
    queryKey: aiKeys.lessons(trackId),
    queryFn: ({ signal }) => api.get<AiLessonOption[]>('/ai/lessons', { query: { trackId }, signal }),
    enabled: trackId !== '',
    staleTime: 5 * 60_000,
  });
}

/** After anything that spent credits or changed the connection: refetch what shows balances and history. */
export function refreshAiAccount(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: aiKeys.status });
  void queryClient.invalidateQueries({ queryKey: aiKeys.ledger });
  void queryClient.invalidateQueries({ queryKey: ['ai', 'usage'] });
}

/**
 * What kind of AI problem an error is, so every screen shows the same state for it.
 * "invalid_key" is the member's own key; "community_key_rejected" is the community's, which only an admin can fix.
 */
export type AiProblem = 'not_set_up' | 'invalid_key' | 'community_key_rejected' | 'out_of_credits' | 'upgrade' | 'busy' | 'other';

export function aiProblemOf(error: unknown): AiProblem {
  if (isApiError(error, 'insufficient_credits')) return 'out_of_credits';
  if (isApiError(error, 'upgrade_required')) return 'upgrade';
  // A reply already under way in this conversation, or credits set aside for another request still running.
  if (isApiError(error, 'rate_limited') || isApiError(error, 'conflict')) return 'busy';
  if (isApiError(error, 'ai_not_configured')) {
    const details = error.details as Partial<AiErrorDetails> | undefined;
    if (details?.reason !== 'invalid_key') return 'not_set_up';
    // Whose key was rejected decides who can do something about it.
    return details.connection === 'own' ? 'invalid_key' : 'community_key_rejected';
  }
  return 'other';
}

/** The balance a failure reports when the failed attempt was still charged; null when it says nothing about it. */
export function balanceAfterFailure(error: unknown): number | null {
  if (!isApiError(error)) return null;
  const details = error.details as Partial<AiErrorDetails> | undefined;
  return details?.connection === 'platform' && typeof details.balance === 'number' ? details.balance : null;
}
