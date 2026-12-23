import { describe, expect, it } from 'vitest';
import { cutOut, cutOutOf, picturesBelow, standing, stillToCut, withSpare } from '../behind';
import { makeAsset } from '../defaults';
import { describeClip, describeSequence } from '../describe';
import { makeLayer } from '../evaluate';
import { redo, undo } from '../history';
import { clipEnd, filledPart, findClip, handles } from '../timeline';
import type { Asset, Clip, Track } from '../types';
import { clone } from '../util';
import { Editor } from './testing';

const FPS = 30;

/** A person speaks for ten seconds from second 20 of a film, with a title over seconds 2 to 5. Seconds 21 to 27 of the film are cut out. */
function scene({ from = 21, to = 27, title = {} as Record<string, unknown> } = {}) {
  const e = new Editor();
  const base = e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 20, to: 30 }).clipId;
  const cutout = (id: string, start: number, end: number, of = 'ast_wide') => {
    const asset = makeAsset({ id, kind: 'video', name: `${id}.webm`, createdAt: Object.keys(e.project.assets).length, duration: end - start, width: 960, height: 540, fps: 30, hasAlpha: true, ai: { provider: 'x', model: 'y', capability: 'remove-video-background', params: { from: start, to: end }, sourceAssetIds: [of] } });
    e.project = { ...e.project, assets: { ...e.project.assets, [id]: asset } };
  };
  cutout('ast_person', from, to);
  const text = e.run('add_text', { text: 'BEHIND', at: 2, duration: 3, ...title }).clipId;
  const put = (more = {}) => e.run<{ inFront: { clipId: string; track: string; start: number; end: number }[]; missing: { start: number; end: number }[] }>('set_text_behind', { clipId: text, ...more });
  const front = () => e.seq.tracks.flatMap((t) => t.clips.filter((c) => c.front));
  const place = (id: string) => e.seq.tracks.findIndex((t) => t.clips.some((c) => c.id === id));
  const times = () => front().map((c) => [c.start / FPS, clipEnd(c) / FPS]);
  return { e, base, text, put, front, place, times, cutout };
}

/** Fails when a clip in front does not show at every frame what the picture below it shows, in the same place and with the same look. */
function expectInStep(e: Editor, ids: string[] = e.seq.tracks.flatMap((t) => t.clips.filter((c) => c.front).map((c) => c.id))): void {
  const cuts = new Map(e.seq.tracks.flatMap((t) => t.clips.flatMap((c) => c.behind ?? [])).map((c) => [c.assetId, c]));
  for (const id of ids) {
    const { clip, track } = findClip(e.seq, id)!;
    const cut = cuts.get(clip.assetId!)!;
    const under = e.seq.tracks.flatMap((t) => t.clips.map((c): [Clip, Track] => [c, t])).find(([c]) => c.assetId === cut.of && c.start <= clip.start && clipEnd(c) >= clipEnd(clip))!;
    for (let frame = clip.start; frame < clipEnd(clip); frame++) {
      const [over, below] = [makeLayer(clip, track, frame, e.seq.fps), makeLayer(...under, frame, e.seq.fps)];
      expect(over.sourceTime + cut.at, `frame ${frame}`).toBeCloseTo(below.sourceTime, 6);
      expect(over.time).toBeCloseTo(below.time, 6);
      expect(over.motion).toEqual(below.motion);
      const look = ({ transform, crop, color, opacity, fit, effects, mask }: Clip) => ({ transform, crop, color, opacity, fit, effects, mask });
      expect(look(over.clip)).toEqual(look(below.clip));
    }
  }
}

