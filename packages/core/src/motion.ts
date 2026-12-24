import { drawsItself } from './drawn';
import { ease } from './ease';
import type { Clip, MotionRef } from './types';

/** Offsets a motion adds on top of the clip's own transform. Neutral values change nothing. */
export interface MotionState {
  /** Canvas fractions. */
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
  /** Reference pixels. */
  blur: number;
  /** 0..1 of the clip revealed left to right. */
  wipe: number;
  /** 0..1 of the text shown, by character or by word. */
  chars: number;
  words: number;
  /** 0..1 of a mark drawn by hand that is on the paper. */
  drawn: number;
  pan?: Pan;
}

/** A slow move across a picture. How far it goes depends on how much of it lies outside the frame, which only `layerBox` knows. */
export interface Pan {
  axis: 'x' | 'y';
  /** Where it stands on its way, from −0.5 to 0.5. */
  at: number;
  /** Lengths of the frame it goes in any case, which is in x and y already, and at the most. */
  least: number;
  most: number;
}

export const STILL: Readonly<MotionState> = { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, blur: 0, wipe: 1, chars: 1, words: 1, drawn: 1 };

export interface MotionPreset {
  id: string;
  name: string;
  kind: 'inout' | 'loop' | 'camera';
  about: string;
  /** Seconds. For loops the period; camera moves always span the whole clip. */
  seconds: number;
  /** What a clip must have for this to be seen on it: letters, or a line drawn by hand. */
  needs?: 'letters' | 'mark';
  /**
   * inout: p runs 0 (absent) to 1 (settled); exits play it backwards.
   * loop: p is the phase 0..1 within one period. camera: p is progress through the clip, which is `seconds` long.
   */
  at: (p: number, strength: number, seconds?: number) => Partial<MotionState>;
}

const fadeQuick = (p: number) => Math.min(1, p * 2.5);
const wave = (p: number) => Math.sin(p * Math.PI * 2);

/** Lengths of the frame that a pan covers in a second. Any faster, and nobody sees what goes by. */
const PACE = 0.3;
/** The picture goes the other way than the camera: `way` is 1 when it moves to the right or down. */
const pan = (axis: Pan['axis'], way: 1 | -1): MotionPreset['at'] => (p, s, seconds = 0) => {
  const [at, least] = [(p - 0.5) * way, 0.08 * s];
  return { ...(axis === 'x' ? { x: at * least } : { y: at * least }), scale: 1 + 0.09 * s, pan: { axis, at, least, most: PACE * seconds * s } };
};

/** How much larger a punch in at full strength makes its clip. */
export const PUNCH = 0.16;

