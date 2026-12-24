import { beforeEach, describe, expect, it } from 'vitest';
import { backgroundsIn } from '../ambience';
import { compare } from '../compare';
import { makeAsset } from '../defaults';
import { describeSequence } from '../describe';
import { clipEnd, everyRound, handles, momentIn, positionOfSourceTime, roundOf, sourceTimeAt } from '../timeline';
import { writeTimeline } from '../timelines/write';
import type { Asset } from '../types';
import { CommandError } from './index';
import { Editor } from './testing';

let e: Editor;
const add = (id: string, fields: Partial<Asset>) => (e.project = { ...e.project, assets: { ...e.project.assets, [id]: makeAsset({ id, kind: 'audio', name: `${id}.wav`, role: 'sfx', hasAudio: true, ...fields }) } });
const refusal = (what: () => unknown): string => {
  try {
    what();
  } catch (error) {
    if (error instanceof CommandError) return `${error.message} ${error.hint}`;
    throw error;
  }
  return '';
};
const sound = (assetId: string, input = {}): string => e.run('add_clip', { assetId, at: 0, ...input }).clipId;
const lay = (input: object): string => e.run('lay_background', input).clipId;

beforeEach(() => {
  e = new Editor();
  add('rain', { duration: 8, loudness: -24 });
  add('street', { duration: 5 });
});

