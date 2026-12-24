import { describe, expect, it } from 'vitest';
import { overlap, roughBox, upright } from '../boxes';
import { compare } from '../compare';
import { findIn, passagesOf } from '../contents';
import { makeAsset } from '../defaults';
import { describeSequence } from '../describe';
import { writtenOn } from '../dub';
import { makeLayer, nestedFrame } from '../evaluate';
import { fieldsOf } from '../fill';
import { undo } from '../history';
import { clearOf, READY_SCENES, sceneParts, sceneSeconds, textsOn, usualSeconds, type ReadyScene } from '../readyScenes';
import { nestedIn, pieceOf } from '../shelf';
import { clipEnd, sequenceDuration, timelinesOf } from '../timeline';
import type { Clip, Project, Sequence } from '../types';
import { versionsOf } from '../versions';
import { Editor } from './testing';

type Made = { clipId: string; sequenceId: string; start: number; end: number; pieces: Record<string, string>; needs: number };

function film([width, height] = [1080, 1920]): Editor {
  const e = new Editor();
  e.run('set_sequence', { width, height });
  e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: 20, fit: 'cover' });
  const bottle = makeAsset({ id: 'ast_bottle', kind: 'image', name: 'bottle.png', width: 500, height: 1300, hasAlpha: true });
  e.project = { ...e.project, assets: { ...e.project.assets, ast_bottle: bottle } };
  return e;
}
const layer = (e: Editor, id: string): number => e.seq.tracks.findIndex((t) => t.clips.some((c) => c.id === id));
const inside = (e: Editor, clipId: string): Sequence => e.project.sequences[e.clip(clipId).sequenceId!]!;
const part = (e: Editor, clipId: string, name: string): Clip => sceneParts(inside(e, clipId)).get(name)!.clip;
const names = (e: Editor, clipId: string): string[] => [...sceneParts(inside(e, clipId)).keys()];
const box = (e: Editor, clipId: string, name: string) => upright(roughBox(e.project, inside(e, clipId), part(e, clipId, name))!);
/** Every edit has to be taken back completely. */
function undone(e: Editor, before: Editor['project']): void {
  expect(undo(e.project, e.history)!.project).toEqual(before);
}

