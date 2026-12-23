import { describe, expect, it } from 'vitest';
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
