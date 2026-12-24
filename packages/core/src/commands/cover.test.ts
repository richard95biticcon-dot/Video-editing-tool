import { describe, expect, it } from 'vitest';
import { chooseCovers, coverMoments, coverScene, glanceAt, nearbyMoments, productsAt, quietStretches, rateCover, roomFor, type CoverLook, type Pixels } from '../covers';
import { describeSequence } from '../describe';
import { evaluateScene } from '../evaluate';
import { undo } from '../history';
import { Editor, seeded } from './testing';

const TALL = { width: 1080, height: 1920 };
/** A picture whose brightness is given by a function of its pixels. */
function paint(width: number, height: number, light: (x: number, y: number) => number | [number, number, number]): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const v = light(x, y);
      data.set([...(typeof v === 'number' ? [v, v, v] : v), 255], (y * width + x) * 4);
    }
  }
  return { width, height, data };
}
/** The same picture seen while the camera moved, or out of focus. */
function smear({ width, height, data }: Pixels, across: number, down: number): Pixels {
  return paint(width, height, (x, y) => {
    let [sum, n] = [0, 0];
    for (let b = 0; b <= down; b++) for (let a = 0; a <= across; a++) if (x + a < width && y + b < height) [sum, n] = [sum + data[((y + b) * width + x + a) * 4]!, n + 1];
    return sum / n;
  });
}
/** The same picture with fewer pixels of its own than it is shown with. */
function enlarge({ width, height, data }: Pixels, by: number): Pixels {
  const at = (x: number, y: number) => data[(Math.min(height - 1, y) * width + Math.min(width - 1, x)) * 4]!;
  return paint(Math.round(width * by), Math.round(height * by), (x, y) => {
    const [u, v] = [x / by, y / by];
    const [left, top, a, b] = [Math.floor(u), Math.floor(v), u % 1, v % 1];
    return (at(left, top) * (1 - a) + at(left + 1, top) * a) * (1 - b) + (at(left, top + 1) * (1 - a) + at(left + 1, top + 1) * a) * b;
  });
}
/** Rectangles of random size and brightness: edges in both directions, large areas and small ones. */
function scene(seed: number, width = 180, height = 320, boxes = 70): Pixels {
  const random = seeded(seed);
  const all = Array.from({ length: boxes }, () => ({ x: random() * width, y: random() * height, w: 4 + random() * 40, h: 4 + random() * 40, v: 30 + random() * 200 }));
  return paint(width, height, (x, y) => all.findLast((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h)?.v ?? 120);
}
const look = (frame: number, pixels: Pixels, fields: Partial<CoverLook> = {}): CoverLook => ({ frame, glance: glanceAt(pixels), faces: [], products: [], ...fields });
const film = (e: Editor, at: number, from: number, duration = 4) => e.run('add_clip', { assetId: 'ast_wide', at, from, duration, role: 'main' }).clipId;

describe('which frames are looked at', () => {
  it('leaves out cuts, blends, entrances and fades', () => {
    const e = new Editor();
    const [a, b] = [film(e, 0, 0), film(e, 4, 20)];
    film(e, 8, 40);
    e.run('set_transition', { clipIds: [b], type: 'dissolve', seconds: 1 });
    e.run('set_motion', { clipIds: [a], in: { id: 'fade', seconds: 0.5 } });
    e.run('set_keyframes', { clipId: b, path: 'opacity', keys: [{ t: 2, v: 1 }, { t: 2.5, v: 0 }, { t: 3, v: 0 }] });
    const quiet = quietStretches(e.project, e.seq);
    const inside = (frame: number) => quiet.some((s) => s.start <= frame && frame < s.end);
    for (const frame of [0, 5, 14, 105, 119, 120, 134, 181, 194, 239, 240, 359]) expect([frame, inside(frame)]).toEqual([frame, false]);
    for (const frame of [16, 60, 100, 150, 176, 220, 300]) expect([frame, inside(frame)]).toEqual([frame, true]);
    const moments = coverMoments(quiet, 30);
    expect(moments.every(inside)).toBe(true);
    // One shot is not looked at from another one.
    expect(nearbyMoments(quiet, 60, 30).every((f) => Math.abs(f - 60) <= 14 && inside(f))).toBe(true);
    expect(nearbyMoments(quiet, 17, 30).every((f) => f >= 15)).toBe(true);
  });

  it('knows the cuts inside a file, and looks into every shot of a long video without looking at everything', () => {
    const e = new Editor();
    e.project = { ...e.project, assets: { ...e.project.assets, ast_wide: { ...e.project.assets.ast_wide!, scenes: [2, 30.5] } } };
    e.run('add_clip', { assetId: 'ast_wide', at: 0, duration: 60, role: 'main' });
    const quiet = quietStretches(e.project, e.seq);
    expect(quiet.map((s) => [s.start, s.end])).toEqual([[5, 55], [65, 910], [920, 1795]]);
    const moments = coverMoments(quiet, 30, 20);
    expect(moments.length).toBeLessThanOrEqual(22);
    expect(quiet.every((s) => moments.some((f) => f >= s.start && f < s.end))).toBe(true);
  });

  it('looks at a video of nothing but words, too', () => {
    const e = new Editor();
    e.run('add_text', { text: 'Only words', at: 0, duration: 4, preset: 'headline' });
    expect(coverMoments(quietStretches(e.project, e.seq), 30).length).toBeGreaterThan(0);
  });
});

describe('what the pixels say', () => {
  it('tells sharp from blurred pictures, whatever they show', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const sharp = scene(seed, 180, 320, seed * 25);
      const values = [sharp, smear(sharp, 5, 0), smear(sharp, 4, 4)].map((p) => glanceAt(p).sharp);
      expect(values[0]!).toBeGreaterThan(0.75);
      expect(values[1]!).toBeLessThan(0.45);
      expect(values[2]!).toBeLessThan(0.25);
    }
  });

  it('does not take enlarged footage for blurred, and still sees movement in it', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const sharp = scene(seed, 180, 320, seed * 25);
      expect(glanceAt(enlarge(sharp, 1.8)).sharp).toBeGreaterThan(0.5);
      expect(glanceAt(enlarge(smear(sharp, 6, 0), 1.8)).sharp).toBeLessThan(0.32);
    }
  });

  it('finds the calm place, and keeps faces and the product free', () => {
    const busyBelow = glanceAt(paint(180, 320, (x, y) => (y > 150 ? ((x >> 2) + (y >> 2)) % 2 * 160 + 40 : 200 - y / 4)));
    expect(roomFor(busyBelow, TALL)).toMatchObject({ x: 0, calm: 1 });
    expect(roomFor(busyBelow, TALL).y).toBeLessThan(-0.15);
    const busyAbove = glanceAt(paint(180, 320, (x, y) => (y < 170 ? ((x >> 2) + (y >> 2)) % 2 * 160 + 40 : 90)));
    expect(roomFor(busyAbove, TALL).y).toBeGreaterThan(0.12);
    const calm = glanceAt(paint(180, 320, () => 120));
    const face = { x: 0.3, y: 0.15, width: 0.4, height: 0.25 };
    const under = roomFor(calm, TALL, [face]);
    expect(under.y - 0.1).toBeGreaterThan(face.y + face.height - 0.5 - 0.001);
    // In a wide picture words stand beside a person.
    const wide = roomFor(calm, { width: 1920, height: 1080 }, [{ x: 0.55, y: 0.1, width: 0.3, height: 0.7 }]);
    expect(wide.x).toBeLessThan(-0.15);
    // What a profile page cuts off is no place for words.
    for (const g of [busyBelow, busyAbove, calm]) expect(Math.abs(roomFor(g, TALL).y) + 0.1).toBeLessThanOrEqual(0.375);
  });
});

