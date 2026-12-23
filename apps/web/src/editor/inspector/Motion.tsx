/** Ready-made movement: how clips come in, go out, and what they do in between. */
import { MOTIONS, clipEnd, exactFps, motionPreset, moveFits, type Clip, type CommandInput, type MotionRef } from '@cutroom/core';
import { Play, UnfoldHorizontal } from 'lucide-react';
import { liveEdit, run, useSequence, type Edit } from '../../state/project';
import { play, seek } from '../../state/transport';
import { IconButton } from '../../ui';
import { SelectRow, SliderRow, plain } from './fields';
import css from './inspector.module.css';
import { Section } from './section';

type Slot = 'in' | 'out' | 'loop';
const FIELDS = { in: 'motionIn', out: 'motionOut', loop: 'motionLoop' } as const;

/** Presets whose movement has no strength, such as a fade, leave the parameter out. */
const hasStrength = (id: string): boolean => (motionPreset(id)?.at.length ?? 0) > 1;

const nameOf = (ref: MotionRef | undefined): string | undefined => ref && motionPreset(ref.id)?.name;

export function MotionSection({ clips, open }: { clips: Clip[]; open?: boolean }) {
  const ids = clips.map((c) => c.id);
  const [first] = clips;
  const summary = [nameOf(first!.motionIn), nameOf(first!.motionLoop), nameOf(first!.motionOut)].filter(Boolean).join(', ');
  return (
    <Section id="motion" title="Motion" words="animate entrance exit camera move ken burns" open={open} summary={summary} changed={clips.some((c) => c.motionIn || c.motionOut || c.motionLoop)} onReset={() => run('set_motion', { clipIds: ids, in: null, out: null, loop: null })}>
      <Move clips={clips} slot="in" label="Comes in" words="entrance in animation" />
      <Move clips={clips} slot="loop" label="Meanwhile" words="loop camera move push zoom pan during" />
      <Move clips={clips} slot="out" label="Goes out" words="exit out animation" />
    </Section>
  );
}

function Move({ clips, slot, label, words }: { clips: Clip[]; slot: Slot; label: string; words: string }) {
  const fps = useSequence((s) => exactFps(s.fps));
  const refs = clips.map((c) => c[FIELDS[slot]]);
  const same = <T,>(values: T[]): T | null => (values.every((v) => v === values[0]) ? values[0]! : null);
  const id = same(refs.map((r) => r?.id ?? 'none'));
  const preset = id ? motionPreset(id) : undefined;
  const fitting = MOTIONS.filter((m) => (m.kind === 'inout') === (slot !== 'loop') && clips.every((c) => moveFits(m, c)));
  const options = [{ value: 'none', label: 'Nothing' }, ...fitting.map((m) => ({ value: m.id, label: m.name, about: m.kind === 'camera' ? `Camera move. ${m.about}` : m.about }))];

  const choose = (next: string) => run('set_motion', { clipIds: clips.map((c) => c.id), [slot]: next === 'none' ? null : { id: next } } as CommandInput<'set_motion'>);
  const adjust = (key: 'seconds' | 'strength', value: number) => liveEdit(`motion ${slot} ${key}`, clips.flatMap((clip, i): Edit[] => {
    const ref = refs[i];
    return ref ? [{ name: 'set_motion', input: { clipIds: [clip.id], [slot]: { id: ref.id, seconds: ref.duration / fps, strength: ref.strength, [key]: value } } as CommandInput<'set_motion'> }] : [];
  }));
  const cut = slot === 'loop' && preset?.kind === 'camera' && refs.some((r) => r?.part);
  const begin = () => run('set_motion', { clipIds: clips.map((c) => c.id), loop: { id: preset!.id, strength: refs[0]!.strength }, afresh: true });
  const show = () => {
    const [clip] = clips;
    const from = slot === 'out' ? clipEnd(clip!) - (clip!.motionOut?.duration ?? 0) - Math.round(fps / 3) : clip!.start;
    seek(Math.max(clip!.start, from));
    play();
  };

  return (
    <div className={css.slot}>
      <SelectRow label={label} words={words} options={options} property={plain(id, choose, () => {})} onReset={() => choose('none')}>
        {cut && <IconButton size="sm" label="It runs on over the cut. Let it begin and end with this clip instead" icon={<UnfoldHorizontal size={12} />} onClick={begin} />}
        <IconButton size="sm" label="Play it" icon={<Play size={12} />} disabled={!preset} onClick={show} />
      </SelectRow>
      {preset && preset.kind !== 'camera' && (
        <SliderRow
          label={slot === 'loop' ? 'One round' : 'Length'} words={`${words} duration seconds`} min={0.1} max={slot === 'loop' ? 8 : 2} limits={slot === 'loop' ? [0.1, 20] : [0.05, 5]} step={0.05} digits={2} unit="s"
          property={plain(same(refs.map((r) => r!.duration)) === null ? null : refs[0]!.duration / fps, (v: number) => adjust('seconds', v))} neutral={Math.max(1, Math.round(preset.seconds * fps)) / fps}
        />
      )}
      {preset && hasStrength(preset.id) && <SliderRow label="Strength" words={`${words} amount`} min={0} max={2} scale={100} unit="%" property={plain(same(refs.map((r) => r!.strength)), (v: number) => adjust('strength', v))} neutral={1} />}
    </div>
  );
}
