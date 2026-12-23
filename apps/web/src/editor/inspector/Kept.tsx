/** Colours that the look leaves alone, such as that of a product. */
import { KEPT, MOST_KEPT, allClips, type Clip, type KeptColor } from '@cutroom/core';
import { Eye, EyeOff, Pipette, SquareStack, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { readLogoColors } from '../../brandkit/colors';
import { plural } from '../../lib/format';
import { toast } from '../../state/app';
import { getProject, getSequence, liveEdit, run, runEdits, useProject, type Edit } from '../../state/project';
import { getPlayer } from '../../state/transport';
import { pickColor, useView } from '../../state/view';
import { Button, ColorField, IconButton, Tip } from '../../ui';
import { Actions, Line, SliderRow, plain } from './fields';
import css from './graphs.module.css';
import { Part } from './section';

const write = (clips: readonly Clip[], keep: KeptColor[]): Edit[] => [{ name: 'set_color', input: { clipIds: clips.map((c) => c.id), keep } }];

export const resetKept = (clips: Clip[]) => runEdits('Keep no colours', write(clips, []));

/** The colours of the product, from its own pictures. They are read on this computer. */
function useProductColors(): string[] {
  const which = useProject((p) => p.ad.product.imageAssetIds.slice(0, 2).join());
  const [colors, setColors] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    const { assets } = getProject();
    // Without them one can still choose a colour by hand.
    void Promise.allSettled(which.split(',').flatMap((id) => assets[id] ?? []).map(readLogoColors))
      .then((read) => live && setColors([...new Set(read.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])))].slice(0, 8)));
    return () => void (live = false);
  }, [which]);
  return colors;
}

export function Kept({ clips }: { clips: Clip[] }) {
  const keep = clips[0]!.color.keep ?? [];
  const ids = clips.map((c) => c.id);
  const [shown, setShown] = useState(false);
  const picking = useView((s) => s.overlay === 'pick');
  const product = useProductColors();
  const brand = useProject((p) => p.brand.colors);
  const which = ids.join();
  useEffect(() => {
    getPlayer()?.setKept(new Set(shown && !picking ? ids : []));
    return () => getPlayer()?.setKept(new Set());
  }, [shown, picking, which]);

  const change = (i: number, fields: Partial<KeptColor>) => liveEdit(`kept ${i} ${Object.keys(fields).join()}`, write(clips, keep.map((k, j) => (j === i ? { ...k, ...fields } : k))));
  const bare = (i: number) => runEdits('Keep it as it was filmed', write(clips, keep.map(({ as: _as, ...k }, j) => (j === i || !_as ? k : { ...k, as: _as }))));
  const pick = (i = keep.length) => pickColor((hex) => {
    const color = hex.slice(0, 7);
    if (runEdits('Keep a colour', write(clips, i < keep.length ? keep.map((k, j) => (j === i ? { ...k, color } : k)) : [...keep, { color, ...KEPT }]))) setShown(true);
  }, ids);
  const everywhere = () => {
    const all = allClips(getSequence()).map(({ clip }) => clip).filter((c) => ['video', 'image', 'sequence'].includes(c.kind));
    if (run('set_color', { clipIds: all.map((c) => c.id), keep }, { group: `kept ${Date.now()}`, groupTitle: 'Keep the colours everywhere' })) toast(`${plural(all.length, 'clip')} now keep ${keep.length > 1 ? 'these colours' : 'this colour'}.`);
  };

  return (
    <>
      <Part words="product packaging brand colour protect true look leave alone"><p className={css.hint}>The look, saturation, wheels, curves and hues leave these colours alone. Light and white balance still count for them.</p></Part>
      {keep.map((kept, i) => (
        <div key={i} className={css.kept}>
          <Line label="Filmed as" words="kept picked colour">
            <Tip label="Pick another one from the picture"><button type="button" className={css.swatch} style={{ background: kept.color }} aria-label={`Kept colour ${kept.color}. Pick another one`} onClick={() => pick(i)} /></Tip>
            <code>{kept.color}</code>
            <IconButton size="sm" label="Keep this colour no longer" icon={<X size={13} />} onClick={() => runEdits('Keep a colour no longer', write(clips, keep.filter((_, j) => j !== i)))} />
          </Line>
          <SliderRow label="Range" words="similar tolerance much like it" title="How much that is like it stays as well" property={plain<number>(kept.range, (range) => change(i, { range }))} neutral={KEPT.range} min={0} max={1} scale={100} />
          <SliderRow label="Soft edge" words="softness feather" property={plain<number>(kept.softness, (softness) => change(i, { softness }))} neutral={KEPT.softness} min={0} max={1} scale={100} />
          <Line label="In truth" words="true packaging colour correct hex" title="Moves its tone to what the product really looks like. How light it is still comes from the scene.">
            {kept.as ? (
              <>
                <ColorField value={kept.as} onChange={(as) => change(i, { as: as.slice(0, 7) })} label="True colour" swatches={[...product, ...brand]} alpha={false} />
                <IconButton size="sm" label="Leave it as it was filmed" icon={<X size={13} />} onClick={() => bare(i)} />
              </>
            ) : (
              <span className={css.truths}>
                {product.map((hex) => <Tip key={hex} label={`From the product's pictures: ${hex}`}><button type="button" className={css.swatch} style={{ background: hex }} aria-label={`It is ${hex} in truth`} onClick={() => change(i, { as: hex })} /></Tip>)}
                <Button size="sm" onClick={() => change(i, { as: kept.color })}>{product.length ? 'Another' : 'Set its true colour'}</Button>
              </span>
            )}
          </Line>
        </div>
      ))}
      <Part words="keep pick colour show matte everywhere all clips">
        <Actions>
          <Button size="sm" icon={<Pipette size={13} />} disabled={keep.length >= MOST_KEPT} title={keep.length >= MOST_KEPT ? `${MOST_KEPT} colours at most. More would leave little for the look to change.` : undefined} onClick={() => pick()}>{keep.length ? 'Keep one more' : 'Pick it in the picture'}</Button>
          {keep.length > 0 && <Button size="sm" icon={shown ? <EyeOff size={13} /> : <Eye size={13} />} title="In the preview only: everything that does not stay turns grey" onClick={() => setShown(!shown)}>{shown ? 'Stop showing' : 'Show what stays'}</Button>}
          {keep.length > 0 && <Tip label="Gives them to every video and picture on this timeline"><Button size="sm" icon={<SquareStack size={13} />} onClick={everywhere}>On all clips</Button></Tip>}
        </Actions>
      </Part>
    </>
  );
}
