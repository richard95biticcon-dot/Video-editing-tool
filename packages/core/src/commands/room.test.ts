import { describe, expect, it } from 'vitest';
import { checkSequence } from '../timeline';
import type { Track } from '../types';
import { Editor } from './testing';

const spans = (track: Track) => track.clips.map((c) => `${c.start}-${c.start + c.duration}`).join(' ');

/** Three shots of two seconds, cut by hand, with everything over and under them that a video has. */
function film() {
  const e = new Editor();
  const shots = [0, 5, 10].map((from) => e.run('add_clip', { assetId: 'ast_wide', mode: 'append', role: 'main', from, to: from + 2 }).clipId as string);
  const music = e.run('add_clip', { assetId: 'ast_music', role: 'music', at: 0, from: 0, to: 6 }).clipId as string;
  const voice = e.run('add_clip', { assetId: 'ast_voice', role: 'voice', at: 0.5, from: 0, to: 5 }).clipId as string;
  const handle = e.run('add_text', { text: '@handle', at: 0, toEnd: true }).clipId as string;
  const layer = e.run('add_adjustment', { at: 0, toEnd: true }).clipId as string;
  const of = (id: string) => spans(e.seq.tracks.find((t) => t.clips.some((c) => c.id === id))!);
  return { e, shots, music, voice, handle, layer, of };
}

describe('Something new in the middle of a timeline cut by hand', () => {
  it('leaves no hole in the music, in a title and in a layer that run on over it, while footage and speech make room', () => {
    for (const add of [
      (e: Editor) => e.run('add_clip', { assetId: 'ast_still', mode: 'insert', role: 'main', at: 3, duration: 1 }),
      (e: Editor, shots: string[]) => e.run('freeze_frame', { clipId: shots[1], at: 3, seconds: 1 }),
      (e: Editor, shots: string[]) => e.run('duplicate_clips', { clipIds: [shots[1]], at: 3, mode: 'insert' }),
    ]) {
      const { e, shots, music, voice, handle, layer, of } = film();
      add(e, shots);
      const end = e.layout('main').at(-1)![1];
      expect([of(music), of(handle), of(layer)]).toEqual([`0-${end}`, `0-${end}`, `0-${end}`]);
      expect(of(voice).split(' ')).toHaveLength(2);
    }
  });

  it('is seen: a picture that would hide it is cut in two', () => {
    const { e } = film();
    const { clipId } = e.run('add_solid', { color: '#112233', at: 2.5, duration: 1.5, role: 'overlay' });
    e.run('add_clip', { assetId: 'ast_still', mode: 'insert', role: 'main', at: 3, duration: 1 });
    expect(spans(e.seq.tracks.find((t) => t.clips.some((c) => c.id === clipId))!)).toBe('75-90 120-150');
  });

  it('moves what is keyed to a later moment, and leaves short sounds alone', () => {
    const { e, handle } = film();
    e.run('set_keyframes', { clipId: handle, path: 'opacity', keys: [{ t: 0, v: 0 }, { t: 1, v: 1 }, { t: 5, v: 1 }, { t: 5.5, v: 0 }] });
    const sound = e.run('add_clip', { assetId: 'ast_voice', role: 'sfx', at: 2.8, from: 0, to: 0.6 }).clipId as string;
    e.run('add_clip', { assetId: 'ast_still', mode: 'insert', role: 'main', at: 3, duration: 1 });
    expect(e.clip(handle).keyframes.opacity!.map((k) => k.t)).toEqual([0, 30, 180, 195]);
    expect([e.clip(sound).start, e.clip(sound).duration]).toEqual([84, 18]);
  });
});