describe('words behind the person', () => {
  it('lie under what was cut out for exactly their time, in the same place at the same moment', () => {
    const { e, base, text, put, front, place, times } = scene();
    const out = put();
    expect(out.inFront).toHaveLength(1);
    expect(out.missing).toEqual([]);
    expect(times()).toEqual([[2, 5]]);
    expect(place(base)).toBeLessThan(place(text));
    expect(place(front()[0]!.id)).toBe(place(text) + 1);
    expect(front()[0]).toMatchObject({ assetId: 'ast_person', kind: 'video', audio: { muted: true } });
    expectInStep(e);
  });

  it('match a picture that moves, zooms, runs backwards or changes speed', () => {
    const { e, base, put } = scene({ from: 0, to: 60 });
    e.run('set_clip', { clipIds: [base], x: 0.1, scale: 1.3, crop: { left: 0.1 } });
    e.run('set_keyframes', { clipId: base, path: 'transform.scale', keys: [{ t: 0, v: 1 }, { t: 4, v: 2 }] });
    e.run('set_motion', { clipIds: [base], in: { id: 'fade', seconds: 3 }, loop: { id: 'push-in' } });
    e.run('add_effect', { clipIds: [base], type: 'shake' });
    put();
    expectInStep(e);
    for (const change of [{ speed: 2 }, { speed: 0.5 }, { reversed: true }, { ramp: 'hero' }]) {
      e.run('set_speed', { clipId: base, keep: 'duration', ...change });
      expectInStep(e);
      expect(standing(e.project, e.seq, e.seq.tracks.flatMap((t) => t.clips).find((c) => c.behind)!.id)).toEqual({ missing: [], moved: false, bare: 0 });
    }
  });

  it('match a slow zoom that runs on over a cut', () => {
    const { e, base, put, front } = scene({ from: 20, to: 30 });
    e.run('set_motion', { clipIds: [base], loop: { id: 'push-in' } });
    put();
    e.run('split_clip', { clipIds: [base], at: 3.2 });
    expect(front()).toHaveLength(2);
    expectInStep(e);
  });

  it('stay behind when they are moved or trimmed, and one step of undo takes back both', () => {
    const { e, text, put, front, times } = scene();
    put();
    const [id, before] = [front()[0]!.id, clone(e.project.sequences)];
    e.run('move_clips', { clipIds: [text], by: 1.5 });
    expect(times()).toEqual([[3.5, 6.5]]);
    expect(front()[0]!.id).toBe(id);
    expectInStep(e);
    const back = undo(e.project, e.history)!;
    expect(back.project.sequences).toEqual(before);
    expect(redo(back.project, back.history)!.project.sequences).toEqual(e.project.sequences);

    e.run('trim_clip', { clipId: text, start: 4, end: 5 });
    expect(times()).toEqual([[4, 5]]);
    expectInStep(e);
    e.run('trim_clip', { clipId: text, start: 1.5, end: 6.5 });
    expect(times()).toEqual([[1.5, 6.5]]);
    expectInStep(e);
  });

  it('say where nothing is cut out, and are whole again when they come back', () => {
    const { e, base, text, put, times } = scene();
    expect(put().missing).toEqual([]);
    e.run('move_clips', { clipIds: [text], by: 3.5 });
    expect(times()).toEqual([[5.5, 7]]);
    expect(standing(e.project, e.seq, text)).toMatchObject({ moved: false, bare: 0, missing: [{ start: 210, end: 255, clip: { id: base } }] });
    e.run('move_clips', { clipIds: [text], by: -3 });
    expect(times()).toEqual([[2.5, 5.5]]);
    e.run('move_clips', { clipIds: [text], by: 7 });
    expect(times()).toEqual([]);
    expect(standing(e.project, e.seq, text)).toMatchObject({ bare: 75, missing: [{ start: 285, end: 300 }] });
    e.run('move_clips', { clipIds: [text], by: -7.5 });
    expect(times()).toEqual([[2, 5]]);
    expectInStep(e);
  });

  it('are cut in two together with what stands in front, and copied with it or without', () => {
    const { e, text, put, front, times } = scene();
    put();
    e.run('set_clip', { clipIds: [front()[0]!.id], shadow: { enabled: true, blur: 40 } });
    e.run('split_clip', { at: 3 });
    expect(times()).toEqual([[2, 3], [3, 5]]);
    expectInStep(e);
    expect(front().map((c) => c.shadow.enabled)).toEqual([true, true]);
    undoAll(e, 1);
    e.run('split_clip', { at: 3, clipIds: [text] });
    expect(times()).toEqual([[2, 3], [3, 5]]);
    expectInStep(e);
    expect(e.seq.tracks.filter((t) => t.clips.some((c) => c.front))).toHaveLength(1);
    undoAll(e, 1);
    e.run('duplicate_clips', { clipIds: [text], at: 5.5 });
    expect(times()).toEqual([[2, 5], [5.5, 7]]);
    undoAll(e, 1);
    e.run('duplicate_clips', { clipIds: [text, front()[0]!.id], at: 4 });
    expect(times().sort()).toEqual([[2, 5], [4, 7]]);
    expectInStep(e);
    // Over a part that was never cut out, the copy of the person would show a wrong moment.
    undoAll(e, 1);
    e.run('duplicate_clips', { clipIds: [text, front()[0]!.id], at: 7.5 });
    expect(times()).toEqual([[2, 5]]);
  });

  it('take what stands in front away with them, and when they come to the front', () => {
    const { e, text, put, front } = scene();
    const tracks = () => e.seq.tracks.map((t) => t.name);
    const before = tracks();
    put();
    expect(tracks()).toHaveLength(before.length + 1);
    e.run('delete_clips', { clipIds: [text] });
    expect(front()).toEqual([]);
    expect(tracks()).toEqual(before);
    undoAll(e, 1);
    expect(front()).toHaveLength(1);
    put({ behind: false });
    expect(front()).toEqual([]);
    expect(tracks()).toEqual(before);
    expect(e.clip(text).behind).toBeUndefined();
  });

  it('follow the look of the picture, but leave what was set in front alone', () => {
    const { e, base, put, front } = scene();
    put();
    e.run('set_clip', { clipIds: [front()[0]!.id], shadow: { enabled: true, blur: 40 }, opacity: 0.8 });
    e.run('set_color', { clipIds: [base], exposure: 0.4 });
    e.run('set_clip', { clipIds: [base], y: 0.1, scale: 1.2, opacity: 0.5 });
    expect(front()[0]).toMatchObject({ color: { exposure: 0.4 }, transform: { y: 0.1, scale: 1.2 }, shadow: { enabled: true, blur: 40 }, opacity: 0.8 });
    // The picture has its shadow, and what fills the frame behind it, for itself.
    e.run('set_clip', { clipIds: [base], stroke: { width: 12 }, backdrop: { type: 'blur' } });
    expect(front()[0]).toMatchObject({ stroke: { width: 0 }, backdrop: { type: 'none' } });
  });

  it('follow the picture below when it is trimmed, slipped, replaced or gone', () => {
    const { e, base, put, front, times, text } = scene();
    put();
    e.run('slip_clip', { clipId: base, by: 0.5 });
    expectInStep(e);
    e.run('trim_clip', { clipId: base, start: 3 });
    expect(times()).toEqual([[3, 5]]);
    expectInStep(e);
    e.run('replace_media', { clipIds: [base], assetId: 'ast_tall' });
    expect(front()).toEqual([]);
    expect(standing(e.project, e.seq, text)!.missing).toHaveLength(1);
    undoAll(e, 1);
    e.run('delete_clips', { clipIds: [base] });
    expect(front()).toEqual([]);
    expect(standing(e.project, e.seq, text)).toMatchObject({ bare: 90, missing: [] });
    expect(() => put()).toThrow('no picture below');
  });

  it('stand behind every one of the shots below them, with the blends between those', () => {
    const { e, base, put, front, times } = scene({ from: 0, to: 60 });
    e.run('split_clip', { at: 3, clipIds: [base] });
    e.run('split_clip', { at: 4, clipIds: [e.track('main').clips[1]!.id] });
    e.run('slip_clip', { clipId: e.track('main').clips[1]!.id, by: 5 });
    e.run('set_transition', { clipIds: [e.track('main').clips[1]!.id], type: 'dissolve', seconds: 0.4 });
    put();
    expect(times()).toEqual([[2, 3], [3, 4], [4, 5]]);
    expectInStep(e);
    expect(front().map((c) => c.transitionIn?.type)).toEqual([undefined, 'dissolve', undefined]);
    expect(new Set(front().map((c) => c.assetId)).size).toBe(1);
  });

  it('leave alone what somebody arranged by hand, until it is put right', () => {
    const { e, text, put, front, times } = scene();
    put();
    e.run('move_clips', { clipIds: [front()[0]!.id], by: 1 });
    expect(times()).toEqual([[3, 6]]);
    expect(standing(e.project, e.seq, text)).toMatchObject({ moved: true });
    e.run('move_clips', { clipIds: [text], by: -0.5 });
    expect(times()).toEqual([[3, 6]]);
    put();
    expect(times()).toEqual([[1.5, 4.5]]);
    expect(standing(e.project, e.seq, text)).toMatchObject({ moved: false });
    e.run('delete_clips', { clipIds: [front()[0]!.id] });
    e.run('move_clips', { clipIds: [text], by: 0.2 });
    expect(times()).toEqual([]);
    expect(standing(e.project, e.seq, text)).toMatchObject({ moved: true });
  });

  it('go on with the other shots when one was arranged by hand', () => {
    const { e, base, text, put, front, times } = scene({ from: 0, to: 60 });
    for (const at of [4, 3]) e.run('split_clip', { at, clipIds: [base] });
    put();
    expect(times()).toEqual([[2, 3], [3, 4], [4, 5]]);
    e.run('delete_clips', { clipIds: [front()[1]!.id] });
    e.run('move_clips', { clipIds: [text], by: 0.5 });
    expect(times()).toEqual([[2.5, 3], [4, 5.5]]);
    expectInStep(e);
    expect(standing(e.project, e.seq, text)).toMatchObject({ moved: true, missing: [] });
    put();
    expect(times()).toEqual([[2.5, 3], [3, 4], [4, 5.5]]);
  });

  it('keep a clip in front that was set a frame earlier inside its file', () => {
    const { e, text, put, front } = scene();
    put();
    e.run('slip_clip', { clipId: front()[0]!.id, by: 1 / 30 });
    const own = front()[0]!.sourceIn;
    e.run('move_clips', { clipIds: [text], by: 1 });
    expect(front()[0]!.sourceIn).toBeCloseTo(own + 1, 6);
  });
});

