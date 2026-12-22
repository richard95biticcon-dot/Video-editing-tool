import { makeAsset, makeProject, makeSequence, runCommand, type CommandInput, type CommandName, type CommandOutput, type Project } from '@cutroom/core';
import { expect, it } from 'vitest';
import { COMBINATIONS, LOGO, SHAPES, type Act } from './build';

const project = (width: number, height: number): Project => {
  const plain = makeProject('Test', 'edit', {
    assets: { one: makeAsset({ id: 'one', kind: 'image', name: 'one', width: 1920, height: 1080 }), two: makeAsset({ id: 'two', kind: 'image', name: 'two', width: 800, height: 1400 }) },
    sequences: { seq: makeSequence({ id: 'seq', width, height, fps: 30 }) }, activeSequenceId: 'seq',
  });
  return { ...plain, brand: { ...plain.brand, logoAssetId: 'two' } };
};

for (const [width, height] of [[1080, 1920], [1920, 1080], [1080, 1080]] as const) {
  it(`puts every element together at ${width} by ${height}, in order from the lowest`, () => {
    for (const element of [...SHAPES, ...COMBINATIONS, LOGO]) {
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
    }
  });
}

it('leaves exactly half of the frame of each picture in a before and after', () => {
  let now = project(1080, 1920);
  const act: Act = <N extends CommandName>(name: N, input: CommandInput<N>) => {
    const result = runCommand(now, name, input);
    now = result.project;
    return result.output as CommandOutput<N>;
  };
  COMBINATIONS.find((c) => c.id === 'before-after')!.build(act, { at: 0, seconds: 3 }, now, ['one', 'two']);
  const pictures = now.sequences.seq!.tracks.flatMap((t) => t.clips).filter((c) => c.kind === 'image');
  const shown = pictures.map(({ crop, assetId }) => {
    const asset = now.assets[assetId!]!;
    return asset.height * Math.max(1080 / asset.width, 1920 / asset.height) * (1 - crop.top - crop.bottom);
  });
  expect(shown.map(Math.round)).toEqual([960, 960]);
});
