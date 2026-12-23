import { describe, expect, it } from 'vitest';
import { makeAsset } from '../defaults';
import { makeLayer } from '../evaluate';
import { undo } from '../history';
import { layerBox } from '../layout';
import { heldIn, lookToKeep, onwardFrom, stillOf, type Onward, type Wish } from '../onward';
import { playMend } from '../repair';
import { clipEnd, sequenceDuration, sourceTimeAt, transitionWindows } from '../timeline';
import type { Clip, Project } from '../types';
import { Editor } from './testing';

const without = (project: Project): string => JSON.stringify({ ...project, updatedAt: 0 });

/** Two shots of two seconds that touch at 2 s, from different places of one file. The first ends where the file does, if that is wanted. */
function cut(options: { atEnd?: boolean } = {}): { e: Editor; a: string; b: string } {
  const e = new Editor();
  const a = e.run('add_clip', { assetId: 'ast_wide', ...(options.atEnd ? { from: 58, to: 60 } : { to: 2 }) }).clipId;
  const b = e.run('add_clip', { assetId: 'ast_wide', from: 20, to: 22 }).clipId;
  return { e, a, b };
}

/** Orders a shot of so many seconds, gives it its place, and has it arrive in that length or in another one. */
function film(e: Editor, clipId: string, wish: Wish, ordered: number, came = ordered): { plan: Onward; shot: Clip } {
  const plan = onwardFrom(e.seq, clipId, wish)!;
  const { clipId: id } = e.run('lay_after', { clipId, ...wish, ...playMend(plan, ordered), making: { jobId: 'job_1', name: 'New shot', ...(plan.last === null ? {} : { seconds: ordered }) } });
  e.project = { ...e.project, assets: { ...e.project.assets, ast_made: makeAsset({ id: 'ast_made', kind: 'video', name: 'New shot', duration: came, width: 1920, height: 1080, fps: 24, hasAudio: true }) } };
  e.run('resolve_job', { jobId: 'job_1', assetId: 'ast_made' });
  return { plan, shot: e.clip(id) };
}
/** Second of the new shot that belongs to a frame of the timeline. */
const shown = (shot: Clip, frame: number): number => sourceTimeAt(shot, frame - shot.start, 30);

