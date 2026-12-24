import { makeAsset, makeProject, makeSequence, overlap, roughBox, runCommand, type CommandInput, type CommandName, type CommandOutput, type Project } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { reviewSequence } from '../../../review/check';
import { COMBINATIONS, LOGO, SHAPES, type Act } from './build';
import { GRAPHICS } from './graphics';
import { MARKS } from './marks';
import { SCENES } from './readyScenes';
import { signOffs } from './signoffs';
import { stickerGroups } from './stickers';

const project = (width: number, height: number): Project => {
  const plain = makeProject('Test', 'edit', {
    assets: { one: makeAsset({ id: 'one', kind: 'image', name: 'one', width: 1920, height: 1080 }), two: makeAsset({ id: 'two', kind: 'image', name: 'two', width: 800, height: 1400 }) },
    sequences: { seq: makeSequence({ id: 'seq', width, height, fps: 30 }) }, activeSequenceId: 'seq',
  });
  return { ...plain, brand: { ...plain.brand, logoAssetId: 'two' }, ad: { ...plain.ad, product: { ...plain.ad.product, imageAssetIds: ['two'] } } };
};

/** What an element for the offer is made of, on a timeline of this shape. */
function made(id: string, offer: string, width: number, height: number, from = project(width, height), price = '$3.49') {
  let now: Project = { ...from, ad: { ...from.ad, product: { ...from.ad.product, offer, price } } };
  const act: Act = <N extends CommandName>(name: N, input: CommandInput<N>) => {
    const result = runCommand(now, name, input);
    now = result.project;
    return result.output as CommandOutput<N>;
  };
  const element = COMBINATIONS.find((e) => e.id === id)!;
  const ids = element.build(act, { at: 0, seconds: element.own ? element.seconds : 3 }, now, []);
  const seq = now.sequences.seq!;
  const clips = ids.map((one) => seq.tracks.flatMap((t) => t.clips).find((c) => c.id === one)!);
  return { now, clips, texts: clips.flatMap((c) => c.text?.text ?? []), boxes: clips.map((c) => roughBox(now, seq, c)!) };
}

