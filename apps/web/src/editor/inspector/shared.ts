/** Which effects several clips have in common, and how the numbers of effects are written. */
import type { AnimatableProperty, Clip, Effect, ParamDef } from '@cutroom/core';

export interface SharedEffect {
  type: string;
  /** How many of the same type come before it. */
  nth: number;
  on: { clip: Clip; effect: Effect }[];
}

/** The effects that every one of the clips has, paired by type: the second blur of one clip goes with the second blur of the others. */
export function sharedEffects(clips: Clip[]): SharedEffect[] {
  const [first] = clips;
  if (!first) return [];
  const ofType = (clip: Clip, type: string) => clip.effects.filter((e) => e.type === type);
  return first.effects.flatMap((effect) => {
    const nth = ofType(first, effect.type).indexOf(effect);
    const on = clips.flatMap((clip) => {
      const same = ofType(clip, effect.type)[nth];
      return same ? [{ clip, effect: same }] : [];
    });
    return on.length === clips.length ? [{ type: effect.type, nth, on }] : [];
  });
}

export interface Units {
  scale: number;
  step: number;
  unit?: string | undefined;
}

/** Shares are written in percent; everything else as it is stored. */
export const unitsOf = ({ unit, step = 0.01 }: Pick<ParamDef | AnimatableProperty, 'unit' | 'step'>): Units =>
  unit === 'x' || (!unit && step <= 0.01) ? { scale: 100, step, unit: '%' } : { scale: 1, step, unit: unit === 'stops' ? undefined : unit };