describe('a sound that begins again when it is over', () => {
  it('can be drawn out as far as one likes, and each round begins under the end of the one before', () => {
    const id = sound('rain');
    expect(refusal(() => e.run('trim_clip', { clipId: id, end: 30 }))).toBe('');
    expect(e.clip(id).duration, 'played once').toBe(240);
    e.run('loop_sound', { clipIds: [id] });
    e.run('trim_clip', { clipId: id, end: 30 });
    expect(e.clip(id)).toMatchObject({ duration: 900, loop: 1 });
    const { rain } = e.project.assets;
    expect(roundOf(rain!, e.clip(id))).toEqual({ round: 7, blend: 1 });
    expect(momentIn(rain!, sourceTimeAt(e.clip(id), 230, 30), e.clip(id))).toBeCloseTo(230.5 / 30 - 7);
    expect(handles(e.clip(id), rain, 30)).toEqual({ head: Infinity, tail: Infinity });
  });

  it('ends with the picture when it did before, however long that is now', () => {
    const shots = [0, 20, 40].map((from) => e.run('add_clip', { assetId: 'ast_wide', from, duration: 4, mode: 'append', part: 'picture' }).clipId);
    const rain = lay({ clipIds: shots, assetId: 'rain' });
    const under = lay({ clipIds: shots.slice(0, 1), assetId: 'street' });
    const length = () => [clipEnd(e.clip(rain)), clipEnd(e.track('main').clips.at(-1)!)];
    e.run('trim_clip', { clipId: shots[2], endBy: -2.5 });
    expect(length()).toEqual([285, 285]);
    e.run('trim_clip', { clipId: shots[2], endBy: 5 });
    expect(length()).toEqual([435, 435]);
    e.run('delete_clips', { clipIds: [shots[1]], ripple: 'track' });
    expect(length()).toEqual([315, 315]);
    expect(clipEnd(e.clip(under)), 'one that lies under another shot').toBe(120);
  });

  it('keeps music in time, and the blend somebody chose', () => {
    const music = sound('ast_music', { role: 'music' });
    const rain = sound('rain');
    e.run('loop_sound', { clipIds: [music, rain] });
    expect([e.clip(music).loop, e.clip(rain).loop]).toEqual([0, 1]);
    e.run('loop_sound', { clipIds: [rain], blend: 2.5 });
    e.run('loop_sound', { clipIds: [rain] });
    expect(e.clip(rain).loop).toBe(2.5);
    expect(roundOf(e.project.assets.rain!, { loop: 9 }), 'at most half the file').toEqual({ round: 4, blend: 4 });
  });

  it('plays once again when it is switched off, and says that it is over earlier', () => {
    const id = sound('rain');
    e.run('loop_sound', { clipIds: [id] });
    e.run('trim_clip', { clipId: id, end: 30 });
    // Ten seconds in, which is three into the second round.
    e.run('trim_clip', { clipId: id, start: 10 });
    e.run('loop_sound', { clipIds: [id], on: false });
    expect(e.clip(id)).toMatchObject({ start: 300, duration: 150, sourceIn: 3 });
    expect(e.clip(id).loop).toBeUndefined();
    expect(e.lastNotes).toEqual(['"rain.wav" is over after 5.0 s now, because its file is.']);
    e.run('loop_sound', { clipIds: [id], on: false });
    expect(e.lastNotes, 'nothing to switch off').toEqual([]);
  });

  it('is not shortened by another speed or when it is slipped', () => {
    const id = lay({ clipIds: [e.run('add_clip', { assetId: 'ast_wide', at: 0, duration: 20 }).clipId], assetId: 'rain' });
    e.run('set_speed', { clipId: id, speed: 1.5, keep: 'duration' });
    e.run('slip_clip', { clipId: id, by: 6.5 });
    expect(e.clip(id)).toMatchObject({ duration: 600, sourceIn: 6.5 });
    expect(e.lastNotes).toEqual([]);
    // What is behind a cut in the second round begins 10 s after the start of a file of 8 s, which is 3 s into a round of 7.
    e.run('set_speed', { clipId: id, speed: 1, keep: 'duration' });
    const [second] = e.run<{ newClipIds: [string] }>('split_clip', { clipIds: [id], at: 3.5 }).newClipIds;
    e.run('slip_clip', { clipId: second, by: 1 });
    expect(e.clip(second).sourceIn).toBeCloseTo(4);
    expect(e.lastNotes).toEqual([]);
  });

  it('is only for sounds, and says how to get the one of a video', () => {
    const film = e.run('add_clip', { assetId: 'ast_wide', at: 0, duration: 4 }).clipId;
    expect(refusal(() => e.run('loop_sound', { clipIds: [film] }))).toContain('"Detach audio"');
  });

  it('has its beats again in every round', () => {
    add('beat', { duration: 4, beats: [0, 1, 2, 3, 3.8], role: 'music' });
    const id = sound('beat', { role: 'music' });
    expect(everyRound(e.clip(id), e.project.assets.beat!, [1, 3], 30)).toEqual([1, 3]);
    e.run('loop_sound', { clipIds: [id], blend: 0.5 });
    e.run('trim_clip', { clipId: id, end: 9 });
    // What comes after the next round has begun is only its fading end.
    expect(everyRound(e.clip(id), e.project.assets.beat!, [1, 3, 3.8], 30)).toEqual([1, 3, 4.5, 6.5, 8, 10]);
  });

  it('stays in one piece when time is cut out over it, and other sounds do not', () => {
    e.run('add_clip', { assetId: 'ast_wide', at: 0, duration: 20 });
    const rain = lay({ clipIds: [e.track('main').clips[0]!.id], assetId: 'rain' });
    const voice = e.run('add_clip', { assetId: 'ast_voice', at: 1, role: 'voice' }).clipId;
    e.run('delete_ranges', { ranges: [{ start: 2, end: 3 }, { start: 5, end: 5.5 }, { start: 19, end: 25 }] });
    expect(e.track('main').clips).toHaveLength(3);
    expect(e.track('voice').clips).toHaveLength(3);
    expect(e.track('sfx').clips.map((c) => [c.id, c.start, c.duration])).toEqual([[rain, 0, 525]]);
    expect(e.clip(voice).start).toBe(30);
    // One whose level goes up and down keeps every change where it was.
    e.run('set_keyframes', { clipId: rain, path: 'audio.volume', keys: [{ t: 0, v: -20 }, { t: 10, v: -10 }] });
    e.run('delete_ranges', { ranges: [{ start: 2, end: 3 }] });
    expect(e.track('sfx').clips).toHaveLength(2);
  });

  it('is gone when all of its time is, and begins later when only its beginning is', () => {
    e.run('add_clip', { assetId: 'ast_wide', at: 0, duration: 20 });
    const [early, late] = [sound('rain', { at: 1, duration: 2 }), sound('street', { at: 6 })];
    e.run('loop_sound', { clipIds: [early, late] });
    e.run('delete_ranges', { ranges: [{ start: 0.5, end: 7 }] });
    expect(e.track('sfx').clips.map((c) => [c.id, c.start, c.duration])).toEqual([[late, 15, 120]]);
  });

  it('is told to the copilot, and a difference between two versions', () => {
    const id = sound('rain');
    const then = e.seq;
    e.run('loop_sound', { clipIds: [id] });
    expect(describeSequence(e.project, e.seq)).toContain('goes round, blended over 1s');
    const { differences } = compare(then, e.seq, e.project);
    expect(differences.map((d) => [d.kind, d.how])).toEqual([['sound', 'begins again when it is over']]);
    e.run('take_back', { from: then, ids: [differences[0]!.id] });
    expect(e.clip(id).loop).toBeUndefined();
  });

  it('goes to other editors as one clip for each round', () => {
    const id = sound('rain', { at: 1 });
    e.run('loop_sound', { clipIds: [id], blend: 2 });
    e.run('trim_clip', { clipId: id, end: 16 });
    const written = () => writeTimeline('xmeml', e.project, e.seq, (a) => a.name);
    // Both sides of a stereo sound have a track of their own there, with the same clips.
    const items = () => new Set([...written().text.matchAll(/<start>(\d+)<\/start>\s*<end>(\d+)<\/end>\s*<in>(\d+)<\/in>\s*<out>(\d+)<\/out>/g)].map((m) => m.slice(1).join(' ')));
    expect(items()).toEqual(new Set(['30 210 0 180', '210 390 0 180', '390 480 0 90']));
    e.run('set_speed', { clipId: id, reversed: true });
    expect(items(), 'counted from its end').toEqual(new Set(['30 120 150 240', '120 300 60 240', '300 480 60 240']));
    expect(written().lost.join()).toContain('each round is a clip there');
  });
});

