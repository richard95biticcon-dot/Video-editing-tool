/** Several shots in one frame: how they share it, what is seen of each, and who is heard. */
import { canShare, partName, SPLIT_CORNERS, type Aim, type Clip, type Split, type SplitCorner, type SplitLayout, type SplitLook } from '@cutroom/core';
import { ArrowDownLeft, ArrowDownRight, ArrowUp, ArrowUpLeft, ArrowUpRight, Columns2, Grid2x2, PictureInPicture2, Rows2, Volume2, VolumeX, X } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { getProject, run, select, useProject, useSequence } from '../../state/project';
import { Button, IconButton } from '../../ui';
import { hideCamera } from '../cameras/actions';
import { pickedWith } from '../pairs';
import { CLOSEST, tileOf, type Tile } from '../preview/tiles';
import { areCameras, arrange, arrangeLive, heardThrough, layoutsFor, moveForward, recorderBeside, SECTION, splitWith } from '../splitScreen';
import { Actions, ChoiceRow, ColorRow, PairRow, plain, SliderRow, ToggleRow } from './fields';
import css from './inspector.module.css';
import { Part, Section } from './section';

const ICONS: Record<SplitLayout, ReactNode> = { stack: <Rows2 size={14} />, columns: <Columns2 size={14} />, grid: <Grid2x2 size={14} />, corner: <PictureInPicture2 size={14} /> };
const CORNERS: Record<SplitCorner, [ReactNode, string]> = {
  'top-left': [<ArrowUpLeft size={14} />, 'Top left'], 'top-right': [<ArrowUpRight size={14} />, 'Top right'], 'bottom-left': [<ArrowDownLeft size={14} />, 'Bottom left'], 'bottom-right': [<ArrowDownRight size={14} />, 'Bottom right'],
};
const SHAPES: { value: SplitLook['shape']; label: string }[] = [{ value: 'own', label: 'As filmed' }, { value: 'square', label: 'Square' }, { value: 'circle', label: 'Circle' }];
const WORDS = 'split screen collage side by side two videos at once picture in picture pip duet reaction versus grid stack above each other';
/** From here on nothing of it is cut off. */
const WHOLE = 0.999;

const upper = (name: string): string => name[0]!.toUpperCase() + name.slice(1);

export function SplitScreenSection({ clips }: { clips: Clip[] }) {
  const seq = useSequence((s) => s);
  const assets = useProject((p) => p.assets);
  const ids = clips.map((c) => c.id);
  const split = useMemo(() => splitWith(ids), [seq, assets, ids.join()]);
  if (!split && (clips.length < 2 || !clips.every(canShare))) return null;
  const look = split?.look ?? null;
  const count = split?.parts.length ?? clips.length;
  return (
    <Section id={SECTION} title="Split screen" words={WORDS} about="Shows two to four shots at once" open={!!split} summary={split ? (look ? layoutsFor(count).find((l) => l.value === look.layout)?.label : 'Placed by hand') : undefined}>
      {!split && <Part words={WORDS}><p className={css.note}>Shows these {count} shots at once. Those that follow each other are brought to the same moment. Cameras of one event are both seen for all of it.</p></Part>}
      <ChoiceRow label="Layout" words={WORDS} property={plain<SplitLayout>(look?.layout ?? null, (layout) => arrange(ids, { layout }))} options={layoutsFor(count).map(({ value, label }) => ({ value, label: ICONS[value], title: label }))} />
      {split && !look && <Part words="by hand"><p className={css.note}>Somebody has put them where they are by hand. A layout lines them up again.</p></Part>}
      {look && <Look look={look} count={count} clipId={ids[0]!} first={upper(partName(look, count, 0, seq))} />}
      {split && <Parts split={split} chosen={ids} />}
    </Section>
  );
}

function Look({ look, count, clipId, first }: { look: SplitLook; count: number; clipId: string; first: string }) {
  const small = look.layout === 'corner';
  const live = (wanted: Parameters<typeof arrangeLive>[1]) => arrangeLive(clipId, wanted);
  return (
    <>
      <SliderRow label={small ? 'Size' : `${first} gets`} words="share size larger smaller" min={0.15} max={0.85} step={0.01} scale={100} digits={0} unit="%" neutral={small ? 0.42 : look.layout === 'grid' ? 0.5 : 1 / count} property={plain(look.share, (share) => live({ share }))} />
      {small && <ChoiceRow label="Corner" words="place side" property={plain<SplitCorner>(look.corner, (corner) => arrange([clipId], { corner }))} options={SPLIT_CORNERS.map((value) => ({ value, label: CORNERS[value][0], title: CORNERS[value][1] }))} />}
      {small && <ChoiceRow label="Shape" words="circle round square bubble" property={plain<SplitLook['shape']>(look.shape, (shape) => arrange([clipId], { shape }))} options={SHAPES} />}
      <SliderRow label={small ? 'Border' : 'Line'} words="line gap border between width" min={0} max={80} step={1} digits={0} unit="px" neutral={0} property={plain(look.line, (line) => live({ line }))} />
      {look.line > 0 && <ColorRow label={small ? 'Border colour' : 'Line colour'} property={plain(look.color, (color) => live({ color }))} />}
      {look.line > 0 && !small && <ToggleRow label="Outer edge" words="frame border outside" title="The line runs along the edges of the video as well" property={plain<boolean>(look.around, (around) => arrange([clipId], { around }))} />}
      {!(small && look.shape === 'circle') && <SliderRow label="Round corners" words="radius" min={0} max={300} step={1} digits={0} unit="px" neutral={small ? 24 : 0} property={plain(look.round, (round) => live({ round }))} />}
    </>
  );
}

