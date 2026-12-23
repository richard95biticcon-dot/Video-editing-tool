import { describe, expect, it } from 'vitest';
import { makeAsset } from '../defaults';
import { bestStretches, pulsesOn } from '../montage';
import { clipEnd, sourceSpan } from '../timeline';
import type { Asset } from '../types';
import { Editor } from './testing';

/** 120 beats a minute: 15 frames from beat to beat. Four quiet bars, four full ones, two quiet ones, and full again. */
const beats = Array.from({ length: 96 }, (_, i) => i * 0.5);
const drive = beats.map((_, i) => (i < 16 || (i >= 32 && i < 40) ? 20 : 90));

const editor = (song: Partial<Asset> = {}): Editor => {
  const e = new Editor();
  const film = (id: string, fields: Partial<Asset>) => makeAsset({ id, kind: 'video', name: `${id}.mp4`, duration: 8, width: 1920, height: 1080, fps: 30, hasAudio: true, ...fields });
  const added = [film('a', {}), film('b', {}), film('c', {}), film('fast', { fps: 240, duration: 3 }), film('short', { duration: 1.2 }), film('tiny', { duration: 0.3 }), makeAsset({ id: 'song', kind: 'audio', name: 'song.mp3', duration: 48, role: 'music', hasAudio: true, beats, bpm: 120, drive, ...song })];
  e.project = { ...e.project, assets: { ...e.project.assets, ...Object.fromEntries(added.map((a) => [a.id, a])) } };
  return e;
};
const shots = (...ids: string[]) => ids.map((assetId) => ({ assetId }));
const lengths = (e: Editor): number[] => e.track('main').clips.map((c) => c.duration);
interface Done { cuts: { assetId: string; from: number; speed: number; seconds: number }[]; end: number; left: string[] }

