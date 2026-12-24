import { describe, expect, it } from 'vitest';
import { overlap, roughBox, upright } from '../boxes';
import { apart } from '../cards';
import { makeAsset } from '../defaults';
import { undo } from '../history';
import { areaFor, captionHeight } from '../safe';
import { clipEnd, sequenceDuration } from '../timeline';
import type { Clip } from '../types';
import { SIGN_OFFS, wordsUnder } from './signoffs';
import { Editor } from './testing';

const FPS = 30;
type Made = { clipIds: string[]; start: number; end: number };

/** Six seconds of film in a frame of this shape, with a brand that has a logo and a website. */
function film([width, height] = [1080, 1920], logo: [number, number] | null = [1000, 1000]): Editor {
  const e = new Editor();
  e.run('set_sequence', { width, height });
  e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: 6, fit: 'cover' });
  if (logo) e.project = { ...e.project, assets: { ...e.project.assets, ast_logo: makeAsset({ id: 'ast_logo', kind: 'image', name: 'logo.png', role: 'logo', hasAlpha: true, width: logo[0], height: logo[1] }) } };
  e.run('set_brand', { name: 'Halden', website: 'https://www.halden.co/', ...(logo ? { logoAssetId: 'ast_logo' } : {}) });
  return e;
}
const layer = (e: Editor, id: string): number => e.seq.tracks.findIndex((t) => t.clips.some((c) => c.id === id));
const named = (e: Editor, made: Made, name: string): Clip => made.clipIds.map((id) => e.clip(id)).find((c) => c.name === name)!;
const box = (e: Editor, clip: Clip) => upright(roughBox(e.project, e.seq, clip)!);

