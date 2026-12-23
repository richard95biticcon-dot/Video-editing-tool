/** What a click on a card does to the clips. A second click takes it off again. */
import { effectDef, motionPreset, type Clip, type CommandInput } from '@cutroom/core';
import { run, runTogether, select } from '../../../state/project';
import { openSection } from '../../inspector/section';
import { addEffect } from '../../preview/place';
import { nothingChosen, spot } from '../subject';
import type { Slot } from './scenes';

const idsOf = (clips: Clip[]): string[] => clips.map((c) => c.id);
const all = (clips: Clip[], has: (clip: Clip) => boolean): boolean => clips.length > 0 && clips.every(has);

export const hasLook = (clips: Clip[], id: string | null): boolean => all(clips, (c) => c.color.lut === id);
export function applyLook(clips: Clip[], id: string | null): void {
  if (!clips.length) nothingChosen();
  else run('set_color', { clipIds: idsOf(clips), lut: hasLook(clips, id) ? null : id, enabled: true });
}

const carries = (type: string) => (clip: Clip): boolean => clip.effects.some((e) => e.type === type);
export const hasEffect = (clips: Clip[], type: string): boolean => all(clips, carries(type));
export function applyEffect(clips: Clip[], type: string): void {
  if (!clips.length) return nothingChosen();
  if (hasEffect(clips, type)) return void run('remove_effects', { clipIds: idsOf(clips), type });
  // Clips that carry it already keep theirs, with its settings.
  addEffect(idsOf(clips.filter((c) => !carries(type)(c))), type);
}

/** On an adjustment layer, so that everything below it changes: for the marked range, or from the playhead on. */
export function effectOverAll(type: string): void {
  let layer = '';
  const done = runTogether(`${effectDef(type)!.name} over everything`, (options) => {
    layer = run('add_adjustment', spot(), options)!.output.clipId;
    run('add_effect', { clipIds: [layer], type }, options);
  });
  if (!done) return;
  select([layer]);
  openSection('effects');
}

const refOf = (clip: Clip, slot: Slot) => (slot === 'in' ? clip.motionIn : slot === 'out' ? clip.motionOut : clip.motionLoop);
export const hasMotion = (clips: Clip[], slot: Slot, id: string): boolean => all(clips, (c) => refOf(c, slot)?.id === id);

/** Whether any of the clips moves in this way. Loops and camera moves share one place on a clip, so only one of the two can be true of it. */
export const moves = (clips: Clip[], slot: Slot): boolean => clips.some((clip) => {
  const kind = motionPreset(refOf(clip, slot)?.id ?? '')?.kind;
  return kind === (slot === 'loop' || slot === 'camera' ? slot : 'inout');
});

export function applyMotion(clips: Clip[], slot: Slot, id: string | null): void {
  if (!clips.length) {
    nothingChosen();
    return;
  }
  const next = id && !hasMotion(clips, slot, id) ? { id } : null;
  // Taking away the loop must leave a camera move alone, and the other way round.
  const changed = next ? clips : clips.filter((c) => moves([c], slot));
  if (!changed.length) return;
  const input = { clipIds: idsOf(changed), [slot === 'camera' ? 'loop' : slot]: next } as CommandInput<'set_motion'>;
  if (run('set_motion', input) && next) openSection('motion');
}
