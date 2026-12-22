/** Moving previews: the motion presets drawn with CSS inside a small stage, which has to be a size container. */
import { motionState, type MotionState } from '@cutroom/core';
import { useEffect, useRef } from 'react';

const RATE = 60;

/** Everything at once, so that assigning it also takes away what the moment before left behind. */
export const motionStyle = ({ x, y, scale, rotation, opacity, blur, wipe }: MotionState): Record<'transform' | 'opacity' | 'filter' | 'clipPath', string> => ({
  transform: `translate(${x * 100}cqw, ${y * 100}cqh) rotate(${rotation}deg) scale(${scale})`,
  opacity: String(opacity),
  filter: blur > 0.5 ? `blur(calc(${blur} / 1080 * 100cqmin))` : '',
  clipPath: wipe < 1 ? `inset(0 ${(1 - wipe) * 100}% 0 0)` : '',
});

export interface Moves {
  in?: { id: string; seconds: number } | undefined;
  out?: { id: string; seconds: number } | undefined;
  loop?: { id: string; seconds: number } | undefined;
}

/** What a clip with these moves looks like some seconds in. */
export function movesAt(moves: Moves, seconds: number, length: number): MotionState {
  const ref = (move: { id: string; seconds: number } | undefined) => move && { id: move.id, duration: Math.max(1, Math.round(move.seconds * RATE)), strength: 1 };
  const [motionIn, motionOut, motionLoop] = [ref(moves.in), ref(moves.out), ref(moves.loop)];
  return motionState({ duration: Math.round(length * RATE), ...(motionIn ? { motionIn } : {}), ...(motionOut ? { motionOut } : {}), ...(motionLoop ? { motionLoop } : {}) }, Math.round(seconds * RATE));
}

/** Calls `draw` for every picture while `running`, with the seconds since it began, and once with null when it ends. */
export function useFrames(running: boolean, draw: (seconds: number | null) => void): void {
  const latest = useRef(draw);
  latest.current = draw;
  useEffect(() => {
    if (!running) return;
    const began = performance.now();
    let id = requestAnimationFrame(function step(now) {
      latest.current(Math.max(0, now - began) / 1000);
      id = requestAnimationFrame(step);
    });
    return () => {
      cancelAnimationFrame(id);
      latest.current(null);
    };
  }, [running]);
}
