import { describe, expect, it } from 'vitest';
import { overlap, roughBox, upright } from '../boxes';
import { changesIn } from '../built';
import { contrast } from '../contrast';
import { makeAsset } from '../defaults';
import { clipAtFrame } from '../evaluate';
import { refScale, type Box } from '../layout';
import { captionHeight } from '../safe';
import { clearOf } from '../readyScenes';
import { undo } from '../history';
import { shotAt, shotParts } from '../stage';
import { clipEnd, findClip } from '../timeline';
import { tonesOf } from '../tones';
import type { Asset, Clip } from '../types';
import { Editor } from './testing';

const GREEN = '#173d2b';
const CREAM = '#f3ead9';

/** A drawn picture: a plain ground, or nothing at all, and one thing on it. Fractions from the top left. */
function picture(name: string, width: number, height: number, ground: string | null, thing: string, { x, y, w, h }: { x: number; y: number; w: number; h: number }, more: Partial<Asset> = {}): Asset {
  const [cols, rows] = [Math.round((width / Math.max(width, height)) * 96), Math.round((height / Math.max(width, height)) * 96)];
  const data = new Uint8ClampedArray(cols * rows * 4);
  const put = (at: number, hex: string) => [1, 3, 5].forEach((i, c) => { data[at + c] = parseInt(hex.slice(i, i + 2), 16); });
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const at = (row * cols + col) * 4;
      const inside = (col + 0.5) / cols >= x && (col + 0.5) / cols < x + w && (row + 0.5) / rows >= y && (row + 0.5) / rows < y + h;
      put(at, inside ? thing : (ground ?? '#000000'));
      data[at + 3] = inside || ground ? 255 : 0;
    }
  }
  return makeAsset({ id: `ast_${name}`, kind: 'image', name, width, height, hasAlpha: !ground, tones: tonesOf({ data, width: cols, height: rows }), ...more });
}

const BOTTLE = picture('bottle', 1200, 1600, CREAM, '#101010', { x: 0.36, y: 0.12, w: 0.28, h: 0.7 }, { role: 'product' });
const CUTOUT = picture('cutout', 1200, 1600, null, '#2255aa', { x: 0.3, y: 0.1, w: 0.4, h: 0.8 }, { role: 'cutout' });
const LOGO = picture('logo', 900, 300, null, GREEN, { x: 0.05, y: 0.2, w: 0.9, h: 0.6 }, { role: 'logo' });
const DESK = picture('desk', 1600, 1000, null, '#777777', { x: 0, y: 0, w: 1, h: 1 }, { hasAlpha: false, tones: { colors: '777777'.repeat(64), busy: '7'.repeat(64) } });

function ad({ product = BOTTLE, aspect = '9:16', overlay = '$34, free returns for 60 days', colors = ['#ffffff', CREAM, GREEN], captions = true, logo = true }: { product?: Asset; aspect?: string; overlay?: string; colors?: string[]; captions?: boolean; logo?: boolean } = {}) {
  const e = new Editor();
  e.run('add_assets', { assets: [product, LOGO] });
  e.run('set_brand', { colors, ...(logo ? { logoAssetId: LOGO.id } : {}) });
  e.run('set_product', { name: 'Halden bottle', price: '$34', imageAssetIds: [product.id] });
  const { scriptId } = e.run('add_script', {
    title: 'Cold', structureId: 'problem-demo-proof-cta',
    beats: [
      { role: 'hook', vo: 'Is your water warm by lunch, and are you tired of it?', overlay: '24 hours cold', source: 'product', seconds: 3 },
      { role: 'cta', vo: 'It is thirty-four dollars, with free returns for sixty days.', overlay, source: 'product', seconds: 4 },
    ],
  }) as { scriptId: string };
  e.run('build_ads', { scriptIds: [scriptId], hookIds: [], aspects: [aspect], captions });
  return e;
}

/** What can be seen of a picture: the thing on it, not its empty edges. */
function seen(e: Editor, clip: Clip): Box {
  const box = roughBox(e.project, e.seq, clip)!;
  const asset = clip.assetId ? e.project.assets[clip.assetId] : undefined;
  const part = asset?.tones?.subject;
  if (!part || clip.radius) return box;
  return { ...box, cx: box.cx + (part.x + part.width / 2 - 0.5) * box.width, cy: box.cy + (part.y + part.height / 2 - 0.5) * box.height, width: part.width * box.width, height: part.height * box.height };
}

/** A photo of a table at night: one thing on its right, and nothing to see beside it. */
const TABLE = picture('table', 1600, 1000, null, '#4a2f1c', { x: 0, y: 0, w: 1, h: 1 }, {
  hasAlpha: false, tones: { colors: '4a2f1c'.repeat(64), busy: Array.from({ length: 64 }, (_, i) => (i > 15 && i % 8 > 3 && i % 8 < 6 ? '8' : '0')).join(''), main: { x: 0.52, y: 0.25, width: 0.2, height: 0.65 } },
});
const CABIN = 'My whole flat smells like a cabin.';

