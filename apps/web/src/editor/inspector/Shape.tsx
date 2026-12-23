/** What shapes, marks drawn by hand and colour cards are made of. */
import { DRAWN, SHAPE_NAMES, drawnMark, type Clip } from '@cutroom/core';
import { Dices } from 'lucide-react';
import { runEdits, useSequence } from '../../state/project';
import { Button } from '../../ui';
import { setProperty } from '../properties';
import { ColorRow, Line, PairRow, SelectRow, SliderRow, ToggleRow, type Source } from './fields';
import css from './inspector.module.css';
import { Part, Section } from './section';
import { FillRows } from './TextStyle';

const PLAIN = Object.entries(SHAPE_NAMES).filter(([id]) => !drawnMark(id) && id !== 'route').map(([value, label]) => ({ value, label, group: 'Plain' }));
const KINDS = [...PLAIN, ...DRAWN.map((m) => ({ value: m.id as string, label: m.name, about: m.about, group: 'Drawn by hand' }))];

export function ShapeSection({ clips }: { clips: Clip[] }) {
  const width = useSequence((s) => s.width);
  const height = useSequence((s) => s.height);
  const kinds = clips.map((c) => c.shape!.shape);
  const [kind] = kinds;
  const marks = kinds.map(drawnMark).filter((m) => m !== undefined);
  const drawn = marks.length === kinds.length;
  const route = kinds.every((k) => k === 'route');
  const at = <T extends string | number | boolean>(path: string, neutral?: T): Source<T> => ({ clips, path: `shape.${path}`, neutral });
  const range = { min: 0.001, max: 3, step: 0.001, digits: 0, unit: 'px' };
  const again = () => runEdits('Draw it again', clips.map((c) => setProperty([c.id], 'shape.hand', ((c.shape!.hand ?? 1) % 9999) + 1)));
  return (
    <Section id="shape" title={kinds.every((k) => k === kind) ? SHAPE_NAMES[kind!] : drawn ? 'Marks' : 'Shapes'} words="shape" open>
      {!kinds.includes('route') && <SelectRow {...at<string>('shape')} label="Shape" words="kind mark drawn hand rectangle ellipse circle triangle line arrow star" options={KINDS} />}
      {route && <RouteRows clips={clips} />}
      <PairRow label="Size" words="width height" clips={clips} items={[{ path: 'shape.width', prefix: 'W', label: 'Width', scale: width, ...range }, { path: 'shape.height', prefix: 'H', label: 'Height', scale: height, ...range }]} />
      <FillRows fill={at<string>('fill')} fillTo={at<string>('fillTo')} ends={kinds.every((k) => k === 'progress') ? ['left', 'right'] : ['top', 'bottom']} />
      {(drawn || route) && (
        <>
          <SliderRow {...at<number>('thickness', marks[0]?.thickness ?? 12)} label="Thickness" words="pen line width stroke" min={2} max={marks.some((m) => m.id === 'highlighter') ? 200 : 60} limits={[0.5, 300]} step={0.5} digits={1} unit="px" />
          <SliderRow {...at<number>('drawn', 1)} label="Drawn" words="how much progress reveal" title="How much of the line is there. Set keyframes to draw it at your own pace" min={0} max={1} scale={100} unit="%" />
        </>
      )}
      {drawn && (
        <ToggleRow {...at<boolean>('alive', false)} label="Living line" words="tremble boil wiggle hand animation" title="The line trembles, as in a film drawn picture by picture">
          <Button size="sm" variant="ghost" title="The same mark, drawn a little differently" onClick={again}><Dices size={13} />Draw it again</Button>
        </ToggleRow>
      )}
      {!marks.length && !route && !kinds.includes('ellipse') && <SliderRow {...at<number>('radius', 0)} label="Corners" words="round radius" min={0} max={200} limits={[0, 999]} step={1} unit="px" />}
      <SliderRow {...at<number>('stroke.width', 0)} label="Outline" words="stroke border width" min={0} max={40} limits={[0, 80]} step={1} unit="px" />
      <ColorRow {...at<string>('stroke.color')} label="Outline colour" words="stroke border" />
    </Section>
  );
}

const WAYS = [{ value: 'curved', label: 'Curved' }, { value: 'straight', label: 'Straight' }, { value: 'arch', label: 'Arches, like flights' }];
const LINES = [{ value: 'dashed', label: 'Dashed' }, { value: 'dotted', label: 'Dotted' }, { value: 'solid', label: 'Solid' }];
const TRAVELLERS = [{ value: 'plane', label: 'Plane' }, { value: 'car', label: 'Car' }, { value: 'train', label: 'Train' }, { value: 'boat', label: 'Boat' }, { value: 'pin', label: 'Pin' }, { value: 'dot', label: 'Dot' }, { value: 'none', label: 'Nothing' }];

/** What a way over a map looks like. Its places are moved on the picture. */
function RouteRows({ clips }: { clips: Clip[] }) {
  const at = <T extends string | boolean>(path: string): Source<T> => ({ clips, path: `shape.route.${path}` });
  return (
    <>
      <Part words="route places"><p className={css.note}>Drag its places on the picture. Press on the line to add one.</p></Part>
      <SelectRow {...at<string>('traveller')} label="On its way" words="route traveller vehicle plane car train boat pin dot icon" options={TRAVELLERS} />
      <SelectRow {...at<string>('way')} label="Way" words="route curved straight arch flight" options={WAYS} />
      <SelectRow {...at<string>('line')} label="Line" words="route dashed dotted solid" options={LINES} />
      <ToggleRow {...at<boolean>('stops')} label="Places" words="route dots stops" title="A dot at every place the line has reached" />
      <ToggleRow {...at<boolean>('ahead')} label="Way ahead" words="route preview faint" title="What is still ahead can be seen faintly from the start" />
    </>
  );
}

export function CardSection({ clips }: { clips: Clip[] }) {
  return (
    <Section id="card" title="Colour card" words="solid background" open>
      <ColorRow clips={clips} path="fill" label="Colour" words="fill" />
    </Section>
  );
}
