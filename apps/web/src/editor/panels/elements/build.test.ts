import { makeAsset, makeProject, makeSequence, runCommand, type CommandInput, type CommandName, type CommandOutput, type Project } from '@cutroom/core';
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

for (const [width, height] of [[1080, 1920], [1920, 1080], [1080, 1080]] as const) {
  it(`puts every element together at ${width} by ${height}, in order from the lowest`, () => {
    for (const element of [...SHAPES, ...GRAPHICS, ...MARKS, ...stickerGroups({ style: 'inked', colors: 'brand' }).flatMap((group) => group.all), ...COMBINATIONS, ...SCENES, ...signOffs({ line: 'Made to last', sound: false }), LOGO]) {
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
