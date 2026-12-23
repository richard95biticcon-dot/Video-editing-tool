import type { Clip, TranscriptWord } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Manner } from './manner';

vi.hoisted(() => {
  // There is no canvas here. Its capitals are as high as those of Inter.
  class OffscreenCanvas { getContext = () => ({ font: '', measureText: () => ({ actualBoundingBoxAscent: 145.4 }) }); }
  Object.assign(globalThis, { OffscreenCanvas, window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {}, load: async () => [] } }, location: { pathname: '/p/x/edit', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { emptyHistory, makeAsset, makeClip, makeProject, makeSequence, makeTrack } = await import('@cutroom/core');
const { getSequence, run, undo, useProjectStore } = await import('../state/project');
const { beside, doLike } = await import('./like');
const { traits } = await import('./manner');

const beats = Array.from({ length: 80 }, (_, i) => i * 0.5);
const film: Manner = {
  seconds: 20, cuts: [2, 4, 6, 8, 10, 12, 14, 16, 18], pace: { shots: 10, perMinute: 30, usual: 2 }, rhythm: { on: 9, of: 9, every: 4 }, loudness: -11.2, colours: null,
  captions: { letter: 0.074, y: 0.05, words: 1, lines: 1, seen: 0.7 },
};

const words: TranscriptWord[] = 'Your pan sticks every morning. Ours never does. It takes one drop of oil and no soap. Try it for thirty days and send it back when you do not love it.'
  .split(' ').map((text, i) => ({ text, start: i * 0.6, end: i * 0.6 + 0.5 }));

beforeEach(() => {
  const assets = {
    talk: makeAsset({ id: 'talk', kind: 'video', name: 'talk.mp4', duration: 60, width: 1080, height: 1920, fps: 30, hasAudio: true, hasTranscript: true }),
    song: makeAsset({ id: 'song', kind: 'audio', name: 'song.mp3', duration: 60, hasAudio: true, beats, role: 'music' }),
  };
  const seq = makeSequence({ id: 'seq', width: 1080, height: 1920, fps: 30, tracks: [
    makeTrack('video', { id: 'main', role: 'main', clips: [makeClip('video', { id: 'a', start: 0, duration: 600, assetId: 'talk' })] }),
    makeTrack('audio', { id: 'music', role: 'music', clips: [makeClip('audio', { id: 'm', start: 0, duration: 600, assetId: 'song' })] }),
  ] });
  const project = makeProject('Test', 'edit', { assets, sequences: { seq }, activeSequenceId: 'seq' });
  useProjectStore.setState({ status: 'ready', project, history: emptyHistory(), transcripts: { talk: { assetId: 'talk', language: 'en', words } as never }, selection: [] });
});

const captions = (): { clips: Clip[]; captionStyle?: object } => getSequence().tracks.find((t) => t.role === 'captions')!;

describe('making a timeline like a film', () => {
  it('does what can be done, as one step to undo, and leaves out the rest', async () => {
    const before = structuredClone(getSequence());
    const told = await doLike(film, traits);
    // The new cuts are on the beat as they are made, and the film has no colours to take over.
    expect(told.map((t) => t.trait)).toEqual(['pace', 'captions', 'loudness']);
    const seq = getSequence();
    expect(seq.loudness).toBe(-11);
    expect(captions().captionStyle).toMatchObject({ size: 110, y: 0.05, maxWords: 1, maxLines: 1 });
    expect(captions().clips.every((c) => c.caption!.words.length === 1)).toBe(true);
    expect(seq.tracks.find((t) => t.id === 'main')!.clips.length).toBeGreaterThan(8);
    const rows = Object.fromEntries((await beside(film)).map((r) => [r.trait, r.alike]));
    expect(rows).toEqual({ pace: true, beat: true, captions: true, colours: false, loudness: true });
    undo();
    expect(getSequence()).toEqual(before);
  });

  it('does nothing twice', async () => {
    await doLike(film, traits);
    const once = getSequence();
    expect(await doLike(film, traits)).toEqual([]);
    expect(getSequence()).toBe(once);
  });

  it('writes captions again only for another number of words', async () => {
    run('add_captions', { preset: 'clean', maxWords: 2 });
    const pages = captions().clips.length;
    await doLike(film, ['captions']);
    expect(captions().clips).toHaveLength(pages);
    expect(captions().captionStyle).toMatchObject({ preset: 'clean', size: 110, maxWords: 2 });
    await doLike({ ...film, captions: { ...film.captions!, words: 5, lines: 2 } }, ['captions']);
    expect(captions().clips.length).toBeLessThan(pages);
  });

  it('stops when somebody opens another timeline', async () => {
    const going = doLike(film, ['captions', 'loudness']);
    run('duplicate_sequence', {});
    const other = getSequence().id;
    expect(other).not.toBe('seq');
    await expect(going).rejects.toThrow('Another timeline was opened');
    expect(useProjectStore.getState().project!.sequences[other]!.loudness).toBe(-14);
  });
});
