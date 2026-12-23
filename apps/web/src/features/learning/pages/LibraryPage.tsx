import { useMemo, useState, type FormEvent } from 'react';
import { ArrowRight, Bookmark, Check, LibraryBig, Route, Search, SearchX, Star, X } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BRAND } from '@guild/shared';
import { LESSON_LEVELS, LESSON_LEVEL_LABELS, type LessonLevel, type LibraryOverview, type TrackSummary, trackPath } from '@guild/shared/learning';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  ProgressBar,
  Section,
  SegmentedControl,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  Spinner,
  Tag,
  formatDuration,
  formatNumber,
  pluralize,
} from '@/ui';
import { useLearningSync, useLessonSearch, useLibrary } from '../api.ts';
import { Highlight, LevelBadge, Minutes, PlanLockBadge, queryTerms } from '../components.tsx';
import { thinkerNames, useDebounced } from '../hooks.ts';

type LevelFilter = LessonLevel | 'all';

const LEVEL_OPTIONS: { value: LevelFilter; label: string }[] = [
  { value: 'all', label: 'All levels' },
  ...LESSON_LEVELS.map((level) => ({ value: level, label: LESSON_LEVEL_LABELS[level] })),
];

const isLevel = (value: string | null): value is LessonLevel => LESSON_LEVELS.some((level) => level === value);

function matchesText(track: TrackSummary, terms: string[]): boolean {
  if (terms.length === 0) return true;
  const haystack = `${track.title} ${track.tagline} ${track.thinkers.join(' ')}`.toLowerCase();
  return terms.every((term) => haystack.includes(term));
}

function TrackCard({ track, level, terms }: { track: TrackSummary; level: LevelFilter; terms: string[] }) {
  const { progress } = track;
  const done = progress.lessons > 0 && progress.completed === progress.lessons;
  const touched = progress.completed > 0 || progress.started > 0;
  const names = thinkerNames(track.thinkers);
  const to = level === 'all' ? trackPath(track.id) : `${trackPath(track.id)}?level=${level}`;

  return (
    <Card as="li" padding="none" className="flex">
      <Link to={to} className="group flex min-w-0 flex-1 flex-col rounded-xl p-5 transition-colors duration-(--duration-fast) hover:bg-fg/3 focus-visible:outline-offset-[-2px]">
        <div className="flex flex-wrap items-center gap-2 empty:hidden">
          {done ? (
            <Badge tone="success" size="sm" icon={Check}>
              Completed
            </Badge>
          ) : null}
          {track.interest && !done ? (
            <Badge tone="brand" size="sm" icon={Star}>
              Your interest
            </Badge>
          ) : null}
        </div>
        <h3 className="mt-2 text-heading text-fg group-hover:text-brand-text">
          <Highlight text={track.title} terms={terms} />
        </h3>
        <p className="mt-2 line-clamp-3 text-body text-muted">
          <Highlight text={track.tagline} terms={terms} />
        </p>
        {names.length > 0 ? (
          <p className="mt-3 line-clamp-2 text-caption text-faint">
            Builds on <Highlight text={names.slice(0, 3).join(', ')} terms={terms} />
            {names.length > 3 ? ` and ${names.length - 3} more` : ''}
          </p>
        ) : null}
        <div className="mt-auto pt-5">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-muted">
            <span>
              {level === 'all'
                ? pluralize(track.lessons, 'lesson')
                : `${pluralize(track.levels[level], `${LESSON_LEVEL_LABELS[level].toLowerCase()} lesson`)} of ${formatNumber(track.lessons)}`}
            </span>
            {track.minutes > 0 ? <Minutes minutes={track.minutes} /> : null}
          </p>
          {track.lessons === 0 ? (
            <p className="mt-3 text-caption text-faint">Lessons for this track are being written.</p>
          ) : touched ? (
            <ProgressBar
              className="mt-3"
              size="sm"
              tone={done ? 'success' : 'brand'}
              value={progress.completed}
              max={progress.lessons}
              label={`Progress in ${track.title}`}
              hideLabel
              valueText={`${progress.completed} of ${progress.lessons} done`}
            />
          ) : null}
        </div>
      </Link>
    </Card>
  );
}

