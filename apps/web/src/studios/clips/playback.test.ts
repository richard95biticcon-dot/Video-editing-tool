import { beforeEach, expect, it, vi } from 'vitest';
import { attachVideo, playStage, seekStage, toggleStage, useStage } from './playback';

/** As much of a video element as the player uses. Each `run` lets half a second go by. */
class Film extends EventTarget {
  paused = true;
  seeking = false;
  currentTime = 0;
  play() {
    this.paused = false;
    this.dispatchEvent(new Event('play'));
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
    this.dispatchEvent(new Event('pause'));
  }
}
let film: Film;
let frame: (() => void) | undefined;
const heard = (halves = 40): string => {
  const parts: number[][] = [];
  for (let i = 0; i < halves && !film.paused; i++) {
    const at = film.currentTime;
    const part = parts.at(-1);
    if (part && Math.abs(at - part[1]!) < 0.6) part[1] = at;
    else parts.push([at, at]);
    film.currentTime += 0.5;
    frame?.();
  }
  return parts.map(([from, to]) => `${from}-${to}`).join(' ');
};

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', (next: () => void) => (frame = next, 1));
  vi.stubGlobal('cancelAnimationFrame', () => (frame = undefined));
  film = new Film();
  attachVideo(film as unknown as HTMLVideoElement);
  seekStage(0);
});

const teased = [{ start: 20, end: 22 }, { start: 10, end: 25 }];

it('plays a moment from its teaser on, also when the player stands there already', () => {
  playStage(teased);
  expect(heard()).toBe('20-21.5 10-24.5');
  seekStage(20);
  toggleStage(teased);
  expect(heard()).toBe('20-21.5 10-24.5');
});

it('goes on where it was stopped, in the teaser as well', () => {
  playStage(teased);
  heard(2);
  toggleStage(teased);
  expect([useStage.getState().playing, film.currentTime]).toEqual([false, 21]);
  toggleStage(teased.map((r) => ({ ...r })));
  expect(heard()).toBe('21-21.5 10-24.5');
});

it('means the moment by a click into it, and starts over at its end', () => {
  seekStage(21);
  toggleStage(teased);
  expect(heard()).toBe('21-24.5');
  toggleStage(teased);
  expect(heard(3)).toBe('20-21');
});

it('jumps over what was cut out', () => {
  const left = [{ start: 5, end: 7 }, { start: 9, end: 11 }, { start: 15, end: 16 }];
  seekStage(8);
  toggleStage(left);
  expect(heard()).toBe('9-10.5 15-15.5');
  seekStage(2);
  toggleStage(left);
  expect(heard()).toBe('5-6.5 9-10.5 15-15.5');
});
