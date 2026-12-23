import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './api.ts';

/** Retry only what can succeed on a second attempt: network failures and 5xx, never a 4xx. */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && !error.transient) return false;
  return failureCount < 2;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        retry: shouldRetry,
        retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

/** The app-wide client. Tests create their own with createQueryClient(). */
export const queryClient = createQueryClient();

/** Query keys owned by the foundation. Features namespace their own keys by feature name. */
export const queryKeys = {
  me: ['auth', 'me'] as const,
  config: ['config'] as const,
  catalog: ['catalog'] as const,
};