describe('where a sign-off goes', () => {
  it.each(SIGN_OFFS)('$name comes in over the last picture, as one group', ({ id, covers }) => {
    const e = film();
    const made = e.run<Made>('add_sign_off', { way: id });
    expect(made.start).toBeCloseTo(6 - (covers ?? 3), 1);
    expect(made.end).toBeCloseTo(made.start + 3, 1);
    const all = made.clipIds.map((clipId) => e.clip(clipId));
    expect(all.every((c) => c.start >= made.start * FPS - 1 && clipEnd(c) <= made.end * FPS + 1)).toBe(true);
    expect(Math.max(...all.map(clipEnd))).toBe(Math.round(made.end * FPS));
    expect(all[0]!.groupId).toBeTruthy();
    expect(new Set(all.map((c) => c.groupId)).size).toBe(1);
  });

  it.each(SIGN_OFFS)('$name lies in order above everything that is on the picture meanwhile', ({ id, covers }) => {
    const e = film();
    e.run('add_text', { text: 'Shop now', at: 4, duration: 2 });
    e.run('add_text', { text: 'Only this week', at: 5, duration: 1 });
    const taken = e.seq.tracks.flatMap((t) => t.clips.filter((c) => c.text).map((c) => layer(e, c.id)));
    const { clipIds } = e.run<Made>('add_sign_off', { way: id });
    const layers = clipIds.map((clipId) => layer(e, clipId));
    expect(layers).toEqual(layers.toSorted((a, b) => a - b));
    expect(new Set(layers).size).toBe(layers.length);
    if (covers !== 0) expect(layers[0]).toBeGreaterThan(Math.max(...taken));
  });

  it('hides the film before it ends, in every shape', () => {
    for (const size of [[1080, 1920], [1920, 1080], [1080, 1080]] as const) {
      for (const { id, covers } of SIGN_OFFS) {
        if (covers === null) continue;
        const e = film([...size]);
        const made = e.run<Made>('add_sign_off', { way: id });
        const ground = named(e, made, 'Background');
        // A turned rectangle and a circle reach further than their frame, or a corner of the film would look out.
        const { width, height } = roughBox(e.project, e.seq, ground)!;
        const [w, h] = size;
        const turn = (ground.transform.rotation * Math.PI) / 180;
        const [along, across] = [w * Math.cos(turn) + h * Math.abs(Math.sin(turn)), h * Math.cos(turn) + w * Math.abs(Math.sin(turn))];
        if (ground.shape?.shape === 'ellipse') expect(Math.min(width, height), `${id} ${w}`).toBeGreaterThanOrEqual(Math.hypot(w, h));
        else expect(width >= along - 1 && height >= across - 1, `${id} ${w}`).toBe(true);
        expect(ground.start).toBeLessThanOrEqual(made.start * FPS + 8);
      }
    }
  });

  it('covers a banner to its corners with a circle', () => {
    for (const size of [[1500, 500], [1200, 300], [160, 600]] as const) {
      const e = film([...size]);
      const ground = named(e, e.run<Made>('add_sign_off', { way: 'circle' }), 'Background');
      const { width, height } = roughBox(e.project, e.seq, ground)!;
      expect(Math.min(width, height) * ground.keyframes['transform.scale']!.at(-1)!.v, String(size)).toBeGreaterThanOrEqual(Math.hypot(...size));
    }
  });

  it('stays until a voice has finished that goes on after the film', () => {
    const e = film();
    e.run('add_clip', { assetId: 'ast_voice', at: 3 });
    const made = e.run<Made>('add_sign_off', { way: 'calm' });
    expect(made.start).toBeCloseTo(5.5, 1);
    expect(made.end).toBeCloseTo(9.4, 1);
  });

  it.each(['the clip', 'the track', 'the group'])('does not wait for a voice that is switched off by %s', (by) => {
    const e = film();
    const { clipId } = e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: 12, role: 'voice', part: 'sound' });
    if (by === 'the clip') e.run('set_clip', { clipIds: [clipId], enabled: false });
    else if (by === 'the track') e.run('set_track', { trackId: e.track('voice').id, muted: true });
    else e.run('set_sound_group', { groupId: 'voice', muted: true });
    const made = e.run<Made>('add_sign_off', { way: 'calm' });
    expect(made.end - made.start).toBeCloseTo(3, 1);
  });

  it('shows its background until the last of it is gone, at every rate and length', () => {
    for (const fps of [24, 25, 29.97]) for (const duration of [undefined, 3.5]) for (const long of [7.3, 8.02]) {
      const e = new Editor();
      e.run('set_sequence', { fps });
      e.run('add_clip', { assetId: 'ast_wide', at: 0, duration: long });
      e.run('add_clip', { assetId: 'ast_voice', at: long - 3 });
      e.run('set_brand', { name: 'Halden', website: 'halden.co' });
      const made = e.run<Made>('add_sign_off', { way: 'calm', ...(duration ? { duration } : {}) });
      expect(new Set(made.clipIds.map((id) => clipEnd(e.clip(id)))).size, `${fps} ${duration} ${long}`).toBe(1);
    }
  });

  it('is gone after one undo', () => {
    const e = film();
    const before = e.project;
    e.run('add_sign_off', { way: 'colours' });
    expect(undo(e.project, e.history)!.project.sequences).toEqual(before.sequences);
  });
});

