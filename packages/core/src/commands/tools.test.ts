import { describe, expect, it } from 'vitest';
import { mainTrack } from '../closed';
import { describeAsset, describeLibrary, describeSequence } from '../describe';
import { undo } from '../history';
import { checkSequence, clipEnd, sourceSpan, sourceTimeAt } from '../timeline';
import type { Clip } from '../types';
import { CommandError, commandTools } from './index';
import { Editor, seeded } from './testing';

/** Three shots of two seconds from different places in the wide file, back to back on the main track. */
function threeShots(): { e: Editor; ids: string[] } {
  const e = new Editor();
  const ids = [10, 20, 30].map((from) => e.run('add_clip', { assetId: 'ast_wide', from, to: from + 2, mode: 'append' }).clipId);
  return { e, ids };
}

/** What a clip shows at its first and in its last frame, in seconds of the file. */
const shown = (clip: Clip) => [sourceTimeAt(clip, -0.5, 30), sourceTimeAt(clip, clip.duration - 0.5, 30)].map((s) => Math.round(s * 1000) / 1000);

describe('rate stretch', () => {
  it('shows the same footage in another length', () => {
    const { e, ids } = threeShots();
    e.run('set_keyframes', { clipId: ids[2], path: 'opacity', keys: [{ t: 0, v: 0 }, { t: 1, v: 1 }] });
    const out = e.run<{ end: number; speed: number }>('stretch_clip', { clipId: ids[2], end: 8 });
    expect(out).toMatchObject({ end: 8, speed: 0.5 });
    expect(shown(e.clip(ids[2]!))).toEqual([30, 32]);
    expect(e.clip(ids[2]!).keyframes.opacity!.map((k) => k.t)).toEqual([0, 60]);
  });

  it('keeps the right edge when the left one is dragged, and stops at the clip before', () => {
    const { e, ids } = threeShots();
    e.run('stretch_clip', { clipId: ids[1], start: 3 });
    expect(e.layout('main')).toEqual([[0, 60], [90, 120], [120, 180]]);
    expect(e.clip(ids[1]!).speed).toBe(2);
    e.run('stretch_clip', { clipId: ids[1], start: 0 });
    expect(e.layout('main')).toEqual([[0, 60], [60, 120], [120, 180]]);
    expect(e.lastNotes).toEqual(['Stopped at the neighbouring clip.']);
    expect(shown(e.clip(ids[1]!))).toEqual([20, 22]);
  });

  it('pushes later clips along only when they are meant to follow', () => {
    const { e, ids } = threeShots();
    e.run('stretch_clip', { clipId: ids[0], end: 4, ripple: 'track' });
    expect(e.layout('main')).toEqual([[0, 120], [120, 180], [180, 240]]);
    e.run('stretch_clip', { clipId: ids[0], seconds: 1, ripple: 'track' });
    expect(e.layout('main')).toEqual([[0, 30], [30, 90], [90, 150]]);
    expect(shown(e.clip(ids[0]!))).toEqual([10, 12]);
  });

  it('takes linked sound along in sync, also when it starts before the picture', () => {
    const { e, ids } = threeShots();
    const sound = e.run('detach_audio', { clipId: ids[2] }).clipId;
    e.run('link_clips', { clipIds: [ids[2], sound], action: 'unlink' });
    e.run('trim_clip', { clipId: sound, startBy: -1 });
    e.run('link_clips', { clipIds: [ids[2], sound], action: 'link' });
    e.run('stretch_clip', { clipId: ids[2], end: 8 });
    expect([e.clip(sound).start, clipEnd(e.clip(sound))]).toEqual([60, 240]);
    expect(shown(e.clip(sound))).toEqual([29, 32]);
    // The same moment of picture and sound is still at the same time.
    expect(sourceTimeAt(e.clip(sound), 90, 30)).toBeCloseTo(sourceTimeAt(e.clip(ids[2]!), 30, 30), 3);
  });

  it('stretches a speed ramp without showing other footage', () => {
    const { e, ids } = threeShots();
    e.run('set_speed', { clipId: ids[2], ramp: [{ t: 0, speed: 1 }, { t: 1, speed: 3 }] });
    const before = shown(e.clip(ids[2]!));
    const span = sourceSpan(e.clip(ids[2]!), 30);
    e.run('stretch_clip', { clipId: ids[2], seconds: 5 });
    expect(e.clip(ids[2]!).duration).toBe(150);
    expect(sourceSpan(e.clip(ids[2]!), 30)).toBeCloseTo(span, 6);
    expect(shown(e.clip(ids[2]!))[0]).toBe(before[0]);
  });

  it('stops at the fastest and the slowest speed there is', () => {
    const { e, ids } = threeShots();
    e.run('stretch_clip', { clipId: ids[2], seconds: 0.03 });
    expect(e.clip(ids[2]!).speed).toBeCloseTo(20, 6);
    expect(e.lastNotes).toEqual(['Stopped at 20x speed.']);
    e.run('stretch_clip', { clipId: ids[2], seconds: 500 });
    expect(e.clip(ids[2]!).speed).toBeCloseTo(0.05, 6);
    expect(e.lastNotes).toEqual(['Stopped at 0.05x speed.']);
  });

  it('only changes the length of what has no speed, and its movement with it', () => {
    const e = new Editor();
    const { clipId } = e.run('add_text', { text: 'Hello', at: 0, duration: 2 });
    e.run('set_keyframes', { clipId, path: 'opacity', keys: [{ t: 0, v: 0 }, { t: 2, v: 1 }] });
    e.run('stretch_clip', { clipId, seconds: 1 });
    expect(e.clip(clipId)).toMatchObject({ duration: 30, speed: 1 });
    expect(e.clip(clipId).keyframes.opacity!.map((k) => k.t)).toEqual([0, 30]);
  });

  it('wants to be told one thing', () => {
    const { e, ids } = threeShots();
    expect(() => e.run('stretch_clip', { clipId: ids[0] })).toThrow(CommandError);
    expect(() => e.run('stretch_clip', { clipId: ids[0], end: 4, seconds: 2 })).toThrow(CommandError);
    expect(() => e.run('stretch_clip', { clipId: ids[1], end: 1 })).toThrow('nothing of the clip');
  });
});

