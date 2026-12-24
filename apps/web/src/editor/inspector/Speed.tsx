/** How fast clips play: one speed, or a ramp. */
import { RAMPS, clipEnd, exactFps, findClip, namedRamp, positionOfSourceTime, rampMoment, sourceSpan, sourceTimeAt, type Clip, type CommandInput, type SpeedPoint } from '@cutroom/core';
import { ArrowRightToLine, Crosshair, Snowflake } from 'lucide-react';
import { useState } from 'react';
import { speedText } from '../../lib/format';
import { endLive, getProject, getSequence, liveEdit, run, runEdits, useProject, useSequence, type Edit } from '../../state/project';
import { currentFrame, seek, useTransport } from '../../state/transport';
import { Button, IconButton, NumberField, Segmented, Slider } from '../../ui';
import { alongside, oneOfEach } from '../pairs';
import { Playhead } from './Animation';
import { assetOf, hasSpeed, slowestOf } from './clips';
import { Actions, Amount, Line, SelectRow, plain } from './fields';
import css from './graphs.module.css';
import { clamp, curvePath, rampAt, speedToY, yToSpeed, type Point } from './maths';
import { SmoothRow } from './PictureRepair';
import { Plot } from './Plot';
import { Part, Section } from './section';

type Change = Omit<CommandInput<'set_speed'>, 'clipId'>;
const PRESETS = [0.25, 0.5, 1, 1.5, 2, 4];
const LEVELS = [8, 4, 2, 1, 0.5, 0.25];
const GAP = 0.02;

/** The edits for these clips. Sound and picture that are linked change together, so one of them is enough. Shots in one frame stay as long as the first of them. */
function speedEdits(clips: Clip[], change: Change): Edit[] {
  const [seq, seen] = [getSequence(), new Set<string>()];
  return oneOfEach(getProject(), clips.filter(hasSpeed)).map((clip) => {
    const follows = alongside(seq, [clip.id]).some((id) => seen.has(id));
    seen.add(clip.id);
    return { name: 'set_speed', input: { clipId: clip.id, ...change, ...(follows && { keep: 'duration' }) } };
  });
}

export function SpeedSection({ clips, open }: { clips: Clip[]; open?: boolean }) {
  const [ripple, setRipple] = useState<'all' | 'none'>('all');
  const [first] = clips;
  const clip = first!;
  const same = <T,>(read: (c: Clip) => T): T | null => (clips.every((c) => read(c) === read(clip)) ? read(clip) : null);
  const fps = useSequence((s) => s.fps);
  const slowest = useProject((p) => same((c) => slowestOf(c, p, fps)));
  const filmed = useProject((p) => assetOf(p, clip)?.fps ?? 0);
  const ramped = clips.some((c) => c.ramp?.length);
  const speed = ramped ? null : same((c) => c.speed);
  const held = clips.every((c) => c.speed === 0 && !c.ramp);
  const set = (value: number) => liveEdit(`speed ${clips.map((c) => c.id).join()}`, speedEdits(clips, { speed: clamp(value, 0.05, 20), ripple }));
  const now = (title: string, change: Change) => runEdits(title, speedEdits(clips, { ripple, ...change }));
  const changed = clips.some((c) => c.speed !== 1 || c.ramp?.length || c.reversed || !c.preservePitch);
  const summary = [held ? 'Held frame' : ramped ? 'Ramp' : speed !== null && speed !== 1 && speedText(speed), clips.some((c) => c.reversed) && 'reversed'].filter(Boolean).join(', ');
  return (
    <Section id="speed" title="Speed" words="slow motion fast time ramp" open={open} changed={changed} summary={summary} onReset={() => now('Reset speed', { speed: 1, reversed: false, preservePitch: true })}>
      <Line label="Speed" words="rate slow fast" changed={speed !== 1} onReset={() => now('Normal speed', { speed: 1 })}>
        <Slider value={Math.log2(speed || 1)} min={-3} max={3} step={0.02} label="Speed" onChange={(v) => set(Math.abs(v) < 0.07 ? 1 : Math.round(2 ** v * 100) / 100)} onDone={endLive} />
        <Amount><NumberField value={speed} min={0.05} max={20} step={0.01} digits={1} scale={100} unit={ramped ? undefined : '%'} label="Speed" placeholder={ramped ? 'Ramp' : undefined} onChange={set} onDone={endLive} /></Amount>
      </Line>
      <Part words="speed presets slow motion fast">
        <Segmented className={css.wide} label="Speed" value={speed === null ? null : String(speed)} options={PRESETS.map((s) => ({ value: String(s), label: `${s}×`.replace('0.', '.') }))} onChange={(value) => now('Change speed', { speed: Number(value) })} />
      </Part>
      {slowest !== null && (
        <Line label="Smooth to" words="slow motion slowest real pictures high frame rate 60 120 240 fps" title="So slow, there is still a new picture of the film for every one of the video. Slower than that, pictures have to stand still or be worked out">
          <Button size="sm" aria-pressed={speed === slowest} disabled={speed === slowest} title={speed === slowest ? 'It plays at this speed' : 'Play it at this speed'} onClick={() => now('Slow motion', { speed: slowest })}>{speedText(slowest)}</Button>
          <span className={css.filmed}>filmed at {Math.round(filmed)} fps</span>
        </Line>
      )}
      {clips.length === 1 && <Length clip={clip} ripple={ripple} />}
      <SmoothRow clips={clips} />
      <Line label="Play" words="reverse backwards direction">
        <Segmented className={css.wide} label="Direction" value={same((c) => String(c.reversed))} options={[{ value: 'false', label: 'Forwards' }, { value: 'true', label: 'Backwards' }]} onChange={(v) => now(v === 'true' ? 'Reverse' : 'Play forwards', { reversed: v === 'true' })} />
      </Line>
      <Line label="Pitch" words="voice sound chipmunk" title="What happens to voices and music when the speed changes">
        <Segmented className={css.wide} label="Pitch" value={same((c) => String(c.preservePitch))} options={[{ value: 'true', label: 'Keep' }, { value: 'false', label: 'Follow', title: 'Gets higher when faster and deeper when slower' }]} onChange={(v) => now('Pitch', { preservePitch: v === 'true' })} />
      </Line>
      <Line label="Later clips" words="ripple gap move" title="What clips after this one do when its length changes">
        <Segmented className={css.wide} label="Later clips" value={ripple} options={[{ value: 'all', label: 'Move along', title: 'Everything behind it, with titles, captions and sound' }, { value: 'none', label: 'Stay' }]} onChange={setRipple} />
      </Line>
      <Ramp clips={clips} ripple={ripple} />
      <Freeze clip={clip} />
    </Section>
  );
}