describe('a background under shots', () => {
  const shots = (): string[] => [[0, 4], [10, 13], [20, 25]].map(([from, to]) => e.run('add_clip', { assetId: 'ast_wide', at: 0, from, to, mode: 'append' }).clipId);

  it('is as long as they are, comes and goes softly, and is one step to undo', () => {
    const [, second, third] = shots() as [string, string, string];
    const before = e.history.past.length;
    const id = lay({ clipIds: [third, second], assetId: 'rain' });
    expect(e.clip(id)).toMatchObject({ kind: 'audio', name: 'rain.wav', start: 120, duration: 240, sourceIn: 0, loop: 1, audio: { fadeIn: 9, fadeOut: 9 } });
    expect(e.track('sfx').clips.map((c) => c.id)).toEqual([id]);
    expect(e.history.past).toHaveLength(before + 1);
    expect(backgroundsIn(e.seq, e.clip(second)).map((c) => c.id)).toEqual([id]);
    expect(backgroundsIn(e.seq, e.track('main').clips[0]!)).toEqual([]);
  });

  it('is as quiet as it has to be: more so under a voice, and by a guess when nobody measured it', () => {
    const [first] = shots() as [string];
    const volumeOf = (input: object) => e.clip(lay({ clipIds: [first], ...input })).audio.volume;
    expect(volumeOf({ assetId: 'rain' })).toBe(-10);
    expect(volumeOf({ assetId: 'street' })).toBe(-14);
    expect(volumeOf({ assetId: 'rain', volume: -3 })).toBe(-3);
    e.run('set_audio', { clipIds: e.track('main').clips.map((c) => c.id), muted: true });
    expect(volumeOf({ assetId: 'rain' })).toBe(-4);
  });

  it('keeps its place while it is made, also when it turns out shorter', () => {
    const [first] = shots() as [string];
    const id = lay({ clipIds: [first], making: { jobId: 'job_1', name: 'Waves' } });
    expect(e.clip(id)).toMatchObject({ duration: 120, pendingJobId: 'job_1', loop: 1 });
    add('waves', { duration: 2 });
    e.run('resolve_job', { jobId: 'job_1', assetId: 'waves' });
    expect(e.clip(id)).toMatchObject({ duration: 120, assetId: 'waves', loop: 1 });
    expect(e.clip(id).pendingJobId).toBeUndefined();
  });

  it('gets its level when it can be measured, unless somebody asked for one', () => {
    const made = (jobId: string, volume?: number): number => {
      const id = lay({ clipIds: [e.track('main').clips[0]!.id], making: { jobId, name: 'Waves' }, volume });
      expect(e.clip(id).audio.volume).toBe(volume ?? -14);
      add(jobId, { duration: 9, loudness: -20 });
      e.run('resolve_job', { jobId, assetId: jobId });
      return e.clip(id).audio.volume;
    };
    shots();
    expect(made('loud')).toBe(-14);
    e.run('set_audio', { clipIds: e.track('main').clips.map((c) => c.id), muted: true });
    expect(made('alone')).toBe(-8);
    expect(made('chosen', -30)).toBe(-30);
  });

  it('takes the place of whatever goes round there already, and leaves the rest of it beside it', () => {
    const [first, second, third] = shots() as [string, string, string];
    const long = lay({ clipIds: [first, third], assetId: 'street' });
    const id = lay({ clipIds: [second], assetId: 'rain' });
    const laid = () => e.track('sfx').clips.map((c) => [c.name, c.start, c.duration, c.audio.fadeIn, c.audio.fadeOut]);
    expect(laid()).toEqual([['street.wav', 0, 120, 9, 9], ['rain.wav', 120, 90, 9, 9], ['street.wav', 210, 150, 9, 9]]);
    expect([first, second, third].map((shot) => backgroundsIn(e.seq, e.clip(shot)).map((c) => c.id))).toEqual([[long], [id], [e.track('sfx').clips[2]!.id]]);
    // A shorter one that lies inside is gone, and one that only begins there ends where the new one begins.
    lay({ clipIds: [second, third], assetId: 'rain' });
    expect(laid()).toEqual([['street.wav', 0, 120, 9, 9], ['rain.wav', 120, 240, 9, 9]]);
    e.run('trim_clip', { clipId: long, end: 3 });
    lay({ clipIds: [first], assetId: 'rain' });
    expect(laid()).toEqual([['rain.wav', 0, 120, 9, 9], ['rain.wav', 120, 240, 9, 9]]);
    expect(e.seq.tracks.filter((t) => t.kind === 'audio' && t.clips.length)).toHaveLength(1);
  });

  it('leaves other sounds alone, and one on a locked track', () => {
    const [first, , third] = shots() as [string, string, string];
    lay({ clipIds: [first], assetId: 'street' });
    const { id: trackId } = e.track('sfx');
    e.run('add_clip', { assetId: 'ast_voice', at: 5, trackId });
    e.run('set_track', { trackId, locked: true });
    lay({ clipIds: [first, third], assetId: 'rain' });
    expect(e.track('sfx').clips.map((c) => c.name)).toEqual(['street.wav', 'voice.mp3']);
    e.run('set_track', { trackId, locked: false });
    lay({ clipIds: [first, third], assetId: 'street' });
    expect(e.seq.tracks.filter((t) => t.kind === 'audio').map((t) => t.clips.map((c) => c.name)).filter((names) => names.length)).toEqual([['voice.mp3'], ['street.wav']]);
  });

  it('is as far back with another take, however loud that one is', () => {
    add('storm', { duration: 6, loudness: -12 });
    const [first] = shots() as [string];
    const id = lay({ clipIds: [first], assetId: 'rain' });
    e.run('set_audio', { clipIds: [id], volume: -7 });
    e.run('keep_take', { clipIds: [id], assetId: 'storm' });
    expect(e.clip(id)).toMatchObject({ assetId: 'storm', audio: { volume: -19 } });
    e.run('next_take', { clipIds: [id] });
    expect(e.clip(id)).toMatchObject({ assetId: 'rain', audio: { volume: -7 } });
  });

  it('can be exchanged for another one, which goes round as well, and back', () => {
    const [first] = shots() as [string];
    const id = lay({ clipIds: [first], assetId: 'rain' });
    e.run('set_takes', { clipId: id, assetIds: ['rain', 'street'] });
    e.run('next_take', { clipIds: [id] });
    expect(e.clip(id)).toMatchObject({ assetId: 'street', duration: 120, loop: 1 });
    e.run('trim_clip', { clipId: id, end: 40 });
    e.run('next_take', { clipIds: [id] });
    expect(e.clip(id)).toMatchObject({ assetId: 'rain', duration: 1200 });
  });

  it('takes any file with sound, and refuses what has none or no length', () => {
    const [first] = shots() as [string];
    expect(e.clip(lay({ clipIds: [first], assetId: 'ast_tall' }))).toMatchObject({ kind: 'audio', duration: 120, loop: 1 });
    expect(e.clip(lay({ clipIds: [first], assetId: 'ast_music' })).loop, 'stays in time').toBe(0);
    expect(refusal(() => lay({ clipIds: [first], assetId: 'ast_still' }))).toContain('has no sound');
    add('new', { duration: 0, status: 'processing' });
    expect(refusal(() => lay({ clipIds: [first], assetId: 'new' }))).toContain('still importing');
  });

  it('runs to its end again after a change of where it reads, wherever that is', () => {
    const [first] = shots() as [string];
    const id = lay({ clipIds: [first], assetId: 'rain' });
    e.run('trim_clip', { clipId: id, end: 60 });
    e.run('split_clip', { at: 50, clipIds: [id] });
    const right = e.track('sfx').clips.at(-1)!;
    expect(right.sourceIn).toBeCloseTo(50);
    expect(positionOfSourceTime(right, 56, 30)).toBeCloseTo(56 * 30);
    expect(clipEnd(right)).toBe(1800);
  });
});