/** An ad in which a customer is quoted in front of a picture. */
function quoting(product: Asset, aspect: string): { e: Editor; card: Clip; ground: Clip } {
  const e = new Editor();
  e.run('add_assets', { assets: [product] });
  e.run('set_product', { name: 'Halden candle', price: '£28', imageAssetIds: [product.id], proof: [{ kind: 'testimonial', text: CABIN, source: 'Priya' }] });
  const { scriptId } = e.run('add_script', { title: 'Cabin', beats: [
    { role: 'hook', vo: 'Still looking for a present?', overlay: 'A present', source: 'product', assetId: product.id, seconds: 3 },
    { role: 'proof', vo: `"${CABIN}" That's Priya.`, overlay: '4.9 out of 5', source: 'product', assetId: product.id, seconds: 4, review: CABIN },
    { role: 'cta', vo: 'Have a look.', overlay: '', source: 'product', assetId: product.id, seconds: 3 },
  ] }) as { scriptId: string };
  e.run('build_ads', { scriptIds: [scriptId], hookIds: [], aspects: [aspect] });
  const card = e.seq.tracks.flatMap((t) => t.clips).find((c) => c.card)!;
  return { e, card, ground: e.track('main').clips.find((c) => c.start === card.start)! };
}

const closing = (e: Editor) => shotAt(e.project, e.seq, e.seq.tracks.flatMap((t) => t.clips).reduce((last, c) => Math.max(last, clipEnd(c)), 0) - 20)!;

