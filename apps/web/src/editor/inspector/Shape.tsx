/** What shapes, marks drawn by hand and colour cards are made of. */
import { DRAWN, drawnMark, type Clip, type ShapeContent } from '@cutroom/core';
import { Dices } from 'lucide-react';
import { runEdits, useSequence } from '../../state/project';
import { Button } from '../../ui';
import { setProperty } from '../properties';
import { ColorRow, Line, PairRow, SelectRow, SliderRow, ToggleRow, type Source } from './fields';
import { Section } from './section';
import { FillRows } from './TextStyle';

export const SHAPE_NAMES = {
  rect: 'Rectangle', ellipse: 'Ellipse', triangle: 'Triangle', line: 'Line', arrow: 'Arrow', star: 'Star', progress: 'Progress bar', ...Object.fromEntries(DRAWN.map((m) => [m.id, m.name])),
} as Record<ShapeContent['shape'], string>;

const PENS = DRAWN.map((m) => ({ value: m.id, label: m.name, about: m.about }));

export function ShapeSection({ clips }: { clips: Clip[] }) {
  const width = useSequence((s) => s.width);
  const height = useSequence((s) => s.height);
  const kinds = clips.map((c) => c.shape!.shape);
  const [kind] = kinds;
  const marks = kinds.map(drawnMark).filter((m) => m !== undefined);
  const drawn = marks.length === kinds.length;
  const at = <T extends string | number | boolean>(path: string, neutral?: T): Source<T> => ({ clips, path: `shape.${path}`, neutral });
  const range = { min: 0.001, max: 3, step: 0.001, digits: 0, unit: 'px' };
  const again = () => runEdits('Draw it again', clips.map((c) => setProperty([c.id], 'shape.hand', ((c.shape!.hand ?? 1) % 9999) + 1)));
  return (
    <Section id="shape" title={kinds.every((k) => k === kind) ? SHAPE_NAMES[kind!] : drawn ? 'Marks' : 'Shapes'} words="shape" open>
      {drawn && <SelectRow {...at<string>('shape')} label="Mark" words="kind drawn hand" options={PENS} />}
      <PairRow label="Size" words="width height" clips={clips} items={[{ path: 'shape.width', prefix: 'W', label: 'Width', scale: width, ...range }, { path: 'shape.height', prefix: 'H', label: 'Height', scale: height, ...range }]} />
      <FillRows fill={at<string>('fill')} fillTo={at<string>('fillTo')} ends={kinds.every((k) => k === 'progress') ? ['left', 'right'] : ['top', 'bottom']} />
      {drawn && (
        <>
          <SliderRow {...at<number>('thickness', marks[0]!.thickness)} label="Thickness" words="pen line width stroke" min={2} max={marks.some((m) => m.id === 'highlighter') ? 200 : 60} limits={[0.5, 300]} step={0.5} digits={1} unit="px" />
          <SliderRow {...at<number>('drawn', 1)} label="Drawn" words="how much progress reveal" title="How much of the line is there. Set keyframes to draw it at your own pace" min={0} max={1} scale={100} unit="%" />
          <ToggleRow {...at<boolean>('alive', false)} label="Living line" words="tremble boil wiggle hand animation" title="The line trembles, as in a film drawn picture by picture">
            <Button size="sm" variant="ghost" title="The same mark, drawn a little differently" onClick={again}><Dices size={13} />Draw it again</Button>
          </ToggleRow>
        </>
      )}
      {!marks.length && !kinds.includes('ellipse') && <SliderRow {...at<number>('radius', 0)} label="Corners" words="round radius" min={0} max={200} limits={[0, 999]} step={1} unit="px" />}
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
