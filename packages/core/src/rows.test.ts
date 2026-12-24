import { describe, expect, it } from 'vitest';
import { Editor } from './commands/testing';
import { clipsOf, cut, film, moment } from './commands/testingTalk';
import { outOfStep } from './inStep';
import { checkSequence, clipEnd } from './timeline';
import type { Clip } from './types';

/** A talk, heard by one microphone. Over its second shot lies something else that is heard there instead, on the same track as the talk. */
function covered(closed: boolean) {
  const e = film();
  cut(e);
  if (closed) e.run('keep_closed_up', { on: true });
  const shots = e.track('main').clips.map((c) => c.id);
  const said = clipsOf(e, 'anna').find((c) => c.linkId === e.clip(shots[1]!).linkId)!;
  e.run('delete_clips', { clipIds: [said.id], ripple: 'none', alone: true });
  const { clipId } = e.run('add_clip', { assetId: 'ast_wide', from: 2, to: 6, at: 4, role: 'broll' });
  const { clipId: soundId } = e.run('detach_audio', { clipId });
  return { e, shots, clipId, soundId };
}

/** By how many frames the microphone is beside the pictures of its shots, at most. */
const beside = (e: Editor): number => Math.max(...clipsOf(e, 'anna').map((sound) => {
  const shot = e.track('main').clips.find((c) => c.linkId === sound.linkId)!;
  return Math.abs((moment(e, shot, shot.start) - moment(e, sound, sound.start)) * 30 - shot.start + sound.start);
}));
const span = (c: Clip): number[] => [c.start, clipEnd(c)];

describe.each([['with gaps', false], ['kept without gaps', true]])('a clip over a talk %s', (_, closed) => {
  it.each<[string, object, number[], number[]?]>([
    ['trim_clip', { endBy: -1, ripple: 'all' }, [120, 210]],
    ['trim_clip', { startBy: 1, ripple: 'all' }, [150, 240]],
    ['trim_clip', { endBy: 1, ripple: 'all' }, [120, 240]],
    ['set_speed', { speed: 2 }, [120, 180]],
    // The picture goes on over the next shot, and what is said there is heard.
    ['set_speed', { speed: 0.5 }, [120, 360], [120, 240]],
    ['stretch_clip', { end: 6 }, [120, 180]],
    ['stretch_clip', { end: 6, ripple: 'all' }, [120, 180]],
    ['delete_clips', { ripple: 'all' }, []],
  ])('leaves every voice beside its picture: %s %j', (name, input, seen, heard = seen) => {
    const { e, shots, clipId, soundId } = covered(closed);
    const main = e.track('main').clips.map(span);
    expect(beside(e)).toBeLessThan(1.01);
    e.run(name, { ...(name === 'delete_clips' ? { clipIds: [clipId] } : { clipId }), ...input });
    expect(beside(e)).toBeLessThan(1.01);
    expect([e.track('main').clips.map((c) => c.id), e.track('main').clips.map(span)]).toEqual([shots, main]);
    expect(clipsOf(e, 'ast_wide').map((c) => [c.id, span(c)])).toEqual(seen.length ? [[clipId, seen], [soundId, heard]] : []);
    expect(checkSequence(e.seq, e.project)).toEqual([]);
  });

  it('says why it gets no longer there', () => {
    const { e, clipId } = covered(closed);
    e.run('trim_clip', { clipId, endBy: 1, ripple: 'all' });
    expect(e.lastNotes).toEqual(['Stopped at the end of the available media or at the neighbouring clip.']);
    e.run('stretch_clip', { clipId, seconds: 6 });
    expect(e.lastNotes).toEqual(['Stopped at the neighbouring clip.']);
  });
});

describe.each([['with gaps', false], ['kept without gaps', true]])('a shot of a talk %s, over whose end something else is seen and heard', (_, closed) => {
  function ended() {
    const e = film();
    cut(e);
    if (closed) e.run('keep_closed_up', { on: true });
    const shotId = e.track('main').clips[1]!.id;
    const said = clipsOf(e, 'anna').find((c) => c.linkId === e.clip(shotId).linkId)!;
    e.run('trim_clip', { clipId: said.id, endBy: -2, alone: true });
    const { clipId } = e.run('add_clip', { assetId: 'ast_wide', from: 2, to: 4, at: 6, role: 'broll' });
    const { clipId: soundId } = e.run('detach_audio', { clipId });
    return { e, ids: { shot: shotId, own: said.id, over: clipId, its: soundId } };
  }

  it.each<[object, Record<'shot' | 'own' | 'over', number[] | null>]>([
    [{ endBy: -1 }, { shot: [120, 210], own: [120, 180], over: [180, 210] }],
    [{ endBy: 1 }, { shot: [120, 270], own: [120, 180], over: [180, 270] }],
    [{ startBy: 1 }, { shot: [120, 210], own: [120, 150], over: [150, 210] }],
    // Nothing is left of what was heard of the shot itself.
    [{ startBy: 3 }, { shot: [120, 150], own: null, over: [120, 150] }],
  ])('is trimmed there with that picture, whose sound goes along, and keeps its own sound: %j', (input, { shot, own, over }) => {
    const { e, ids } = ended();
    e.run('trim_clip', { clipId: ids.shot, ...input, ripple: 'all' });
    const all = e.seq.tracks.flatMap((t) => t.clips);
    const spans = Object.fromEntries(Object.entries(ids).map(([name, id]) => [name, ((c) => (c ? span(c) : null))(all.find((c) => c.id === id))]));
    expect(spans).toEqual({ shot, own, over, its: over });
    expect(beside(e)).toBeLessThan(1.01);
    expect(outOfStep(e.seq).size).toBe(0);
    expect(checkSequence(e.seq, e.project)).toEqual([]);
  });
});

