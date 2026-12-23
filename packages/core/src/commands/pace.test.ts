import { describe, expect, it } from 'vitest';
import { shotCuts } from '../pace';
import { clipEnd } from '../timeline';
import type { TranscriptWord } from '../types';
import { Editor } from './testing';

/** Somebody who says a sentence of four words every two seconds. */
const words: TranscriptWord[] = Array.from({ length: 120 }, (_, i) => ({ text: i % 4 === 3 ? 'word.' : 'word', start: Math.floor(i / 4) * 2 + (i % 4) * 0.4, end: Math.floor(i / 4) * 2 + (i % 4) * 0.4 + 0.35 }));
const talk = { ast_wide: { assetId: 'ast_wide', language: 'en', words, createdAt: 0, model: 'test' } } as never;

const editor = (): Editor => {
  const e = new Editor({ transcripts: talk });
  e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, duration: 20 });
  return e;
};
const cuts = (e: Editor): number[] => shotCuts(e.project, e.seq);
const closer = (e: Editor): boolean[] => e.track('main').clips.map((c) => c.motionLoop?.id === 'punch-in');

describe('more cuts', () => {
  it('cuts one long shot where sentences begin, by turns a little closer, and leaves length and sound as they were', () => {
    const e = editor();
    expect(e.run('quicken_shots', { perMinute: 15 })).toEqual({ cuts: 4, shots: 5, perMinute: 15 });
    // A sentence begins every 60 frames, and the cut comes one frame before it.
    expect(cuts(e)).toEqual([119, 239, 359, 479]);
    expect(closer(e)).toEqual([false, true, false, true, false]);
    const { clips } = e.track('main');
    expect(clipEnd(clips.at(-1)!)).toBe(600);
    clips.slice(1).forEach((c, i) => expect(c.sourceIn).toBeCloseTo(clips[i]!.sourceIn + clips[i]!.duration / 30, 5));
  });

  it('cuts the longest shots first and keeps the cuts there are', () => {
    const e = editor();
    e.run('add_clip', { assetId: 'ast_still', at: 20, duration: 3 });
    expect(cuts(e)).toEqual([600]);
    e.run('quicken_shots', { perMinute: 13 });
    const now = cuts(e);
    expect(now).toHaveLength(4);
    expect(now).toContain(600);
    expect(now.filter((at) => at < 600)).toHaveLength(3);
  });

  it('uses a jump cut that is there already, and turns a run of close and far around where one comes in between', () => {
    const e = editor();
    e.run('delete_ranges', { ranges: [{ start: 9, end: 11 }] });
    e.run('quicken_shots', { perMinute: 7 });
    expect(cuts(e)).toEqual([270]);
    expect(e.track('main').clips).toHaveLength(2);

    e.run('quicken_shots', { perMinute: 10 });
    expect(cuts(e)).toHaveLength(2);
    expect(closer(e).filter(Boolean).length).toBeGreaterThan(0);
    closer(e).slice(1).forEach((near, i) => expect(near).not.toBe(closer(e)[i]));
  });

  it('goes to the beat when asked to', () => {
    const e = editor();
    e.project = { ...e.project, assets: { ...e.project.assets, ast_music: { ...e.project.assets.ast_music!, beats: Array.from({ length: 50 }, (_, i) => 0.25 + i * 0.5) } } };
    e.run('add_clip', { assetId: 'ast_music', at: 0, duration: 20 });
    e.run('quicken_shots', { perMinute: 15, onBeat: true });
    expect(cuts(e)).toHaveLength(4);
    for (const at of cuts(e)) expect((at / 30 - 0.25) % 0.5 < 0.034 || (at / 30 - 0.25) % 0.5 > 0.466).toBe(true);
  });

  it('works on what lies on top, and what is below keeps its framing where it cannot be seen', () => {
    const e = editor();
    e.run('add_clip', { assetId: 'ast_tall', at: 4, duration: 8, role: 'broll' });
    e.run('quicken_shots', { perMinute: 18 });
    expect(cuts(e)).toHaveLength(5);
    expect(e.track('broll').clips.length).toBeGreaterThan(1);
    // Under the footage on top nothing was cut.
    expect(e.track('main').clips.flatMap((c) => [c.start, clipEnd(c)]).filter((at) => at > 120 && at < 360)).toEqual([]);
  });

  it('leaves shots alone that zoom by themselves or are locked, and says so', () => {
    const e = editor();
    e.run('add_clip', { assetId: 'ast_tall', at: 20, duration: 10 });
    const [first, second] = e.track('main').clips;
    e.run('set_motion', { clipIds: [first!.id], loop: { id: 'push-in' } });
    e.run('quicken_shots', { perMinute: 20 });
    expect(e.lastNotes.join(' ')).toContain('One shot stays whole');
    expect(cuts(e).every((at) => at >= 600)).toBe(true);
    expect(e.clip(second!.id).duration).toBeLessThan(300);
    e.run('set_track', { trackId: e.track('main').id, locked: true });
    expect(() => e.run('quicken_shots', { perMinute: 60 })).toThrow('None of the shots can be cut');
  });

  it('never makes pieces that nobody can see, and says when that is not enough', () => {
    const e = editor();
    e.run('quicken_shots', { perMinute: 120 });
    const at = [0, ...cuts(e), 600];
    expect(Math.min(...at.slice(1).map((end, i) => end - at[i]!))).toBeGreaterThanOrEqual(15);
    const slow = new Editor();
    slow.run('add_clip', { assetId: 'ast_tall', at: 0, duration: 1.2 });
    slow.run('add_clip', { assetId: 'ast_still', at: 1.2, duration: 0.7 });
    slow.run('quicken_shots', { perMinute: 120 });
    expect(cuts(slow)).toHaveLength(2);
  });

  it('does nothing when the picture changes that often already, and is one step to take back', () => {
    const e = editor();
    const before = e.project.sequences;
    e.run('quicken_shots', { perMinute: 15 });
    expect(e.run('quicken_shots', { perMinute: 12 })).toMatchObject({ cuts: 0 });
    expect(e.lastNotes[0]).toContain('that often already');
    expect(before[e.seq.id]!.tracks.find((t) => t.role === 'main')!.clips).toHaveLength(1);
  });

  it('cuts sound that was detached together with its picture', () => {
    const e = editor();
    e.run('detach_audio', { clipId: e.track('main').clips[0]!.id });
    e.run('quicken_shots', { perMinute: 15 });
    const sounds = e.seq.tracks.filter((t) => t.kind === 'audio').flatMap((t) => t.clips);
    for (const picture of e.track('main').clips) expect(sounds.some((s) => s.linkId === picture.linkId && s.start === picture.start && s.duration === picture.duration)).toBe(true);
  });
});