/** What is seen of one of them in its part. */
function Seen({ tile: { clip, aim, piece, small } }: { tile: Tile }) {
  const show = (wanted: Partial<Aim>) => arrangeLive(clip.id, { focus: [{ clipId: clip.id, ...aim, ...wanted }] });
  const along = (label: string, prefix: string, size: number, value: number, set: (v: number) => void) => ({ label, prefix, unit: '%', scale: 100, digits: 0, min: size / 2, max: 1 - size / 2, property: plain(value, set) });
  return (
    <>
      <SliderRow label="Closer" words="zoom crop closer" min={1} max={CLOSEST} step={0.01} digits={2} unit="×" neutral={1} property={plain(aim.zoom, (zoom) => show({ zoom }))} />
      {(piece.width < WHOLE || piece.height < WHOLE) && (
        <PairRow label="Around" words="place spot focus drag move what is seen middle centre" title="The spot of its picture that lies in the middle of its part" items={[along('From the left', 'X', piece.width, aim.x, (x) => show({ x })), along('From the top', 'Y', piece.height, aim.y, (y) => show({ y }))]} />
      )}
      <Part words="drag move what is seen"><p className={css.note}>{small ? 'Drag it in the preview to put it somewhere else.' : 'Or drag the picture in the preview to choose what is seen of it.'}</p></Part>
    </>
  );
}

/** Who is where, and is heard. A click selects that shot. */
function Parts({ split, chosen }: { split: Split; chosen: string[] }) {
  const { look, parts } = split;
  const seq = useSequence((s) => s);
  const own = chosen.length === 1 ? parts.find((p) => p.clip.id === chosen[0]) : undefined;
  // The large one behind small ones fills the frame, and is moved in it like any other shot.
  const tile = own ? tileOf(getProject(), seq, own.clip) : null;
  const [cameras, recorder] = [areCameras(split), recorderBeside(split)];
  const pick = (clip: Clip) => {
    const { ids, apart } = pickedWith(getProject(), clip);
    select(ids, 'replace', apart);
  };
  return (
    <>
      {tile && <Seen tile={tile} />}
      <Part words="parts order who is heard sound mute swap" className={css.list}>
        {parts.map(({ clip }, i) => {
          const sounds = recorder.length ? [] : heardThrough(clip);
          const heard = sounds.some((s) => !s.audio.muted);
          // Two cameras heard the same talk. Both at once would echo.
          const listen = () => (cameras && !heard ? arrange([clip.id], { heard: [clip.id] }) : run('set_audio', { clipIds: sounds.map((s) => s.id), muted: heard }));
          const name = look ? upper(partName(look, parts.length, i, seq)) : `${i + 1}`;
          return (
            <div key={clip.id} data-on={chosen.includes(clip.id) || undefined}>
              <button type="button" title={`Select "${clip.name}"`} onClick={() => pick(clip)}><small>{name}</small><span>{clip.name}</span></button>
              {sounds.length > 0 && <IconButton size="sm" label={heard ? 'It is heard. Click to silence it' : 'It is silent. Click to hear it'} icon={heard ? <Volume2 size={13} /> : <VolumeX size={13} />} on={heard} onClick={listen} />}
              {i > 0 && <IconButton size="sm" label={look?.layout === 'corner' && i === 1 ? 'Make it the large one' : 'Change places with the one before it'} icon={<ArrowUp size={13} />} onClick={() => moveForward(split, i)} />}
              {cameras && <IconButton size="sm" label="Take it out of the frame" icon={<X size={13} />} onClick={() => hideCamera(clip.assetId!, [clip.id])} />}
            </div>
          );
        })}
      </Part>
      {recorder[0] && <Part words="sound heard recorder microphone"><p className={css.note}>{recorder[0].audio.muted ? `"${recorder[0].name}" belongs to all of them, and is silent.` : `"${recorder[0].name}" is heard for all of them.`}</p></Part>}
      <Part words="take apart one after the other over each other undo off">
        <Actions>
          {!cameras && <Button size="sm" variant="ghost" title="Every shot fills the frame again, and they follow each other" onClick={() => arrange(chosen, { layout: 'row' })}>One after the other</Button>}
          <Button size="sm" variant="ghost" title="Every shot fills the frame again, and they lie over each other" onClick={() => arrange(chosen, { layout: 'over' })}>Over each other</Button>
        </Actions>
      </Part>
    </>
  );
}
