/** How close the preview looks at the picture: for outlines, small print and whether it is sharp. No part of a project, and every timeline starts with all of it. */
import { create } from 'zustand';

interface Size {
  width: number;
  height: number;
}
interface Place {
  x: number;
  y: number;
}

export interface Look {
  /** Times as large as the picture is when all of it fits. */
  by: number;
  /** What lies in the middle of the preview, as a share of the sides of the picture. */
  x: number;
  y: number;
}

/** What the preview has laid out. */
export interface Stage {
  /** The picture when all of it fits, in pixels of the page. */
  fit: Size;
  /** Dots of the screen for one dot of the video then. */
  dots: number;
}

export const WHOLE: Look = { by: 1, x: 0.5, y: 0.5 };
/** Smaller than it has to be, to take hold of something that reaches far out of the frame. */
const LEAST = 0.25;
/** Closer than this many dots for one there is nothing more to see. */
const DOTS = 4;
/** This much beyond the edges of the picture can be seen as well, for the handles there. Pixels. */
const BEYOND = 32;

const within = (n: number, least: number, most: number): number => Math.min(most, Math.max(least, n));

/** The picture always covers the place where all of it would be. So it cannot be lost, and any part of it can come closer from where it is. */
export function held({ by, x, y }: Look, { fit }: Stage): Look {
  if (by <= 1) return { ...WHOLE, by };
  const along = (at: number, side: number): number => {
    const far = (((by - 1) * side) / 2 + BEYOND * Math.min(1, by - 1)) / (side * by);
    return within(at, 0.5 - far, 0.5 + far);
  };
  return { by, x: along(x, fit.width), y: along(y, fit.height) };
}

/** `at`: from the middle of the preview, in pixels. What lies there stays there. */
export function closer(look: Look, by: number, at: Place, stage: Stage): Look {
  const { fit, dots } = stage;
  let next = within(by, LEAST, Math.max(4, DOTS / dots));
  // All of it is what most people want back, so nobody gets past it in one go.
  if ((look.by - 1) * (next - 1) < 0) next = 1;
  const along = (middle: number, off: number, side: number): number => middle + off / (side * look.by) - off / (side * next);
  return held({ by: next, x: along(look.x, at.x, fit.width), y: along(look.y, at.y, fit.height) }, stage);
}

/** Moves the picture under the preview by pixels of the page. */
export const moved = (look: Look, dx: number, dy: number, stage: Stage): Look => held({ ...look, x: look.x - dx / (stage.fit.width * look.by), y: look.y - dy / (stage.fit.height * look.by) }, stage);

export const useNear = create<Look>(() => WHOLE);

let stage: Stage = { fit: { width: 1, height: 1 }, dots: 1 };
let pointer: Place | null = null;

export function setStage(next: Stage): void {
  stage = next;
  const now = useNear.getState();
  const kept = held(now, stage);
  if (kept.x !== now.x || kept.y !== now.y) useNear.setState(kept);
}
/** Where the pointer is over the preview, from its middle. */
export const setPointer = (at: Place | null): void => void (pointer = at);

export const showWhole = (): void => useNear.setState(WHOLE);
export const lookCloser = (factor: number, at: Place = pointer ?? { x: 0, y: 0 }): void => useNear.setState((now) => closer(now, now.by * factor, at, stage));
export const moveLook = (dx: number, dy: number): void => useNear.setState((now) => moved(now, dx, dy, stage));

/** 1 is one dot of the screen for every dot of the video. `middle`: what to look at, as a share of the picture. */
export const showDots = (dots: number, middle?: Place): void => useNear.setState((now) => (middle ? held({ by: dots / stage.dots, ...middle }, stage) : closer(now, dots / stage.dots, pointer ?? { x: 0, y: 0 }, stage)));
export const dotsNow = ({ by }: Look): number => by * stage.dots;

/** Between all of it and every dot. Where those are much the same, twice as large will do. */
export function flipNear(middle?: Place): void {
  if (useNear.getState().by !== 1) showWhole();
  else showDots(Math.max(1, 2 * stage.dots), pointer ? undefined : middle);
}