/** The same footage in another length. */
function Length({ clip, ripple }: { clip: Clip; ripple: 'all' | 'none' }) {
  const fps = useSequence((s) => exactFps(s.fps));
  const gap = useSequence((seq) => {
    const track = findClip(seq, clip.id)?.track;
    const next = track?.clips.find((c) => c.start >= clipEnd(clip));
    return next ? next.start - clipEnd(clip) : 0;
  });
  const span = sourceSpan(clip, fps);
  if (!span) return null;
  const change = (seconds: number): Edit[] => speedEdits([clip], { speed: clamp(span / Math.max(0.05, seconds), 0.05, 20), ripple });
  const seconds = clip.duration / fps;
  return (
    <Line label="Length" words="duration seconds fill gap fit" title="Plays the same footage in this much time">
      <NumberField value={seconds} min={0.05} max={3600} step={0.05} digits={2} unit="s" label="Length" onChange={(v) => liveEdit(`length ${clip.id}`, change(v))} onDone={endLive} />
      <IconButton
        size="sm" label={gap ? `Slow down to fill the gap of ${(gap / fps).toFixed(2)} s after it` : 'There is no gap after this clip to fill'} icon={<ArrowRightToLine size={13} />} disabled={!gap}
        onClick={() => runEdits('Fill the gap', speedEdits([clip], { speed: clamp(span / (seconds + gap / fps), 0.05, 20), ripple: 'none' }))}
      />
    </Line>
  );
}

const LEVEL: SpeedPoint[] = [{ t: 0, speed: 1 }, { t: 1, speed: 1 }];
const drawing = (points: readonly SpeedPoint[]) => <svg className={css.mini} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden><path d={curvePath((x) => speedToY(rampAt(points, x)))} /></svg>;