describe('a scene from its elements', () => {
  const PANEL = { name: 'Panel', shape: 'rect', x: 0, y: 0.1, width: 0.8, height: 0.2, fill: '#101820', radius: 24 } as const;
  const elements = [PANEL, { name: 'Words', text: 'Two for one', y: 0.1, at: 0.5 }, { name: 'Ring', mark: 'circled', y: 0.1, width: 0.3, height: 0.05, at: 1 }];

  it('is one clip on the film with a timeline of its own, below the captions', () => {
    const e = film();
    e.run('write_captions', { lines: [{ text: 'Hello there', start: 0, end: 5 }] });
    const before = e.project;
    const made = e.run<Made>('add_scene', { name: 'Offer', at: 2, duration: 3, elements });
    expect(e.clip(made.clipId)).toMatchObject({ kind: 'sequence', name: 'Offer', start: 60, duration: 90 });
    expect(names(e, made.clipId)).toEqual(['Panel', 'Words', 'Ring']);
    expect(inside(e, made.clipId)).toMatchObject({ width: 1080, height: 1920, background: '#00000000', scene: { id: 'own' } });
    expect(sequenceDuration(inside(e, made.clipId))).toBe(90);
    const captions = e.seq.tracks.findIndex((t) => t.role === 'captions');
    expect(layer(e, made.clipId)).toBeGreaterThan(layer(e, e.track('main').clips[0]!.id));
    expect(layer(e, made.clipId)).toBeLessThan(captions);
    expect(e.lastNotes).toEqual([]);
    undone(e, before);
  });

  it('lets each piece come and go when it should, all that stay to the end in the same frame', () => {
    const e = film();
    const { clipId } = e.run<Made>('add_scene', { at: 1, duration: 3.017, elements: [...elements, { name: 'Early', text: 'Gone', y: -0.3, at: 0.2, until: 1.1 }] });
    expect(part(e, clipId, 'Early')).toMatchObject({ start: 6, duration: 27 });
    expect(new Set(['Panel', 'Words', 'Ring'].map((name) => clipEnd(part(e, clipId, name)))).size).toBe(1);
  });

  it('writes in a colour that can be read on the shape behind, and with a shadow on the film', () => {
    const e = film();
    const { clipId } = e.run<Made>('add_scene', { at: 0, elements: [PANEL, { name: 'On it', text: 'Dark ground', y: 0.1 }, { name: 'Off it', text: 'On the film', y: -0.3 }] });
    expect(part(e, clipId, 'On it').text!.style).toMatchObject({ fill: '#ffffff', shadow: { enabled: false } });
    expect(part(e, clipId, 'Off it').text!.style.shadow.enabled).toBe(true);
    const light = e.run<Made>('add_scene', { at: 0, elements: [{ ...PANEL, fill: '#f4f1ea' }, { name: 'On it', text: 'Light ground', y: 0.1 }] });
    expect(part(e, light.clipId, 'On it').text!.style.fill).toBe('#111111');
  });

  it('hangs an element on the point that was named', () => {
    const e = film();
    const { clipId } = e.run<Made>('add_scene', { at: 0, elements: [
      { name: 'Box', shape: 'rect', x: -0.4, y: 0, width: 0.2, height: 0.1, pin: 'top-left' },
      { name: 'Words', text: 'As long as they get', x: -0.4, y: -0.2, pin: 'left' },
      { name: 'Picture', assetId: 'ast_wide', x: 0.4, y: 0.4, width: 0.5, height: 0.5, pin: 'bottom-right' },
    ] });
    const [left, top] = [0.1 * 1080, 0.5 * 1920];
    const shape = box(e, clipId, 'Box');
    expect([shape.cx - shape.width / 2, shape.cy - shape.height / 2]).toEqual([expect.closeTo(left), expect.closeTo(top)]);
    expect(box(e, clipId, 'Words').cx - box(e, clipId, 'Words').width / 2).toBeCloseTo(left);
    expect(part(e, clipId, 'Words').text!.style.align).toBe('left');
    const picture = box(e, clipId, 'Picture');
    expect([picture.cx + picture.width / 2, picture.cy + picture.height / 2]).toEqual([expect.closeTo(0.9 * 1080), expect.closeTo(0.9 * 1920)]);
    // All of a wide film in a room half as wide as the frame.
    expect(picture.width).toBeCloseTo(540);
  });

  it('takes keyframes in seconds of the scene, for the point an element hangs on', () => {
    const e = film();
    const { clipId } = e.run<Made>('add_scene', { at: 4, duration: 4, elements: [{ name: 'Bar', shape: 'rect', x: -0.4, y: 0, width: 0.2, height: 0.1, pin: 'left', at: 1, moves: [{ of: 'x', keys: [{ t: 1, v: -0.4, ease: 'out' }, { t: 2, v: 0.2 }] }, { of: 'width', keys: [{ t: 1, v: 0.1 }, { t: 3, v: 0.6 }] }] }] });
    const bar = part(e, clipId, 'Bar');
    expect(bar.keyframes['transform.x']).toMatchObject([{ t: 0, v: expect.closeTo(-0.3) }, { t: 30, v: expect.closeTo(0.3) }]);
    expect(bar.keyframes['shape.width']).toMatchObject([{ t: 0, v: 0.1 }, { t: 60, v: 0.6 }]);
    expect(bar.motionIn).toBeUndefined();
  });

  it('says what is wrong with an element by its name', () => {
    const e = film();
    const add = (...list: object[]) => () => e.run('add_scene', { at: 0, duration: 2, elements: list });
    expect(add({ name: 'Both', text: 'a', shape: 'rect' })).toThrow('"Both" has text and shape');
    expect(add({ name: 'Nothing' })).toThrow('"Nothing" has nothing to show');
    expect(add({ name: 'Late', text: 'a', at: 2.5 })).toThrow('"Late" comes at 2.5 s, but the scene ends after 2 s');
    expect(add({ name: 'One', text: 'a' }, { name: 'One', text: 'b' })).toThrow('Two elements are called "One"');
    expect(add({ name: 'Song', assetId: 'ast_music' })).toThrow('is not a picture');
    expect(Object.keys(e.project.sequences)).toHaveLength(1);
  });

  it('changes one piece and leaves the others alone', () => {
    const e = film();
    const { clipId } = e.run<Made>('add_scene', { at: 0, duration: 3, elements });
    const before = e.project;
    const others = inside(e, clipId).tracks.map((t) => t.clips[0]!);
    e.run('change_scene', { clipId, elements: [{ name: 'Words', text: 'Three for two', y: 0.12, at: 0.2 }, { name: 'New', shape: 'star' }], remove: ['Ring'] });
    expect(names(e, clipId)).toEqual(['Panel', 'Words', 'New']);
    expect(part(e, clipId, 'Panel')).toEqual(others[0]);
    expect(part(e, clipId, 'Words').text!.text).toBe('Three for two');
    expect(e.seq.tracks.flatMap((t) => t.clips).filter((c) => c.kind === 'sequence')).toHaveLength(1);
    undone(e, before);
    expect(() => e.run('change_scene', { clipId, remove: ['Ring'] })).toThrow('is called "Ring"');
    expect(() => e.run('change_scene', { clipId, remove: ['Panel', 'Words', 'New'] })).toThrow('Nothing would be left');
  });

  it('gets longer and shorter as a whole', () => {
    const e = film();
    const { clipId } = e.run<Made>('add_scene', { at: 0, duration: 3, elements });
    e.run('change_scene', { clipId, duration: 5 });
    expect(e.clip(clipId).duration).toBe(150);
    expect(sequenceDuration(inside(e, clipId))).toBe(150);
    expect(() => e.run('change_scene', { clipId, duration: 0.8 })).toThrow('"Ring" only comes after 0.8 s');
  });

  it('goes to a track above when it gets longer than there is room on its own', () => {
    const e = film();
    const { clipId } = e.run<Made>('add_scene', { at: 0, duration: 3, elements });
    const home = e.seq.tracks[layer(e, clipId)]!;
    const { clipId: next } = e.run('add_text', { text: 'And then this', at: 3.5, duration: 2, trackId: home.id });
    e.run('change_scene', { clipId, duration: 3.5 });
    expect([layer(e, clipId), clipEnd(e.clip(clipId))]).toEqual([layer(e, next), 105]);
    e.run('change_scene', { clipId, duration: 5 });
    expect(clipEnd(e.clip(clipId))).toBe(150);
    expect(layer(e, clipId)).toBeGreaterThan(layer(e, next));
    expect([e.clip(next).start, clipEnd(e.clip(next))]).toEqual([105, 165]);
  });

  it('keeps the names and the room of its pieces while somebody types on them', () => {
    const e = film();
    const { sequenceId, pieces } = e.run<Made>('add_scene', { at: 0, elements: [{ name: 'Words', text: 'Short', style: { size: 90 }, width: 0.6, height: 0.06 }] });
    e.run('activate_sequence', { sequenceId });
    const type = (input: object) => e.run('set_text', { clipIds: [pieces.Words!], ...input });
    type({ text: 'A good deal longer than it was before' });
    expect(e.clip(pieces.Words!)).toMatchObject({ name: 'Words', text: { room: { size: 90 } } });
    expect(e.clip(pieces.Words!).text!.style.size).toBeLessThan(60);
    type({ text: 'Short' });
    expect(e.clip(pieces.Words!).text!.style.size).toBe(90);
    // Somebody who asks for a size gets it.
    type({ style: { size: 200 } });
    type({ text: 'Longer again than that' });
    expect(e.clip(pieces.Words!).text!.style.size).toBe(200);
  });

  it('is filled in by the names of its pieces, and changes only where it was meant to', () => {
    const e = film();
    const { clipId, sequenceId } = e.run<Made>('add_scene', { at: 0, duration: 2, elements: [{ name: 'Words', text: 'Short', style: { size: 90 }, width: 0.6, height: 0.06 }, { name: 'Picture', assetId: 'ast_still', width: 0.4, height: 0.2 }] });
    const [again] = e.run<{ newClipIds: string[] }>('duplicate_clips', { clipIds: [clipId] }).newClipIds as [string];
    expect(e.clip(again).sequenceId).toBe(sequenceId);
    e.run('fill_scene', { clipId: again, words: { Words: 'A good deal longer than it was before' }, pictures: { Picture: 'ast_wide' } });
    // The other one shows what it showed.
    expect(part(e, clipId, 'Words').text).toMatchObject({ text: 'Short', style: { size: 90 } });
    expect(part(e, again, 'Words').text!.style.size).toBeLessThan(60);
    // In the room of the square one there is less height to a wide picture.
    expect(box(e, again, 'Picture').width).toBeCloseTo(box(e, clipId, 'Picture').width);
    expect(part(e, again, 'Picture').kind).toBe('video');
    expect(() => e.run('fill_scene', { clipId, words: { Headline: 'x' } })).toThrow('has no text called "Headline"');
    expect(() => e.run('fill_scene', { clipId, words: { Words: ' ' } })).toThrow('cannot be empty');
    expect(() => e.run('fill_scene', { clipId, look: { accent: '#ff0000' } })).toThrow('piece by piece');
  });
});

