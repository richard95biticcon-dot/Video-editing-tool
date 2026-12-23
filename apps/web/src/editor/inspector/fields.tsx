/** The lines a section is made of: a name, a control for one property of the selected clips, and its keyframe buttons. */
import { defaultParams, exactFps, makeClip, type Clip } from '@cutroom/core';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { FontSelect } from '../../kit';
import { cx } from '../../lib/format';
import { endLive, getSequence, runEdits, useProject, type Edit } from '../../state/project';
import { seek } from '../../state/transport';
import { ColorField, NumberField, Row, Segmented, Select, Slider, Switch, Tip, type NumberFieldProps, type SegmentedOption, type SelectOption } from '../../ui';
import { localFrame, readAny, setProperty, useProperty, valueNow, type Property } from '../properties';
import css from './inspector.module.css';
import { useHit } from './section';

export type Value = number | string | boolean | null;

const NONE: Clip[] = [];
const newClips = new Map<Clip['kind'], Clip>();

/** What a property is on a clip that nobody has changed. */
function untouched(clip: Clip, path: string): Value | undefined {
  const [part, id, key] = path.split('.');
  if (part === 'effects') return defaultParams(clip.effects.find((e) => e.id === id)?.type ?? '')[key!];
  if (!newClips.has(clip.kind)) newClips.set(clip.kind, makeClip(clip.kind, { id: '', start: 0, duration: 1 }));
  return readAny(newClips.get(clip.kind)!, path);
}

const differs = (clip: Clip, path: string): boolean => !!clip.keyframes[path]?.length || readAny(clip, path) !== untouched(clip, path);

const anyChanged = (clips: Clip[], paths: readonly string[]): boolean => clips.some((clip) => paths.some((path) => differs(clip, path)));

/** Puts properties back to what they are on a new clip, animation included. */
function resetPaths(title: string, clips: Clip[], paths: readonly string[]): void {
  const edits = paths.flatMap((path): Edit[] => {
    const wanted = new Map<Value, string[]>();
    for (const clip of clips) {
      const value = untouched(clip, path);
      if (value !== undefined && differs(clip, path)) wanted.set(value, [...(wanted.get(value) ?? []), clip.id]);
    }
    return [...wanted].map(([value, ids]) => setProperty(ids, path, value));
  });
  if (edits.length) runEdits(`Reset ${title.toLowerCase()}`, edits);
}

/** The dot and the reset of a section, for the properties it is about. */
export const resettable = (title: string, clips: Clip[], paths: readonly string[]) => ({ changed: anyChanged(clips, paths), onReset: () => resetPaths(title, clips, paths) });

const nothing = () => {};
/** A value that is not a field of a clip, such as the style a whole track shares. It has no keyframes. */
export const plain = <T extends Value>(value: T | null, set: (value: T) => void, done: () => void = endLive): Property<T> => ({
  value, set, done, canAnimate: false, animated: false, keyHere: false, toggleKey: nothing, previousKey: null, nextKey: null, clear: nothing,
});

// ---------------------------------------------------------------------------------------------------------------------
// Keyframes

type Keyed = Pick<Property, 'canAnimate' | 'animated' | 'keyHere' | 'previousKey' | 'nextKey'>;

/** Puts a keyframe for all the paths at the playhead, or takes the ones that are there away. */
function toggleKeys(clip: Clip, paths: string[]): void {
  const fps = exactFps(getSequence().fps);
  const frame = localFrame(clip);
  const t = frame / fps;
  const animated = paths.filter((path) => clip.keyframes[path]?.length);
  const bare = (animated.length ? animated : paths).filter((path) => !clip.keyframes[path]?.some((k) => k.t === frame));
  if (bare.length) runEdits('Add keyframe', bare.map((path) => ({ name: 'set_keyframes', input: { clipId: clip.id, path, mode: 'merge', keys: [{ t, v: Number(valueNow(clip, path)), ease: 'inOut' }] } })));
  else runEdits('Remove keyframe', animated.map((path) => ({ name: 'remove_keyframes', input: { clipId: clip.id, path, at: t } })));
}

