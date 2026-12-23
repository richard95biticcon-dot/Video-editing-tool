/** What is shown of a clip: a shape, an outline drawn by hand, or only what lies inside the layer above it. */
import { isFollowed, pointsOnClip, type Clip } from '@cutroom/core';
import { Circle, Crosshair, ImagePlus, PenTool, RectangleHorizontal, Square, SquareDashedMousePointer } from 'lucide-react';
import type { ReactNode } from 'react';
import { BOTH, follow, insideMask } from '../../ai/seeing';
import { getProject, getSequence, run, runEdits, useSequence } from '../../state/project';
import { setView, useView } from '../../state/view';
import { Button, IconButton } from '../../ui';
import { fillWith, letGo, throughOf } from '../inside';
import { maskNow, outlineEdits, startDrawing, useDrawing } from '../preview/drawing';
import { useCorrections } from '../preview/mark';
import { localFrame, useProperty } from '../properties';
import { restingBox } from './clips';
import { Actions, ChoiceRow, PairRow, SelectRow, SliderRow, ToggleRow, plain, resettable, type PairItem } from './fields';
import { CorrectionsRow, Looking, markAgain, tell } from './following';
import making from './making.module.css';
import { Group, Part } from './section';
import { useWork } from './work';

const percent = { scale: 100, unit: '%' };
const still = () => {};

/** Switches the handles on the picture between moving, cropping and masking. On a surface the picture is not where these handles would be. */
export function OnPicture({ clip, mode, label, icon }: { clip: Clip; mode: 'crop' | 'mask'; label: string; icon: ReactNode }) {
  const overlay = useView((s) => s.overlay);
  const on = overlay === mode;
  return clip.surface ? null : <IconButton size="sm" label={on ? 'Done' : label} icon={icon} on={on} onClick={() => setView({ overlay: on ? 'transform' : mode })} />;
}

// ---------------------------------------------------------------------------------------------------------------------
// Shapes

export const MASK = ['shape', 'x', 'y', 'width', 'height', 'rotation', 'feather', 'radius', 'invert'].map((key) => `mask.${key}`);
export const MASK_NAMES = { rect: 'Box mask', ellipse: 'Oval mask', linear: 'Straight mask', path: 'Drawn mask' };

const SHAPES = [
  { value: 'none' as const, label: 'None' }, { value: 'rect' as const, label: <Square size={13} />, title: 'Box' }, { value: 'ellipse' as const, label: <Circle size={13} />, title: 'Oval' },
  { value: 'linear' as const, label: <RectangleHorizontal size={13} />, title: 'Straight edge' }, { value: 'path' as const, label: <PenTool size={13} />, title: 'Drawn by hand' },
];
type Shape = (typeof SHAPES)[number]['value'];

export function MaskGroup({ clips }: { clips: Clip[] }) {
  return (
    <Group id="cutout.mask" title="Mask" open words="shape cut out window pen draw path outline roto" {...resettable('Mask', clips, MASK)}>
      <MaskRows clips={clips} />
    </Group>
  );
}

function MaskRows({ clips }: { clips: Clip[] }) {
  const shape = useProperty<Shape>(clips, 'mask.shape');
  const overlay = useView((s) => s.overlay);
  const drawnOn = useDrawing((s) => s.clipId);
  const one = clips.length === 1 ? clips[0]! : undefined;
  const drawn = clips.every((c) => c.mask.path);
  if (one && overlay === 'draw' && drawnOn === one.id) {
    return (
      <Part className={making.form}>
        <p className={making.about}>Draw on the picture, around what should stay. Every point can be moved afterwards.</p>
        <Button size="sm" onClick={() => setView({ overlay: 'transform' })}>Cancel</Button>
      </Part>
    );
  }
  const pair = (a: string, b: string, names: [string, string], max: number): [PairItem, PairItem] => [
    { path: `mask.${a}`, prefix: names[0], label: `Mask ${a}`, min: a === 'x' ? -1 : 0, max, ...percent }, { path: `mask.${b}`, prefix: names[1], label: `Mask ${b}`, min: b === 'y' ? -1 : 0, max, ...percent },
  ];
  return (
    <>
      <ChoiceRow
        label="Shape" words="mask pen draw" options={one || drawn ? SHAPES : SHAPES.filter((s) => s.value !== 'path')}
        property={{ ...shape, set: (value) => (value === 'path' && one && !drawn ? startDrawing(one.id) : shape.set(value)) }}
      />
      {shape.value !== 'none' && (
        <>
          <PairRow clips={clips} label="Centre" words="mask position" items={pair('x', 'y', ['X', 'Y'], 2)}>
            {one && <OnPicture clip={one} mode="mask" label="Shape it on the picture" icon={<SquareDashedMousePointer size={13} />} />}
          </PairRow>
          {shape.value !== 'linear' && <PairRow clips={clips} label="Size" words="mask width height" items={pair('width', 'height', ['W', 'H'], 3)} />}
          <SliderRow clips={clips} path="mask.rotation" label="Rotation" words="mask" min={-180} max={180} limits={[-360, 360]} step={0.1} digits={1} unit="°" />
          <SliderRow clips={clips} path="mask.feather" label="Feather" words="mask soft edge" min={0} max={1} {...percent} />
          {shape.value === 'rect' && <SliderRow clips={clips} path="mask.radius" label="Corners" words="mask round" min={0} max={1} {...percent} />}
          {one && shape.value === 'path' && <PointsRow clip={one} />}
          <ToggleRow clips={clips} path="mask.invert" label="Invert" words="mask outside" title="Shows what is outside of the shape instead" />
          {one && <MaskButtons clip={one} />}
        </>
      )}
    </>
  );
}

