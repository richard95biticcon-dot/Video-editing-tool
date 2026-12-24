import { describe, expect, it } from 'vitest';
import { coveredBy } from '../clearPlace';
import { makeAsset } from '../defaults';
import { evaluateScene, type Layer } from '../evaluate';
import { undo } from '../history';
import { areaFor, captionHeight } from '../safe';
import { checkSequence, clipEnd, sequenceDuration } from '../timeline';
import type { Clip, Sequence } from '../types';
import { clone } from '../util';
import { newsFor, openingEnd, originalShape, versionsOf } from '../versions';
import { CommandError } from './define';
import { textHeight } from './graphics';
import { Editor, seeded } from './testing';

const words = 'Stop scrolling now. This serum works in two weeks. Get yours today.'.split(' ').map((text, i) => ({ text, start: i * 0.45, end: i * 0.45 + 0.4 }));
const transcripts = { ast_voice: { assetId: 'ast_voice', language: 'en', provider: 'test', words } };

/** Two openings of one script in two shapes: H1 9:16, H1 1:1, H2 9:16, H2 1:1. The openings last 60 and 124 frames, the body 273. */
function ads() {
  const e = new Editor({ transcripts });
  e.run('set_product', { name: 'Serum', imageAssetIds: ['ast_still'] });
  e.run('set_ad_settings', { musicAssetId: 'ast_music', captionPreset: 'native' });
  const s = e.run<{ scriptId: string; beats: { id: string }[] }>('add_script', { title: 'PAS', beats: [
    { role: 'hook', vo: 'Stop.', overlay: 'Dull skin?', seconds: 2, assetId: 'ast_tall' },
    { role: 'demo', overlay: 'Two drops', seconds: 6, assetId: 'ast_tall', visual: 'Drops' },
    { role: 'cta', overlay: 'Shop now', seconds: 3, assetId: 'ast_still' },
  ] });
  e.run('set_beat', { scriptId: s.scriptId, beatId: s.beats[1]!.id, voAssetId: 'ast_voice' });
  const { hooks } = e.run<{ hooks: { id: string }[] }>('add_hooks', { hooks: [{ verbal: 'A', onScreen: 'First' }, { verbal: 'I threw out four creams the week I found out.', onScreen: 'Second' }] });
  e.run('set_hook', { hookId: hooks[0]!.id, assetId: 'ast_wide', sourceIn: 12 });
  const { sequences } = e.run<{ sequences: { sequenceId: string }[] }>('build_ads', { scriptIds: [s.scriptId], hookIds: hooks.map((h) => h.id), aspects: ['9:16', '1:1'] });
  const [tall1, square1, tall2, square2] = sequences.map((x) => x.sequenceId) as [string, string, string, string];
  const seq = (id: string) => e.project.sequences[id]!;
  const on = (id: string, role: string) => seq(id).tracks.find((t) => t.role === role)!.clips;
  const open = (id: string) => e.run('activate_sequence', { sequenceId: id });
  return { e, tall1, square1, tall2, square2, seq, on, open };
}

const spans = (clips: Clip[]) => clips.map((c) => `${c.start}-${clipEnd(c)}`);

/** What a person sees at a frame, without the ids and the lengths that differ between two ads. */
function seen(seq: Sequence, frame: number): unknown[] {
  const layer = (l: Layer | null) => l && {
    kind: l.clip.kind, assetId: l.clip.assetId, time: l.clip.kind === 'video' ? Math.round(l.sourceTime * 100) / 100 : 0, text: l.clip.text?.text ?? l.clip.caption?.words.map((w) => w.text).join(' ') ?? l.clip.fill,
    x: l.clip.transform.x, y: Math.round(l.clip.transform.y * 100) / 100, scale: l.clip.transform.scale,
  };
  return evaluateScene(seq, frame).items.map((i) => (i.type === 'layer' ? layer(i.layer) : [layer(i.from), layer(i.to)]));
}

