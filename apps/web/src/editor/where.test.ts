import { makeAsset, makeProject, runCommand, type Project, type Sequence } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { fitWords, gapAt, momentAt, nearestUse, shownAt, slotFor, slotOn } from './where';

const file = (id: string, duration: number, kind: 'video' | 'image' = 'video') => makeAsset({ id, kind, name: id, status: 'ready', duration, hasAudio: false, width: 1080, height: 1920, fps: 30 });

let project: Project;
const at = (work: (edit: (name: string, input: unknown) => Record<string, string>) => void): Sequence => {
  project = makeProject('Test', 'edit', { assets: { shot: file('shot', 20), other: file('other', 20), still: file('still', 0, 'image') } });
  work((name, input) => {
    const result = runCommand(project, name, input);
    ({ project } = result);
    return result.output as Record<string, string>;
  });
  return project.sequences[project.activeSequenceId]!;
};

describe('match frame', () => {
  it('goes to the file and back to the same frame, at any speed and backwards', () => {
    for (const change of [{}, { speed: 0.5 }, { speed: 2 }, { speed: 1.7 }, { reversed: true }, { speed: 0.4, reversed: true }]) {
      const seq = at((edit) => {
        const { clipId } = edit('add_clip', { assetId: 'shot', at: 1, from: 3, to: 9 });
        edit('set_speed', { clipId, ...change });
      });
      const clip = shownAt(seq, 40, [])!;
      for (let frame = clip.start; frame < clip.start + clip.duration; frame += 7) {
        expect(nearestUse(seq, 'shot', momentAt(clip, frame, seq.fps), 0)).toMatchObject({ clip: { id: clip.id }, frame });
      }
    }
  });

  it('finds the use nearest to the playhead, and nothing for a moment that was cut away', () => {
    const seq = at((edit) => {
      edit('add_clip', { assetId: 'shot', at: 0, from: 2, to: 4 });
      edit('add_clip', { assetId: 'other', at: 2, from: 0, to: 2 });
      edit('add_clip', { assetId: 'shot', at: 4, from: 2, to: 4 });
    });
    expect(nearestUse(seq, 'shot', 3, 0)!.frame).toBeLessThan(60);
    expect(nearestUse(seq, 'shot', 3, 170)!.frame).toBeGreaterThanOrEqual(120);
    expect(nearestUse(seq, 'shot', 10, 0)).toBeNull();
  });

  it('looks at what is seen: not at a title above, nor at a track that is hidden', () => {
    const seq = at((edit) => {
      edit('add_clip', { assetId: 'shot', at: 0, from: 0, to: 4 });
      const { trackId } = edit('add_clip', { assetId: 'other', at: 0, from: 0, to: 4, role: 'broll' });
      edit('add_text', { text: 'Title', at: 0, duration: 4 });
      edit('set_track', { trackId, hidden: true });
    });
    expect(shownAt(seq, 30, [])!.assetId).toBe('shot');
    const other = seq.tracks.flatMap((t) => t.clips).find((c) => c.assetId === 'other')!;
    expect(shownAt(seq, 30, [other.id])!.assetId).toBe('other');
  });

  it('finds a picture that has no time of its own', () => {
    const seq = at((edit) => edit('add_clip', { assetId: 'still', at: 1, duration: 2 }));
    expect(nearestUse(seq, 'still', null, 0)!.frame).toBe(30);
    expect(nearestUse(seq, 'still', null, 50)!.frame).toBe(50);
  });
});

describe('the place a four-point edit fills', () => {
  const holed = () => at((edit) => {
    edit('add_clip', { assetId: 'shot', at: 0, from: 0, to: 2 });
    edit('add_clip', { assetId: 'other', at: 5, from: 0, to: 2 });
  });

  it('is the hole at the playhead, from its first to its last frame', () => {
    const main = holed().tracks.find((t) => t.role === 'main')!;
    expect(gapAt(main, 60)).toMatchObject({ start: 60, end: 150, what: 'gap' });
    expect(gapAt(main, 149)).toMatchObject({ start: 60, end: 150 });
    expect(gapAt(main, 59)).toBeNull();
    expect(gapAt(main, 150)).toBeNull();
    // Behind the last clip there is no end to fit to.
    expect(gapAt(main, 400)).toBeNull();
  });

  it('is what lies under the pointer when a file is let go, or the marked range around it', () => {
    const seq = holed();
    const main = seq.tracks.find((t) => t.role === 'main')!;
    expect(slotOn(seq, main, 10)).toMatchObject({ start: 0, end: 60, what: 'clip', trackId: main.id });
    expect(slotOn(seq, main, 100)).toMatchObject({ start: 60, end: 150, what: 'gap' });
    expect(slotOn(seq, main, 900)).toBeNull();
    const marked = { inPoint: 30, outPoint: 90 };
    expect(slotOn(marked, main, 40)).toMatchObject({ start: 30, end: 90, what: 'range', trackId: main.id });
    expect(slotOn(marked, main, 90)).toMatchObject({ what: 'gap' });
  });

  it('says how fast the footage will run there', () => {
    const slot = { start: 60, end: 150, what: 'gap' } as const;
    expect(fitWords(slot, 6, 30)).toBe('the gap of 3.00 s, at 2.00x speed');
    expect(fitWords(slot, 3, 30)).toBe('the gap of 3.00 s, at its own speed');
    expect(fitWords(slot, null, 30)).toBe('the gap of 3.00 s');
  });

  it('is the marked range first of all, and a selected clip only when there is neither', () => {
    const seq = holed();
    const [first] = seq.tracks.find((t) => t.role === 'main')!.clips;
    expect(slotFor({ ...seq, inPoint: 30, outPoint: 90 }, 'video', 70, [])).toEqual({ start: 30, end: 90, what: 'range' });
    expect(slotFor(seq, 'video', 70, [first!.id])).toMatchObject({ what: 'gap', start: 60 });
    expect(slotFor(seq, 'video', 10, [first!.id])).toMatchObject({ what: 'clip', start: 0, end: 60 });
    expect(slotFor(seq, 'video', 10, [])).toBeNull();
    expect(slotFor(seq, 'audio', 10, [first!.id])).toBeNull();
  });
});
