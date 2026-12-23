import type { ParamDef } from './effects';
import type { Transition } from './types';

export interface TransitionDef {
  id: string;
  name: string;
  group: 'Soft' | 'Wipe' | 'Move' | 'Energy';
  about: string;
  /** Seconds. */
  seconds: number;
  params: ParamDef[];
  /** The sound changes over at the cut itself. What lies beyond it was cut out on purpose and must not be heard again. */
  cutsSound?: true;
}

const direction: ParamDef = {
  key: 'direction', label: 'Direction', type: 'select', default: 'left',
  options: [{ value: 'left', label: 'Left' }, { value: 'right', label: 'Right' }, { value: 'up', label: 'Up' }, { value: 'down', label: 'Down' }],
};

export const TRANSITIONS: TransitionDef[] = [
  { id: 'dissolve', name: 'Cross dissolve', group: 'Soft', about: 'Time passing or a gentle change of idea.', seconds: 0.5, params: [] },
  { id: 'dip', name: 'Dip to colour', group: 'Soft', about: 'A full stop between sections.', seconds: 0.6, params: [{ key: 'color', label: 'Colour', type: 'color', default: '#000000' }] },
  { id: 'blur', name: 'Blur through', group: 'Soft', about: 'Soft focus change between similar shots.', seconds: 0.4, params: [] },
  { id: 'smooth', name: 'Smooth cut', group: 'Soft', about: 'Hides a jump inside one shot: whoever moved glides across the cut, and the sound changes at it.', seconds: 0.25, params: [], cutsSound: true },
  { id: 'luma', name: 'Light sweep', group: 'Soft', about: 'Brightest parts of the next shot arrive first.', seconds: 0.6, params: [] },

  { id: 'wipe', name: 'Wipe', group: 'Wipe', about: 'A moving edge; the clearest before/after device.', seconds: 0.5, params: [direction, { key: 'softness', label: 'Softness', type: 'number', default: 0.02, min: 0, max: 0.5, step: 0.01 }] },
  { id: 'iris', name: 'Iris', group: 'Wipe', about: 'Opens as a circle; reveals and comedy.', seconds: 0.5, params: [] },
  { id: 'clock', name: 'Clock wipe', group: 'Wipe', about: 'Sweeps round; time and countdowns.', seconds: 0.6, params: [] },
  { id: 'doors', name: 'Doors', group: 'Wipe', about: 'Splits open from the middle.', seconds: 0.45, params: [{ ...direction, label: 'Axis', default: 'horizontal', options: [{ value: 'horizontal', label: 'Horizontal' }, { value: 'vertical', label: 'Vertical' }] }] },

  { id: 'push', name: 'Push', group: 'Move', about: 'The next shot shoves this one out; lists and steps.', seconds: 0.4, params: [direction] },
  { id: 'slide', name: 'Slide over', group: 'Move', about: 'The next shot covers this one.', seconds: 0.4, params: [direction] },
  { id: 'zoom', name: 'Zoom through', group: 'Move', about: 'Punches in and lands on the next shot.', seconds: 0.35, params: [] },
  { id: 'spin', name: 'Spin', group: 'Move', about: 'Rotational whirl; outfit and scene changes.', seconds: 0.4, params: [] },

  { id: 'whip', name: 'Whip pan', group: 'Energy', about: 'Fast smeared pan; hides a cut and lifts pace.', seconds: 0.3, params: [direction] },
  { id: 'flash', name: 'Flash', group: 'Energy', about: 'One white hit on the cut; reveals and beat drops.', seconds: 0.25, params: [] },
  { id: 'glitch', name: 'Glitch', group: 'Energy', about: 'Digital tear between shots; tech and gaming.', seconds: 0.3, params: [] },
  { id: 'burn', name: 'Film burn', group: 'Energy', about: 'Warm flare washes across the cut.', seconds: 0.6, params: [] },
  { id: 'pixel', name: 'Pixel melt', group: 'Energy', about: 'Breaks into blocks and reforms.', seconds: 0.45, params: [] },
];

export const transitionDef = (id: string): TransitionDef | undefined => TRANSITIONS.find((t) => t.id === id);

export function makeTransition(type: string, frames: number, fields: Partial<Transition> = {}): Transition {
  const def = transitionDef(type);
  return {
    type,
    duration: frames,
    align: 'center',
    ease: 'inOut',
    ...fields,
    params: { ...Object.fromEntries((def?.params ?? []).map((p) => [p.key, p.default])), ...fields.params },
  };
}