describe('one body for many openings', () => {
  it('replaces what comes after the opening, and every ad keeps its own', () => {
    const { e, tall1, tall2, seq, on, open } = ads();
    open(tall1);
    // The person cuts the demo short, changes a text and the last picture.
    const demo = on(tall1, 'main')[1]!;
    e.run('delete_ranges', { ranges: [{ start: clipEnd(demo) / 30 - 2, end: clipEnd(demo) / 30 }] });
    e.run('set_text', { clipIds: [on(tall1, 'overlay')[2]!.id], text: 'Try it for 30 days' });
    e.run('replace_media', { clipIds: [on(tall1, 'main')[2]!.id], assetId: 'ast_wide', from: 5 });
    const before = clone(seq(tall2));
    const history = e.history.past.length;
    const r = e.run<{ updated: { sequenceId: string; keptOpening: number; replacedSeconds: number; seconds: number }[] }>('update_versions', { to: [tall2], part: 'body' });

    expect(r.updated).toMatchObject([{ sequenceId: tall2, keptOpening: 4.1, replacedSeconds: 9.1, seconds: 11.2 }]);
    expect(openingEnd(seq(tall2))).toBe(124);
    expect(sequenceDuration(seq(tall2)) - 124).toBe(sequenceDuration(seq(tall1)) - 60);
    expect(on(tall2, 'main')[2]).toMatchObject({ assetId: 'ast_wide', sourceIn: 5 });
    expect(on(tall2, 'overlay').map((c) => c.text!.text)).toEqual(['Second', 'Two drops', 'Try it for 30 days']);
    for (let f = 0; f < 124; f++) expect(seen(seq(tall2), f)).toEqual(seen(before, f));
    for (let f = 60; f < sequenceDuration(seq(tall1)); f++) expect(seen(seq(tall2), f + 64)).toEqual(seen(seq(tall1), f));
    expect(e.history.past.length).toBe(history + 1);
    expect(undo(e.project, e.history)!.project.sequences[tall2]).toEqual(before);
  });

  it('gives every timeline clips of its own, so an edit in one does not reach into another', () => {
    const { e, tall1, square1, tall2, square2 } = ads();
    e.run('update_versions', { from: tall1, to: [tall2, square2], part: 'body' });
    const ids = [tall1, square1, tall2, square2].flatMap((id) => e.project.sequences[id]!.tracks.flatMap((t) => [t.id, ...t.clips.flatMap((c) => [c.id, ...(c.linkId ? [`${id} ${c.linkId}`] : [])])]));
    expect(new Set(ids.filter((i) => !i.includes(' '))).size).toBe(ids.filter((i) => !i.includes(' ')).length);
  });

  it('starts the music where it was and lets it end with the ad, looped when the song is over', () => {
    const { e, tall1, tall2, on, seq, open } = ads();
    open(tall1);
    const music = on(tall1, 'music')[0]!;
    e.run('trim_clip', { clipId: music.id, startBy: 0.5 });
    e.run('set_audio', { clipIds: [music.id], volume: -12 });
    e.run('update_versions', { to: [tall2], part: 'body' });
    const clips = on(tall2, 'music');
    expect(clipEnd(clips.at(-1)!)).toBe(sequenceDuration(seq(tall2)));
    expect(clips.every((c) => c.audio.volume === -12)).toBe(true);
    expect(clips.at(-1)!.audio.fadeOut).toBeGreaterThan(0);
    expect(clips.slice(0, -1).every((c) => c.audio.fadeOut === 0)).toBe(true);
    for (let i = 1; i < clips.length; i++) expect(clips[i]!.start).toBe(clipEnd(clips[i - 1]!));
    // Back into the short one: one piece again, and it still fades out at the end.
    const long = on(tall1, 'music')[0]!;
    e.run('update_versions', { from: tall2, to: [tall1], part: 'body' });
    expect(on(tall1, 'music')[0]!.start).toBe(long.start);
    expect(clipEnd(on(tall1, 'music').at(-1)!)).toBe(sequenceDuration(seq(tall1)));
    expect(on(tall1, 'music').at(-1)!.audio.fadeOut).toBeGreaterThan(0);
  });

  it('carries over what lies over the whole ad, and says what is gone because the other one has nothing like it', () => {
    const { e, tall1, tall2, seq, on, open } = ads();
    open(tall1);
    e.run('add_shape', { shape: 'progress', at: 0, duration: sequenceDuration(seq(tall1)) / 30, y: -0.48 });
    open(tall2);
    e.run('add_text', { text: 'Results vary.', at: 0, duration: sequenceDuration(seq(tall2)) / 30, y: 0.45 });
    e.run('update_versions', { from: tall1, to: [tall2], part: 'body' });
    const all = seq(tall2).tracks.flatMap((t) => t.clips);
    expect(all.filter((c) => c.shape).map((c) => [c.start, clipEnd(c)])).toEqual([[0, sequenceDuration(seq(tall2))]]);
    expect(all.some((c) => c.text?.text === 'Results vary.')).toBe(false);
    expect(e.lastNotes).toEqual([expect.stringContaining('"Results vary." lay over all of')]);
    expect(on(tall2, 'overlay')[0]!.text!.text).toBe('Second');
  });

  it('leaves a headline of the opening standing until the new end', () => {
    const { e, tall1, tall2, seq, open } = ads();
    open(tall2);
    e.run('add_text', { text: 'POV: you found it', at: 0, duration: sequenceDuration(seq(tall2)) / 30, y: -0.3, beat: 'hook' });
    open(tall1);
    e.run('trim_clip', { clipId: seq(tall1).tracks.find((t) => t.role === 'main')!.clips[2]!.id, endBy: 4 });
    e.run('update_versions', { to: [tall2], part: 'body' });
    const headline = seq(tall2).tracks.flatMap((t) => t.clips).filter((c) => c.text?.text.startsWith('POV'));
    expect(headline.map((c) => [c.start, clipEnd(c)])).toEqual([[0, sequenceDuration(seq(tall2))]]);
    for (const text of ['Second', 'Two drops', 'Shop now']) expect(seq(tall2).tracks.some((t) => t.clips.some((c) => c.text?.text === text))).toBe(true);
    // A second time changes nothing.
    const once = spansOf(seq(tall2));
    e.run('update_versions', { to: [tall2], part: 'body' });
    expect(spansOf(seq(tall2))).toEqual(once);
  });

  it('keeps the first word of a line that sets in under the opening, and the last word of one that runs over it', () => {
    const { e, tall1, tall2, on, open, seq } = ads();
    open(tall1);
    e.run('move_clips', { clipIds: [on(tall1, 'voice')[0]!.id], to: 1.7 });
    e.run('update_versions', { to: [tall2], part: 'body' });
    expect(spans(on(tall2, 'voice'))).toEqual(['115-295']);
    // Nobody speaks the second opening here, so there is nothing to warn about.
    expect(e.lastNotes).toEqual([]);
    open(tall2);
    e.run('add_clip', { assetId: 'ast_voice', at: 0, duration: 4, beat: 'hook', role: 'voice' });
    e.run('update_versions', { from: tall1, to: [tall2], part: 'body' });
    expect(e.lastNotes).toEqual([expect.stringContaining('starts to speak before the opening has finished')]);
    expect(checkSequence(seq(tall2), e.project)).toEqual([]);
  });

  it('sends every caption with the voice that says it, also when that sets in before the cut or runs on after it', () => {
    const { e, tall1, tall2, on, open } = ads();
    open(tall1);
    e.run('move_clips', { clipIds: [on(tall1, 'voice')[0]!.id], to: 1.6 });
    e.run('add_captions', {});
    const lines = () => on(tall2, 'captions').map((c) => `${c.start} ${c.caption!.words.map((w) => w.text).join(' ')}`);
    const line = on(tall1, 'captions').find((c) => c.name.startsWith('Stop'))!;
    expect(line.start).toBe(48);
    e.run('update_versions', { to: [tall2], part: 'body' });
    expect(lines().slice(0, 3)).toEqual(['0 I threw out four creams the week', '81 I found out.', '112 Stop scrolling now.']);

    // The opening of the second ad says its last word over the first picture of the body, which now stays silent for a moment.
    e.run('move_clips', { clipIds: [on(tall1, 'voice')[0]!.id], to: 3 });
    e.run('add_captions', {});
    open(tall2);
    e.run('move_clips', { clipIds: [on(tall2, 'voice')[0]!.id], to: 6 });
    e.run('add_clip', { assetId: 'ast_voice', at: 3.4, from: 0, to: 1.3, beat: 'hook', role: 'voice' });
    e.run('add_captions', {});
    expect(spans(on(tall2, 'voice'))[0]).toBe('102-141');
    const own = lines().slice(0, 1);
    e.run('update_versions', { from: tall1, to: [tall2], part: 'body' });
    expect(spans(on(tall2, 'voice'))).toEqual(['102-141', '154-334']);
    expect(lines().slice(0, 2)).toEqual([...own, '154 Stop scrolling now.']);
    expect(own).toEqual(['102 Stop scrolling now.']);
  });

  it('cuts footage and speech that run through the whole ad where the opening ends, so the body stays in step', () => {
    const { e, tall1, tall2, seq, open } = ads();
    open(tall1);
    e.run('add_clip', { assetId: 'ast_wide', at: 0, duration: sequenceDuration(seq(tall1)) / 30, from: 20, role: 'broll' });
    e.run('update_versions', { to: [tall2], part: 'body' });
    const corner = seq(tall2).tracks.flatMap((t) => t.clips).filter((c) => c.assetId === 'ast_wide' && c.sourceIn > 15);
    expect(corner.map((c) => [c.start, Math.round(c.sourceIn * 10) / 10])).toEqual([[124, 22]]);
  });

  it('never starts before zero when a sound leads into the body by more than the opening is long', () => {
    const { e, tall1, tall2, on, open, seq } = ads();
    open(tall2);
    e.run('trim_clip', { clipId: on(tall2, 'main')[0]!.id, endBy: -4, ripple: 'all' });
    open(tall1);
    e.run('move_clips', { clipIds: [on(tall1, 'voice')[0]!.id], to: 1.6 });
    const cut = openingEnd(seq(tall2));
    expect(cut).toBeLessThan(8);
    e.run('update_versions', { to: [tall2], part: 'body' });
    expect(on(tall2, 'voice')[0]).toMatchObject({ start: 0 });
    expect(on(tall2, 'voice')[0]!.sourceIn).toBeCloseTo((12 - cut) / 30, 2);
    expect(checkSequence(seq(tall2), e.project)).toEqual([]);
  });

  it('works between timelines with different frame rates', () => {
    const { e, tall1, tall2, seq, open } = ads();
    open(tall2);
    e.run('set_sequence', { fps: 60 });
    e.run('update_versions', { from: tall1, to: [tall2], part: 'body' });
    expect(seq(tall2).fps).toBe(60);
    expect(openingEnd(seq(tall2))).toBe(248);
    expect(sequenceDuration(seq(tall2))).toBe(248 + 273 * 2);
  });

  it('puts the captions of the body where the captions of the other shape are', () => {
    const { e, tall1, square2, seq, open } = ads();
    open(square2);
    e.run('set_caption_style', { style: { y: 0.12 } });
    e.run('update_versions', { from: tall1, to: [square2], part: 'body' });
    const track = seq(square2).tracks.find((t) => t.role === 'captions')!;
    expect(track.captionStyle!.y).toBeCloseTo(0.12);
    expect([seq(square2).width, seq(square2).height]).toEqual([1080, 1080]);
  });

  it('says why it cannot, and changes nothing', () => {
    const { e, tall1, tall2, square1, on, open, seq } = ads();
    const before = e.project;
    const body = (to: string[], from = tall1, extra = {}) => () => e.run('update_versions', { from, to, part: 'body' }, extra);
    expect(body([tall1])).toThrow(/is the one the others are updated from/);
    expect(body(['seq_none'])).toThrow(/No sequence/);
    open(tall1);
    e.run('set_clip', { clipIds: [on(tall1, 'main')[0]!.id], beat: 'problem' });
    expect(body([tall2])).toThrow(/has no opening/);
    expect(body([tall1], tall2)).toThrow(/has no opening to keep/);
    e.run('set_clip', { clipIds: [on(tall1, 'main')[0]!.id], beat: 'hook' });
    const extra = e.run<{ sequenceId: string }>('duplicate_sequence', { sequenceId: tall1, name: 'Only the start', activate: true });
    e.run('delete_ranges', { ranges: [{ start: 2, end: 12 }] });
    expect(body([tall2], extra.sequenceId)).toThrow(/nothing after its opening/);
    open(tall2);
    e.run('set_track', { trackId: seq(tall2).tracks.find((t) => t.role === 'voice')!.id, aiLocked: true });
    expect(body([tall2], tall1, { actor: 'ai' })).toThrow(/protected from AI edits/);
    expect(body([tall2])).not.toThrow();
    e.run('set_track', { trackId: seq(tall2).tracks.find((t) => t.role === 'voice')!.id, locked: true });
    expect(body([tall2])).toThrow(/is locked/);
    // One refusal and none of them is changed.
    const now = e.project;
    expect(body([square1, tall2])).toThrow(/is locked/);
    expect(e.project).toBe(now);
    expect(before).not.toBe(now);
  });

  it('does not put a timeline inside of itself', () => {
    const { e, tall1, tall2, open, seq } = ads();
    open(tall1);
    const project = clone(e.project);
    const last = project.sequences[tall1]!.tracks.find((t) => t.role === 'main')!.clips.at(-1)!;
    Object.assign(last, { kind: 'sequence', sequenceId: tall2 });
    delete last.assetId;
    e.project = project;
    expect(() => e.run('update_versions', { from: tall1, to: [tall2], part: 'body' })).toThrow(/is used inside/);
    expect(checkSequence(seq(tall2), e.project)).toEqual([]);
  });
});

