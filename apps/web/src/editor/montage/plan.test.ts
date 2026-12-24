import { CommandError, makeAsset, startProject, type Asset } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { NO_FILTERS, type Look } from '../panels/media/listing';
import { allShots, heardOf, inputOf, markedOneByOne, moved, nearestBar, planOf, shotsIn, sorted, USUAL, type Plan } from './plan';

const file = (id: string, more: Partial<Asset> = {}) => makeAsset({ id, kind: 'video', name: `${id}.mov`, duration: 20, width: 1080, height: 1920, fps: 30, status: 'ready', createdAt: 1, ...more });
const MINUTE = 60_000;
const beats = Array.from({ length: 60 }, (_, i) => i * 0.5);
const song = file('song', { kind: 'audio', name: 'Song.mp3', duration: 30, width: 0, height: 0, fps: 0, beats, repeats: { bar: 4, one: 1, end: 30, fades: 30, places: [] } });
const assets = {
  a: file('a', { filmedAt: '2026-05-02T10:00:00', createdAt: 9 * MINUTE }), b: file('b', { filmedAt: '2026-05-01T10:00:00', createdAt: 8 * MINUTE }), c: file('c', { createdAt: 7 * MINUTE }),
  logo: file('logo', { kind: 'image', role: 'logo' }), song,
};
const project = { ...startProject('edit'), assets };
const look: Look = { binId: null, query: '', filters: NO_FILTERS, sort: 'name' };

describe('which shots are meant', () => {
  it('leaves out logos and sounds, unless a logo is all there is', () => {
    expect(shotsIn(assets, ['song', 'logo', 'b', 'a', 'gone'])).toEqual(['b', 'a']);
    expect(shotsIn(assets, ['logo'])).toEqual(['logo']);
    expect(allShots(assets)).toEqual(['a', 'b', 'c']);
    expect(allShots({ logo: assets.logo })).toEqual([]);
  });

  it('leaves out screenshots that only lie in the same folder', () => {
    const more = { ...assets, map: file('map', { kind: 'image', name: 'Screenshot 2026-12-12 at 09.12.44.png' }), app: file('app', { role: 'screen-recording' }) };
    expect(allShots(more)).toEqual(['a', 'b', 'c']);
    expect(shotsIn(more, ['map', 'app', 'a', 'b'], ['folder'])).toEqual(['a', 'b']);
    // Marked by hand it is wanted, and so it is when there is nothing else.
    expect(shotsIn(more, ['map', 'a'], ['map', 'a'])).toEqual(['map', 'a']);
    expect(allShots({ map: more.map, app: more.app, logo: assets.logo })).toEqual(['map', 'app']);
  });

  it('tells files that were marked one by one from those that were marked together', () => {
    expect(markedOneByOne(project, ['c', 'a', 'b'], look)).toBe(true);
    expect(markedOneByOne(project, ['a', 'b', 'c'], look)).toBe(false);
    // Newest first is the order of the library now, so these were marked with one drag.
    expect(markedOneByOne(project, ['a', 'b', 'c'], { ...look, sort: 'newest' })).toBe(false);
    expect(markedOneByOne(project, ['a', 'b', 'c'], { ...look, sort: 'oldest' })).toBe(true);
  });

  it('puts them in the order of filming, with what has no date at the end', () => {
    expect(sorted(assets, ['a', 'c', 'b'], 'filmed')).toEqual(['b', 'a', 'c']);
    expect(sorted(assets, ['c', 'b', 'a'], 'name')).toEqual(['a', 'b', 'c']);
    expect(sorted(assets, ['c', 'a', 'b'], 'given')).toEqual(['c', 'a', 'b']);
  });

  it('moves one in front of another', () => {
    expect(moved(['a', 'b', 'c', 'd'], 2, 0)).toEqual(['c', 'a', 'b', 'd']);
    expect(moved(['a', 'b', 'c', 'd'], 0, 3)).toEqual(['b', 'c', 'a', 'd']);
    expect(moved(['a', 'b', 'c', 'd'], 0, 4)).toEqual(['b', 'c', 'd', 'a']);
  });
});

describe('what would come of it', () => {
  it('is what the edit makes, with the seconds of the song that are heard', () => {
    const plan = planOf(project, inputOf(['b', 'a', 'c'], { id: 'song', from: 9 }, USUAL)) as Plan;
    expect(plan.cuts.map((c) => c.assetId)).toEqual(['b', 'a', 'c']);
    expect(plan.main.clips.map((c) => c.start)).toEqual(plan.cuts.map((c) => c.start * 30));
    expect(heardOf(plan, 'song')).toEqual({ from: 9, to: expect.closeTo(9 + (plan.end - plan.start) / 30, 6) });
    expect(heardOf(plan, 'other')).toBeNull();
    // Nothing was made yet.
    expect(project.sequences[project.activeSequenceId]!.tracks.every((t) => !t.clips.length)).toBe(true);
  });

  it('is a reason in words when it cannot be made', () => {
    const none = planOf(project, inputOf(['a'], null, USUAL));
    expect(none).toBeInstanceOf(CommandError);
    expect(none).toMatchObject({ message: 'There is no music on the timeline.', hint: 'Choose a song first.' });
    const early = planOf({ ...project, assets: { ...assets, song: { ...song, beats: undefined as never } } }, inputOf(['a'], { id: 'song', from: 0 }, USUAL));
    expect(early).toMatchObject({ message: 'The beats of "Song.mp3" are not known yet.' });
  });

  it('asks for a length, a pace and a place the way they were chosen', () => {
    const wishes = { ...USUAL, length: 'seconds' as const, seconds: 15, pace: 'beats' as const, beats: 3, quiet: true, replace: true };
    expect(inputOf(['a'], { id: 'song', from: null }, wishes)).toEqual({ shots: [{ assetId: 'a' }], seconds: 15, beats: 3, slow: true, sound: 'quiet', replace: true });
    expect(inputOf(['a'], { id: 'song', from: 2 }, { ...USUAL, length: 'end' })).toEqual({ shots: [{ assetId: 'a' }], songId: 'song', songFrom: 2, toEnd: true, pace: 'music', slow: true, sound: 'off', replace: false });
  });
});

it('lets a song begin with a bar', () => {
  // The first bar begins at second 1, and every bar is two seconds long.
  expect(nearestBar(song, 4.2)).toBe(5);
  expect(nearestBar(song, 3.9)).toBe(3);
  expect(nearestBar({ ...song, repeats: undefined as never }, 4.2)).toBe(4);
  expect(nearestBar({ ...song, beats: undefined as never }, 4.2)).toBe(4.2);
});