function Diamond({ label, clip, paths, of }: { label: string; clip: Clip; paths: string[]; of: Keyed[] }) {
  const moving = of.filter((p) => p.animated);
  const here = moving.length > 0 && moving.every((p) => p.keyHere);
  const what = label.toLowerCase();
  return (
    <Tip label={here ? `Remove this keyframe of ${what}` : moving.length ? `Add a keyframe for ${what}` : `Animate ${what} from here`} side="left">
      <button type="button" className={css.diamond} aria-label={`Keyframe for ${what}`} aria-pressed={here} data-animated={moving.length > 0 || undefined} onClick={() => toggleKeys(clip, paths)}>
        <i />
      </button>
    </Tip>
  );
}

function KeySteps({ of }: { of: Keyed[] }) {
  const before = Math.max(...of.map((p) => p.previousKey ?? -1));
  const after = Math.min(...of.map((p) => p.nextKey ?? Infinity));
  return (
    <span className={css.steps}>
      <Tip label="To the keyframe before"><button type="button" aria-label="To the keyframe before" disabled={before < 0} onClick={() => seek(before)}><ChevronLeft size={13} /></button></Tip>
      <Tip label="To the next keyframe"><button type="button" aria-label="To the next keyframe" disabled={after === Infinity} onClick={() => seek(after)}><ChevronRight size={13} /></button></Tip>
    </span>
  );
}

