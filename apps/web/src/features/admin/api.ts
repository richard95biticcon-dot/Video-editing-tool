import { useInfiniteQuery, useQuery, useQueryClient, type InfiniteData, type QueryClient, type UseInfiniteQueryResult, type UseQueryResult } from '@tanstack/react-query';
import type { Page, SiteSettings } from '@guild/shared';
import type {
  AdminMember,
  AdminMemberDetail,
  AdminOverview,
  Announcement,
  AuditEntry,
  AuditListQuery,
  ContentHealth,
  MemberListQuery,
  OverviewRange,
  PlatformSettings,
  Report,
  ReportCounts,
  ReportListQuery,
} from '@guild/shared/admin';
import type { AdminMembership, CodeListQuery, CodeRedemption, InviteCode, PriceReport } from '@guild/shared/billing';
import { api, type ApiError, type QueryParams } from '@/lib/api.ts';
import { useRealtime, useRealtimeReconnect } from '@/lib/realtime.ts';

/** Every query of the admin console lives under ['admin', ...], so one invalidation refreshes a whole area. */
export const adminKeys = {
  all: ['admin'] as const,
  overview: (days: OverviewRange) => ['admin', 'overview', days] as const,
  members: ['admin', 'members'] as const,
  memberList: (query: MemberListQuery) => ['admin', 'members', 'list', query] as const,
  member: (id: string) => ['admin', 'members', 'detail', id] as const,
  membership: (id: string) => ['admin', 'members', 'membership', id] as const,
  reports: ['admin', 'reports'] as const,
  reportList: (query: ReportListQuery) => ['admin', 'reports', 'list', query] as const,
  reportCounts: ['admin', 'reports', 'counts'] as const,
  reportedPost: (id: string) => ['admin', 'reports', 'post', id] as const,
  reportedComment: (id: string) => ['admin', 'reports', 'comment', id] as const,
  codes: ['admin', 'codes'] as const,
  codeList: (query: CodeListQuery) => ['admin', 'codes', 'list', query] as const,
  redemptions: (id: string) => ['admin', 'codes', 'redemptions', id] as const,
  content: ['admin', 'content'] as const,
  settings: ['admin', 'settings'] as const,
  site: ['admin', 'site'] as const,
  prices: ['admin', 'prices'] as const,
  announcements: ['admin', 'announcements'] as const,
  audit: ['admin', 'audit'] as const,
  auditList: (query: AuditListQuery) => ['admin', 'audit', 'list', query] as const,
};

type PageResult<T> = UseInfiniteQueryResult<InfiniteData<Page<T>, string | undefined>, ApiError>;

/** A cursor-paginated list (Page<T>) as an infinite query. */
function usePagedQuery<T>(queryKey: readonly unknown[], path: string, query: QueryParams, enabled = true): PageResult<T> {
  return useInfiniteQuery<Page<T>, ApiError, InfiniteData<Page<T>, string | undefined>, readonly unknown[], string | undefined>({
    queryKey,
    queryFn: ({ pageParam, signal }) => api.get<Page<T>>(path, { query: { ...query, cursor: pageParam }, signal }),
    initialPageParam: undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled,
  });
}

export const flatten = <T,>(data: InfiniteData<Page<T>, unknown> | undefined): T[] => data?.pages.flatMap((page) => page.items) ?? [];

export function useOverview(days: OverviewRange): UseQueryResult<AdminOverview, ApiError> {
  return useQuery<AdminOverview, ApiError>({
    queryKey: adminKeys.overview(days),
    queryFn: ({ signal }) => api.get<AdminOverview>('/admin/overview', { query: { days }, signal }),
  });
}

export function useMembers(query: MemberListQuery): PageResult<AdminMember> {
  return usePagedQuery<AdminMember>(adminKeys.memberList(query), '/admin/members', { ...query, limit: 30 });
}

export function useMember(id: string): UseQueryResult<AdminMemberDetail, ApiError> {
  return useQuery<AdminMemberDetail, ApiError>({
    queryKey: adminKeys.member(id),
    queryFn: ({ signal }) => api.get<AdminMemberDetail>(`/admin/members/${encodeURIComponent(id)}`, { signal }),
  });
}

