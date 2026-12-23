import { useMemo, useState } from 'react';
import { LibraryBig, Search, SearchX } from 'lucide-react';
import { BRAND, type Catalog } from '@guild/shared';
import { useCatalog, useSupportEmail } from '@/lib/config.ts';
import { Alert, Card, EmptyState, ErrorState, Field, Input, Skeleton, SkeletonGroup, formatNumber, pluralize } from '@/ui';
import { PublicHeader, PublicSection, TEXT_LINK } from '../components/PublicPage.tsx';
import { creditedPeople, groupByCategory, parseCredit, type CategoryGroup } from '../lib/catalog.ts';

const PRINCIPLES: ReadonlyArray<{ title: string; body: string }> = [
  {
    title: 'Every lesson names its source',
    body: 'A lesson starts from a baseline idea and says whose it is: the person, and the book, talk or framework it comes from. Where an idea is common practice with no single originator, the lesson says that instead.',
  },
  {
    title: 'Original writing, never a copy',
    body: 'Lessons explain ideas in their own words and add their own examples. They do not reproduce passages from the books and courses they build on, and they are not a substitute for them.',
  },
  {
    title: 'The upgrade is ours to answer for',
    body: 'Each lesson goes a step beyond its source. That part is the library\'s own work: if it is wrong, the mistake is ours, not the original author\'s.',
  },
];

/** Keeps the tracks (and their groups) that mention the query in a title, a tagline or a credit. */
function filterGroups(groups: ReadonlyArray<CategoryGroup>, query: string): CategoryGroup[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...groups];
  return groups
    .map((group) => ({
      ...group,
      tracks: group.tracks.filter((track) => [track.title, track.tagline, ...track.thinkers].some((text) => text.toLowerCase().includes(needle))),
    }))
    .filter((group) => group.tracks.length > 0);
}

