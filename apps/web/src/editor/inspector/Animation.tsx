/** Everything that is animated on a clip, with a graph for each property. */
import { ANIMATABLE, animatable, effectDef, exactFps, sampleKeyframes, type AnimatableProperty, type Clip, type Ease, type Keyframe } from '@cutroom/core';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { plural } from '../../lib/format';
import { endLive, getProject, liveEdit, runEdits, useSequence, type Edit } from '../../state/project';
import { seek, useTransport } from '../../state/transport';
import { Button, IconButton } from '../../ui';
import { localFrame, valueNow } from '../properties';
import { hasSound } from '../pairs';
import { isMedia } from './clips';
import { BezierPlot, EasingPicker } from './Easing';
import { KeyButtons, PairRow, plain } from './fields';
import { Finder, type Found } from './Finder';
import css from './graphs.module.css';
import note from './inspector.module.css';
import { clamp, curvePath, viewRange, type Point } from './maths';
import { Plot } from './Plot';
import { Group, Part, Section, openSection } from './section';
import { unitsOf } from './shared';

const animated = (clip: Clip): AnimatableProperty[] => Object.keys(clip.keyframes).flatMap((path) => (clip.keyframes[path]?.length ? (animatable(clip, path) ?? []) : []));

const GROUPS: Record<string, string> = { transform: 'Position and size', opacity: 'Position and size', radius: 'Position and size', crop: 'Crop', mask: 'Mask', color: 'Colour', audio: 'Sound', text: 'Text', shape: 'Shape' };

/** What can still be animated on this clip. */
function candidates(clip: Clip): Found[] {
  const seen = clip.kind !== 'audio';
  const fits: Record<string, boolean> = {
    transform: seen, opacity: seen, radius: seen && isMedia(clip), crop: isMedia(clip) || clip.kind === 'solid' || clip.kind === 'shape' || clip.kind === 'card', mask: seen && clip.mask.shape !== 'none',
    color: isMedia(clip) || clip.kind === 'adjustment', audio: hasSound(getProject(), clip), text: !!clip.text, shape: !!clip.shape,
  };
  const free = (path: string) => !clip.keyframes[path]?.length;
  const own = ANIMATABLE.filter(({ path }) => free(path) && fits[path.split('.')[0]!]).map(({ path, label }) => ({ id: path, name: label, group: GROUPS[path.split('.')[0]!]! }));
  const effects = clip.effects.flatMap((effect) => (effectDef(effect.type)?.params ?? []).flatMap((param) => {
    const path = `effects.${effect.id}.${param.key}`;
    return param.type === 'number' && free(path) ? [{ id: path, name: param.label, group: effectDef(effect.type)!.name }] : [];
  }));
  return [...own.filter((o) => o.group !== 'Sound'), ...effects, ...own.filter((o) => o.group === 'Sound')];
}

export function AnimationSection({ clips }: { clips: Clip[] }) {
  const fps = useSequence((s) => exactFps(s.fps));
  const [clip] = clips;
  const single = clips.length === 1;
  const moving = clips.filter((c) => animated(c).length);
  const list = single ? animated(clip!) : [];
  const start = (path: string) => {
    if (runEdits('Add keyframe', [{ name: 'set_keyframes', input: { clipId: clip!.id, path, mode: 'merge', keys: [{ t: localFrame(clip!) / fps, v: Number(valueNow(clip!, path)), ease: 'inOut' }] } }])) openSection('animation');
  };
  const stop = () => runEdits('Remove animation', moving.map((c) => ({ name: 'remove_keyframes', input: { clipId: c.id, hold: localFrame(c) / fps } })));
  const finder = (trigger: React.ReactElement) => <Finder label="Find a property" items={() => candidates(clip!)} onPick={start} trigger={trigger} />;
  return (
    <Section
      id="animation" title="Animation" words="keyframes graph curve easing" changed={moving.length > 0} onReset={stop} summary={single ? list.length > 0 && list.map((p) => p.label).join(', ') : moving.length > 0 && plural(moving.length, 'clip')}
      aside={single && finder(<IconButton size="sm" label="Animate a property" icon={<Plus size={14} />} />)}
    >
      {list.map((property) => <Track key={property.path} clip={clip!} property={property} fps={fps} />)}
      <Part words="keyframes animate">
        {!single ? <p className={note.note}>{moving.length ? `${plural(moving.length, 'of these clips is', 'of these clips are')} animated. Select one to see its curves.` : 'None of these clips is animated.'}</p>
          : list.length ? <p className={note.note}>Click a keyframe for its easing, drag it out to remove it. Double-click the graph to add one.</p>
          : <><p className={note.note}>Nothing moves yet. Press the diamond beside a value, or start here.</p>{finder(<Button size="sm" icon={<Plus size={13} />}>Animate a property</Button>)}</>}
      </Part>
    </Section>
  );
}