describe('a closing card', () => {
  for (const aspect of ['9:16', '4:5', '1:1', '16:9']) {
    for (const [what, product] of [['a photo on a plain ground', BOTTLE], ['a cut-out', CUTOUT], ['any photo', DESK]] as const) {
      it(`has nothing on top of anything else: ${what}, ${aspect}`, () => {
        const e = ad({ aspect, product });
        const { ground, product: picture, logo, lines, button } = closing(e);
        // A photo that fills this shape is the ground itself.
        const parts = [...(picture ? [picture] : []), logo!, ...lines, button!];
        expect(picture === null).toBe(product === DESK && aspect === '16:9');
        const boxes = parts.map((c) => seen(e, c));
        boxes.forEach((one, i) => boxes.slice(i + 1).forEach((other, j) => expect(overlap(one, other), `${parts[i]!.name} and ${parts[i + 1 + j]!.name}`).toBeLessThan(0.02)));
        // Clear of the edges, of the buttons of the apps and of the captions.
        const clear = clearOf(e.project, e.seq, ground);
        const ref = refScale(e.seq);
        for (const [i, box] of boxes.entries()) {
          const { cx, cy, width, height } = upright(box);
          const [left, right, top, bottom] = [(cx - width / 2 - e.seq.width / 2) / ref, (cx + width / 2 - e.seq.width / 2) / ref, (cy - height / 2 - e.seq.height / 2) / ref, (cy + height / 2 - e.seq.height / 2) / ref];
          expect(left, parts[i]!.name).toBeGreaterThan(clear.left - 3);
          expect(right, parts[i]!.name).toBeLessThan(clear.right + 3);
          expect(top, parts[i]!.name).toBeGreaterThan(clear.top - 3);
          // Captions may cover the lowest quarter of the product, and nothing else.
          expect(bottom - (parts[i] === picture ? (bottom - top) * 0.27 : 0), parts[i]!.name).toBeLessThan(clear.bottom + 3);
        }
        // The product is what it is about.
        if (picture) expect((boxes[0]!.width * boxes[0]!.height) / (e.seq.width * e.seq.height)).toBeGreaterThan(0.05);
      });
    }
  }

  it('has a photo for its ground only when nothing lies on the thing in it', () => {
    const wide = (x: number, y: number, width: number, height: number) => picture('oak', 1600, 900, null, '#4a2f1c', { x: 0, y: 0, w: 1, h: 1 }, { hasAlpha: false, tones: { colors: '4a2f1c'.repeat(64), busy: '1'.repeat(64), main: { x, y, width, height } } });
    // In the middle of the picture it would be under the words and the button.
    const middle = closing(ad({ aspect: '16:9', product: wide(0.4, 0.2, 0.2, 0.7) }));
    expect([middle.ground.kind, middle.product?.name]).toEqual(['solid', 'oak']);
    // In a corner nothing comes near it.
    const corner = closing(ad({ aspect: '16:9', product: wide(0.02, 0.75, 0.12, 0.23) }));
    expect([corner.ground.kind, corner.product]).toEqual(['image', null]);
  });

  it('sets a long offer smaller before the product becomes hard to make out', () => {
    for (const aspect of ['9:16', '4:5', '1:1', '16:9']) {
      const e = ad({ aspect, overlay: 'Cold for 24 hours. Warm coffee for 12. Free returns for 60 days, no questions asked.' });
      const { product, lines } = closing(e);
      const { width, height } = seen(e, product!);
      expect(Math.max(width / e.seq.width, height / e.seq.height), aspect).toBeGreaterThan(0.2);
      expect(lines[0]!.text!.style.size, aspect).toBeGreaterThanOrEqual(38);
    }
  });

  it('does not shrink the offer to small print for a larger can beside it', () => {
    const can = picture('can', 800, 2000, null, '#2255aa', { x: 0.05, y: 0.02, w: 0.9, h: 0.96 }, { role: 'cutout' });
    const e = ad({ product: can, captions: false, overlay: 'Free shipping on the first pack until 31 January' });
    const { product, lines, button } = closing(e);
    expect(lines[0]!.text!.style.size).toBeGreaterThanOrEqual(50);
    expect(button!.text!.style.size).toBe(64);
    // It still is the largest thing on the card.
    expect(seen(e, product!).height / e.seq.height).toBeGreaterThan(0.25);
    // Where few words keep their size beside it, it takes the room.
    const few = closing(ad({ product: can, captions: false, overlay: '$34', aspect: '4:5' }));
    expect(few.product!.transform.x).toBeLessThan(-0.1);
    expect(few.lines[0]!.text!.style.size).toBeGreaterThan(90);
  });

  it('writes a short offer large, and a sentence so that picture and button keep the first place', () => {
    const size = (overlay: string) => closing(ad({ product: CUTOUT, captions: false, overlay })).lines[0]!.text!.style.size;
    expect(size('Three for £72')).toBeGreaterThan(85);
    expect(size('Free shipping on the first pack until 31 January')).toBeLessThanOrEqual(68);
  });

  it('lets a product that somebody made grow or move do so, as large as there is room for in the end', () => {
    for (const aspect of ['9:16', '4:5', '16:9']) {
      const e = ad({ aspect, product: CUTOUT });
      const { product } = closing(e);
      const { x, y, scale } = product!.transform;
      e.run('set_keyframes', { clipId: product!.id, path: 'transform.scale', keys: [{ t: 0, v: scale * 0.8 }, { t: 2, v: scale * 1.7 }] });
      e.run('set_keyframes', { clipId: product!.id, path: 'transform.x', keys: [{ t: 0, v: x - 0.4 }, { t: 1, v: x + 0.02 }] });
      e.run('arrange_shot', {});
      const after = closing(e);
      expect(after.product!.id).toBe(product!.id);
      const last = clipAtFrame(after.product!, after.product!.duration - 1);
      expect(last.transform.scale / clipAtFrame(after.product!, 0).transform.scale).toBeCloseTo(1.7 / 0.8, 2);
      expect([last.transform.x, last.transform.y, last.transform.scale].map((v) => Math.round(v * 1000)), aspect).toEqual([x, y, scale].map((v) => Math.round(v * 1000)));
      // Asked again, nothing has to change.
      e.run('arrange_shot', {});
      expect(e.lastNotes.join()).toContain('in its place already');
      // It makes room for more words like everything else.
      e.run('set_text', { clipIds: [after.lines[0]!.id], text: 'Now with free returns for sixty days, no questions asked at all' });
      const { keyframes, seat } = closing(e).product!;
      expect(keyframes['transform.x']!.at(-1)!.v).toBeCloseTo(seat!.x, 3);
      expect(keyframes['transform.scale']!.at(-1)!.v).toBeCloseTo(seat!.scale, 3);
      // Beside the words it can stay where it is.
      if (Math.abs(x) < 0.05) expect([seat!.x, seat!.y, seat!.scale]).not.toEqual([x, y, scale]);
      // One that somebody lets go somewhere else stays as that person made it.
      e.run('set_keyframes', { clipId: product!.id, path: 'transform.x', keys: [{ t: 0, v: 0 }, { t: 1, v: 0.3 }] });
      const keys = JSON.stringify(closing(e).product!.keyframes);
      e.run('set_text', { clipIds: [after.lines[0]!.id], text: 'Now $34' });
      expect(JSON.stringify(closing(e).product!.keyframes)).toBe(keys);
    }
  });

  it('says what to do, in letters that can be read on the brand\'s colours', () => {
    for (const colors of [['#ffffff', CREAM, GREEN], ['#ffffff', GREEN, CREAM], ['#101010', '#ffffff', '#ffd23f'], ['#ffffff', '#111111', '#d7f64a']]) {
      const e = ad({ colors });
      const { ground, lines, button, logo } = closing(e);
      const style = button!.text!.style;
      expect(button!.text!.text).toBe('Shop now');
      expect(contrast(style.fill, style.box.color), colors.join()).toBeGreaterThan(4.5);
      expect(contrast(style.box.color, ground.fill!), colors.join()).toBeGreaterThan(1.7);
      expect(contrast(lines[0]!.text!.style.fill, ground.fill!), colors.join()).toBeGreaterThan(3);
      expect(contrast(GREEN, ground.fill!), 'the logo').toBeGreaterThan(2.5);
      expect(logo).not.toBeNull();
    }
  });

  it('takes on the ground of the photo, so that the product stands on the card', () => {
    const e = ad();
    const { ground, product } = closing(e);
    expect(ground.fill).toBe(CREAM);
    expect(product).toMatchObject({ radius: 0, shadow: { enabled: false }, mask: { shape: 'none' }, backdrop: { type: 'edges' } });
  });

  it('shows what was cut out of the photo, if the library has that, on the colour of the brand', () => {
    const free = picture('free', 1200, 1600, null, '#101010', { x: 0.36, y: 0.12, w: 0.28, h: 0.7 }, { role: 'cutout', ai: { provider: 'local', model: 'cut', capability: 'remove-background', sourceAssetIds: [BOTTLE.id] } });
    const build = (assetId?: string) => {
      const e = ad();
      e.run('add_assets', { assets: [free] });
      const [{ id: scriptId, beats }] = e.project.ad.scripts as [(typeof e.project.ad.scripts)[number]];
      if (assetId) e.run('set_beat', { scriptId, beatId: beats[1]!.id, assetId });
      e.run('build_ads', { scriptIds: [scriptId], hookIds: [], aspects: ['9:16'] });
      expect(changesIn(e.project, e.seq)).toEqual([]);
      return closing(e);
    };
    expect(build().product).toMatchObject({ assetId: free.id, radius: 0 });
    // The photo itself, where somebody asked for it.
    expect(build(BOTTLE.id).product!.assetId).toBe(BOTTLE.id);
  });

  it('takes the version of the logo that can be read on the colour that the product needs', () => {
    const white = picture('white', 900, 300, null, '#ffffff', { x: 0.05, y: 0.2, w: 0.9, h: 0.6 }, { role: 'logo' });
    const pale = picture('pale', 1200, 1600, null, '#e8dfcf', { x: 0.3, y: 0.1, w: 0.4, h: 0.8 }, { role: 'cutout' });
    const e = ad({ product: pale });
    // With the green one alone nothing suits both of them, and the logo has to be seen.
    expect(closing(e).logo!.assetId).toBe(LOGO.id);
    e.run('add_assets', { assets: [white] });
    e.run('build_ads', { scriptIds: [e.project.ad.scripts[0]!.id], hookIds: [], aspects: ['9:16'] });
    const { ground, logo } = closing(e);
    expect([ground.fill, logo!.assetId]).toEqual([GREEN, white.id]);
    // Another product on the same card gets the other one back.
    e.run('add_assets', { assets: [CUTOUT] });
    e.run('set_clip', { clipIds: [ground.id], fill: CREAM });
    e.run('replace_media', { clipIds: [closing(e).product!.id], assetId: CUTOUT.id });
    expect([closing(e).ground.fill, closing(e).logo!.assetId]).toEqual([CREAM, LOGO.id]);
  });

  it('shows the photo in a frame on a colour that somebody chose for the card, and as part of the card on its own again', () => {
    const e = ad();
    const { ground, product } = closing(e);
    const stood = seen(e, product!);
    e.run('set_clip', { clipIds: [ground.id], fill: GREEN });
    const framed = closing(e).product!;
    expect(framed).toMatchObject({ radius: 36, shadow: { enabled: true }, backdrop: { type: 'none' } });
    expect(closing(e).ground.name).toBe(`Colour ${GREEN}`);
    // All of the photo has to fit now, not only the bottle.
    const box = roughBox(e.project, e.seq, framed)!;
    const { bottom } = clearOf(e.project, e.seq, ground);
    expect((box.cy + box.height / 2 - e.seq.height / 2) / refScale(e.seq) - box.height * 0.27).toBeLessThan(bottom + 3);
    e.run('set_clip', { clipIds: [ground.id], fill: CREAM });
    expect(closing(e).product).toMatchObject({ radius: 0, backdrop: { type: 'edges' } });
    expect(seen(e, closing(e).product!).height).toBeCloseTo(stood.height, 0);
  });

  it('makes the product as large as it can without the words', () => {
    const [e, bare] = [ad(), ad({ logo: false })];
    // Without words of its own the card would say name and price, so they are taken away by hand.
    const { lines, button, ground } = closing(bare);
    bare.run('delete_clips', { clipIds: [...lines, button!].map((c) => c.id), ripple: 'none' });
    bare.run('arrange_shot', { at: ground.start / 30 + 1 });
    expect(seen(bare, closing(bare).product!).height).toBeGreaterThan(seen(e, closing(e).product!).height * 1.15);
  });
});