describe('extend edit', () => {
  it('moves the nearest cut of the main track to a time', () => {
    const { e } = threeShots();
    expect(e.run('extend_edit', { to: 2.5 })).toMatchObject({ cut: 2.5, was: 2 });
    expect(e.layout('main')).toEqual([[0, 75], [75, 120], [120, 180]]);
    e.run('extend_edit', { to: 3.5 });
    expect(e.layout('main')).toEqual([[0, 75], [75, 105], [105, 180]]);
  });

  it('looks only at the clips that are named, whatever is nearer', () => {
    const { e, ids } = threeShots();
    e.run('extend_edit', { to: 1.5, clipIds: [ids[2]!] });
    // The second clip keeps one frame: a cut never pushes another one away.
    expect(e.layout('main')).toEqual([[0, 60], [60, 61], [61, 180]]);
    expect(e.lastNotes[0]).toContain('Stopped at');
  });

  it('takes linked sound along that is cut at the same place, and leaves an overlapping one', () => {
    const { e, ids } = threeShots();
    const sounds = ids.map((clipId) => e.run('detach_audio', { clipId }).clipId);
    e.run('extend_edit', { to: 2.5 });
    expect(e.layout('voice')).toEqual([[0, 75], [75, 120], [120, 180]]);
    e.run('link_clips', { clipIds: [sounds[2]!], action: 'unlink' });
    e.run('roll_edit', { clipId: sounds[2], by: -0.5 });
    e.run('link_clips', { clipIds: [ids[2]!, sounds[2]!], action: 'link' });
    e.run('extend_edit', { to: 4.5 });
    expect(e.layout('main')).toEqual([[0, 75], [75, 135], [135, 180]]);
    expect(e.layout('voice')).toEqual([[0, 75], [75, 105], [105, 180]]);
  });

  it('trims or extends a free edge, up to the footage there is', () => {
    const e = new Editor();
    const { clipId } = e.run('add_clip', { assetId: 'ast_tall', at: 5, from: 2, to: 4 });
    e.run('extend_edit', { to: 4, clipIds: [clipId] });
    expect(e.layout('main')).toEqual([[120, 210]]);
    e.run('extend_edit', { to: 0, clipIds: [clipId] });
    expect(e.layout('main')).toEqual([[90, 210]]);
    expect(e.lastNotes[0]).toContain('Stopped at 0:03.0,');
    expect(() => e.run('extend_edit', { to: 0, clipIds: [clipId] })).toThrow('cannot go earlier');
    expect(() => e.run('extend_edit', { to: 3, clipIds: [clipId] })).toThrow('already at 0:03.0');
  });
});

