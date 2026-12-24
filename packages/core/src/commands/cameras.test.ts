import { describe, expect, it } from 'vitest';
import { describeSequence } from '../describe';
import { partOf, pieceShown } from '../pieces';
import { coverOverflow } from '../reframe';
import { ranWith, sameMoment } from '../together';
import { sourceTimeAt } from '../timeline';
import type { Clip, FaceBox, FaceTrack, Transcript } from '../types';
import { undo } from '../history';
import { Editor } from './testing';

/**
 * Two cameras and two microphones of one talk. On the clock of the talk, "left" begins at 10, "right" at 14.02, "anna" at 3.0137 and
 * "ben" at 40.
 */
const BEGAN = { left: 10, right: 14.02, anna: 3.0137, ben: 40 };
function film(transcripts: Record<string, Transcript> = {}) {
  const e = new Editor({ transcripts });
  const file = (id: keyof typeof BEGAN, kind: 'video' | 'audio', duration: number) => ({ ...e.project.assets[kind === 'video' ? 'ast_wide' : 'ast_voice']!, id, name: `${id}.${kind === 'video' ? 'mp4' : 'wav'}`, duration });
  e.project = { ...e.project, assets: { ...e.project.assets, left: file('left', 'video', 60), right: file('right', 'video', 60), anna: file('anna', 'audio', 90), ben: file('ben', 'audio', 20) } };
  return e;
}
type Name = keyof typeof BEGAN;
const offset = (from: Name, to: Name): number => BEGAN[to] - BEGAN[from];
/** The moment of the talk that a clip lets see or hear at a frame. */
const moment = (e: Editor, clip: Clip, frame: number): number => BEGAN[clip.assetId as Name] + sourceTimeAt(clip, frame - clip.start, e.seq.fps);
const clipsOf = (e: Editor, assetId: string): Clip[] => e.seq.tracks.flatMap((t) => t.clips).filter((c) => c.assetId === assetId);