const KINDS = [{ value: 'round' as const, label: 'Round' }, { value: 'corner' as const, label: 'Corners' }];

function PointsRow({ clip }: { clip: Clip }) {
  const { path = [] } = clip.mask;
  const round = path.filter((p) => p.round).length;
  const change = (kind: 'round' | 'corner') => {
    const { width, height } = restingBox(getProject(), getSequence(), clip) ?? getSequence();
    const points = pointsOnClip(path, maskNow(clip), { width: Math.abs(width), height: Math.abs(height) });
    runEdits(kind === 'round' ? 'Make the outline round' : 'Give the outline corners', outlineEdits(clip.id, points.map(({ x, y }) => ({ x, y, ...(kind === 'round' ? { round: true } : {}) }))));
  };
  return <ChoiceRow label="Points" words="smooth curve corner bezier" options={KINDS} property={plain<'round' | 'corner'>(round === path.length ? 'round' : round ? null : 'corner', change, still)} />;
}

/** Draws the outline anew, or lets the mask go along with what is in it. */
function MaskButtons({ clip }: { clip: Clip }) {
  const [busy, start] = useWork(`follow ${clip.id}`);
  const { shape } = clip.mask;
  const film = clip.kind === 'video' && !!clip.assetId;
  const follows = isFollowed(clip.keyframes['mask.x'] ?? clip.keyframes['mask.y']);
  if (busy) return <Looking assetIds={[clip.assetId]} />;
  // A straight edge has nothing in it, and on a surface nothing can be drawn.
  if (shape === 'none' || shape === 'linear' || clip.surface || !(film || shape === 'path')) return null;
  // What was found before the playhead stays, so that a mask can be put right where it slipped.
  const go = () => start(async () => {
    const done = await follow(insideMask(clip.id, clip.start + localFrame(clip)), { for: 'mask', shape, grow: 1, goOn: follows }, follows ? { back: false, on: true } : BOTH);
    if (done) tell('The mask goes along', done, markAgain(done, () => { useCorrections.setState({ onwards: true }); setView({ overlay: 'mask' }); }, 'Put it right there'));
  });
  return (
    <>
      {follows && <CorrectionsRow />}
      <Part words="track follow draw again">
        <Actions>
          {film && (
            <Button size="sm" icon={<Crosshair size={13} />} title={follows ? 'Put the mask right where it slipped, then follow on from there' : 'Finds what is inside the mask in every other frame. Free, on this computer'} onClick={go}>
              {follows ? 'Follow on from here' : 'Follow what is in it'}
            </Button>
          )}
          {shape === 'path' && <Button size="sm" icon={<PenTool size={13} />} onClick={() => startDrawing(clip.id)}>Draw it again</Button>}
        </Actions>
      </Part>
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// The layer above as a window

const SHOWN = [
  { value: 'off' as const, label: 'Everywhere' },
  { value: 'shape' as const, label: 'Inside the layer above', about: 'A video in letters, a face in a star.' },
  { value: 'around' as const, label: 'Around the layer above', about: 'That layer is punched out of it.' },
  { value: 'bright' as const, label: 'Where that layer is bright', about: 'For ink, smoke and brushes on black.' },
  { value: 'dark' as const, label: 'Where that layer is dark', about: 'For the same on white.' },
];
type By = (typeof SHOWN)[number]['value'];

const names = (clips: readonly Clip[]): string => (clips.length > 2 ? `"${clips[0]!.name}" and ${clips.length - 1} more` : clips.map((c) => `"${c.name}"`).join(' and '));

export function InsideGroup({ clips }: { clips: Clip[] }) {
  const seq = useSequence((s) => s);
  const { windows, shown, meant, hollow } = throughOf(seq, clips.map((c) => c.id));
  const by = meant[0]?.inside ?? 'off';
  const same = meant.every((c) => (c.inside ?? 'off') === by);
  // What fills a title goes along with it, so there is nothing to say about the other one when both are selected.
  const through = shown.filter((c) => !meant.includes(c));
  return (
    <Group id="cutout.inside" title="Inside the layer above" words="track matte clipping mask luma alpha letters text knockout punch out window" summary={by !== 'off' ? 'On' : through.length ? 'Is a window' : undefined}>
      <SelectRow label="Shows" words="matte inside around" options={SHOWN} property={plain<By>(same ? by : null, (value) => run('show_inside', { clipIds: meant.map((c) => c.id), by: value }), still)} />
      <Part className={making.form}>
        {windows.length > 0 ? <p className={making.about}>{names(meant)} {meant.length > 1 ? 'are' : 'is'} seen through {names(windows)}, which only counts as a shape now.</p>
          : by !== 'off' && <p className={making.why}>Nothing lies on the track above at that time, so all of it shows. Put a title, a shape or a picture there.</p>}
        {through.length > 0 && <p className={making.about}>{names(through)} {through.length > 1 ? 'show' : 'shows'} through this layer, which only counts as a shape now.</p>}
        {(hollow ?? through[0]) && (
          <Actions>
            {hollow && <Button size="sm" icon={<ImagePlus size={13} />} onClick={() => void fillWith(hollow)}>{shown.length ? 'Put something else in it' : 'Put a picture or video in it'}</Button>}
            {through.length > 0 && <Button size="sm" onClick={() => letGo(through)}>Show it as itself</Button>}
          </Actions>
        )}
      </Part>
    </Group>
  );
}