function Ramp({ clips, ripple }: { clips: Clip[]; ripple: 'all' | 'none' }) {
  const [keep, setKeep] = useState<'content' | 'duration'>('duration');
  const { ramp, duration } = clips[0]!;
  const fps = useSequence((s) => exactFps(s.fps));
  const change = (points: Change['ramp']) => speedEdits(clips, { ramp: points, keep, ripple });
  const known = ramp && namedRamp(ramp);
  const options = [{ value: 'none', label: 'No ramp', icon: drawing(LEVEL) }, ...RAMPS.map((r) => ({ value: r.id, label: r.name, about: r.about, icon: drawing(r.points) })), ...(ramp && !known ? [{ value: 'own', label: 'Your own', icon: drawing(ramp) }] : [])];
  const property = plain<string>(ramp ? (known?.id ?? 'own') : 'none', (id) => id !== 'own' && runEdits('Speed ramp', change(id === 'none' ? null : (id as Change['ramp']))), () => {});
  const points = ramp ?? [];

  const place = (before: SpeedPoint | undefined, after: SpeedPoint | undefined, { x, y }: Point): SpeedPoint => ({ t: clamp(x, before ? before.t + GAP : 0, after ? after.t - GAP : 1), speed: snapped(yToSpeed(y)) });
  const move = (i: number, to: Point | null): Edit[] => {
    if (!to) return change(points.filter((_, j) => j !== i));
    const end = i === 0 || i === points.length - 1;
    return change(points.map((p, j) => (j !== i ? p : end ? { t: p.t, speed: snapped(yToSpeed(to.y)) } : place(points[i - 1], points[i + 1], to))));
  };
  const add = (at: Point): Edit[] => {
    const i = points.findIndex((p) => p.t > at.x);
    if (i <= 0 || points.length >= 24 || points[i]!.t - points[i - 1]!.t < GAP * 2) return [];
    return change([...points.slice(0, i), place(points[i - 1], points[i], at), ...points.slice(i)]);
  };
  return (
    <>
      <SelectRow label="Ramp" words="speed ramp curve time remapping" options={options} property={property} onReset={() => ramp && runEdits('Remove the ramp', change(null))} />
      {ramp && (
        <Part words="speed ramp curve" className={css.graph}>
          <Plot
            label="Speed over the clip. Click to add a point, drag it out to remove it" points={points.map((p) => ({ x: p.t, y: speedToY(p.speed) }))} fixed={(i) => i === 0 || i === points.length - 1} move={move} add={add}
            name={(i) => `${speedText(points[i]!.speed)} at ${((points[i]!.t * duration) / fps).toFixed(2)} s`} className={css.gutter} over={<>{LEVELS.map((s) => <span key={s} style={{ top: `${(1 - speedToY(s)) * 100}%` }}>{s}×</span>)}<Playhead clip={clips[0]!} /></>}
          >
            <path className={css.grid} d={LEVELS.map((s) => `M0 ${(1 - speedToY(s)) * 100}H100`).join('')} />
            <path className={css.axis} d="M0 50H100" />
            <path d={curvePath((x) => speedToY(rampAt(points, x)), 160)} />
          </Plot>
          <Segmented label="What the ramp keeps" value={keep} options={[{ value: 'duration', label: 'Keep the length', title: 'The clip stays as long as it is and plays more or less of the footage' }, { value: 'content', label: 'Keep the footage', title: 'The clip gets longer or shorter so that all of it plays' }]} onChange={setKeep} />
          {clips.length === 1 && <LayMoment clip={clips[0]!} title={known?.here ?? 'Slowest part here'} change={{ keep, ripple }} />}
        </Part>
      )}
    </>
  );
}

const isOn = (clip: Clip, frame: number): boolean => frame >= clip.start && frame < clipEnd(clip);

/** Lays the moment of the ramp on the picture under the playhead, which stays on screen. */
function LayMoment({ clip, title, change }: { clip: Clip; title: string; change: Change }) {
  const inside = useTransport((s) => isOn(clip, s.frame));
  const straight = rampMoment(clip.ramp!) === null;
  const lay = () => {
    const { fps } = getSequence();
    const frame = currentFrame();
    const picture = sourceTimeAt(clip, frame - clip.start, fps);
    if (!runEdits('Move the ramp', speedEdits([clip], { ...change, ramp: clip.ramp!, moment: frame / exactFps(fps) }))) return;
    seek(Math.round(positionOfSourceTime(findClip(getSequence(), clip.id)!.clip, picture, fps)));
  };
  return (
    <Actions>
      <Button size="sm" icon={<Crosshair size={13} />} disabled={!inside || straight} title={straight ? 'Click on the curve to add a point first. Its two ends stay where they are' : inside ? 'Moves the curve so that this happens on the picture under the playhead' : 'Put the playhead on this clip first'} onClick={lay}>{title}</Button>
    </Actions>
  );
}

/** Real time is where a ramp most often wants to be. */
const snapped = (speed: number): number => (Math.abs(Math.log2(speed)) < 0.08 ? 1 : speed);

function Freeze({ clip }: { clip: Clip }) {
  const inside = useTransport((s) => isOn(clip, s.frame));
  if (clip.kind !== 'video') return null;
  return (
    <Part words="freeze frame hold still">
      <Actions className={css.level}>
        <Button
          size="sm" icon={<Snowflake size={13} />} disabled={!inside} title={inside ? 'Holds the picture under the playhead for a second and pushes the rest later' : 'Put the playhead on this clip first'}
          onClick={() => run('freeze_frame', { clipId: clip.id, at: useTransport.getState().frame / exactFps(getSequence().fps) })}
        >
          Freeze this frame
        </Button>
      </Actions>
    </Part>
  );
}
