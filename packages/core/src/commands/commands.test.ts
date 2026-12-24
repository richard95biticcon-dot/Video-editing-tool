import { describe, expect, it } from 'vitest';
import { contrast } from '../contrast';
import { describeChanges, describeClip, describeSequence } from '../describe';
import { evaluateScene, mediaNeeds } from '../evaluate';
import { redo, undo } from '../history';
import { checkSequence, clipEnd, sequenceDuration, sourceSpan, sourceTimeAt } from '../timeline';
import { makeAsset } from '../defaults';
import { soundRole } from '../sounds';
import type { Asset, Project, Transcript } from '../types';
import { commandTools, CommandError, InputError } from './index';
import { Editor, seeded } from './testing';

const content = (project: Project) => JSON.stringify({ ...project, updatedAt: 0 });

describe('placing clips', () => {
  it('appends by default, honours source ranges, and gives stills three seconds', () => {
    const e = new Editor();
    e.run('add_clip', { assetId: 'ast_wide', from: 5, to: 7 });
    e.run('add_clip', { assetId: 'ast_still' });
    expect(e.layout('main')).toEqual([[0, 60], [60, 150]]);
    expect(e.track('main').clips[0]!.sourceIn).toBe(5);
  });

  it('routes sound by what it is for', () => {
    const e = new Editor();
    e.run('add_clip', { assetId: 'ast_music' });
    e.run('add_clip', { assetId: 'ast_voice' });
    expect(e.track('music').clips).toHaveLength(1);
    expect(e.track('voice').clips).toHaveLength(1);
  });

  it('never hides a new clip under the one it collides with', () => {
    const e = new Editor();
    e.run('add_clip', { assetId: 'ast_wide', to: 4 });
    const second = e.run('add_clip', { assetId: 'ast_tall', at: 1, to: 2, mode: 'place' });
    const at = e.seq.tracks.findIndex((t) => t.clips.some((c) => c.id === second.clipId));
    expect(at).toBeGreaterThan(e.seq.tracks.indexOf(e.track('main')));
    expect(e.lastNotes.join()).toContain('occupied');
  });

  it('keeps every picture behind the titles, however many lie on top of each other', () => {
    const e = new Editor();
    e.run('add_clip', { assetId: 'ast_wide', to: 6 });
    e.run('add_text', { text: 'Title', at: 0, duration: 6 });
    e.run('add_text', { text: 'Second title', at: 0, duration: 6 });
    for (const role of ['broll', 'main', 'broll'] as const) e.run('add_clip', { assetId: 'ast_tall', at: 1, duration: 2, role });
    const used = e.seq.tracks.filter((t) => t.kind === 'video' && t.clips.length);
    expect(used.map((t) => t.role)).toEqual(['main', 'broll', 'broll', 'broll', 'overlay', 'overlay']);
    // Two tracks of one name could not be told apart.
    expect(used.map((t) => t.name)).toEqual(['Main', 'B-roll', 'B-roll 2', 'B-roll 3', 'Overlay', 'Overlay 2']);
  });

  it('puts a new graphic in front of the ones that show at the same time', () => {
    const e = new Editor();
    e.run('add_clip', { assetId: 'ast_wide', to: 10 });
    e.run('add_text', { text: 'Early', at: 0, duration: 2 });
    e.run('add_text', { text: 'Also early', at: 0, duration: 8 });
    const lane = (id: string) => e.seq.tracks.find((t) => t.clips.some((c) => c.id === id))!.name;
    // The first overlay track is free from second two on, but what is there would lie behind the long one.
    const over = e.run('add_text', { text: 'Over the long one', at: 4, duration: 2 }).clipId;
    expect(lane(over)).toBe('Overlay 3');
    expect(e.lastNotes).toEqual([]);
    // Alone at its time it takes the first track, and a named track is always kept.
    expect(lane(e.run('add_text', { text: 'Alone', at: 8, duration: 1 }).clipId)).toBe('Overlay');
    expect(lane(e.run('add_text', { text: 'There', at: 6, duration: 1, trackId: e.seq.tracks.find((t) => t.name === 'Overlay')!.id }).clipId)).toBe('Overlay');
  });

  it('insert pushes everything later, overwrite replaces it', () => {
    const e = new Editor();
    e.run('add_clip', { assetId: 'ast_wide', to: 4 });
    e.run('add_clip', { assetId: 'ast_still', at: 2, duration: 1, mode: 'insert' });
    expect(e.layout('main')).toEqual([[0, 60], [60, 90], [90, 150]]);
    e.run('add_clip', { assetId: 'ast_still', at: 1, duration: 2, mode: 'overwrite', trackId: e.track('main').id });
    expect(e.layout('main')).toEqual([[0, 30], [30, 90], [90, 150]]);
  });

  it('holds a clip to the media that exists and says so', () => {
    const e = new Editor();
    const r = e.run('add_clip', { assetId: 'ast_tall', from: 8, duration: 9 });
    expect(r.end - r.start).toBe(2);
    expect(e.lastNotes.join()).toContain('Shortened');
  });
});

describe('placing sound', () => {
  const sound = (name: string, duration: number, more: Partial<Asset> = {}) => makeAsset({ id: 'ast_s', kind: 'audio', name, duration, hasAudio: true, ...more });

  it.each([
    [sound('Summer music.mp3', 90), 'music'], [sound('lofi_120bpm.wav', 60), 'music'], [sound('whoosh-03.wav', 1.2), 'sfx'], [sound('VO_final.wav', 20), 'voiceover'],
    [sound('take 4.wav', 40, { silences: [] }), 'music'], [sound('take 4.wav', 40, { silences: [[2, 3], [9, 10]] }), 'voiceover'], [sound('0231.wav', 0.8), 'sfx'],
  ])('knows what $name most likely is', (asset, role) => {
    expect(soundRole(asset)).toBe(role);
  });

  it('puts music on the music track and ends it with the video', () => {
    const e = new Editor();
    e.project = { ...e.project, assets: { ...e.project.assets, ast_s: sound('Theme song.mp3', 90) } };
    e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: 12 });
    e.run('add_clip', { assetId: 'ast_s', at: 0 });
    const music = e.seq.tracks.find((t) => t.role === 'music')!.clips;
    expect(music).toMatchObject([{ start: 0, duration: 360, audio: { fadeOut: 45 } }]);
    e.run('add_clip', { assetId: 'ast_s', at: 20 });
    expect(music.length + 1).toBe(e.seq.tracks.find((t) => t.role === 'music')!.clips.length);
    expect(e.seq.tracks.find((t) => t.role === 'music')!.clips[1]!.duration).toBe(2700);
  });
});

