import type { Asset, Clip } from '@cutroom/core';
import { Plus, TriangleAlert } from 'lucide-react';
import { useMemo } from 'react';
import { Button, Row, SliderNumber } from '../../../ui';
import { useProperty } from '../../properties';
import { LivePicture } from '../LivePicture';
import { Card, Cards, Section } from '../parts';
import type { Still } from '../stage';
import { applyLook, hasLook } from './apply';
import css from './effects.module.css';
import { findLooks, findOwnLooks } from './find';
import { lookScene } from './scenes';
import { addTables, useOwnLooks, useTable } from './tables';

export interface ShownProps {
  clips: Clip[];
  /** The picture on the cards. Null while it loads. */
  still: Still | null;
  query: string;
}

/** Built-in looks and the person's own, each on the picture of the clip with the corrections it has already. */
export function Looks({ clips, still, query }: ShownProps) {
  const own = findOwnLooks(query, useOwnLooks());
  const found = findLooks(query);
  const grade = clips[0]?.color;
  if (query && !own.length && !found.length) return null;
  return (
    <>
      <Section title={query ? 'Looks' : 'Built in'}>
        {!query && <Strength clips={clips} />}
        <Cards>
          {!query && <Card name="None" about="The picture as it was filmed, with your own corrections." on={hasLook(clips, null)} onUse={() => applyLook(clips, null)}>{() => <Graded still={still} grade={grade} id={null} />}</Card>}
          {found.map(({ id, name, use }) => (
            <Card key={id} name={name} about={`${use}.`} on={hasLook(clips, id)} onUse={() => applyLook(clips, id)} drag={() => ({ type: 'look', id })}>
              {() => <Graded still={still} grade={grade} id={id} />}
            </Card>
          ))}
        </Cards>
      </Section>
      {(!query || own.length > 0) && (
        <Section
          title="From .cube files" count={own.length} action={<Button size="sm" variant="ghost" icon={<Plus size={13} />} onClick={addTables}>Add a .cube file</Button>}
          about={own.length ? undefined : 'Looks bought or made elsewhere come as .cube files, also called LUTs.'}
        >
          {own.length > 0 && <Cards>{own.map((asset) => <OwnLook key={asset.id} asset={asset} clips={clips} still={still} />)}</Cards>}
        </Section>
      )}
    </>
  );
}

function Graded({ still, grade, id }: { still: Still | null; grade: Clip['color'] | undefined; id: string | null }) {
  const shown = useMemo(() => still && lookScene(still, grade, id), [still, grade, id]);
  return <LivePicture scene={shown && shown.scene} rest={0} length={0} active={false} />;
}

function OwnLook({ asset, clips, still }: { asset: Asset; clips: Clip[]; still: Still | null }) {
  const table = useTable(asset);
  const broken = typeof table === 'string';
  const grade = clips[0]?.color;
  const shown = useMemo(() => (still && table && typeof table !== 'string' ? lookScene(still, grade, asset.id, { asset, table }) : null), [still, grade, asset, table]);
  const name = asset.name.replace(/\.cube$/i, '');
  return (
    <Card name={name} about={broken ? table : 'A look from a file in this project.'} disabled={broken} on={hasLook(clips, asset.id)} onUse={() => applyLook(clips, asset.id)} drag={() => ({ type: 'look', id: asset.id })}>
      {() => (broken ? <TriangleAlert size={16} className={css.broken} /> : <LivePicture scene={shown && shown.scene} rest={0} length={0} active={false} />)}
    </Card>
  );
}

function Strength({ clips }: { clips: Clip[] }) {
  const { value, set, done } = useProperty(clips, 'color.lutMix');
  const used = clips.some((c) => c.color.lut);
  return (
    <div className={css.strength} data-off={!used || undefined}>
      <Row label="Strength" title={used ? 'How much of the look is mixed in' : 'Choose a look first'}>
        <SliderNumber value={used ? value : 1} min={0} max={1} scale={100} unit="%" onChange={set} onDone={done} label="Strength of the look" disabled={!used} />
      </Row>
    </div>
  );
}