describe('what is on it', () => {
  it('keeps logo and words apart and in the frame, whatever their shape and length', () => {
    for (const size of [[1080, 1920], [1920, 1080], [1080, 1080]] as const) {
      for (const logo of [[1000, 1000], [2400, 300], [300, 1200], null] as const) {
        for (const { id } of SIGN_OFFS) {
          const e = film([...size], logo && [...logo]);
          const made = e.run<Made>('add_sign_off', { way: id, line: 'Good knives for people who cook every day', website: 'shop.halden-kitchen-knives.co.uk/spring-sale' });
          const said = made.clipIds.map((clipId) => e.clip(clipId)).filter((c) => c.text || c.name === 'Logo');
          const boxes = said.map((c) => box(e, c));
          expect(said.length).toBe(id === 'strip' ? 2 : 3);
          boxes.forEach((b, i) => {
            const what = `${id} ${size.join('x')} ${logo?.join('x') ?? 'name'} ${said[i]!.name}`;
            expect(b.cx - b.width / 2, what).toBeGreaterThanOrEqual(0);
            expect(b.cx + b.width / 2, what).toBeLessThanOrEqual(size[0]);
            expect(b.cy - b.height / 2, what).toBeGreaterThanOrEqual(0);
            expect(b.cy + b.height / 2, what).toBeLessThanOrEqual(size[1]);
            for (const other of boxes.slice(i + 1)) expect(overlap(b, other), what).toBe(0);
          });
        }
      }
    }
  });

  it('puts a long line on two instead of making it too small to read, and stays readable when it is changed', () => {
    for (const size of [[1080, 1920], [1920, 1080], [1080, 1080]] as const) {
      for (const { id } of SIGN_OFFS) {
        if (id === 'strip') continue;
        const e = film([...size]);
        const line = 'Listen to the whole episode wherever you get your podcasts';
        const made = e.run<Made>('add_sign_off', { way: id, line: 'Every Tuesday' });
        const words = made.clipIds.map((clipId) => e.clip(clipId)).find((c) => c.text?.text === 'Every Tuesday')!;
        e.run('set_text', { clipIds: [words.id], text: line, style: { size: wordsUnder(line, e.seq) } });
        const fresh = e.run<Made>('add_sign_off', { way: id, at: 20, line });
        for (const { clipIds } of [made, fresh]) {
          const said = clipIds.map((clipId) => e.clip(clipId)).filter((c) => c.text || c.name === 'Logo' || c.name === 'Line');
          expect(Math.min(...said.flatMap((c) => c.text?.style.size ?? []))).toBeGreaterThanOrEqual(46);
          said.forEach((c, i) => { for (const other of said.slice(i + 1)) expect(overlap(box(e, c), box(e, other)), `${id} ${size.join('x')} ${c.name}, ${other.name}`).toBe(0); });
        }
      }
    }
  });

  it('shows a wide logo about as large as a round one', () => {
    const area = (logo: [number, number]) => {
      const e = film([1080, 1920], logo);
      const { width, height } = box(e, named(e, e.run<Made>('add_sign_off', { way: 'calm' }), 'Logo'));
      return width * height;
    };
    expect(area([900, 500]) / area([1000, 1000])).toBeCloseTo(1, 1);
  });

  it('writes the address without its beginning, and the name where there is no logo', () => {
    const e = film([1080, 1920], null);
    const said = (more = {}) => e.run<Made>('add_sign_off', { way: 'calm', at: 20, ...more }).clipIds.flatMap((id) => e.clip(id).text?.text ?? []);
    expect(said()).toEqual(['Halden', 'halden.co']);
    expect(said({ website: '', line: 'Sharp for *years*' })).toEqual(['Halden', 'Sharp for years']);
    expect(said({ website: 'halden.co/try' })).toEqual(['Halden', 'halden.co/try']);
  });

  it('writes in a colour that can be read on the one behind it', () => {
    for (const ground of ['#ffffff', '#101010', '#d7f64a', '#c4342b']) {
      for (const { id } of SIGN_OFFS) {
        const e = film();
        const { clipIds } = e.run<Made>('add_sign_off', { way: id, ground, line: 'Made to last' });
        const line = clipIds.map((clipId) => e.clip(clipId)).find((c) => c.text?.text.startsWith('Made to last'))!;
        expect(apart(line.text!.style.fill, ground), `${id} on ${ground}`).toBeGreaterThan(0.35);
      }
    }
  });

  it('stays clear of the buttons of the apps, and of captions that go on', () => {
    for (const size of [[1080, 1920], [1920, 1080]] as const) {
      for (const { id } of SIGN_OFFS) {
        const e = film([...size]);
        const made = e.run<Made>('add_sign_off', { way: id, line: 'Made to last' });
        const lowest = Math.max(...made.clipIds.map((clipId) => e.clip(clipId)).filter((c) => c.text || c.name === 'Card').map((c) => box(e, c)).map((b) => b.cy + b.height / 2));
        expect(lowest / size[1], `${id} ${size.join('x')}`).toBeLessThanOrEqual(1 - areaFor(e.project, e.seq)!.bottom + 0.006);
      }
    }
    const e = film([1920, 1080]);
    e.run('write_captions', { lines: [{ text: 'And that was that', start: 0, end: 60 }] });
    const card = box(e, named(e, e.run<Made>('add_sign_off', { way: 'strip', at: 10 }), 'Card'));
    const style = e.track('captions').captionStyle!;
    expect(card.cy + card.height / 2).toBeLessThan((0.5 + style.y - captionHeight(style, e.seq) / 2) * 1080);
  });

  it('puts the words below a wide logo where they could not be read beside it', () => {
    for (const [logo, below] of [[[1300, 380], true], [[1000, 1000], false]] as const) {
      const e = film([1080, 1920], [...logo]);
      const made = e.run<Made>('add_sign_off', { way: 'strip', line: 'Knives for people who cook' });
      const [mark, words, card] = [named(e, made, 'Logo'), made.clipIds.map((id) => e.clip(id)).find((c) => c.text)!, named(e, made, 'Card')].map((c) => box(e, c)) as [ReturnType<typeof box>, ReturnType<typeof box>, ReturnType<typeof box>];
      expect(words.cy > mark.cy + mark.height / 2, logo.join('x')).toBe(below);
      for (const part of [mark, words]) expect(overlap(part, card), logo.join('x')).toBeCloseTo(1);
      expect(made.clipIds.map((id) => e.clip(id)).find((c) => c.text)!.text!.style.size, logo.join('x')).toBeGreaterThanOrEqual(40);
    }
  });
});

