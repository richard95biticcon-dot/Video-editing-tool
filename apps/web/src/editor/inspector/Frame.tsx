/** Where a clip sits in the frame, how it is cut and edged, and what is behind it. */
import { areaFor, type Clip } from '@cutroom/core';
import { CaretsToAxisDashedHorizontal, CaretsToAxisDashedVertical, Crop, Pipette, RotateCw } from 'lucide-react';
import { getProject, getSequence, run, runEdits, useSequence, type Edit } from '../../state/project';
import { pickColor } from '../../state/view';
import { Button, IconButton, Tip } from '../../ui';
import { propertyEdits, setProperty, useProperty, valueNow } from '../properties';
import { groundFor, isMedia, restingBox } from './clips';
import { WiderDoor } from './doors';
import { Actions, ChoiceRow, ColorRow, PairRow, SelectRow, SliderRow, ToggleRow, resettable, useSource, type Bind, type PairItem } from './fields';
import css from './inspector.module.css';
import { InsideGroup, MASK, MASK_NAMES, MaskGroup, OnPicture } from './Mask';
import { placeOffset } from './maths';
import { Group, Part, Section } from './section';

const percent = { scale: 100, unit: '%' };

const BLENDS = ['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion', 'add', 'subtract', 'hue', 'saturation', 'color', 'luminosity'] as const;
const BLEND_OPTIONS = BLENDS.map((value) => ({ value, label: value.replace('color', 'colour').replace('-', ' ').replace(/^./, (c) => c.toUpperCase()) }));

const FITS = [
  { value: 'cover' as const, label: 'Fill the frame', about: 'Cuts off what does not fit.' },
  { value: 'contain' as const, label: 'Show all of it', about: 'Leaves room beside it.' },
  { value: 'stretch' as const, label: 'Stretch', about: 'Fills the frame by distorting.' },
  { value: 'none' as const, label: 'Original size', about: 'One pixel of the file is one pixel of the video.' },
];

// ---------------------------------------------------------------------------------------------------------------------
// Quick places

const PLACES = [
  ['Top left', -1, -1], ['Top', 0, -1], ['Top right', 1, -1], ['Left', -1, 0], ['Centre', 0, 0], ['Right', 1, 0], ['Bottom left', -1, 1], ['Bottom', 0, 1], ['Bottom right', 1, 1],
] as const;

function moveTo(clips: Clip[], title: string, column: -1 | 0 | 1, row: -1 | 0 | 1): void {
  const project = getProject();
  const seq = getSequence();
  const area = areaFor(project, seq);
  runEdits(`Move to the ${title.toLowerCase()}`, clips.flatMap((clip): Edit[] => {
    const box = restingBox(project, seq, clip);
    if (!box) return [];
    const by = placeOffset(box, groundFor(seq, clip), clip.surface ? null : area, column, row);
    return [...propertyEdits([clip.id], 'transform.x', Number(valueNow(clip, 'transform.x')) + by.x), ...propertyEdits([clip.id], 'transform.y', Number(valueNow(clip, 'transform.y')) + by.y)];
  }));
}

function fitTo(clips: Clip[], fit: 'cover' | 'contain'): void {
  const ids = clips.map((c) => c.id);
  runEdits(fit === 'cover' ? 'Fill the frame' : 'Fit into the frame', [
    setProperty(ids, 'fit', fit), ...(['x', 'y', 'scale', 'scaleX', 'scaleY'] as const).flatMap((key) => propertyEdits(ids, `transform.${key}`, key === 'x' || key === 'y' ? 0 : 1)),
  ]);
}

const turned = (degrees: number): number => ((((degrees + 90 + 180) % 360) + 360) % 360) - 180;

