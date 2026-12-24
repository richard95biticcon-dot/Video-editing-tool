import { makeAsset, makeProject, makeSequence, overlap, roughBox, runCommand, type CommandInput, type CommandName, type CommandOutput, type Project } from '@cutroom/core';
import { expect, it } from 'vitest';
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
function made(id: string, offer: string, width: number, height: number, from = project(width, height)) {
  let now: Project = { ...from, ad: { ...from.ad, product: { ...from.ad.product, offer, price: '$3.49' } } };
  const act: Act = <N extends CommandName>(name: N, input: CommandInput<N>) => {
    const result = runCommand(now, name, input);
    now = result.project;
    return result.output as CommandOutput<N>;
  };
  const ids = COMBINATIONS.find((e) => e.id === id)!.build(act, { at: 0, seconds: 3 }, now, []);
  const seq = now.sequences.seq!;
  const clips = ids.map((one) => seq.tracks.flatMap((t) => t.clips).find((c) => c.id === one)!);
  return { clips, texts: clips.flatMap((c) => c.text?.text ?? []), boxes: clips.map((c) => roughBox(now, seq, c)!) };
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