describe('the cover of a podcast', () => {
  /** A brand that has a logo and a podcast. */
  const show = (size?: [number, number]): Editor => {
    const e = film(size);
    e.run('set_brand', { show: { name: 'Night Shift', artAssetId: 'ast_still' } });
    return e;
  };
  const texts = (e: Editor, made: Made) => made.clipIds.flatMap((id) => e.clip(id).text?.text ?? []);

  it('arrives instead of the logo, with round corners and the name of the show', () => {
    const e = show();
    const made = e.run<Made>('add_sign_off', { way: 'calm' });
    expect(named(e, made, 'Cover')).toMatchObject({ assetId: 'ast_still', radius: 32 });
    expect(named(e, made, 'Logo')).toBeUndefined();
    expect(texts(e, made)).toEqual(['Night Shift', 'halden.co']);
    expect(texts(e, e.run<Made>('add_sign_off', { way: 'calm', at: 20, line: 'Listen to the whole episode' }))).toEqual(['Listen to the whole episode', 'halden.co']);
  });

  it('leaves ads and whoever asks for it the logo', () => {
    const e = show();
    expect(named(e, e.run<Made>('add_sign_off', { way: 'stamp', arrives: 'logo' }), 'Logo')).toMatchObject({ assetId: 'ast_logo', radius: 0 });
    e.run('set_sequence', { runsAs: 'ad' });
    expect(named(e, e.run<Made>('add_sign_off', { way: 'stamp', at: 20 }), 'Logo').assetId).toBe('ast_logo');
    expect(named(e, e.run<Made>('add_sign_off', { way: 'stamp', at: 30, arrives: 'cover' }), 'Cover').assetId).toBe('ast_still');
  });

  it('is written as the name of the show while it has no picture', () => {
    const e = film();
    e.run('set_brand', { show: { name: 'Night Shift' } });
    expect(texts(e, e.run<Made>('add_sign_off', { way: 'circle', at: 20 }))).toEqual(['halden.co']);
    expect(texts(e, e.run<Made>('add_sign_off', { way: 'circle', at: 30, arrives: 'cover' }))).toEqual(['Night Shift', 'halden.co']);
  });

  it('stands clear of its words in every way and shape', () => {
    for (const size of [[1080, 1920], [1920, 1080], [1080, 1080]] as const) {
      for (const { id } of SIGN_OFFS) {
        const e = show([...size]);
        const made = e.run<Made>('add_sign_off', { way: id, line: 'Listen to the whole episode' });
        const cover = box(e, named(e, made, 'Cover'));
        for (const clipId of made.clipIds) if (e.clip(clipId).text) expect(overlap(cover, box(e, e.clip(clipId))), `${id} ${size.join('x')}`).toBe(0);
      }
    }
  });
});