function Credits({ catalog }: { catalog: Catalog }) {
  const [query, setQuery] = useState('');
  const groups = useMemo(() => groupByCategory(catalog), [catalog]);
  const people = useMemo(() => creditedPeople(catalog), [catalog]);
  const visible = useMemo(() => filterGroups(groups, query), [groups, query]);
  const shownTracks = visible.reduce((count, group) => count + group.tracks.length, 0);

  if (groups.length === 0) {
    return (
      <Card padding="none">
        <EmptyState icon={LibraryBig} title="No tracks are published yet" description="Credits appear here as soon as the library has tracks to credit." />
      </Card>
    );
  }

  return (
    <>
      <div className="max-w-md">
        <Field label="Find a person, a book or a track" hint={query.trim() ? `${pluralize(shownTracks, 'track')} of ${formatNumber(catalog.tracks.length)} shown.` : undefined}>
          <Input
            type="search"
            name="q"
            autoComplete="off"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            leading={<Search aria-hidden="true" />}
            placeholder="e.g. Ogilvy, positioning, email"
          />
        </Field>
      </div>

      {visible.length === 0 ? (
        <Card padding="none" className="mt-8">
          <EmptyState
            icon={SearchX}
            title="Nothing matches that search"
            description="Try a surname, part of a book title or a topic."
            action={{ label: 'Clear the search', onClick: () => setQuery(''), variant: 'secondary' }}
          />
        </Card>
      ) : (
        <div className="mt-10 flex flex-col gap-12">
          {visible.map((group) => (
            <section key={group.category.id} aria-labelledby={`sources-${group.category.id}`}>
              <h3 id={`sources-${group.category.id}`} className="text-heading">
                {group.category.title}
              </h3>
              <ul className="mt-4 grid gap-4 md:grid-cols-2">
                {group.tracks.map((track) => (
                  <Card as="li" key={track.id} padding="sm" className="sm:p-5">
                    <h4 className="text-subheading text-fg">{track.title}</h4>
                    <p className="mt-0.5 text-caption text-muted">{track.tagline}</p>
                    {track.thinkers.length > 0 ? (
                      <ul className="mt-3 flex flex-col gap-1.5 border-t border-line pt-3" aria-label={`${track.title} builds on`}>
                        {track.thinkers.map((thinker) => {
                          const credit = parseCredit(thinker);
                          return (
                            <li key={thinker} className="text-sm text-fg">
                              <span className="font-semibold">{credit.person}</span>
                              {credit.work ? <span className="text-muted"> · {credit.work}</span> : null}
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="mt-3 border-t border-line pt-3 text-caption text-muted">This track builds on common practice rather than one named source.</p>
                    )}
                  </Card>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {people.length > 0 && !query.trim() ? (
        <section aria-labelledby="sources-people" className="mt-14 border-t border-line pt-10">
          <h3 id="sources-people" className="text-heading">
            Everyone credited, A to Z
          </h3>
          <p className="mt-1 text-sm text-muted">{formatNumber(people.length)} people and traditions, with the number of tracks that build on each.</p>
          <ul className="mt-5 columns-1 gap-x-10 text-sm sm:columns-2 lg:columns-3">
            {people.map((entry) => (
              <li key={entry.person} className="flex break-inside-avoid items-baseline justify-between gap-3 border-b border-line py-2">
                <span className="min-w-0 font-medium text-fg">{entry.person}</span>
                <span className="shrink-0 text-caption text-muted tabular-nums">{pluralize(entry.tracks.length, 'track')}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

/** /sources — the thinkers and works each track builds on, from the live catalog, with the independence notice. */
export default function SourcesPage() {
  const supportEmail = useSupportEmail();
  const catalog = useCatalog();

  let body;
  if (catalog.isPending) {
    body = (
      <SkeletonGroup label="Loading the credits" className="grid gap-4 md:grid-cols-2">
        {[0, 1, 2, 3, 4, 5].map((item) => (
          <Skeleton key={item} className="h-40 rounded-xl" />
        ))}
      </SkeletonGroup>
    );
  } else if (catalog.isError) {
    body = (
      <Card padding="none">
        <ErrorState title="The credits could not load" error={catalog.error} onRetry={() => void catalog.refetch()} retrying={catalog.isRefetching} />
      </Card>
    );
  } else {
    body = <Credits catalog={catalog.data} />;
  }

  return (
    <>
      <PublicHeader
        eyebrow="Sources and credits"
        title={
          <>
            Standing on <span className="mark-ember">named</span> shoulders
          </>
        }
        lead={`Nothing in marketing is invented from nothing. This page lists the people and works every track of ${BRAND.name} builds on, so you always know where an idea started and where to read the original.`}
      >
        <Alert tone="neutral" title="Independent, and glad to give credit" className="max-w-3xl">
          {BRAND.independenceNotice}
        </Alert>
      </PublicHeader>

      <PublicSection band title="How the library uses its sources">
        <ul className="grid gap-8 md:grid-cols-3">
          {PRINCIPLES.map((principle) => (
            <li key={principle.title} className="border-l-2 border-accent pl-5">
              <h3 className="text-heading">{principle.title}</h3>
              <p className="mt-2 text-body text-muted">{principle.body}</p>
            </li>
          ))}
        </ul>
      </PublicSection>

      <PublicSection id="credits" title="Who each track builds on" lead="Grouped the way the library is. Search for a name to see every track that draws on it.">
        {body}
      </PublicSection>

      <section className="page-container pb-16 sm:pb-24">
        <Card variant="sunken" padding="lg">
          <h2 className="text-heading">Spotted a wrong credit?</h2>
          <p className="mt-2 max-w-2xl text-body text-muted">
            If an idea is attributed to the wrong person or work, or you are an author and want something corrected or removed, write to{' '}
            <a className={TEXT_LINK} href={`mailto:${supportEmail}`}>
              {supportEmail}
            </a>
            .
          </p>
        </Card>
      </section>
    </>
  );
}