describe('fit to fill', () => {
  it('fills the place exactly with all of the chosen footage', () => {
    const { e, ids } = threeShots();
    const out = e.run<{ clipId: string; speed: number }>('fit_to_fill', { assetId: 'ast_wide', from: 40, to: 46, start: 2, end: 4 });
    expect(out.speed).toBe(3);
    expect(e.layout('main')).toEqual([[0, 60], [60, 120], [120, 180]]);
    expect(e.track('main').clips.map((c) => c.id)).toEqual([ids[0], out.clipId, ids[2]]);
    expect(shown(e.clip(out.clipId))).toEqual([40, 46]);
  });

  it('says so when the footage would run too fast', () => {
    const e = new Editor();
    expect(() => e.run('fit_to_fill', { assetId: 'ast_wide', start: 0, end: 1 })).toThrow('would play at 60x speed');
    expect(() => e.run('fit_to_fill', { assetId: 'ast_wide', start: 1, end: 1 })).toThrow('has no length');
    e.run('fit_to_fill', { assetId: 'ast_still', start: 0, end: 7 });
    expect(e.track('main').clips[0]).toMatchObject({ duration: 210, speed: 1 });
  });
});

describe('subclips', () => {
  it('names parts of a file, changes and forgets them', () => {
    const e = new Editor();
    const { subclipId } = e.run<{ subclipId: string }>('save_subclip', { assetId: 'ast_wide', from: 12, to: 15, name: 'Opens the box' });
    expect(e.run('save_subclip', { assetId: 'ast_wide', from: 2, to: 5 })).toMatchObject({ name: 'wide' });
    expect(e.run('save_subclip', { assetId: 'ast_wide', from: 3, to: 90 })).toMatchObject({ name: 'wide 2', to: 60 });
    e.run('save_subclip', { assetId: 'ast_wide', subclipId, name: 'Opens it' });
    expect(e.project.assets.ast_wide!.subclips!.map((s) => [s.name, s.in, s.out])).toEqual([['wide', 2, 5], ['wide 2', 3, 60], ['Opens it', 12, 15]]);
    expect(describeAsset(e.project.assets.ast_wide!)).toContain('"Opens it" 12-15');
    expect(describeLibrary(e.project, { query: 'opens' })).toContain('ast_wide');
    e.run('remove_subclip', { assetId: 'ast_wide', subclipId });
    expect(e.project.assets.ast_wide!.subclips).toHaveLength(2);
    expect(() => e.run('save_subclip', { assetId: 'ast_still', from: 0, to: 1 })).toThrow('no length');
    expect(() => e.run('save_subclip', { assetId: 'ast_wide', from: 5, to: 5 })).toThrow('no length');
  });

  it('keeps them when the server reports the file again', () => {
    const e = new Editor();
    e.run('save_subclip', { assetId: 'ast_wide', from: 12, to: 15, name: 'Opens the box' });
    const { subclips: _mine, ...fromServer } = e.project.assets.ast_wide!;
    e.run('add_assets', { assets: [fromServer] });
    expect(e.project.assets.ast_wide!.subclips).toHaveLength(1);
  });
});