describe('which frames are offered', () => {
  const portrait = scene(3);
  const face = { x: 0.3, y: 0.45, width: 0.4, height: 0.26 };

  it('likes open eyes, a large product and a sharp picture, and says why', () => {
    const rate = (fields: Partial<CoverLook>, pixels = portrait) => rateCover(look(0, pixels, fields), TALL);
    const open = rate({ faces: [{ ...face, eyes: 0.9, turned: 0.1 }] });
    const shut = rate({ faces: [{ ...face, eyes: 0.1, turned: 0.1 }] });
    const none = rate({});
    expect(open.good).toContain('Large face, eyes open');
    expect(shut.weak).toContain('Eyes closed');
    expect(open.score).toBeGreaterThan(none.score);
    expect(none.score).toBeGreaterThan(shut.score);
    expect(rate({ faces: [{ ...face, eyes: 0.9, turned: 0.95 }] }).score).toBeLessThan(open.score);
    expect(rate({ products: [{ area: { x: 0.2, y: 0.3, width: 0.6, height: 0.5 } }] }).good).toContain('Product large');
    expect(rate({}, smear(portrait, 5, 5)).weak).toContain('A little blurred');
    expect(rate({}, paint(180, 320, () => 3))).toMatchObject({ score: -1, weak: ['Nothing to see', 'Dark'] });
  });

  it('offers different pictures, and never an empty one', () => {
    const shots = [{ start: 0, end: 100 }, { start: 100, end: 200 }, { start: 200, end: 300 }];
    const shot = (i: number, frame: number, eyes: number) => look(i * 100 + frame, scene(20 + i), { faces: [{ ...face, eyes }] });
    const looks = [0, 1, 2].flatMap((i) => [10, 40, 70].map((frame) => shot(i, frame, i === 0 ? 0.95 : 0.6)));
    const offers = chooseCovers([...looks, look(299, paint(180, 320, () => 0))], TALL, shots, 30, 3);
    // The best shot has three good moments, but one of each says more.
    expect(offers.map((o) => Math.floor(o.frame / 100)).sort()).toEqual([0, 1, 2]);
    expect(Math.floor(offers[0]!.frame / 100)).toBe(0);
    // The nine moments are three pictures, so there is no fourth offer.
    expect(chooseCovers([...looks, look(299, paint(180, 320, () => 0))], TALL, shots, 30, 6)).toHaveLength(3);
  });

  it('leaves out smeared pictures and shut eyes, as long as there is anything else', () => {
    const shots = [{ start: 0, end: 100 }, { start: 100, end: 200 }];
    const smeared = [10, 40, 70].map((frame) => look(frame, smear(scene(frame), 8, 0)));
    const shut = look(110, scene(9), { faces: [{ ...face, eyes: 0.05 }] });
    const fair = look(150, scene(12));
    expect(chooseCovers([...smeared, shut, fair], TALL, shots, 30).map((o) => o.frame)).toEqual([150]);
    expect(chooseCovers([...smeared, shut], TALL, shots, 30).length).toBeGreaterThan(1);
  });

  it('knows where the product is when the project has a picture of it', () => {
    const e = new Editor();
    film(e, 0, 0);
    e.run('add_clip', { assetId: 'ast_still', at: 0, duration: 4, role: 'overlay', fit: 'contain' });
    expect(productsAt(e.project, e.seq, 30)).toEqual([]);
    e.project = { ...e.project, assets: { ...e.project.assets, ast_still: { ...e.project.assets.ast_still!, role: 'product' } } };
    const [product] = productsAt(e.project, e.seq, 30);
    expect(product!.area).toMatchObject({ width: 1, height: 0.5625 });
    // A film that was made out of that picture shows it as well, but nobody knows where.
    e.project = { ...e.project, assets: { ...e.project.assets, ast_wide: { ...e.project.assets.ast_wide!, ai: { provider: 'x', model: 'y', capability: 'image-to-video', sourceAssetIds: ['ast_still'] } } } };
    expect(productsAt(e.project, e.seq, 30)).toContainEqual({});
  });
});

