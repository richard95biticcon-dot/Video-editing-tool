import { describe, expect, it } from 'vitest';
import { CATALOG } from '../test/fixtures.tsx';
import { creditedPeople, groupByCategory, libraryFacts, parseCredit } from './catalog.ts';
import { recommendTracks } from './recommend.ts';

describe('catalog views', () => {
  it('groups tracks under their categories and adds up the lessons', () => {
    const groups = groupByCategory(CATALOG);
    expect(groups.map((group) => [group.category.title, group.tracks.length, group.lessons])).toEqual([
      ['Offers & Monetization', 2, 40],
      ['Copy & Persuasion', 2, 60],
      ['Lead Generation & Traffic', 1, 30],
    ]);
  });

  it('keeps a track whose category is not listed, and drops empty categories', () => {
    const groups = groupByCategory({
      ...CATALOG,
      categories: [...CATALOG.categories, { id: 'empty', title: 'Empty' }],
      tracks: [...CATALOG.tracks, { id: 'stray', title: 'Stray', category: 'missing', tagline: '', thinkers: [], lessons: 1, minutes: 5 }],
    });
    expect(groups.map((group) => group.category.id)).toEqual(['offers-monetization', 'copy-persuasion', 'acquisition', 'other']);
  });

  it('splits a credit into the person and the work', () => {
    expect(parseCredit('Alex Hormozi — $100M Offers')).toEqual({ person: 'Alex Hormozi', work: '$100M Offers' });
    expect(parseCredit('Claude Hopkins')).toEqual({ person: 'Claude Hopkins', work: null });
    expect(parseCredit('Al Ries and Jack Trout — Positioning: The Battle for Your Mind')).toEqual({
      person: 'Al Ries and Jack Trout',
      work: 'Positioning: The Battle for Your Mind',
    });
  });

  it('lists everyone credited once, with the tracks that build on them', () => {
    const people = creditedPeople(CATALOG);
    expect(people.map((entry) => entry.person)).toEqual(['Alex Hormozi', 'Claude Hopkins', 'Dan Kennedy', 'Eugene Schwartz', 'Hermann Simon', 'Seth Godin']);
    expect(people.find((entry) => entry.person === 'Alex Hormozi')?.tracks.map((track) => track.id)).toEqual(['offers', 'lead-generation']);
  });

  it('computes every public number from the catalog', () => {
    expect(libraryFacts(CATALOG)).toEqual({ tracks: 5, lessons: 130, hours: 17, averageMinutes: 8, people: 6, categories: 3 });
    expect(libraryFacts({ categories: [], tracks: [], totals: { tracks: 0, lessons: 0, minutes: 0 } })).toEqual({
      tracks: 0,
      lessons: 0,
      hours: 0,
      averageMinutes: 0,
      people: 0,
      categories: 0,
    });
  });
});

describe('recommendations', () => {
  it('puts a picked track that fits the goal first, and explains why', () => {
    const [first, second] = recommendTracks(CATALOG, { interests: ['offers', 'email-marketing'], goalId: 'first-customers', experience: 'beginner' });
    expect(first?.track.id).toBe('offers');
    expect(first?.reason).toBe('You picked it, and it fits your goal: win my first customers.');
    expect(second?.track.id).toBe('email-marketing');
    expect(second?.reason).toBe('You picked this track.');
  });

  it('follows the goal when nothing was picked', () => {
    const picks = recommendTracks(CATALOG, { interests: [], goalId: 'convert-more', experience: '' });
    expect(picks[0]?.track.id).toBe('copywriting');
    expect(picks[0]?.reason).toBe('Fits your goal: turn more attention into sales.');
    expect(picks.map((pick) => pick.track.id)).toContain('email-marketing');
  });

  it('never recommends a track with no published lessons', () => {
    const picks = recommendTracks(CATALOG, { interests: ['pricing'], goalId: 'grow-revenue', experience: 'advanced' }, 10);
    expect(picks.map((pick) => pick.track.id)).not.toContain('pricing');
    expect(picks).toHaveLength(4);
  });

  it('still has a plan for a member who skipped every question', () => {
    const picks = recommendTracks(CATALOG, { interests: [], goalId: null, experience: '' });
    expect(picks).toHaveLength(3);
    expect(picks[0]?.reason).toBe('A foundation the other tracks build on.');
  });

  it('is empty while the library is', () => {
    const empty = { ...CATALOG, tracks: CATALOG.tracks.map((track) => ({ ...track, lessons: 0, minutes: 0 })) };
    expect(recommendTracks(empty, { interests: ['offers'], goalId: 'first-customers', experience: 'beginner' })).toEqual([]);
  });
});
