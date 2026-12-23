import { useEffect, useState } from 'react';
import { Ellipsis, Eye, KeyRound, Search, ShieldBan, ShieldCheck, Users } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { PLANS, ROLES, TIERS, type Role, type Tier } from '@guild/shared';
import { MEMBER_SORTS, MEMBER_STATUSES, type AdminMember, type MemberListQuery, type MemberSort, type MemberStatus } from '@guild/shared/admin';
import { useMe } from '@/lib/auth.tsx';
import {
  Avatar,
  Button,
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  Input,
  LoadMore,
  RelativeTime,
  Select,
  Skeleton,
  SkeletonGroup,
  formatDate,
} from '@/ui';
import { flatten, useMembers } from '../../api.ts';
import { RoleBadge, StatusBadge, TierBadge } from '../../components/Badges.tsx';
import { DataTable, type Column } from '../../components/DataTable.tsx';
import { MemberActionDialogs, type MemberAction } from '../../components/MemberActions.tsx';
import { ROLE_LABELS } from '../../labels.ts';
import MemberDetail from './MemberDetail.tsx';

const SORT_LABELS: Record<MemberSort, string> = { newest: 'Newest first', oldest: 'Oldest first', recently_active: 'Recently active' };

const oneOf = <T extends string>(allowed: ReadonlyArray<T>, value: string | null): T | undefined => allowed.find((candidate) => candidate === value);

/** The filters live in the address bar, so coming back from a member's page restores the same list. */
function useMemberFilters() {
  const [params, setParams] = useSearchParams();
  const query: MemberListQuery = {
    q: params.get('q') ?? '',
    tier: oneOf<Tier>(TIERS, params.get('tier')),
    role: oneOf<Role>(ROLES, params.get('role')),
    status: oneOf<MemberStatus>(MEMBER_STATUSES, params.get('status')),
    sort: oneOf<MemberSort>(MEMBER_SORTS, params.get('sort')) ?? 'newest',
  };
  const set = (key: string, value: string): void => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value === '' || (key === 'sort' && value === 'newest')) next.delete(key);
        else next.set(key, value);
        return next;
      },
      { replace: true },
    );
  };
  return { query, set, filtered: Boolean(query.q || query.tier || query.role || query.status), clear: () => setParams({}, { replace: true }) };
}