describe('a new shot between two others', () => {
  it('makes room and goes from the last picture of the one to the first of the other, however long it turned out', () => {
    for (const came of [5, 5.4, 4.2]) {
      const { e, a, b } = cut();
      const { plan, shot } = film(e, a, { way: 'room', seconds: 3, arrives: true }, 5, came);
      expect(plan).toMatchObject({ at: 2, duration: 3, first: 59, last: 60 });
      expect(e.layout('main')).toEqual([[0, 60], [60, 150], [150, 210]]);
      expect(e.clip(b)).toMatchObject({ start: 150, sourceIn: 20 });
      // One frame before it lies the picture it goes on from, one behind it the one it arrives at.
      expect(shown(shot, 59)).toBeLessThan(0.1);
      expect(shown(shot, 150)).toBeGreaterThan(came - 0.1);
      expect(shown(shot, 150)).toBeLessThan(came);
    }
  });

  it('is one step back, and shows its place while it is being made', () => {
    const { e, a } = cut();
    const before = without(e.project);
    const { clipId } = e.run('lay_after', { clipId: a, way: 'room', seconds: 3, arrives: true, making: { jobId: 'job_1', name: 'New shot', seconds: 5 } });
    expect(e.clip(clipId)).toMatchObject({ kind: 'video', pendingJobId: 'job_1', name: 'New shot', audio: { muted: true } });
    expect(e.clip(clipId).fill).toBeTruthy();
    expect(without(undo(e.project, e.history)!.project)).toBe(before);
  });

  it('takes the place of what stood at the cut: a transition, an exit and an entrance', () => {
    const { e, a, b } = cut();
    e.run('set_transition', { clipIds: [b], type: 'dissolve', seconds: 0.5 });
    e.run('set_motion', { clipIds: [a], out: { id: 'fade' } });
    e.run('set_motion', { clipIds: [b], in: { id: 'fade' } });
    film(e, a, { way: 'room', seconds: 3, arrives: true }, 5);
    expect(e.clip(a)).not.toHaveProperty('motionOut');
    for (const key of ['motionIn', 'transitionIn']) expect(e.clip(b)).not.toHaveProperty(key);
  });

  it('moves everything behind it, and leaves what runs over the cut in one piece', () => {
    const { e, a, b } = cut();
    const title = e.run('add_text', { text: 'Now', at: 2.5, duration: 1 }).clipId;
    const over = e.run('add_text', { text: 'Both', at: 1, duration: 2 }).clipId;
    const music = e.run('add_clip', { assetId: 'ast_music', at: 0, to: 4, role: 'music' }).clipId;
    // The sound of the second shot is heard half a second before its picture.
    const sound = e.run('detach_audio', { clipId: b }).clipId;
    e.run('link_clips', { clipIds: [sound, b], action: 'unlink' });
    e.run('trim_clip', { clipId: sound, start: 1.5 });
    e.run('link_clips', { clipIds: [sound, b], action: 'link' });
    film(e, a, { way: 'room', seconds: 3, arrives: true }, 5);
    expect([e.clip(title).start, e.clip(over).start, e.clip(over).duration]).toEqual([165, 30, 60]);
    expect(e.clip(sound).start).toBe(e.clip(b).start - 15);
    // Music that ended with the video still does.
    expect(e.clip(music)).toMatchObject({ start: 0, duration: 210 });
    expect(sequenceDuration(e.seq)).toBe(210);
  });

  it('works the same on a main track that is kept closed', () => {
    const { e, a, b } = cut();
    const title = e.run('add_text', { text: 'Now', at: 2.5, duration: 1 }).clipId;
    e.run('keep_closed_up', { on: true });
    film(e, a, { way: 'room', seconds: 3, arrives: true }, 5);
    expect([e.clip(b).start, e.clip(title).start]).toEqual([150, 165]);
  });

  it('lies half over each of them without moving anything', () => {
    const { e, a, b } = cut();
    const before = e.layout('main');
    const { plan, shot } = film(e, a, { way: 'cover', seconds: 1, arrives: true }, 3);
    expect(plan).toMatchObject({ first: 44, last: 75 });
    expect([shot.start, clipEnd(shot)]).toEqual([45, 75]);
    expect(e.layout('main')).toEqual(before);
    expect(e.track('broll').clips.map((c) => c.id)).toEqual([shot.id]);
    expect(shown(shot, 44)).toBeLessThan(0.1);
    expect(shown(shot, 75)).toBeGreaterThan(2.9);
    expect([e.clip(a).audio.muted, e.clip(b).audio.muted, shot.audio.muted]).toEqual([false, false, true]);
  });

  it('leaves a picture of both, and covers a transition that is there', () => {
    const { e, a, b } = cut();
    e.run('trim_clip', { clipId: a, end: 0.5, ripple: 'all' });
    expect(onwardFrom(e.seq, a, { way: 'cover', seconds: 1.5, arrives: true })).toMatchObject({ first: 0, last: 46 });
    expect(onwardFrom(e.seq, a, { way: 'cover', seconds: 60, arrives: true })).toMatchObject({ first: 0, last: 74 });
    e.run('set_transition', { clipIds: [b], type: 'dissolve', seconds: 0.6 });
    expect(onwardFrom(e.seq, a, { way: 'cover', seconds: 0.2, arrives: true })).toMatchObject({ first: 5, last: 24 });
  });

  it('needs something to arrive at', () => {
    const { e, b } = cut();
    expect(onwardFrom(e.seq, b, { way: 'room', seconds: 2, arrives: true })).toBeNull();
    expect(() => e.run('lay_after', { clipId: b, way: 'room', seconds: 2, arrives: true, assetId: 'ast_tall' })).toThrow('Nothing follows');
  });
});

