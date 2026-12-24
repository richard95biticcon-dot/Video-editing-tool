/** Plays the recording itself, or a few stretches of it one after the other. There is one player on screen at a time. */
import type { Range } from '@cutroom/core';
import { create } from 'zustand';
import type { Clock } from '../../editor/panels/transcript/Words';

interface Stage {
  /** Seconds in the recording. */
  time: number;
  playing: boolean;
  /** What is being played, in order. Null while the whole recording plays. */
  ranges: Range[] | null;
  /** Which of them is on. */
  part: number;
  waiting: boolean;
}
export const useStage = create<Stage>(() => ({ time: 0, playing: false, ranges: null, part: 0, waiting: false }));
const set = useStage.setState;
const get = useStage.getState;

let video: HTMLVideoElement | null = null;
let timer = 0;

/** In the same seconds as the transcript of the recording. */
export const stageClock: Clock = { now: () => get().time, playing: () => get().playing, subscribe: (listener) => useStage.subscribe(listener) };

function tick(): void {
  cancelAnimationFrame(timer);
  if (!video) return;
  const { ranges, part } = get();
  const range = ranges?.[part];
  // While a jump is under way, the element still reports where it is going to be.
  if (!video.seeking) {
    if (range && video.currentTime >= range.end - 0.02) {
      const next = ranges![part + 1];
      if (!next) {
        video.pause();
        set({ time: range.end });
        return;
      }
      set({ part: part + 1, time: next.start });
      video.currentTime = next.start;
    } else set({ time: video.currentTime });
  }
  if (!video.paused) timer = requestAnimationFrame(tick);
}

/** Returns the clean-up. */
export function attachVideo(element: HTMLVideoElement): () => void {
  video = element;
  const listeners: Partial<Record<keyof HTMLMediaElementEventMap, () => void>> = {
    play: () => {
      set({ playing: true });
      tick();
    },
    pause: () => {
      cancelAnimationFrame(timer);
      set({ playing: false, waiting: false });
    },
    waiting: () => set({ waiting: true }),
    playing: () => set({ waiting: false }),
    seeked: () => {
      if (element.paused) set({ time: element.currentTime });
    },
  };
  for (const [name, listener] of Object.entries(listeners)) element.addEventListener(name, listener);
  element.currentTime = get().time;
  return () => {
    for (const [name, listener] of Object.entries(listeners)) element.removeEventListener(name, listener);
    cancelAnimationFrame(timer);
    element.pause();
    if (video === element) video = null;
    set({ playing: false, waiting: false });
  };
}

export function seekStage(seconds: number): void {
  const time = Math.max(0, seconds);
  set({ time, ranges: null, part: 0 });
  if (video) video.currentTime = time;
}

export const pauseStage = (): void => video?.pause();

const start = () => {
  // The browser refuses only while the file is still loading or was removed; the element shows that itself.
  void video?.play().catch(() => {});
};

/** Plays these stretches from the first one. Without any, the recording from where it stands. */
export function playStage(ranges: Range[] | null = null): void {
  if (!video) return;
  set({ ranges, part: 0 });
  if (ranges?.[0]) {
    set({ time: ranges[0].start });
    video.currentTime = ranges[0].start;
  }
  start();
}

export const holds = (r: Range, time: number): boolean => time >= r.start - 0.05 && time < r.end - 0.1;

/** Space: stops, goes on in the stretches that were playing or with the next of them, or starts them over when they had ended. */
export function toggleStage(ranges: Range[] | null = null): void {
  if (!video) return;
  if (!video.paused) {
    video.pause();
    return;
  }
  if (!ranges?.length) {
    set({ ranges: null, part: 0 });
    start();
    return;
  }
  const { time, ranges: on, part: was } = get();
  const same = on?.length === ranges.length && on.every((r, i) => r.start === ranges[i]!.start && r.end === ranges[i]!.end);
  // A teaser is part of the moment as well. Whoever clicked on a place in it means the moment.
  const part = same && holds(ranges[was]!, time) ? was : Math.abs(time - ranges[0]!.start) < 0.05 ? 0 : ranges.findLastIndex((r) => holds(r, time));
  // What lies between two stretches was cut out.
  const next = ranges.findIndex((r, i) => i > 0 && time < r.start && time >= ranges[i - 1]!.end - 0.1);
  if (part < 0 && next < 0) return playStage(ranges);
  set({ ranges, part: part < 0 ? next : part });
  if (part < 0) {
    set({ time: ranges[next]!.start });
    video.currentTime = ranges[next]!.start;
  }
  start();
}