function MemberList() {
  const me = useMe();
  const { query, set, filtered, clear } = useMemberFilters();
  const members = useMembers(query);
  const [action, setAction] = useState<MemberAction | null>(null);

  // Typing searches after a short pause instead of on every key.
  const [search, setSearch] = useState(query.q ?? '');
  useEffect(() => {
    if (search === (query.q ?? '')) return;
    const timer = setTimeout(() => set('q', search.trim()), 300);
    return () => clearTimeout(timer);
    // `set` is recreated every render; the search text and the applied query are what matter here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, query.q]);

  const rows = flatten(members.data);
  const columns: Column<AdminMember>[] = [
    {
      key: 'member',
      header: 'Member',
      cell: (member) => (
        <Link to={`/admin/members/${member.id}`} className="flex min-h-11 items-center gap-2.5 rounded-md">
          <Avatar name={member.name} src={member.avatarUrl} seed={member.id} size="sm" decorative />
          <span className="min-w-0">
            <span className="block truncate font-semibold text-fg">{member.name}</span>
            <span className="block truncate text-xs text-muted">@{member.handle}</span>
          </span>
        </Link>
      ),
    },
    // A closed account has no address any more; what the server keeps in its place means nothing to a reader.
    { key: 'email', header: 'Email', cell: (member) => <span className="text-muted">{member.status === 'deleted' ? 'Removed' : member.email}</span> },
    { key: 'plan', header: 'Plan', cell: (member) => <TierBadge tier={member.tier} /> },
    { key: 'role', header: 'Role', cell: (member) => <RoleBadge role={member.role} /> },
    { key: 'status', header: 'Status', cell: (member) => <StatusBadge status={member.status} /> },
    { key: 'joined', header: 'Joined', cell: (member) => <span className="whitespace-nowrap text-muted">{formatDate(member.createdAt)}</span> },
    {
      key: 'seen',
      header: 'Last seen',
      cell: (member) => (member.lastSeenAt ? <RelativeTime date={member.lastSeenAt} className="whitespace-nowrap text-muted" /> : <span className="text-faint">Never</span>),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      cell: (member) => {
        const self = member.id === me.id;
        // A closed account cannot be changed: the only thing left to do is look at it.
        if (member.status === 'deleted') {
          return (
            <Button to={`/admin/members/${member.id}`} variant="ghost" size="sm" icon={Eye}>
              Open
            </Button>
          );
        }
        return (
          <DropdownMenu trigger={<IconButton icon={Ellipsis} label={`Actions for ${member.name}`} />} align="end" minWidth={14}>
            <DropdownMenuItem icon={Eye} to={`/admin/members/${member.id}`}>
              Open member
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuRadioGroup<Tier> label="Plan" value={member.tier} onValueChange={(tier) => tier !== member.tier && setAction({ kind: 'tier', member, tier })}>
              {PLANS.map((plan) => (
                <DropdownMenuRadioItem key={plan.tier} value={plan.tier}>
                  {plan.name}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            {self ? null : (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuRadioGroup<Role> label="Role" value={member.role} onValueChange={(role) => role !== member.role && setAction({ kind: 'role', member, role })}>
                  {ROLES.map((role) => (
                    <DropdownMenuRadioItem key={role} value={role}>
                      {ROLE_LABELS[role]}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem icon={KeyRound} onSelect={() => setAction({ kind: 'revoke', member })}>
              Sign out everywhere
            </DropdownMenuItem>
            {self ? null : member.status === 'active' ? (
              <DropdownMenuItem icon={ShieldBan} danger onSelect={() => setAction({ kind: 'suspend', member })}>
                Suspend
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem icon={ShieldCheck} onSelect={() => setAction({ kind: 'reinstate', member })}>
                Reinstate
              </DropdownMenuItem>
            )}
          </DropdownMenu>
        );
      },
    },
  ];

  return (
    <>
      <form role="search" aria-label="Find members" onSubmit={(event) => event.preventDefault()} className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-[minmax(12rem,1fr)_repeat(4,10.5rem)]">
        <Field label="Search members" hideLabel className="col-span-2 md:col-span-4 xl:col-span-1">
          <Input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, handle or email" leading={<Search aria-hidden="true" />} />
        </Field>
        <Field label="Plan" hideLabel>
          <Select value={query.tier ?? ''} onChange={(event) => set('tier', event.target.value)}>
            <option value="">All plans</option>
            {PLANS.map((plan) => (
              <option key={plan.tier} value={plan.tier}>
                {plan.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Role" hideLabel>
          <Select value={query.role ?? ''} onChange={(event) => set('role', event.target.value)}>
            <option value="">All roles</option>
            {ROLES.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Status" hideLabel>
          <Select value={query.status ?? ''} onChange={(event) => set('status', event.target.value)}>
            <option value="">Any status</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="deleted">Closed by the member</option>
          </Select>
        </Field>
        <Field label="Sort" hideLabel>
          <Select value={query.sort ?? 'newest'} onChange={(event) => set('sort', event.target.value)}>
            {MEMBER_SORTS.map((sort) => (
              <option key={sort} value={sort}>
                {SORT_LABELS[sort]}
              </option>
            ))}
          </Select>
        </Field>
      </form>

      {members.isPending ? (
        <SkeletonGroup label="Loading members" className="grid gap-2">
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <Skeleton key={index} className="h-14 w-full rounded-lg" />
          ))}
        </SkeletonGroup>
      ) : members.isError ? (
        <ErrorState error={members.error} onRetry={() => void members.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Users}
          title={filtered ? 'No members match these filters' : 'No members yet'}
          description={filtered ? 'Try a different search, or clear the filters to see everyone.' : 'Members appear here as soon as they sign up.'}
          action={
            filtered
              ? {
                  label: 'Clear filters',
                  onClick: () => {
                    setSearch('');
                    clear();
                  },
                  variant: 'secondary',
                }
              : undefined
          }
        />
      ) : (
        <>
          <DataTable label="Members" columns={columns} rows={rows} rowKey={(member) => member.id} minWidth={58} />
          <LoadMore hasMore={members.hasNextPage} loading={members.isFetchingNextPage} onLoadMore={() => void members.fetchNextPage()} label="Load more members" />
        </>
      )}

      <MemberActionDialogs action={action} onClose={() => setAction(null)} />
    </>
  );
}

export default function MembersSection({ rest }: { rest: string[] }) {
  const [memberId] = rest;
  return memberId ? <MemberDetail id={memberId} /> : <MemberList />;
}
