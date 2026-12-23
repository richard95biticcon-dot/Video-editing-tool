/** The effects on the selected clips, in the order they are applied. */
import { EFFECTS, PLACED, effectDef, type Clip, type CommandInput, type Effect, type ParamDef } from '@cutroom/core';
import { Eye, EyeOff, GripVertical, Plus, SquareDashedMousePointer, X } from 'lucide-react';
import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { plural } from '../../lib/format';
import { dragPointer } from '../../lib/pointer';
import { SaveThis } from '../../shelf';
import { beginGesture, cancelGesture, finishGesture, liveEdit, resetGesture, run, runEdits, updateGesture, type Edit } from '../../state/project';
import { useTransport } from '../../state/transport';
import { setView, useView } from '../../state/view';
import { Button, IconButton } from '../../ui';
import { addEffect, showPlace, usePlaced } from '../preview/place';
import { propertyEdits, valueNow, type Property } from '../properties';
import { PairRow, plain, type PairItem, type Value } from './fields';
import { Finder } from './Finder';
import css from './inspector.module.css';
import { ParamRow } from './Param';
import { Group, Part, Section } from './section';
import { sharedEffects, type SharedEffect } from './shared';

const FOUND = EFFECTS.map(({ id, name, group, about }) => ({ id, name, group, about }));

export function EffectsSection({ clips }: { clips: Clip[] }) {
  const shared = useMemo(() => sharedEffects(clips), [clips]);
  const ids = clips.map((c) => c.id);
  const total = clips.reduce((n, c) => n + c.effects.length, 0);
  const others = total - shared.length * clips.length;
  const add = (type: string) => addEffect(ids, type);
  return (
    <Section
      id="effects" title="Effects" words="filter blur glow grain" changed={total > 0} onReset={() => run('remove_effects', { clipIds: ids })} summary={shared.map((s) => effectDef(s.type)?.name).join(', ')}
      aside={<>{total > 0 && <SaveThis small kind="effects" />}<Finder label="Find an effect" items={() => FOUND} onPick={add} trigger={<IconButton size="sm" label="Add an effect" icon={<Plus size={14} />} />} /></>}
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
  // Several clips have their places in different pictures, so there each number has a line of its own.
  const placed = PLACED.has(type) && clips.length === 1;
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
      {def.params.filter((param) => !placed || !WHERE.has(param.key)).map((param) => <EffectParam key={param.key} param={param} clips={clips} entry={entry} />)}
      {placed && <Where clips={clips} effect={on[0]!.effect} turn={def.params.find((p) => p.key === 'turn')!} />}
    </Group>
  );
}

const WHERE = new Set(['x', 'y', 'width', 'height', 'turn']);

/** Where an effect works that changes one place of the picture: in numbers, or as a box on the picture. */
function Where({ clips, effect, turn }: { clips: Clip[]; effect: Effect; turn: ParamDef }) {
  const [clip] = clips;
  const chosen = usePlaced((s) => s.effectId === effect.id);
  const shown = useView((s) => s.overlay === 'place') && chosen;
  const path = (key: string) => `effects.${effect.id}.${key}`;
  const item = (key: string, prefix: string, label: string, min: number, max: number): PairItem => ({ path: path(key), prefix, label, min, max, step: 0.001, scale: 100, unit: '%', digits: 1 });
  return (
    <>
      {!clip!.surface && (
        <Part words="place position where centre size">
          <Button size="sm" block icon={<SquareDashedMousePointer size={13} />} aria-pressed={shown} onClick={() => (shown ? setView({ overlay: 'transform' }) : showPlace(clip!.id, effect.id))}>{shown ? 'Done' : 'Place it on the picture'}</Button>
        </Part>
      )}
      <PairRow clips={clips} label="Centre" words="place position where" items={[item('x', 'X', 'Centre X', -0.5, 1.5), item('y', 'Y', 'Centre Y', -0.5, 1.5)]} />
      <PairRow clips={clips} label="Size" words="place width height" items={[item('width', 'W', 'Width', 0, 2), item('height', 'H', 'Height', 0, 2)]} />
      <ParamRow param={turn} from={{ clips, path: path('turn') }} />
    </>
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

function EffectParam({ param, clips, entry }: { param: ParamDef; clips: Clip[]; entry: SharedEffect }) {
  const together = useTogether(entry, param.key);
  return <ParamRow param={param} from={clips.length > 1 ? { property: together } : { clips, path: `effects.${entry.on[0]!.effect.id}.${param.key}` }} />;
}