describe('cutting', () => {
  it('splitting changes nothing on screen, even with ramps, reverse and keyframes', () => {
    for (const setup of [{}, { speed: 1.7 }, { reversed: true }, { ramp: 'hero' }, { ramp: 'bullet', reversed: true }]) {
      const e = new Editor();
      const { clipId } = e.run('add_clip', { assetId: 'ast_wide', from: 3, to: 13 });
      if (Object.keys(setup).length) e.run('set_speed', { clipId, ...setup });
      e.run('set_keyframes', { clipId, path: 'transform.scale', keys: [{ t: 0, v: 1 }, { t: 3, v: 2, ease: 'back' }, { t: 4, v: 1.2 }] });
      const total = sequenceDuration(e.seq);
      const look = () => Array.from({ length: total }, (_, f) => {
        const item = evaluateScene(e.seq, f).items[0]!;
        if (item.type !== 'layer') throw new Error('unexpected');
        return [item.layer.sourceTime, item.layer.clip.transform.scale];
      });
      const before = look();
      e.run('split_clip', { at: 1.1 });
      e.run('split_clip', { at: 2.3 });
      expect(e.track('main').clips).toHaveLength(3);
      look().forEach(([time, scale], f) => {
        expect(time).toBeCloseTo(before[f]![0]!, 4);
        expect(scale).toBeCloseTo(before[f]![1]!, 6);
      });
    }
  });

  it('trims with and without ripple', () => {
    const e = new Editor();
    const a = e.run('add_clip', { assetId: 'ast_wide', from: 2, to: 6 });
    e.run('add_clip', { assetId: 'ast_still' });
    e.run('trim_clip', { clipId: a.clipId, start: 1 });
    expect(e.layout('main')).toEqual([[30, 120], [120, 210]]);
    expect(e.clip(a.clipId).sourceIn).toBeCloseTo(3);
    e.run('trim_clip', { clipId: a.clipId, end: 3, ripple: 'all' });
    expect(e.layout('main')).toEqual([[30, 90], [90, 180]]);
    e.run('trim_clip', { clipId: a.clipId, start: 0.5, ripple: 'all' });
    // Ripple-trimming the head keeps the clip where it starts and moves the rest.
    expect(e.layout('main')).toEqual([[30, 105], [105, 195]]);
    expect(e.clip(a.clipId).sourceIn).toBeCloseTo(2.5);
  });

  it('stops a trim at the end of the media and at the neighbour', () => {
    const e = new Editor();
    const a = e.run('add_clip', { assetId: 'ast_tall', from: 1, to: 9 });
    e.run('trim_clip', { clipId: a.clipId, end: 30 });
    expect(e.layout('main')).toEqual([[0, 270]]);
    expect(e.lastNotes.join()).toContain('available media');
    expect(() => e.run('trim_clip', { clipId: a.clipId, start: 9, end: 1 })).toThrow(CommandError);
  });

  it('trims to a second of the file, also outside of what the clip shows', () => {
    const e = new Editor();
    const { clipId } = e.run('add_clip', { assetId: 'ast_wide', from: 4, to: 8, at: 2 });
    e.run('trim_clip', { clipId, to: 8.5 });
    expect(describeClip(e.clip(clipId), 30)).toMatchObject({ start: 2, end: 6.5, from: 4, to: 8.5 });
    e.run('trim_clip', { clipId, from: 5, to: 7 });
    expect(describeClip(e.clip(clipId), 30)).toMatchObject({ start: 3, end: 5, from: 5, to: 7 });
    // Twice as fast it takes half as long to get there.
    e.run('set_speed', { clipId, speed: 2 });
    e.run('trim_clip', { clipId, to: 9 });
    expect(describeClip(e.clip(clipId), 30)).toMatchObject({ start: 3, end: 5, from: 5, to: 9 });
  });

  it('cannot do that with a title, and says what to give instead', () => {
    const e = new Editor();
    const { clipId } = e.run('add_text', { text: 'Hello', at: 1, duration: 2 });
    expect(() => e.run('trim_clip', { clipId, to: 4 })).toThrow(expect.objectContaining({ message: expect.stringContaining('no file'), hint: expect.stringContaining('end') }));
  });

  it('cuts time out of every track but leaves music running under it', () => {
    const e = new Editor();
    e.run('add_clip', { assetId: 'ast_wide', to: 10 });
    e.run('add_clip', { assetId: 'ast_music', to: 10 });
    e.run('add_text', { text: 'hello', at: 4, duration: 4 });
    const r = e.run<{ removedSeconds: number }>('delete_ranges', { ranges: [{ start: 1, end: 2 }, { start: 5, end: 6.5 }, { start: 6, end: 7 }] });
    expect(r.removedSeconds).toBe(3);
    expect(e.layout('main')).toEqual([[0, 30], [30, 120], [120, 210]]);
    expect(e.layout('overlay')).toEqual([[90, 120], [120, 150]]);
    expect(e.layout('music')).toEqual([[0, 210]]);
    expect(e.track('main').clips.map((c) => c.sourceIn)).toEqual([0, 2, 7]);
  });

  it('fades music out that came to its own ending until the video got shorter', () => {
    const make = (to: number) => {
      const e = new Editor();
      const { clipId } = e.run('add_clip', { assetId: 'ast_wide', to });
      e.run('add_clip', { assetId: 'ast_music', to });
      const music = () => e.track('music').clips.map((c) => [c.duration, c.audio.fadeOut]);
      expect(music()).toEqual([[to * 30, 0]]);
      return { e, clipId, music };
    };
    const [cut, trimmed, off] = [make(30), make(30), make(20)] as const;
    cut.e.run('delete_ranges', { ranges: [{ start: 10, end: 30 }] });
    expect(cut.music()).toEqual([[300, 45]]);
    trimmed.e.run('trim_clip', { clipId: trimmed.clipId, end: 20 });
    expect(trimmed.music()).toEqual([[600, 45]]);
    // Cut off in the middle before: a video that loops may be meant that way.
    off.e.run('delete_ranges', { ranges: [{ start: 10, end: 12 }] });
    expect(off.music()).toEqual([[540, 0]]);
  });

  it('rolls, slips and slides without moving anything else', () => {
    const e = new Editor();
    const ids = [1, 20, 40].map((from) => e.run('add_clip', { assetId: 'ast_wide', from, to: from + 3 }).clipId);
    e.run('roll_edit', { clipId: ids[1], by: 0.5 });
    expect(e.layout('main')).toEqual([[0, 105], [105, 180], [180, 270]]);
    expect(e.clip(ids[1]!).sourceIn).toBeCloseTo(20.5);
    e.run('slip_clip', { clipId: ids[1], by: -2 });
    expect(e.clip(ids[1]!).sourceIn).toBeCloseTo(18.5);
    e.run('slide_clip', { clipId: ids[1], by: -1 });
    expect(e.layout('main')).toEqual([[0, 75], [75, 150], [150, 270]]);
    expect(e.clip(ids[2]!).sourceIn).toBeCloseTo(39);
    expect(e.clip(ids[1]!).sourceIn).toBeCloseTo(18.5);
  });

  it('keeps picture and detached sound together', () => {
    const e = new Editor();
    const a = e.run('add_clip', { assetId: 'ast_wide', to: 6 });
    const sound = e.run('detach_audio', { clipId: a.clipId });
    expect(e.clip(a.clipId).audio.muted).toBe(true);
    e.run('move_clips', { clipIds: [a.clipId], to: 2 });
    expect(e.clip(sound.clipId).start).toBe(60);
    e.run('split_clip', { at: 4, clipIds: [a.clipId] });
    const voice = e.track('voice').clips;
    expect(voice).toHaveLength(2);
    expect(voice[1]!.linkId).toBe(e.track('main').clips[1]!.linkId);
    expect(voice[1]!.linkId).not.toBe(voice[0]!.linkId);
  });

  it('reorders shots by dragging one past another', () => {
    const e = new Editor();
    const ids = [1, 2, 3].map((d) => e.run('add_clip', { assetId: 'ast_still', duration: d }).clipId);
    e.run('move_clips', { clipIds: [ids[0]], to: 3, mode: 'insert' });
    expect(e.track('main').clips.map((c) => c.id)).toEqual([ids[1], ids[0], ids[2]]);
    expect(e.layout('main')).toEqual([[0, 60], [60, 90], [90, 180]]);
    e.run('move_clips', { clipIds: [ids[2]], to: 0, mode: 'insert' });
    expect(e.track('main').clips.map((c) => c.id)).toEqual([ids[2], ids[1], ids[0]]);
    expect(e.layout('main')).toEqual([[0, 90], [90, 150], [150, 180]]);
  });
});

describe('time', () => {
  it('fits the same footage into new time, or new footage into the same time', () => {
    const e = new Editor();
    const a = e.run('add_clip', { assetId: 'ast_wide', from: 10, to: 14 });
    e.run('add_clip', { assetId: 'ast_still' });
    e.run('set_speed', { clipId: a.clipId, speed: 2 });
    expect(e.layout('main')).toEqual([[0, 60], [60, 150]]);
    expect(sourceSpan(e.clip(a.clipId), 30)).toBeCloseTo(4);
    e.run('set_speed', { clipId: a.clipId, speed: 0.5, keep: 'duration' });
    expect(e.layout('main')).toEqual([[0, 60], [60, 150]]);
    expect(sourceSpan(e.clip(a.clipId), 30)).toBeCloseTo(1);
  });

  it('aims at the middle of a source frame, forwards and backwards', () => {
    const e = new Editor();
    const a = e.run('add_clip', { assetId: 'ast_wide', from: 1, to: 3 });
    expect(Math.floor(sourceTimeAt(e.clip(a.clipId), 7, 30) * 30)).toBe(37);
    e.run('set_speed', { clipId: a.clipId, reversed: true });
    expect(Math.floor(sourceTimeAt(e.clip(a.clipId), 0, 30) * 30)).toBe(89);
    expect(Math.floor(sourceTimeAt(e.clip(a.clipId), 59, 30) * 30)).toBe(30);
  });

  it('freezes the frame under the playhead', () => {
    const e = new Editor();
    const a = e.run('add_clip', { assetId: 'ast_wide', to: 4 });
    const still = e.run('freeze_frame', { clipId: a.clipId, at: 1, seconds: 2 });
    expect(e.layout('main')).toEqual([[0, 30], [30, 90], [90, 180]]);
    const times = [30, 60, 89].map((f) => mediaNeeds(e.project, e.seq, f)[0]!.time);
    expect(new Set(times).size).toBe(1);
    expect(Math.floor(times[0]! * 30)).toBe(30);
    expect(e.clip(still.clipId).audio.muted).toBe(true);
  });

  it('leaves no frame or two beside a held picture that would flash by', () => {
    const e = new Editor();
    const held = (at: number) => e.run('freeze_frame', { clipId: e.track('main').clips.find((c) => c.speed && c.start <= at * 30 && clipEnd(c) > at * 30)!.id, at, seconds: 1 }).clipId;
    const sourceFrame = (id: string) => Math.floor(sourceTimeAt(e.clip(id), 0, 30) * 30);
    const [a, b] = [e.run('add_clip', { assetId: 'ast_wide', to: 2 }), e.run('add_clip', { assetId: 'ast_wide', from: 10, to: 12, mode: 'append' })];
    e.run('set_transition', { clipIds: [b.clipId], where: 'end', type: 'dissolve' });
    // One frame before its end: the clip plays to its last picture, which is held then.
    const last = held(59 / 30);
    expect(e.layout('main')).toEqual([[0, 60], [60, 90], [90, 150]]);
    expect(sourceFrame(last)).toBe(59);
    // Two frames into the next one: its first picture is held, and then it moves.
    const first = held(92 / 30);
    expect(e.layout('main')).toEqual([[0, 60], [60, 90], [90, 120], [120, 180]]);
    expect(sourceFrame(first)).toBe(300);
    // Fading out is for the end of the video, which is the held picture now.
    const end = held(179 / 30);
    expect(e.clip(end).transitionOut?.type).toBe('dissolve');
    expect(e.clip(b.clipId).transitionOut).toBeUndefined();
    expect([a.clipId, b.clipId].map((id) => e.clip(id).duration)).toEqual([60, 60]);
    // Three frames are a piece somebody can want.
    held(3 / 30);
    expect(e.layout('main').slice(0, 3)).toEqual([[0, 3], [3, 33], [33, 90]]);
  });

  it('keeps clips at the same second when the frame rate changes', () => {
    const e = new Editor();
    for (const d of [1.03, 0.5, 2.2]) e.run('add_clip', { assetId: 'ast_still', duration: d });
    const before = e.layout('main').map(([a, b]) => [a / 30, b / 30]);
    e.run('set_sequence', { fps: 24 });
    e.layout('main').forEach(([a, b], i) => {
      expect(a / 24).toBeCloseTo(before[i]![0]!, 1);
      expect(b / 24).toBeCloseTo(before[i]![1]!, 1);
    });
    expect(checkSequence(e.seq, e.project)).toEqual([]);
  });
});

it('lets a handle, a logo or a bar stay until the picture ends, to the frame', () => {
  const e = new Editor();
  e.run('add_clip', { assetId: 'ast_wide', from: 0, to: 4.47 });
  e.run('add_clip', { assetId: 'ast_music', at: 0, to: 20, role: 'music' });
  const ids = [
    e.run('add_text', { text: '@handle', at: 0, toEnd: true }), e.run('add_clip', { assetId: 'ast_still', toEnd: true, role: 'overlay' }),
    e.run('add_shape', { shape: 'progress', at: 1, toEnd: true }),
  ].map((made) => made.clipId);
  expect(ids.map((id) => [e.clip(id).start, clipEnd(e.clip(id))])).toEqual([[0, 134], [0, 134], [30, 134]]);
  expect(() => e.run('add_text', { text: 'Late', at: 30, toEnd: true })).toThrow('The video ends before 0:30.0.');
});

