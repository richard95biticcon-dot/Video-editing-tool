import { EFFECTS, type Clip, type EffectDef } from '@cutroom/core';
import { Layers } from 'lucide-react';
import { useMemo } from 'react';
import { Tip } from '../../../ui';
import { LivePicture } from '../LivePicture';
import { Card, Cards, Section } from '../parts';
import type { Still } from '../stage';
import { applyEffect, effectOverAll, hasEffect } from './apply';
import { findEffects } from './find';
import type { ShownProps } from './Looks';
import { effectScene } from './scenes';

const GROUPS = [...new Set(EFFECTS.map((e) => e.group))];

/** Every effect by group. With the pointer on a card its main setting comes up from nothing, so one sees what it changes. */
export function EffectCards({ clips, still, query }: ShownProps) {
  const found = findEffects(query);
  if (query) return found.length ? <Section title="Effects"><Grid defs={found} clips={clips} still={still} /></Section> : null;
  return GROUPS.map((group) => <Section key={group} title={group} fold={`effects ${group}`}><Grid defs={found.filter((e) => e.group === group)} clips={clips} still={still} /></Section>);
}

const Grid = ({ defs, clips, still }: { defs: EffectDef[]; clips: Clip[]; still: Still | null }) => (
  <Cards>
    {defs.map((def) => (
      <Card
        key={def.id} name={def.name} about={def.about} on={hasEffect(clips, def.id)} onUse={() => applyEffect(clips, def.id)} drag={() => ({ type: 'effect', id: def.id })}
        tools={<Tip label="Put it over everything, on a layer of its own"><button type="button" aria-label={`${def.name} over everything`} onClick={() => effectOverAll(def.id)}><Layers size={13} /></button></Tip>}
      >
        {(active) => <Shown def={def} still={still} active={active} />}
      </Card>
    ))}
  </Cards>
);

function Shown({ def, still, active }: { def: EffectDef; still: Still | null; active: boolean }) {
  const shown = useMemo(() => still && effectScene(def, still), [def, still]);
  return <LivePicture scene={shown && shown.scene} rest={shown?.rest ?? 0} length={shown?.length ?? 0} active={active} />;
}
