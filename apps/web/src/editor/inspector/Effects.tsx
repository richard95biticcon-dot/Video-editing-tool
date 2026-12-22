/** The effects on the selected clips, in the order they are applied. */
import { EFFECTS, effectDef, type Clip, type CommandInput, type ParamDef } from '@cutroom/core';
import { Eye, EyeOff, GripVertical, Plus, X } from 'lucide-react';
import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { plural } from '../../lib/format';
import { dragPointer } from '../../lib/pointer';
import { beginGesture, cancelGesture, finishGesture, liveEdit, resetGesture, run, runEdits, updateGesture, type Edit } from '../../state/project';
import { useTransport } from '../../state/transport';
import { Button, IconButton } from '../../ui';
import { propertyEdits, valueNow, type Property } from '../properties';
import { sharedEffects, unitsOf, type SharedEffect } from './shared';
import { ChoiceRow, ColorRow, SelectRow, SliderRow, ToggleRow, plain, type Source, type Value } from './fields';
import { Finder } from './Finder';
import css from './inspector.module.css';
import { Group, Part, Section, openSection } from './section';

const FOUND = EFFECTS.map(({ id, name, group, about }) => ({ id, name, group, about }));

export function EffectsSection({ clips }: { clips: Clip[] }) {
  const shared = useMemo(() => sharedEffects(clips), [clips]);
  const ids = clips.map((c) => c.id);
  const total = clips.reduce((n, c) => n + c.effects.length, 0);
  const others = total - shared.length * clips.length;
  const add = (type: string) => {
    if (run('add_effect', { clipIds: ids, type })) openSection('effects');
  };
  return (
    <Section
      id="effects" title="Effects" words="filter blur glow grain" changed={total > 0} onReset={() => run('remove_effects', { clipIds: ids })} summary={shared.map((s) => effectDef(s.type)?.name).join(', ')}
      aside={<Finder label="Find an effect" items={() => FOUND} onPick={add} trigger={<IconButton size="sm" label="Add an effect" icon={<Plus size={14} />} />} />}
    >
      <Stack clips={clips} shared={shared} />
      {others > 0 && <Part words="effects"><p className={css.note}>{plural(others, 'more effect')} on only some of these clips.</p></Part>}
      {!total && (
        <Part words="add effect">
          <Finder label="Find an effect" items={() => FOUND} onPick={add} trigger={<Button size="sm" icon={<Plus size={13} />}>Add an effect</Button>} />
        </Part>
      )}
    </Section>
  );
}

function Stack({ clips, shared }: { clips: Clip[]; shared: SharedEffect[] }) {
  const list = useRef<HTMLDivElement>(null);
  const [lifted, setLifted] = useState<string | null>(null);
  const movable = clips.length === 1 && shared.length > 1;

  const lift = (index: number) => (event: ReactPointerEvent) => {
    const { clip, effect } = shared[index]!.on[0]!;
    const middles = [...list.current!.children].map((card) => card.getBoundingClientRect()).map((box) => box.top + box.height / 2);
    const done = (finish: () => void) => () => {
      finish();
      setLifted(null);
    };
    // The list holds the pointer, because the card itself changes places while it is dragged.
    dragPointer({ clientX: event.clientX, clientY: event.clientY, pointerId: event.pointerId, currentTarget: list.current }, {
      start: () => {
        beginGesture();
        setLifted(effect.id);
      },
      move: ({ y }) => {
        const to = middles.filter((middle, i) => i !== index && middle < y).length;
        if (to === index) resetGesture();
        else updateGesture('set_effect', { clipId: clip.id, effectId: effect.id, index: to });
      },
      end: done(finishGesture),
      cancel: done(cancelGesture),
    });
  };
  const step = (index: number) => (event: KeyboardEvent) => {
    const to = index + ({ ArrowUp: -1, ArrowDown: 1 }[event.key] ?? 0);
    if (to === index) return;
    event.preventDefault();
    event.stopPropagation();
    const { clip, effect } = shared[index]!.on[0]!;
    if (shared[to]) run('set_effect', { clipId: clip.id, effectId: effect.id, index: to });
  };

  return (
    <div ref={list}>
      {shared.map((entry, i) => {
        const { effect } = entry.on[0]!;
        return (
          <div key={effect.id} className={css.card} data-lifted={effect.id === lifted || undefined} data-off={!effect.enabled || undefined}>
            <EffectCard
              clips={clips} entry={entry}
              grip={movable && <IconButton size="sm" className={css.grip} label="Drag to change the order, or use the arrow keys" icon={<GripVertical size={13} />} onPointerDown={lift(i)} onKeyDown={step(i)} />}
            />
          </div>
        );
      })}
    </div>
  );
}

