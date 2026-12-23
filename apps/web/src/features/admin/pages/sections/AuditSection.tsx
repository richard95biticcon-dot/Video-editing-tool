import { useEffect, useState } from 'react';
import { ScrollText, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { AuditEntry } from '@guild/shared/admin';
import { Avatar, Badge, Card, EmptyState, ErrorState, Field, Input, LoadMore, Select, Skeleton, SkeletonGroup, formatDateTime } from '@/ui';
import { flatten, useAudit } from '../../api.ts';
import { humanize } from '../../labels.ts';

/** Areas of the log, by the prefix of the action name ("billing.code_created" belongs to "billing."). */
const AREAS = [
  { value: '', label: 'All activity' },
  { value: 'admin.', label: 'Members, moderation and settings' },
  { value: 'billing.', label: 'Codes and plan grants' },
] as const;

/** "admin.member_suspended" -> "Member suspended" */
const actionLabel = (action: string): string => humanize(action.slice(action.indexOf('.') + 1));

function Entry({ entry }: { entry: AuditEntry }) {
  const who = entry.actor?.name ?? entry.actorName;
  return (
    <li className="flex gap-3 px-4 py-3.5 sm:px-5">
      <Avatar name={who || 'System'} src={entry.actor?.avatarUrl} seed={entry.actor?.id ?? who} size="sm" decorative className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <p className="text-[0.9375rem] break-words text-fg">{entry.summary}</p>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-muted">
          <span className="font-medium text-fg">{who || 'System'}</span>
          <Badge size="sm" variant="outline">
            {actionLabel(entry.action)}
          </Badge>
          <time dateTime={entry.createdAt}>{formatDateTime(entry.createdAt)}</time>
          {entry.targetType === 'user' && entry.targetId ? (
            <Link to={`/admin/members/${entry.targetId}`} className="font-semibold text-brand-text hover:underline">
              Open member
            </Link>
          ) : null}
        </p>
      </div>
    </li>
  );
}

export default function AuditSection() {
  const [area, setArea] = useState('');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);
  const audit = useAudit({ action: area, q });
  const entries = flatten(audit.data);
  const filtered = area !== '' || q !== '';

  return (
    <>
      <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_18rem]">
        <Field label="Search the log" hideLabel>
          <Input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by person or by what happened" leading={<Search aria-hidden="true" />} />
        </Field>
        <Field label="Area" hideLabel>
          <Select value={area} onChange={(event) => setArea(event.target.value)}>
            {AREAS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {audit.isPending ? (
        <SkeletonGroup label="Loading the audit log" className="grid gap-2">
          {[0, 1, 2, 3, 4].map((index) => (
            <Skeleton key={index} className="h-16 w-full rounded-lg" />
          ))}
        </SkeletonGroup>
      ) : audit.isError ? (
        <ErrorState error={audit.error} onRetry={() => void audit.refetch()} />
      ) : entries.length === 0 ? (
        <EmptyState
          icon={ScrollText}
          title={filtered ? 'Nothing in the log matches' : 'Nothing has been logged yet'}
          description={filtered ? 'Try other words or another area.' : 'Every change the team makes in this console is written down here, with who made it and when.'}
        />
      ) : (
        <>
          <Card padding="none">
            <ol className="divide-y divide-line" aria-label="Audit log, newest first">
              {entries.map((entry) => (
                <Entry key={entry.id} entry={entry} />
              ))}
            </ol>
          </Card>
          <LoadMore hasMore={audit.hasNextPage} loading={audit.isFetchingNextPage} onLoadMore={() => void audit.fetchNextPage()} label="Load older entries" endLabel="That is the whole log." />
        </>
      )}
    </>
  );
}