describe('an arranged card', () => {
  const apart = (e: Editor) => {
    const { product, logo, lines, button } = closing(e);
    const boxes = [product!, logo!, ...lines, button!].map((c) => seen(e, c));
    boxes.forEach((one, i) => boxes.slice(i + 1).forEach((other) => expect(overlap(one, other)).toBeLessThan(0.02)));
  };
  const places = (e: Editor) => { const s = closing(e); return [s.product!, s.logo!, ...s.lines, ...(s.button ? [s.button] : [])].map((c) => [c.transform.x, c.transform.y, c.transform.scale]); };

  it('makes room by itself for other words', () => {
    const e = ad();
    const before = places(e);
    e.run('set_text', { clipIds: [closing(e).lines[0]!.id], text: '$34 today. Free returns for 60 days, and a new lid when yours breaks.' });
    expect(places(e)).not.toEqual(before);
    apart(e);
  });

  it('gives the letters back the size they had once there is room again', () => {
    const e = ad();
    const size = () => closing(e).lines[0]!.text!.style.size;
    const write = (text: string) => e.run('set_text', { clipIds: [closing(e).lines[0]!.id], text });
    write('$34');
    const large = size();
    write('Cold for 24 hours. Warm coffee for 12. Free returns for 60 days, no questions asked, and a new lid when yours breaks.');
    expect(size()).toBeLessThan(large);
    write('$34');
    expect(size()).toBe(large);
    // A size that somebody chose is no longer a question of room.
    e.run('set_text', { clipIds: [closing(e).lines[0]!.id], style: { size: 44 } });
    write('$34, free returns');
    expect(size()).toBe(44);
  });

  it('makes room for the longer words of another language, on a timeline that is new', () => {
    const e = ad({ aspect: '4:5' });
    const { lines, button } = closing(e);
    const written = [[lines[0]!, '34 Euro. Kostenlose Rückgabe innerhalb von 60 Tagen, ohne Fragen.'], [button!, 'Jetzt gleich kaufen']] as const;
    e.run('dub_sequence', { language: 'de', old: 'stays', lines: [], written: written.map(([{ id }, text]) => ({ text, places: [{ clipId: id }] })) });
    expect([...closing(e).lines, closing(e).button!].map((c) => c.text!.text)).toEqual(written.map(([, text]) => text));
    apart(e);
  });

  it('stays as it is once somebody has moved something', () => {
    const e = ad();
    const { logo, lines } = closing(e);
    e.run('set_clip', { clipIds: [logo!.id], x: 0.1, y: -0.2 });
    const before = places(e);
    e.run('set_text', { clipIds: [lines[0]!.id], text: '$34 today. Free returns for 60 days, and a new lid when yours breaks.' });
    expect(places(e)).toEqual(before);
    // Until it is asked for.
    e.run('arrange_shot', { at: closing(e).ground.start / 30 + 1 });
    apart(e);
    const arranged = places(e);
    e.run('set_text', { clipIds: [lines[0]!.id], text: '$34' });
    expect(places(e)).not.toEqual(arranged);
  });

  it('without a product stands in the middle as one block', () => {
    for (const aspect of ['9:16', '4:5', '1:1', '16:9']) {
      const e = ad({ aspect, captions: false });
      e.run('delete_clips', { clipIds: [closing(e).product!.id], ripple: 'none' });
      e.run('arrange_shot', { at: closing(e).ground.start / 30 + 1 });
      const { ground, logo, lines, button } = closing(e);
      const ref = refScale(e.seq);
      const [mark, ...words] = [logo!, ...lines, button!].map((c) => seen(e, c)).map(({ cy, height }) => ({ top: (cy - height / 2 - e.seq.height / 2) / ref, bottom: (cy + height / 2 - e.seq.height / 2) / ref }));
      expect(words[0]!.top - mark!.bottom, aspect).toBeGreaterThan(20);
      expect(words[0]!.top - mark!.bottom, aspect).toBeLessThan(145);
      const clear = clearOf(e.project, e.seq, ground);
      expect(Math.abs(mark!.top - clear.top - (clear.bottom - words.at(-1)!.bottom)), aspect).toBeLessThan(30);
    }
  });

  it('keeps the logo as large as somebody has made it, and makes room for it', () => {
    const e = ad();
    const { logo, lines } = closing(e);
    e.run('set_clip', { clipIds: [logo!.id], scale: logo!.transform.scale * 1.3 });
    const { width } = seen(e, closing(e).logo!);
    e.run('set_text', { clipIds: [lines[0]!.id], text: '$34 today. Free returns for 60 days.' });
    e.run('arrange_shot', { at: closing(e).ground.start / 30 + 1 });
    expect(seen(e, closing(e).logo!).width).toBeCloseTo(width, 0);
    apart(e);
    const usual = ad();
    for (const one of [e, usual]) one.run('duplicate_sequence', { aspect: '1:1' });
    apart(e);
    expect(seen(e, closing(e).logo!).width / seen(usual, closing(usual).logo!).width).toBeGreaterThan(1.2);
  });

  it('says so when the logo has to become smaller', () => {
    const e = ad();
    const again = () => e.run('arrange_shot', { at: closing(e).ground.start / 30 + 1 });
    again();
    expect(e.lastNotes.join()).not.toContain('logo');
    // On a card with something in a place of its own nothing is arranged until somebody asks for it.
    e.run('set_clip', { clipIds: [closing(e).button!.id], x: 0.1 });
    e.run('set_clip', { clipIds: [closing(e).logo!.id], scale: closing(e).logo!.transform.scale * 6 });
    again();
    expect(e.lastNotes.join()).toMatch(/^The logo is \d+% now/);
  });

  it('leaves the others alone when one of them gets a movement of its own', () => {
    const e = ad();
    const { product, lines } = closing(e);
    e.run('set_keyframes', { clipId: product!.id, path: 'transform.scale', keys: [{ t: 0, v: 0.5 }, { t: 1, v: 0.7 }] });
    const before = [...lines, closing(e).logo!].map((c) => ({ ...e.clip(c.id).transform }));
    e.run('set_text', { clipIds: [lines[0]!.id], text: '$34 today. Free returns for 60 days, and a new lid when yours breaks.' });
    expect([...lines, closing(e).logo!].map((c) => ({ ...e.clip(c.id).transform }))).toEqual(before);
  });

  it('is arranged anew in another shape', () => {
    for (const aspect of ['4:5', '1:1', '16:9']) {
      const [copy, turned] = [ad(), ad()];
      copy.run('duplicate_sequence', { aspect });
      turned.run('set_sequence', { aspect });
      for (const e of [copy, turned]) {
        apart(e);
        const { ground, logo } = closing(e);
        const box = seen(e, logo!);
        expect((box.cy - box.height / 2 - e.seq.height / 2) / refScale(e.seq), aspect).toBeGreaterThan(clearOf(e.project, e.seq, ground).top - 3);
      }
    }
  });

  it('makes room for a button that somebody makes larger, and still does so in a copy of another shape', () => {
    for (const aspect of ['4:5', '1:1', '16:9']) {
      const e = ad();
      const { button, product } = closing(e);
      const [size, before] = [button!.text!.style.size + 30, seen(e, product!).height];
      e.run('set_text', { clipIds: [button!.id], style: { size } });
      expect(seen(e, closing(e).product!).height).toBeLessThan(before);
      apart(e);
      e.run('duplicate_sequence', { aspect });
      expect(closing(e).button!.text!.style.size, aspect).toBe(size);
      apart(e);
    }
  });

  it('in which something was moved is only arranged again in a shape where things would lie on each other', () => {
    const moved = (by: { x?: number; y?: number }, aspect: string) => {
      const e = ad();
      const { transform, id } = closing(e).logo!;
      e.run('set_clip', { clipIds: [id], x: transform.x + (by.x ?? 0), y: transform.y + (by.y ?? 0) });
      const { x } = closing(e).logo!.transform;
      e.run('duplicate_sequence', { aspect });
      return { e, stayed: closing(e).logo!.transform.x === x };
    };
    const aside = moved({ x: 0.08 }, '2:3');
    expect(aside.stayed).toBe(true);
    // Close above the words, which take up more of a lower frame.
    const close = moved({ x: 0.08, y: 0.012 }, '1:1');
    expect(close.stayed).toBe(false);
    apart(close.e);
  });

  it('gets out of the way of captions that move', () => {
    const e = ad();
    e.run('set_caption_style', { style: { y: -0.05 } });
    const { button, ground } = closing(e);
    const { bottom } = clearOf(e.project, e.seq, ground);
    const box = seen(e, button!);
    expect((box.cy + box.height / 2 - e.seq.height / 2) / refScale(e.seq)).toBeLessThan(bottom + 3);
  });

  it('stays as it is where a part of it lies on a track that nobody may change', () => {
    for (const [shut, actor] of [[null, 'human'], ['locked', 'human'], ['aiLocked', 'human'], ['aiLocked', 'ai']] as const) {
      const e = ad();
      const { button } = closing(e);
      const { id: trackId } = findClip(e.seq, button!.id)!.track;
      if (shut) e.run('set_track', { trackId, [shut]: true });
      const places = () => shotParts(closing(e)).map((c) => c.transform);
      const before = places();
      e.run('remove_track', { trackId: e.track('captions').id }, { actor });
      const mayMove = !shut || (shut === 'aiLocked' && actor === 'human');
      expect(JSON.stringify(places()) !== JSON.stringify(before), `${shut} ${actor}`).toBe(mayMove);
    }
  });

  it('comes back as it was with one undo', () => {
    const e = ad();
    const before = e.project;
    e.run('set_text', { clipIds: [closing(e).lines[0]!.id], text: 'Only today' });
    const back = undo(e.project, e.history)!;
    expect(back.project.sequences).toEqual(before.sequences);
  });
});

