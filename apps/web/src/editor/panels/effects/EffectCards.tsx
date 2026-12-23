import { AIRY, EFFECTS, type Clip, type EffectDef } from '@cutroom/core';
import { Layers } from 'lucide-react';
import { useMemo } from 'react';
import { useProjectStore } from '../../../state/project';
import { Tip } from '../../../ui';
import { LivePicture } from '../LivePicture';
import { Card, Cards, Section } from '../parts';
import type { Still } from '../stage';
import { useLayers } from '../subject';
import { effectOverAll, hasEffect, toggleEffect, wearing } from './apply';
import { findEffects } from './find';
import type { ShownProps } from './Looks';
import { effectScene } from './scenes';

const GROUPS = [...new Set(EFFECTS.map((e) => e.group))];
const ABOUT: Partial<Record<EffectDef['group'], string>> = { Atmosphere: 'Goes over the whole video, on a layer of its own. With clips selected, only on those.' };

/** Every effect by group. With the pointer on a card its main setting comes up from nothing, so one sees what it changes. */
export function EffectCards({ clips, still, query }: ShownProps) {
  const found = findEffects(query);
  if (query) return found.length ? <Section title="Effects"><Grid defs={found} clips={clips} still={still} /></Section> : null;
  return GROUPS.map((group) => <Section key={group} title={group} about={ABOUT[group]} fold={`effects ${group}`}><Grid defs={found.filter((e) => e.group === group)} clips={clips} still={still} /></Section>);
}

function Grid({ defs, clips, still }: { defs: EffectDef[]; clips: Clip[]; still: Still | null }) {
  const layers = useLayers();
  const chosen = useProjectStore((s) => s.selection.length > 0);
  return (
    <Cards>
      {defs.map((def) => (
        <Card
          key={def.id} name={def.name} about={def.about} on={hasEffect(wearing(def.id, clips, layers, chosen), def.id)} onUse={() => toggleEffect(def.id, clips)} drag={() => ({ type: 'effect', id: def.id })}
          tools={AIRY.has(def.id) ? undefined : <Tip label="Put it over everything, on a layer of its own"><button type="button" aria-label={`${def.name} over everything`} onClick={() => effectOverAll(def.id)}><Layers size={13} /></button></Tip>}
        >
          {(active) => <Shown def={def} still={still} active={active} />}
        </Card>
      ))}
    </Cards>
  );
}

function Shown({ def, still, active }: { def: EffectDef; still: Still | null; active: boolean }) {
  const shown = useMemo(() => still && effectScene(def, still), [def, still]);
  return <LivePicture scene={shown && shown.scene} rest={shown?.rest ?? 0} length={shown?.length ?? 0} active={active} />;
}
