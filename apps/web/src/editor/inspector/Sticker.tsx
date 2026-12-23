/** What only stickers have: another one in its place, and the colours of the brand. */
import { STICKERS, givenBy, isBranded, stickerColors, stickerOf, type Clip } from '@cutroom/core';
import { useMemo } from 'react';
import { run, useProject } from '../../state/project';
import { ChoiceRow, SelectRow, plain } from './fields';

export const areStickers = (clips: Clip[]): boolean => clips.every((c) => stickerOf(c.card?.template));

const OPTIONS = STICKERS.map((s) => ({ value: s.id, label: s.name, about: s.about }));
const nothing = () => {};
const same = <T,>([first, ...others]: T[]): T | null => (others.every((o) => o === first) ? first! : null);

export function StickerRows({ clips }: { clips: Clip[] }) {
  const brand = useProject((p) => p.brand);
  const ad = useProject((p) => p.ad);
  const given = useMemo(() => givenBy({ brand, ad }), [brand, ad]);
  const clipIds = clips.map((c) => c.id);
  const colors = clips.map(({ card }): 'own' | 'brand' | 'chosen' => {
    const sticker = stickerOf(card!.template)!;
    if (isBranded(card!, sticker, given)) return 'brand';
    return Object.entries(stickerColors(sticker, given)).every(([key, color]) => card!.fields[key] === color) ? 'own' : 'chosen';
  });
  return (
    <>
      <SelectRow
        label="Sticker" words="kind another change swap" options={OPTIONS}
        property={plain(same(clips.map((c) => stickerOf(c.card!.template)!.id)), (sticker: string) => void run('set_sticker', { clipIds, sticker }), nothing)}
      />
      <ChoiceRow
        label="Colours" words="brand own colors reset" title="All its colours at once. Each can be changed below" options={[{ value: 'own', label: 'Its own' }, { value: 'brand', label: 'Your brand' }]}
        property={plain<'own' | 'brand'>(same(colors.map((c) => (c === 'chosen' ? null : c))), (value) => void run('set_sticker', { clipIds, colors: value }), nothing)}
      />
    </>
  );
}