describe('ready scenes', () => {
  const SHAPES = { tall: [1080, 1920], square: [1080, 1080], wide: [1920, 1080], feed: [1080, 1350] };
  const pictures = (scene: ReadyScene, id = 'ast_bottle') => Object.fromEntries(scene.pictures.map((p) => [p.name, id]));
  const add = (e: Editor, id: string, more: object = {}) => e.run<Made>('add_ready_scene', { scene: id, at: 2, pictures: pictures(READY_SCENES.find((s) => s.id === id)!), ...more });
  const longest = (scene: ReadyScene) => Object.fromEntries(scene.blanks.map((b) => [b.name, b.name.endsWith('price') ? '€12,345.00' : 'Words that are longer than anybody would like them to be, and then some more of them still '.repeat(3).slice(0, b.max).trim()]));

  for (const [shape, frame] of Object.entries(SHAPES)) {
    it.each(READY_SCENES)(`$name keeps its words clear of each other and of the edges in a ${shape} frame`, (scene) => {
      for (const words of [{}, longest(scene)]) {
        const e = film(frame as [number, number]);
        const { clipId } = add(e, scene.id, { words });
        const clear = clearOf(e.project, e.seq, e.clip(clipId));
        const texts = scene.blanks.filter((b) => !b.read && names(e, clipId).includes(b.name)).map((b) => ({ name: b.name, ...box(e, clipId, b.name) }));
        for (const one of texts) {
          const [left, right, top, bottom] = [one.cx - one.width / 2 - e.seq.width / 2, one.cx + one.width / 2 - e.seq.width / 2, one.cy - one.height / 2 - e.seq.height / 2, one.cy + one.height / 2 - e.seq.height / 2];
          expect(Math.min(left - clear.left, clear.right - right, top - clear.top, clear.bottom - bottom), `${one.name}: ${[left, top, right, bottom].map(Math.round).join(', ')} in ${JSON.stringify(clear)}`).toBeGreaterThan(-12);
          for (const other of texts) if (other.name < one.name) expect(overlap(one, other), `${one.name} on ${other.name}`).toBeLessThan(0.02);
        }
      }
    });
  }

  it.each(READY_SCENES)('$name can be laid into a banner', (scene) => {
    for (const frame of [[1500, 500], [300, 600], [160, 600]] as const) {
      const e = film([...frame]);
      const { clipId } = add(e, scene.id);
      expect(names(e, clipId).length).toBeGreaterThan(0);
    }
  });

  it('last as long as they need, and everything on them has come by then', () => {
    for (const scene of READY_SCENES) {
      const e = film();
      const { clipId, needs } = add(e, scene.id);
      expect(e.clip(clipId).duration, scene.id).toBe(Math.round(needs * 30));
      expect(sceneSeconds(e.project, e.seq, e.clip(clipId))).toBe(needs);
      expect(Math.abs(usualSeconds(scene) - needs), scene.id).toBeLessThan(0.5);
      for (const { clip } of sceneParts(inside(e, clipId)).values()) expect(clip.start + (clip.motionIn?.duration ?? 0), `${scene.id}: ${clip.name}`).toBeLessThan(needs * 30 - 10);
    }
  });

  it('say in the timeline what stands on them, and are no versions of the film', () => {
    const e = film();
    const { clipId, sequenceId } = add(e, 'features', { words: { 'Feature 1': 'Sharp for\nmonths', 'Feature 3': '' } });
    const line = describeSequence(e.project, e.seq).split('\n').find((l) => l.includes(clipId))!;
    expect(line).toContain(`${sequenceId} "Three features" scene=features (`);
    expect(line).toContain('Product=ast_bottle');
    expect(line).toContain('Feature 1="Sharp for months"');
    expect(line).not.toContain('Feature 3');
    expect(versionsOf(e.project, e.seq)).toEqual([]);
  });

  it('stay as they were at their end while the clip goes on', () => {
    const e = film();
    const { clipId } = add(e, 'name', { duration: 9 });
    const nested = inside(e, clipId);
    expect(sequenceDuration(nested)).toBeLessThan(9 * 30);
    const at = (seconds: number) => nestedFrame(makeLayer(e.clip(clipId), e.seq.tracks[layer(e, clipId)]!, (2 + seconds) * 30, 30), nested);
    expect(at(1)).toBe(30);
    expect(at(8)).toBe(sequenceDuration(nested) - 1);
  });

  it('ask for their words and pictures by name', () => {
    const e = film();
    expect(() => add(e, 'name', { words: { name: 'Mira' } })).toThrow('has no text called "name"');
    expect(() => add(e, 'features', { pictures: {} })).toThrow('needs a picture: Product');
    expect(() => add(e, 'name', { words: { Name: '', Role: ' ' } })).toThrow('Nothing would be left to read');
    expect(names(e, add(e, 'name', { words: { Name: 'Mira', Role: '' } }).clipId)).toEqual(['Name']);
  });

  it('take over what the project knows, and invent nothing', () => {
    const e = film();
    const texts = (id: string) => sceneParts(inside(e, add(e, id).clipId));
    expect(texts('ladder').get('Last price')!.clip.text!.text).toBe('[Price]');
    e.run('set_product', { price: '€49', benefits: ['Sharp for months', 'Repaired for free'] });
    e.run('set_brand', { name: 'Halden' });
    expect(texts('ladder').get('Last price')!.clip.text!.text).toBe('€49');
    const columns = texts('columns');
    expect(['Left', 'Left 1', 'Left 2', 'Left 3'].map((n) => columns.get(n)!.clip.text!.text)).toEqual(['Halden', 'Sharp for months', 'Repaired for free', '[Your point 3]']);
  });

  it('stand above captions at the bottom and below captions at the top', () => {
    const e = film();
    e.run('write_captions', { lines: [{ text: 'Hello there', start: 0, end: 10 }] });
    const free = (y: number) => {
      e.run('set_caption_style', { style: { y } });
      return clearOf(e.project, e.seq, { start: 0, duration: 90 });
    };
    expect(free(0.1).bottom).toBeLessThan(0.1 * 1920);
    expect(free(-0.3).top).toBeGreaterThan(-0.3 * 1920);
    // Captions at another time are not in the way.
    expect(clearOf(e.project, e.seq, { start: 400, duration: 60 }).top).toBeLessThan(-0.3 * 1920);
  });

  it('are laid out anew for other words, but not where somebody has moved something', () => {
    const e = film();
    const { clipId, sequenceId } = add(e, 'quote', { words: { Quote: 'Short and good', 'Who said it': 'Tomas' } });
    const ids = Object.fromEntries([...sceneParts(inside(e, clipId))].map(([name, { clip }]) => [name, clip.id]));
    const foot = part(e, clipId, 'Who said it').transform.y;
    e.run('activate_sequence', { sequenceId });
    e.run('set_text', { clipIds: [ids['Who said it']!], style: { fill: '#ff0000' } });
    e.run('activate_sequence', { sequenceId: Object.values(e.project.sequences).find((s) => !s.scene)!.id });
    const before = e.project;
    e.run('fill_scene', { clipId, words: { Quote: 'So much longer than it was that it takes a few lines more to say all of it' } });
    expect(part(e, clipId, 'Who said it').transform.y).toBeGreaterThan(foot + 0.02);
    expect(part(e, clipId, 'Who said it').text!.style.fill).toBe('#ff0000');
    expect(Object.fromEntries([...sceneParts(inside(e, clipId))].map(([name, { clip }]) => [name, clip.id]))).toEqual(ids);
    expect(Object.keys(e.project.sequences)).toHaveLength(2);
    undone(e, before);
    // Left out, and put in again.
    e.run('fill_scene', { clipId, words: { 'Who said it': '' } });
    expect(names(e, clipId)).not.toContain('Line');
    e.run('fill_scene', { clipId, words: { 'Who said it': 'Tomas' } });
    expect(names(e, clipId)).toEqual(['Background', 'Quotation mark', 'Quote', 'Line', 'Who said it']);
  });

  it('cover the picture from the first frame on when the video begins with them', () => {
    const e = film();
    const covers = (clipId: string) => {
      const { start, motionIn, keyframes } = part(e, clipId, 'Background');
      return start === 0 && !motionIn && !Object.keys(keyframes).length;
    };
    for (const id of ['chapter', 'quote', 'features']) {
      expect(covers(add(e, id, { at: 0 }).clipId), id).toBe(true);
      expect(covers(add(e, id, { at: 1 }).clipId), id).toBe(false);
    }
    const { clipId } = add(e, 'chapter', { at: 0, words: { Title: 'The first night' } });
    expect(names(e, clipId)).toEqual(['Background', 'Number', 'Title']);
    // Cut in two it is one scene, and still the one the video begins with.
    const { newClipIds: [rest] } = e.run<{ newClipIds: string[] }>('split_clip', { at: 1, clipIds: [clipId] });
    e.run('fill_scene', { clipId: rest!, words: { Title: 'Another one' } });
    expect(covers(clipId)).toBe(true);
    e.run('move_clips', { clipIds: [clipId, rest!], by: 3 });
    e.run('fill_scene', { clipId, words: { Title: 'Somewhere else' } });
    expect(names(e, clipId)).toEqual(['Panel', 'Background', 'Number', 'Title']);
    expect(covers(clipId)).toBe(false);
  });

  it('move clear of captions that came later when they are filled in', () => {
    const e = film();
    const { clipId } = add(e, 'name');
    const before = part(e, clipId, 'Name').transform.y;
    e.run('write_captions', { lines: [{ text: 'Hello there', start: 0, end: 10 }] });
    e.run('set_caption_style', { style: { y: 0.1 } });
    e.run('fill_scene', { clipId });
    expect(part(e, clipId, 'Name').transform.y).toBeLessThan(before - 0.03);
  });

  it('change their colours and fonts in one place', () => {
    const e = film();
    const { clipId } = add(e, 'name');
    e.run('fill_scene', { clipId, look: { accent: '#ff2200', heading: 'poppins' } });
    expect(part(e, clipId, 'Role').text!.style.box.color).toBe('#ff2200');
    expect(part(e, clipId, 'Name').text!.style.font).toBe('Poppins');
    e.run('fill_scene', { clipId, words: { Role: 'Another one' } });
    expect(part(e, clipId, 'Role').text).toMatchObject({ text: 'Another one', style: { box: { color: '#ff2200' } } });
    expect(() => e.run('fill_scene', { clipId, look: { heading: 'Nosuchfont' } })).toThrow('There is no font');
  });

  it('say the words of a band over and over, and know them again', () => {
    const e = film();
    const { clipId } = add(e, 'band', { words: { Words: '10 % off • Today only' } });
    expect(part(e, clipId, 'Words').text!.text).toMatch(/^10 % off • Today only • 10 % off • Today only • /);
    e.run('fill_scene', { clipId, look: { accent: '#ff2200' } });
    expect(part(e, clipId, 'Words').text!.text).toMatch(/^10 % off • Today only • 10 % off • Today only • /);
    e.run('fill_scene', { clipId, words: { Words: 'Sale' } });
    expect(part(e, clipId, 'Words').text!.text).toMatch(/^Sale • Sale • Sale/);
  });

  it('are laid out for the new shape when the frame gets another one', () => {
    for (const scene of READY_SCENES) {
      const e = film();
      const { clipId } = add(e, scene.id);
      const first = e.project.activeSequenceId;
      const before = e.project;
      e.run('duplicate_sequence', { aspect: '16:9' });
      const copy = e.seq.tracks.flatMap((t) => t.clips).find((c) => c.kind === 'sequence')!;
      const fresh = film([1920, 1080]);
      const there = add(fresh, scene.id);
      const places = (ed: Editor, id: string) => [...sceneParts(inside(ed, id))].map(([name, { clip }]) => [name, clip.transform, clip.shape, clip.text?.style.size]);
      expect(places(e, copy.id), scene.id).toEqual(places(fresh, there.clipId));
      // What it was copied from is as it was.
      expect(e.project.sequences[first]!.tracks).toEqual(before.sequences[first]!.tracks);
      expect(e.project.sequences[before.sequences[first]!.tracks.flatMap((t) => t.clips).find((c) => c.id === clipId)!.sequenceId!]).toEqual(before.sequences[inside({ project: before, clip: (id: string) => before.sequences[first]!.tracks.flatMap((t) => t.clips).find((c) => c.id === id)! } as Editor, clipId).id]);
      undone(e, before);
    }
  });

  it('are no timeline of their own: what is left after deleting has to be one to work on', () => {
    const e = film();
    const film1 = e.seq.id;
    const { clipId, sequenceId } = add(e, 'name');
    expect(() => e.run('delete_sequence', { sequenceId })).toThrow('is used inside');
    // Its clip is gone, the scene stays in the project for undo and for a copy of the clip.
    e.run('delete_clips', { clipIds: [clipId] });
    expect(e.project.sequences[sequenceId]).toBeDefined();
    expect(() => e.run('delete_sequence', { sequenceId: film1 })).toThrow('only sequence');
    e.run('create_sequence', { name: 'Second' });
    const second = e.seq.id;
    add(e, 'band');
    e.run('delete_sequence', { sequenceId: second });
    expect(e.project.activeSequenceId).toBe(film1);
    e.run('delete_sequence', { sequenceId });
    expect(e.project.sequences[sequenceId]).toBeUndefined();
  });

  it('are not counted and not found as videos, only their words are', () => {
    const e = film();
    const home = e.seq.id;
    const { sequenceId } = add(e, 'name');
    const listed = (open?: string) => timelinesOf(e.project, open).map((s) => s.id);
    expect(listed()).toEqual([home]);
    // The one that is open belongs in the list, also when it is a scene.
    expect(listed(sequenceId)).toEqual([home, sequenceId]);
    e.run('fill_scene', { clipId: e.seq.tracks.flatMap((t) => t.clips).find((c) => c.sequenceId)!.id, words: { Name: 'Mara Lindqvist' } });
    expect(findIn(passagesOf(e.project), 'Name and role')).toBeNull();
    expect(findIn(passagesOf(e.project), 'lindqvist')).toEqual([{ where: 'title', text: 'Mara Lindqvist' }]);
  });

  it('goes with the frame when its own size is changed', () => {
    const e = film();
    const { clipId, sequenceId } = add(e, 'chapter');
    e.run('set_sequence', { aspect: '1:1' });
    expect(inside(e, clipId)).toMatchObject({ id: sequenceId, width: 1080, height: 1080 });
    const own = film();
    const made = own.run<Made>('add_scene', { at: 0, elements: [{ name: 'Words', text: 'Some words in a room', width: 0.8, height: 0.05, style: { size: 90 } }] });
    const size = part(own, made.clipId, 'Words').text!.style.size;
    own.run('set_sequence', { aspect: '16:9' });
    expect(part(own, made.clipId, 'Words').text!.style.size).toBeLessThan(size);
  });
});