const spansOf = (seq: Sequence) => seq.tracks.map((t) => [t.name, ...spans(t.clips)]);

describe('the same ad in another shape', () => {
  it('is made again from the original and keeps what is its own', () => {
    const { e, tall1, square1, seq, on, open } = ads();
    open(square1);
    e.run('set_sequence', { name: 'Square for the feed', posts: { instagram: { title: '', text: 'My words' } } });
    const before = seq(square1);
    open(tall1);
    e.run('set_text', { clipIds: [on(tall1, 'overlay')[1]!.id], text: 'Three drops' });
    e.run('update_versions', { to: [square1], part: 'all' });
    const after = seq(square1);
    expect(after).toMatchObject({ id: square1, name: 'Square for the feed', width: 1080, height: 1080, variant: before.variant, posts: before.posts, createdAt: before.createdAt });
    expect(after.tracks.flatMap((t) => t.clips.flatMap((c) => c.text?.text ?? []))).toEqual(['First', 'Three drops', 'Serum', 'Shop now']);
    expect(e.project.ad.variants.filter((v) => v.sequenceId === square1)).toHaveLength(1);
    expect(undo(e.project, e.history)!.project.sequences[square1]).toEqual(before);
  });

  it('keeps a title off a face that it would lie on in this shape, and where somebody has put it instead', () => {
    const e = new Editor();
    const samples = Array.from({ length: 51 }, () => [{ x: 0.5, y: 0.5, w: 0.5, h: 0.3 }]);
    e.project = { ...e.project, assets: { ...e.project.assets, ast_me: makeAsset({ id: 'ast_me', kind: 'video', name: 'Me', duration: 10, width: 1080, height: 1920, fps: 30, faces: { interval: 0.2, samples } }) } };
    const tall = e.seq.id;
    e.run('add_clip', { assetId: 'ast_me', at: 0 });
    // Above the face in the high frame. The square one is so much closer that the same place is on the forehead.
    const { clipId } = e.run<{ clipId: string }>('add_text', { text: 'Two drops', at: 0, duration: 4, preset: 'headline', y: -0.24 });
    const { sequenceId: square } = e.run<{ sequenceId: string }>('duplicate_sequence', { aspect: '1:1' });
    const title = () => e.project.sequences[square]!.tracks.flatMap((t) => t.clips).find((c) => c.text)!;
    const hides = () => coveredBy(e.project, e.project.sequences[square]!, title(), ['face']).share;
    expect(hides()).toBe(0);
    e.run('set_clip', { clipIds: [title().id], y: -0.4 });
    e.run('activate_sequence', { sequenceId: tall });
    const again = () => e.run('update_versions', { to: [square], part: 'all' });
    again();
    expect([title().transform.y, hides()]).toEqual([-0.4, 0]);
    // A new place that is just as clear is the one the original wants. The face is as large in the lower frame, so below it is further down.
    e.run('set_clip', { clipIds: [clipId], y: 0.2 });
    again();
    expect(title().transform.y).toBeGreaterThan(0.2);
    expect(hides()).toBe(0);
  });

  it('is refused where it would destroy something: another opening, or a copy in the same shape', () => {
    const { e, tall1, tall2, square2 } = ads();
    expect(() => e.run('update_versions', { from: tall1, to: [square2], part: 'all' })).toThrow(/another ad, not another shape/);
    const { sequenceId } = e.run<{ sequenceId: string }>('duplicate_sequence', { sequenceId: tall1 });
    expect(() => e.run('update_versions', { from: tall1, to: [sequenceId], part: 'all' })).toThrow(/has the same shape/);
    expect(() => e.run('update_versions', { from: tall1, to: [tall2], part: 'all' })).toThrow(/has the same shape/);
  });
});

