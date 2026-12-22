import type { Clip, MotionPreset } from '@cutroom/core';
import { Ban } from 'lucide-react';
import { useMemo } from 'react';
import { Segmented } from '../../../ui';
import { LivePicture } from '../LivePicture';
import { Card, Cards, Section } from '../parts';
import type { Still } from '../stage';
import { applyMotion, hasMotion, moves } from './apply';
import css from './effects.module.css';
import { SLOTS, findMoves } from './find';
import type { ShownProps } from './Looks';
import { TEXT_ONLY, motionScene, type Slot } from './scenes';
import { setEffects, useEffects } from './store';

export function Moves({ clips, still, query }: ShownProps) {
  const slot = useEffects((s) => s.slot);
  if (query) return SLOTS.map((s) => <Grid key={s.value} slot={s} clips={clips} still={still} query={query} />);
  return (
    <>
      <Segmented
        className={css.slots!} label="When the clip moves" value={slot} onChange={(value) => setEffects({ slot: value })}
        options={SLOTS.map((s) => ({ value: s.value, title: s.about, label: <>{s.label}{moves(clips, s.value) && <i title="In use on the clip" />}</> }))}
      />
      <Grid slot={SLOTS.find((s) => s.value === slot)!} clips={clips} still={still} query="" />
    </>
  );
}

function Grid({ slot, clips, still, query }: ShownProps & { slot: (typeof SLOTS)[number] }) {
  const found = findMoves(query, slot.value);
  const titles = clips.length > 0 && clips.every((c) => c.text);
  const title = clips.find((c) => c.text);
  if (!found.length) return null;
  return (
    <Section title={slot.title} about={query ? undefined : slot.about}>
      <Cards>
        {!query && <Card name="None" about={slot.none} on={clips.length > 0 && !moves(clips, slot.value)} onUse={() => applyMotion(clips, slot.value, null)}>{() => <Ban size={18} className={css.none} />}</Card>}
        {found.map((m) => (
          <Card
            key={m.id} name={m.name} about={TEXT_ONLY.has(m.id) && !titles ? `${m.about} Select a title to use it.` : m.about} disabled={TEXT_ONLY.has(m.id) && !titles}
            on={hasMotion(clips, slot.value, m.id)} onUse={() => applyMotion(clips, slot.value, m.id)} drag={() => ({ type: 'motion', id: m.id, ...(slot.value === 'out' ? { slot: 'out' } : {}) })}
          >
            {(active) => <Shown preset={m} slot={slot.value} still={still} title={title} active={active} />}
          </Card>
        ))}
      </Cards>
    </Section>
  );
}

function Shown({ preset, slot, still, title, active }: { preset: MotionPreset; slot: Slot; still: Still | null; title: Clip | undefined; active: boolean }) {
  const shown = useMemo(() => still && motionScene(preset, slot, still, title), [preset, slot, still, title]);
  return <LivePicture scene={shown && shown.scene} rest={shown?.rest ?? 0} length={shown?.length ?? 0} active={active} />;
}