export const MOTIONS: MotionPreset[] = [
  { id: 'fade', name: 'Fade', kind: 'inout', about: 'Neutral, never distracts.', seconds: 0.3, at: (p) => ({ opacity: p }) },
  { id: 'pop', name: 'Pop', kind: 'inout', about: 'Scales up with a small overshoot; stickers, prices, headlines.', seconds: 0.35, at: (p, s) => ({ scale: 1 + (ease('back', p) - 1) * 0.55 * s, opacity: fadeQuick(p) }) },
  { id: 'slam', name: 'Slam', kind: 'inout', about: 'Lands from large to size; statements on a beat.', seconds: 0.22, at: (p, s) => ({ scale: 1 + (1 - ease('expo', p)) * 1.6 * s, opacity: fadeQuick(p), blur: (1 - p) * 14 * s }) },
  { id: 'slide-up', name: 'Slide up', kind: 'inout', about: 'Rises into place.', seconds: 0.35, at: (p, s) => ({ y: (1 - ease('out', p)) * 0.12 * s, opacity: fadeQuick(p) }) },
  { id: 'slide-down', name: 'Slide down', kind: 'inout', about: 'Drops into place.', seconds: 0.35, at: (p, s) => ({ y: -(1 - ease('out', p)) * 0.12 * s, opacity: fadeQuick(p) }) },
  { id: 'slide-right', name: 'Slide from left', kind: 'inout', about: 'Enters moving right; reads naturally for lists.', seconds: 0.35, at: (p, s) => ({ x: -(1 - ease('out', p)) * 0.35 * s, opacity: fadeQuick(p) }) },
  { id: 'slide-left', name: 'Slide from right', kind: 'inout', about: 'Enters moving left.', seconds: 0.35, at: (p, s) => ({ x: (1 - ease('out', p)) * 0.35 * s, opacity: fadeQuick(p) }) },
  { id: 'fly-in', name: 'Fly in', kind: 'inout', about: 'Product shoots in from below the frame.', seconds: 0.5, at: (p, s) => ({ y: (1 - ease('back', p)) * 0.9 * s }) },
  { id: 'drop', name: 'Drop and bounce', kind: 'inout', about: 'Falls and bounces; playful products.', seconds: 0.7, at: (p, s) => ({ y: -(1 - ease('bounce', p)) * 0.6 * s, opacity: fadeQuick(p * 2) }) },
  { id: 'zoom', name: 'Zoom', kind: 'inout', about: 'Grows from nothing, no overshoot.', seconds: 0.4, at: (p) => ({ scale: Math.max(0.001, ease('out', p)), opacity: fadeQuick(p) }) },
  { id: 'spin', name: 'Spin in', kind: 'inout', about: 'Quarter turn while scaling.', seconds: 0.45, at: (p, s) => ({ rotation: (1 - ease('out', p)) * -90 * s, scale: Math.max(0.001, ease('out', p)), opacity: fadeQuick(p) }) },
  { id: 'blur', name: 'Focus in', kind: 'inout', about: 'Resolves from blur; premium and calm.', seconds: 0.45, at: (p, s) => ({ blur: (1 - ease('out', p)) * 40 * s, opacity: fadeQuick(p) }) },
  { id: 'wipe', name: 'Wipe on', kind: 'inout', about: 'Uncovers left to right; underlines and bars.', seconds: 0.4, at: (p) => ({ wipe: ease('inOut', p) }) },
  { id: 'write', name: 'Typewriter', kind: 'inout', about: 'Text only: letter by letter.', seconds: 0.9, needs: 'letters', at: (p) => ({ chars: p }) },
  { id: 'words', name: 'Word by word', kind: 'inout', about: 'Text only: one word at a time.', seconds: 0.8, needs: 'letters', at: (p) => ({ words: p }) },
  { id: 'draw', name: 'Draws itself', kind: 'inout', about: 'Marks drawn by hand and routes only: the line appears as a pen would draw it.', seconds: 0.6, needs: 'mark', at: (p) => ({ drawn: p }) },

  { id: 'pulse', name: 'Pulse', kind: 'loop', about: 'Gentle breathing; buttons and prices.', seconds: 1.2, at: (p, s) => ({ scale: 1 + (0.5 - 0.5 * Math.cos(p * Math.PI * 2)) * 0.06 * s }) },
  { id: 'float', name: 'Float', kind: 'loop', about: 'Hovers up and down; cut-out products.', seconds: 3, at: (p, s) => ({ y: wave(p) * 0.012 * s, rotation: Math.cos(p * Math.PI * 2) * 1.2 * s }) },
  { id: 'wiggle', name: 'Wiggle', kind: 'loop', about: 'Quick tilt back and forth; asks for a tap.', seconds: 0.5, at: (p, s) => ({ rotation: wave(p) * 3 * s }) },
  { id: 'sway', name: 'Sway', kind: 'loop', about: 'Slow side to side.', seconds: 3.5, at: (p, s) => ({ x: wave(p) * 0.015 * s, rotation: wave(p) * 1.5 * s }) },
  { id: 'rotate', name: 'Rotate', kind: 'loop', about: 'Continuous turn; seals and stars.', seconds: 6, at: (p) => ({ rotation: p * 360 }) },

  { id: 'push-in', name: 'Slow push in', kind: 'camera', about: 'The default way to give a still life; builds attention.', seconds: 0, at: (p, s) => ({ scale: 1 + p * 0.12 * s }) },
  { id: 'pull-out', name: 'Slow pull out', kind: 'camera', about: 'Reveals context.', seconds: 0, at: (p, s) => ({ scale: 1 + (1 - p) * 0.12 * s }) },
  { id: 'pan-left', name: 'Pan left', kind: 'camera', about: 'Crosses a wide shot in an upright frame; drifts over any other.', seconds: 0, at: pan('x', 1) },
  { id: 'pan-right', name: 'Pan right', kind: 'camera', about: 'Crosses a wide shot in an upright frame; drifts over any other.', seconds: 0, at: pan('x', -1) },
  { id: 'tilt-up', name: 'Tilt up', kind: 'camera', about: 'Climbs a tall picture in a wide frame, such as a tower; drifts over any other.', seconds: 0, at: pan('y', 1) },
  { id: 'tilt-down', name: 'Tilt down', kind: 'camera', about: 'Comes down a tall picture in a wide frame; drifts over any other.', seconds: 0, at: pan('y', -1) },
  { id: 'punch-in', name: 'Punch in', kind: 'camera', about: 'Instant closer crop held for the clip; emphasis on a talking head.', seconds: 0, at: (_p, s) => ({ scale: 1 + PUNCH * s }) },
];