describe('which ones belong together', () => {
  it('expects the other openings to take the body and the other shapes to be made again', () => {
    const { e, tall1, square1, tall2, square2, seq, open } = ads();
    const list = () => Object.fromEntries(versionsOf(e.project, seq(tall1)).map((v) => [v.seq.id, v.expected ? v.part : `(${v.part})`]));
    expect(list()).toMatchObject({ [square1]: 'all', [tall2]: 'body', [square2]: 'body' });
    // The empty timeline the project began with has nothing to do with them.
    expect(Object.values(list())).toContain('(null)');
    open(tall1);
    const short = e.run<{ sequenceId: string }>('duplicate_sequence', { name: 'H1, 6 s' }).sequenceId;
    expect(list()[short]).toBe('(body)');
    const wide = e.run<{ sequenceId: string }>('duplicate_sequence', { sequenceId: tall1, aspect: '16:9' }).sequenceId;
    expect(list()[wide]).toBe('all');
    // A copy of the short one in another shape belongs to the short one.
    const shortWide = e.run<{ sequenceId: string }>('duplicate_sequence', { sequenceId: short, aspect: '16:9' }).sequenceId;
    expect(versionsOf(e.project, seq(short)).find((v) => v.seq.id === shortWide)).toMatchObject({ part: 'all', expected: true });
    expect(list()[shortWide]).not.toBe('all');
  });

  it('takes the first of the shapes that were built together for the original', () => {
    const { e, tall1, square1, tall2, square2, seq, on, open } = ads();
    const expected = (id: string) => versionsOf(e.project, seq(id)).filter((v) => v.expected).map((v) => [v.seq.id, v.step]);
    expect([originalShape(e.project, seq(tall1)), originalShape(e.project, seq(square1))?.id]).toEqual([undefined, tall1]);
    expect(expected(tall1)).toEqual([[square1, 'same'], [tall2, 'same'], [square2, 'same']]);
    expect(expected(square1)).toEqual([[square2, 'same']]);
    open(square1);
    e.run('set_text', { clipIds: [on(square1, 'overlay')[1]!.id], text: 'Three drops' });
    expect(expected(square1)).toEqual([[square2, 'behind']]);
    expect(expected(tall1)).toEqual([[square1, 'same'], [tall2, 'same'], [square2, 'same']]);
    expect(newsFor(e.project, seq(square2)).map(({ from, version }) => [from.id, version.part])).toEqual([[square1, 'body']]);
    expect(newsFor(e.project, seq(tall1))).toEqual([]);
  });

  it('knows that ads have the same plan in them when they were built again one after the other', () => {
    const { e, tall1, square1, tall2, square2, seq } = ads();
    const steps = (id: string) => versionsOf(e.project, seq(id)).filter((v) => v.expected).map((v) => v.step);
    e.run('set_product', { name: 'Balm' });
    e.run('renew_ads', { sequenceIds: [tall1] });
    expect(steps(tall1)).toEqual(['behind', 'behind', 'behind']);
    for (const id of [square1, tall2, square2]) e.run('renew_ads', { sequenceIds: [id] });
    expect([tall1, square1, tall2].map(steps)).toEqual([['same', 'same', 'same'], ['same'], ['same', 'same', 'same']]);
  });

  it('says nothing about timelines from before it was noted', () => {
    const { e, tall1, square1, on, open, seq } = ads();
    const project = clone(e.project);
    for (const s of Object.values(project.sequences)) {
      delete s.edition;
      delete s.built?.took;
    }
    e.project = project;
    const step = () => versionsOf(e.project, seq(tall1)).find((v) => v.seq.id === square1)!.step;
    expect(step()).toBeNull();
    open(tall1);
    e.run('set_text', { clipIds: [on(tall1, 'overlay')[1]!.id], text: 'Three drops' });
    expect(step()).toBe('behind');
  });

  it('counts a copy whose opening was changed by hand as another opening', () => {
    const e = new Editor();
    e.run('add_clip', { assetId: 'ast_tall', at: 0, duration: 2, beat: 'hook' });
    e.run('add_clip', { assetId: 'ast_wide', at: 2, duration: 5 });
    const first = e.seq.id;
    const { sequenceId } = e.run<{ sequenceId: string }>('duplicate_sequence', { name: 'Other hook' });
    const find = () => versionsOf(e.project, e.project.sequences[first]!).find((v) => v.seq.id === sequenceId)!;
    expect(find()).toMatchObject({ part: 'body', expected: false });
    e.run('replace_media', { clipIds: [e.track('main').clips[0]!.id], assetId: 'ast_still' });
    expect(find()).toMatchObject({ part: 'body', expected: true });
  });
});