describe('the words on scenes', () => {
  type Filled = { sequences: { sequenceId: string; name: string; gaps?: string[] }[] };
  const scenes = (seq: Sequence): Clip[] => seq.tracks.flatMap((t) => t.clips).filter((c) => c.sequenceId);
  const says = (e: Editor, seq = e.seq): Record<string, string> => Object.fromEntries(scenes(seq).flatMap((c) => textsOn(e.project, c)).map((t) => [t.key, t.text]));
  /** Cuts one clip in two. Returns the second half. */
  const cutAt = (e: Editor, clipId: string, at: number): string => e.run<{ newClipIds: string[] }>('split_clip', { clipIds: [clipId], at }).newClipIds[0]!;
  const PRICES = { First: 'One *{thing}*', 'First price': '{price}', Second: 'Two', 'Second price': '{price for two}', Last: '', 'Last price': '' };
  const ladder = (e: Editor) => e.run<Made>('add_ready_scene', { scene: 'ladder', at: 2, words: PRICES });

  it('are filled from a table, and one without its value is left out', () => {
    const e = film();
    const { clipId } = ladder(e);
    const [original, before] = [e.seq, e.project];
    expect(fieldsOf(e.seq, e.project)).toEqual(['thing', 'price', 'price for two'].map((name) => ({ name, kind: 'text', clipIds: [clipId] })));
    const { sequences } = e.run<Filled>('fill_table', { rows: [{ Thing: 'Pan', Price: '€49', 'Price for two': '€89' }, { Thing: 'Lid', Price: '€19' }] });
    const [pan, lid] = sequences.map((s) => e.project.sequences[s.sequenceId]!) as [Sequence, Sequence];
    expect(sequences.map((s) => s.name)).toEqual([`${original.name} · Pan`, `${original.name} · Lid`]);
    expect(says(e, pan)).toEqual({ First: 'One *Pan*', 'First price': '€49', Second: 'Two', 'Second price': '€89' });
    // A step without its price goes as a whole.
    expect(says(e, lid)).toEqual({ First: 'One *Lid*', 'First price': '€19' });
    expect(sequences[1]!.gaps).toEqual(['has no price for two, so "{price for two}" is left out of "Price ladder"']);
    expect(says(e, original)).toEqual(Object.fromEntries(Object.entries(PRICES).filter(([, text]) => text)));
    // Laid out as if it had been typed there.
    const typed = film();
    const twin = typed.run<Made>('add_ready_scene', { scene: 'ladder', at: 2, words: { ...PRICES, First: 'One *Pan*', 'First price': '€49', 'Second price': '€89' } });
    const places = (ed: Editor, scene: Sequence) => [...sceneParts(scene)].map(([name, { clip }]) => [name, clip.transform, clip.shape, clip.text]);
    expect(places(e, e.project.sequences[scenes(pan)[0]!.sequenceId!]!)).toEqual(places(typed, inside(typed, twin.clipId)));
    undone(e, before);
  });

  it('go with the whole clip when a row has nothing for any of them', () => {
    const e = film();
    e.run('add_text', { text: 'All of {city}', at: 0 });
    e.run('add_scene', { at: 2, elements: [{ name: 'Price', text: '{price}' }, { name: 'Line', shape: 'line', y: 0.1, width: 0.4 }] });
    const { sequences: [made] } = e.run<Filled>('fill_table', { rows: [{ city: 'Ghent', price: '' }] });
    expect(made!.gaps).toEqual(['has no price, so "Scene" is left out']);
    expect(scenes(e.project.sequences[made!.sequenceId]!)).toEqual([]);
  });

  it('stay filled in when the copies are brought up to date', () => {
    const e = film();
    const { clipId } = ladder(e);
    const { sequences: [made] } = e.run<Filled>('fill_table', { rows: [{ thing: 'Pan', price: '€49', 'price for two': '€89' }] });
    e.run('fill_scene', { clipId, words: { Second: 'A pair' } });
    e.run('update_versions', { to: [made!.sequenceId], part: 'all' });
    expect(says(e, e.project.sequences[made!.sequenceId]!)).toEqual({ First: 'One *Pan*', 'First price': '€49', Second: 'A pair', 'Second price': '€89' });
  });

  it('are found on graphics too, and on what somebody added to a ready one', () => {
    const e = film();
    e.run('add_scene', { at: 2, elements: [{ name: 'Review', graphic: 'review', fields: { text: 'I love my {thing}', source: 'shop.example/{thing}' } }, { name: 'Words', text: 'Only in {city}', y: 0.2, width: 0.5, height: 0.04, style: { size: 60 } }] });
    const { sequenceId } = ladder(e);
    const home = e.project.activeSequenceId;
    e.run('activate_sequence', { sequenceId });
    e.run('add_text', { text: 'Shops in {city}', at: 1 });
    e.run('activate_sequence', { sequenceId: home });
    const { sequences: [made] } = e.run<Filled>('fill_table', { rows: [{ city: 'Ghent and everywhere around it, out to the sea', thing: 'Pan', price: '€49', 'price for two': '€89' }] });
    const seq = e.project.sequences[made!.sequenceId]!;
    expect(says(e, seq)).toMatchObject({ 'Review/text': 'I love my Pan', Words: 'Only in Ghent and everywhere around it, out to the sea', 'First price': '€49' });
    expect(Object.values(says(e, seq))).toContain('Shops in Ghent and everywhere around it, out to the sea');
    const [own] = scenes(seq) as [Clip];
    // Longer words are set smaller, as when somebody types them.
    expect(sceneParts(e.project.sequences[own.sequenceId!]!).get('Words')!.clip.text!.style.size).toBeLessThan(60);
  });

  it('are told apart when a piece was doubled inside', () => {
    const e = film();
    const { clipId, sequenceId, pieces } = e.run<Made>('add_scene', { at: 2, elements: [{ name: 'Price', text: 'Only {price}' }, { name: 'constructor', text: 'Until {day}', y: 0.2 }] });
    const home = e.project.activeSequenceId;
    e.run('activate_sequence', { sequenceId });
    const [twin] = e.run<{ newClipIds: string[] }>('duplicate_clips', { clipIds: [pieces.Price!] }).newClipIds as [string];
    e.run('set_text', { clipIds: [twin], text: 'Two for {price for two}' });
    expect(e.clip(twin).name).toBe('Price');
    e.run('activate_sequence', { sequenceId: home });
    const { sequences: [made] } = e.run<Filled>('fill_table', { rows: [{ price: '€49', 'price for two': '€89', day: 'Sunday' }] });
    expect(says(e, e.project.sequences[made!.sequenceId]!)).toEqual({ Price: 'Only €49', 'Price (2)': 'Two for €89', constructor: 'Until Sunday' });
    e.run('fill_scene', { clipId, words: { 'Price (2)': 'A pair' } });
    expect(says(e)).toEqual({ Price: 'Only {price}', 'Price (2)': 'A pair', constructor: 'Until {day}' });
  });

  it('can be changed by name, also those that somebody added to a ready one', () => {
    const e = film();
    const { clipId, sequenceId } = e.run<Made>('add_ready_scene', { scene: 'quote', at: 2, words: { Quote: 'Still sharp', 'Who said it': 'Tomas' } });
    const home = e.project.activeSequenceId;
    e.run('activate_sequence', { sequenceId });
    e.run('add_text', { text: 'Verified', at: 1 });
    e.run('activate_sequence', { sequenceId: home });
    expect(says(e)).toEqual({ 'Quotation mark': '“', Quote: 'Still sharp', 'Who said it': 'Tomas', Verified: 'Verified' });
    e.run('fill_scene', { clipId, words: { Verified: 'Bought it here', Quote: 'Sharp as ever' } });
    expect(says(e)).toMatchObject({ Quote: 'Sharp as ever', 'Who said it': 'Tomas', Verified: 'Bought it here' });
    e.run('fill_scene', { clipId, words: { Verified: '' } });
    expect(Object.keys(says(e))).not.toContain('Verified');
    expect(() => e.run('fill_scene', { clipId, words: { Verified: 'Once more' } })).toThrow('has no text called "Verified"');
  });

  it('are found and replaced once, also on a scene that was cut in two', () => {
    const e = film();
    const { clipId } = e.run<Made>('add_ready_scene', { scene: 'quote', at: 2, words: { Quote: 'My halden is still sharp', 'Who said it': 'Tomas' } });
    const second = cutAt(e, clipId, 3);
    const before = e.project;
    expect(e.run('replace_words', { find: 'halden', replace: 'Halden Pro' })).toEqual({ replaced: 1 });
    expect(says(e)).toMatchObject({ Quote: 'My Halden Pro is still sharp' });
    expect(e.clip(second).sequenceId).toBe(e.clip(clipId).sequenceId);
    undone(e, before);
    expect(() => e.run('replace_words', { find: 'halden', replace: 'Halden', titles: false })).toThrow('does not appear in captions');
  });

  it('change on both halves of a scene that was cut, and not on another clip that shows it as well', () => {
    const e = film();
    const { clipId, sequenceId } = e.run<Made>('add_ready_scene', { scene: 'quote', at: 2, words: { Quote: 'Still sharp', 'Who said it': 'Tomas' } });
    const [other] = e.run<{ newClipIds: string[] }>('duplicate_clips', { clipIds: [clipId] }).newClipIds as [string];
    const [second, otherHalf] = [cutAt(e, clipId, 3), cutAt(e, other, e.clip(other).start / 30 + 1)];
    const before = e.project;
    e.run('fill_scene', { clipId, words: { Quote: 'Sharp as ever' } });
    const [first, ...rest] = [clipId, second, other, otherHalf].map((id) => e.clip(id).sequenceId);
    expect(first).not.toBe(sequenceId);
    expect(rest).toEqual([first, sequenceId, sequenceId]);
    undone(e, before);
    e.project = before;
    e.run('fill_scene', { clipId: otherHalf, words: { Quote: 'Sharp as ever' } });
    expect([clipId, second, other, otherHalf].map((id) => e.clip(id).sequenceId === sequenceId)).toEqual([true, true, false, false]);
  });

  it('are translated with the rest that is written, on the copy only', () => {
    const e = film();
    const { clipId } = e.run<Made>('add_ready_scene', { scene: 'name', at: 2, words: { Name: 'Mira', Role: 'Knife maker' } });
    e.run('add_text', { text: 'Knife maker', at: 8 });
    const written = writtenOn(e.seq, e.project);
    expect(written.map((w) => w.text)).toEqual(['Mira', 'Knife maker']);
    expect(written[0]!.places).toEqual([{ clipId, field: 'Name' }]);
    expect(written[1]!.places).toHaveLength(2);
    const [original, before] = [e.seq, e.project];
    e.run('dub_sequence', { language: 'de', lines: [], written: [{ text: 'Messermacherin', places: written[1]!.places }] });
    expect(e.seq.id).not.toBe(original.id);
    expect(says(e)).toEqual({ Name: 'Mira', Role: 'Messermacherin' });
    expect(says(e, original)).toEqual({ Name: 'Mira', Role: 'Knife maker' });
    undone(e, before);
  });
});

