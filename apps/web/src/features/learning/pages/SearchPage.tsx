import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BookOpen, Hash, LibraryBig, MessageSquareText, Search, SearchX, UserRound } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import type { SearchHit } from '@guild/shared';
import { LESSON_LEVELS, LESSON_LEVEL_LABELS, type LessonLevel, type LessonSearchHit } from '@guild/shared/learning';
import { useCatalog } from '@/lib/config.ts';
import { cn } from '@/lib/cn.ts';
import { Button, Card, EmptyState, ErrorState, Field, Input, PageHeader, Section, SegmentedControl, Select, Skeleton, SkeletonGroup, pluralize } from '@/ui';
import { useCommunitySearch, useLessonSearch } from '../api.ts';
import { Highlight, LessonStateIcon, LevelBadge, Minutes, PlanLockBadge, queryTerms } from '../components.tsx';
import { useDebounced } from '../hooks.ts';

type Scope = 'all' | 'lessons' | 'community';
const SCOPES: { value: Scope; label: string }[] = [
  { value: 'all', label: 'Everything' },
  { value: 'lessons', label: 'Lessons' },
  { value: 'community', label: 'Community' },
];
const isScope = (value: string | null): value is Scope => SCOPES.some((scope) => scope.value === value);
const isLevel = (value: string | null): value is LessonLevel => LESSON_LEVELS.some((level) => level === value);

const LESSON_LIMIT = 30;
const MIN_QUERY = 2;

const COMMUNITY_ICONS: Record<SearchHit['kind'], typeof Hash> = {
  post: MessageSquareText,
  member: UserRound,
  space: Hash,
  lesson: BookOpen,
  track: LibraryBig,
};
const COMMUNITY_LABELS: Record<SearchHit['kind'], string> = { post: 'Post', member: 'Member', space: 'Space', lesson: 'Lesson', track: 'Track' };

function ResultsSkeleton({ label }: { label: string }) {
  return (
    <SkeletonGroup label={label} className="grid gap-3">
      {Array.from({ length: 4 }, (_, index) => (
        <Card key={index} padding="sm">
          <Skeleton className="mb-2 h-5 w-2/3" />
          <Skeleton className="h-3.5 w-full" />
        </Card>
      ))}
    </SkeletonGroup>
  );
}

function LessonResult({ hit, terms }: { hit: LessonSearchHit; terms: string[] }) {
  const track = hit.kind === 'track';
  return (
    <li>
      <Link to={hit.url} className="group flex items-start gap-3 rounded-xl px-3 py-3.5 transition-colors duration-(--duration-fast) hover:bg-fg/5 focus-visible:outline-offset-[-2px] sm:px-4">
        {track ? (
          <span aria-hidden="true" className="mt-0.5 grid size-6 shrink-0 place-items-center text-brand-text">
            <LibraryBig className="size-5" />
          </span>
        ) : (
          <LessonStateIcon state={hit.state ?? 'available'} locked={hit.locked} className="mt-0.5" />
        )}
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-[0.9375rem] leading-snug font-semibold text-fg group-hover:text-brand-text sm:text-base">
              <Highlight text={hit.title} terms={terms} />
            </span>
            {hit.locked ? <PlanLockBadge /> : null}
          </span>
          <span className="mt-1 line-clamp-3 block text-[0.875rem] leading-relaxed text-muted">
            <Highlight text={hit.snippet} terms={terms} />
          </span>
          <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-muted">
            <span>{track ? hit.subtitle : hit.trackTitle}</span>
            {hit.level ? <LevelBadge level={hit.level} /> : null}
            {hit.minutes > 0 ? <Minutes minutes={hit.minutes} /> : null}
          </span>
        </span>
      </Link>
    </li>
  );
}

function CommunityResult({ hit, terms }: { hit: SearchHit; terms: string[] }) {
  const Icon = COMMUNITY_ICONS[hit.kind] ?? MessageSquareText;
  return (
    <li>
      <Link to={hit.url} className="group flex items-start gap-3 rounded-xl px-3 py-3 transition-colors duration-(--duration-fast) hover:bg-fg/5 focus-visible:outline-offset-[-2px] sm:px-4">
        <span aria-hidden="true" className="mt-0.5 grid size-6 shrink-0 place-items-center text-muted">
          <Icon className="size-[1.125rem]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[0.9375rem] leading-snug font-semibold text-fg group-hover:text-brand-text">
            <Highlight text={hit.title} terms={terms} />
          </span>
          <span className="mt-0.5 line-clamp-2 block text-caption text-muted">
            <span className="font-medium">{COMMUNITY_LABELS[hit.kind] ?? 'Result'}</span>
            {hit.subtitle ? <> · {hit.subtitle}</> : null}
          </span>
        </span>
      </Link>
    </li>
  );
}