describe('What only just reaches over the place', () => {
  const still = (e: Editor, at: number, seconds = 10) => e.run('add_clip', { assetId: 'ast_still', mode: 'insert', role: 'main', at, duration: seconds });

  it('stays in one piece with the shots it lies over', () => {
    const { e } = film();
    // Cut to the words, both end and begin a moment beside the cut of the picture.
    const [front, behind] = [['Four', 2.4, 1.7], ['Six', 3.9, 1.5]].map(([text, at, duration]) => e.run('add_text', { text, at, duration }).clipId as string) as [string, string];
    const [over, under] = [[2, 2.1], [3.9, 2]].map(([at, seconds]) => e.run('add_clip', { assetId: 'ast_tall', role: 'broll', at, from: 1, to: 1 + seconds! }).clipId as string) as [string, string];
    e.run('add_clip', { assetId: 'ast_wide', mode: 'append', role: 'main', from: 20, to: 22 });
    const was = [front, over, behind, under].map((id) => e.clip(id));
    still(e, 4);
    const now = [front, over, behind, under].map((id) => e.clip(id));
    expect(now.map((c) => c.duration)).toEqual(was.map((c) => c.duration));
    expect(now.map((c, i) => c.start - was[i]!.start)).toEqual([0, 0, 300, 300]);
    expect(e.seq.tracks.filter((t) => t.role === 'broll').flatMap((t) => t.clips)).toHaveLength(2);
  });

  it('goes on when it is there for all of a short shot, or for the whole video', () => {
    const { e, handle } = film();
    // Half a second as an opening, with a title over it and what follows.
    e.run('add_clip', { assetId: 'ast_tall', mode: 'insert', role: 'main', at: 0, from: 0, to: 0.5 });
    const title = e.run('add_text', { text: 'Over the opening', at: 0.1, duration: 4 }).clipId as string;
    e.run('trim_clip', { clipId: handle, start: 0 });
    still(e, 0.5, 1);
    expect([e.clip(title).start, e.clip(title).duration, e.clip(handle).start, e.clip(handle).duration]).toEqual([3, 150, 0, 225]);
    // Behind the last shot as well, where it was a little too long.
    e.run('trim_clip', { clipId: handle, endBy: 2 / 30 });
    still(e, 7.5, 1);
    expect(e.clip(handle).duration).toBe(257);
  });

  it('goes to the cut that is right beside it, and leaves no scrap of a shot', () => {
    for (const [name, input] of [['add_clip', { assetId: 'ast_still', role: 'main', duration: 1 }], ['duplicate_clips', {}]] as const) {
      const { e, shots } = film();
      e.run(name, { ...input, ...(name === 'duplicate_clips' && { clipIds: [shots[2]] }), mode: 'insert', at: 2 + 2 / 30 });
      expect(e.layout('main').map(([, end]) => end), name).toEqual(name === 'add_clip' ? [60, 90, 150, 210] : [60, 120, 180, 240]);
    }
  });

  it('leaves a sound with its picture, however much earlier or later it is heard', () => {
    const e = new Editor();
    const shots = [0, 5, 10].map((from) => e.run('add_clip', { assetId: 'ast_wide', mode: 'append', role: 'main', from, to: from + 2 }).clipId as string);
    const sounds = shots.map((clipId) => e.run<{ clipId: string }>('detach_audio', { clipId }).clipId);
    // The second voice comes in a whole second before its picture.
    e.run('trim_clip', { clipId: sounds[0], endBy: -1, alone: true });
    e.run('trim_clip', { clipId: sounds[1], startBy: -1, alone: true });
    const apart = () => [e.clip(shots[1]!).start - e.clip(sounds[1]!).start, e.clip(sounds[1]!).duration];
    expect(apart()).toEqual([30, 90]);
    still(e, 2, 1);
    expect([e.clip(shots[1]!).start, ...apart()]).toEqual([90, 30, 90]);
    expect(e.track('voice').clips).toHaveLength(3);
  });
});

describe('A copy between two shots', () => {
  /** Three shots whose sounds run on beside them: the second voice is heard first, and goes on under the third shot. */
  function talk() {
    const e = new Editor();
    const shots = [0, 5, 10].map((from) => e.run('add_clip', { assetId: 'ast_wide', mode: 'append', role: 'main', from: from + 1, to: from + 3 }).clipId as string);
    const [, voice] = shots.map((clipId) => e.run<{ clipId: string }>('detach_audio', { clipId }).clipId) as [string, string, string];
    e.run('roll_edit', { clipId: voice, by: -0.5, alone: true });
    e.run('trim_clip', { clipId: e.track('voice').clips[2]!.id, startBy: 0.5, alone: true });
    e.run('trim_clip', { clipId: voice, endBy: 0.5, alone: true });
    return { e, shots, voice };
  }

  it('leaves no hole in the picture, and every voice whole', () => {
    const { e, shots, voice } = talk();
    expect(e.layout('voice')).toEqual([[0, 45], [45, 135], [135, 180]]);
    const { newClipIds } = e.run<{ newClipIds: string[] }>('duplicate_clips', { clipIds: [shots[1]], mode: 'insert' });
    expect(e.layout('main')).toEqual([[0, 60], [60, 120], [120, 180], [180, 240]]);
    const [picture, sound] = newClipIds.map((id) => e.clip(id));
    expect([picture!.start, sound!.start, sound!.duration, sound!.linkId === picture!.linkId]).toEqual([120, 105, 90, true]);
    expect([e.clip(voice).start, e.clip(voice).duration]).toEqual([45, 90]);
    expect(e.seq.tracks.filter((t) => t.role === 'voice').flatMap((t) => t.clips)).toHaveLength(4);
    expect(checkSequence(e.seq, e.project)).toEqual([]);
  });

  it('does the same when it is pasted, and drops what would be heard before the video', () => {
    const { e, shots, voice } = talk();
    const from = { ...e.seq, tracks: e.seq.tracks.map((t) => ({ ...t, clips: t.clips.filter((c) => c.id === shots[1] || c.id === voice) })) };
    const { newClipIds } = e.run<{ newClipIds: string[] }>('paste_clips', { from, at: 0, mode: 'insert' });
    const [picture, sound] = newClipIds.map((id) => e.clip(id));
    expect(e.layout('main')).toEqual([[0, 60], [60, 120], [120, 180], [180, 240]]);
    expect([picture!.start, sound!.start, sound!.duration, sound!.sourceIn]).toEqual([0, 0, 75, picture!.sourceIn]);
    expect(checkSequence(e.seq, e.project)).toEqual([]);
  });
});

