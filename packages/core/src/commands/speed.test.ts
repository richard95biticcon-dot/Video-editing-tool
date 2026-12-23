import { describe, expect, it } from 'vitest';
import { undo } from '../history';
import { tempoOf } from '../tempo';
import { clipEnd, sequenceDuration, sourceTimeAt } from '../timeline';
import type { Clip } from '../types';
import { Editor } from './testing';

const at = (clip: Clip): [number, number] => [clip.start, clipEnd(clip)];
/** What a clip has reached at a frame of the timeline, in seconds of its file. */
const heard = (clip: Clip, frame: number) => sourceTimeAt(clip, frame - clip.start, 30);

/** Three shots of 4 seconds, the sound of the second in a track of its own, beginning half a second before its picture and ending one after it. */
function cut(): { e: Editor; ids: string[]; sound: string } {
  const e = new Editor();
  const ids = [0, 10, 20].map((from) => e.run('add_clip', { assetId: 'ast_wide', from: from + 1, to: from + 5, mode: 'append' }).clipId);
  const sound = e.run('detach_audio', { clipId: ids[1], linked: false }).clipId;
  e.run('trim_clip', { clipId: sound, startBy: -0.5, endBy: 1 });
  e.run('link_clips', { clipIds: [ids[1], sound], action: 'link' });
  return { e, ids, sound };
}

describe('the speed of a clip', () => {
  it('carries its sound along, also where that begins before the picture and ends after it', () => {
    const { e, ids, sound } = cut();
    expect([at(e.clip(ids[1]!)), at(e.clip(sound))]).toEqual([[120, 240], [105, 270]]);
    const steps = e.history.past.length;
    const before = JSON.stringify(e.seq);
    e.run('set_speed', { clipId: ids[1], speed: 2 });
    // Half as long, on either side of the picture as well.
    expect([at(e.clip(ids[1]!)), at(e.clip(sound)), at(e.clip(ids[2]!))]).toEqual([[120, 180], [113, 195], [180, 300]]);
    for (const frame of [122, 150, 178]) expect(heard(e.clip(sound), frame)).toBeCloseTo(heard(e.clip(ids[1]!), frame), 1);
    let state = { project: e.project, history: e.history };
    while (state.history.past.length > steps) state = undo(state.project, state.history)!;
    expect(JSON.stringify(state.project.sequences[e.seq.id])).toBe(before);
  });

  it('is the same whether the picture or its sound is asked', () => {
    for (const input of [{ speed: 1.5 }, { ramp: 'hero' }, { speed: 0.8, keep: 'duration' }]) {
      const [a, b] = [cut(), cut()];
      a.e.run('set_speed', { clipId: a.ids[1], ...input });
      b.e.run('set_speed', { clipId: b.sound, ...input });
      for (const pick of [(c: typeof a) => c.ids[1]!, (c: typeof a) => c.ids[2]!, (c: typeof a) => c.sound]) expect(at(a.e.clip(pick(a)))).toEqual(at(b.e.clip(pick(b))));
      for (const share of [0.1, 0.4, 0.6, 0.9]) {
        const frame = Math.round(a.e.clip(a.ids[1]!).start + share * a.e.clip(a.ids[1]!).duration);
        expect(heard(a.e.clip(a.sound), frame)).toBeCloseTo(heard(a.e.clip(a.ids[1]!), frame), 1);
      }
    }
  });

  it('turned round keeps picture and sound together', () => {
    const { e, ids, sound } = cut();
    e.run('set_speed', { clipId: ids[1], reversed: true });
    for (const frame of [130, 180, 230]) expect(heard(e.clip(sound), frame)).toBeCloseTo(heard(e.clip(ids[1]!), frame), 1);
  });

  it('fills the same place with other footage when it is asked to keep its length', () => {
    const { e, ids, sound } = cut();
    e.run('set_speed', { clipId: ids[1], speed: 1.5, keep: 'duration' });
    expect([at(e.clip(ids[1]!)), at(e.clip(ids[2]!))]).toEqual([[120, 240], [240, 360]]);
    expect(heard(e.clip(sound), 200)).toBeCloseTo(heard(e.clip(ids[1]!), 200), 1);
  });

  it('lets a title over a later shot go along with it, and one over another shot stay', () => {
    const { e, ids } = cut();
    const [first, last] = [0.5, 9].map((second) => e.run('add_text', { text: `At ${second}`, at: second, duration: 1 }).clipId) as [string, string];
    e.run('set_speed', { clipId: ids[1], speed: 2 });
    expect([e.clip(first).start, e.clip(last).start]).toEqual([15, 210]);
    e.run('set_speed', { clipId: ids[1], speed: 1, ripple: 'none' });
    expect(e.clip(last).start).toBe(210);
    expect(e.lastNotes.join()).toContain('Use ripple "all"');
  });

  it('is shared by everything that is stretched', () => {
    const { e, ids, sound } = cut();
    e.run('set_keyframes', { clipId: ids[1], path: 'opacity', keys: [{ t: 0, v: 0 }, { t: 2, v: 1 }] });
    e.run('stretch_clip', { clipId: ids[1], seconds: 2, ripple: 'all' });
    expect(e.clip(ids[1]!).keyframes.opacity!.map((k) => k.t)).toEqual([0, 30]);
    expect(heard(e.clip(sound), 150)).toBeCloseTo(heard(e.clip(ids[1]!), 150), 1);
    expect(e.clip(ids[2]!).start).toBe(180);
  });
});

