import { beforeEach, expect, it } from 'vitest';
import { closer, dotsNow, flipNear, held, lookCloser, moved, setPointer, setStage, showDots, showWhole, useNear, WHOLE, type Look, type Stage } from './near';

/** A vertical video, on a screen with one dot for each pixel. */
const stage: Stage = { fit: { width: 270, height: 480 }, dots: 0.25 };
/** Where a place of the picture lies, from the middle of the preview. */
const seenAt = (look: Look, x: number, y: number) => ({ x: (x - look.x) * stage.fit.width * look.by, y: (y - look.y) * stage.fit.height * look.by });

beforeEach(() => {
  setStage(stage);
  setPointer(null);
  showWhole();
});

it('keeps what lies under the pointer there while it comes closer and goes back', () => {
  const at = { x: 60, y: -100 };
  const there = { x: 0.5 + 60 / 270, y: 0.5 - 100 / 480 };
  let look = WHOLE;
  for (let i = 0; i < 6; i++) look = closer(look, look.by * 1.3, at, stage);
  expect(look.by).toBeCloseTo(1.3 ** 6);
  expect(seenAt(look, there.x, there.y).x).toBeCloseTo(at.x);
  expect(seenAt(look, there.x, there.y).y).toBeCloseTo(at.y);
  for (let i = 0; i < 5; i++) look = closer(look, look.by / 1.3, at, stage);
  expect(seenAt(look, there.x, there.y).x).toBeCloseTo(at.x);
  look = closer(look, 0.99, at, stage);
  expect(look).toEqual(WHOLE);
});

it('stops at the whole picture on the way through, and goes on from there', () => {
  const near = closer(WHOLE, 1.1, { x: 40, y: 40 }, stage);
  expect(closer(near, 0.9, { x: 40, y: 40 }, stage)).toEqual(WHOLE);
  expect(closer(WHOLE, 0.9, { x: 40, y: 40 }, stage)).toEqual({ by: 0.9, x: 0.5, y: 0.5 });
  expect(closer({ by: 0.9, x: 0.5, y: 0.5 }, 1.05, { x: 0, y: 0 }, stage)).toEqual(WHOLE);
});

it('never loses the picture, and leaves room for the handles at its edges', () => {
  const far = moved({ by: 3, x: 0.5, y: 0.5 }, 9999, -9999, stage);
  expect(seenAt(far, 0, 0).x).toBeCloseTo(-135 + 32);
  expect(seenAt(far, 1, 1).y).toBeCloseTo(240 - 32);
  expect(held({ by: 0.5, x: 0.9, y: 0.1 }, stage)).toEqual({ by: 0.5, x: 0.5, y: 0.5 });
  expect(closer(WHOLE, 1000, { x: 0, y: 0 }, stage).by).toBe(16);
  expect(closer(WHOLE, 0.001, { x: 0, y: 0 }, stage).by).toBe(0.25);
});

it('shows every dot with a key, where the pointer is or else what is chosen, and all of it again', () => {
  flipNear({ x: 0.3, y: 0.7 });
  expect(useNear.getState()).toEqual({ by: 4, x: 0.3, y: 0.7 });
  expect(dotsNow(useNear.getState())).toBe(1);
  flipNear();
  expect(useNear.getState()).toEqual(WHOLE);
  setPointer({ x: 100, y: 0 });
  flipNear({ x: 0.3, y: 0.7 });
  expect(seenAt(useNear.getState(), 0.5 + 100 / 270, 0.5).x).toBeCloseTo(100);
});

it('goes twice as close where the video is small already', () => {
  setStage({ ...stage, dots: 1.1 });
  flipNear();
  expect(useNear.getState().by).toBeCloseTo(2);
  showDots(1);
  expect(useNear.getState().by).toBeCloseTo(1);
});

it('looks at the same place when the preview gets another size', () => {
  setPointer({ x: 100, y: -200 });
  lookCloser(6);
  const before = useNear.getState();
  setStage({ fit: { width: 540, height: 960 }, dots: 0.5 });
  expect(useNear.getState()).toEqual(before);
});