describe('what an edit says about words that stood behind somebody', () => {
  it('is that they are in front where nothing is cut out, once', () => {
    const { e, base, text, put } = scene();
    put();
    expect(e.lastNotes).toEqual([]);
    e.run('move_clips', { clipIds: [text], by: 1 });
    expect(e.lastNotes).toEqual([]);
    // Cut out up to second 7 of the timeline, the title now lasts to second 8.
    e.run('move_clips', { clipIds: [text], by: 2 });
    expect(e.lastNotes).toEqual([expect.stringMatching(/"BEHIND" are in front of the picture from 7.0 to 8.0 s now/)]);
    e.run('set_clip', { clipIds: [base], name: 'Talk' });
    expect(e.lastNotes).toEqual([]);
    e.run('duplicate_clips', { clipIds: [text], at: 8 });
    expect(e.lastNotes.join()).toMatch(/from 8.0 to 10.0 s now/);
  });

  it('is that nothing goes along any more when it was moved by hand', () => {
    const { e, text, put, front } = scene();
    put();
    e.run('move_clips', { clipIds: [front()[0]!.id], by: 0.5 });
    expect(e.lastNotes).toEqual([expect.stringMatching(/no longer goes along with it/)]);
    e.run('move_clips', { clipIds: [front()[0]!.id], by: 0.5 });
    expect(e.lastNotes).toEqual([]);
    put();
    expect(e.lastNotes).toEqual([]);
    expect(standing(e.project, e.seq, text)).toMatchObject({ missing: [], moved: false });
  });
});