describe('copies in another shape', () => {
  it('know their original, are listed as ads, and keep texts clear of the captions and the app buttons', () => {
    const { e, square1, seq, open } = ads();
    open(square1);
    const captions = seq(square1).tracks.find((t) => t.captionStyle)!.captionStyle!;
    // Right above the captions, which have to move up in a tall frame because the app draws over its lower part.
    e.run('add_text', { text: 'Just above the captions', at: 6, duration: 2, y: captions.y - captionHeight(captions, seq(square1)) / 2 - 0.06 });
    const count = e.project.ad.variants.length;
    const { sequenceId } = e.run<{ sequenceId: string }>('duplicate_sequence', { aspect: '9:16' });
    const copy = seq(sequenceId);
    expect(copy.madeFrom).toBe(square1);
    expect(copy.variant).toMatchObject({ parentId: square1, aspect: '9:16' });
    expect(e.project.ad.variants).toHaveLength(count + 1);
    expect(e.project.ad.variants.at(-1)).toMatchObject({ sequenceId, aspect: '9:16' });
    const style = copy.tracks.find((t) => t.captionStyle)!.captionStyle!;
    const text = copy.tracks.flatMap((t) => t.clips).find((c) => c.text?.text.startsWith('Just'))!;
    const bottom = text.transform.y + textHeight(text, copy) / 2;
    expect(bottom).toBeLessThan(style.y - captionHeight(style, copy) / 2);
    expect(bottom).toBeLessThan(0.5 - areaFor(e.project, copy)!.bottom);
    expect(style.y).toBeLessThan(captions.y);
  });

  it('show the same part of a shot as long as the new shape shows as much of it', () => {
    const e = new Editor();
    e.run('set_sequence', { width: 1920, height: 1080 });
    const { clipId } = e.run('add_clip', { assetId: 'ast_tall', at: 0, duration: 2 });
    const square = (y: number) => {
      e.run('set_clip', { clipIds: [clipId], y });
      const { sequenceId } = e.run<{ sequenceId: string }>('duplicate_sequence', { aspect: '1:1', activate: false });
      return e.project.sequences[sequenceId]!.tracks.find((t) => t.role === 'main')!.clips[0]!.transform.y;
    };
    // A tall video is 3.16 times as high as a wide frame and 1.78 times as high as a square one.
    expect(square(0.5)).toBeCloseTo((0.5 * 1.7778) / 3.1605, 3);
    // Near its edge there is less to move, and the frame never shows what is beyond.
    expect(square(1.05)).toBeCloseTo(0.3889, 3);
  });

  it('follow a face when the new shape cuts off more, and leave pictures inside the frame where they are', () => {
    const e = new Editor();
    e.run('set_sequence', { width: 1920, height: 1080 });
    const samples = Array.from({ length: 120 }, () => [{ x: 0.7, y: 0.3, w: 0.1, h: 0.2 }]);
    e.run('patch_asset', { assetId: 'ast_wide', fields: { faces: { interval: 0.5, samples } } });
    e.run('add_clip', { assetId: 'ast_wide', at: 0, duration: 2 });
    const small = e.run('add_clip', { assetId: 'ast_wide', at: 0, duration: 2, role: 'overlay' });
    e.run('set_clip', { clipIds: [small.clipId], scale: 0.3, x: 0.3, y: -0.3 });
    const { sequenceId } = e.run<{ sequenceId: string }>('duplicate_sequence', { aspect: '9:16' });
    const { tracks } = e.project.sequences[sequenceId]!;
    // The wide shot is 3.16 times as wide as the frame, and the face stands 0.2 to the right of its middle.
    expect(tracks.find((t) => t.role === 'main')!.clips[0]!.transform.x).toBeCloseTo(-0.2 * 3.16, 1);
    expect(tracks.find((t) => t.role === 'overlay')!.clips[0]!.transform).toMatchObject({ x: 0.3, y: -0.3, scale: 0.3 });
  });

  it('change nothing in the picture when the shape stays the same', () => {
    const { e, tall1, seq, open } = ads();
    open(tall1);
    e.run('add_text', { text: 'Placed by hand', at: 6, duration: 2, y: 0.47 });
    const { sequenceId } = e.run<{ sequenceId: string }>('duplicate_sequence', {});
    for (let f = 0; f < sequenceDuration(seq(tall1)); f += 5) expect(seen(seq(sequenceId), f)).toEqual(seen(seq(tall1), f));
  });
});