describe('putting something else in a clip', () => {
  it('leaves nothing of the scene that was in it, and changes nothing else about the clip', () => {
    const e = new Editor();
    const [a, b] = [[0, 4], [10, 13]].map(([from, to]) => e.run('add_clip', { assetId: 'ast_wide', from, to }).clipId);
    const { clipId } = e.run<{ clipId: string }>('nest_clips', { clipIds: [a, b] });
    e.run('set_clip', { clipIds: [clipId], opacity: 0.5 });
    const [start, duration] = [e.clip(clipId).start, e.clip(clipId).duration];
    e.run('replace_media', { clipIds: [clipId], assetId: 'ast_wide', from: 20 });
    expect(e.clip(clipId)).toMatchObject({ kind: 'video', assetId: 'ast_wide', sourceIn: 20, start, duration, opacity: 0.5 });
    expect(e.clip(clipId)).not.toHaveProperty('sequenceId');
  });

  it('refuses a file that is not there, one whose length nobody knows, and a picture for a sound', () => {
    const e = new Editor();
    const [shot, music] = ['ast_wide', 'ast_music'].map((assetId) => e.run('add_clip', { assetId, to: 4 }).clipId) as [string, string];
    const before = e.project;
    expect(() => e.run('replace_media', { clipIds: [music], assetId: 'ast_still' })).toThrow('has no sound');
    expect(() => e.run('replace_media', { clipIds: [shot], assetId: 'ast_voice' })).toThrow('cannot be seen');
    expect(e.project).toBe(before);
    e.project = { ...e.project, assets: { ...e.project.assets, ast_tall: { ...e.project.assets.ast_tall!, status: 'offline' } } };
    expect(() => e.run('replace_media', { clipIds: [shot], assetId: 'ast_tall' })).toThrow('cannot be used');
    e.project = { ...e.project, assets: { ...e.project.assets, ast_tall: { ...e.project.assets.ast_tall!, status: 'processing', duration: 0 } } };
    expect(() => e.run('replace_media', { clipIds: [shot], assetId: 'ast_tall' })).toThrow('no known length yet');
    expect(e.clip(shot).assetId).toBe('ast_wide');
  });

  it('puts one file in the place of another on every timeline, or on some, and leaves what is locked', () => {
    const e = new Editor();
    const first = e.seq.id;
    e.run('add_clip', { assetId: 'ast_wide', from: 2, to: 4 });
    e.run('add_clip', { assetId: 'ast_still' });
    const { sequenceId: second } = e.run<{ sequenceId: string }>('duplicate_sequence', { name: 'Second' });
    const shows = (id: string) => e.project.sequences[id]!.tracks.flatMap((t) => t.clips.map((c) => c.assetId));
    e.run('replace_media', { insteadOf: 'ast_wide', assetId: 'ast_tall', sequenceIds: [first] });
    expect([shows(first), shows(second)]).toEqual([['ast_tall', 'ast_still'], ['ast_wide', 'ast_still']]);
    // The part that was shown stays the part, as far as the new file has it.
    expect(e.project.sequences[first]!.tracks.flatMap((t) => t.clips)[0]).toMatchObject({ sourceIn: 2, duration: 60 });

    e.run('activate_sequence', { sequenceId: first });
    e.run('set_track', { trackId: e.track('main').id, locked: true });
    const { replaced } = e.run<{ replaced: string[] }>('replace_media', { insteadOf: 'ast_still', assetId: 'ast_wide' });
    expect(replaced).toHaveLength(1);
    expect([shows(first), shows(second)]).toEqual([['ast_tall', 'ast_still'], ['ast_wide', 'ast_wide']]);
    expect(e.lastNotes.join(' ')).toContain('One clip has "wide.mp4" now, on one timeline. 1 still have "still.png"');
    expect(() => e.run('replace_media', { insteadOf: 'ast_voice', assetId: 'ast_wide' })).toThrow('"voice.mp3" is not on any timeline.');
    expect(() => e.run('replace_media', { insteadOf: 'ast_tall', assetId: 'ast_wide' })).toThrow('locked or protected');
    expect(() => e.run('replace_media', { assetId: 'ast_wide' })).toThrow('Nothing was named');
  });

  it('tells the AI where the plan of an ad still has the old file', () => {
    const e = new Editor();
    e.run('add_clip', { assetId: 'ast_wide', to: 2 });
    const { beats } = e.run<{ beats: { id: string }[] }>('add_script', { title: 'PAS', beats: [{ role: 'demo', vo: 'Look.', seconds: 2, assetId: 'ast_wide' }] });
    e.run('replace_media', { insteadOf: 'ast_wide', assetId: 'ast_tall' }, { actor: 'ai' });
    expect(e.lastNotes.join(' ')).toContain(`the plan names it for ${beats[0]!.id}`);
  });

  it('says what is not heard any more of a longer voice, and that the captions run with the old one', () => {
    const said = (pace: number) => 'It works in two weeks.'.split(' ').map((text, i) => ({ text, start: i * pace, end: (i + 0.9) * pace }));
    const spoken = (assetId: string, pace: number) => ({ assetId, language: 'en', provider: 'test', words: said(pace) });
    const e = new Editor({ transcripts: { ast_voice: spoken('ast_voice', 0.5), ast_slow: spoken('ast_slow', 0.8), ast_quick: spoken('ast_quick', 0.4) } });
    e.run('add_assets', { assets: ['ast_slow', 'ast_quick'].map((id) => ({ ...e.project.assets.ast_voice!, id, name: id })) });
    const { clipId } = e.run('add_clip', { assetId: 'ast_voice', to: 2.5, role: 'voice' });
    const swap = (assetId: string, actor: 'ai' | 'human') => { e.run('replace_media', { clipIds: [clipId], assetId }, { actor }); return e.lastNotes; };
    expect(swap('ast_slow', 'human')).toEqual(['"ast_slow" is longer than its place, so its end is not heard: "weeks". "Another line…" in the menu of the clip gives a line the time it needs, and its captions.']);
    swap('ast_voice', 'human');
    e.run('add_captions', {});
    expect(swap('ast_quick', 'ai')[0]).toMatch(/^The captions there still run with the recording before\. swap_line does this better for a line that was recorded, respeak/);
    // Who shows only a part of a recording wants no more of it.
    e.run('trim_clip', { clipId, to: 1 });
    expect(swap('ast_slow', 'human').join(' ')).not.toContain('not heard');
  });

  it('says the same of a shot in which somebody speaks, once there are captions of it', () => {
    const spoken = (assetId: string, pace: number) => ({ assetId, language: 'en', provider: 'test', words: 'It works in two weeks.'.split(' ').map((text, i) => ({ text, start: i * pace, end: (i + 0.9) * pace })) });
    const e = new Editor({ transcripts: { ast_tall: spoken('ast_tall', 0.5), ast_wide: spoken('ast_wide', 0.8) } });
    const { clipId } = e.run('add_clip', { assetId: 'ast_tall', to: 2.5 });
    const swap = (assetId: string) => { e.run('replace_media', { clipIds: [clipId], assetId }); return e.lastNotes.join(' '); };
    expect(swap('ast_wide')).toBe('');
    swap('ast_tall');
    e.run('add_captions', {});
    expect(swap('ast_wide')).toContain('its end is not heard: "weeks". The captions there still run with the recording before. "Another line…"');
  });

  it('tells the AI which words nobody can read on the new picture', () => {
    const plain = (color: string) => ({ colors: color.repeat(64), busy: '0'.repeat(64) });
    const e = new Editor();
    e.project = { ...e.project, assets: { ...e.project.assets, ast_still: { ...e.project.assets.ast_still!, tones: plain('1d3b2a') }, ast_pale: { ...e.project.assets.ast_still!, id: 'ast_pale', name: 'pale.png', tones: plain('e8eef2') } } };
    const { clipId: shot } = e.run('add_clip', { assetId: 'ast_still', duration: 4 });
    const title = (text: string, at: number, style = {}) => e.run('add_text', { text, at, duration: 1, preset: 'headline', style: { fill: '#ffffff', ...style } }).clipId;
    const [lost] = [title('warm by *noon*', 0), title('on a label', 1, { box: { mode: 'line', color: '#101010' } }), title('later', 8)];

    e.run('replace_media', { clipIds: [shot], assetId: 'ast_pale' }, { actor: 'ai' });
    expect(e.lastNotes).toEqual([`Hard to read on it: ${lost} "warm by noon". make_readable mends that.`]);
    e.run('make_readable', { clipIds: [lost] }, { actor: 'ai' });
    e.run('replace_media', { clipIds: [shot], assetId: 'ast_pale' }, { actor: 'ai' });
    expect(e.lastNotes).toEqual([]);
  });

  it('says the same of a picture that is laid under words, and nothing to a person, who sees it', () => {
    const e = new Editor();
    e.project = { ...e.project, assets: { ...e.project.assets, ast_still: { ...e.project.assets.ast_still!, tones: { colors: 'e8eef2'.repeat(64), busy: '0'.repeat(64) } } } };
    e.run('add_clip', { assetId: 'ast_wide', to: 4 });
    e.run('add_text', { text: 'warm by noon', at: 0, duration: 2, preset: 'headline', style: { fill: '#ffffff' } });
    const lay = (actor: 'human' | 'ai') => (e.run('add_clip', { assetId: 'ast_still', at: 0, duration: 4, role: 'broll' }, { actor }), e.lastNotes.join(' '));
    expect(lay('human')).not.toContain('read');
    expect(lay('ai')).toContain('"warm by noon". make_readable mends that.');
  });

  it('counts words as changed only when that can be seen: the second colour is for words between asterisks', () => {
    const e = new Editor();
    const style = { fill: '#101010', accent: '#f0f0f0', box: { mode: 'line', color: '#ffffff' } };
    const [plain, picked] = ['Get yours', 'Get *yours*'].map((text, i) => e.run('add_text', { text, at: i, duration: 1, preset: 'headline', style }).clipId);
    expect(e.run('make_readable', {})).toEqual({ changed: [picked], captions: false });
    expect(e.clip(plain!).text!.style.accent).toBe('#101010');
    e.run('make_readable', {});
    expect(e.lastNotes).toEqual(['All of it can be read already.']);
  });
});

describe('animation', () => {
  it('keeps the value on screen when the last keyframe goes', () => {
    const e = new Editor();
    const { clipId } = e.run('add_clip', { assetId: 'ast_still', at: 0, duration: 4 });
    e.run('set_keyframes', { clipId, path: 'transform.scale', keys: [{ t: 0, v: 1, ease: 'linear' }, { t: 2, v: 2 }] });
    e.run('remove_keyframes', { clipId, path: 'transform.scale', hold: 1 });
    expect(e.clip(clipId).keyframes).toEqual({});
    expect(e.clip(clipId).transform.scale).toBeCloseTo(1.5);
    const { effectId } = e.run<{ added: { effectId: string }[] }>('add_effect', { clipIds: [clipId], type: 'blur' }).added[0]!;
    e.run('set_keyframes', { clipId, path: `effects.${effectId}.amount`, keys: [{ t: 1, v: 60 }] });
    e.run('remove_keyframes', { clipId, path: `effects.${effectId}.amount`, at: 1 });
    expect(e.clip(clipId).effects[0]!.params.amount).toBe(60);
  });
});