describe('the track for what stands in front', () => {
  it('lies directly above the words, below what is shown at the same time and below captions', () => {
    const { e, text, put, front, place } = scene();
    const logo = e.run('add_clip', { assetId: 'ast_still', at: 0, duration: 10, role: 'overlay' }).clipId;
    e.run('write_captions', { lines: [{ text: 'Spoken', start: 0, end: 8 }] });
    const count = e.seq.tracks.length;
    put();
    expect(e.seq.tracks).toHaveLength(count + 1);
    const here = place(front()[0]!.id);
    expect(here).toBe(place(text) + 1);
    if (place(logo) > place(text)) expect(here).toBeLessThan(place(logo));
    expect(here).toBeLessThan(e.seq.tracks.findIndex((t) => t.role === 'captions'));
    expect(e.seq.tracks[here]!.name).toBe('In front');
  });

  it('is the same for two titles that move together', () => {
    const { e, text, put, times } = scene({ from: 20, to: 30 });
    put();
    const second = e.run('duplicate_clips', { clipIds: [text], at: 5 }).clipId ?? e.seq.tracks.flatMap((t) => t.clips).filter((c) => c.behind)[1]!.id;
    const count = e.seq.tracks.length;
    for (const by of [2, -3, 1]) {
      e.run('move_clips', { clipIds: [text, second], by });
      expect(e.seq.tracks).toHaveLength(count);
      expectInStep(e);
    }
    expect(times()).toEqual([[2, 5], [5, 8]]);
  });

  it('gives each of two stacked titles its own', () => {
    const { e, text, put, front, place } = scene();
    put();
    const upper = e.run('add_text', { text: 'ABOVE', at: 2, duration: 3 }).clipId;
    e.run('set_text_behind', { clipId: upper });
    expect(front()).toHaveLength(2);
    expect(place(upper)).toBeGreaterThan(place(text));
    expectInStep(e);
    e.run('move_clips', { clipIds: [upper], by: 1 });
    e.run('delete_clips', { clipIds: [upper] });
    expect(front()).toHaveLength(1);
    expect(standing(e.project, e.seq, text)).toEqual({ missing: [], moved: false, bare: 0 });
  });

  it('comes along when the words go to a track above it', () => {
    const { e, text, put, front, place } = scene();
    put();
    const { trackId } = e.run<{ trackId: string }>('add_track', { kind: 'video' });
    e.run('move_clips', { clipIds: [text], trackId });
    expect(e.seq.tracks[place(text)]!.id).toBe(trackId);
    expect(place(front()[0]!.id)).toBeGreaterThan(place(text));
    expectInStep(e);
  });

  it('makes room when another clip is laid over it', () => {
    const { e, text, put, front, place } = scene();
    put();
    const other = e.run('add_text', { text: 'OTHER', at: 7, duration: 1 }).clipId;
    e.run('move_clips', { clipIds: [other], by: -4, trackId: e.seq.tracks[place(front()[0]!.id)]!.id });
    expect(e.clip(other)).toMatchObject({ start: 90, duration: 30 });
    expect(front()).toHaveLength(1);
    expect(place(front()[0]!.id)).toBeGreaterThan(place(text));
    expectInStep(e);
  });

  it('is not touched while it is locked, and says so', () => {
    const { e, text, put, front, times } = scene();
    put();
    const track = e.seq.tracks[e.seq.tracks.findIndex((t) => t.clips.some((c) => c.front))]!;
    e.run('set_track', { trackId: track.id, locked: true });
    e.run('move_clips', { clipIds: [text], by: 1 });
    expect(times()).toEqual([[2, 5]]);
    expect(front()).toHaveLength(1);
    expect(standing(e.project, e.seq, text)).toMatchObject({ moved: true });
    expect(() => put()).toThrow('locked');
  });
});