describe('shots onto the beat of a song', () => {
  it('sees every shot once, in order, for as long as the music wants, without a gap', () => {
    const e = editor();
    e.run('add_clip', { assetId: 'song', at: 0 });
    const { cuts, end } = e.run<Done>('cut_to_music', { shots: shots('a', 'b', 'c', 'ast_still', 'a', 'b') });
    // Two bars each while it is quiet, then two beats each.
    expect(lengths(e)).toEqual([120, 120, 30, 30, 30, 30]);
    expect(cuts.map((c) => c.assetId)).toEqual(['a', 'b', 'c', 'ast_still', 'a', 'b']);
    expect(e.layout('main').every(([from], i, all) => from === (i ? all[i - 1]![1] : 0))).toBe(true);
    expect(end).toBe(12);
    const { clips } = e.track('main');
    expect(clips.every((c) => c.audio.muted || c.kind === 'image')).toBe(true);
    expect(clips[3]!.motionLoop?.id).toBe('pull-out');
  });

  it('lets the music end with the last shot, or go on when asked to', () => {
    const e = editor();
    e.run('add_clip', { assetId: 'song', at: 0 });
    e.run('cut_to_music', { shots: shots('a', 'b') });
    expect(clipEnd(e.track('music').clips[0]!)).toBe(240);
    expect(e.track('music').clips[0]!.audio.fadeOut).toBe(45);
    const f = editor();
    f.run('add_clip', { assetId: 'song', at: 0 });
    f.run('cut_to_music', { shots: shots('a', 'b'), endMusic: false });
    expect(clipEnd(f.track('music').clips[0]!)).toBe(48 * 30);
  });

  it('puts every cut on a beat until the end of the music, and shows other seconds when a shot comes back', () => {
    const e = editor();
    e.run('add_clip', { assetId: 'song', at: 0 });
    const { cuts } = e.run<Done>('cut_to_music', { shots: shots('a', 'b', 'c'), toEnd: true });
    const { clips } = e.track('main');
    const on = new Set(pulsesOn(e.project, e.track('music'), 30).map((p) => p.at));
    expect(clipEnd(clips.at(-1)!)).toBe(48 * 30);
    expect(clips.slice(1).filter((c) => !on.has(c.start))).toEqual([]);
    // The quiet part in the middle has long shots again.
    expect(clips.filter((c) => c.start >= 480 && c.start < 600).map((c) => c.duration)).toEqual([120]);
    expect(cuts.every((c, i) => !i || c.assetId !== cuts[i - 1]!.assetId)).toBe(true);
    const first = cuts.filter((c) => c.assetId === 'a').slice(0, 2);
    expect(Math.abs(first[1]!.from - first[0]!.from)).toBeGreaterThanOrEqual(1);
  });

  it('ends on a beat when a length is given', () => {
    const e = editor();
    e.run('add_clip', { assetId: 'song', at: 0 });
    expect(e.run<Done>('cut_to_music', { shots: shots('a', 'b', 'c'), seconds: 15.2 }).end).toBe(15);
  });

  it('cuts faster and calmer, or by a number of beats', () => {
    const count = (input: object) => {
      const e = editor();
      e.run('add_clip', { assetId: 'song', at: 0 });
      return e.run<Done>('cut_to_music', { shots: shots('a', 'b', 'c'), seconds: 24, ...input }).cuts.length;
    };
    const [calm, music, fast] = [count({ pace: 'calm' }), count({}), count({ pace: 'fast' })];
    expect(calm).toBeLessThan(music);
    expect(music).toBeLessThan(fast);
    expect(count({ beats: 4 })).toBe(12);
  });

  it('plays slow motion in real pictures only, and never makes a shot longer than its film', () => {
    const e = editor();
    e.run('add_clip', { assetId: 'song', at: 0 });
    const { cuts } = e.run<Done>('cut_to_music', { shots: shots('fast', 'short', 'a', 'fast', 'fast') });
    expect(cuts[0]).toMatchObject({ assetId: 'fast', speed: 0.25 });
    // 1.2 seconds last for two beats. The next shot takes the rest of the place.
    expect(cuts[1]).toMatchObject({ assetId: 'short', speed: 1, seconds: 1 });
    expect(cuts[2]).toMatchObject({ assetId: 'a', seconds: 3 });
    expect(cuts[3]).toMatchObject({ assetId: 'fast', speed: 0.5, seconds: 1 });
    for (const clip of e.track('main').clips) expect(clip.sourceIn + sourceSpan(clip, 30)).toBeLessThanOrEqual(e.project.assets[clip.assetId!]!.duration + 0.001);
    const plain = editor();
    plain.run('add_clip', { assetId: 'song', at: 0 });
    // Three seconds of film for four seconds of music: it has the pictures to play a little slower.
    expect(plain.run<Done>('cut_to_music', { shots: shots('fast'), slow: false }).cuts[0]!.speed).toBeCloseTo(0.75, 1);
  });

  it('takes the seconds that are worth seeing, and begins a marked part where it was marked', () => {
    const e = editor();
    const scores = Array.from({ length: 32 }, (_, i) => (i >= 20 && i < 28 ? 90 : 10));
    e.project = { ...e.project, assets: { ...e.project.assets, a: { ...e.project.assets.a!, worth: { step: 0.25, scores } }, b: { ...e.project.assets.b!, subclips: [{ id: 's', name: 'jump', in: 3.5, out: 6 }] }, c: { ...e.project.assets.c!, scenes: [4] } } };
    e.run('add_clip', { assetId: 'song', at: 0, from: 8 });
    const { cuts } = e.run<Done>('cut_to_music', { shots: [...shots('a', 'b', 'c'), { assetId: 'a', from: 1, to: 3 }] });
    expect(cuts.map((c) => c.seconds)).toEqual([1, 1, 1, 1]);
    expect(cuts[0]!.from).toBeGreaterThanOrEqual(5);
    expect(cuts[0]!.from + 1).toBeLessThanOrEqual(7.05);
    expect(cuts[1]!.from).toBe(3.5);
    // Not across the cut that is in the film.
    expect(cuts[2]!.from >= 3.95 || cuts[2]!.from + 1 <= 4.05).toBe(true);
    expect(cuts[3]!.from).toBe(1);
  });

  it('goes on after what is there, or takes its place', () => {
    const e = editor();
    e.run('add_clip', { assetId: 'song', at: 0 });
    e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: 2, role: 'main' });
    e.run('cut_to_music', { shots: shots('a', 'b', 'c') });
    // The quiet part has room for two bars and then for one.
    expect(e.layout('main')).toEqual([[0, 60], [60, 180], [180, 240], [240, 270]]);
    expect(() => e.run('cut_to_music', { shots: shots('c'), at: 1 })).toThrow('"Main" is occupied there.');
    e.run('cut_to_music', { shots: shots('c'), replace: true });
    expect(e.track('main').clips.map((c) => c.assetId)).toEqual(['c']);
  });

  it('lays a song under the shots in place of the one that is there', () => {
    const e = editor();
    e.run('add_clip', { assetId: 'ast_music', at: 0, role: 'music' });
    e.run('cut_to_music', { shots: shots('a', 'b', 'c'), songId: 'song', songFrom: 8 });
    const music = e.track('music').clips;
    expect(music.map((c) => c.assetId)).toEqual(['song']);
    expect(music[0]!.sourceIn).toBe(8);
    expect(clipEnd(music[0]!)).toBe(90);
    expect(lengths(e)).toEqual([30, 30, 30]);
  });

  it('keeps the sound of the shots quietly when it is wanted', () => {
    const e = editor();
    e.project = { ...e.project, assets: { ...e.project.assets, a: { ...e.project.assets.a!, loudness: -20 } } };
    e.run('add_clip', { assetId: 'song', at: 0 });
    e.run('cut_to_music', { shots: shots('a', 'b'), sound: 'quiet' });
    const [first] = e.track('main').clips;
    expect(first!.audio).toMatchObject({ muted: false, volume: -8, fadeIn: 3, fadeOut: 3 });
  });

  it('says what stands in the way', () => {
    const e = editor();
    expect(() => e.run('cut_to_music', { shots: shots('a') })).toThrow('There is no music on the timeline.');
    e.run('add_clip', { assetId: 'ast_music', at: 0, role: 'music' });
    expect(() => e.run('cut_to_music', { shots: shots('a') })).toThrow('The beats of "music.mp3" are not known yet.');
    expect(() => e.run('cut_to_music', { shots: shots('ast_voice'), songId: 'song' })).toThrow('"voice.mp3" cannot be seen.');
    expect(() => e.run('cut_to_music', { shots: shots('tiny'), songId: 'song' })).toThrow('None of these shots lasts for a single beat.');
    e.run('cut_to_music', { shots: shots('a', 'tiny'), songId: 'song' });
    expect(e.lastNotes.join(' ')).toContain('"tiny.mp4" is shorter than a beat and stayed out.');
    e.run('cut_to_music', { shots: shots('a', 'b', 'c', 'a', 'b', 'c'), songId: 'song', seconds: 6, pace: 'fast', replace: true });
    expect(e.lastNotes.join(' ')).toMatch(/^\d shots found no place in \d\.\d s\. A longer cut makes room for more\.$/);
  });

  it('lets the music go on that was cut off with the pictures, when more pictures follow', () => {
    const e = editor();
    e.run('add_clip', { assetId: 'song', at: 0 });
    e.run('cut_to_music', { shots: shots('a', 'b') });
    const was = clipEnd(e.track('main').clips.at(-1)!);
    expect(clipEnd(e.track('music').clips.at(-1)!)).toBe(was);
    e.run('cut_to_music', { shots: shots('c', 'fast') });
    const end = clipEnd(e.track('main').clips.at(-1)!);
    expect(e.track('main').clips).toHaveLength(4);
    expect(end).toBeGreaterThan(was);
    expect(e.track('music').clips).toHaveLength(1);
    expect(clipEnd(e.track('music').clips[0]!)).toBe(end);
    // The song has nothing left behind its last beat.
    e.run('cut_to_music', { shots: shots('a'), toEnd: true });
    expect(() => e.run('cut_to_music', { shots: shots('b') })).toThrow('The music is over where the pictures end.');
  });

  it('lets it go on as well when longer pictures take the place of those with which it ended', () => {
    const e = editor();
    e.run('add_clip', { assetId: 'song', at: 0 });
    e.run('cut_to_music', { shots: shots('a', 'b') });
    e.run('cut_to_music', { shots: shots('a', 'b', 'c'), seconds: 20, replace: true });
    expect(clipEnd(e.track('main').clips.at(-1)!)).toBe(600);
    expect(clipEnd(e.track('music').clips.at(-1)!)).toBe(600);
    // A title that is seen for longer still has music under it.
    e.run('add_text', { text: 'Lisbon', at: 15, duration: 10 });
    e.run('cut_to_music', { shots: shots('a', 'b'), replace: true });
    expect([e.track('main'), e.track('music')].map((t) => clipEnd(t.clips.at(-1)!))).toEqual([240, 750]);
    // The song itself is no longer than 48 seconds.
    e.run('cut_to_music', { shots: shots('a', 'b', 'c'), seconds: 60, replace: true });
    expect(clipEnd(e.track('main').clips.at(-1)!)).toBe(48 * 30);
    expect(e.lastNotes).toEqual(['The music is over after 48.0 s, so the cut gets no longer than that.']);
  });

  it('knows the best stretches of a film, which do not overlap', () => {
    const film = makeAsset({ id: 'x', kind: 'video', name: 'x.mp4', duration: 6, worth: { step: 0.5, scores: [20, 20, 90, 90, 90, 90, 30, 30, 70, 70, 70, 70] } });
    expect(bestStretches(film, 2, 2)).toEqual([{ from: 1, to: 3, score: 90 }, { from: 4, to: 6, score: 70 }]);
    expect(bestStretches({ ...film, worth: undefined as never })).toEqual([]);
    expect(bestStretches(film, 20)).toEqual([{ from: 0, to: 6, score: 49 }]);
  });

  it('keeps in an upright frame what moves in a wide film, and crosses a wide photo that is seen for long', () => {
    const e = editor();
    const { a } = e.project.assets;
    const photo = makeAsset({ id: 'photo', kind: 'image', name: 'photo.jpg', width: 4000, height: 2250 });
    e.project = { ...e.project, assets: { ...e.project.assets, a: { ...a!, worth: { step: 0.25, scores: Array(32).fill(50), along: Array(32).fill(20) } }, photo } };
    e.run('add_clip', { assetId: 'song', at: 0 });
    e.run('cut_to_music', { shots: shots('a', 'photo', 'b', 'photo') });
    const { clips } = e.track('main');
    expect(clips.map((c) => Math.round(c.transform.x * 100))).toEqual([95, 0, 0, 0]);
    expect(clips.map((c) => [c.duration, c.motionLoop?.id])).toEqual([[120, undefined], [120, 'pan-left'], [30, undefined], [30, 'pull-out']]);
  });

  it('is one step back', () => {
    const e = editor();
    e.run('add_clip', { assetId: 'song', at: 0 });
    const before = e.project;
    e.run('cut_to_music', { shots: shots('a', 'b', 'c') });
    expect(e.history.past).toHaveLength(2);
    expect(before.sequences[before.activeSequenceId]!.tracks.find((t) => t.role === 'main')!.clips).toEqual([]);
  });
});