/** One member's plan as billing sees it: subscriptions, grants and what they add up to. */
export function useMemberMembership(id: string): UseQueryResult<AdminMembership, ApiError> {
  return useQuery<AdminMembership, ApiError>({
    queryKey: adminKeys.membership(id),
    queryFn: ({ signal }) => api.get<AdminMembership>(`/billing/members/${encodeURIComponent(id)}`, { signal }),
  });
}

export function useReports(query: ReportListQuery): PageResult<Report> {
  return usePagedQuery<Report>(adminKeys.reportList(query), '/admin/reports', { ...query, limit: 20 });
}

export function useReportCounts(): UseQueryResult<ReportCounts, ApiError> {
  return useQuery<ReportCounts, ApiError>({
    queryKey: adminKeys.reportCounts,
    queryFn: ({ signal }) => api.get<ReportCounts>('/admin/reports/counts', { signal }),
  });
}

/** Keeps the moderation queue and its badge current: staff are told when a report arrives or is closed. */
export function useReportsLive(): void {
  const queryClient = useQueryClient();
  const refetch = (): void => void queryClient.invalidateQueries({ queryKey: adminKeys.reports });
  useRealtime('admin.*', refetch);
  useRealtimeReconnect(refetch);
}

export function useCodes(query: CodeListQuery): PageResult<InviteCode> {
  return usePagedQuery<InviteCode>(adminKeys.codeList(query), '/billing/codes', { ...query, limit: 30 });
}

export function useRedemptions(codeId: string | null): UseQueryResult<CodeRedemption[], ApiError> {
  return useQuery<CodeRedemption[], ApiError>({
    queryKey: adminKeys.redemptions(codeId ?? ''),
    queryFn: ({ signal }) => api.get<CodeRedemption[]>(`/billing/codes/${encodeURIComponent(codeId ?? '')}/redemptions`, { signal }),
    enabled: codeId !== null,
  });
}

export function useContentHealth(): UseQueryResult<ContentHealth, ApiError> {
  return useQuery<ContentHealth, ApiError>({
    queryKey: adminKeys.content,
    queryFn: ({ signal }) => api.get<ContentHealth>('/admin/content', { signal }),
  });
}

export function usePlatformSettings(): UseQueryResult<PlatformSettings, ApiError> {
  return useQuery<PlatformSettings, ApiError>({
    queryKey: adminKeys.settings,
    queryFn: ({ signal }) => api.get<PlatformSettings>('/admin/settings', { signal }),
  });
}

/** The support address and the two legal documents the operator publishes (GET /api/site, a core endpoint). */
export function useSiteSettings(): UseQueryResult<SiteSettings, ApiError> {
  return useQuery<SiteSettings, ApiError>({
    queryKey: adminKeys.site,
    queryFn: ({ signal }) => api.get<SiteSettings>('/site', { signal }),
  });
}

/** The list prices the pricing pages show next to what Stripe charges for each plan (GET /api/billing/prices). */
export function usePriceReport(enabled = true): UseQueryResult<PriceReport, ApiError> {
  return useQuery<PriceReport, ApiError>({
    queryKey: adminKeys.prices,
    queryFn: ({ signal }) => api.get<PriceReport>('/billing/prices', { signal }),
    enabled,
  });
}

export function useAnnouncements(): PageResult<Announcement> {
  return usePagedQuery<Announcement>(adminKeys.announcements, '/admin/announcements', { limit: 10 });
}

export function useAudit(query: AuditListQuery): PageResult<AuditEntry> {
  return usePagedQuery<AuditEntry>(adminKeys.auditList(query), '/admin/audit', { ...query, limit: 40 });
}

/** After a change to a member: their row, their detail page, the overview numbers and the audit log are stale. */
export function invalidateMember(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: adminKeys.members });
  void queryClient.invalidateQueries({ queryKey: adminKeys.audit });
  void queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
}