describe('moving across tracks', () => {
  it('keeps a stack of clips in order when it reaches the top, instead of piling them onto one track', () => {
    const e = new Editor();
    const low = e.run('add_clip', { assetId: 'ast_still', at: 0, duration: 2, trackId: e.track('broll').id });
    const high = e.run('add_clip', { assetId: 'ast_tall', at: 0, to: 2, trackId: e.track('overlay').id });
    const tracks = () => [low, high].map((c) => e.seq.tracks.findIndex((t) => t.clips.some((k) => k.id === c.clipId)));
    const [a, b] = tracks();
    expect(b! - a!).toBe(1);
    const top = e.seq.tracks.filter((t) => t.kind === 'video').at(-1)!;
    e.run('move_clips', { clipIds: [low.clipId, high.clipId], by: 0, trackId: top.id });
    expect(tracks()[1]! - tracks()[0]!).toBe(1);
    expect(e.seq.tracks.flatMap((t) => t.clips)).toHaveLength(2);
  });
  it('copies onto another track', () => {
    const e = new Editor();
    const a = e.run('add_clip', { assetId: 'ast_still', at: 0, duration: 2 });
    e.run('duplicate_clips', { clipIds: [a.clipId], at: 0, trackId: e.track('broll').id, mode: 'overwrite' });
    expect(e.track('broll').clips).toHaveLength(1);
    expect(e.track('main').clips).toHaveLength(1);
  });
  it('trims by an amount, also before the start of the timeline when later clips make room', () => {
    const e = new Editor();
    const a = e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 5, to: 7 });
    const b = e.run('add_clip', { assetId: 'ast_wide', at: 2, from: 20, to: 22 });
    e.run('trim_clip', { clipId: a.clipId, startBy: -1, ripple: 'all' });
    expect(e.clip(a.clipId)).toMatchObject({ start: 0, duration: 90 });
    expect(e.clip(a.clipId).sourceIn).toBeCloseTo(4);
    expect(e.clip(b.clipId).start).toBe(90);
    e.run('trim_clip', { clipId: a.clipId, endBy: -0.5 });
    expect(e.clip(a.clipId).duration).toBe(75);
  });
  it('changes the length of a transition without resetting its settings', () => {
    const e = new Editor();
    e.run('add_clip', { assetId: 'ast_wide', from: 5, to: 7 });
    const b = e.run('add_clip', { assetId: 'ast_wide', from: 20, to: 22 });
    e.run('set_transition', { clipIds: [b.clipId], type: 'push', params: { direction: 'up' }, align: 'start' });
    e.run('set_transition', { clipIds: [b.clipId], type: 'push', seconds: 1 });
    expect(e.clip(b.clipId).transitionIn).toMatchObject({ duration: 30, align: 'start', params: { direction: 'up' } });
  });
});

describe('copy and paste', () => {
  it('pastes after the original is gone, into another sequence at another frame rate, keeping links and tracks', () => {
    const e = new Editor();
    const a = e.run('add_clip', { assetId: 'ast_wide', from: 0, to: 2 });
    e.run('detach_audio', { clipId: a.clipId });
    e.run('add_text', { text: 'Hi', at: 0.5, duration: 1 });
    const copied = { ...e.seq, markers: [] };
    e.run('delete_clips', { clipIds: e.seq.tracks.flatMap((t) => t.clips.map((c) => c.id)) });
    const there = e.run<{ newClipIds: string[] }>('paste_clips', { from: copied, at: 1 });
    expect(there.newClipIds).toHaveLength(3);
    expect(e.track('main').clips[0]).toMatchObject({ start: 30, duration: 60, assetId: 'ast_wide' });
    expect(e.track('main').clips[0]!.linkId).toBe(e.track('voice').clips[0]!.linkId);

    e.run('create_sequence', { name: 'Other', fps: 60 });
    e.run('paste_clips', { from: copied, at: 0 });
    expect(e.track('main').clips[0]).toMatchObject({ start: 0, duration: 120 });
    expect(e.track('overlay').clips[0]).toMatchObject({ start: 30, duration: 60 });
    expect(checkSequence(e.seq, e.project)).toEqual([]);
    // The two copies are linked within themselves, not to each other.
    const links = Object.values(e.project.sequences).flatMap((s) => s.tracks.flatMap((t) => t.clips.map((c) => c.linkId))).filter(Boolean);
    expect(new Set(links).size).toBe(2);
    expect(() => e.run('paste_clips', { from: { ...copied, tracks: copied.tracks.map((t) => ({ ...t, clips: t.clips.map((c) => ({ ...c, ...(c.assetId ? { assetId: 'ast_other' } : {}) })) })) }, at: 0 })).toThrow('not in this project');
  });
});

describe('safety', () => {
  it('speaks of buttons and the clock to people, and of tools and seconds to the AI', () => {
    const why = (actor: 'human' | 'ai', name: string, input: object): string => {
      try {
        new Editor({ actor }).run(name, input);
      } catch (error) {
        return `${(error as CommandError).message} ${(error as CommandError).hint}`;
      }
      return '';
    };
    expect(why('ai', 'split_clip', { at: 90 })).toBe('There is nothing to cut at 90 s. The time must fall inside a clip, not on its edge.');
    expect(why('human', 'split_clip', { at: 90 })).toBe('There is nothing to cut at 1:30.0. Put the playhead inside a clip, not on its edge.');
    expect(why('ai', 'pick_out_words', { numbers: true })).toBe('There are no captions yet. Make them first with add_captions.');
    expect(why('human', 'pick_out_words', { numbers: true })).toBe('There are no captions yet. Make them first with "Add captions".');
  });

  it('protects locked tracks from the AI and tells it what to do', () => {
    const e = new Editor();
    const a = e.run('add_clip', { assetId: 'ast_wide', to: 4 });
    e.run('set_track', { trackId: e.track('main').id, aiLocked: true });
    expect(() => e.run('delete_clips', { clipIds: [a.clipId] }, { actor: 'ai' })).toThrow(/protected from AI/);
    expect(() => e.run('set_track', { trackId: e.track('main').id, aiLocked: false }, { actor: 'ai' })).toThrow(/protected/);
    expect(() => e.run('delete_ranges', { ranges: [{ start: 0, end: 1 }] }, { actor: 'ai' })).toThrow(/protected from AI/);
    e.run('delete_ranges', { ranges: [{ start: 0, end: 1 }], close: false }, { actor: 'ai' });
    expect(e.lastNotes).toEqual(['"Main" is locked or protected from AI edits, so everything there stays as it was.']);
    expect(e.layout('main')).toEqual([[0, 120]]);
    e.run('delete_clips', { clipIds: [a.clipId] });
    expect(e.layout('main')).toEqual([]);
  });

  it('explains mistakes well enough to correct them', () => {
    const e = new Editor();
    const a = e.run('add_clip', { assetId: 'ast_wide', to: 4 });
    const message = (name: string, input: unknown) => { try { e.run(name, input); } catch (err) { return `${(err as CommandError).message} ${(err as CommandError).hint}`; } return ''; };
    expect(message('set_clip', { clipIds: [a.clipId], colour: 'red' })).toContain('colour');
    expect(message('set_clip', { clipIds: [`${a.clipId}x`], scale: 1 })).toContain(a.clipId);
    expect(message('split', {})).toContain('split_clip');
    expect(message('set_keyframes', { clipId: a.clipId, path: 'scale', keys: [{ t: 0, v: 1 }] })).toContain('transform.scale');
    expect(message('add_clip', { assetId: 'ast_nope' })).toContain('wide.mp4');
  });

  it('names the fields of an edit only when one was made up', () => {
    const e = new Editor();
    const { clipId } = e.run('add_clip', { assetId: 'ast_wide', to: 4 });
    const wrong = (input: unknown): InputError => { try { e.run('split_clip', input); } catch (err) { return err as InputError; } throw new Error('It worked.'); };
    const invented = wrong({ clipIds: [clipId], time: 2 });
    expect(invented).toBeInstanceOf(InputError);
    expect(invented.hint).toMatch(/^Its fields: .*\bat\b.*\. Fix that and call it again\.$/);
    const unfit = wrong({ clipIds: [clipId], at: 'two' });
    expect(unfit.message).toContain('split_clip was called with wrong values. at: ');
    expect(unfit.hint).toBe('Fix that and call it again.');
    // What the edit itself has to object is for a person too.
    expect(() => e.run('split_clip', { at: 99 })).not.toThrow(InputError);
  });

  it('says on which timeline a clip is that is not on the open one', () => {
    const e = new Editor();
    const { clipId } = e.run('add_clip', { assetId: 'ast_wide', to: 4 });
    const first = e.seq;
    e.run('create_sequence', { name: 'Second' });
    expect(() => e.run('trim_clip', { clipId, end: 2 })).toThrow(expect.objectContaining({ hint: expect.stringContaining(`It is on "${first.name}" (${first.id}).`) }));
  });

  it('gives the model a valid, stable set of tools', () => {
    const tools = commandTools();
    expect(new Set(tools.map((t) => t.name)).size).toBe(tools.length);
    for (const t of tools) {
      expect(t.name).toMatch(/^[a-z_]{1,64}$/);
      expect(t.input_schema.type).toBe('object');
      expect(t.description.length).toBeGreaterThan(20);
    }
    expect(JSON.stringify(commandTools())).toBe(JSON.stringify(tools));
    expect(tools.some((t) => t.name === 'patch_asset')).toBe(false);
  });
});