describe('A layer over all of the picture', () => {
  it('still covers it when a shot is added, trimmed or taken away', () => {
    const { e, shots, voice, layer, of } = film();
    e.run('delete_clips', { clipIds: [voice] });
    e.run('add_clip', { assetId: 'ast_tall', mode: 'append', role: 'main', from: 0, to: 2 });
    expect(of(layer)).toBe('0-240');
    e.run('trim_clip', { clipId: shots[0], endBy: -1, ripple: 'all' });
    expect(of(layer)).toBe('0-210');
    e.run('delete_clips', { clipIds: [e.track('main').clips.at(-1)!.id], ripple: 'none' });
    expect(of(layer)).toBe('0-150');
  });

  it('is one only when it covered everything before', () => {
    const { e } = film();
    const { clipId } = e.run('add_adjustment', { at: 0, duration: 2 });
    e.run('add_clip', { assetId: 'ast_tall', mode: 'append', role: 'main', from: 0, to: 2 });
    expect(e.clip(clipId).duration).toBe(60);
  });
});

describe('Cutting time out a frame or two beside a cut', () => {
  const cut = (e: Editor, ...ranges: [number, number][]) => e.run<{ removedSeconds: number }>('delete_ranges', { ranges: ranges.map(([start, end]) => ({ start: start / 30, end: end / 30 })) });

  it('takes along what would be left of the shot there', () => {
    for (const [ranges, left] of [[[[61, 90]], [[0, 60], [60, 90], [90, 150]]], [[[90, 118]], [[0, 60], [60, 90], [90, 150]]], [[[20, 59], [62, 119]], [[0, 20], [20, 80]]]] as [[number, number][], number[][]][]) {
      const { e, shots } = film();
      cut(e, ...ranges);
      expect(e.layout('main'), JSON.stringify(ranges)).toEqual(left);
      expect(e.clip(shots[2]!).duration).toBe(60);
    }
    // A frame or two of the shot in front may go: it is cut there all the same.
    const { e } = film();
    expect(cut(e, [58, 90]).removedSeconds).toBeCloseTo(32 / 30, 2);
    expect(e.layout('main')).toEqual([[0, 58], [58, 88], [88, 148]]);
  });

  it('leaves no flash of what lies over it, and lets the rest come in and leave as the whole did', () => {
    const { e } = film();
    const [early, late] = [[0.3, 2.4], [0.5, 1.1]].map(([at, duration]) => e.run('add_text', { text: `From ${at}`, at, duration }).clipId as string) as [string, string];
    e.run('set_motion', { clipIds: [early, late], in: { id: 'fade' }, out: { id: 'fade' } });
    // One frame of the first is left in front, and two of the second behind.
    cut(e, [10, 46]);
    const titles = e.seq.tracks.flatMap((t) => t.clips.filter((c) => c.text?.text.startsWith('From')));
    expect(titles.map((c) => [c.text!.text, c.start, c.duration, c.motionIn?.id, c.motionOut?.id])).toEqual([['From 0.3', 10, 35, 'fade', 'fade']]);
  });

  it('keeps a passage without the last frames of the shot before it', () => {
    const { e } = film();
    e.run('keep_ranges', { ranges: [{ start: 59 / 30, end: 90 / 30 }, { start: 100 / 30, end: 121 / 30 }] });
    expect(e.layout('main')).toEqual([[0, 30], [30, 50]]);
  });
});