describe('its sound', () => {
  const withSound = (e: Editor) => { e.project = { ...e.project, assets: { ...e.project.assets, ast_hit: makeAsset({ id: 'ast_hit', kind: 'audio', name: 'Hit', role: 'sfx', duration: 1.6, hasAudio: true }) } }; return e; };

  it('is loudest when the logo lands', () => {
    const e = withSound(film());
    const made = e.run<Made>('add_sign_off', { way: 'stamp', sound: { assetId: 'ast_hit', loudest: 0.1 } });
    const sound = e.clip(made.clipIds.at(-1)!);
    expect(e.track('sfx').clips).toContain(sound);
    expect(sound.start / FPS + 0.1).toBeCloseTo(made.start + 0.32, 1);
  });

  it('loses its beginning at the start of the timeline, instead of coming late', () => {
    const e = withSound(film());
    const made = e.run<Made>('add_sign_off', { way: 'stamp', at: 0, sound: { assetId: 'ast_hit', loudest: 0.8 } });
    const sound = e.clip(made.clipIds.at(-1)!);
    expect(sound.start).toBe(0);
    expect(0.8 - sound.sourceIn).toBeCloseTo(0.32, 2);
  });

  it('lets the music run on that ended with the film, as far as it goes', () => {
    const music = (more: object, to = 6) => {
      const e = film();
      e.run('add_clip', { assetId: 'ast_music', at: 0, from: 0, to });
      const { end } = e.run<Made>('add_sign_off', { way: 'calm', ...more });
      return { seconds: clipEnd(e.track('music').clips[0]!) / FPS, end, notes: e.lastNotes };
    };
    const carried = music({});
    expect(carried.seconds).toBeCloseTo(carried.end, 1);
    expect(carried.notes).toEqual(['The music goes on under it.']);
    expect(music({}, 4).seconds).toBeCloseTo(4, 1);
    expect(music({ at: 2 }).seconds).toBeCloseTo(6, 1);
  });

  it('lets it end with the film again when somebody takes the logo away, but not with a title that goes', () => {
    const e = film();
    e.run('add_clip', { assetId: 'ast_music', at: 0, from: 0, to: 6 });
    const music = () => clipEnd(e.track('music').clips[0]!);
    const was = music();
    const { clipIds } = e.run<Made>('add_sign_off', { way: 'calm' });
    expect(music()).toBeGreaterThan(was);
    e.run('delete_clips', { clipIds });
    expect([music(), sequenceDuration(e.seq)]).toEqual([was, was]);
    // One of two titles behind the film: the video still ends with the other one, whenever that is.
    const [first, last] = [6, 8].map((at) => e.run('add_text', { text: `At ${at}`, at, duration: 2 }).clipId);
    e.run('trim_clip', { clipId: e.track('music').clips[0]!.id, end: 10 });
    e.run('delete_clips', { clipIds: [last] });
    expect(music()).toBe(300);
    e.run('delete_clips', { clipIds: [first] });
    expect(music()).toBe(300);
  });
});