describe('undo', () => {
  it('takes back an AI turn as one step and a slider drag as one step', () => {
    const e = new Editor();
    const a = e.run('add_clip', { assetId: 'ast_wide', to: 8 });
    const before = content(e.project);
    for (const at of [2, 4, 6]) e.run('split_clip', { at }, { actor: 'ai', group: 'turn-1' });
    e.run('add_text', { text: 'hi', at: 0 }, { actor: 'ai', group: 'turn-1' });
    expect(e.history.past).toHaveLength(2);
    const after = content(e.project);
    const back = undo(e.project, e.history)!;
    expect(content(back.project)).toBe(before);
    expect(content(redo(back.project, back.history)!.project)).toBe(after);
    expect(a.clipId).toBeTruthy();
  });

  it('survives any sequence of random edits with every timeline rule intact, and undoes all of it exactly', () => {
    for (let seed = 1; seed <= Number((globalThis as { process?: { env: Record<string, string> } }).process?.env.SEEDS ?? 25); seed++) {
      const random = seeded(seed);
      const e = new Editor({}, random);
      const start = content(e.project);
      const pick = <T,>(list: T[]): T => list[Math.floor(random() * list.length)]!;
      const sec = (max: number) => Math.round(random() * max * 1000) / 1000;
      const snapshots: string[] = [];
      let done = 0;
      for (let step = 0; step < 90; step++) {
        const clips = e.seq.tracks.flatMap((t) => t.clips);
        const id = clips.length ? pick(clips).id : '';
        const ripple = pick(['none', 'track', 'all']);
        const edit = pick<() => [string, unknown]>([
          () => ['add_clip', { assetId: pick(['ast_wide', 'ast_tall', 'ast_still', 'ast_music', 'ast_voice']), at: sec(20), from: sec(5), duration: 0.1 + sec(5), mode: pick(['place', 'append', 'insert', 'overwrite']) }],
          () => ['add_text', { text: 'x', at: sec(20), duration: 0.2 + sec(4) }],
          () => ['split_clip', { at: sec(20) }],
          () => ['split_clip', { at: sec(20), clipIds: [id] }],
          () => ['trim_clip', { clipId: id, start: sec(20), ripple }],
          () => ['trim_clip', { clipId: id, end: sec(20), ripple }],
          () => ['trim_clip', { clipId: id, start: sec(20), end: sec(20), ripple }],
          () => ['move_clips', { clipIds: [id], to: sec(20), mode: pick(['overwrite', 'insert', 'place']) }],
          () => ['move_clips', { clipIds: [id], by: sec(10) - 5, trackId: pick(e.seq.tracks).id, mode: pick(['overwrite', 'insert']) }],
          () => ['delete_clips', { clipIds: [id], ripple }],
          () => ['delete_ranges', { ranges: [{ start: sec(20), end: sec(20) }, { start: sec(20), end: sec(20) }], close: random() > 0.2 }],
          () => ['set_speed', { clipId: id, speed: 0.2 + sec(4), keep: pick(['content', 'duration']), ripple }],
          () => ['set_speed', { clipId: id, ramp: pick(['hero', 'bullet', 'jump', 'land']), reversed: random() > 0.5, ripple }],
          () => ['slip_clip', { clipId: id, by: sec(6) - 3 }],
          () => ['roll_edit', { clipId: id, by: sec(4) - 2 }],
          () => ['slide_clip', { clipId: id, by: sec(4) - 2 }],
          () => ['freeze_frame', { clipId: id, at: sec(20), seconds: 0.5 }],
          () => ['detach_audio', { clipId: id }],
          () => ['duplicate_clips', { clipIds: [id], mode: pick(['place', 'insert', 'overwrite']) }],
          () => ['close_gaps', { trackId: pick(e.seq.tracks).id }],
          () => ['replace_media', { clipIds: [id], assetId: pick(['ast_wide', 'ast_tall', 'ast_still']) }],
          () => ['add_effect', { clipIds: [id], type: 'glow' }],
          () => ['set_transition', { clipIds: [id], type: 'whip' }],
          () => ['nest_clips', { clipIds: [id] }],
          () => ['set_sequence', { fps: pick([24, 25, 29.97, 30, 60]) }],
        ])();
        const before = content(e.project);
        try {
          e.run(edit[0], edit[1]);
          done++;
        } catch (error) {
          if (!(error instanceof CommandError) || error.message.includes('damaged')) throw new Error(`seed ${seed} step ${step} ${JSON.stringify(edit)}: ${(error as Error).message}`);
          expect(content(e.project)).toBe(before);
          continue;
        }
        for (const clip of e.seq.tracks.flatMap((t) => t.clips)) {
          const asset = clip.assetId ? e.project.assets[clip.assetId] : undefined;
          if (asset?.duration && clip.kind !== 'image') {
            const label = `seed ${seed} step ${step} ${JSON.stringify(edit)} ${JSON.stringify({ in: clip.sourceIn, span: sourceSpan(clip, e.seq.fps), max: asset.duration })}`;
            expect(clip.sourceIn, label).toBeGreaterThanOrEqual(0);
            // Rounding to whole frames may reach past the media by a frame or so of source; that shows as a held last frame.
            const perFrame = Math.max(clip.speed, ...(clip.ramp ?? []).map((p) => p.speed)) / 24; // the slowest rate this test switches to
            expect(clip.sourceIn + sourceSpan(clip, e.seq.fps), label).toBeLessThanOrEqual(asset.duration + 0.02 + 2 * perFrame);
          }
        }
        snapshots.push(before);
      }
      expect(done).toBeGreaterThan(8);
      let state = { project: e.project, history: e.history };
      while (state.history.past.length) state = undo(state.project, state.history)!;
      expect(content(state.project)).toBe(start);
      while (state.history.future.length) state = redo(state.project, state.history)!;
      expect(content(state.project)).toBe(content(e.project));
    }
  });
});

describe('speech', () => {
  const words = (list: [string, number, number][]): Transcript => ({ assetId: 'ast_wide', language: 'en', provider: 'test', words: list.map(([text, start, end]) => ({ text, start, end })) });
  const talk = words([['So', 1, 1.2], ['um', 1.3, 1.6], ['this', 1.8, 2], ['works.', 2, 2.5], ['Really', 4.5, 4.9], ['well.', 4.9, 5.4]]);
  const make = () => {
    const e = new Editor({ transcripts: { ast_wide: talk } });
    e.run('add_clip', { assetId: 'ast_wide', to: 6 });
    return e;
  };

  it('removes dead air and fillers, and captions still line up with the voice', () => {
    const e = make();
    const r = e.run<{ pauses: number; fillers: number; removedSeconds: number }>('tighten_speech', { maxPause: 0.5, keep: 0.1 });
    expect(r.pauses).toBe(3);
    expect(r.fillers).toBe(1);
    e.run('add_captions', { preset: 'clean', emphasize: ['really'] });
    const captions = e.track('captions').clips;
    expect(captions.map((c) => c.name)).toEqual(['So this works.', 'Really well.']);
    // The word "Really" is spoken at 4.5 s in the source; it must light up on the frame where that is heard.
    const really = captions[1]!;
    const heard = mediaNeeds(e.project, e.seq, really.start + Math.round(really.caption!.words[0]!.start * 30))[0]!.time;
    expect(heard).toBeCloseTo(4.5, 1);
    expect(really.caption!.words[0]!.emphasis).toBe(true);
    expect(sequenceDuration(e.seq) / 30).toBeLessThan(3.2);
  });

  it('cuts by word number', () => {
    const e = make();
    e.run('cut_words', { words: [{ assetId: 'ast_wide', from: 4, to: 5 }] });
    e.run('add_captions', { preset: 'clean', maxWords: 8 });
    expect(e.track('captions').clips.map((c) => c.name).join(' ')).toBe('So um this works.');
  });

  it('finds the dead air in the sound of a recorder that was cut wherever another camera came', () => {
    const tidied = (cuts: number[]) => {
      const e = new Editor({ transcripts: { ast_voice: { ...talk, assetId: 'ast_voice' } } });
      e.run('add_clip', { assetId: 'ast_voice', to: 6 });
      for (const at of cuts) e.run('split_clip', { at });
      return [e.track('voice').clips.length, e.run<{ pauses: number }>('tighten_speech', { fillers: false, maxPause: 0.5, keep: 0.1 }).pauses, sequenceDuration(e.seq)];
    };
    expect(tidied([])).toEqual([1, 3, 87]);
    // One cut before the first word, one in the pause, and two in the silence after the last word.
    expect(tidied([0.5, 3, 5.6, 5.8])).toEqual([5, 3, 87]);
  });

  it('leaves a shot alone in which nobody speaks, also one of the same recording', () => {
    const e = make();
    e.run('split_clip', { at: 5.5 });
    expect(e.run<{ pauses: number }>('tighten_speech', { fillers: false, maxPause: 0.4, keep: 0 }).pauses).toBe(2);
    expect(e.track('main').clips.at(-1)).toMatchObject({ duration: 15 });
  });

  it('takes the silence at the end of a clip along with its last words, and says what it cut', () => {
    const e = make();
    e.run('split_clip', { at: 4.4 });
    const { words: count, cut } = e.run<{ words: number; cut: string[] }>('cut_words', { words: [{ assetId: 'ast_wide', from: 0, to: 3 }] });
    expect([count, cut]).toEqual([4, ['So um this works.']]);
    // Of the first clip nothing is left that would open the edit with silence.
    expect(e.track('main').clips).toHaveLength(1);
    expect(e.track('main').clips[0]!.sourceIn).toBeCloseTo(4.4, 1);
  });

  it('leaves the headline of a clip at its start, in one piece and as long as before', () => {
    const e = new Editor({ transcripts: { ast_wide: talk } });
    e.run('add_clip', { assetId: 'ast_wide', to: 20 });
    const { clipId } = e.run('add_text', { text: 'Why it works', at: 0, duration: 3, beat: 'hook' });
    const label = e.run('add_text', { text: 'A label', at: 3, duration: 4 }).clipId;
    const titles = () => Object.fromEntries(e.seq.tracks.flatMap((t) => t.clips.filter((c) => c.text)).map((c) => [c.id, [c.start, c.duration]]));
    e.run('delete_ranges', { ranges: [{ start: 1, end: 1.5 }] });
    expect(titles()[clipId]).toEqual([0, 90]);
    e.run('cut_words', { words: [{ assetId: 'ast_wide', from: 1, to: 3 }] });
    // What is left of the label came to the start as well, so the headline went over it.
    expect(titles()[clipId]).toEqual([0, 90]);
    expect(titles()[label]![0]).toBeLessThan(90);
    expect(Object.keys(titles())).toHaveLength(2);
    expect(checkSequence(e.seq, e.project)).toEqual([]);
    e.run('delete_ranges', { ranges: [{ start: 1, end: 60 }] });
    expect(titles()[clipId]).toEqual([0, 30]);
    e.run('delete_ranges', { ranges: [{ start: 0, end: 60 }] });
    expect(titles()).toEqual({});
  });

  it('cuts the title of an ad together with its shot', () => {
    const e = make();
    e.run('add_text', { text: 'Leaks?', at: 0, duration: 3, beat: 'hook' });
    e.project = { ...e.project, sequences: { [e.seq.id]: { ...e.seq, variant: { scriptId: 'x' } as never } } };
    e.run('delete_ranges', { ranges: [{ start: 0, end: 2 }] });
    expect(e.seq.tracks.flatMap((t) => t.clips.filter((c) => c.text)).map((c) => c.duration)).toEqual([30]);
  });

  it('fixes a misheard brand name everywhere without losing sync', () => {
    const e = make();
    e.run('add_captions', { preset: 'clean', maxWords: 8 });
    const before = e.track('captions').clips[0]!.caption!.words;
    e.run('replace_words', { find: 'this works', replace: 'Loomwell really works' });
    const after = e.track('captions').clips[0]!.caption!.words;
    expect(after.map((w) => w.text).join(' ')).toContain('Loomwell really works');
    expect(after[0]!.start).toBeCloseTo(before[0]!.start);
    expect(after[after.length - 1]!.end).toBeCloseTo(before[before.length - 1]!.end);
  });

  it('finds the words of a title as they read, calls it by the new ones, and names the titles there are when it finds none', () => {
    const e = make();
    const { clipId } = e.run('add_text', { text: '*20% off* until Sunday', at: 0 });
    e.run('add_captions', { preset: 'clean', maxWords: 8 });
    e.run('replace_words', { find: '20% off until sunday', replace: '*Free* engraving', titles: true });
    expect([e.clip(clipId).text!.text, e.clip(clipId).name]).toEqual(['*Free* engraving', 'Free engraving']);
    // Captions have no stars: their words are coloured one by one.
    e.run('replace_words', { find: 'this works', replace: '*this* really works' });
    expect(e.track('captions').clips[0]!.caption!.words.map((w) => w.text).join(' ')).toContain('this really works');
    const wrong = { find: '30% off', replace: 'x' };
    expect(() => e.run('replace_words', wrong)).toThrow(/^"30% off" does not appear in captions or titles\.$/);
    expect(() => e.run('replace_words', wrong, { actor: 'ai' })).toThrow(expect.objectContaining({ hint: 'The titles say: "*Free* engraving".' }));
  });
});

