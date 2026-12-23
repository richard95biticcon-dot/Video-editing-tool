import { makeClip, makeSequence, makeTrack, type Sequence } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { drawnFrom, keptPictures } from './drawn';

const holding = (id: string, ...inner: string[]): Sequence => makeSequence({
  id, name: id, createdAt: 0,
  tracks: [makeTrack('video', { id: `trk_${id}`, clips: [makeClip('text', { id: `cl_${id}`, start: 0, duration: 30 }), ...inner.map((sequenceId, i) => makeClip('sequence', { id: `cl_${id}_${i}`, sequenceId, start: 30 * (i + 1), duration: 30 }))] })],
});

describe('what a picture of a timeline is drawn from', () => {
  const film = holding('film', 'scene', 'scene', 'intro');
  const sequences = { film, scene: holding('scene'), intro: holding('intro', 'logo'), logo: holding('logo'), other: holding('other') };
  const tracks = (id: keyof typeof sequences) => sequences[id].tracks;

  it('is everything on it and in it, each once', () => {
    expect(drawnFrom({ sequences }, film.tracks)).toEqual([tracks('film'), tracks('scene'), tracks('intro'), tracks('logo')]);
    expect(drawnFrom({ sequences }, tracks('other'))).toEqual([tracks('other')]);
  });

  it('comes to an end with timelines that show each other, and with one that is gone', () => {
    const round = { a: holding('a', 'b'), b: holding('b', 'a', 'gone') };
    expect(drawnFrom({ sequences: round }, round.a.tracks)).toEqual([round.a.tracks, round.b.tracks]);
  });

  it('keeps the picture until something on it or in it changes', () => {
    const kept = keptPictures<string>();
    expect(kept.get([])).toBeUndefined();
    kept.set(drawnFrom({ sequences }, film.tracks), 'first');
    expect(kept.get(drawnFrom({ sequences }, film.tracks))).toBe('first');
    expect(kept.get(drawnFrom({ sequences: { ...sequences, other: holding('other', 'logo') } }, film.tracks))).toBe('first');
    // Words on a scene leave the timeline it lies on as it is.
    const changed = { ...sequences, logo: { ...sequences.logo, tracks: [...sequences.logo.tracks] } };
    expect(kept.get(drawnFrom({ sequences: changed }, film.tracks))).toBeUndefined();
  });
});