describe('a card over the film', () => {
  const over = () => {
    const e = new Editor();
    e.run('add_assets', { assets: [LOGO] });
    e.run('set_brand', { colors: ['#ffffff', CREAM, GREEN], logoAssetId: LOGO.id });
    e.run('add_clip', { assetId: 'ast_tall', to: 6 });
    e.run('add_solid', { color: CREAM, at: 3, duration: 3, role: 'overlay' });
    e.run('add_clip', { assetId: LOGO.id, at: 3, duration: 3, role: 'overlay', fit: 'contain' });
    e.run('add_text', { text: 'Three for £72', at: 3, duration: 3, y: 0 });
    e.run('add_text', { text: 'Shop now', preset: 'button', at: 3, duration: 3, y: 0.2 });
    return e;
  };

  it('is arranged like one that follows it', () => {
    const e = over();
    const film = JSON.stringify(e.track('main').clips);
    const shot = shotAt(e.project, e.seq, 120)!;
    expect([shot.ground.fill, shot.logo?.assetId, shot.lines.length, !!shot.button]).toEqual([CREAM, LOGO.id, 1, true]);
    e.run('arrange_shot', { at: 4 });
    const boxes = shotParts(shotAt(e.project, e.seq, 120)!).map((c) => seen(e, c));
    // One block in the middle of what the apps leave free, from the logo down to the button.
    expect(boxes.map((b) => Math.round(b.cx))).toEqual([540, 540, 540]);
    for (const [i, box] of boxes.slice(1).entries()) expect(box.cy - box.height / 2).toBeGreaterThan(boxes[i]!.cy + boxes[i]!.height / 2);
    expect(JSON.stringify(e.track('main').clips)).toBe(film);
  });

  it('keeps its order when its words change', () => {
    const e = over();
    e.run('arrange_shot', { at: 4 });
    const line = () => shotAt(e.project, e.seq, 120)!.lines[0]!;
    e.run('set_text', { clipIds: [line().id], text: 'Three for £72, and free shipping for everybody who orders this week' });
    const [logo, words, button] = shotParts(shotAt(e.project, e.seq, 120)!).map((c) => seen(e, c));
    expect(words!.cy - words!.height / 2).toBeGreaterThan(logo!.cy + logo!.height / 2);
    expect(button!.cy - button!.height / 2).toBeGreaterThan(words!.cy + words!.height / 2);
  });

  it('is none when it is only a flash, a veil or a panel', () => {
    const ground = (more: Record<string, unknown>, alone = false) => {
      const e = new Editor();
      e.run('add_clip', { assetId: 'ast_tall', to: 6 });
      e.run('add_solid', { color: '#ffffff', at: 3, duration: 3, role: 'overlay' });
      const { id } = e.track('overlay').clips[0]!;
      if (Object.keys(more).length) e.run('set_clip', { clipIds: [id], ...more });
      if (!alone) e.run('add_text', { text: 'Three for £72', at: 3, duration: 3, y: 0 });
      return shotAt(e.project, e.seq, 120)!.ground.kind;
    };
    expect(ground({})).toBe('solid');
    expect(ground({}, true)).toBe('video');
    expect(ground({ opacity: 0.5 })).toBe('video');
    expect(ground({ scale: 0.8 })).toBe('video');
    expect(ground({ y: 0.4 })).toBe('video');
  });
});