function TrackGrid({ tracks, level, terms }: { tracks: TrackSummary[]; level: LevelFilter; terms: string[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {tracks.map((track) => (
        <TrackCard key={track.id} track={track} level={level} terms={terms} />
      ))}
    </ul>
  );
}

/** Lessons matching what is typed in the library's search box: a few, with a link to the full search page. */
function LessonMatches({ query, level }: { query: string; level: LevelFilter }) {
  const search = useLessonSearch(query, { level: level === 'all' ? '' : level, limit: 6 });
  const terms = queryTerms(query);
  const lessons = (search.data ?? []).filter((hit) => hit.kind === 'lesson');
  if (query.trim().length < 2) return null;

  const seeAll = `/search?q=${encodeURIComponent(query.trim())}`;
  return (
    <Section
      title="Lessons"
      aria-busy={search.isFetching}
      action={
        lessons.length > 0 ? (
          <Button to={seeAll} variant="link" iconRight={ArrowRight}>
            All results
          </Button>
        ) : null
      }
    >
      {search.isPending ? (
        <Card padding="sm" className="flex items-center gap-3 text-caption text-muted">
          <Spinner size="sm" label={null} /> Searching lessons
        </Card>
      ) : search.isError ? (
        <ErrorState size="sm" error={search.error} title="Lesson search is not available" onRetry={() => void search.refetch()} />
      ) : lessons.length === 0 ? (
        <Card padding="sm" className="text-caption text-muted">
          No lesson mentions “{query.trim()}”{level === 'all' ? '' : ` at the ${LESSON_LEVEL_LABELS[level].toLowerCase()} level`}.
        </Card>
      ) : (
        <Card padding="none" as="section">
          <ul className="divide-y divide-line">
            {lessons.map((hit) => (
              <li key={hit.id}>
                <Link to={hit.url} className="group block rounded-lg px-4 py-3 hover:bg-fg/5 focus-visible:outline-offset-[-2px]">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-[0.9375rem] font-semibold text-fg group-hover:text-brand-text">
                      <Highlight text={hit.title} terms={terms} />
                    </span>
                    {hit.locked ? <PlanLockBadge /> : null}
                  </span>
                  <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-muted">
                    <span>{hit.trackTitle}</span>
                    {hit.level ? <LevelBadge level={hit.level} /> : null}
                    <span>{formatDuration(hit.minutes)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </Section>
  );
}

function LibrarySkeleton() {
  return (
    <SkeletonGroup label="Loading the library">
      <div className="mb-6 flex gap-2 overflow-hidden">
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="h-9 w-28 shrink-0 rounded-full" />
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <Card key={index}>
            <Skeleton className="mb-3 h-6 w-3/4" />
            <SkeletonText lines={3} />
            <Skeleton className="mt-5 h-2 w-full" />
          </Card>
        ))}
      </div>
    </SkeletonGroup>
  );
}

function Shelves({ library, query, category, level }: { library: LibraryOverview; query: string; category: string; level: LevelFilter }) {
  const terms = useMemo(() => queryTerms(query), [query]);
  const filtering = terms.length > 0 || category !== '' || level !== 'all';

  const visible = library.tracks.filter(
    (track) => (category === '' || track.category === category) && (level === 'all' || track.levels[level] > 0) && matchesText(track, terms),
  );
  const inProgress = visible.filter((track) => {
    const { progress } = track;
    return (progress.completed > 0 || progress.started > 0) && progress.completed < progress.lessons;
  });
  const shelves = library.categories
    .map((entry) => ({ ...entry, items: visible.filter((track) => track.category === entry.id) }))
    .filter((entry) => entry.items.length > 0);

  if (visible.length === 0) return null;
  return (
    <>
      {!filtering && inProgress.length > 0 ? (
        <Section title="Pick up where you left off">
          <TrackGrid tracks={inProgress} level={level} terms={terms} />
        </Section>
      ) : null}
      {shelves.map((shelf) => (
        <Section key={shelf.id} title={shelf.title} description={pluralize(shelf.items.length, 'track')} id={`category-${shelf.id}`}>
          <TrackGrid tracks={shelf.items} level={level} terms={terms} />
        </Section>
      ))}
    </>
  );
}

/** /learn — the library: every track by category, with the member's progress, filters and a search box. */
export default function LibraryPage() {
  const library = useLibrary();
  useLearningSync();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const category = params.get('category') ?? '';
  const levelParam = params.get('level');
  const level: LevelFilter = isLevel(levelParam) ? levelParam : 'all';
  const [query, setQuery] = useState(params.get('q') ?? '');
  const settledQuery = useDebounced(query, 250);

  const setFilter = (key: 'category' | 'level', value: string) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value === '' || value === 'all') next.delete(key);
        else next.set(key, value);
        return next;
      },
      { replace: true },
    );
  };
  const clearAll = () => {
    setQuery('');
    setParams({}, { replace: true });
  };
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const q = query.trim();
    if (q) navigate(`/search?q=${encodeURIComponent(q)}`);
  };

  const data = library.data;
  const terms = queryTerms(settledQuery);
  const matchCount = data
    ? data.tracks.filter(
        (track) => (category === '' || track.category === category) && (level === 'all' || track.levels[level] > 0) && matchesText(track, terms),
      ).length
    : 0;
  const filtering = query.trim() !== '' || category !== '' || level !== 'all';

  return (
    <>
      <PageHeader
        title="Library"
        description={
          data && data.totals.lessons > 0
            ? `${formatNumber(data.totals.lessons)} lessons in ${formatNumber(data.totals.tracks)} tracks. ${
                data.totals.completedLessons > 0 ? `You have finished ${formatNumber(data.totals.completedLessons)}.` : 'Start anywhere: the first module of every track is free.'
              }`
            : 'Practical marketing lessons, organised into tracks.'
        }
        actions={
          <>
            <Button to="/learn/paths" variant="secondary" icon={Route}>
              Learning paths
            </Button>
            <Button to="/saved" variant="ghost" icon={Bookmark}>
              Saved
            </Button>
          </>
        }
      >
        <form role="search" onSubmit={onSubmit} className="max-w-xl">
          <Input
            type="search"
            name="q"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search tracks and lessons"
            aria-label="Search the library"
            autoComplete="off"
            enterKeyHint="search"
            leading={<Search aria-hidden="true" />}
            className="[&::-webkit-search-cancel-button]:hidden"
          />
        </form>
      </PageHeader>

      {library.isPending ? (
        <LibrarySkeleton />
      ) : library.isError ? (
        <ErrorState error={library.error} onRetry={() => void library.refetch()} retrying={library.isFetching} />
      ) : !data || data.tracks.length === 0 ? (
        <Card padding="none">
          <EmptyState
            icon={LibraryBig}
            title="The library is being stocked"
            description="No tracks are published yet. Lessons appear here as soon as they are ready."
            action={{ label: 'Back to home', to: '/home', variant: 'secondary' }}
          />
        </Card>
      ) : (
        <>
          <div className="flex flex-col gap-4">
            <div role="group" aria-label="Filter by category" className="scrollbar-none -mx-(--page-gutter) flex gap-2 overflow-x-auto px-(--page-gutter) py-1 lg:mx-0 lg:flex-wrap lg:px-0">
              <Tag selected={category === ''} onSelectedChange={() => setFilter('category', '')}>
                All categories
              </Tag>
              {data.categories.map((entry) => (
                <Tag key={entry.id} selected={category === entry.id} onSelectedChange={(selected) => setFilter('category', selected ? entry.id : '')}>
                  {entry.title}
                </Tag>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="scrollbar-none -mx-(--page-gutter) max-w-[100vw] overflow-x-auto px-(--page-gutter) sm:mx-0 sm:px-0">
                <SegmentedControl label="Filter by level" size="sm" value={level} onValueChange={(value) => setFilter('level', value)} options={LEVEL_OPTIONS} />
              </div>
              <div className="flex items-center gap-2">
                <p className="text-caption text-muted" role="status">
                  {filtering ? `${pluralize(matchCount, 'track')} match` : pluralize(data.tracks.length, 'track')}
                </p>
                {filtering ? (
                  <Button variant="ghost" size="sm" icon={X} onClick={clearAll}>
                    Clear
                  </Button>
                ) : null}
              </div>
            </div>
          </div>

          <LessonMatches query={settledQuery} level={level} />

          {matchCount === 0 ? (
            <Card padding="none" className="mt-8">
              <EmptyState
                icon={SearchX}
                title="No tracks match"
                description={
                  query.trim() ? 'No track has that in its name, tagline or credits. Lessons that mention it are listed above.' : 'Try another category or level.'
                }
                action={{ label: 'Clear filters', onClick: clearAll, variant: 'secondary' }}
              />
            </Card>
          ) : (
            <Shelves library={data} query={settledQuery} category={category} level={level} />
          )}

          <p className="mt-10 max-w-3xl text-caption text-faint">
            {BRAND.independenceNotice}{' '}
            <Link to="/sources" className="underline underline-offset-2 hover:text-muted">
              Sources and credits
            </Link>
          </p>
        </>
      )}
    </>
  );
}
