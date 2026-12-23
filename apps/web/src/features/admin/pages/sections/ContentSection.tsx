import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CircleCheck, FileWarning, RefreshCw } from 'lucide-react';
import type { ContentReloadResult, ContentTrackHealth } from '@guild/shared/admin';
import { CONTENT_PROBLEM_LIMIT } from '@guild/shared/admin';
import { api, errorMessage } from '@/lib/api.ts';
import { queryKeys } from '@/lib/query.ts';
import { Alert, Badge, Button, Card, CardHeader, EmptyState, ErrorState, ProgressBar, RelativeTime, Section, Skeleton, SkeletonGroup, formatDuration, formatNumber, pluralize, useToast } from '@/ui';
import { adminKeys, useContentHealth } from '../../api.ts';
import { DataTable, type Column } from '../../components/DataTable.tsx';
import { humanize } from '../../labels.ts';

function Tile({ label, value, tone }: { label: string; value: string; tone?: 'warning' }) {
  return (
    <Card padding="md">
      <p className="text-sm text-muted">{label}</p>
      <p className={`mt-1 font-display text-3xl font-semibold tabular-nums ${tone === 'warning' ? 'text-warning-text' : 'text-fg'}`}>{value}</p>
    </Card>
  );
}

const COLUMNS: Column<ContentTrackHealth>[] = [
  {
    key: 'track',
    header: 'Track',
    cell: (track) => (
      <span className="block py-1.5">
        <span className="block font-semibold text-fg">{track.title}</span>
        <span className="block text-xs text-muted">{humanize(track.category)}</span>
      </span>
    ),
  },
  {
    key: 'written',
    header: 'Written',
    className: 'min-w-44',
    cell: (track) =>
      track.planned > 0 ? (
        <ProgressBar
          label={`${track.title}: lessons written`}
          hideLabel
          value={track.published}
          max={track.planned}
          size="sm"
          tone={track.published >= track.planned ? 'success' : 'brand'}
        />
      ) : (
        <span className="text-faint">No plan</span>
      ),
  },
  {
    key: 'published',
    header: 'Published',
    align: 'right',
    cell: (track) => (
      <span className="whitespace-nowrap tabular-nums">
        {formatNumber(track.published)}
        <span className="text-muted"> of {formatNumber(track.planned)}</span>
      </span>
    ),
  },
  { key: 'missing', header: 'To write', align: 'right', cell: (track) => <span className="tabular-nums">{formatNumber(track.missing)}</span> },
  { key: 'free', header: 'Free lessons', align: 'right', cell: (track) => <span className="tabular-nums">{formatNumber(track.freeLessons)}</span> },
  { key: 'time', header: 'Reading time', align: 'right', cell: (track) => <span className="whitespace-nowrap text-muted">{formatDuration(track.minutes)}</span> },
  {
    key: 'curriculum',
    header: 'Curriculum',
    cell: (track) => (track.hasCurriculum ? <Badge tone="success">Valid</Badge> : <Badge tone="warning">Missing or invalid</Badge>),
  },
];

export default function ContentSection() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const health = useContentHealth();
  const [reloading, setReloading] = useState(false);
  const [lastResult, setLastResult] = useState<ContentReloadResult | null>(null);

  const reload = (): void => {
    setReloading(true);
    api
      .post<ContentReloadResult>('/admin/content/reload')
      .then((result) => {
        setLastResult(result);
        if (result.ok) toast.success('Library reloaded', `${pluralize(result.lessons, 'lesson')} in ${pluralize(result.tracks, 'track')}.`);
        else toast.error('The library could not be reloaded', result.error ?? undefined);
        // The catalog and everything built on it changed for every part of the app.
        void queryClient.invalidateQueries({ queryKey: adminKeys.content });
        void queryClient.invalidateQueries({ queryKey: adminKeys.audit });
        void queryClient.invalidateQueries({ queryKey: queryKeys.catalog });
        void queryClient.invalidateQueries({ queryKey: queryKeys.config });
      })
      .catch((error: unknown) => toast.error('The library could not be reloaded', errorMessage(error)))
      .finally(() => setReloading(false));
  };

  if (health.isPending) {
    return (
      <SkeletonGroup label="Loading content health">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((index) => (
            <Skeleton key={index} className="h-24 w-full rounded-xl" />
          ))}
        </div>
        <Skeleton className="mt-4 h-64 w-full rounded-xl" />
      </SkeletonGroup>
    );
  }
  if (health.isError) return <ErrorState error={health.error} onRetry={() => void health.refetch()} />;

  const { totals, tracks, problems, problemCount, loadedAt } = health.data;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          Read from disk <RelativeTime date={loadedAt} />. Members only ever see lessons that pass validation.
        </p>
        <Button variant="secondary" icon={RefreshCw} loading={reloading} onClick={reload}>
          Reload library
        </Button>
      </div>

      {lastResult && !lastResult.ok ? (
        <Alert tone="danger" title="The last reload failed" className="mb-4">
          {lastResult.error ?? 'The content directory could not be read.'} The library that was already loaded is still being served.
        </Alert>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Tracks" value={formatNumber(totals.tracks)} />
        <Tile label="Published lessons" value={formatNumber(totals.lessons)} />
        <Tile label="Planned lessons" value={formatNumber(totals.planned)} />
        <Tile label="Files with problems" value={formatNumber(problemCount)} tone={problemCount > 0 ? 'warning' : undefined} />
      </div>

      <Section title="Files that failed validation" description="These files are not served. Fix them on disk, then reload the library.">
        {problemCount === 0 ? (
          <Card padding="none">
            <EmptyState icon={CircleCheck} size="sm" title="Every file is valid" description="Nothing in the library needs fixing." headingLevel={3} />
          </Card>
        ) : (
          <Card padding="lg">
            <CardHeader
              title={pluralize(problemCount, 'file')}
              description={problemCount > CONTENT_PROBLEM_LIMIT ? `Showing the first ${formatNumber(CONTENT_PROBLEM_LIMIT)}.` : undefined}
              action={<FileWarning className="size-5 text-warning-text" aria-hidden="true" />}
            />
            <ul className="divide-y divide-line">
              {problems.map((problem) => (
                <li key={problem.file} className="py-3">
                  <p className="font-mono text-[0.8125rem] font-semibold break-all text-fg">{problem.file}</p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-muted">
                    {problem.errors.map((error, index) => (
                      <li key={index}>{error}</li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </Section>

      <Section title="Tracks" description="Published lessons against what each curriculum plans.">
        {tracks.length === 0 ? (
          <Card padding="none">
            <EmptyState size="sm" title="The library has no tracks" description="Check that the content directory contains tracks.json, then reload." headingLevel={3} />
          </Card>
        ) : (
          <DataTable label="Lessons per track" columns={COLUMNS} rows={tracks} rowKey={(track) => track.id} minWidth={56} />
        )}
      </Section>
    </>
  );
}