describe('the track that receives', () => {
  it('gets what is added without a place of its own', () => {
    const { e } = threeShots();
    const broll = e.run<{ trackId: string }>('add_track', { kind: 'video', name: 'Cutaways' }).trackId;
    e.run('set_target', { trackId: broll });
    expect(e.run('add_clip', { assetId: 'ast_tall', at: 1, mode: 'overwrite', to: 1 })).toMatchObject({ track: 'Cutaways', start: 1 });
    // A place that is named wins, and sound does not go on a picture track.
    expect(e.run('add_clip', { assetId: 'ast_tall', at: 9, role: 'main' })).toMatchObject({ track: 'Main' });
    expect(e.run('add_clip', { assetId: 'ast_voice', at: 0 })).toMatchObject({ track: 'Voice' });
    expect(describeSequence(e.project, e.seq)).toMatch(/"Cutaways" \(video, receives\)/);
  });

  it('is one for picture and one for sound', () => {
    const { e } = threeShots();
    const picture = [mainTrack(e.seq)!.id, e.run<{ trackId: string }>('add_track', { kind: 'video' }).trackId];
    const sound = e.run<{ trackId: string }>('add_track', { kind: 'audio' }).trackId;
    for (const trackId of [...picture, sound]) e.run('set_target', { trackId });
    expect(e.seq.tracks.filter((t) => t.target).map((t) => t.id)).toEqual([picture[1], sound]);
    e.run('set_target', { trackId: sound, on: false });
    expect(e.seq.tracks.filter((t) => t.target).map((t) => t.id)).toEqual([picture[1]]);
    // Choosing a track is no edit to undo.
    expect(e.history.past.at(-1)!.title).toBe('Add track');
  });

  it('is skipped while it is locked', () => {
    const { e } = threeShots();
    const trackId = e.run<{ trackId: string }>('add_track', { kind: 'video', name: 'Cutaways' }).trackId;
    e.run('set_target', { trackId });
    e.run('set_track', { trackId, locked: true });
    expect(e.run('add_clip', { assetId: 'ast_tall', at: 7 })).toMatchObject({ track: 'Main' });
  });
});