/** What is seen and heard at a frame, without what belongs to an opening that ends at `cut`, and without music, which goes by the start of the ad. */
function* inBody(seq: Sequence, frame: number, cut: number): Generator<string> {
  const end = sequenceDuration(seq) - 15;
  const voiceCrosses = seq.tracks.some((t) => t.role === 'voice' && t.clips.some((c) => c.start < cut && clipEnd(c) > cut));
  for (const track of seq.tracks) {
    for (const c of track.clips) {
      // A song in two pieces is one song, and captions that were moved away from their voice say nothing about where they belong.
      if (track.role === 'music' || c.assetId === 'ast_music' || (c.caption && voiceCrosses) || c.start > frame || clipEnd(c) <= frame || c.caption?.words.length === 0) continue;
      const timed = c.kind === 'video' || (c.kind === 'audio' && track.role === 'voice');
      const mostlyBefore = clipEnd(c) - cut <= cut - c.start;
      if (c.start < cut && (c.beat === 'hook' || (!timed && (mostlyBefore || clipEnd(c) >= end)) || (c.kind === 'audio' && mostlyBefore) || c.kind === 'caption')) continue;
      yield `${c.kind} ${c.assetId ?? c.text?.text ?? c.name} ${timed || c.kind === 'audio' ? Math.round((c.sourceIn + (frame - c.start) / 30) * 50) : ''}`;
    }
  }
}