describe('studios', () => {
  it('writes a few words over a shot larger than a whole sentence', () => {
    const e = new Editor();
    const beat = (overlay: string) => ({ role: 'benefit', overlay, seconds: 3, assetId: 'ast_tall' });
    const { scriptId } = e.run<{ scriptId: string }>('add_script', { title: 'Steps', beats: [beat('One fill. *All day.*'), beat('*1.* Close the lid and forget about it'), { role: 'cta', overlay: 'Shop now', seconds: 1 }] });
    e.run('build_ads', { scriptIds: [scriptId] });
    const [few, sentence] = e.seq.tracks.flatMap((t) => t.clips.filter((c) => c.text && c.beat === 'benefit')).sort((a, b) => a.start - b.start).map((c) => c.text!.style.size);
    expect(few).toBeGreaterThanOrEqual(80);
    expect(sentence).toBeLessThan(few!);
  });

  it('builds one ad per hook and aspect, each opening differently, with voice, text, captions and music', () => {
    const e = new Editor({ transcripts: { ast_voice: { assetId: 'ast_voice', language: 'en', provider: 'test', words: [{ text: 'Stop', start: 0, end: 0.3 }, { text: 'scrolling.', start: 0.3, end: 1 }] } } });
    e.run('set_product', { name: 'Glow Serum', imageAssetIds: ['ast_still'] });
    e.run('set_ad_settings', { musicAssetId: 'ast_music', captionPreset: 'native' });
    const s = e.run<{ scriptId: string; beats: { id: string }[] }>('add_script', {
      title: 'PAS 20s', beats: [
        { role: 'hook', vo: 'Stop scrolling.', overlay: 'Dull skin?', seconds: 2, assetId: 'ast_tall' },
        { role: 'demo', overlay: 'Two drops', seconds: 14, assetId: 'ast_tall', visual: 'Drops on skin' },
        { role: 'proof', visual: 'A customer in her bathroom', seconds: 3 },
        { role: 'cta', overlay: 'Shop now', seconds: 1 },
      ],
    });
    e.run('set_beat', { scriptId: s.scriptId, beatId: s.beats[0]!.id, voAssetId: 'ast_voice' });
    const h = e.run<{ hooks: { id: string }[] }>('add_hooks', { hooks: [{ verbal: 'A', onScreen: 'First' }, { verbal: 'B', onScreen: 'Second' }] });
    e.run('set_hook', { hookId: h.hooks[0]!.id, voAssetId: 'ast_voice', assetId: 'ast_wide', sourceIn: 12 });
    const r = e.run<{ sequences: { sequenceId: string; name: string; shotsNeeded: number }[] }>('build_ads', { scriptIds: [s.scriptId], hookIds: h.hooks.map((x) => x.id), aspects: ['9:16', '1:1'] });
    expect(r.sequences).toHaveLength(4);
    expect(new Set(r.sequences.map((x) => x.name)).size).toBe(4);
    const [first, square, second] = r.sequences.map((x) => e.project.sequences[x.sequenceId]!);
    expect(first!.tracks.find((t) => t.role === 'main')!.clips[0]).toMatchObject({ assetId: 'ast_wide', sourceIn: 12 });
    expect(second!.tracks.find((t) => t.role === 'main')!.clips[0]).toMatchObject({ assetId: 'ast_tall' });
    expect([square!.width, square!.height]).toEqual([1080, 1080]);
    for (const x of r.sequences) {
      const seq = e.project.sequences[x.sequenceId]!;
      expect(checkSequence(seq, e.project)).toEqual([]);
      const main = seq.tracks.find((t) => t.role === 'main')!.clips;
      for (let i = 1; i < main.length; i++) expect(main[i]!.start).toBe(clipEnd(main[i - 1]!));
      expect(clipEnd(seq.tracks.find((t) => t.role === 'music')!.clips.at(-1)!)).toBe(clipEnd(main.at(-1)!));
      expect(seq.markers.some((m) => m.kind === 'todo')).toBe(true);
    }
    expect(r.sequences[0]!.shotsNeeded).toBe(1);
    expect(first!.tracks.find((t) => t.role === 'captions')!.clips.length).toBeGreaterThan(0);
    expect(e.project.ad.variants).toHaveLength(4);
  });

  it('gives a hook without a recording the time it takes to say it, and lets a hook change its pattern', () => {
    const e = new Editor();
    const { scriptId } = e.run<{ scriptId: string }>('add_script', { title: 'Short', beats: [{ role: 'hook', vo: 'Stop.', seconds: 1.5 }, { role: 'cta', vo: 'Get yours.', seconds: 2 }] });
    const { hooks } = e.run<{ hooks: { id: string }[] }>('add_hooks', { hooks: [{ verbal: 'Look.' }, { verbal: 'I threw out four creams the week I found out what they were really doing to my skin.' }] });
    const { sequences } = e.run<{ sequences: { sequenceId: string }[] }>('build_ads', { scriptIds: [scriptId], hookIds: hooks.map((h) => h.id), aspects: ['9:16'] });
    const opening = sequences.map(({ sequenceId }) => e.project.sequences[sequenceId]!.tracks.find((t) => t.role === 'main')!.clips[0]!.duration / 30);
    expect(opening[0]).toBeCloseTo(1.5, 1);
    // Nobody has spoken these lines yet, so the captions come from the script.
    const written = sequences.map(({ sequenceId }) => e.project.sequences[sequenceId]!.tracks.find((t) => t.role === 'captions')!.clips);
    expect(written[0]!.map((c) => c.name)).toEqual(['Look.', 'Get yours.']);
    expect(written[1]!.length).toBeGreaterThan(3);
    expect(checkSequence(e.project.sequences[sequences[1]!.sequenceId]!, e.project)).toEqual([]);
    expect(opening[1]).toBeGreaterThan(6);
    e.run('set_hook', { hookId: hooks[0]!.id, patternId: 'confession', verbal: 'I was wrong.' });
    expect(e.project.ad.hooks[0]).toMatchObject({ patternId: 'confession', verbal: 'I was wrong.' });
    expect(() => e.run('set_hook', { hookId: hooks[0]!.id, angleId: 'ang_none' })).toThrow(/No angle/);
  });

  it('turns a moment into a finished vertical clip that follows the speaker', () => {
    const e = new Editor({ transcripts: { ast_wide: { assetId: 'ast_wide', language: 'en', provider: 'test', words: Array.from({ length: 60 }, (_, i) => ({ text: i % 10 === 9 ? 'end.' : `w${i}`, start: 10 + i * 0.4 + (i > 30 ? 2 : 0), end: 10.35 + i * 0.4 + (i > 30 ? 2 : 0) })) } } });
    // The speaker sits left, then moves right half-way through.
    const samples = Array.from({ length: 120 }, (_, i) => [{ x: i * 0.5 < 25 ? 0.25 : 0.7, y: 0.4, w: 0.1, h: 0.2 }]);
    e.run('patch_asset', { assetId: 'ast_wide', fields: { faces: { interval: 0.5, samples } } });
    const c = e.run<{ candidates: { id: string }[] }>('add_candidates', { assetId: 'ast_wide', candidates: [{ start: 10, end: 36, title: 'The turn', headline: 'Nobody tells you this' }] });
    const r = e.run<{ sequences: { sequenceId: string }[] }>('build_clips', { candidateIds: [c.candidates[0]!.id] });
    const seq = e.project.sequences[r.sequences[0]!.sequenceId]!;
    expect([seq.width, seq.height]).toEqual([1080, 1920]);
    expect(checkSequence(seq, e.project)).toEqual([]);
    const main = seq.tracks.find((t) => t.role === 'main')!.clips;
    const xs = main.map((clip) => clip.transform.x);
    expect(xs[0]).toBeGreaterThan(0.5);
    const last = main.at(-1)!;
    const lastX = last.keyframes['transform.x']?.at(-1)?.v ?? last.transform.x;
    expect(lastX).toBeLessThan(-0.4);
    expect(seq.tracks.find((t) => t.role === 'captions')!.clips.length).toBeGreaterThan(5);
    expect(seq.tracks.find((t) => t.role === 'overlay')!.clips[0]!.text!.text).toBe('Nobody tells you this');
    expect(e.project.clip.candidates[0]).toMatchObject({ status: 'made', sequenceId: seq.id });
  });
});