describe('line_up', () => {
  it('lays a separate sound under every piece of the picture, and links them', () => {
    const e = film();
    const first = e.run('add_clip', { assetId: 'left', from: 5, to: 9 }).clipId;
    e.run('add_clip', { assetId: 'left', from: 30, to: 34 });
    e.run('set_audio', { clipIds: [e.run('add_clip', { assetId: 'anna', at: 50, from: 20, to: 25 }).clipId], volume: -3 });
    const mic = clipsOf(e, 'anna')[0]!.id;
    e.run('line_up', { clipId: first, others: [{ clipId: mic, offset: offset('left', 'anna') }] });
    const [pictures, sounds] = [clipsOf(e, 'left'), clipsOf(e, 'anna')];
    expect(sounds.map((c) => [c.start, c.duration])).toEqual([[0, 120], [120, 120]]);
    for (const i of [0, 1]) {
      expect(moment(e, sounds[i]!, sounds[i]!.start + 7)).toBeCloseTo(moment(e, pictures[i]!, pictures[i]!.start + 7), 6);
      expect(sounds[i]!.linkId).toBe(pictures[i]!.linkId);
      expect(sounds[i]!.audio.volume).toBe(-3);
    }
    expect(pictures[0]!.linkId).not.toBe(pictures[1]!.linkId);
    expect(e.lastNotes).toEqual(['"anna.wav" is lined up with "left.mp4" and linked to it.']);
    const back = undo(e.project, e.history)!.project;
    expect(back.sequences[back.activeSequenceId]!.tracks.flatMap((t) => t.clips).filter((c) => c.assetId === 'anna').map((c) => c.start)).toEqual([1500]);
    expect(back.together ?? []).toEqual([]);
  });

  it('leaves out what a sound did not record', () => {
    const e = film();
    const picture = e.run('add_clip', { assetId: 'left', from: 20, to: 55 }).clipId;
    const mic = e.run('add_clip', { assetId: 'ben', at: 60 }).clipId;
    e.run('line_up', { clipId: picture, others: [{ clipId: mic, offset: offset('left', 'ben') }] });
    // The picture shows 30 to 65, the microphone ran from 40 to 60.
    const [sound] = clipsOf(e, 'ben');
    expect([sound!.start, sound!.duration, sound!.sourceIn]).toEqual([300, 600, 0]);
  });

  it('moves a second camera as a whole, onto a track above, and a frame begins with a picture', () => {
    const e = film();
    const left = e.run('add_clip', { assetId: 'left', from: 10 }).clipId;
    const right = e.run('add_clip', { assetId: 'right' }).clipId;
    e.run('line_up', { clipId: left, others: [{ clipId: right, offset: offset('left', 'right') }] });
    const moved = e.clip(right);
    // It begins at 14.02 and the first camera is at 20 where the timeline begins, so 5.98 seconds of it lie before that.
    expect(moved.start).toBe(0);
    expect(moved.duration).toBeGreaterThanOrEqual(1800 - 180);
    expect(moved.sourceIn * 30).toBeCloseTo(179, 6);
    expect(Math.abs(moment(e, moved, 300) - moment(e, e.clip(left), 300))).toBeLessThan(1 / 60);
    expect(e.seq.tracks.findIndex((t) => t.clips.includes(moved))).toBeGreaterThan(e.seq.tracks.findIndex((t) => t.role === 'main'));
    expect(e.track('main').clips.map((c) => c.id)).toEqual([left]);
  });

  it('plays a clock that runs faster at its own pace once that can be noticed', () => {
    const e = film();
    const left = e.run('add_clip', { assetId: 'left' }).clipId;
    const mic = e.run('add_clip', { assetId: 'anna', at: 0, role: 'voice' }).clipId;
    const pace = 1.001;
    e.run('line_up', { clipId: left, others: [{ clipId: mic, offset: -7, pace }] });
    const sound = e.clip(mic);
    for (const frame of [0, 900, 1799]) expect(-7 + pace * sourceTimeAt(sound, frame, 30)).toBeCloseTo(sourceTimeAt(e.clip(left), frame, 30), 3);
    expect(sound.preservePitch).toBe(false);
  });

  it('takes the pieces of a sound that was cut before as one recording', () => {
    const e = film();
    const left = e.run('add_clip', { assetId: 'left', to: 20 }).clipId;
    const mic = e.run('add_clip', { assetId: 'anna', at: 30, from: 0, to: 40 }).clipId;
    e.run('split_clip', { clipIds: [mic], at: 50 });
    const others = clipsOf(e, 'anna').map((c) => ({ clipId: c.id, offset: offset('left', 'anna') }));
    expect(others).toHaveLength(2);
    e.run('line_up', { clipId: left, others });
    expect(clipsOf(e, 'anna').map((c) => [c.start, c.duration])).toEqual([[0, 600]]);
  });

  it('takes the sound of a camera along that lies on a track of its own', () => {
    const e = film();
    const left = e.run('add_clip', { assetId: 'left' }).clipId;
    const right = e.run('add_clip', { assetId: 'right' }).clipId;
    e.run('detach_audio', { clipId: right });
    e.run('line_up', { clipId: left, others: [{ clipId: right, offset: offset('left', 'right') }] });
    const [picture, sound] = [clipsOf(e, 'right').find((c) => c.kind === 'video')!, clipsOf(e, 'right').find((c) => c.kind === 'audio')!];
    expect(Math.abs(moment(e, picture, 400) - moment(e, e.clip(left), 400))).toBeLessThan(1 / 60);
    expect(moment(e, sound, 400)).toBeCloseTo(moment(e, e.clip(left), 400), 6);
  });

  it('keeps in step on a main track without gaps, also when a sound happens to lie where it belongs', () => {
    for (const at of [0, 2]) {
      const e = film();
      e.run('add_clip', { assetId: 'ast_wide', to: 2 });
      const right = e.run('add_clip', { assetId: 'right', to: 30 }).clipId;
      const left = e.run('add_clip', { assetId: 'left' }).clipId;
      const anna = e.run('add_clip', { assetId: 'anna', at, role: 'voice' }).clipId;
      e.run('keep_closed_up', { on: true });
      e.run('line_up', { clipId: left, others: [{ clipId: right, offset: offset('left', 'right') }, { clipId: anna, offset: offset('left', 'anna') }] });
      expect(e.track('main').clips.map((c) => [c.assetId, c.start])).toEqual([['ast_wide', 0], ['left', 60]]);
      for (const id of ['right', 'anna']) expect(Math.abs(moment(e, clipsOf(e, id)[0]!, 400) - moment(e, e.clip(left), 400))).toBeLessThan(1 / 60);
    }
  });

  it('says so when a recording belongs before the beginning', () => {
    const e = film();
    const left = e.run('add_clip', { assetId: 'left', from: 50 }).clipId;
    const right = e.run('add_clip', { assetId: 'right', to: 10 }).clipId;
    expect(() => e.run('line_up', { clipId: left, others: [{ clipId: right, offset: offset('left', 'right') }] })).toThrow('before the beginning');
  });

  it('leaves a recording of another time where it is', () => {
    const e = film();
    const left = e.run('add_clip', { assetId: 'left', to: 5 }).clipId;
    const ben = e.run('add_clip', { assetId: 'ben', at: 20 }).clipId;
    e.run('line_up', { clipId: left, others: [{ clipId: ben, offset: 30 }] });
    expect(e.clip(ben).start).toBe(600);
    expect(e.lastNotes[0]).toContain('ran at another time');
  });

  it('remembers what ran together, also when two groups turn out to be one', () => {
    const e = film();
    const [left, right, anna, ben] = (['left', 'right', 'anna', 'ben'] as const).map((assetId) => e.run('add_clip', { assetId, mode: 'append', role: assetId === 'left' || assetId === 'right' ? 'main' : 'voice' }).clipId);
    e.run('line_up', { clipId: left!, others: [{ clipId: anna!, offset: offset('left', 'anna') }] });
    e.run('line_up', { clipId: right!, others: [{ clipId: ben!, offset: offset('right', 'ben') }] });
    expect(e.project.together).toHaveLength(2);
    e.run('line_up', { clipId: clipsOf(e, 'left')[0]!.id, others: [{ clipId: clipsOf(e, 'right')[0]!.id, offset: offset('left', 'right') }] });
    expect(e.project.together).toHaveLength(1);
    const event = ranWith(e.project, 'ben');
    const of = (id: string) => event.find((r) => r.assetId === id)!;
    expect(sameMoment(of('ben'), of('anna'), 5)).toBeCloseTo(45 - BEGAN.anna, 6);
  });
});