describe('scenes in a comparison', () => {
  const sees = (e: Editor, then: Project, id = e.seq.id) => compare(then.sequences[id]!, e.seq, e.project, undefined, then).differences;
  const lines = (e: Editor, then: Project, id?: string) => sees(e, then, id).map((d) => `${d.what} ${d.how}`);
  const takeBack = (e: Editor, then: Project, id = e.seq.id) => e.run('take_back', { from: then.sequences[id], sequences: then.sequences, ids: sees(e, then, id).map((d) => d.id) });
  const ladder = () => {
    const e = film();
    return { e, ...e.run<Made>('add_ready_scene', { scene: 'ladder', at: 2, words: { 'First price': '€19', 'Second price': '€29', Last: 'Everything', 'Last price': '€49' } }) };
  };

  it('are said to have other words, and get their own back', () => {
    const { e, clipId, sequenceId } = ladder();
    const then = e.project;
    expect(lines(e, then)).toEqual([]);
    e.run('fill_scene', { clipId, words: { 'Second price': '€39', 'Last price': '€59' } });
    expect(sees(e, then)).toMatchObject([{ kind: 'words', what: 'Price ladder', how: 'says "€39, €59" instead of "€29, €49"', clipIds: [clipId] }]);
    const before = e.project;
    takeBack(e, then);
    expect(e.project.sequences[sequenceId]).toEqual(then.sequences[sequenceId]);
    undone(e, before);
  });

  it('are said to have lost words, or to have more', () => {
    const { e, clipId } = ladder();
    const then = e.project;
    e.run('fill_scene', { clipId, words: { Last: '', 'Last price': '' } });
    expect(lines(e, then)).toEqual(['Price ladder does not say "Everything, €49" any more']);
    const less = e.project;
    takeBack(e, then);
    expect(lines(e, less)).toEqual(['Price ladder also says "Everything, €49"']);
  });

  it('are shown from the moment on at which the first of the other words comes, also behind a cut', () => {
    const { e, clipId, start } = ladder();
    const comes = e.clip(clipId).start + part(e, clipId, 'Last price').start;
    const moment = { at: comes, duration: clipEnd(e.clip(clipId)) - comes };
    const then = e.project;
    e.run('fill_scene', { clipId, words: { 'Last price': '€59' } });
    expect(sees(e, then)).toMatchObject([{ now: moment, then: moment }]);
    e.run('split_clip', { clipIds: [clipId], at: start + 1 });
    expect(sees(e, then)).toMatchObject([{ now: moment, then: moment }]);
    // Trimmed away before it comes, there is only the whole of it to point at.
    e.run('trim_clip', { clipId, end: start + 0.5 });
    e.run('delete_clips', { clipIds: e.seq.tracks.flatMap((t) => t.clips).filter((c) => c.sequenceId && c.id !== clipId).map((c) => c.id) });
    expect(sees(e, then).find((d) => d.kind === 'words')!.now).toEqual({ at: e.clip(clipId).start, duration: e.clip(clipId).duration });
  });

  it('are said to be set differently when only their looks are others, once for both halves of one that was cut', () => {
    const { e, clipId, start } = ladder();
    e.run('split_clip', { clipIds: [clipId], at: start + 1 });
    const then = e.project;
    e.run('fill_scene', { clipId, look: { accent: '#e11d48' } });
    expect(sees(e, then)).toMatchObject([{ kind: 'look', how: 'set differently', clipIds: [clipId] }]);
    takeBack(e, then);
    expect(e.project.sequences).toEqual(then.sequences);
  });

  it('are the same thing in another version, which keeps a scene of its own', () => {
    const { e, clipId, sequenceId } = ladder();
    e.run('fill_scene', { clipId, words: { 'Last price': '{price}' } });
    const home = e.seq.id;
    const { sequences } = e.run<{ sequences: { sequenceId: string }[] }>('fill_table', { rows: [{ price: '€79' }] });
    e.run('activate_sequence', { sequenceId: sequences[0]!.sequenceId });
    expect(lines(e, e.project, home)).toEqual(['Price ladder says "€79" instead of "{price}"']);
    takeBack(e, e.project, home);
    const copy = e.seq.tracks.flatMap((t) => t.clips).find((c) => c.sequenceId)!;
    expect(copy.sequenceId).not.toBe(sequenceId);
    expect(textsOn(e.project, copy)).toEqual(textsOn(e.project, e.project.sequences[home]!.tracks.flatMap((t) => t.clips).find((c) => c.id === clipId)!));
  });

  it('are laid out for another shape without being another scene, but cannot go back from there', () => {
    const { e, sequenceId } = ladder();
    const home = e.seq.id;
    e.run('duplicate_sequence', { aspect: '1:1' });
    expect(sees(e, e.project, home).map((d) => d.kind)).toEqual(['frame']);
    const copy = e.seq.tracks.flatMap((t) => t.clips).find((c) => c.sequenceId)!;
    expect(copy.sequenceId).not.toBe(sequenceId);
    e.run('fill_scene', { clipId: copy.id, words: { 'Last price': '€59' } });
    expect(sees(e, e.project, home)[1]).toMatchObject({ kind: 'words', how: 'says "€59" instead of "€49"', back: expect.stringContaining('another shape') });
  });

  it('do not get a picture back that has left the project', () => {
    const e = film();
    const { clipId } = e.run<Made>('add_ready_scene', { scene: 'features', at: 2, pictures: { Product: 'ast_bottle' } });
    const then = e.project;
    e.run('fill_scene', { clipId, words: { 'Feature 1': 'All of it' } });
    const { ast_bottle: _gone, ...assets } = e.project.assets;
    e.project = { ...e.project, assets };
    expect(sees(e, then)[0]).toMatchObject({ kind: 'words', back: expect.stringContaining('not in this project any more') });
  });
});

