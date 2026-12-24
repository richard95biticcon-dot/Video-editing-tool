import { describe, expect, it } from 'vitest';
import { undo } from '../history';
import { motionState } from '../motion';
import { splitsIn } from '../splitScreen';
import { checkSequence, clipEnd } from '../timeline';
import type { Clip } from '../types';
import type { CommandError } from './define';
import { Editor } from './testing';

const add = (e: Editor, assetId: string, from: number, duration: number, extra: object = {}): string => e.run('add_clip', { assetId, from, duration, mode: 'append', ...extra }).clipId;
const span = (c: Clip): [number, number] => [c.start, clipEnd(c)];
const why = (edit: () => unknown): string => {
  try {
    edit();
  } catch (error) {
    return (error as CommandError).hint ?? '';
  }
  return 'It worked.';
};

describe('joining clips', () => {
  it('takes back a cut, with everything that the clip had', () => {
    const e = new Editor();
    const id = add(e, 'ast_wide', 3, 8);
    e.run('detach_audio', { clipId: id });
    e.run('set_motion', { clipIds: [id], loop: { id: 'push-in', strength: 1 }, out: { id: 'fade', duration: 0.5 } });
    e.run('set_keyframes', { clipId: id, path: 'opacity', keys: [{ t: 0, v: 0.2 }, { t: 6, v: 1 }] });
    e.run('add_effect', { clipIds: [id], type: 'blur' });
    e.run('set_audio', { clipIds: e.seq.tracks.flatMap((t) => (t.kind === 'audio' ? t.clips.map((c) => c.id) : [])), volume: -3, fadeIn: 0.5, fadeOut: 1 });
    const before = e.project;
    for (const at of [2, 5, 6.5]) e.run('split_clip', { at });
    expect(e.track('main').clips).toHaveLength(4);
    const all = e.seq.tracks.flatMap((t) => t.clips);
    const { joined, clipIds } = e.run<{ joined: number; clipIds: string[] }>('join_clips', { clipIds: e.track('main').clips.map((c) => c.id) });
    expect([joined, clipIds]).toEqual([3, [id, all.find((c) => c.kind === 'audio')!.id]]);
    // The camera move is told as a part of one now, which begins and ends where the whole one did.
    const parts = e.clip(id).motionLoop!.part!;
    expect([parts.from, parts.to, parts.seconds].map((n) => Math.round(n * 1000) / 1000)).toEqual([0, 1, 8]);
    const plain = (project: typeof before) => JSON.parse(JSON.stringify(project.sequences[project.activeSequenceId]!.tracks.map((t) => t.clips.map((c) => ({ ...c, motionLoop: c.motionLoop?.id })))));
    expect(plain(e.project)).toEqual(plain(before));
    expect(e.lastNotes).toEqual([]);
    expect(checkSequence(e.seq, e.project)).toEqual([]);
  });

  it('lets a slow zoom go on as fast as it was, also after a first piece of one frame', () => {
    const e = new Editor();
    const id = add(e, 'ast_still', 0, 4);
    e.run('set_motion', { clipIds: [id], loop: { id: 'push-in' } });
    const zoom = () => [0, 1, 60, 119].map((frame) => Math.round(motionState(e.clip(id), frame, 30).scale * 1e4) / 1e4);
    const before = zoom();
    expect(before[0]).toBeLessThan(before[3]!);
    for (const cuts of [[1 / 30], [1 / 30, 2 / 30, 2], [3]]) {
      for (const at of cuts) e.run('split_clip', { at });
      e.run('join_clips', { clipIds: e.track('main').clips.map((c) => c.id) });
      expect(zoom(), `cut at ${cuts.join()}`).toEqual(before);
    }
  });

  it('puts the parts of a change of speed together again, forwards and backwards', () => {
    for (const reversed of [false, true]) {
      const e = new Editor();
      const id = add(e, 'ast_wide', 4, 6);
      e.run('set_speed', { clipId: id, ramp: [{ t: 0, speed: 1 }, { t: 0.5, speed: 3 }, { t: 1, speed: 1 }], reversed });
      const was = e.clip(id);
      e.run('split_clip', { at: 1 });
      e.run('join_clips', { clipIds: e.track('main').clips.map((c) => c.id) });
      const now = e.clip(id);
      expect(span(now)).toEqual(span(was));
      expect(now.sourceIn).toBeCloseTo(was.sourceIn, 6);
      const speed = (c: Clip, t: number): number => {
        const i = c.ramp!.findIndex((p) => p.t >= t);
        const [a, b] = [c.ramp![Math.max(0, i - 1)]!, c.ramp![i]!];
        return a.t === b.t ? b.speed : a.speed + ((b.speed - a.speed) * (t - a.t)) / (b.t - a.t);
      };
      for (const t of [0, 0.1, 0.2, 0.5, 0.9, 1]) expect(speed(now, t)).toBeCloseTo(speed(was, t), 6);
    }
  });

  it('leaves what was taken out alone, and what plays differently', () => {
    const e = new Editor();
    const [one, two] = [add(e, 'ast_wide', 0, 3), add(e, 'ast_wide', 5, 3)];
    expect(why(() => e.run('join_clips', { clipIds: [one, two] }))).toContain('Something was cut out between them');
    const three = add(e, 'ast_wide', 8, 3);
    e.run('set_audio', { clipIds: [three], muted: true });
    expect(why(() => e.run('join_clips', { clipIds: [two, three] }))).toContain('switched off or silent');
    e.run('set_audio', { clipIds: [three], muted: false });
    e.run('set_speed', { clipId: three, speed: 2 });
    expect(why(() => e.run('join_clips', { clipIds: [two, three] }))).toContain('different speeds');
    expect(why(() => e.run('join_clips', { clipIds: [one, three] }))).toContain('do not follow each other');
  });

  it('says that the look of the first one goes on', () => {
    const e = new Editor();
    const id = add(e, 'ast_wide', 0, 6);
    e.run('split_clip', { at: 3 });
    const [, second] = e.track('main').clips;
    e.run('set_clip', { clipIds: [second!.id], opacity: 0.5 });
    e.run('join_clips', { clipIds: [id, second!.id] });
    expect(e.track('main').clips.map((c) => [c.duration, c.opacity])).toEqual([[180, 1]]);
    expect(e.lastNotes).toEqual(['All of "wide.mp4" looks and sounds like its first part now.']);
    const back = undo(e.project, e.history)!;
    expect(back.project.sequences[e.seq.id]!.tracks.find((t) => t.role === 'main')!.clips.map((c) => c.opacity)).toEqual([1, 0.5]);
  });

  it('joins a title that was cut, and shots that share the frame only all together', () => {
    const e = new Editor();
    const title = e.run('add_text', { text: 'One line', at: 0, duration: 4 }).clipId;
    e.run('split_clip', { at: 2, clipIds: [title] });
    const halves = e.seq.tracks.flatMap((t) => t.clips.filter((c) => c.kind === 'text')).map((c) => c.id);
    e.run('join_clips', { clipIds: halves });
    expect(span(e.clip(title))).toEqual([0, 120]);

    const f = new Editor();
    const [wide, still] = [add(f, 'ast_wide', 0, 6), add(f, 'ast_still', 0, 6)];
    f.run('split_screen', { clipIds: [wide, still] });
    f.run('split_clip', { at: 2, clipIds: [wide] });
    expect(splitsIn(f.project, f.seq)).toHaveLength(2);
    const [, later] = f.track('main').clips;
    f.run('join_clips', { clipIds: [wide, later!.id] });
    expect(splitsIn(f.project, f.seq).map((s) => s.parts.map((p) => span(p.clip)))).toEqual([[[0, 180], [0, 180]]]);
    expect(checkSequence(f.seq, f.project)).toEqual([]);
  });
});
