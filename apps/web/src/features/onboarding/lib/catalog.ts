import type { Catalog, CatalogCategory, CatalogTrack } from '@guild/shared';

/**
 * Read-only views over the public catalog (GET /api/catalog). Every number the public pages and the
 * wizard show about the library is computed here from what the server reports, never written by hand.
 */

export interface CategoryGroup {
  category: CatalogCategory;
  tracks: CatalogTrack[];
  /** published lessons in the category */
  lessons: number;
  minutes: number;
}

const UNCATEGORISED: CatalogCategory = { id: 'other', title: 'More tracks' };

/** Tracks grouped under their category, in the catalog's own order. Empty categories are dropped. */
export function groupByCategory(catalog: Catalog): CategoryGroup[] {
  const groups = new Map<string, CategoryGroup>();
  for (const category of catalog.categories) groups.set(category.id, { category, tracks: [], lessons: 0, minutes: 0 });

  let orphans: CategoryGroup | null = null;
  for (const track of catalog.tracks) {
    let group = groups.get(track.category);
    if (!group) {
      // A track whose category is missing from the list still deserves to be shown.
      orphans ??= { category: UNCATEGORISED, tracks: [], lessons: 0, minutes: 0 };
      group = orphans;
    }
    group.tracks.push(track);
    group.lessons += track.lessons;
    group.minutes += track.minutes;
  }

  const ordered = [...groups.values()].filter((group) => group.tracks.length > 0);
  if (orphans) ordered.push(orphans);
  return ordered;
}

export interface Credit {
  /** The person, people or tradition credited. */
  person: string;
  /** The book, framework or idea, when the catalog names one. */
  work: string | null;
}

/** "Alex Hormozi — $100M Offers" -> { person: "Alex Hormozi", work: "$100M Offers" }. */
export function parseCredit(text: string): Credit {
  const match = /^(.*?)\s+[—–]\s+(.*)$/.exec(text.trim());
  if (!match) return { person: text.trim(), work: null };
  const person = (match[1] ?? '').trim();
  const work = (match[2] ?? '').trim();
  return { person: person || text.trim(), work: work || null };
}

export interface CreditedPerson {
  person: string;
  /** Tracks that build on this person's ideas, in catalog order. */
  tracks: CatalogTrack[];
}

/** Everyone the library credits, alphabetically, with the tracks that build on their work. */
export function creditedPeople(catalog: Catalog): CreditedPerson[] {
  const people = new Map<string, CreditedPerson>();
  for (const track of catalog.tracks) {
    for (const thinker of track.thinkers) {
      const { person } = parseCredit(thinker);
      if (!person) continue;
      const key = person.toLowerCase();
      const entry = people.get(key) ?? { person, tracks: [] };
      if (!entry.tracks.includes(track)) entry.tracks.push(track);
      people.set(key, entry);
    }
  }
  return [...people.values()].sort((a, b) => a.person.localeCompare(b.person));
}

export interface LibraryFacts {
  tracks: number;
  lessons: number;
  /** Whole hours of reading across every published lesson. */
  hours: number;
  /** Average reading time of one published lesson, in minutes (0 when nothing is published). */
  averageMinutes: number;
  /** Distinct people and traditions credited across all tracks. */
  people: number;
  categories: number;
}

export function libraryFacts(catalog: Catalog): LibraryFacts {
  const { tracks, lessons, minutes } = catalog.totals;
  return {
    tracks,
    lessons,
    hours: Math.round(minutes / 60),
    averageMinutes: lessons > 0 ? Math.round(minutes / lessons) : 0,
    people: creditedPeople(catalog).length,
    categories: groupByCategory(catalog).length,
  };
}