describe('another shape of frame', () => {
  it('keeps the person where the picture below shows them', () => {
    const { e, base, put, front } = scene();
    e.project = { ...e.project, assets: { ...e.project.assets, ast_wide: { ...e.project.assets.ast_wide!, faces: { width: 1920, height: 1080, samples: Array.from({ length: 61 }, (_, i) => ({ t: i, x: 0.3 + 0.004 * i, y: 0.4, w: 0.1, h: 0.2 })) } as never } } };
    put();
    e.run('duplicate_sequence', { aspect: '9:16' });
    const copy = e.seq.tracks.flatMap((t) => t.clips).find((c) => c.assetId === 'ast_wide')!;
    expect(copy.id).not.toBe(base);
    expect(front()).toHaveLength(1);
    expectInStep(e);
    e.run('set_sequence', { aspect: '1:1' });
    expectInStep(e);
  });

  it('goes along with following a face', () => {
    const { e, base, put } = scene();
    put();
    e.run('set_keyframes', { clipId: base, path: 'transform.x', keys: [{ t: 0, v: -0.2 }, { t: 9, v: 0.2 }] });
    expectInStep(e);
  });
});

describe('what has to be cut out', () => {
  const need = (s: ReturnType<typeof scene>, cuts?: Parameters<typeof stillToCut>[3]) => stillToCut(s.e.project, s.e.seq, findClip(s.e.seq, s.text)!, cuts);

  it('is the time of the title with a little room, inside the file', () => {
    const s = scene();
    expect(need(s)).toEqual([{ assetId: 'ast_wide', range: { start: 21.5, end: 25.5 } }]);
    s.e.run('slip_clip', { clipId: s.base, by: -20 });
    s.e.run('trim_clip', { clipId: s.text, start: 0 });
    expect(need(s)).toEqual([{ assetId: 'ast_wide', range: { start: 0, end: 5.5 } }]);
    s.put({ cutouts: [{ assetId: 'ast_person', of: 'ast_wide', from: 0, to: 6 }] });
    expect(need(s)).toEqual([]);
  });

  it('joins what is close together and splits what is far apart', () => {
    const s = scene();
    s.e.run('split_clip', { at: 3, clipIds: [s.base] });
    const second = s.e.track('main').clips[1]!.id;
    s.e.run('slip_clip', { clipId: second, by: 1 });
    expect(need(s)).toEqual([{ assetId: 'ast_wide', range: { start: 21.5, end: 26.5 } }]);
    s.e.run('slip_clip', { clipId: second, by: 9 });
    expect(need(s).map((n) => n.range)).toEqual([{ start: 21.5, end: 23.5 }, { start: 32.5, end: 35.5 }]);
  });

  it('is only what no cut-out has yet', () => {
    const s = scene();
    s.put();
    s.e.run('trim_clip', { clipId: s.text, end: 9 });
    expect(need(s)).toEqual([{ assetId: 'ast_wide', range: { start: 26.5, end: 29.5 } }]);
    s.cutout('ast_rest', 26.5, 29.5);
    s.put();
    expect(s.times()).toEqual([[2, 7], [7, 9]]);
    expect(s.front().map((c) => c.assetId)).toEqual(['ast_person', 'ast_rest']);
    expectInStep(s.e);
  });

  it('finds the clip under the middle of the words, not what is beside them or see-through', () => {
    const { e, base, text } = scene();
    const small = e.run('add_clip', { assetId: 'ast_still', at: 0, duration: 10, role: 'broll' }).clipId;
    e.run('set_clip', { clipIds: [small], x: 0.35, y: -0.3, scale: 0.3 });
    const cut = e.run('add_clip', { assetId: 'ast_person', at: 0, role: 'broll' }).clipId;
    expect(cut).toBeTruthy();
    const below = () => picturesBelow(e.project, e.seq, findClip(e.seq, text)!).map((b) => [b.clip.id, b.start, b.end]);
    if (e.seq.tracks.findIndex((t) => t.clips.some((c) => c.id === cut)) > e.seq.tracks.findIndex((t) => t.clips.some((c) => c.id === text))) throw new Error('b-roll should lie below titles');
    expect(below()).toEqual([[base, 60, 150]]);
  });
});