describe('scenes that come from elsewhere', () => {
  /** What the clipboard holds: these clips, and what is nested in them. */
  const copied = (e: Editor, clipIds: string[]) => {
    const from = { ...e.seq, markers: [], tracks: e.seq.tracks.map((t) => ({ ...t, clips: t.clips.filter((c) => clipIds.includes(c.id)) })) };
    return { from, sequences: nestedIn(e.project, from) };
  };
  const words = { 'First price': '€19', 'Second price': '€29', 'Last price': '€49' };
  const ladder = (e: Editor) => e.run<Made>('add_ready_scene', { scene: 'ladder', at: 2, words });
  const shown = (e: Editor): Clip => e.seq.tracks.flatMap((t) => t.clips).find((c) => c.sequenceId)!;

  it('are laid out for the frame they are pasted into, again and again', () => {
    const e = film();
    const made = ladder(e);
    const [tall, clips] = [e.seq.id, copied(e, [made.clipId])];
    // Cut out: what is on the clipboard has to stay as it was, wherever it is pasted.
    e.run('delete_clips', { clipIds: [made.clipId] });
    const { sequenceId: wide } = e.run<{ sequenceId: string }>('create_sequence', { name: 'Wide', aspect: '16:9' });
    e.run('paste_clips', { ...clips, at: 1 });
    expect(inside(e, shown(e).id)).toMatchObject({ width: 1920, height: 1080, scene: { id: 'ladder' } });
    for (const { clip } of sceneParts(inside(e, shown(e).id)).values()) expect(upright(roughBox(e.project, inside(e, shown(e).id), clip)!).height).toBeLessThan(1080);
    expect(textsOn(e.project, shown(e)).map((t) => t.text)).toEqual(textsOn({ sequences: clips.sequences }, clips.from.tracks.flatMap((t) => t.clips)[0]!).map((t) => t.text));
    e.run('activate_sequence', { sequenceId: tall });
    e.run('paste_clips', { ...clips, at: 2 });
    expect(inside(e, shown(e).id)).toEqual(clips.sequences[made.sequenceId]);
    e.run('activate_sequence', { sequenceId: wide });
    expect(inside(e, shown(e).id).width).toBe(1920);
  });

  it('stay one scene when both halves of it are pasted', () => {
    const e = film();
    const { clipId, start } = ladder(e);
    e.run('split_clip', { clipIds: [clipId], at: start + 1 });
    const clips = copied(e, e.seq.tracks.flatMap((t) => t.clips).filter((c) => c.sequenceId).map((c) => c.id));
    e.run('create_sequence', { name: 'Wide', aspect: '16:9' });
    const { newClipIds } = e.run<{ newClipIds: string[] }>('paste_clips', { ...clips, at: 1 });
    expect(new Set(newClipIds.map((id) => e.clip(id).sequenceId)).size).toBe(1);
    expect(newClipIds.map((id) => e.clip(id).sourceIn)).toEqual([0, 1]);
  });

  it('can be pasted into another project, as long as it has the pictures on them', () => {
    const [a, b] = [film(), new Editor()];
    const clips = copied(a, [ladder(a).clipId]);
    b.run('set_sequence', { width: 1080, height: 1920 });
    b.run('paste_clips', { ...clips, at: 0 });
    expect(inside(b, shown(b).id)).toEqual(Object.values(clips.sequences)[0]);
    const { clipId } = a.run<Made>('add_ready_scene', { scene: 'features', at: 8, pictures: { Product: 'ast_bottle' } });
    const before = b.project;
    expect(() => b.run('paste_clips', { ...copied(a, [clipId]), at: 8 })).toThrow('not in this project');
    expect(b.project).toBe(before);
  });

  it('come from the shelf in the shape that is needed, and leave nothing behind', () => {
    const e = film();
    const { clipId } = ladder(e);
    const piece = pieceOf(e.project, e.seq, [clipId])!;
    const other = new Editor();
    other.run('set_sequence', { width: 1920, height: 1080 });
    other.run('add_piece', { ...piece, at: 1 });
    expect(Object.values(other.project.sequences).filter((s) => s.scene).map((s) => [s.id, s.width])).toEqual([[shown(other).sequenceId, 1920]]);
  });

  it('are replaced and not piled up when versions are brought up to date', () => {
    const e = film();
    const { clipId } = ladder(e);
    const { sequenceId } = e.run<{ sequenceId: string }>('duplicate_sequence', { aspect: '1:1', activate: false });
    const count = () => Object.keys(e.project.sequences).length;
    expect(count()).toBe(4);
    e.run('fill_scene', { clipId, words: { 'Last price': '€59' } });
    const before = e.project;
    e.run('update_versions', { to: [sequenceId], part: 'all' });
    expect(count()).toBe(4);
    const square = e.project.sequences[sequenceId]!;
    expect(textsOn(e.project, square.tracks.flatMap((t) => t.clips).find((c) => c.sequenceId)!).map((t) => t.text)).toContain('€59');
    undone(e, before);
  });
});