describe('whatever people do to their ads', () => {
  it.each([0, 40, 80])('leaves every timeline whole, the opening as it was and the body as in the original, and a second time changes nothing (rounds from %i)', (first) => {
    let compared = 0;
    for (let round = first; round < first + 40; round++) {
      const random = seeded(round + 1);
      const { e, tall1, tall2, seq, open } = ads();
      const some = (from: number, to: number) => from + random() * (to - from);
      const attempt = (name: string, input: unknown) => { try { e.run(name, input); } catch (error) { if (!(error instanceof CommandError)) throw error; if (/called with/.test(error.message)) throw error; } };
      for (const id of [tall1, tall2]) {
        open(id);
        for (let i = 0; i < 8; i++) {
          const all = seq(id).tracks.flatMap((t) => t.clips);
          const clip = all[Math.floor(random() * all.length)]!;
          const what = Math.floor(random() * 7);
          if (what === 0) attempt('trim_clip', { clipId: clip.id, endBy: some(-2, 2), ripple: random() < 0.5 ? 'all' : 'none' });
          else if (what === 1) attempt('move_clips', { clipIds: [clip.id], to: some(0, 12) });
          else if (what === 2) attempt('split_clip', { at: some(0, 12) });
          else if (what === 3) attempt('add_text', { text: `Text ${i}`, at: some(0, 10), duration: some(0.5, 9), ...(random() < 0.3 ? { beat: 'hook' } : {}) });
          else if (what === 4) attempt('add_clip', { assetId: random() < 0.5 ? 'ast_voice' : 'ast_music', at: some(0, 10), duration: some(1, 6), role: random() < 0.5 ? 'sfx' : 'voice' });
          else if (what === 5) attempt('delete_ranges', { ranges: [{ start: some(3, 6), end: some(6, 7) }] });
          else attempt('add_clip', { assetId: 'ast_wide', at: some(0, 9), duration: some(1, 5), from: some(0, 30), role: 'broll' });
        }
      }
      const cut = openingEnd(seq(tall2));
      const from = openingEnd(seq(tall1));
      if (!cut || !from || sequenceDuration(seq(tall1)) <= from) continue;
      const before = seq(tall2);
      e.run('update_versions', { from: tall1, to: [tall2], part: 'body' });
      const after = seq(tall2);
      expect(checkSequence(after, e.project), `round ${round}`).toEqual([]);
      expect(openingEnd(after), `round ${round}`).toBeGreaterThanOrEqual(cut);
      const main = (s: Sequence, f: number) => { const c = s.tracks.find((t) => t.role === 'main')!.clips.find((x) => x.start <= f && clipEnd(x) > f); return c && [c.assetId, Math.round((c.sourceIn + (f - c.start) / 30) * 100)]; };
      for (let f = 0; f < cut; f += 3) expect(main(after, f), `round ${round}, frame ${f}`).toEqual(main(before, f));
      for (let f = from; f < sequenceDuration(seq(tall1)); f += 7) {
        const there = [...inBody(seq(tall1), f, from)];
        const here = [...inBody(after, f - from + cut, 0)];
        // Everything the original shows and says is there, one above the other in the same order. The opening may add what stays.
        let at = 0;
        for (const thing of there) {
          at = here.indexOf(thing, at) + 1;
          expect(at, `round ${round}, frame ${f}: ${thing} is not among ${here.join(' / ')}`).toBeGreaterThan(0);
        }
        compared++;
      }
      const once = spansOf(after);
      e.run('update_versions', { from: tall1, to: [tall2], part: 'body' });
      expect(spansOf(seq(tall2)), `round ${round}`).toEqual(once);
    }
    expect(compared).toBeGreaterThan(300);
  });
});