/** The keyframe buttons of one property, for places that are not a line. */
export function KeyButtons({ clip, path, label }: { clip: Clip; path: string; label: string }) {
  const clips = useMemo(() => [clip], [clip]);
  const of = [useProperty(clips, path)];
  return (
    <span className={css.keys}>
      <KeySteps of={of} />
      <Diamond label={label} clip={clip} paths={[path]} of={of} />
    </span>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Lines

export interface LineProps {
  label: string;
  /** Other names people look for. */
  words?: string | undefined;
  title?: string | undefined;
  changed?: boolean | undefined;
  onReset?: (() => void) | undefined;
}

export function Line({ label, words, title, changed, onReset, clip, paths = [], of = [], track, children }: LineProps & { clip?: Clip | undefined; track?: string | undefined; paths?: string[]; of?: Keyed[]; children: ReactNode }) {
  if (!useHit(label, words, title)) return null;
  const moves = of.some((p) => p.animated);
  return (
    <div className={css.line} data-hit data-track={track}>
      {clip && of.some((p) => p.canAnimate) && <Diamond label={label} clip={clip} paths={paths} of={of} />}
      <Row label={label} title={title} changed={changed} onReset={onReset}>
        {children}
        {moves && <KeySteps of={of} />}
      </Row>
    </div>
  );
}

/** Where a line reads and writes: a field of the selected clips, or anything else that behaves like one. */
export interface Source<T extends Value> {
  clips?: Clip[];
  path?: string;
  /** Used instead of a field of the clips. */
  property?: Property<T>;
  /** What double-clicking the name goes back to. Clips know this for most fields. */
  neutral?: T | undefined;
}

/** Gives the source for one part of something that is stored together, such as "blur" of a shadow. */
export type Bind = <T extends Value>(key: string) => Source<T>;

export function useSource<T extends Value>({ clips = NONE, path = '', property }: Source<T>): Property<T> {
  const own = useProperty<T>(clips, path);
  return property ?? own;
}

/** The value of a line, with its reset and everything its keyframe buttons need. */
function useLine<T extends Value>({ clips = NONE, path = '', property, neutral, label, words, title, onReset }: Source<T> & LineProps) {
  const p = useSource({ clips, path, ...(property ? { property } : {}) });
  const base = neutral ?? (clips[0] && (untouched(clips[0], path) as T | undefined));
  const back = () => {
    if (property) {
      p.set(base!);
      p.done();
    } else runEdits(`Reset ${label.toLowerCase()}`, clips.map((clip) => setProperty([clip.id], path, neutral ?? (untouched(clip, path) as T))));
  };
  const line = {
    label, words, title, changed: base !== undefined && (p.animated || p.value !== base), onReset: onReset ?? (base === undefined ? undefined : back),
    clip: clips[0], paths: [path], of: [p],
  };
  return { p, base, line };
}

type Range = Pick<NumberFieldProps, 'step' | 'unit' | 'scale' | 'digits'> & { min: number; max: number };

interface SliderRowProps extends Source<number>, LineProps, Range {
  /** The number may go further than the slider. */
  limits?: [min: number, max: number];
  /** Paints the slider with what its two ends do to the picture. */
  track?: string | undefined;
  disabled?: boolean;
}

/** The number beside a slider: as wide as "-12.6 dB". */
export const Amount = ({ children }: { children: ReactNode }) => <span className={css.amount}>{children}</span>;

export function SliderRow({ min, max, limits = [min, max], step = 0.01, unit, scale, digits, track, disabled, ...source }: SliderRowProps) {
  const { p, base, line } = useLine(source);
  return (
    <Line {...line} track={track}>
      <Slider value={p.value ?? base ?? min} min={min} max={max} step={step} onChange={p.set} onDone={p.done} label={source.label} disabled={disabled} />
      <Amount><NumberField value={p.value} min={limits[0]} max={limits[1]} step={step} onChange={p.set} onDone={p.done} label={source.label} unit={unit} scale={scale} digits={digits} disabled={disabled} /></Amount>
    </Line>
  );
}

export interface PairItem extends Source<number>, Range {
  prefix: ReactNode;
  label: string;
}

/** Two numbers that belong together, such as X and Y. They share one keyframe button. */
export function PairRow({ clips = NONE, items, label, words, title, children }: LineProps & { clips?: Clip[]; items: [PairItem, PairItem]; children?: ReactNode }) {
  const [a, b] = items;
  const of = [useSource({ clips, ...a }), useSource({ clips, ...b })];
  const paths = [a.path ?? '', b.path ?? ''];
  const own = clips.length > 0 && !a.property;
  return (
    <Line label={label} words={words} title={title} changed={own && anyChanged(clips, paths)} onReset={own ? () => resetPaths(label, clips, paths) : undefined} clip={clips[0]} paths={paths} of={of}>
      {items.map(({ prefix, label: name, min, max, step = 0.01, unit, scale, digits }, i) => (
        <NumberField key={name} value={of[i]!.value} prefix={prefix} label={name} min={min} max={max} step={step} onChange={of[i]!.set} onDone={of[i]!.done} unit={unit} scale={scale} digits={digits} />
      ))}
      {children}
    </Line>
  );
}

export function ToggleRow({ children, ...source }: Source<boolean> & LineProps & { children?: ReactNode }) {
  const { p, line } = useLine(source);
  return (
    <Line {...line}>
      <Switch checked={p.value ?? false} onChange={(on) => { p.set(on); p.done(); }} label={source.label} />
      {children}
    </Line>
  );
}

export function ChoiceRow<T extends string>({ options, children, ...source }: Source<T> & LineProps & { options: readonly SegmentedOption<T>[]; children?: ReactNode }) {
  const { p, line } = useLine<T>(source);
  return (
    <Line {...line}>
      <Segmented className={css.choice} value={p.value} options={options} onChange={(value) => { p.set(value); p.done(); }} label={source.label} />
      {children}
    </Line>
  );
}

export function SelectRow<T extends string>({ options, children, ...source }: Source<T> & LineProps & { options: (SelectOption & { value: T })[]; children?: ReactNode }) {
  const { p, line } = useLine<T>(source);
  return (
    <Line {...line}>
      <Select value={p.value} options={options} onChange={(value) => { p.set(value as T); p.done(); }} label={source.label} placeholder="Mixed" className={css.select!} />
      {children}
    </Line>
  );
}

export function FontRow(source: Source<string> & LineProps) {
  const { p, line } = useLine(source);
  return (
    <Line {...line}>
      <FontSelect value={p.value} onChange={(family) => { p.set(family); p.done(); }} label={source.label} placeholder="Mixed" className={css.select!} />
    </Line>
  );
}

export function ColorRow({ alpha, children, ...source }: Source<string> & LineProps & { alpha?: boolean; children?: ReactNode }) {
  const { p, line } = useLine(source);
  const swatches = useProject((project) => project.brand.colors);
  return (
    <Line {...line}>
      <ColorField value={p.value ?? '#808080'} onChange={p.set} onDone={p.done} label={source.label} swatches={swatches} alpha={alpha} />
      {p.value === null && <small className={css.mixed}>Mixed</small>}
      {children}
    </Line>
  );
}

/** A row of small buttons under a set of values. */
export const Actions = ({ className, children }: { className?: string; children: ReactNode }) => <div className={cx(css.actions, className)}>{children}</div>;