describe('captions by hand', () => {
  const words = ['Hello', 'cut', 'room', 'friends.', 'It', 'really', 'works.'].map((text, i) => ({ text, start: 1 + i * 0.4, end: 1.35 + i * 0.4 }));
  const session = () => {
    const e = new Editor({ transcripts: { ast_voice: { assetId: 'ast_voice', language: 'en', provider: 'test', words } } });
    e.run('add_clip', { assetId: 'ast_voice', at: 0 });
    e.run('add_captions', { preset: 'clean', maxWords: 2 });
    return e;
  };
  const spoken = (e: Editor) => e.track('captions').clips.map((c) => c.caption!.words.map((w) => w.text).join(' '));

  it('joins captions without moving a word', () => {
    const e = session();
    const before = e.track('captions').clips.flatMap((c) => c.caption!.words.map((w) => c.start / 30 + w.start));
    const [first, second] = e.track('captions').clips;
    const end = clipEnd(second!);
    e.run('merge_captions', { clipIds: [second!.id, first!.id] });
    const joined = e.track('captions').clips[0]!;
    expect(joined.id).toBe(first!.id);
    expect(clipEnd(joined)).toBe(end);
    expect(joined.name).toBe('Hello cut room friends.');
    e.track('captions').clips.flatMap((c) => c.caption!.words.map((w) => c.start / 30 + w.start)).forEach((at, i) => expect(at).toBeCloseTo(before[i]!, 6));
    expect(checkSequence(e.seq, e.project)).toEqual([]);
  });

  it('refuses to join captions that have another one between them', () => {
    const e = session();
    const { clips } = e.track('captions');
    expect(() => e.run('merge_captions', { clipIds: [clips[0]!.id, clips.at(-1)!.id] })).toThrow(/another caption/);
  });

  it('corrects words everywhere, joins split names, and forgets a correction that is taken back', () => {
    const e = session();
    e.run('fix_words', { words: [{ assetId: 'ast_voice', index: 1, text: 'Cutroom' }, { assetId: 'ast_voice', index: 2, text: '' }] });
    expect(spoken(e).join(' ')).toBe('Hello Cutroom friends. It really works.');
    expect(checkSequence(e.seq, e.project)).toEqual([]);
    e.run('add_captions', { preset: 'clean', maxWords: 3 });
    expect(spoken(e).join(' ')).toBe('Hello Cutroom friends. It really works.');
    e.run('fix_words', { words: [{ assetId: 'ast_voice', index: 1, text: 'cut' }, { assetId: 'ast_voice', index: 2, text: 'room' }] });
    expect(e.project.fixes).toEqual({});
  });

  it('shows the spoken word when an animation that marks it is chosen', () => {
    const e = session();
    const style = () => e.track('captions').captionStyle!;
    e.run('set_caption_style', { preset: 'clean' });
    expect(style().activeColor).toBe(style().fill);
    e.run('set_caption_style', { style: { animation: 'highlight' } });
    expect(style().activeColor).toBe(style().accent);
    e.run('set_caption_style', { preset: 'clean' });
    e.run('set_caption_style', { style: { animation: 'box' } });
    // White letters on the lime box could not be read.
    expect(style().activeColor).toBe('#101010');
    e.run('set_caption_style', { style: { animation: 'pop', activeColor: '#ff0000' } });
    expect(style().activeColor).toBe('#ff0000');
    const { id } = e.track('captions').clips[0]!;
    e.run('set_caption_style', { preset: 'clean' });
    e.run('set_caption_style', { clipIds: [id], style: { animation: 'highlight' } });
    expect(e.clip(id).caption!.style).toEqual({ animation: 'highlight', activeColor: style().accent });
    e.run('set_caption_style', { clipIds: [id], style: { size: 80 } });
    expect(Object.keys(e.clip(id).caption!.style).sort()).toEqual(['activeColor', 'animation', 'size']);
  });

  it('takes the colour of picked-out words along until they have one of their own', () => {
    const e = session();
    const colors = () => (({ activeColor, activeBox, accent }) => ({ activeColor, activeBox, accent }))(e.track('captions').captionStyle!);
    e.run('set_caption_style', { preset: 'punch' });
    e.run('set_caption_style', { style: { activeColor: '#ff8a3d' } });
    expect(colors().accent).toBe('#ff8a3d');
    e.run('set_caption_style', { style: { animation: 'box' } });
    expect(colors()).toEqual({ activeColor: '#101010', activeBox: '#ff8a3d', accent: '#ff8a3d' });
    // Dark letters on dark green could not be read, and neither could dark green words in front of a picture.
    e.run('set_caption_style', { style: { activeBox: '#143226' } });
    expect(colors().activeColor).toBe('#ffffff');
    expect(contrast(colors().accent, '#000000')).toBeGreaterThan(3);
    e.run('set_caption_style', { style: { accent: '#ffffff' } });
    e.run('set_caption_style', { style: { activeBox: '#ff0000' } });
    expect(colors().accent).toBe('#ffffff');
  });

  it('lets one caption drop its own look, and takes a gradient away again', () => {
    const e = session();
    const { id } = e.track('captions').clips[0]!;
    const own = () => e.clip(id).caption!.style;
    e.run('set_caption_style', { clipIds: [id], style: { size: 99, fillTo: '#ff0000' } });
    expect(own()).toMatchObject({ size: 99, fillTo: '#ff0000' });
    e.run('set_caption_style', { clipIds: [id], style: { fillTo: null } });
    expect('fillTo' in own()).toBe(false);
    e.run('set_caption_style', { style: { fillTo: '#00ff00' } });
    e.run('set_caption_style', { clipIds: [id], style: { fillTo: null } });
    // The track has a gradient now, so this caption has to say that it does not.
    expect(own().fillTo).toBe(e.track('captions').captionStyle!.fill);
    e.run('set_caption_style', { clipIds: [id], reset: true });
    expect(own()).toEqual({});
    const title = e.run('add_text', { text: 'Hi', at: 0, style: { fillTo: '#0000ff' } });
    e.run('set_text', { clipIds: [title.clipId], style: { fillTo: null } });
    expect('fillTo' in e.clip(title.clipId).text!.style).toBe(false);
  });
});

describe('media that arrives later', () => {
  it('gives a spoken line all the time it needs, and everything else its reserved slot', () => {
    const e = new Editor();
    const line = e.run('add_placeholder', { kind: 'audio', at: 0, duration: 2, jobId: 'job_a', name: 'Line' });
    const shot = e.run('add_placeholder', { kind: 'video', at: 0, duration: 2, jobId: 'job_b', name: 'Shot' });
    e.run('resolve_job', { jobId: 'job_a', assetId: 'ast_voice' });
    e.run('resolve_job', { jobId: 'job_b', assetId: 'ast_wide' });
    expect(e.clip(line.clipId).duration).toBe(180);
    expect(e.clip(shot.clipId).duration).toBe(60);
  });

  it('stops a spoken line where the next one begins', () => {
    const e = new Editor();
    const line = e.run('add_placeholder', { kind: 'audio', at: 0, duration: 2, jobId: 'job_a', name: 'Line' });
    e.run('add_clip', { assetId: 'ast_voice', at: 4 });
    e.run('resolve_job', { jobId: 'job_a', assetId: 'ast_voice' });
    expect(e.clip(line.clipId).duration).toBe(120);
    expect(checkSequence(e.seq, e.project)).toEqual([]);
  });
});

describe('a file whose making was called off', () => {
  it('goes, unless something came of it or a clip waits for it', () => {
    const e = new Editor();
    const add = (id: string, fields: object) => e.run('add_assets', { assets: [makeAsset({ id, kind: 'video', name: id, status: 'error', ...fields })] });
    add('ast_nothing', {});
    add('ast_arrived', { duration: 4, width: 640, height: 360 });
    add('ast_wanted', { status: 'ready', duration: 4 });
    e.run('add_clip', { assetId: 'ast_wanted' });
    e.run('patch_asset', { assetId: 'ast_wanted', fields: { status: 'error', duration: 0 } });
    expect(['ast_nothing', 'ast_arrived', 'ast_wanted', 'ast_unknown'].map((assetId) => e.run<{ dropped: boolean }>('drop_unmade_asset', { assetId }).dropped)).toEqual([true, false, false, false]);
    expect(['ast_nothing', 'ast_arrived', 'ast_wanted'].filter((id) => e.project.assets[id])).toEqual(['ast_arrived', 'ast_wanted']);
  });
});

describe('media made for a hook or a beat', () => {
  it('goes where it was asked for, and a failure stays visible on its card', () => {
    const e = new Editor();
    const { hooks } = e.run<{ hooks: { id: string }[] }>('add_hooks', { hooks: [{ verbal: 'Stop scrolling' }, { verbal: 'Second' }] });
    const { scriptId } = e.run<{ scriptId: string }>('add_script', { title: 'S', structureId: 'custom', beats: [{ role: 'demo', vo: 'Line', seconds: 3 }] });
    const beat = e.project.ad.scripts[0]!.beats[0]!;
    e.run('set_hook', { hookId: hooks[0]!.id, jobId: 'job_a', sourceIn: 4 });
    e.run('set_hook', { hookId: hooks[1]!.id, jobId: 'job_b' });
    e.run('set_beat', { scriptId, beatId: beat.id, jobId: 'job_c' });
    e.run('resolve_job', { jobId: 'job_a', assetId: 'ast_wide' });
    e.run('resolve_job', { jobId: 'job_b', assetId: null });
    e.run('resolve_job', { jobId: 'job_c', assetId: 'ast_voice' });
    expect(e.project.ad.hooks[0]).toMatchObject({ assetId: 'ast_wide', sourceIn: 0, jobId: null });
    expect(e.project.ad.hooks[1]).toMatchObject({ assetId: null, jobId: 'job_b' });
    expect(e.project.ad.scripts[0]!.beats[0]).toMatchObject({ assetId: null, voAssetId: 'ast_voice', jobId: null });
  });

  it('takes the voice of a presenter along with the picture, because only that one fits the lips', () => {
    const e = new Editor();
    const ai = (capability: string) => ({ provider: 'heygen', model: 'heygen/avatar-6', capability, prompt: '' });
    for (const [id, capability] of [['ast_anna', 'avatar'], ['ast_steam', 'text-to-video']] as const) e.run('add_assets', { assets: [makeAsset({ id, name: `${id}.mp4`, kind: 'video', duration: 3.4, width: 1080, height: 1920, fps: 30, hasAudio: true, ai: ai(capability) })] });
    const { scriptId } = e.run<{ scriptId: string }>('add_script', { title: 'S', structureId: 'custom', beats: [{ role: 'hook', vo: 'It never sticks.', seconds: 9 }, { role: 'demo', vo: 'Look at this.', seconds: 3 }] });
    const [first, second] = e.project.ad.scripts[0]!.beats;
    // The voice they were given to speak with was a part of a longer recording.
    e.run('set_beat', { scriptId, beatId: first!.id, voAssetId: 'ast_voice', voPart: { assetId: 'ast_voice', start: 1, end: 3 }, jobId: 'job_a' });
    e.run('set_beat', { scriptId, beatId: second!.id, voAssetId: 'ast_voice', jobId: 'job_b' });
    e.run('resolve_job', { jobId: 'job_a', assetId: 'ast_anna' });
    e.run('resolve_job', { jobId: 'job_b', assetId: 'ast_steam' });
    expect(e.project.ad.scripts[0]!.beats).toMatchObject([{ assetId: 'ast_anna', voAssetId: 'ast_anna', voPart: null }, { assetId: 'ast_steam', voAssetId: 'ast_voice' }]);

    // In the ad the film runs at its own speed for as long as it is, although the beat was planned longer.
    e.run('build_ads', { scriptIds: [scriptId], hookIds: [], aspects: ['9:16'] });
    const shot = Object.values(e.project.sequences).flatMap((s) => s.tracks).flatMap((t) => t.clips).filter((c) => c.assetId === 'ast_anna');
    expect(shot).toMatchObject([{ duration: 102, speed: 1, audio: { muted: false } }]);
  });

  it('does not take a voice for words that were changed in the meantime', () => {
    const e = new Editor();
    const { scriptId } = e.run<{ scriptId: string }>('add_script', { title: 'S', structureId: 'custom', beats: [{ role: 'hook', vo: 'It never sticks.', seconds: 3 }] });
    const beatId = e.project.ad.scripts[0]!.beats[0]!.id;
    const beat = () => e.project.ad.scripts[0]!.beats[0]!;
    const set = (fields: object) => e.run('set_beat', { scriptId, beatId, ...fields });
    set({ jobId: 'job_a' });
    set({ vo: 'Nothing sticks.' });
    e.run('resolve_job', { jobId: 'job_a', assetId: 'ast_voice' });
    expect(beat()).toMatchObject({ voAssetId: null, jobId: null });
    expect(beat()).not.toHaveProperty('rewritten');
    // A picture fits the new words as well, and the next voice says them.
    set({ jobId: 'job_b' });
    set({ vo: 'Not even eggs.' });
    e.run('resolve_job', { jobId: 'job_b', assetId: 'ast_still' });
    set({ vo: 'Not even an egg.', jobId: 'job_c' });
    e.run('resolve_job', { jobId: 'job_c', assetId: 'ast_voice' });
    expect(beat()).toMatchObject({ assetId: 'ast_still', voAssetId: 'ast_voice', jobId: null });
  });
});