/** Shots of 4 seconds that change between the cameras, heard by both microphones. */
function cut(e: Editor) {
  const recordings = Object.entries(BEGAN).map(([assetId, at]) => ({ assetId, at, pace: 1 }));
  const shots = Array.from({ length: 6 }, (_, i) => ({ assetId: i % 2 ? 'right' : 'left', start: 30 + 4 * i, end: 34 + 4 * i }));
  return e.run<{ sequenceId: string; shots: number; seconds: number }>('cut_cameras', { recordings, shots, sounds: ['anna', 'ben'] });
}

describe('cut_cameras', () => {
  it('shows and lets hear the same moment everywhere', () => {
    const e = film();
    const done = cut(e);
    expect(done).toMatchObject({ sequenceId: e.seq.id, shots: 6, seconds: 24 });
    expect([e.seq.width, e.seq.height, e.seq.fps]).toEqual([1920, 1080, 30]);
    for (const track of e.seq.tracks) {
      for (const clip of track.clips) expect(Math.abs(moment(e, clip, clip.start + 3) - (30 + (clip.start + 3.5) / 30))).toBeLessThan(track.kind === 'video' ? 0.51 / 30 : 1e-6);
    }
    expect(e.track('main').clips.map((c) => c.assetId)).toEqual(['left', 'right', 'left', 'right', 'left', 'right']);
    expect(e.track('main').clips.every((c) => c.audio.muted)).toBe(true);
  });

  it('gives every microphone a track, and links each shot with its sounds', () => {
    const e = film();
    cut(e);
    const voices = e.seq.tracks.filter((t) => t.role === 'voice');
    expect(voices.map((t) => t.name)).toEqual(['anna', 'ben']);
    // The second microphone was switched on 10 seconds into it.
    expect(voices.map((t) => t.clips.length)).toEqual([6, 4]);
    expect(voices[1]!.clips[0]!.start).toBe(300);
    for (const track of voices) for (const clip of track.clips) expect(e.track('main').clips.find((c) => c.linkId === clip.linkId)!.start).toBeLessThanOrEqual(clip.start);
  });
});