function Track({ clip, property, fps }: { clip: Clip; property: AnimatableProperty; fps: number }) {
  const { path, label, min, max } = property;
  const [chosen, setChosen] = useState<number | null>(null);
  // The scale stays put while a keyframe is dragged; otherwise the graph would shrink away under the pointer.
  const [held, setHeld] = useState<[number, number] | null>(null);
  const { width, height } = useSequence((s) => s);
  const units = path === 'transform.x' ? { scale: width, step: 1 / width, unit: 'px' } : path === 'transform.y' ? { scale: height, step: 1 / height, unit: 'px' } : unitsOf(property);
  const keys = clip.keyframes[path]!;
  const length = Math.max(1, clip.duration);
  const at = (x: number) => sampleKeyframes(keys, x * length, 0);
  const seen = Array.from({ length: 61 }, (_, i) => at(i / 60));
  const [low, high] = held ?? viewRange([...seen, ...keys.map((k) => k.v)], property);
  const toY = (v: number) => clamp((v - low) / (high - low), 0, 1);
  const round = (v: number) => clamp(Math.round(v / units.step) * units.step, min, max);
  const show = (v: number) => `${Number((v * units.scale).toFixed(units.step * units.scale < 1 ? 1 : 0))}${units.unit === '%' || units.unit === '°' ? units.unit : units.unit ? ` ${units.unit}` : ''}`;

  const write = (next: Keyframe[]): Edit[] => [{ name: 'set_keyframes', input: { clipId: clip.id, path, mode: 'replace', keys: next.map((k) => ({ t: k.t / fps, v: k.v, ease: k.ease })) } }];
  const change = (i: number, patch: Partial<Keyframe>): Edit[] => {
    const t = clamp(patch.t ?? keys[i]!.t, keys[i - 1] ? keys[i - 1]!.t + 1 : 0, keys[i + 1] ? keys[i + 1]!.t - 1 : length);
    return write(keys.map((k, j) => (j === i ? { ...k, ...patch, t } : k)));
  };
  const move = (i: number, to: Point | null): Edit[] => {
    if (!to) return [{ name: 'remove_keyframes', input: { clipId: clip.id, path, at: keys[i]!.t / fps } }];
    const now = localFrame(clip);
    const t = Math.round(to.x * length);
    return change(i, { t: Math.abs(t - now) <= length * 0.012 ? now : t, v: round(low + to.y * (high - low)) });
  };
  const add = ({ x, y }: Point): Edit[] => [{ name: 'set_keyframes', input: { clipId: clip.id, path, mode: 'merge', keys: [{ t: Math.round(x * length) / fps, v: round(low + y * (high - low)), ease: 'inOut' }] } }];

  return (
    <Group id={`key.${path.replace(/^effects\.[^.]+/, 'effects')}`} title={label} open aside={<><KeyButtons clip={clip} path={path} label={label} /><IconButton size="sm" label={`Stop animating ${label.toLowerCase()}`} icon={<Trash2 size={13} />} onClick={() => runEdits('Remove animation', [{ name: 'remove_keyframes', input: { clipId: clip.id, path, hold: localFrame(clip) / fps } }])} /></>}>
      <Part words="graph keyframes" className={css.graph}>
        <div onPointerDownCapture={() => setHeld([low, high])} onLostPointerCapture={() => setHeld(null)}>
          <Plot
            label={`${label} over time. Double-click to add a keyframe`} points={keys.map((k) => ({ x: clamp(k.t / length, 0, 1), y: toY(k.v) }))} name={(i) => `${show(keys[i]!.v)} at ${(keys[i]!.t / fps).toFixed(2)} s`}
            move={move} add={add} onPlane={({ x }) => seek(clip.start + Math.min(length - 1, Math.round(x * length)))} selected={chosen} onSelect={setChosen}
            over={<><Playhead clip={clip} /><span className={css.top}>{show(high)}</span><span className={css.bottom}>{show(low)}</span></>}
          >
            <path d={curvePath((x) => toY(at(x)), 140)} />
          </Plot>
        </div>
        {chosen !== null && keys[chosen] && <KeyEditor key={chosen} index={chosen} keys={keys} fps={fps} length={length} change={change} write={write} units={{ ...units, min, max }} name={`${clip.id} ${path}`} />}
      </Part>
    </Group>
  );
}

/** Kept apart, so that playing moves a line instead of drawing every graph again. */
export function Playhead({ clip }: { clip: Clip }) {
  const at = useTransport((s) => (s.frame - clip.start) / Math.max(1, clip.duration));
  return at >= 0 && at <= 1 ? <i className={css.playhead} style={{ left: `${at * 100}%` }} /> : null;
}

interface KeyEditorProps {
  index: number;
  keys: Keyframe[];
  fps: number;
  length: number;
  change: (i: number, patch: Partial<Keyframe>) => Edit[];
  write: (keys: Keyframe[]) => Edit[];
  units: { scale: number; step: number; unit?: string | undefined; min: number; max: number };
  name: string;
}

function KeyEditor({ index, keys, fps, length, change, write, units, name }: KeyEditorProps) {
  const key = keys[index]!;
  const live = (patch: Partial<Keyframe>) => liveEdit(`key ${name} ${index}`, change(index, patch));
  const set = (ease: Ease) => {
    live({ ease });
    endLive();
  };
  return (
    <>
      <PairRow
        label="Keyframe" items={[
          { property: plain<number>(key.t / fps, (t) => live({ t: Math.round(t * fps) })), prefix: 'At', label: 'Time of the keyframe', min: 0, max: length / fps, step: 1 / fps, digits: 2, unit: 's' },
          { property: plain<number>(key.v, (v) => live({ v })), prefix: '', label: 'Value of the keyframe', ...units },
        ]}
      />
      {index < keys.length - 1 && (
        <>
          <EasingPicker value={key.ease} onChange={set} />
          {typeof key.ease !== 'string' && <BezierPlot value={key.ease} write={(ease) => change(index, { ease })} />}
          {keys.length > 2 && <Button size="sm" onClick={() => runEdits('Easing', write(keys.map((k) => ({ ...k, ease: key.ease }))))}>Use this easing for all of them</Button>}
        </>
      )}
    </>
  );
}
