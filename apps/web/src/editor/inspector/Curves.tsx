/** Brightness and colour curves. */
import { toneCurve, type Clip, type CurvePoint, type Curves as CurveSet } from '@cutroom/core';
import { RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { runEdits, type Edit } from '../../state/project';
import { IconButton, Segmented } from '../../ui';
import css from './graphs.module.css';
import { clamp, curvePath, type Point } from './maths';
import { Plot } from './Plot';
import { Part } from './section';

type Channel = keyof CurveSet;
const CHANNELS = [
  { value: 'master' as const, label: 'Light', title: 'Brightness of all colours together' }, { value: 'r' as const, label: 'Red' }, { value: 'g' as const, label: 'Green' }, { value: 'b' as const, label: 'Blue' },
];
const STRAIGHT: CurvePoint[] = [[0, 0], [1, 1]];
const MOST = 16;
/** Points closer than this would make a step instead of a curve. */
const GAP = 0.01;

export const isStraight = (points: readonly CurvePoint[]): boolean => points.length === 2 && points.every(([x, y], i) => x === i && y === i);

export function Curves({ clips }: { clips: Clip[] }) {
  const [channel, setChannel] = useState<Channel>('master');
  const { curves } = clips[0]!.color;
  const points = curves[channel];
  const write = (next: CurvePoint[]): Edit[] => [{ name: 'set_color', input: { clipIds: clips.map((c) => c.id), curves: { [channel]: next } } }];
  const between = (before: CurvePoint | undefined, after: CurvePoint | undefined, { x, y }: Point): CurvePoint => [clamp(x, before ? before[0] + GAP : 0, after ? after[0] - GAP : 1), y];

  const move = (i: number, to: Point | null): Edit[] => write(to ? points.map((p, j) => (j === i ? between(points[i - 1], points[i + 1], to) : p)) : points.filter((_, j) => j !== i));
  const add = (at: Point): Edit[] => {
    const i = points.findIndex(([x]) => x > at.x);
    const slot = i < 0 ? points.length : i;
    const [before, after] = [points[slot - 1], points[slot]];
    if (points.length >= MOST || (before && after && after[0] - before[0] < GAP * 2)) return [];
    return write([...points.slice(0, slot), between(before, after, at), ...points.slice(slot)]);
  };

  return (
    <Part words="curves rgb luma contrast points" className={css.graph}>
      <div className={css.channels}>
        <Segmented label="Curve" value={channel} options={CHANNELS} onChange={setChannel} />
        {!isStraight(points) && <IconButton size="sm" label="Make this curve straight" icon={<RotateCcw size={12} />} onClick={() => runEdits('Reset curve', write(STRAIGHT))} />}
      </div>
      <Plot
        className={css.square} label="Curve. Click to add a point, drag it out to remove it" points={points.map(([x, y]) => ({ x, y }))}
        name={(i) => `Point ${i + 1}: ${Math.round(points[i]![0] * 100)} becomes ${Math.round(points[i]![1] * 100)}`} fixed={(i) => i === 0 || i === points.length - 1} move={move} add={add}
      >
        <path className={css.grid} d="M25 0V100M50 0V100M75 0V100M0 25H100M0 50H100M0 75H100" />
        <path className={css.axis} d="M0 100L100 0" />
        {CHANNELS.map(({ value }) => value !== channel && !isStraight(curves[value]) && <path key={value} data-channel={value} className={css.other} d={curvePath(toneCurve(curves[value]))} />)}
        <path data-channel={channel} d={curvePath(toneCurve(points))} />
      </Plot>
    </Part>
  );
}