describe('whom a camera shows', () => {
  /** On the clock of the talk, "Speaker 2" is heard from 30 to 40 and "Speaker 1" from 40 to 60, both by one microphone. */
  const words = Array.from({ length: 60 }, (_, i) => ({ text: `w${i}`, start: 30 - BEGAN.anna + i / 2, end: 30.4 - BEGAN.anna + i / 2, speaker: i < 20 ? 'Speaker 2' : 'Speaker 1' }));
  function talk(shows: boolean) {
    const e = film({ anna: { assetId: 'anna', language: 'en', provider: 'test', words } });
    const whom: Record<string, string[]> = { left: ['Speaker 1'], right: ['Speaker 2'] };
    const recordings = (['left', 'right', 'anna'] as const).map((assetId) => ({ assetId, at: BEGAN[assetId], ...(shows && whom[assetId] ? { shows: whom[assetId] } : {}) }));
    e.run('cut_cameras', { recordings, shots: Array.from({ length: 6 }, (_, i) => ({ assetId: i % 2 ? 'right' : 'left', start: 30 + 4 * i, end: 34 + 4 * i })), sounds: ['anna'] });
    return e;
  }
  const kept = (e: Editor) => Object.fromEntries(e.project.together![0]!.recordings.map((r) => [r.assetId, r.shows]));

  it('is kept, and follows the names that the voices get later', () => {
    const e = talk(true);
    expect(kept(e)).toEqual({ left: ['Speaker 1'], right: ['Speaker 2'], anna: undefined });
    e.run('name_speaker', { speaker: 'Speaker 1', name: 'Tom' });
    e.run('name_speaker', { speaker: 'Speaker 2', name: 'Ruth', assetId: 'anna' });
    e.run('name_speaker', { speaker: 'Ruth', name: 'Ruth Adler' });
    expect(kept(e)).toEqual({ left: ['Tom'], right: ['Ruth Adler'], anna: undefined });
    // The same number in a recording of something else is somebody else.
    const other = talk(true);
    other.run('name_speaker', { speaker: 'Speaker 1', name: 'Ana', assetId: 'ast_wide' }, { transcripts: { ast_wide: { assetId: 'ast_wide', language: 'en', provider: 'test', words } } });
    expect(kept(other).left).toEqual(['Speaker 1']);
  });

  it('is not lost when two groups of recordings turn out to be one', () => {
    const e = film();
    const from = (picture: 'left' | 'right', sound: 'anna' | 'ben', start: number, shows?: string[]) => e.run('cut_cameras', {
      recordings: [{ assetId: sound, at: BEGAN[sound] }, { assetId: picture, at: BEGAN[picture], ...(shows ? { shows } : {}) }], shots: [{ assetId: picture, start, end: start + 4 }], sounds: [sound],
    });
    from('left', 'anna', 20, ['Tom']);
    from('right', 'ben', 41, ['Ruth']);
    from('right', 'anna', 20);
    expect(e.project.together).toHaveLength(1);
    expect(kept(e)).toEqual({ left: ['Tom'], right: ['Ruth'], anna: undefined, ben: undefined });
  });

  it('decides on whose picture a name label comes', () => {
    const labels = (shows: boolean) => {
      const e = talk(shows);
      e.run('name_speaker', { speaker: 'Speaker 1', name: 'Tom' });
      e.run('name_speaker', { speaker: 'Speaker 2', name: 'Ruth' });
      return Object.fromEntries(e.run<{ labels: { speaker: string; start: number }[] }>('add_name_labels', {}).labels.map((l) => [l.speaker, Math.round(l.start * 10) / 10]));
    };
    // She speaks first, while his camera is on.
    expect(labels(false)).toEqual({ Ruth: 0.4, Tom: 10.4 });
    expect(labels(true)).toEqual({ Ruth: 4.2, Tom: 10.4 });
  });
});