describe('a main track without gaps', () => {
  const overlay = (e: Editor, text: string, at: number, duration = 0.5) => e.run('add_text', { text, at, duration }).clipId;
  const startOf = (e: Editor, id: string) => e.clip(id).start;

  function closed() {
    const { e, ids } = threeShots();
    e.run('keep_closed_up', { on: true });
    return { e, ids };
  }

  it('closes what is open when it is switched on, with what lies over it', () => {
    const { e, ids } = threeShots();
    e.run('delete_clips', { clipIds: [ids[0]] });
    const title = overlay(e, 'Third', 4.5);
    e.run('add_clip', { assetId: 'ast_music', at: 0, role: 'music' });
    e.run('keep_closed_up', { on: true });
    expect(e.layout('main')).toEqual([[0, 60], [60, 120]]);
    expect(startOf(e, title)).toBe(75);
    expect(e.track('music').clips[0]!.start).toBe(0);
    expect(describeSequence(e.project, e.seq).split('\n')[0]).toContain('kept without gaps');
  });

  it('says where a clip really went', () => {
    const { e } = closed();
    expect(e.run('add_clip', { assetId: 'ast_tall', at: 40, to: 1 })).toMatchObject({ start: 6, end: 7 });
  });

  it('lets later clips and their titles follow a trim, though nobody asked for it', () => {
    const { e, ids } = closed();
    const [first, second, third] = [overlay(e, 'One', 0.5), overlay(e, 'Two', 2.5), overlay(e, 'Three', 4.5)];
    e.run('trim_clip', { clipId: ids[1], endBy: -1 });
    expect(e.layout('main')).toEqual([[0, 60], [60, 90], [90, 150]]);
    expect([first, second, third].map((id) => startOf(e, id))).toEqual([15, 75, 105]);
  });

  it('keeps a title over the same footage when the head of its clip is trimmed', () => {
    const { e, ids } = closed();
    const title = overlay(e, 'Two', 3.5);
    e.run('trim_clip', { clipId: ids[1], startBy: 1 });
    expect(e.layout('main')).toEqual([[0, 60], [60, 90], [90, 150]]);
    expect(startOf(e, title)).toBe(75);
  });

  it('takes a title out with the footage it was over, says so, and leaves one that also lies over another shot', () => {
    const { e, ids } = closed();
    const [title, long] = [overlay(e, 'Two', 2.5), overlay(e, 'Long', 1, 2)];
    e.run('delete_clips', { clipIds: [ids[1]] });
    expect(e.layout('main')).toEqual([[0, 60], [60, 120]]);
    expect([e.clip(title), startOf(e, long)]).toEqual([undefined, 30]);
    expect(e.lastNotes).toEqual(['Went with the footage it was over: "Two".']);
    // Whoever empties the main track wants to fill it again.
    e.run('delete_clips', { clipIds: [ids[0], ids[2]] });
    expect(startOf(e, long)).toBe(30);
  });

  it('moves nothing for a cut that only rolls', () => {
    const { e, ids } = closed();
    const titles = [overlay(e, 'A', 1.8, 0.1), overlay(e, 'B', 2.5), overlay(e, 'C', 4.5)];
    const before = titles.map((id) => startOf(e, id));
    e.run('roll_edit', { clipId: ids[1], by: -0.5 });
    expect(titles.map((id) => startOf(e, id))).toEqual(before);
  });

  it('puts a dragged clip between others, and its title goes with it', () => {
    const { e, ids } = closed();
    const [one, three] = [overlay(e, 'One', 0.5), overlay(e, 'Three', 4.5)];
    e.run('move_clips', { clipIds: [ids[2]], to: 0.3 });
    expect(e.track('main').clips.map((c) => c.id)).toEqual([ids[2], ids[0], ids[1]]);
    expect([startOf(e, three), startOf(e, one)]).toEqual([15, 75]);
    // Dragged a little, it stays where it was.
    e.run('move_clips', { clipIds: [ids[2]], by: 0.4 });
    expect(e.track('main').clips.map((c) => c.id)).toEqual([ids[2], ids[0], ids[1]]);
    e.run('move_clips', { clipIds: [ids[2]], by: 3.4 });
    expect(e.track('main').clips.map((c) => c.id)).toEqual([ids[0], ids[2], ids[1]]);
  });

  it('opens up for an insert without cutting a title in two', () => {
    const { e, ids } = closed();
    const [over, after] = [overlay(e, 'Over the cut', 1.4, 0.9), overlay(e, 'Two', 3)];
    e.run('add_clip', { assetId: 'ast_tall', at: 2, to: 1, mode: 'insert' });
    expect(e.layout('main')).toEqual([[0, 60], [60, 90], [90, 150], [150, 210]]);
    expect([e.clip(over).duration, startOf(e, over), startOf(e, after)]).toEqual([27, 42, 120]);
    // Inside a clip it is cut there, and the title over its second half goes along.
    e.run('add_clip', { assetId: 'ast_tall', at: 3.5, to: 1, mode: 'insert' });
    expect(e.clip(ids[1]!).duration).toBe(15);
    expect(startOf(e, after)).toBe(150);
  });

  it('does not cut the main track for something inserted above it', () => {
    const { e } = closed();
    const broll = e.run<{ trackId: string }>('add_track', { kind: 'video', role: 'broll' }).trackId;
    e.run('add_clip', { assetId: 'ast_tall', at: 1, to: 1, mode: 'insert', trackId: broll });
    expect(e.layout('main')).toEqual([[0, 60], [60, 120], [120, 180]]);
  });

  it('never lets two titles land on each other', () => {
    const { e, ids } = closed();
    const [a, b] = [overlay(e, 'A', 1.5, 0.5), overlay(e, 'B', 2.2, 0.6)];
    e.run('set_track', { trackId: e.track('overlay').id, name: 'Titles' });
    e.run('trim_clip', { clipId: ids[0], endBy: -1 });
    expect(checkSequence(e.seq, e.project)).toEqual([]);
    expect(e.track('overlay').clips.map((c) => c.id)).toContain(a);
    expect(startOf(e, b)).toBe(36);
  });

  it('leaves locked tracks alone', () => {
    const { e, ids } = closed();
    const title = overlay(e, 'Three', 4.5);
    e.run('set_track', { trackId: e.track('overlay').id, locked: true });
    e.run('delete_clips', { clipIds: [ids[0]] });
    expect(startOf(e, title)).toBe(135);
    e.run('set_track', { trackId: mainTrack(e.seq)!.id, locked: true });
    expect(() => e.run('delete_clips', { clipIds: [ids[1]] })).toThrow('locked');
  });

  it('can be switched off again to leave a gap', () => {
    const { e, ids } = closed();
    e.run('keep_closed_up', { on: false });
    e.run('delete_clips', { clipIds: [ids[1]] });
    expect(e.layout('main')).toEqual([[0, 60], [120, 180]]);
    expect(describeSequence(e.project, e.seq)).not.toContain('without gaps');
  });

  it('holds after any edit, and every edit can be undone', () => {
    const random = seeded(11);
    const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
    const { e } = closed();
    for (let i = 0; i < 8; i++) overlay(e, `Title ${i}`, random() * 6, 0.2 + random());
    const edits: ((clip: Clip) => [string, unknown])[] = [
      (c) => ['trim_clip', { clipId: c.id, startBy: random() - 0.5 }],
      (c) => ['trim_clip', { clipId: c.id, endBy: random() - 0.5, ripple: pick(['none', 'track', 'all']) }],
      (c) => ['move_clips', { clipIds: [c.id], by: random() * 6 - 3, mode: pick(['overwrite', 'insert', 'place']) }],
      (c) => ['set_speed', { clipId: c.id, speed: 0.5 + random() * 2 }],
      (c) => ['stretch_clip', { clipId: c.id, seconds: 0.5 + random() * 2, ripple: pick(['none', 'track', 'all']) }],
      (c) => ['roll_edit', { clipId: c.id, by: random() - 0.5 }],
      () => ['split_clip', { at: random() * 6 }],
      () => ['extend_edit', { to: random() * 6 }],
      () => ['add_clip', { assetId: 'ast_wide', from: random() * 50, duration: 0.5 + random(), at: random() * 8, mode: pick(['place', 'insert', 'overwrite']) }],
      () => ['delete_ranges', { ranges: [{ start: 1, end: 1 + random() }], close: random() > 0.5 }],
      (c) => ['delete_clips', { clipIds: [c.id], ripple: pick(['none', 'track', 'all']) }],
      (c) => ['freeze_frame', { clipId: c.id, at: c.start / 30 + 0.1, seconds: 0.5 }],
    ];
    let done = 0;
    for (let i = 0; i < 400; i++) {
      const [name, input] = pick(edits)(pick(e.seq.tracks.flatMap((t) => t.clips)));
      const { project: before, history } = e;
      try {
        e.run(name, input);
      } catch (error) {
        if (!(error instanceof CommandError) || /damaged/.test(error.message)) throw error;
        continue;
      }
      done++;
      let cursor = 0;
      for (const [start, end] of e.layout('main')) {
        expect(start, `${name} left a gap`).toBe(cursor);
        cursor = end;
      }
      expect(checkSequence(e.seq, e.project)).toEqual([]);
      // An edit that had no room to change anything is not a step.
      const undone = e.history === history ? e.project : undo(e.project, e.history)!.project;
      expect(undone.sequences, `${name} ${JSON.stringify(input)}`).toEqual(before.sequences);
    }
    expect(done).toBeGreaterThan(200);
  });
});

it('offers every tool to the copilot', () => {
  const names = commandTools().map((t) => t.name);
  expect(names).toEqual(expect.arrayContaining(['stretch_clip', 'extend_edit', 'fit_to_fill', 'save_subclip', 'remove_subclip', 'keep_closed_up', 'set_target']));
});
