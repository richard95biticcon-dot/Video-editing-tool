/** What shapes and colour cards are made of. */
import type { Clip, ShapeContent } from '@cutroom/core';
import { useSequence } from '../../state/project';
import { ColorRow, PairRow, SliderRow, type Source } from './fields';
import { Section } from './section';
import { FillRows } from './TextStyle';

export const SHAPE_NAMES: Record<ShapeContent['shape'], string> = { rect: 'Rectangle', ellipse: 'Ellipse', triangle: 'Triangle', line: 'Line', arrow: 'Arrow', star: 'Star', progress: 'Progress bar' };

export function ShapeSection({ clips }: { clips: Clip[] }) {
  const width = useSequence((s) => s.width);
  const height = useSequence((s) => s.height);
  const kinds = clips.map((c) => c.shape!.shape);
  const [kind] = kinds;
  const at = <T extends string | number>(path: string, neutral?: T): Source<T> => ({ clips, path: `shape.${path}`, neutral });
  const range = { min: 0.001, max: 3, step: 0.001, digits: 0, unit: 'px' };
  return (
    <Section id="shape" title={kinds.every((k) => k === kind) ? SHAPE_NAMES[kind!] : 'Shapes'} words="shape" open>
      <PairRow label="Size" words="width height" clips={clips} items={[{ path: 'shape.width', prefix: 'W', label: 'Width', scale: width, ...range }, { path: 'shape.height', prefix: 'H', label: 'Height', scale: height, ...range }]} />
      <FillRows fill={at<string>('fill')} fillTo={at<string>('fillTo')} ends={kinds.every((k) => k === 'progress') ? ['left', 'right'] : ['top', 'bottom']} />
      {!kinds.includes('ellipse') && <SliderRow {...at<number>('radius', 0)} label="Corners" words="round radius" min={0} max={200} limits={[0, 999]} step={1} unit="px" />}
      <SliderRow {...at<number>('stroke.width', 0)} label="Outline" words="stroke border width" min={0} max={40} limits={[0, 80]} step={1} unit="px" />
      <ColorRow {...at<string>('stroke.color')} label="Outline colour" words="stroke border" />
    </Section>
  );
}

export function CardSection({ clips }: { clips: Clip[] }) {
  return (
    <Section id="card" title="Colour card" words="solid background" open>
      <ColorRow clips={clips} path="fill" label="Colour" words="fill" />
    </Section>
  );
}