describe('a closing film', () => {
  const FILM = makeAsset({ id: 'ast_film', kind: 'video', name: 'film', width: 1080, height: 1920, duration: 2.6, fps: 30 });
  const filmed = () => {
    const e = new Editor();
    e.run('add_assets', { assets: [FILM, LOGO] });
    e.run('set_brand', { colors: ['#ffffff', CREAM, GREEN], logoAssetId: LOGO.id });
    const { scriptId } = e.run('add_script', { title: 'Cold', structureId: 'problem-demo-proof-cta', beats: [
      { role: 'hook', vo: 'Is your water warm by lunch?', overlay: '24 hours cold', source: 'footage', assetId: FILM.id, seconds: 6 },
      { role: 'cta', vo: '', overlay: '$34, free returns', source: 'footage', assetId: FILM.id, seconds: 4 },
    ] }) as { scriptId: string };
    e.run('build_ads', { scriptIds: [scriptId], hookIds: [], aspects: ['9:16'] });
    return e;
  };

  it('that is too short is shown again, never for a last few frames', () => {
    const e = filmed();
    const shots = e.track('main').clips;
    expect(shots.map((c) => c.assetId)).toEqual(shots.map(() => FILM.id));
    shots.slice(1).forEach((c, i) => expect(c.start).toBe(clipEnd(shots[i]!)));
    expect(clipEnd(shots.at(-1)!)).toBe(300);
    for (const c of shots) {
      expect(c.duration).toBeGreaterThan(30);
      expect(c.speed).toBeGreaterThanOrEqual(0.66);
      expect(c.sourceIn + (c.duration / 30) * c.speed).toBeLessThanOrEqual(FILM.duration + 0.05);
    }
  });

  it('shows a dark logo in light, and a card gives it its own colours back', () => {
    const e = filmed();
    const logo = () => e.seq.tracks.flatMap((t) => t.clips).find((c) => c.assetId === LOGO.id)!;
    expect(logo().effects).toMatchObject([{ type: 'duotone', params: { dark: '#ffffff', light: '#ffffff' } }]);
    expect(logo().shadow.enabled).toBe(true);
    e.run('add_solid', { color: CREAM, at: 6, duration: 4, role: 'main', mode: 'overwrite' });
    e.run('arrange_shot', { at: 8 });
    expect(logo()).toMatchObject({ effects: [], shadow: { enabled: false } });
  });
});