describe('what the copilot reads', () => {
  it('says that a title stands behind somebody, and where it does not', () => {
    const { e, text, put, front } = scene();
    put();
    const line = (id: string) => describeSequence(e.project, e.seq).split('\n').find((l) => l.includes(id))!;
    expect(line(text)).toContain('behind the person');
    expect(line(text)).not.toContain('but');
    expect(line(front()[0]!.id)).toContain('in front of a title');
    e.run('move_clips', { clipIds: [text], by: 3.5 });
    expect(line(text)).toContain('nothing is cut out at 7-8.5');
    e.run('move_clips', { clipIds: [front()[0]!.id], by: 0.5 });
    expect(line(text)).toContain('by hand');
    expect(describeClip(e.clip(text), 30)).toMatchObject({ behind: [{ assetId: 'ast_person', of: 'ast_wide', from: 21, to: 27 }] });
    expect(JSON.stringify(describeClip(front()[0]!, 30))).toContain('kept in step');
  });
});

describe('a cut-out', () => {
  const film = makeAsset({ id: 'film', kind: 'video', name: 'film', duration: 60, fps: 29.97 });
  const made = (duration: number, params?: Record<string, unknown>) => makeAsset({ id: 'cut', kind: 'video', name: 'cut', duration, hasAlpha: true, ai: { provider: 'x', model: 'y', capability: 'remove-video-background', sourceAssetIds: ['film'], ...(params ? { params } : {}) } });

  it('of a whole film begins with it, even when only a part of it was cut out', () => {
    expect(cutOutOf(made(60), { film })).toEqual({ assetId: 'cut', of: 'film', at: 0, start: 0, end: 60 });
    expect(cutOutOf(made(60.05, { from: 10, to: 14 }), { film })).toEqual({ assetId: 'cut', of: 'film', at: 0, start: 10, end: 14 });
  });

  it('of a part begins with the first whole frame of it', () => {
    const cut = cutOut(made(4), film, { from: 10, to: 14 });
    expect(cut.at * 30000 / 1001).toBeCloseTo(300, 6);
    expect(cut.end).toBeCloseTo(cut.at + 4, 6);
    // A time that is already on a frame, to the millisecond as it is handed on.
    expect(cutOut(made(4), film, { from: 10.01 }).at * 30000 / 1001).toBeCloseTo(300, 6);
  });

  it('can be used as soon as its length is known, while its preview copy is still being made', () => {
    const { e, text, put, cutout } = scene({ from: 0, to: 1 });
    cutout('ast_fresh', 21, 27);
    const change = (fields: Partial<Asset>) => void (e.project = { ...e.project, assets: { ...e.project.assets, ast_fresh: { ...e.project.assets.ast_fresh!, ...fields } } });
    change({ status: 'processing', duration: 0 });
    expect(put).toThrow(/Nothing of the picture below/);
    change({ status: 'processing', duration: 6 });
    put();
    expect(standing(e.project, e.seq, text)).toMatchObject({ missing: [], moved: false });
  });

  it('is nothing else that is see-through', () => {
    expect(cutOutOf(makeAsset({ id: 'x', kind: 'video', name: 'x', hasAlpha: true }), { film })).toBeNull();
    expect(cutOutOf({ ...made(4), hasAlpha: false }, { film })).toBeNull();
  });
});