it('closes with a logo that can be told from its card', () => {
  const logo = (id: string, color: string) => makeAsset({ id, kind: 'image', name: id, role: 'logo', width: 1400, height: 520, hasAlpha: true, tones: { colors: '', busy: '', rim: [{ color, share: 1 }] } });
  const closing = (...logos: ReturnType<typeof logo>[]) => {
    const plain = project(1080, 1080);
    const { clips } = made('end-card', '', 1080, 1080, { ...plain, assets: Object.fromEntries(logos.map((l) => [l.id, l])), brand: { ...plain.brand, colors: ['#e8d9b5', '#1f3a34', '#d8562a'], logoAssetId: 'green' } });
    return { card: clips[0]!.fill, logo: clips[1]!.assetId, ink: clips[2]!.text!.style.fill };
  };
  expect(closing(logo('green', '#1f3a34'), logo('white', '#fefefe'))).toEqual({ card: '#1f3a34', logo: 'white', ink: '#ffffff' });
  // There is only the green one, so the card is in the brand's other colour.
  expect(closing(logo('green', '#1f3a34'))).toEqual({ card: '#e8d9b5', logo: 'green', ink: expect.stringMatching(/^#1|^#0/) });
});

it('closes an episode with the cover of the show, and an ad with the logo', () => {
  const plain = project(1080, 1920);
  const show = { ...plain, brand: { ...plain.brand, show: { name: 'Night Shift', by: '', artAssetId: 'one' } } };
  const ad = { ...show, sequences: { seq: { ...show.sequences.seq!, runsAs: 'ad' as const } } };
  const { clips, texts } = made('end-card', 'Two for one', 1080, 1920, show);
  expect([clips[1]!.assetId, texts]).toEqual(['one', ['Night Shift', 'Listen now']]);
  const other = made('end-card', 'Two for one', 1080, 1920, ad);
  expect([other.clips[1]!.assetId, other.texts]).toEqual(['two', ['Two for one', 'Shop now']]);
});

it('writes the offer as large as the closing card of a built ad, and in its place when it is a sentence', () => {
  for (const [width, height] of [[1080, 1920], [1080, 1350], [1080, 1080], [1920, 1080]] as const) {
    const size = (offer: string) => made('end-card', offer, width, height).clips[2]!.text!.style.size;
    expect(size('Two for one')).toBeGreaterThan(90);
    const { boxes } = made('end-card', 'A second pack of any flavour for half the price, and free shipping for both, for everybody who orders until 31 January', width, height);
    const [, ...parts] = boxes;
    for (const [i, box] of parts.entries()) for (const other of parts.slice(i + 1)) expect(overlap(box, other), `${width}x${height}`).toBe(0);
  }
});

describe('a whole ad without a voice', () => {
  const brisk = (width: number, height: number, hasAlpha = true): Project => {
    const plain = project(width, height);
    const [can, logo] = [makeAsset({ id: 'can', kind: 'image', name: 'can', width: 520, height: 1100, hasAlpha }), makeAsset({ id: 'logo', kind: 'image', name: 'logo', width: 900, height: 300, hasAlpha: true, role: 'logo' })];
    return {
      ...plain, assets: { can, logo }, brand: { ...plain.brand, colors: ['#e8d9b5', '#1f3a34', '#d8562a'], logoAssetId: 'logo', website: 'https://www.brisk.example/' },
      ad: { ...plain.ad, product: { ...plain.ad.product, name: 'Orange cold brew', description: 'It is brewed cold for 18 hours.', imageAssetIds: ['can'] } },
    };
  };

  it('shows the product with its name and price, then who sells it, in the two colours of the brand', () => {
    const { clips, texts } = made('product-ad', 'Free delivery', 1080, 1920, brisk(1080, 1920));
    expect(clips.map((c) => c.fill ?? c.assetId ?? c.text?.text)).toEqual(['#e8d9b5', 'can', 'Orange cold brew', '*$3.49*', '#1f3a34', 'logo', 'Free delivery', 'Shop now', 'brisk.example']);
    expect(texts).toHaveLength(5);
    // The first picture is what people see before anything plays.
    expect(clips.slice(0, 3).map((c) => [c.start, c.motionIn ?? null])).toEqual([[0, null], [0, null], [0, null]]);
    // One shot after the other, and the last one stays together when it is moved.
    expect([clips[0]!.start + clips[0]!.duration, clips[4]!.start + clips[4]!.duration]).toEqual([clips[4]!.start, 240]);
    expect(new Set(clips.slice(4).map((c) => c.groupId)).size).toBe(1);
    expect(clips.slice(0, 4).every((c) => !c.groupId)).toBe(true);
  });

  it('names the product first and then its price, whatever there is to see on the photo', () => {
    for (const [width, height] of [[1080, 1920], [1080, 1350], [1080, 1080], [1920, 1080]] as const) {
      const shop = brisk(width, height);
      // The highest thing on it is far up, where the words would go.
      shop.assets.can = { ...shop.assets.can!, width: 1500, height: 1500, hasAlpha: false, tones: { colors: '', busy: '', ground: '#e8d9b5', subject: { x: 0.26, y: 0.12, width: 0.46, height: 0.7 } } };
      const [, , name, price] = made('product-ad', 'Free delivery', width, height, shop).boxes;
      expect(name!.cy, `${width}x${height}`).toBeLessThan(price!.cy);
    }
  });

  it('makes nothing up, says nothing twice and speaks no English in a shop of another language', () => {
    const unknown = brisk(1080, 1080);
    unknown.ad = { ...unknown.ad, product: { ...unknown.ad.product, name: '', description: '' } };
    unknown.brand = { ...unknown.brand, logoAssetId: null };
    expect(made('product-ad', '', 1080, 1080, unknown, '').texts).toEqual(['[Product]', '[Price]', '[Your brand]', '[Product]', 'Shop now', 'brisk.example']);
    const known = { ...brisk(1080, 1080), brand: unknown.brand };
    expect(made('product-ad', '', 1080, 1080, known).texts).toEqual(['Orange cold brew', '*$3.49*', 'Orange cold brew', '*$3.49*', 'Shop now', 'brisk.example']);
    known.ad = { ...known.ad, product: { ...known.ad.product, name: 'Kaltgebrühter Kaffee', description: 'Schmeckt nach Orange und macht wach.' } };
    expect(made('product-ad', 'Versand gratis', 1080, 1080, known).texts.slice(-2)).toEqual(['Versand gratis', 'brisk.example']);
  });

  for (const [width, height] of [[1080, 1920], [1080, 1350], [1080, 1080], [1920, 1080]] as const) {
    it(`can go out as it is at ${width} by ${height}`, () => {
      for (const hasAlpha of [true, false]) {
        const { now } = made('product-ad', 'Free delivery on the first box', width, height, brisk(width, height, hasAlpha));
        // Only its sound is missing, and what a platform would have it in another shape for.
        expect(reviewSequence(now, 'seq', {}).filter((f) => !/^(silent|no-slot)/.test(f.id)).map((f) => `${f.title}: ${f.detail}`)).toEqual([]);
      }
    });
  }
});

it('promises nothing that the offer does not say', () => {
  expect(made('offer', 'Free shipping on the first pack until 31 January', 1080, 1920).texts).toEqual(['Free shipping on the first pack', 'Until 31 January']);
  expect(made('offer', 'Two for one', 1080, 1920).texts).toEqual(['Two for one']);
  expect(made('countdown-bar', '20% off, ends Friday', 1080, 1920).texts).toEqual(['Ends Friday']);
  for (const id of ['offer', 'countdown-bar']) expect(made(id, '', 1080, 1920).texts.every((text) => /^\[.+\]$/.test(text))).toBe(true);
});

it('keeps an offer of any length on its card', () => {
  for (const offer of ['20% off', 'Free shipping on the first pack until 31 January', 'A second pack of any flavour for half the price, and free shipping for both, for everybody who orders until 31 January']) {
    for (const [width, height] of [[1080, 1920], [1080, 1350], [1080, 1080], [1920, 1080]] as const) {
      const [card, ...words] = made('offer', offer, width, height).boxes;
      for (const box of words) expect(overlap(box, card!), `${offer} at ${width}x${height}`).toBeGreaterThan(0.999);
      if (words[1]) expect(overlap(words[0]!, words[1])).toBe(0);
    }
  }
});

for (const [width, height] of [[1080, 1920], [1920, 1080], [1080, 1080]] as const) {
  it(`puts every element together at ${width} by ${height}, in order from the lowest`, () => {
    for (const element of [...SHAPES, ...GRAPHICS, ...MARKS, ...stickerGroups({ style: 'inked', colors: 'brand' }).flatMap((group) => group.all), ...COMBINATIONS, ...SCENES, ...signOffs({ arrives: null, line: 'Made to last', sound: false }), LOGO]) {
      let now = project(width, height);
      const act: Act = <N extends CommandName>(name: N, input: CommandInput<N>) => {
        const result = runCommand(now, name, input);
        now = result.project;
        return result.output as CommandOutput<N>;
      };
      const ids = element.build(act, { at: 1, seconds: element.seconds }, now, ['one', 'two']);
      const { tracks } = now.sequences.seq!;
      const layer = (id: string) => tracks.findIndex((t) => t.clips.some((c) => c.id === id));
      const clips = tracks.flatMap((t) => t.clips);
      expect(clips.length, element.name).toBe(ids.length);
      expect(clips.every((c) => c.start >= 30 && c.start + c.duration <= 30 + element.seconds * 30 + 1), element.name).toBe(true);
      const together = ids.filter((id) => clips.find((c) => c.id === id)!.start === 30);
      expect(together.map(layer), element.name).toEqual(together.map(layer).toSorted((a, b) => a - b));
      // Nothing ready-made may do what the check warns of: words behind the buttons of the apps, on each other, too small or over the edge.
      expect(reviewSequence(now, 'seq', {}).filter((f) => /^(under-buttons|on-words|too-small|off-frame|cut-off|contrast):/.test(f.id)).map((f) => `${f.title}: ${f.detail}`), element.name).toEqual([]);
    }
  });
}