describe('a review', () => {
  for (const aspect of ['9:16', '4:5', '1:1', '16:9']) {
    for (const [what, product] of [['a bottle', BOTTLE], ['a photo that has nothing to spare', DESK], ['a thing on one side of a photo', TABLE]] as const) {
      it(`stands beside what is shown and can be told from what it stands on: ${what}, ${aspect}`, () => {
        const { e, card, ground } = quoting(product, aspect);
        expect(card.card!.fields).toMatchObject({ text: CABIN, name: 'Priya', about: '4.9 out of 5', stars: 4.9 });
        // One caption more would say the same words once more.
        expect(e.track('captions').clips.some((c) => c.start < clipEnd(card) && clipEnd(c) > card.start)).toBe(false);
        expect(ground.kind).toBe(product === TABLE && aspect === '16:9' ? 'image' : 'solid');
        const box = roughBox(e.project, e.seq, card)!;
        if (ground.kind === 'solid') {
          expect(contrast(String(card.card!.fields.background), ground.fill!)).toBeGreaterThan(1.2);
          expect(overlap(box, seen(e, shotAt(e.project, e.seq, card.start)!.product!))).toBeLessThan(0.02);
        } else expect((box.cx + box.width / 2) / e.seq.width).toBeLessThan(0.5);
      });
    }
  }

  it('goes along into another shape, and is a clip like any other', () => {
    const { e, card } = quoting(BOTTLE, '9:16');
    const { sequenceId } = e.run<{ sequenceId: string }>('duplicate_sequence', { aspect: '16:9' });
    e.run('activate_sequence', { sequenceId });
    const copy = e.seq.tracks.flatMap((t) => t.clips).find((c) => c.card)!;
    expect(overlap(roughBox(e.project, e.seq, copy)!, seen(e, shotAt(e.project, e.seq, copy.start)!.product!))).toBeLessThan(0.02);
    expect(card.beat).toBe('proof');
  });
});