describe('show_camera', () => {
  it('is offered by the description of the timeline, which says what ran together', () => {
    const e = film();
    e.run('add_clip', { assetId: 'left' });
    expect(describeSequence(e.project, e.seq)).not.toContain('together');
    cut(e);
    expect(describeSequence(e.project, e.seq)).toContain('recorded together: left "left.mp4" video, right "right.mp4" video, anna "anna.wav" audio, ben "ben.wav" audio');
  });

  it('changes a whole shot and nothing else', () => {
    const e = film();
    cut(e);
    const before = e.seq;
    const shot = e.track('main').clips[2]!;
    e.run('show_camera', { assetId: 'right', clipIds: [shot.id] });
    const now = e.clip(shot.id);
    expect([now.assetId, now.name, now.start, now.duration, now.audio.muted]).toEqual(['right', 'right.mp4', shot.start, shot.duration, true]);
    expect(Math.abs(moment(e, now, 250) - moment(e, shot, 250))).toBeLessThan(1 / 30);
    expect(e.seq.tracks.filter((t) => t.kind === 'audio')).toEqual(before.tracks.filter((t) => t.kind === 'audio'));
  });

  it('cuts nothing where the camera is on screen already', () => {
    const e = film();
    cut(e);
    expect(e.run('show_camera', { assetId: 'left', from: 1, to: 3 })).toEqual({ clipIds: [] });
    expect(e.track('main').clips).toHaveLength(6);
    expect(e.lastNotes[0]).toContain('already');
  });

  it('changes a stretch, and the sound is cut along so that both stay in step', () => {
    const e = film();
    cut(e);
    e.run('show_camera', { assetId: 'right', from: 1, to: 3 });
    expect(e.track('main').clips.slice(0, 4).map((c) => [c.assetId, c.start, c.duration])).toEqual([['left', 0, 30], ['right', 30, 60], ['left', 90, 30], ['right', 120, 120]]);
    for (const clip of e.track('main').clips.slice(0, 3)) expect(e.track('voice').clips.find((c) => c.linkId === clip.linkId)).toMatchObject({ start: clip.start, duration: clip.duration });
    e.project = undo(e.project, e.history)!.project;
    expect(e.track('main').clips).toHaveLength(6);
  });

  it('leaves nothing of the other picture that would only flash up', () => {
    const e = film();
    cut(e);
    e.run('show_camera', { assetId: 'right', from: 0.2, to: 3.7 });
    expect(e.track('main').clips.map((c) => [c.assetId, c.start])).toEqual([['right', 0], ['right', 120], ['left', 240], ['right', 360], ['left', 480], ['right', 600]]);
  });

  it('leaves titles in their place on a main track without gaps', () => {
    const e = film();
    cut(e);
    const title = e.run('add_text', { text: 'Anna', at: 5, duration: 2 }).clipId;
    e.run('keep_closed_up', { on: true });
    e.run('show_camera', { assetId: 'left', from: 4.5, to: 7.5 });
    expect(e.clip(title).start).toBe(150);
    expect(e.track('main').clips.slice(0, 4).map((c) => [c.assetId, c.start])).toEqual([['left', 0], ['right', 120], ['left', 135], ['right', 225]]);
  });

  it('keeps the sound that was heard when the picture had its own', () => {
    const e = film();
    const left = e.run('add_clip', { assetId: 'left', from: 10, to: 20 }).clipId;
    const right = e.run('add_clip', { assetId: 'right' }).clipId;
    e.run('line_up', { clipId: left, others: [{ clipId: right, offset: offset('left', 'right') }] });
    e.run('link_clips', { clipIds: [right], action: 'unlink' });
    e.run('delete_clips', { clipIds: [right] });
    e.run('show_camera', { assetId: 'right', clipIds: [left] });
    expect(e.clip(left)).toMatchObject({ assetId: 'right', audio: { muted: true } });
    expect(clipsOf(e, 'left')).toMatchObject([{ kind: 'audio', start: 0, duration: 300, sourceIn: 10, audio: { muted: false }, linkId: e.clip(left).linkId }]);
  });

  it('shows only what the other camera filmed', () => {
    const e = film();
    e.run('cut_cameras', { recordings: [{ assetId: 'left', at: 10 }, { assetId: 'right', at: 14.02 }], shots: [{ assetId: 'left', start: 10, end: 20 }], sounds: ['left'] });
    e.run('show_camera', { assetId: 'right', from: 0, to: 10 });
    expect(e.track('main').clips.map((c) => [c.assetId, c.start])).toEqual([['left', 0], ['right', 121]]);
  });

  it('refuses a camera that was not there', () => {
    const e = film();
    cut(e);
    expect(() => e.run('show_camera', { assetId: 'ast_tall', from: 0, to: 2 })).toThrow('has not been lined up');
    expect(() => e.run('show_camera', { assetId: 'anna', from: 0, to: 2 })).toThrow('no picture');
  });
});