describe('a shot that goes on', () => {
  it('adds as much as is wanted at the end, and what stood there stands at its end', () => {
    const { e, a, b } = cut();
    e.run('set_clip', { clipIds: [b], beat: 'cta' });
    e.run('set_transition', { clipIds: [b], type: 'dissolve', seconds: 0.5, where: 'end' });
    const { plan, shot } = film(e, b, { way: 'room', seconds: 2 }, 5);
    expect(plan).toMatchObject({ at: 4, duration: 2, last: null });
    expect(shot).toMatchObject({ start: 120, duration: 60, speed: 1, beat: 'cta', transitionOut: { type: 'dissolve' } });
    expect(shown(shot, 119)).toBeLessThan(0.05);
    expect(e.clip(b)).not.toHaveProperty('transitionOut');
    expect(e.clip(a).duration).toBe(60);
  });

  it('uses the space that is free before it moves anything', () => {
    const { e, a, b } = cut();
    e.run('move_clips', { clipIds: [b], to: 3 });
    film(e, a, { way: 'room', seconds: 1 }, 5);
    expect(e.clip(b).start).toBe(90);
    e.run('delete_clips', { clipIds: [e.track('main').clips[1]!.id] });
    film(e, a, { way: 'room', seconds: 2.5 }, 5);
    expect(e.clip(b).start).toBe(135);
  });

  it('lies over what follows, and a transition between the two comes after it then', () => {
    const { e, a, b } = cut();
    e.run('set_transition', { clipIds: [b], type: 'dissolve', seconds: 0.5 });
    const { shot } = film(e, a, { way: 'cover', seconds: 1 }, 5);
    expect([shot.start, clipEnd(shot), e.clip(b).start]).toEqual([60, 90, 60]);
    expect(shot.transitionOut?.type).toBe('dissolve');
    expect(e.clip(b)).not.toHaveProperty('transitionIn');
  });

  it('makes no room on a track whose clips are timed to the ones below', () => {
    const { e, a } = cut();
    for (const at of [0.5, 1.5]) e.run('add_clip', { assetId: 'ast_tall', at, to: 1, role: 'broll', mode: 'overwrite' });
    const { id } = e.track('broll').clips[0]!;
    expect(() => e.run('lay_after', { clipId: id, way: 'room', seconds: 2, assetId: 'ast_wide' })).toThrow('Only the main track makes room');
    const { shot } = film(e, id, { way: 'cover', seconds: 2 }, 5);
    expect(shot.start).toBe(45);
    expect(e.clip(a).start).toBe(0);
    const last = e.track('broll').clips.at(-1)!;
    expect(film(e, last.id, { way: 'room', seconds: 2 }, 5).shot.start).toBe(clipEnd(last));
  });

  it('is only as long as footage that is there already', () => {
    const { e, b } = cut();
    e.run('lay_after', { clipId: b, way: 'room', seconds: 9, assetId: 'ast_tall', from: 6 });
    expect(sequenceDuration(e.seq)).toBe(240);
    expect(e.lastNotes.join(' ')).toContain('ends after 4.0 s');
  });
});