export const motionPreset = (id: string): MotionPreset | undefined => MOTIONS.find((m) => m.id === id);

/** Whether a clip slowly gets nearer, further away or across for all of its time. A punch in is only nearer. */
export const travels = (ref: Pick<MotionRef, 'id'> | undefined): ref is MotionRef => !!ref && ref.id !== 'punch-in' && motionPreset(ref.id)?.kind === 'camera';

export const moveFits = ({ needs }: MotionPreset, clip: Pick<Clip, 'text' | 'caption' | 'shape'>): boolean => !needs || (needs === 'letters' ? !!(clip.text ?? clip.caption) : drawsItself(clip.shape?.shape));
/** What to say about a move that cannot be seen on a clip. */
export const misfit = (preset: MotionPreset, clip: Clip): string | null => (moveFits(preset, clip) ? null : `"${preset.name}" cannot be seen on ${clip.id}, because it only works on ${preset.needs === 'letters' ? 'text' : 'marks drawn by hand (add_mark)'}. Use another one there, such as fade or pop.`);

export function combineMotion(a: MotionState, b: Partial<MotionState>): MotionState {
  const moved = b.pan ?? a.pan;
  return {
    x: a.x + (b.x ?? 0),
    y: a.y + (b.y ?? 0),
    scale: a.scale * (b.scale ?? 1),
    rotation: a.rotation + (b.rotation ?? 0),
    opacity: a.opacity * (b.opacity ?? 1),
    blur: a.blur + (b.blur ?? 0),
    wipe: Math.min(a.wipe, b.wipe ?? 1),
    chars: Math.min(a.chars, b.chars ?? 1),
    words: Math.min(a.words, b.words ?? 1),
    drawn: Math.min(a.drawn, b.drawn ?? 1),
    ...(moved ? { pan: moved } : {}),
  };
}

/** How far a camera move has come at a frame of its clip, from 0 to 1. */
export function alongMove({ duration, motionLoop }: Pick<Clip, 'duration'> & { motionLoop?: MotionRef }, frame: number): number {
  const { from, to } = motionLoop?.part ?? { from: 0, to: 1 };
  return Math.min(1, Math.max(0, from + (to - from) * (duration > 1 ? frame / (duration - 1) : 0)));
}

/** Combined entrance, exit and loop for a clip at `frame` (0-based inside the clip). */
export function motionState(clip: { duration: number; motionIn?: MotionRef; motionOut?: MotionRef; motionLoop?: MotionRef }, frame: number, fps = 30): MotionState {
  let state: MotionState = { ...STILL };
  const { motionIn, motionOut, motionLoop, duration } = clip;
  if (motionLoop) {
    const preset = motionPreset(motionLoop.id);
    if (preset?.kind === 'camera') state = combineMotion(state, preset.at(alongMove(clip, frame), motionLoop.strength, motionLoop.part?.seconds ?? duration / fps));
    else if (preset) state = combineMotion(state, preset.at((((frame / Math.max(1, motionLoop.duration)) % 1) + 1) % 1, motionLoop.strength));
  }
  if (motionIn && frame < motionIn.duration) {
    // +1 so the first frame already shows something: an ad's opening frame must not be empty.
    state = combineMotion(state, motionPreset(motionIn.id)?.at((frame + 1) / (motionIn.duration + 1), motionIn.strength) ?? {});
  }
  if (motionOut && frame >= duration - motionOut.duration) {
    state = combineMotion(state, motionPreset(motionOut.id)?.at((duration - frame) / (motionOut.duration + 1), motionOut.strength) ?? {});
  }
  return state;
}