/**
 * /search — one box over the lesson library and the community. Lessons come from this feature's full-text
 * index; posts, members and spaces come from the community's own endpoint, which may be missing or down:
 * then the lesson results simply stand alone, with a quiet note.
 */
export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const urlQuery = params.get('q') ?? '';
  const scopeParam = params.get('scope');
  const scope: Scope = isScope(scopeParam) ? scopeParam : 'all';
  const levelParam = params.get('level');
  const level: LessonLevel | '' = isLevel(levelParam) ? levelParam : '';
  const track = params.get('track') ?? '';

  const [text, setText] = useState(urlQuery);
  const [synced, setSynced] = useState(urlQuery);
  // The URL is the source of truth (the top-bar search, back and forward all change it).
  if (synced !== urlQuery) {
    setSynced(urlQuery);
    setText(urlQuery);
  }
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (urlQuery === '') input.current?.focus();
    // Only on arrival: focus must not jump back to the box while the member reads results.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const update = (changes: Record<string, string>, replace = true) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(changes)) {
          if (value === '' || (key === 'scope' && value === 'all')) next.delete(key);
          else next.set(key, value);
        }
        return next;
      },
      { replace },
    );
  };

  // Typing searches by itself after a pause; Enter searches at once.
  const typed = useDebounced(text.trim(), 350);
  useEffect(() => {
    if (typed !== urlQuery.trim() && typed === text.trim()) update({ q: typed });
    // `update` and `text` are read at the moment the debounce settles.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typed]);
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    update({ q: text.trim() }, false);
  };

  const query = urlQuery.trim();
  const ready = query.length >= MIN_QUERY;
  const terms = queryTerms(query);
  const catalog = useCatalog();
  const lessons = useLessonSearch(query, { track, level, limit: LESSON_LIMIT, enabled: scope !== 'community' });
  const community = useCommunitySearch(query, scope !== 'lessons');

  const lessonHits = lessons.data ?? [];
  const communityHits = (community.data ?? []).filter((hit) => typeof hit?.url === 'string' && typeof hit?.title === 'string');
  const showLessons = scope !== 'community';
  const showCommunity = scope !== 'lessons';
  // Not built yet (404) is not worth a word; a failure of something that exists gets one quiet line.
  const communityMissing = community.isError && community.error.code === 'not_found';
  const communityDown = community.isError && !communityMissing;
  const filtered = level !== '' || track !== '';
  const nothing =
    ready &&
    (!showLessons || (lessons.isSuccess && lessonHits.length === 0)) &&
    (!showCommunity || community.isError || (community.isSuccess && communityHits.length === 0)) &&
    !(showLessons && lessons.isError);

  return (
    <>
      <PageHeader title="Search" description="Lessons, tracks, posts, people and spaces.">
        <form role="search" onSubmit={onSubmit} className="flex max-w-2xl items-center gap-2">
          <Input
            ref={input}
            type="search"
            name="q"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Try “guarantee”, “welcome email” or a name"
            aria-label="Search"
            autoComplete="off"
            enterKeyHint="search"
            leading={<Search aria-hidden="true" />}
            wrapperClassName="flex-1"
            className="[&::-webkit-search-cancel-button]:hidden"
          />
          <Button type="submit" className="hidden sm:inline-flex">
            Search
          </Button>
        </form>
        <div className="mt-4 flex flex-col gap-3">
          <div className="scrollbar-none -mx-(--page-gutter) overflow-x-auto px-(--page-gutter) sm:mx-0 sm:px-0">
            <SegmentedControl label="What to search" size="sm" value={scope} onValueChange={(value) => update({ scope: value })} options={SCOPES} />
          </div>
          {showLessons ? (
            <div className="grid max-w-2xl gap-3 sm:grid-cols-2">
              <Field label="Track" hideLabel>
                <Select
                  value={track}
                  onChange={(event) => update({ track: event.target.value })}
                  options={[{ value: '', label: 'All tracks' }, ...(catalog.data?.tracks ?? []).map((entry) => ({ value: entry.id, label: entry.title }))]}
                />
              </Field>
              <Field label="Level" hideLabel>
                <Select
                  value={level}
                  onChange={(event) => update({ level: event.target.value })}
                  options={[{ value: '', label: 'All levels' }, ...LESSON_LEVELS.map((entry) => ({ value: entry, label: LESSON_LEVEL_LABELS[entry] }))]}
                />
              </Field>
            </div>
          ) : null}
        </div>
      </PageHeader>

      {!ready ? (
        <Card padding="none">
          <EmptyState
            icon={Search}
            title={query.length > 0 ? 'Keep typing' : 'Search the whole guild'}
            description={
              query.length > 0
                ? 'Two letters or more.'
                : 'Lesson search reads titles, summaries, tags and the full text of every lesson. Community search covers posts, members and spaces.'
            }
            action={{ label: 'Browse the library', to: '/learn', variant: 'secondary' }}
          />
        </Card>
      ) : nothing ? (
        <Card padding="none">
          <EmptyState
            icon={SearchX}
            title={`Nothing found for “${query}”`}
            description={filtered ? 'Nothing matches inside the track and level you picked.' : 'Check the spelling, or try a broader word.'}
            action={filtered ? { label: 'Search all tracks and levels', onClick: () => update({ track: '', level: '' }), variant: 'secondary' } : { label: 'Browse the library', to: '/learn', variant: 'secondary' }}
          />
          {communityDown ? <p className="px-6 pb-6 text-center text-caption text-faint">Community results are not available right now.</p> : null}
        </Card>
      ) : (
        <div className={cn((lessons.isFetching || community.isFetching) && 'opacity-80 transition-opacity')}>
          <p className="sr-only" role="status">
            {lessons.isFetching || community.isFetching
              ? 'Searching'
              : [
                  showLessons && lessons.isSuccess ? `${pluralize(lessonHits.length, 'lesson result')}` : '',
                  showCommunity && community.isSuccess ? `${pluralize(communityHits.length, 'community result')}` : '',
                ]
                  .filter(Boolean)
                  .join(', ')}
          </p>
          {showLessons ? (
            <Section
              title="Lessons"
              description={lessons.isSuccess ? `${pluralize(lessonHits.length, 'result')}${lessonHits.length === LESSON_LIMIT ? ' (the best matches)' : ''}` : undefined}
            >
              {lessons.isPending ? (
                <ResultsSkeleton label="Searching lessons" />
              ) : lessons.isError ? (
                <Card padding="none">
                  <ErrorState size="sm" error={lessons.error} title="Lesson search did not answer" onRetry={() => void lessons.refetch()} retrying={lessons.isFetching} />
                </Card>
              ) : lessonHits.length === 0 ? (
                <Card padding="sm" className="text-body text-muted">
                  No lesson matches “{query}”{filtered ? ' with these filters' : ''}.
                </Card>
              ) : (
                <Card padding="none" className="p-1.5">
                  <ul className="divide-y divide-line/70">
                    {lessonHits.map((hit) => (
                      <LessonResult key={`${hit.kind}:${hit.id}`} hit={hit} terms={terms} />
                    ))}
                  </ul>
                </Card>
              )}
            </Section>
          ) : null}

          {showCommunity && !communityMissing ? (
            <Section title="Community" description={community.isSuccess ? pluralize(communityHits.length, 'result') : undefined}>
              {community.isPending ? (
                <ResultsSkeleton label="Searching the community" />
              ) : communityDown ? (
                <Card padding="sm" className="flex flex-wrap items-center justify-between gap-3 text-body text-muted">
                  Community results are not available right now.
                  <Button size="sm" variant="secondary" onClick={() => void community.refetch()} loading={community.isFetching}>
                    Try again
                  </Button>
                </Card>
              ) : communityHits.length === 0 ? (
                <Card padding="sm" className="text-body text-muted">
                  No post, member or space matches “{query}”.
                </Card>
              ) : (
                <Card padding="none" className="p-1.5">
                  <ul className="divide-y divide-line/70">
                    {communityHits.map((hit) => (
                      <CommunityResult key={`${hit.kind}:${hit.id}`} hit={hit} terms={terms} />
                    ))}
                  </ul>
                </Card>
              )}
            </Section>
          ) : null}
        </div>
      )}
    </>
  );
}