describe('set_cover', () => {
  function start() {
    const e = new Editor();
    const clips = [film(e, 0, 0), film(e, 4, 20), film(e, 8, 40)];
    return { e, clips };
  }
  const second = (e: Editor) => {
    const { at } = e.seq.cover!;
    const clip = e.track('main').clips.find((c) => c.start <= at && at < c.start + c.duration)!;
    return clip.sourceIn + (at - clip.start) / 30;
  };

  it('remembers the moment and a title, changes only what is named, and is one step of undo each time', () => {
    const { e } = start();
    expect(() => e.run('set_cover', { title: 'Hello' })).toThrow('Say which moment');
    expect(e.run('set_cover', { at: 5, title: 'Pasta in *5 minutes*' })).toMatchObject({ at: 5, title: 'Pasta in *5 minutes*' });
    const first = e.seq.cover!;
    expect(first.title!.text.style.size).toBe(115);
    e.run('set_cover', { x: 0.1, y: 0.2, style: { size: 120 } });
    e.run('set_cover', { title: 'Ready in *5*' });
    expect(e.seq.cover).toMatchObject({ at: 150, title: { x: 0.1, y: 0.2, text: { text: 'Ready in *5*', style: { size: 120 } } } });
    e.run('set_cover', { preset: 'native' });
    expect(e.seq.cover!.title).toMatchObject({ x: 0.1, y: 0.2, text: { text: 'Ready in *5*', style: { font: 'Inter', size: 73 } } });
    e.run('set_cover', { title: null });
    expect(e.seq.cover).toEqual({ at: 150 });
    const back = undo(e.project, e.history)!;
    expect(back.project.sequences[e.seq.id]!.cover!.title!.text.text).toBe('Ready in *5*');
    e.run('set_cover', { at: null });
    expect('cover' in e.seq).toBe(false);
  });

  it('keeps the words where a profile page shows them', () => {
    const { e } = start();
    e.run('set_cover', { at: 1, title: 'FREE SHIPPING', preset: 'badge' });
    expect(Math.abs(e.seq.cover!.title!.y)).toBeLessThan(0.36);
  });

  it('shows what it showed when the video is edited, and says so when that is gone', () => {
    const { e, clips } = start();
    e.run('set_cover', { at: 9 });
    expect(second(e)).toBeCloseTo(41, 1);
    e.run('delete_ranges', { ranges: [{ start: 1, end: 3 }] });
    expect(e.seq.cover!.at).toBe(210);
    expect(second(e)).toBeCloseTo(41, 1);
    e.run('set_sequence', { fps: 60 });
    expect([420, 421]).toContain(e.seq.cover!.at);
    e.run('set_sequence', { fps: 30 });
    expect(e.seq.cover!.at).toBe(210);
    e.run('delete_clips', { clipIds: [clips[2]] });
    expect(e.seq.cover!.gone).toBe(true);
    expect(describeSequence(e.project, e.seq)).toContain('cover: its moment was cut out');
    // Undo brings the clip and the cover back.
    const back = undo(e.project, e.history)!;
    expect(back.project.sequences[e.seq.id]!.cover).toEqual({ at: 210 });
    e.run('set_cover', { at: 1 });
    expect(e.seq.cover).toEqual({ at: 30 });
  });

  it('goes by the picture, not by the words and the music that run on over a cut', () => {
    const { e } = start();
    e.run('add_text', { text: 'All the way', at: 0, duration: 12, preset: 'headline' });
    e.run('add_clip', { assetId: 'ast_music', at: 0, duration: 12, role: 'music' });
    e.run('set_cover', { at: 6, title: 'Look' });
    e.run('delete_ranges', { ranges: [{ start: 5.5, end: 6.5 }] });
    expect(e.seq.cover).toMatchObject({ gone: true, title: { text: { text: 'Look' } } });
    expect(e.seq.cover!.at).toBe(165);
  });

  it('follows the picture that lies on top, when that fills the frame', () => {
    const { e } = start();
    const { clipId } = e.run('add_clip', { assetId: 'ast_tall', at: 5, from: 2, duration: 3, role: 'broll' });
    // A logo in the corner is not what the cover shows.
    const logo = e.run('add_clip', { assetId: 'ast_still', at: 4, duration: 6, role: 'overlay' }).clipId as string;
    e.run('set_clip', { clipIds: [logo], scale: 0.2, x: 0.3 });
    e.run('set_cover', { at: 6 });
    e.run('move_clips', { clipIds: [clipId as string], to: 7 });
    expect(e.seq.cover).toEqual({ at: 240 });
    e.run('delete_clips', { clipIds: [logo] });
    expect(e.seq.cover).toEqual({ at: 240 });
    e.run('delete_clips', { clipIds: [clipId as string] });
    expect(e.seq.cover!.gone).toBe(true);
  });

  it('is drawn without the texts of the video, unless they are wanted, and with its own title at rest', () => {
    const { e } = start();
    e.run('add_text', { text: 'In the video', at: 0, duration: 8, preset: 'headline' });
    e.run('set_cover', { at: 5, title: 'On the cover', preset: 'shout' });
    const shown = (words?: true) => {
      const { project, sequenceId, frame } = coverScene(e.project, e.seq.id, { ...e.seq.cover!, ...(words ? { words } : {}) });
      return evaluateScene(project.sequences[sequenceId]!, frame).items.map((i) => (i.type === 'layer' ? i.layer : null)!);
    };
    expect(shown().map((l) => l.clip.text?.text ?? l.clip.kind)).toEqual(['video', 'On the cover']);
    expect(shown(true).map((l) => l.clip.text?.text ?? l.clip.kind)).toEqual(['video', 'In the video', 'On the cover']);
    expect(shown().at(-1)!.motion).toMatchObject({ opacity: 1, scale: 1 });
    // A track that plays alone does not hide the title, and what it hides stays hidden.
    e.run('set_track', { trackId: e.track('main').id, solo: true });
    expect(shown(true).map((l) => l.clip.text?.text ?? l.clip.kind)).toEqual(['video', 'On the cover']);
  });

  it('counts a title card among the texts, although it is a timeline of its own', () => {
    const { e, clips } = start();
    const kinds = (words?: true) => {
      const { project, sequenceId, frame } = coverScene(e.project, e.seq.id, { at: 180, ...(words ? { words } : {}) });
      return evaluateScene(project.sequences[sequenceId]!, frame).items.map((i) => (i.type === 'layer' ? i.layer.clip.kind : null));
    };
    const quiet = quietStretches(e.project, e.seq);
    const { clipId } = e.run('add_ready_scene', { scene: 'quote', at: 5, words: { Quote: 'Still sharp', 'Who said it': 'Tomas' } });
    expect([kinds(), kinds(true)]).toEqual([['video'], ['video', 'sequence']]);
    // No moment is left out because the card comes in there, and none is offered because of it.
    expect(quietStretches(e.project, e.seq)).toEqual(quiet);
    // A cover that shows the card goes along with it, one that does not stays with the footage.
    e.run('set_cover', { at: 6, words: true });
    e.run('move_clips', { clipIds: [clipId], to: 7 });
    expect(e.seq.cover).toEqual({ at: 240, words: true });
    e.run('set_cover', { words: false });
    e.run('move_clips', { clipIds: [clipId], to: 5 });
    expect(e.seq.cover).toEqual({ at: 240 });
    // Footage in a timeline of its own is footage.
    e.run('nest_clips', { clipIds: [clips[1]] });
    expect(kinds()).toEqual(['sequence']);
  });

  it('shows the texts by itself when there is nothing else to see', () => {
    const e = new Editor();
    e.run('add_text', { text: 'Only words', at: 0, duration: 4, preset: 'headline' });
    expect(e.run('set_cover', { at: 2 })).toMatchObject({ words: true });
    e.run('set_cover', { words: false });
    e.run('set_cover', { title: 'Mine' });
    expect(e.seq.cover!.words).toBeUndefined();
  });

  it('follows a title style of the project', () => {
    const { e } = start();
    const { clipId } = e.run('add_text', { text: 'Hook', at: 0, preset: 'headline' });
    const { styleId } = e.run<{ styleId: string }>('add_text_style', { clipId, name: 'Big hook' });
    e.run('set_cover', { at: 5, title: 'Cover', follows: styleId, style: { size: 140 } });
    e.run('set_text_style', { styleId, style: { fill: '#ff0000' } });
    expect(e.seq.cover!.title!.text.style).toMatchObject({ fill: '#ff0000', size: 140 });
    e.run('remove_text_style', { styleId });
    expect(e.seq.cover!.title!.text.follows).toBeUndefined();
    expect(() => e.run('set_cover', { follows: styleId })).toThrow('No title style');
  });

  it('goes along into a copy', () => {
    const { e } = start();
    e.run('set_cover', { at: 9, title: 'Cover' });
    e.run('duplicate_sequence', { aspect: '1:1' });
    expect(e.seq.cover).toMatchObject({ at: 270, title: { text: { text: 'Cover' } } });
    expect(second(e)).toBeCloseTo(41, 1);
  });
});