describe('a film that is empty beyond the part that was cut out of it', () => {
  const part = makeAsset({ id: 'part', kind: 'video', name: 'mug, cut out', duration: 60, width: 1920, height: 1080, fps: 30, hasAlpha: true, ai: { provider: 'local', model: 'local/thing-matte', capability: 'remove-video-background', params: { from: 21, to: 27 }, sourceAssetIds: ['ast_wide'] } });
  const open = () => {
    const e = new Editor();
    e.project = { ...e.project, assets: { ...e.project.assets, part } };
    return e;
  };

  it('becomes a clip of that part, and is trimmed no further', () => {
    const e = open();
    const { clipId } = e.run('add_clip', { assetId: 'part', at: 0 });
    expect(e.clip(clipId)).toMatchObject({ sourceIn: 21, duration: 6 * FPS });
    expect(handles(e.clip(clipId), part, FPS)).toEqual({ head: 0, tail: 0 });
    e.run('trim_clip', { clipId, end: 4 });
    expect(handles(e.clip(clipId), part, FPS)).toEqual({ head: 0, tail: 2 * FPS });
  });

  it('still takes the place of the recording at any second of it', () => {
    const e = open();
    const { clipId } = e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 22, to: 26 });
    e.run('keep_take', { assetId: 'part', clipIds: [clipId] });
    expect(e.clip(clipId)).toMatchObject({ assetId: 'part', sourceIn: 22, duration: 4 * FPS });
  });

  it('gets a little more on both sides than the clip needs', () => {
    const wide = { fps: 30, duration: 60 };
    expect(withSpare({ start: 22, end: 26 }, wide)).toEqual({ start: 21.5, end: 26.5 });
    expect(withSpare({ start: 0.2, end: 59.8 }, wide)).toEqual({ start: 0, end: 60 });
    // Not a frozen picture, which looks the same wherever its clip goes.
    expect(withSpare({ start: 22, end: 22 }, wide)).toEqual({ start: 22, end: expect.closeTo(22 + 1 / 30) });
  });

  it('is what a browser made, while a service sends a film of the part alone', () => {
    expect(filledPart(part)).toEqual({ start: 21, end: 27 });
    expect(filledPart({ duration: 6, ai: { ...part.ai!, provider: 'fal' } })).toEqual({ start: 0, end: 6 });
    expect(filledPart({ duration: 60, ai: undefined })).toEqual({ start: 0, end: 60 });
  });
});

function undoAll(e: Editor, steps: number): void {
  for (let i = 0; i < steps; i++) {
    const back = undo(e.project, e.history)!;
    e.project = back.project;
    e.history = back.history;
  }
}