describe('the pace of a whole video', () => {
  /** Two shots with a title over the cut, a whoosh on it, and music under all of it. */
  function film(): { e: Editor; ids: string[]; title: string; music: string; whoosh: string } {
    const e = new Editor();
    const ids = [0, 10].map((from) => e.run('add_clip', { assetId: 'ast_wide', from, to: from + 6, mode: 'append' }).clipId);
    const title = e.run('add_text', { text: 'New', at: 5, duration: 2 }).clipId;
    e.run('set_motion', { clipIds: [title], in: { id: 'fade', seconds: 0.4 } });
    e.run('set_keyframes', { clipId: title, path: 'transform.scale', keys: [{ t: 0, v: 1 }, { t: 1, v: 1.2 }] });
    e.run('set_transition', { clipIds: [ids[1]], type: 'dissolve', seconds: 0.4 });
    const music = e.run('add_clip', { assetId: 'ast_music', at: 0, to: 12, role: 'music' }).clipId;
    const whoosh = e.run('add_clip', { assetId: 'ast_voice', at: 5.6, from: 0, to: 1, role: 'sfx' }).clipId;
    e.run('add_marker', { at: 8, name: 'Here' });
    return { e, ids, title, music, whoosh };
  }

  it('keeps every cut, title and movement in step', () => {
    const { e, ids, title } = film();
    expect(e.run('set_pace', { by: 1.25 })).toEqual({ seconds: 9.6, was: 12 });
    expect([at(e.clip(ids[0]!)), at(e.clip(ids[1]!)), at(e.clip(title))]).toEqual([[0, 144], [144, 288], [120, 168]]);
    expect(e.clip(ids[1]!)).toMatchObject({ speed: 1.25, sourceIn: 10, preservePitch: true });
    expect(e.clip(ids[1]!).transitionIn!.duration).toBe(10);
    expect(e.clip(title)).toMatchObject({ motionIn: { duration: 10 }, keyframes: { 'transform.scale': [{ t: 0 }, { t: 24 }] } });
    expect(e.seq.markers[0]!.at).toBe(192);
  });

  it('leaves music and sound effects at their own speed: the effect stays on its cut, the music ends with the video', () => {
    const { e, music, whoosh } = film();
    e.run('set_pace', { by: 1.25 });
    // It was cut off with the video before, so nothing is new about it and nobody is told.
    expect(e.clip(music)).toMatchObject({ speed: 1, start: 0, duration: 288, audio: { fadeOut: 0 } });
    expect(e.lastNotes).toEqual([]);
    // It began 12 frames before the cut and still does.
    expect(e.clip(whoosh)).toMatchObject({ speed: 1, start: 132, duration: 30 });
  });

  it('goes back to exactly what it was', () => {
    const { e, ids, title, music } = film();
    const before = [...ids, title, music].map((id) => [at(e.clip(id)), e.clip(id).speed]);
    e.run('set_pace', { by: 1.25 });
    e.run('set_pace', { by: 0.8 });
    expect([...ids, title, music].map((id) => [at(e.clip(id)), e.clip(id).speed])).toEqual(before);
    e.run('set_pace', { to: 1.5 });
    e.run('set_pace', { to: 1 });
    expect([...ids, title, music].map((id) => [at(e.clip(id)), e.clip(id).speed])).toEqual(before);
  });

  it('is measured against the recordings, and a shot in slow motion does not count', () => {
    const { e, ids } = film();
    expect(tempoOf(e.seq)).toBe(1);
    e.run('set_speed', { clipId: ids[1], speed: 0.5, keep: 'duration' });
    e.run('add_clip', { assetId: 'ast_wide', from: 20, to: 23, mode: 'append' });
    e.run('set_pace', { to: 1.2 });
    expect([tempoOf(e.seq), e.clip(ids[1]!).speed]).toEqual([1.2, 0.6]);
    const length = sequenceDuration(e.seq);
    // Nothing happens when it plays at that pace already, and one way of saying it is enough.
    e.run('set_pace', { to: 1.2 });
    expect(sequenceDuration(e.seq)).toBe(length);
    expect(() => e.run('set_pace', {})).toThrow(/in one way/);
    expect(() => e.run('set_pace', { by: 1.1, to: 1.2 })).toThrow(/in one way/);
    const titles = new Editor();
    titles.run('add_text', { text: 'Only words', at: 0, duration: 3 });
    expect(tempoOf(titles.seq)).toBeNull();
    expect(() => titles.run('set_pace', { to: 1.2 })).toThrow(/pictures and titles/);
    expect(titles.run('set_pace', { by: 1.5 })).toEqual({ seconds: 2, was: 3 });
  });

  it('brings a video to a length, and says how much has to go first when that would sound hurried', () => {
    const { e } = film();
    expect(e.run('set_pace', { seconds: 10 })).toEqual({ seconds: 10, was: 12 });
    // What was made faster before counts too: 1.2 times 1.25 is too much.
    const refused = () => { try { e.run('set_pace', { seconds: 8 }); } catch (error) { return error as { message: string; hint: string }; } };
    expect(refused()).toMatchObject({ message: 'It lasts 10.0 s. To last 8 s it would play at 1.50 times its own speed.', hint: 'Cut about 2.0 s first, then call this again.' });
    expect(() => e.run('set_pace', { by: 1.1, seconds: 9 })).toThrow(/in one way/);
  });

  it('keeps music that begins and ends at certain moments on them, with what was drawn on it, and lets an own ending ring out', () => {
    const e = new Editor();
    e.run('add_clip', { assetId: 'ast_wide', from: 0, to: 40 });
    const intro = e.run('add_clip', { assetId: 'ast_music', at: 0, from: 0, to: 5, role: 'music' }).clipId;
    const rest = e.run('add_clip', { assetId: 'ast_music', at: 10, from: 0, to: 30, role: 'music' }).clipId;
    e.run('set_keyframes', { clipId: rest, path: 'audio.volume', keys: [{ t: 5, v: 0 }, { t: 6, v: -20 }] });
    e.run('set_pace', { by: 1.25 });
    // 5 and 15 seconds into the video are 4 and 12 now. The song had 30 seconds and the video leaves it 24.
    expect([at(e.clip(intro)), at(e.clip(rest))]).toEqual([[0, 120], [240, 960]]);
    expect(e.clip(rest).keyframes['audio.volume']!.map((k) => k.t + 240)).toEqual([360, 384]);
    expect(e.clip(rest).audio.fadeOut).toBe(45);
    expect(e.lastNotes.join()).toContain('"Cut the music to fit"');
    e.run('set_pace', { by: 1 / 1.25 });
    expect(at(e.clip(intro))).toEqual([0, 150]);
  });

  it('tells the AI by the names of its tools', () => {
    const e = new Editor();
    e.run('add_clip', { assetId: 'ast_wide', from: 0, to: 30 });
    e.run('add_clip', { assetId: 'ast_music', at: 0, role: 'music' });
    e.run('set_pace', { by: 1.2 }, { actor: 'ai' });
    expect(e.lastNotes.join()).toContain('fit_music');
  });

  it('says when music ends too soon, that a locked track is in the way, and that there is nothing yet', () => {
    const { e } = film();
    // The file has 30 seconds of music. The video lasts 32 at this pace.
    e.run('set_pace', { by: 0.75 });
    expect(e.lastNotes.join()).not.toContain('music');
    e.run('set_pace', { by: 0.5 });
    expect(e.lastNotes.join()).toMatch(/The music is over 2 s before the video/);
    e.run('set_track', { trackId: e.track('overlay').id, locked: true });
    expect(() => e.run('set_pace', { by: 1.1 })).toThrow(/is locked/);
    expect(() => new Editor().run('set_pace', { by: 1.1 })).toThrow(/nothing on the timeline/);
  });

  it('reaches the words of captions, and never lets two clips lie over each other after rounding', () => {
    const e = new Editor();
    for (let i = 0; i < 40; i++) e.run('add_clip', { assetId: 'ast_wide', from: i, to: i + 0.1 + (i % 3) * 0.1, mode: 'append' });
    e.run('write_captions', { lines: [{ text: 'one two', start: 0, end: 2 }, { text: 'three', start: 2, end: 3 }] });
    for (const by of [1.37, 1.21, 0.83, 2.9]) {
      e.run('set_pace', { by });
      for (const { clips } of e.seq.tracks) clips.forEach((clip, i) => expect(clip.start).toBeGreaterThanOrEqual(i ? clipEnd(clips[i - 1]!) : 0));
    }
    expect(e.track('captions').clips[0]!.caption!.words[1]!.end).toBeCloseTo(2 / (1.37 * 1.21 * 0.83 * 2.9), 3);
  });
});
