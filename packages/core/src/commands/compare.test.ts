import { describe, expect, it } from 'vitest';
import { compare, type Difference } from '../compare';
import { clipEnd } from '../timeline';
import type { Clip, Sequence } from '../types';
import { CommandError } from './index';
import { Editor, seeded } from './testing';

/** Three shots of one film, a title over the second, music under all of it. */
function cut(): { e: Editor; ids: [string, string, string]; title: string; then: Sequence } {
  const e = new Editor();
  const shot = (from: number, to: number) => e.run('add_clip', { assetId: 'ast_wide', at: 0, from, to, mode: 'append' }).clipId;
  const ids: [string, string, string] = [shot(0, 4), shot(10, 13), shot(20, 25)];
  const title = e.run('add_text', { text: 'Stop *here*', at: 5, duration: 1.5 }).clipId;
  e.run('add_clip', { assetId: 'ast_music', at: 0, from: 0, to: 12 });
  return { e, ids, title, then: e.seq };
}

const said = (e: Editor, then: Sequence) => compare(then, e.seq, e.project).differences.map((d) => `${d.what} ${d.how}`);
function only(e: Editor, then: Sequence): Difference {
  const { differences } = compare(then, e.seq, e.project);
  expect(differences.map((d) => `${d.what} ${d.how}`)).toHaveLength(1);
  return differences[0]!;
}
const back = (e: Editor, then: Sequence, id = only(e, then).id) => e.run<{ takenBack: string[] }>('take_back', { from: then, ids: [id] });

/** Everything that can be seen or heard, without the ids an edit is free to choose. */
const seen = (seq: Sequence) => seq.tracks.filter((t) => t.clips.length).map((t) => [t.role, t.hidden, t.volume, t.clips.map(({ id: _id, origin: _origin, effects, ...clip }) => ({ ...clip, effects: effects.map(({ id: _own, ...e }) => e) }))]);