function EffectCard({ clips, entry, grip }: { clips: Clip[]; entry: SharedEffect; grip: ReactNode }) {
  const { type, nth, on } = entry;
  const def = effectDef(type);
  if (!def) return null;
  const { enabled } = on[0]!.effect;
  const each = (title: string, input: Omit<CommandInput<'set_effect'>, 'clipId' | 'effectId'>) =>
    runEdits(title, on.map(({ clip, effect }): Edit => ({ name: 'set_effect', input: { clipId: clip.id, effectId: effect.id, ...input } })));
  const changed = on.some(({ clip, effect }) => def.params.some((p) => effect.params[p.key] !== p.default || clip.keyframes[`effects.${effect.id}.${p.key}`]?.length));
  return (
    <Group
      id={`fx.${type}.${nth}`} title={def.name} about={def.about} open changed={changed} onReset={() => each(`Reset ${def.name.toLowerCase()}`, { params: Object.fromEntries(def.params.map((p) => [p.key, p.default])) })}
      aside={
        <>
          <IconButton size="sm" label={enabled ? 'Turn off' : 'Turn on'} icon={enabled ? <Eye size={13} /> : <EyeOff size={13} />} onClick={() => each(enabled ? 'Effect off' : 'Effect on', { enabled: !enabled })} />
          <IconButton size="sm" label={`Remove ${def.name.toLowerCase()}`} icon={<X size={13} />} onClick={() => runEdits('Remove effect', on.map(({ clip, effect }): Edit => ({ name: 'remove_effects', input: { clipIds: [clip.id], effectId: effect.id } })))} />
          {grip}
        </>
      }
    >
      {def.params.map((param) => <ParamRow key={param.key} param={param} clips={clips} entry={entry} />)}
    </Group>
  );
}

/** One setting of an effect that several clips have. Each clip has its own copy with its own id, so one path cannot stand for all of them. */
function useTogether({ type, nth, on }: SharedEffect, key: string): Property<Value> {
  const paths = on.map(({ effect }) => `effects.${effect.id}.${key}`);
  const frame = useTransport((s) => (on.some(({ clip }, i) => clip.keyframes[paths[i]!]?.length) ? s.frame : 0));
  const values = on.map(({ clip }, i) => valueNow(clip, paths[i]!, frame));
  const same = values.every((v) => v === values[0]);
  return plain<Value>(same ? (values[0] ?? null) : null, (value) => liveEdit(`${type} ${nth} ${key}`, on.flatMap(({ clip }, i) => propertyEdits([clip.id], paths[i]!, value))));
}

function ParamRow({ param, clips, entry }: { param: ParamDef; clips: Clip[]; entry: SharedEffect }) {
  const { key, label, type, options = [], min = 0, max = 1 } = param;
  const together = useTogether(entry, key);
  const where = clips.length > 1 ? { property: together } : { clips, path: `effects.${entry.on[0]!.effect.id}.${key}` };
  const source = <T extends Value>() => ({ ...where, neutral: param.default, label }) as unknown as Source<T> & { label: string };
  switch (type) {
    case 'number':
      return <SliderRow {...source<number>()} min={min} max={max} {...unitsOf(param)} />;
    case 'color':
      return <ColorRow {...source<string>()} alpha={false} />;
    case 'toggle':
      return <ToggleRow {...source<boolean>()} />;
    case 'select':
      return options.length < 4 ? <ChoiceRow {...source<string>()} options={options} /> : <SelectRow {...source<string>()} options={options} />;
  }
}