describe('product shots', () => {
  it('put the words above the product and let captions cover no more than its lower end', () => {
    const e = ad();
    const { product, lines } = shotAt(e.project, e.seq, 10)!;
    const [bottle, words] = [seen(e, product!), roughBox(e.project, e.seq, lines[0]!)!];
    expect(words.cy + words.height / 2).toBeLessThan(bottle.cy - bottle.height / 2);
    const { captionStyle } = e.track('captions');
    const captions = (0.5 + captionStyle!.y - captionHeight(captionStyle!, e.seq) / 2) * e.seq.height;
    expect(bottle.cy + bottle.height / 2 - captions).toBeLessThan(bottle.height * 0.27);
  });

  it('show everything on the first frame', () => {
    const e = ad();
    const { product, lines } = shotAt(e.project, e.seq, 0)!;
    expect(lines[0]!.motionIn).toBeUndefined();
    expect(product!.motionIn).toBeUndefined();
  });

  it('use two typefaces and no more', () => {
    const e = ad();
    const fonts = new Set(e.seq.tracks.flatMap((t) => [...(t.captionStyle && t.clips.length ? [t.captionStyle.font] : []), ...t.clips.flatMap((c) => c.text?.style.font ?? [])]));
    expect([...fonts].every((f) => ['Montserrat', 'Inter'].includes(f)), [...fonts].join()).toBe(true);
  });
});