function QuickPlace({ clips }: { clips: Clip[] }) {
  const ids = clips.map((c) => c.id);
  const media = clips.every(isMedia);
  const flip = (axis: 'flipX' | 'flipY') => runEdits('Flip', [setProperty(ids, `transform.${axis}`, !clips[0]!.transform[axis])]);
  return (
    <Part words="quick place align centre corner fill fit blur background whole flip mirror rotate turn" className={css.quick}>
      <div className={css.places} role="group" aria-label="Move to">
        {PLACES.map(([name, column, row]) => (
          <Tip key={name} label={name}><button type="button" aria-label={name} onClick={() => moveTo(clips, name, column, row)}><i /></button></Tip>
        ))}
      </div>
      <Actions>
        {media && <Button size="sm" title="Fills the frame and cuts off what does not fit" onClick={() => fitTo(clips, 'cover')}>Fill</Button>}
        {media && <Button size="sm" title="Shows all of it, as large as it goes" onClick={() => fitTo(clips, 'contain')}>Fit</Button>}
        {clips.every((c) => (c.kind === 'video' || c.kind === 'image') && c.assetId) && <Button size="sm" title="Shows all of it, and a blurred copy of it fills the rest of the frame" onClick={() => run('show_whole', { clipIds: ids })}>On blur</Button>}
        <IconButton size="sm" variant="secondary" label="Flip sideways" icon={<CaretsToAxisDashedVertical size={13} />} on={clips.every((c) => c.transform.flipX)} onClick={() => flip('flipX')} />
        <IconButton size="sm" variant="secondary" label="Flip upside down" icon={<CaretsToAxisDashedHorizontal size={13} />} on={clips.every((c) => c.transform.flipY)} onClick={() => flip('flipY')} />
        <IconButton size="sm" variant="secondary" label="Turn by 90°" icon={<RotateCw size={13} />} onClick={() => runEdits('Turn', clips.flatMap((c) => propertyEdits([c.id], 'transform.rotation', turned(Number(valueNow(c, 'transform.rotation'))))))} />
      </Actions>
    </Part>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Position and size

const POSITION = ['x', 'y', 'scale', 'scaleX', 'scaleY', 'rotation', 'anchorX', 'anchorY', 'flipX', 'flipY'].map((key) => `transform.${key}`);
const STRETCH = ['transform.scaleX', 'transform.scaleY', 'transform.anchorX', 'transform.anchorY'];
const CROP = ['crop.left', 'crop.right', 'crop.top', 'crop.bottom'];
const EDGES = ['radius', 'stroke.color', 'stroke.width', 'shadow.enabled', 'shadow.color', 'shadow.blur', 'shadow.x', 'shadow.y'];

export function FrameSection({ clips, open }: { clips: Clip[]; open?: boolean }) {
  const { width, height } = useSequence((s) => s);
  const media = clips.every(isMedia);
  const drawn = clips.some((c) => c.kind === 'text' || c.kind === 'caption');
  const paths = [...POSITION, 'opacity', 'blend', ...(media ? ['fit'] : [])];
  const layer = clips.every((c) => c.kind === 'adjustment');
  // A surface has no size in pixels.
  const lies = clips.some((c) => c.surface);
  const along = (length: number) => (lies ? { step: 0.001, digits: 1, ...percent } : { step: 1 / length, scale: length, unit: 'px' });
  return (
    <Section id="frame" title="Position and size" words="transform place layout" open={open} summary={<ScaleNow clips={clips} />} {...resettable('Position and size', clips, [...paths, ...CROP, ...(drawn ? [] : EDGES)])}>
      {lies && <Part><p className={css.note}>It lies on a surface, and its place and size count inside of that. The corners are under Follow and steady.</p></Part>}
      {clips.every((c) => c.kind !== 'caption') && <QuickPlace clips={clips} />}
      <PairRow
        clips={clips} label="Position" words="x y move" title={`Distance from the middle of the ${lies ? 'surface' : 'frame'}`}
        items={[{ path: 'transform.x', prefix: 'X', label: 'Position X', min: -2, max: 2, ...along(width) }, { path: 'transform.y', prefix: 'Y', label: 'Position Y', min: -2, max: 2, ...along(height) }]}
      />
      <SliderRow clips={clips} path="transform.scale" label="Scale" words="size zoom" min={0} max={2} limits={[0, 20]} {...percent} />
      <SliderRow clips={clips} path="transform.rotation" label="Rotation" words="turn angle" min={-180} max={180} limits={[-3600, 3600]} step={0.1} digits={1} unit="°" />
      <SliderRow clips={clips} path="opacity" label={layer ? 'Strength' : 'Opacity'} words="opacity transparency" min={0} max={1} {...percent} />
      <SelectRow clips={clips} path="blend" label="Blend mode" words="mix multiply screen" options={BLEND_OPTIONS} />
      {media && <SelectRow clips={clips} path="fit" label="Fit" words="cover contain stretch" options={FITS} />}
      <StretchGroup clips={clips} />
      {!drawn && !layer && <CropGroup clips={clips} />}
      {!drawn && !layer && <EdgesGroup clips={clips} />}
    </Section>
  );
}

function ScaleNow({ clips }: { clips: Clip[] }) {
  const { value } = useProperty(clips, 'transform.scale');
  return value === null || value === 1 ? null : `${Math.round(value * 100)}%`;
}

function StretchGroup({ clips }: { clips: Clip[] }) {
  return (
    <Group id="frame.stretch" title="Stretch and anchor" words="scale width height separate squeeze pivot" {...resettable('Stretch and anchor', clips, STRETCH)}>
      <PairRow
        clips={clips} label="Stretch" words="scale width height" title="Width and height apart from each other"
        items={[{ path: 'transform.scaleX', prefix: 'W', label: 'Width', min: 0, max: 10, ...percent }, { path: 'transform.scaleY', prefix: 'H', label: 'Height', min: 0, max: 10, ...percent }]}
      />
      <PairRow
        clips={clips} label="Anchor" words="pivot centre" title="The point it turns and grows around"
        items={[{ path: 'transform.anchorX', prefix: 'X', label: 'Anchor X', min: 0, max: 1, ...percent }, { path: 'transform.anchorY', prefix: 'Y', label: 'Anchor Y', min: 0, max: 1, ...percent }]}
      />
    </Group>
  );
}

const side = (path: string, prefix: string, label: string): PairItem => ({ path, prefix, label, min: 0, max: 0.99, ...percent });

function CropGroup({ clips }: { clips: Clip[] }) {
  return (
    <Group id="frame.crop" title="Crop" words="trim edges cut" {...resettable('Crop', clips, CROP)} aside={clips.length === 1 && <OnPicture clip={clips[0]!} mode="crop" label="Crop on the picture" icon={<Crop size={13} />} />}>
      <PairRow clips={clips} label="Sides" items={[side('crop.left', 'L', 'Crop left'), side('crop.right', 'R', 'Crop right')]} />
      <PairRow clips={clips} label="Top, bottom" items={[side('crop.top', 'T', 'Crop top'), side('crop.bottom', 'B', 'Crop bottom')]} />
    </Group>
  );
}

function EdgesGroup({ clips }: { clips: Clip[] }) {
  const shapes = clips.every((c) => c.kind === 'shape' || c.kind === 'card');
  const line = clips.some((c) => c.stroke.width > 0);
  return (
    <Group id="frame.edges" title={shapes ? 'Shadow' : 'Corners, border, shadow'} words="round radius outline stroke frame drop" {...resettable('Edges', clips, EDGES)}>
      {!shapes && <SliderRow clips={clips} path="radius" label="Corners" words="round radius" min={0} max={200} limits={[0, 540]} step={1} unit="px" />}
      {!shapes && <SliderRow clips={clips} path="stroke.width" label="Border" words="outline stroke width" min={0} max={40} limits={[0, 80]} step={1} unit="px" />}
      {!shapes && line && <ColorRow clips={clips} path="stroke.color" label="Border colour" words="outline stroke" />}
      <ShadowRows bind={(key) => ({ clips, path: `shadow.${key}` })} />
    </Group>
  );
}

/** Switch, colour, softness and distance of a shadow, wherever it is stored. */
export function ShadowRows({ bind }: { bind: Bind }) {
  const { value: on } = useSource<boolean>(bind('enabled'));
  return (
    <>
      <ToggleRow {...bind<boolean>('enabled')} label="Shadow" words="drop" />
      {on !== false && (
        <>
          <ColorRow {...bind<string>('color')} label="Shadow colour" />
          <SliderRow {...bind<number>('blur')} label="Softness" words="shadow blur" min={0} max={100} limits={[0, 200]} step={1} unit="px" />
          <PairRow
            label="Distance" words="shadow offset"
            items={[{ ...bind<number>('x'), prefix: 'X', label: 'Shadow X', min: -200, max: 200, step: 1, unit: 'px' }, { ...bind<number>('y'), prefix: 'Y', label: 'Shadow Y', min: -200, max: 200, step: 1, unit: 'px' }]}
          />
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Mask, green screen and what is behind

const KEY = ['enabled', 'color', 'similarity', 'smoothness', 'spill'].map((key) => `key.${key}`);
const BACKDROP = ['type', 'color', 'blur', 'dim'].map((key) => `backdrop.${key}`);
const BEHIND = { none: false, blur: 'Blur behind', edges: 'Edges carried on', color: 'Colour behind' } as const;

export function CutoutSection({ clips }: { clips: Clip[] }) {
  const pictures = clips.every((c) => c.kind === 'video' || c.kind === 'image');
  const media = clips.every(isMedia);
  const name = media ? 'Mask and background' : 'Mask and window';
  const [first] = clips;
  const { mask, key, backdrop } = first!;
  const inUse = [mask.shape !== 'none' && MASK_NAMES[mask.shape], first!.inside && 'Inside a layer', media && BEHIND[backdrop.type], pictures && key.enabled && 'Green screen'].filter(Boolean);
  return (
    <Section
      id="cutout" title={name} words="green screen key chroma backdrop" summary={inUse.join(', ')}
      {...resettable(name, clips, [...MASK, ...(pictures ? KEY : []), ...(media ? BACKDROP : [])])}
    >
      {media && <BackdropGroup clips={clips} />}
      <MaskGroup clips={clips} />
      <InsideGroup clips={clips} />
      {pictures && <KeyGroup clips={clips} />}
    </Section>
  );
}

function BackdropGroup({ clips }: { clips: Clip[] }) {
  const { value: type } = useProperty<string>(clips, 'backdrop.type');
  return (
    <Group id="cutout.backdrop" title="Behind it" open words="background backdrop fill bars" {...resettable('Background', clips, BACKDROP)}>
      <ChoiceRow
        clips={clips} path="backdrop.type" label="Fill with" words="background backdrop"
        options={[
          { value: 'none', label: 'Nothing' },
          { value: 'blur', label: 'Blur', title: 'A blurred copy of the picture' },
          { value: 'edges', label: 'Edges', title: 'The border of the picture goes on to the border of the frame. For a photo on a plain ground: nobody sees where it ends.' },
          { value: 'color', label: 'Colour' },
        ]}
      />
      {(type === 'blur' || type === 'edges') && <SliderRow clips={clips} path="backdrop.blur" label="Blur" min={0} max={200} step={1} unit="px" />}
      {type === 'blur' && <SliderRow clips={clips} path="backdrop.dim" label="Darken" words="dim" min={0} max={1} {...percent} />}
      {type === 'color' && <ColorRow clips={clips} path="backdrop.color" label="Colour" />}
      <WiderDoor clips={clips} />
    </Group>
  );
}

function KeyGroup({ clips }: { clips: Clip[] }) {
  const { value: on } = useProperty<boolean>(clips, 'key.enabled');
  const ids = clips.map((c) => c.id);
  const pick = () => pickColor((hex) => runEdits('Pick the screen colour', [setProperty(ids, 'key.color', hex.slice(0, 7)), setProperty(ids, 'key.enabled', true)]), ids);
  return (
    <Group id="cutout.key" title="Green screen" words="chroma key remove colour" {...resettable('Green screen', clips, KEY)}>
      <ToggleRow clips={clips} path="key.enabled" label="Remove" title="Removes one colour from the picture">
        <Tip label="Click the colour on the picture"><Button size="sm" icon={<Pipette size={13} />} onClick={pick}>Pick the colour</Button></Tip>
      </ToggleRow>
      {on !== false && (
        <>
          <ColorRow clips={clips} path="key.color" label="Colour" alpha={false} />
          <SliderRow clips={clips} path="key.similarity" label="Range" words="similarity tolerance" min={0} max={1} {...percent} />
          <SliderRow clips={clips} path="key.smoothness" label="Softness" words="smooth edge" min={0} max={1} {...percent} />
          <SliderRow clips={clips} path="key.spill" label="Clean edges" words="spill" title="Takes the colour of the screen out of hair and edges" min={0} max={1} {...percent} />
        </>
      )}
    </Group>
  );
}
