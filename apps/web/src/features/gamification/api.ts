import { useInfiniteQuery, useQuery, type InfiniteData, type UseInfiniteQueryResult, type UseQueryResult } from '@tanstack/react-query';
import type { Page } from '@guild/shared';
import type { BadgeList, GamificationSummary, Leaderboard, LeaderboardPeriod, UserBadges, XpEntry } from '@guild/shared/gamification';
import { api, type ApiError } from '@/lib/api.ts';
import { useAuth } from '@/lib/auth.tsx';

/**
 * Data access for the gamification feature. Every key starts with "gamification", so one invalidation
 * (`gamificationKeys.all`) refreshes every view after XP, a badge or a level-up arrives over realtime.
 */
export const gamificationKeys = {
  all: ['gamification'] as const,
  summary: (weeklyGoal: number | null) => ['gamification', 'summary', weeklyGoal] as const,
  badges: ['gamification', 'badges'] as const,
  userBadges: (userId: string) => ['gamification', 'user-badges', userId] as const,
  leaderboard: (period: LeaderboardPeriod, limit: number) => ['gamification', 'leaderboard', period, limit] as const,
  xp: ['gamification', 'xp'] as const,
};

/** The signed-in member's level, streak, weekly goal, activity calendar and latest badges. */
export function useSummary(): UseQueryResult<GamificationSummary, ApiError> {
  const { user } = useAuth();
  // The weekly goal is a setting on the account: when it changes, the summary is asked for again.
  const weeklyGoal = user?.settings.weeklyGoal ?? null;
  return useQuery<GamificationSummary, ApiError>({
    queryKey: gamificationKeys.summary(weeklyGoal),
    queryFn: ({ signal }) => api.get<GamificationSummary>('/gamification/me', { signal }),
    enabled: user !== null,
  });
}

/** Every badge with the signed-in member's progress. */
export function useBadgeList(): UseQueryResult<BadgeList, ApiError> {
  return useQuery<BadgeList, ApiError>({
    queryKey: gamificationKeys.badges,
    queryFn: ({ signal }) => api.get<BadgeList>('/gamification/badges', { signal }),
  });
}

/** The badges any member has earned. */
export function useUserBadges(userId: string): UseQueryResult<UserBadges, ApiError> {
  return useQuery<UserBadges, ApiError>({
    queryKey: gamificationKeys.userBadges(userId),
    queryFn: ({ signal }) => api.get<UserBadges>(`/users/${encodeURIComponent(userId)}/badges`, { signal }),
    enabled: userId !== '',
  });
}

export function useLeaderboard(period: LeaderboardPeriod, limit: number): UseQueryResult<Leaderboard, ApiError> {
  return useQuery<Leaderboard, ApiError>({
    queryKey: gamificationKeys.leaderboard(period, limit),
    queryFn: ({ signal }) => api.get<Leaderboard>('/gamification/leaderboard', { query: { period, limit }, signal }),
  });
}

/** The member's XP history, newest first, one page at a time. */
export function useXpHistory(pageSize = 10): UseInfiniteQueryResult<InfiniteData<Page<XpEntry>>, ApiError> {
  return useInfiniteQuery<Page<XpEntry>, ApiError, InfiniteData<Page<XpEntry>>, typeof gamificationKeys.xp, string | null>({
    queryKey: gamificationKeys.xp,
    queryFn: ({ pageParam, signal }) => api.get<Page<XpEntry>>('/gamification/xp', { query: { limit: pageSize, cursor: pageParam }, signal }),
    initialPageParam: null,
    getNextPageParam: (last) => last.nextCursor,
  });
}