/** Clips of two seconds over one long shot, one right behind the other, each with its own sound on a track of their own. */
function row(count: number) {
  const e = new Editor();
  e.run('add_clip', { assetId: 'ast_wide', from: 0, to: 30 });
  const over = Array.from({ length: count }, (_, i) => e.run('add_clip', { assetId: 'ast_wide', from: 32 + 4 * i, to: 34 + 4 * i, at: 2 + 2 * i, trackId: e.track('broll').id }).clipId);
  const sounds = over.map((clipId) => e.run('detach_audio', { clipId }).clipId);
  const at = (ids: readonly string[]) => ids.map((id) => span(e.clip(id)));
  return { e, over, sounds, at };
}

describe('clips in a row over the story', () => {
  it('go with their sounds, by the same number of frames', () => {
    const { e, over, sounds, at } = row(3);
    // The second is heard half a second before it is seen.
    e.run('trim_clip', { clipId: sounds[0]!, endBy: -0.5, alone: true });
    e.run('trim_clip', { clipId: sounds[1]!, startBy: -0.5, alone: true });
    expect(at(sounds)).toEqual([[60, 105], [105, 180], [180, 240]]);
    e.run('trim_clip', { clipId: over[0]!, endBy: -1, ripple: 'all' });
    expect([at(over), at(sounds), outOfStep(e.seq).size]).toEqual([[[60, 90], [90, 150], [150, 210]], [[60, 75], [75, 150], [150, 210]], 0]);
    e.run('trim_clip', { clipId: over[0]!, endBy: 1, ripple: 'all' });
    expect([at(over), at(sounds), outOfStep(e.seq).size]).toEqual([[[60, 120], [120, 180], [180, 240]], [[60, 105], [105, 180], [180, 240]], 0]);
    e.run('delete_clips', { clipIds: [over[1]!], ripple: 'all' });
    expect([at([over[0]!, over[2]!]), at([sounds[0]!, sounds[2]!]), outOfStep(e.seq).size]).toEqual([[[60, 120], [120, 180]], [[60, 105], [120, 180]], 0]);
  });

  it('move only as far as there is room for all of what belongs together', () => {
    const { e, over, sounds, at } = row(3);
    // The sound of the first one goes on under half of the second, which is silent.
    e.run('delete_clips', { clipIds: [sounds[1]!], ripple: 'none', alone: true });
    e.run('trim_clip', { clipId: sounds[0]!, endBy: 1.5, alone: true });
    expect(at([sounds[0]!, sounds[2]!])).toEqual([[60, 165], [180, 240]]);
    e.run('delete_clips', { clipIds: [over[1]!], ripple: 'all' });
    // Closing the hole of two seconds would lay one voice over the other after half a second.
    expect([at([over[0]!, over[2]!]), at([sounds[0]!, sounds[2]!])]).toEqual([[[60, 120], [165, 225]], [[60, 165], [165, 225]]]);
    expect(outOfStep(e.seq).size).toBe(0);
  });

  it('leave a locked track alone, and stay with what lies there', () => {
    const { e, over, sounds, at } = row(3);
    e.run('set_track', { trackId: e.track('voice').id, locked: true });
    const heard = e.track('voice');
    expect(() => e.run('trim_clip', { clipId: over[0]!, endBy: -1, ripple: 'all' })).toThrow('Track "Voice" is locked.');
    e.run('trim_clip', { clipId: over[0]!, endBy: -1, ripple: 'all', alone: true });
    expect(at(over)).toEqual([[60, 90], [120, 180], [180, 240]]);
    e.run('delete_clips', { clipIds: [over[1]!], ripple: 'all', alone: true });
    expect(at([over[0]!, over[2]!])).toEqual([[60, 90], [180, 240]]);
    expect([e.track('voice'), sounds.length]).toEqual([heard, 3]);
  });
});

it('a sound leaves the same hole as its picture when that gets faster and nothing follows', () => {
  for (const [name, input] of [['set_speed', { speed: 2, ripple: 'none' }], ['stretch_clip', { end: 6 }]] as const) {
    const e = new Editor();
    const ids = [10, 20, 30].map((from) => e.run('add_clip', { assetId: 'ast_wide', from, to: from + 4 }).clipId);
    const sounds = ids.map((clipId) => e.run('detach_audio', { clipId }).clipId);
    e.run(name, { clipId: ids[1]!, ...input });
    expect(sounds.map((id) => span(e.clip(id)))).toEqual([[0, 120], [120, 180], [240, 360]]);
    expect(ids.map((id) => span(e.clip(id)))).toEqual([[0, 120], [120, 180], [240, 360]]);
  }
});