describe('what changed', () => {
  it('says nothing about two timelines that are the same', () => {
    const { e, then } = cut();
    expect(compare(then, e.seq, e.project)).toMatchObject({ differences: [], carried: 0, length: { then: 12, now: 12 } });
    e.run('split_clip', { at: 2 });
    expect(said(e, then)).toEqual([]);
  });

  it('is one line when a shot is taken out, although everything behind it moved', () => {
    const { e, ids, then } = cut();
    e.run('delete_clips', { clipIds: [ids[0]], ripple: 'all' });
    expect(only(e, then)).toMatchObject({ kind: 'gone', what: 'wide.mp4', how: 'is gone', then: { at: 0, duration: 120 }, now: { at: 0, duration: 0 }, clipIds: [] });
    expect(compare(then, e.seq, e.project).carried).toBe(3);
    back(e, then);
    expect(seen(e.seq)).toEqual(seen(then));
  });

  it('puts a shot back where there is still a hole for it', () => {
    const { e, ids, then } = cut();
    e.run('delete_clips', { clipIds: [ids[1]] });
    expect(only(e, then)).toMatchObject({ kind: 'gone', now: { at: 120 } });
    back(e, then);
    expect(seen(e.seq)).toEqual(seen(then));
  });

  it('counts what went with a shot as part of it', () => {
    const { e, ids, title } = cut();
    e.run('write_captions', { lines: [{ text: 'first words', start: 1, end: 2 }, { text: 'second words', start: 4.5, end: 5.5 }, { text: 'third words', start: 8, end: 9 }] });
    const then = e.seq;
    e.run('delete_ranges', { ranges: [{ start: 4, end: 7 }] });
    expect(e.clip(ids[1])).toBeUndefined();
    expect(e.clip(title)).toBeUndefined();
    const difference = only(e, then);
    expect(difference.along).toEqual(['"Stop here"', 'Caption "second words"']);
    back(e, then);
    expect(seen(e.seq)).toEqual(seen(then));
  });

  it('says what was cut out of a shot, and joins it again', () => {
    const { e, ids, then } = cut();
    e.run('delete_ranges', { ranges: [{ start: 8, end: 9 }] });
    expect(only(e, then)).toMatchObject({ kind: 'trimmed', how: '1 s cut out of it', then: { at: 240, duration: 30 }, now: { at: 240, duration: 0 } });
    back(e, then);
    expect(e.track('main').clips.map((c) => c.id)).toEqual(ids);
    expect(seen(e.seq)).toEqual(seen(then));
  });

  it('knows a trim at the start from one at the end, and a shot that became longer', () => {
    const { e, ids, then } = cut();
    e.run('trim_clip', { clipId: ids[1], startBy: 0.5, ripple: 'all' });
    e.run('trim_clip', { clipId: ids[2], endBy: 1 });
    expect(said(e, then)).toEqual(['wide.mp4 starts 0.5 s later', 'wide.mp4 ends 1 s later']);
    const [first, second] = compare(then, e.seq, e.project).differences;
    back(e, then, second!.id);
    expect(said(e, then)).toEqual(['wide.mp4 starts 0.5 s later']);
    back(e, then, first!.id);
    expect(seen(e.seq)).toEqual(seen(then));
  });

  it('takes a new shot out and closes the story again', () => {
    const { e, then } = cut();
    e.run('add_clip', { assetId: 'ast_tall', at: 4, from: 1, to: 3, mode: 'insert' });
    expect(only(e, then)).toMatchObject({ kind: 'new', what: 'tall.mp4', now: { at: 120, duration: 60 }, then: { at: 120, duration: 0 } });
    back(e, then);
    expect(seen(e.seq)).toEqual(seen(then));
  });

  it('names the one shot that was moved, not those that made room for it', () => {
    const { e, ids, then } = cut();
    e.run('keep_closed_up', { on: true });
    e.run('move_clips', { clipIds: [ids[1]], to: 0 });
    expect(e.track('main').clips.map((c) => c.id)).toEqual([ids[1], ids[0], ids[2]]);
    expect(only(e, then)).toMatchObject({ kind: 'moved', how: 'moved from 0:04.0 to 0:00.0', clipIds: [ids[1]] });
    back(e, then);
    expect(e.track('main').clips.map((c) => [c.id, c.start])).toEqual(then.tracks.find((t) => t.role === 'main')!.clips.map((c) => [c.id, c.start]));
    expect(e.layout('overlay')).toEqual([[150, 195]]);
  });

  it('says how a clip looks different, and gives only that back', () => {
    const { e, ids, then } = cut();
    e.run('set_clip', { clipIds: [ids[1]], scale: 1.3 });
    e.run('add_effect', { clipIds: [ids[1]], type: 'blur' });
    e.run('set_audio', { clipIds: [ids[1]], volume: -6 });
    expect(said(e, then)).toEqual(['wide.mp4 larger, with Gaussian blur', 'wide.mp4 6 dB quieter']);
    back(e, then, compare(then, e.seq, e.project).differences[0]!.id);
    expect(e.clip(ids[1])).toMatchObject({ transform: { scale: 1 }, effects: [], audio: { volume: -6 } });
    expect(said(e, then)).toEqual(['wide.mp4 6 dB quieter']);
  });

  it('gives the words of a title back and leaves its new look', () => {
    const { e, title, then } = cut();
    e.run('set_text', { clipIds: [title], text: 'Wait' });
    e.run('set_clip', { clipIds: [title], opacity: 0.5 });
    expect(said(e, then)).toEqual(['"Wait" says "Wait" instead of "Stop here"', '"Wait" more see-through']);
    back(e, then, compare(then, e.seq, e.project).differences[0]!.id);
    expect(e.clip(title)).toMatchObject({ text: { text: 'Stop *here*' }, opacity: 0.5 });
  });

  it('gives a clip its file, its seconds and its speed back', () => {
    const { e, ids, then } = cut();
    e.run('replace_media', { clipIds: [ids[1]], assetId: 'ast_tall' });
    expect(only(e, then)).toMatchObject({ kind: 'swapped', what: 'tall.mp4', how: 'is there instead of "wide.mp4"' });
    back(e, then);
    expect(seen(e.seq)).toEqual(seen(then));
    e.run('set_speed', { clipId: ids[1], speed: 2 });
    expect(said(e, then)).toEqual(['wide.mp4 plays at 200% instead of 100%']);
    back(e, then);
    expect(e.clip(ids[1])).toMatchObject({ speed: 1, start: 120, duration: 90 });
    e.run('slip_clip', { clipId: ids[1], by: 1 });
    expect(said(e, then)).toEqual(['wide.mp4 shows a part 1 s later in the file']);
    back(e, then);
    expect(e.clip(ids[1]).sourceIn).toBe(10);
  });

  it('finds everything again in a copy, where all ids are others', () => {
    const { e, ids, then } = cut();
    const { sequenceId } = e.run<{ sequenceId: string }>('duplicate_sequence', { name: 'Short' });
    expect(said(e, then)).toEqual([]);
    e.run('delete_clips', { clipIds: [e.track('main').clips[0]!.id], ripple: 'all' });
    expect(only(e, then)).toMatchObject({ kind: 'gone', what: 'wide.mp4' });
    back(e, then);
    const main = e.track('main').clips;
    expect(main.map((c) => [c.start, c.duration, c.sourceIn])).toEqual([[0, 120, 0], [120, 90, 10], [210, 150, 20]]);
    // The original keeps its own clip.
    expect(main.map((c) => c.id)).not.toContain(ids[0]);
    expect(e.project.sequences[then.id]).toBe(then);
    expect(e.seq.id).toBe(sequenceId);
  });

  it('compares two frame rates in seconds, and says that the rate and the shape stay', () => {
    const { e, then } = cut();
    e.run('set_sequence', { fps: 60 });
    const { differences, length } = compare(then, e.seq, e.project);
    expect(length).toEqual({ then: 12, now: 12 });
    expect(differences.map((d) => d.how)).toEqual(['60 instead of 30 frames a second']);
    expect(() => back(e, then)).toThrow('cannot be taken back alone');
    e.run('duplicate_sequence', { name: 'Wide', aspect: '16:9' });
    expect(said(e, then)[0]).toBe('The whole video 16:9 instead of 9:16');
    expect(compare(then, e.seq, e.project).differences.every((d) => d.kind === 'frame')).toBe(true);
  });

  it('lets music end with the video, as it did before', () => {
    const { e, then } = cut();
    e.run('delete_ranges', { ranges: [{ start: 1, end: 3 }] });
    e.run('delete_ranges', { ranges: [{ start: 8, end: 9 }] });
    expect(e.layout('music')).toEqual([[0, 270]]);
    expect(said(e, then)).toEqual(['wide.mp4 2 s cut out of it', 'wide.mp4 1 s cut out of it']);
    back(e, then, compare(then, e.seq, e.project).differences[0]!.id);
    expect(e.layout('music')).toEqual([[0, 330]]);
    back(e, then);
    expect(e.layout('music')).toEqual([[0, 360]]);
  });

  it('says why something cannot come back when its file has left the project', () => {
    const { e, ids, then } = cut();
    e.run('delete_clips', { clipIds: [ids[1]], ripple: 'all' });
    const { ast_wide: _gone, ...assets } = e.project.assets;
    const { differences } = compare(then, e.seq, { ...e.project, assets });
    expect(differences.find((d) => d.kind === 'gone')!.back).toMatch(/is not in this project any more/);
  });

  it('takes a track as a whole when it is gone, new, or set differently', () => {
    const { e, then } = cut();
    e.run('write_captions', { lines: Array.from({ length: 8 }, (_, i) => ({ text: `line ${i}`, start: i, end: i + 0.9 })) });
    e.run('set_track', { trackId: e.track('music').id, volume: -9 });
    expect(said(e, then)).toEqual(['Track "Captions" is new, with 8 clips', 'Track "Music" 9 dB quieter']);
    const written = e.seq;
    e.run('take_back', { from: then, ids: compare(then, e.seq, e.project).differences.map((d) => d.id) });
    expect(said(e, then)).toEqual([]);
    expect(said(e, written)[0]).toBe('Track "Captions" is gone, with 8 clips');
    back(e, written, compare(written, e.seq, e.project).differences[0]!.id);
    expect(e.track('captions').clips).toHaveLength(8);
    e.run('take_back', { from: then, ids: compare(then, e.seq, e.project).differences.map((d) => d.id) });
    const trackId = e.track('overlay').id;
    e.run('remove_track', { trackId });
    expect(only(e, then)).toMatchObject({ kind: 'gone', how: 'is gone, with 1 clip' });
    back(e, then);
    expect(e.track('overlay')).toMatchObject({ id: trackId, clips: [{ start: 150, duration: 45 }] });
  });

  it('refuses a locked track and a difference that is not there any more', () => {
    const { e, ids, then } = cut();
    e.run('set_clip', { clipIds: [ids[1]], scale: 1.3 });
    const { id } = only(e, then);
    e.run('set_track', { trackId: e.track('main').id, locked: true });
    expect(() => back(e, then, id)).toThrow('is locked');
    e.run('set_track', { trackId: e.track('main').id, locked: false });
    back(e, then, id);
    expect(() => back(e, then, id)).toThrow('not different any more');
  });

  it('gives a caption back in one piece when the cut ran through it and through two shots', () => {
    const { e } = cut();
    e.run('write_captions', { lines: [{ text: 'one two three four', start: 3.2, end: 4.8 }, { text: 'five six', start: 5, end: 6 }] });
    const then = e.seq;
    e.run('delete_ranges', { ranges: [{ start: 3.5, end: 4.5 }] });
    expect(said(e, then)).toEqual(['wide.mp4 ends 0.5 s earlier', 'wide.mp4 starts 0.5 s later']);
    for (const { id } of compare(then, e.seq, e.project).differences) {
      const left = compare(then, e.seq, e.project).differences.length;
      back(e, then, id);
      expect(compare(then, e.seq, e.project).differences).toHaveLength(left - 1);
    }
    expect(seen(e.seq)).toEqual(seen(then));
  });

  it('gives a title that lost its beginning the entrance it had', () => {
    const { e, title, then } = cut();
    const entrance = e.clip(title)!.motionIn!.duration;
    e.run('delete_ranges', { ranges: [{ start: 4.6, end: 5.1 }] });
    expect(e.clip(title)).toMatchObject({ start: 138, duration: 42 });
    back(e, then);
    expect(e.clip(title)!.motionIn!.duration).toBe(entrance);
    expect(seen(e.seq)).toEqual(seen(then));
  });

  it('still says that a title was trimmed when the shot below it is gone', () => {
    const { e, ids, title, then } = cut();
    e.run('trim_clip', { clipId: title, startBy: 0.4 });
    e.run('delete_clips', { clipIds: [ids[1]] });
    expect(said(e, then)).toEqual(['wide.mp4 is gone', '"Stop here" starts 0.4 s later']);
    back(e, then, `gone-${ids[1]}`);
    expect(said(e, then)).toEqual(['"Stop here" starts 0.4 s later']);
    expect(e.clip(title)).toMatchObject({ start: 162, duration: 33 });
  });

  it('gives the part behind a cut to the shot it was cut from, also when the same seconds are used twice', () => {
    const e = new Editor();
    const shot = (from: number, to: number) => e.run('add_clip', { assetId: 'ast_wide', at: 0, from, to, mode: 'append' }).clipId;
    const ids = [shot(0, 4), shot(10, 14), shot(0, 4)];
    const then = e.seq;
    e.run('delete_ranges', { ranges: [{ start: 9, end: 10 }] });
    e.run('delete_ranges', { ranges: [{ start: 2, end: 4 }] });
    expect(said(e, then)).toEqual(['wide.mp4 ends 2 s earlier', 'wide.mp4 1 s cut out of it']);
    back(e, then, compare(then, e.seq, e.project).differences[1]!.id);
    back(e, then);
    expect(e.track('main').clips.map((c) => c.id)).toEqual(ids);
    expect(seen(e.seq)).toEqual(seen(then));
  });

  it('fills the hole that a trim left instead of moving what comes after it', () => {
    const { e, ids, then } = cut();
    e.run('trim_clip', { clipId: ids[1], startBy: 0.5 });
    back(e, then, `trimmed-${ids[1]}-1000`);
    expect(seen(e.seq)).toEqual(seen(then));
    e.run('trim_clip', { clipId: ids[0], endBy: -1 });
    e.run('move_clips', { clipIds: [ids[1]], by: -1 });
    back(e, then, compare(then, e.seq, e.project).differences[0]!.id);
    expect(seen(e.seq)).toEqual(seen(then));
  });

  it('moves a shot back without pushing captions about', () => {
    const { e, ids } = cut();
    e.run('write_captions', { lines: Array.from({ length: 7 }, (_, i) => ({ text: `line ${i}`, start: i * 1.6, end: i * 1.6 + 1.5 })) });
    const then = e.seq;
    e.run('move_clips', { clipIds: [ids[0]], by: 5, mode: 'insert' });
    const { differences } = compare(then, e.seq, e.project);
    // The line that went on into the next shot ends where that one's own begins now.
    expect(differences.map((d) => [d.kind, d.what])).toEqual([['moved', 'wide.mp4'], ['trimmed', 'Caption "line 2"']]);
    e.run('take_back', { from: then, ids: differences.map((d) => d.id) });
    expect(seen(e.seq)).toEqual(seen(then));
  });

  it('leads back to where it was, whatever was done in between', () => {
    const rough = (seq: Sequence) => seq.tracks.filter((t) => t.clips.length).map((t) => [t.role, t.clips.reduce<(string | number)[][]>((rows, c) => {
      const [what, last] = [c.assetId ?? c.text!.text, rows.at(-1)];
      if (last && last[0] === what && last[2] === c.start && last[3] === c.speed) last[2] = clipEnd(c);
      else rows.push([what, c.start, clipEnd(c), c.speed, c.transform.scale, c.audio.volume]);
      return rows;
    }, [])]);
    for (let seed = 1; seed <= 40; seed++) {
      const random = seeded(seed);
      const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
      const { e, then } = cut();
      if (seed % 2) e.run('keep_closed_up', { on: true });
      const start = e.seq;
      for (let i = 0; i < 4; i++) {
        const { id: clipId, start: at }: Clip = pick(e.track('main').clips);
        const [name, input] = pick<[string, object]>([
          ['delete_ranges', { ranges: [{ start: at / 30 + 0.5, end: at / 30 + 1.2 }] }],
          ['delete_clips', { clipIds: [clipId], ripple: 'all' }],
          ['trim_clip', { clipId, startBy: 0.4, ripple: 'all' }],
          ['set_speed', { clipId, speed: 2 }],
          ['set_clip', { clipIds: [clipId], scale: 1.4 }],
          ['add_clip', { assetId: 'ast_still', at: at / 30, duration: 1, mode: 'insert' }],
          ['move_clips', { clipIds: [clipId], by: 3, mode: 'insert' }],
        ]);
        try {
          if (e.track('main').clips.length > 1 || name !== 'delete_clips') e.run(name, input);
        } catch (error) {
          // A still has no speed, and some clips are too short for a cut.
          expect(error).toBeInstanceOf(CommandError);
        }
      }
      for (let left = compare(start, e.seq, e.project).differences; left.length; left = compare(start, e.seq, e.project).differences) back(e, start, left[0]!.id);
      expect(rough(e.seq), `seed ${seed}`).toEqual(rough(then));
    }
  });
});