describe('pictures for a transition', () => {
  it('knows for how many frames a clip stands still in it', () => {
    const { e, b } = cut({ atEnd: true });
    e.run('set_transition', { clipIds: [b], type: 'dissolve', seconds: 1 });
    const window = () => transitionWindows(e.track('main'))[0]!;
    expect(heldIn(window(), e.project, 30)).toEqual({ before: 15, after: 0 });
    e.run('set_transition', { clipIds: [b], type: 'dissolve', seconds: 1, align: 'end' });
    expect(heldIn(window(), e.project, 30).before).toBe(0);
  });

  it('films them, changes no time, and keeps all of the sound', () => {
    for (const align of ['center', 'start'] as const) for (const seconds of [1, 0.5, 0.9]) {
      const { e, a, b } = cut({ atEnd: true });
      e.run('set_transition', { clipIds: [b], type: 'dissolve', seconds, align });
      const was = transitionWindows(e.track('main'))[0]!;
      const { plan, shot } = film(e, a, { way: 'blend' }, 3);
      const [now] = transitionWindows(e.track('main'));
      expect([now!.start, now!.end, now!.from!.id, e.clip(b).start]).toEqual([was.start, was.end, shot.id, 60]);
      expect(heldIn(now!, e.project, 30)).toEqual({ before: 0, after: 0 });
      expect(plan.seconds).toBeLessThanOrEqual(3);
      expect(shown(shot, shot.start - 1)).toBeLessThan(0.05);
      const [sound] = e.track('voice').clips;
      expect(sound).toMatchObject({ start: 0, duration: 60, audio: { muted: false } });
      expect(e.clip(a).audio.muted).toBe(true);
      expect(sequenceDuration(e.seq)).toBe(120);
    }
  });

  it('has nothing to film without a transition that goes on after the cut', () => {
    const { e, a, b } = cut({ atEnd: true });
    expect(onwardFrom(e.seq, a, { way: 'blend' })).toBeNull();
    e.run('set_transition', { clipIds: [b], type: 'dissolve', seconds: 1, align: 'end' });
    expect(onwardFrom(e.seq, a, { way: 'blend' })).toBeNull();
    expect(() => e.run('lay_after', { clipId: a, way: 'blend', assetId: 'ast_tall' })).toThrow('no transition');
  });

  it('comes to a longer shot from the shot itself', () => {
    const { e, a, b } = cut({ atEnd: true });
    e.run('set_transition', { clipIds: [b], type: 'dissolve', seconds: 1 });
    // A second is seen on its own, and for half a second it blends into the next one.
    expect(onwardFrom(e.seq, a, { way: 'room', seconds: 1 })!.seconds).toBeCloseTo((30 + 15 + 1) / 30, 5);
    const { shot } = film(e, a, { way: 'room', seconds: 1 }, 3);
    expect(e.clip(b).start).toBe(clipEnd(shot));
    expect(heldIn(transitionWindows(e.track('main'))[0]!, e.project, 30)).toEqual({ before: 0, after: 0 });
  });
});

describe('what a new shot looks like', () => {
  const both = (a: number, b: number) => ({ first: a, last: b });

  it('looks like both when they look the same, and then their files are gone on from', () => {
    const { e, a, b } = cut();
    e.run('set_clip', { clipIds: [a, b], scale: 1.3, x: 0.1 });
    e.run('add_effect', { clipIds: [a, b], type: 'vignette' });
    expect(lookToKeep(e.project, e.seq, a, both(59, 60))).toMatchObject({ transform: { scale: 1.3, x: 0.1 } });
    e.run('set_clip', { clipIds: [b], x: 0 });
    expect(lookToKeep(e.project, e.seq, a, both(59, 60))).toBeNull();
    // On its own it only has to look like the one it goes on from.
    expect(lookToKeep(e.project, e.seq, a, { first: 59, last: null })).not.toBeNull();
  });

  it('cannot look like two files of different shapes, or like a cut out one', () => {
    const { e, a, b } = cut();
    e.run('replace_media', { clipIds: [b], assetId: 'ast_tall' });
    expect(lookToKeep(e.project, e.seq, a, both(59, 60))).toBeNull();
    e.project = { ...e.project, assets: { ...e.project.assets, ast_wide: { ...e.project.assets.ast_wide!, hasAlpha: true } } };
    expect(lookToKeep(e.project, e.seq, a, { first: 59, last: null })).toBeNull();
  });

  it('stands where a camera move and an animation have brought the clip', () => {
    const { e, a } = cut();
    e.run('set_motion', { clipIds: [a], loop: { id: 'push-in' } });
    e.run('set_keyframes', { clipId: a, path: 'transform.x', keys: [{ t: 0, v: 0 }, { t: 2, v: 0.2 }] });
    const size = { width: 1920, height: 1080 };
    const clip = e.clip(a);
    const still = stillOf(clip, 59);
    const [moving, standing] = [clip, still].map((c) => layerBox(makeLayer(c, e.track('main'), 59, 30), size, e.seq));
    expect(standing).toEqual(moving);
    expect(standing!.width).toBeGreaterThan(size.width);
    expect(still.keyframes).toEqual({});
  });
});