describe('only part of a video', () => {
  it('brings in the sound without the picture, or the picture without the sound', () => {
    const e = new Editor();
    const sound = e.run('add_clip', { assetId: 'ast_wide', from: 2, to: 5, part: 'sound' });
    expect(e.track('voice').clips[0]).toMatchObject({ id: sound.clipId, kind: 'audio', sourceIn: 2 });
    const picture = e.run('add_clip', { assetId: 'ast_wide', from: 2, to: 5, part: 'picture' });
    expect(e.track('main').clips[0]).toMatchObject({ id: picture.clipId, kind: 'video', audio: { muted: true } });
    expect(() => e.run('add_clip', { assetId: 'ast_still', part: 'sound' })).toThrow(/no sound/);
  });
});

describe('studio housekeeping', () => {
  it('does not put moving between steps into the undo history', () => {
    const e = new Editor();
    e.run('set_clip_settings', { step: 'style' });
    e.run('set_ad_settings', { step: 'hooks' });
    expect(e.history.past).toHaveLength(0);
    expect(e.project.clip.step).toBe('style');
    e.run('set_clip_settings', { step: 'review', recipe: { punchIns: false } });
    expect(e.history.past).toHaveLength(1);
  });

  it('plays the teaser first, then the moment from its beginning', () => {
    const e = new Editor();
    const c = e.run<{ candidates: { id: string }[] }>('add_candidates', { assetId: 'ast_wide', candidates: [{ start: 10, end: 20, title: 'Turn', warnings: ['Names a competitor'], opening: { start: 17, end: 19 } }] });
    e.run('set_candidate', { candidateId: c.candidates[0]!.id, hookLine: 'Nobody tells you', score: 90 });
    expect(e.project.clip.candidates[0]).toMatchObject({ warnings: ['Names a competitor'], hookLine: 'Nobody tells you', score: 90 });
    e.run('set_clip_settings', { recipe: { punchIns: false } });
    e.run('build_clips', { candidateIds: [c.candidates[0]!.id] });
    const [teaser, moment] = e.track('main').clips;
    expect(teaser!.sourceIn).toBeCloseTo(16.96, 2);
    expect(moment!.sourceIn).toBeCloseTo(9.94, 2);
    expect(moment!.start).toBe(clipEnd(teaser!));
    expect(checkSequence(e.seq, e.project)).toEqual([]);
  });

  it('smooths the jumps that pauses leave behind, where no zoom covers them', () => {
    const e = new Editor();
    e.project = { ...e.project, assets: { ...e.project.assets, ast_wide: { ...e.project.assets.ast_wide!, silences: [[13, 15]] } } };
    const { candidates } = e.run<{ candidates: { id: string }[] }>('add_candidates', { assetId: 'ast_wide', candidates: [{ start: 10, end: 20, title: 'Turn' }] });
    const cuts = (recipe: object) => {
      e.run('set_clip_settings', { recipe: { smoothJumps: true, ...recipe } });
      e.run('build_clips', { candidateIds: [candidates[0]!.id] });
      return e.track('main').clips.map((c) => c.transitionIn?.type ?? c.motionLoop?.id ?? null);
    };
    expect(cuts({ punchIns: false })).toEqual([null, 'smooth']);
    expect(cuts({ punchIns: true })).toEqual([null, 'punch-in']);
    expect(cuts({ punchIns: false, smoothJumps: false })).toEqual([null, null]);
  });

  it('plays a clip at the pace of the recipe, with its captions on their words', () => {
    const words = 'We tried it for a month and nobody wanted to go back to the old way.'.split(' ').map((text, i) => ({ text, start: 10 + i * 0.5, end: 10.4 + i * 0.5 }));
    const e = new Editor({ transcripts: { ast_wide: { assetId: 'ast_wide', language: 'en', provider: 'test', words } } });
    const { candidates } = e.run<{ candidates: { id: string }[] }>('add_candidates', { assetId: 'ast_wide', candidates: [{ start: 10, end: 17.4, title: 'Month', headline: 'One month in' }] });
    const build = (pace: number) => {
      e.run('set_clip_settings', { recipe: { pace, captions: true, removeSilences: false } });
      return e.run<{ sequences: { seconds: number }[] }>('build_clips', { candidateIds: [candidates[0]!.id] }).sequences[0]!.seconds;
    };
    const usual = build(1);
    expect(build(1.25)).toBeCloseTo(usual / 1.25, 1);
    expect(e.track('main').clips.every((c) => c.speed === 1.25 && c.preservePitch)).toBe(true);
    const [shot] = e.track('main').clips;
    const page = e.track('captions').clips.find((c) => c.caption!.words.some((w) => w.text === 'nobody'))!;
    const nobody = page.caption!.words.find((w) => w.text === 'nobody')!;
    expect(page.start / 30 + nobody.start).toBeCloseTo((13.5 - shot!.sourceIn) / 1.25, 1);
  });

  it('keeps the text of a post per platform', () => {
    const e = new Editor();
    e.run('set_sequence', { posts: { tiktok: { text: 'one' }, youtube: { title: 'T', text: 'two' } } });
    e.run('set_sequence', { posts: { tiktok: { text: 'three' } } });
    expect(e.seq.posts).toEqual({ tiktok: { title: '', text: 'three' }, youtube: { title: 'T', text: 'two' } });
  });
});

describe('describing what changed', () => {
  it('names only the lines that are different, under their track, and what is gone', () => {
    const e = new Editor();
    const ids = [0, 4, 8, 12, 16, 20].map((at) => e.run('add_clip', { assetId: 'ast_wide', from: 0, to: 4, at }).clipId);
    const { clipId: title } = e.run('add_text', { text: 'Hello', at: 1, duration: 2 });
    const before = describeSequence(e.project, e.seq);
    expect(describeChanges(before, before)).toBe('');

    e.run('set_clip', { clipIds: [ids[2]!], scale: 1.5 });
    e.run('delete_clips', { clipIds: [title] });
    const changes = describeChanges(before, describeSequence(e.project, e.seq))!;
    expect(changes).toContain(`${ids[2]} [8-12] video`);
    expect(changes).toContain('scale 1.5');
    expect(changes).toContain('"Main"');
    expect(changes).toContain(`Gone: ${title}`);
    for (const id of [0, 1, 3, 4, 5]) expect(changes).not.toContain(ids[id]);
  });

  it('gives up when nearly everything moved, because the whole list is as short', () => {
    const e = new Editor();
    for (let at = 0; at < 80; at += 4) e.run('add_clip', { assetId: 'ast_wide', from: 0, to: 4, at });
    const before = describeSequence(e.project, e.seq);
    e.run('delete_ranges', { ranges: [{ start: 0, end: 1 }] });
    expect(describeChanges(before, describeSequence(e.project, e.seq))).toBeNull();
  });
});

describe('describing one clip', () => {
  it('lists only what was changed, in seconds and in the names the commands take', () => {
    const e = new Editor();
    const { clipId } = e.run('add_clip', { assetId: 'ast_wide', from: 2, to: 6, at: 1 });
    expect(describeClip(e.clip(clipId), 30)).toEqual({ id: clipId, kind: 'video', name: 'wide.mp4', start: 1, end: 5, assetId: 'ast_wide', from: 2, to: 6 });
    e.run('set_clip', { clipIds: [clipId], x: 0.25, scale: 1.2, crop: { left: 0.1 } });
    e.run('set_audio', { clipIds: [clipId], volume: -6, fadeIn: 0.5 });
    e.run('set_motion', { clipIds: [clipId], loop: { id: 'push-in' } });
    e.run('set_keyframes', { clipId, path: 'opacity', keys: [{ t: 0, v: 0 }, { t: 0.5, v: 1 }] });
    expect(describeClip(e.clip(clipId), 30)).toMatchObject({
      x: 0.25, scale: 1.2, crop: { left: 0.1 }, audio: { volume: -6, fadeIn: 0.5 }, loop: { id: 'push-in' },
      keyframes: { opacity: [{ t: 0, v: 0, ease: 'inOut' }, { t: 0.5, v: 1, ease: 'inOut' }] },
    });
  });
});