describe('the pictures on scenes', () => {
  type Filled = { sequences: { sequenceId: string; gaps?: string[] }[] };
  /** With two more products in the library, one of them of another shape. */
  function shop(): Editor {
    const e = film();
    const [pan, lid] = [['ast_pan', 'pan.png', 1600, 700], ['ast_lid', 'lid.png', 900, 900]].map(([id, name, width, height]) => makeAsset({ id: id as string, kind: 'image', name: name as string, width: width as number, height: height as number, hasAlpha: true }));
    e.project = { ...e.project, assets: { ...e.project.assets, ast_pan: pan!, ast_lid: lid! } };
    return e;
  }
  const words = { 'Feature 1': '{first}', 'Feature 2': 'Lasts for years', 'Feature 3': 'Made in Ghent' };
  const features = (e: Editor) => e.run<Made>('add_ready_scene', { scene: 'features', at: 2, words, pictures: { Product: 'ast_bottle' } });
  const sceneOf = (e: Editor, sequenceId: string): Sequence => e.project.sequences[e.project.sequences[sequenceId]!.tracks.flatMap((t) => t.clips).find((c) => c.sequenceId)!.sequenceId!]!;
  const product = (scene: Sequence): Clip => sceneParts(scene).get('Product')!.clip;

  it('are swapped for each row of a table, and the rest is laid out around them', () => {
    const e = shop();
    const { clipId } = features(e);
    e.run('set_column', { clipIds: [clipId], column: 'Photo' });
    expect(fieldsOf(e.seq, e.project)).toEqual([{ name: 'first', kind: 'text', clipIds: [clipId] }, { name: 'Photo', kind: 'picture', clipIds: [clipId] }]);
    expect(describeSequence(e.project, e.seq)).toContain('Product=ast_bottle column="Photo"');
    const [before, scene] = [e.project, inside(e, clipId)];
    const { sequences } = e.run<Filled>('fill_table', { rows: [{ photo: 'pan.png', first: 'Heats evenly' }, { photo: '', first: 'Seals tight' }] });
    const [pan, none] = sequences.map((s) => sceneOf(e, s.sequenceId)) as [Sequence, Sequence];
    expect(product(pan)).toMatchObject({ name: 'Product', assetId: 'ast_pan' });
    // As if it had been made with that picture.
    const typed = shop();
    const twin = typed.run<Made>('add_ready_scene', { scene: 'features', at: 2, words: { ...words, 'Feature 1': 'Heats evenly' }, pictures: { Product: 'ast_pan' } });
    const places = (s: Sequence) => [...sceneParts(s)].map(([name, { clip }]) => [name, clip.assetId, clip.transform, clip.shape, clip.text]);
    expect(places(pan)).toEqual(places(inside(typed, twin.clipId)));
    expect(product(none).assetId).toBe('ast_bottle');
    expect(sequences.map((s) => s.gaps)).toEqual([undefined, ['has no Photo, so the picture of the original stays']]);
    expect(inside(e, clipId)).toBe(scene);
    undone(e, before);
    expect(() => e.run('fill_table', { rows: [{ photo: 'pot.png', first: 'Big' }] })).toThrow('There is no picture "pot.png"');
  });

  it('keep their mark when the scene is filled in anew, and follow it when the copies are brought up to date', () => {
    const e = shop();
    const { clipId } = features(e);
    e.run('set_column', { clipIds: [clipId], column: 'photo' });
    const { sequences: [made] } = e.run<Filled>('fill_table', { rows: [{ photo: 'pan', first: 'Heats evenly' }] });
    e.run('fill_scene', { clipId, words: { 'Feature 3': 'Made in Bruges' }, pictures: { Product: 'ast_lid' } });
    expect(part(e, clipId, 'Product')).toMatchObject({ assetId: 'ast_lid', column: 'photo' });
    e.run('update_versions', { to: [made!.sequenceId], part: 'all' });
    expect(product(sceneOf(e, made!.sequenceId)).assetId).toBe('ast_pan');
    expect(sceneParts(sceneOf(e, made!.sequenceId)).get('Feature 3')!.clip.text!.text).toBe('Made in Bruges');
    e.run('set_column', { clipIds: [clipId], column: null });
    expect(fieldsOf(e.seq, e.project).map((f) => f.name)).toEqual(['first']);
  });

  it('are marked one by one where there are several', () => {
    const e = shop();
    const { clipId, pieces } = e.run<Made>('add_scene', { at: 2, elements: [
      { name: 'Left', assetId: 'ast_bottle', x: -0.25, width: 0.4, height: 0.3 }, { name: 'Right', assetId: 'ast_pan', x: 0.25, width: 0.4, height: 0.3 }, { name: 'Words', text: 'Or both', y: 0.3 },
    ] });
    const [twin] = e.run<{ newClipIds: string[] }>('duplicate_clips', { clipIds: [clipId] }).newClipIds as [string];
    e.run('set_column', { clipIds: [pieces.Right!], column: 'other' });
    expect(['Left', 'Right'].map((name) => part(e, clipId, name).column)).toEqual([undefined, 'other']);
    const { sequences: [made] } = e.run<Filled>('fill_table', { rows: [{ other: 'lid.png' }] });
    const filled = e.project.sequences[made!.sequenceId]!.tracks.flatMap((t) => t.clips).filter((c) => c.sequenceId).map((c) => sceneParts(e.project.sequences[c.sequenceId!]!));
    // A copy of the clip shows the same scene until one of them is changed.
    expect(part(e, twin, 'Right').column).toBe('other');
    expect(filled.map((parts) => [parts.get('Left')!.clip.assetId, parts.get('Right')!.clip.assetId])).toEqual([['ast_bottle', 'ast_lid'], ['ast_bottle', 'ast_lid']]);
    expect(roughBox(e.project, inside(e, clipId), filled[0]!.get('Right')!.clip)!.width).toBeLessThanOrEqual(0.4 * 1080 + 1);
    const words = e.run<Made>('add_scene', { at: 6, elements: [{ name: 'Words', text: 'No picture' }] });
    expect(() => e.run('set_column', { clipIds: [words.clipId], column: 'photo' })).toThrow('is not a picture');
    e.run('set_track', { trackId: e.seq.tracks[layer(e, clipId)]!.id, locked: true });
    expect(() => e.run('set_column', { clipIds: [pieces.Left!], column: 'photo' })).toThrow('locked');
  });
});