describe('the part of its picture that another camera shows', () => {
  /** Ruth is heard from 30 to 40 on the clock of the talk, and Tom from then on. "left" is the wide shot with him on the left and her on the right, "right" is her camera. */
  const words = Array.from({ length: 60 }, (_, i) => ({ text: `w${i}`, start: 30 - BEGAN.anna + i / 2, end: 30.4 - BEGAN.anna + i / 2, speaker: i < 20 ? 'Ruth' : 'Tom' }));
  const face = (x: number, talk: number): FaceBox => ({ x, y: 0.4, w: 0.1, h: 0.17, talk });
  const looks = (began: number, at: (clock: number) => FaceBox[]): FaceTrack => ({ interval: 0.5, samples: Array.from({ length: 120 }, (_, i) => at(began + i / 2)) });
  const speaks = (who: string, clock: number, i: number): number => ((who === 'Ruth') === clock < 40 && clock >= 30 && clock < 60 && i % 2 ? 0.5 : 0.02);
  /** Upright, with the wide shot from 0, 8 and 16 s and her camera from 4, 12 and 20 s. */
  function talk(seen: 'all' | 'some' | 'none') {
    const e = film({ anna: { assetId: 'anna', language: 'en', provider: 'test', words } });
    const wide = looks(BEGAN.left, (clock) => [face(0.25, speaks('Tom', clock, clock * 2)), face(0.8, speaks('Ruth', clock, clock * 2))]);
    const hers = looks(BEGAN.right, (clock) => [face(0.6, speaks('Ruth', clock, clock * 2))]);
    // Of the wide shot nobody has seen what it filmed from 41 to 47.
    const ranges = seen === 'some' ? { ranges: [{ start: 0, end: 31 }, { start: 37, end: 60 }] } : {};
    const { left, right } = e.project.assets;
    if (seen !== 'none') e.project = { ...e.project, assets: { ...e.project.assets, left: { ...left!, faces: { ...wide, ...ranges } }, right: { ...right!, faces: hers } } };
    cut(e);
    e.run('set_sequence', { aspect: '9:16' });
    if (seen !== 'none') e.run('auto_reframe', { clipIds: e.track('main').clips.filter((_, i) => i !== 3).map((c) => c.id) });
    return e;
  }
  /** Where the middle of the frame is in the picture of a shot. */
  const aim = (e: Editor, i: number): number => 0.5 - e.track('main').clips[i]!.transform.x / coverOverflow({ width: 1920, height: 1080 }, e.seq).x;

  it('goes to whoever speaks', () => {
    const e = talk('all');
    const [first, second, , fourth] = e.track('main').clips;
    expect([aim(e, 0), aim(e, 1)]).toEqual([expect.closeTo(0.8, 2), expect.closeTo(0.6, 2)]);
    expect(e.run('show_camera', { assetId: 'left', clipIds: [second!.id, fourth!.id] })).toEqual({ clipIds: [second!.id, fourth!.id] });
    expect([aim(e, 1), aim(e, 3)]).toEqual([expect.closeTo(0.8, 2), expect.closeTo(0.25, 2)]);
    e.run('show_camera', { assetId: 'right', clipIds: [first!.id] });
    expect(aim(e, 0)).toBeCloseTo(0.6, 2);
    expect(e.lastNotes).toEqual([]);
  });

  it('stays as near as it was, and is where people usually sit when nobody has looked at that moment', () => {
    const e = talk('some');
    const id = e.track('main').clips[3]!.id;
    e.run('set_clip', { clipIds: [id], scale: 1.4, x: 0.3 });
    expect(e.run('show_camera', { assetId: 'left', clipIds: [id] })).toEqual({ clipIds: [id] });
    expect(e.clip(id).transform.scale).toBe(1.4);
    expect(0.5 - e.clip(id).transform.x / coverOverflow({ width: 1920, height: 1080 }, e.seq, 1.4).x).toBeCloseTo(0.25, 2);
  });

  it('is the middle until somebody has looked, which it says', () => {
    const e = talk('none');
    const id = e.track('main').clips[0]!.id;
    e.run('set_clip', { clipIds: [id], x: -0.8 });
    expect(e.run('show_camera', { assetId: 'right', clipIds: [id] }, { actor: 'ai' })).toEqual({ clipIds: [id], inTheMiddle: [id] });
    expect(e.clip(id).transform.x).toBe(0);
    expect(e.lastNotes[0]).toContain(`they show the middle of the picture: ${id}. analyze_media`);
    e.run('set_sequence', { aspect: '16:9' });
    expect(e.run('show_camera', { assetId: 'left', clipIds: [id] })).toEqual({ clipIds: [id] });
  });

  it('fills the same half of a split screen', () => {
    const e = talk('all');
    const shot = e.track('main').clips[0]!.id;
    const other = e.run('add_clip', { assetId: 'ast_tall', at: 0, duration: 4, role: 'broll' }).clipId;
    e.run('split_screen', { clipIds: [other, shot], layout: 'stack' });
    const size = { width: 1920, height: 1080 };
    const before = partOf(e.clip(shot), size, e.seq);
    e.run('show_camera', { assetId: 'right', clipIds: [shot] });
    const { x, width } = pieceShown(e.clip(shot));
    expect(x + width / 2).toBeCloseTo(0.6, 2);
    for (const side of ['x', 'y', 'width', 'height'] as const) expect(partOf(e.clip(shot), size, e.seq)[side]).toBeCloseTo(before[side], 4);
  });
});
