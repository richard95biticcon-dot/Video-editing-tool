import { useEffect, useState } from 'react';
import { Search, UsersRound, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { PLANS, ROLES, TIERS, type Role, type Tier } from '@guild/shared';
import { COMMUNITY_LIMITS, MEMBER_SCOPES, MEMBER_SORTS, type MemberScope, type MemberSort } from '@guild/shared/community';
import { cn } from '@/lib/cn.ts';
import { Card, EmptyState, ErrorState, Field, IconButton, Input, LoadMore, PageHeader, SegmentedControl, Select, Skeleton, SkeletonGroup } from '@/ui';
import { type MemberFilters, useMembers } from '../api.ts';
import { MemberCard } from '../components/MemberCard.tsx';
import { useDebounced } from '../hooks.ts';

const oneOf = <T extends string>(allowed: readonly T[], value: string | null): T | undefined =>
  value !== null && (allowed as readonly string[]).includes(value) ? (value as T) : undefined;

const SCOPE_OPTIONS = [
  { value: 'all', label: 'Everyone' },
  { value: 'following', label: 'Following' },
  { value: 'followers', label: 'Followers' },
] as const;

const SORT_OPTIONS: { value: MemberSort; label: string }[] = [
  { value: 'newest', label: 'Newest members' },
  { value: 'active', label: 'Recently active' },
  { value: 'level', label: 'Highest level' },
  { value: 'name', label: 'Name (A to Z)' },
];

const TIER_OPTIONS = [{ value: '', label: 'Any plan' }, ...PLANS.map((plan) => ({ value: plan.tier as string, label: plan.name }))];
const ROLE_OPTIONS = [
  { value: '', label: 'Any role' },
  { value: 'member', label: 'Members' },
  { value: 'moderator', label: 'Moderators' },
  { value: 'admin', label: 'Admins' },
];

function DirectorySkeleton() {
  return (
    <SkeletonGroup label="Loading members" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 6 }, (_, index) => (
        <Card key={index} padding="none" className="flex items-center gap-3 p-4">
          <Skeleton circle className="size-14 shrink-0" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-3 w-40 max-w-full" />
          </div>
        </Card>
      ))}
    </SkeletonGroup>
  );
}

/** /members — the directory: search by name, handle or headline, filter by plan, role and who you follow. */
export default function MembersPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const tier = oneOf<Tier>(TIERS, params.get('tier'));
  const role = oneOf<Role>(ROLES, params.get('role'));
  const scope = oneOf<MemberScope>(MEMBER_SCOPES, params.get('scope')) ?? 'all';
  const sort = oneOf<MemberSort>(MEMBER_SORTS, params.get('sort')) ?? 'newest';

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value === '' || (key === 'scope' && value === 'all') || (key === 'sort' && value === 'newest')) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true, preventScrollReset: true });
  };

  // The box answers at once; the URL (and the request) follow when typing pauses.
  const [text, setText] = useState(q);
  const settled = useDebounced(text.trim(), 300);
  useEffect(() => {
    if (settled !== q) setParam('q', settled);
    // Only a new settled search term may write the URL; `q` and `setParam` change with every navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled]);

  const filters: MemberFilters = { q: q || undefined, tier, role, scope, sort };
  const query = useMembers(filters);
  const members = query.data?.pages.flatMap((page) => page.items) ?? [];
  const filtered = q !== '' || tier !== undefined || role !== undefined;

  const clear = () => {
    setText('');
    const next = new URLSearchParams();
    if (scope !== 'all') next.set('scope', scope);
    setParams(next, { replace: true });
  };

  return (
    <>
      <PageHeader title="Members" description="Find people working on the same problems, and follow the ones you learn from." />

      <div role="search" aria-label="Find members" className="mb-5 flex flex-col gap-3">
        <Field label="Search members" hideLabel>
          <Input
            type="search"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Search by name, @handle or headline"
            maxLength={COMMUNITY_LIMITS.searchQueryMax}
            leading={<Search aria-hidden="true" />}
            trailing={text ? <IconButton icon={X} label="Clear the search" size="sm" onClick={() => setText('')} /> : undefined}
            enterKeyHint="search"
            autoComplete="off"
          />
        </Field>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <SegmentedControl<MemberScope> label="Which members" size="sm" value={scope} onValueChange={(value) => setParam('scope', value)} options={SCOPE_OPTIONS} />
          <div className="grid flex-1 basis-72 grid-cols-2 gap-2 sm:flex sm:flex-none sm:basis-auto">
            <Select aria-label="Plan" value={tier ?? ''} onChange={(event) => setParam('tier', event.target.value)} options={TIER_OPTIONS} />
            <Select aria-label="Role" value={role ?? ''} onChange={(event) => setParam('role', event.target.value)} options={ROLE_OPTIONS} />
            <div className="col-span-2">
              <Select aria-label="Sort by" value={sort} onChange={(event) => setParam('sort', event.target.value)} options={SORT_OPTIONS} />
            </div>
          </div>
        </div>
      </div>

      {query.isPending ? (
        <DirectorySkeleton />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} retrying={query.isRefetching} />
      ) : members.length === 0 ? (
        <Card padding="none">
          {filtered ? (
            <EmptyState icon={Search} title="No members match" description="Try a shorter search, or remove a filter." action={{ label: 'Clear search and filters', onClick: clear, variant: 'secondary' }} />
          ) : scope === 'following' ? (
            <EmptyState
              icon={UsersRound}
              title="You are not following anyone yet"
              description="Follow members to keep up with what they post."
              action={{ label: 'Browse everyone', onClick: () => setParam('scope', 'all') }}
            />
          ) : scope === 'followers' ? (
            <EmptyState icon={UsersRound} title="No followers yet" description="Post something useful and reply to others: followers come from showing up." action={{ label: 'Go to the community', to: '/community' }} />
          ) : (
            <EmptyState icon={UsersRound} title="No members yet" description="Members appear here as they join." />
          )}
        </Card>
      ) : (
        <>
          <ul aria-label="Members" aria-busy={query.isPlaceholderData} className={cn('grid gap-3 sm:grid-cols-2 xl:grid-cols-3', query.isPlaceholderData && 'opacity-60 transition-opacity')}>
            {members.map((member) => (
              <MemberCard key={member.id} member={member} />
            ))}
          </ul>
          <LoadMore hasMore={query.hasNextPage} loading={query.isFetchingNextPage} onLoadMore={() => void query.fetchNextPage()} label="Load more members" />
        </>
      )}
    </>
  );
}
