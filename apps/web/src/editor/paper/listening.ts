/** Hearing lines of the recordings one after the other, before there is a timeline to play. */
import type { Asset } from '@cutroom/core';
import { create } from 'zustand';
import { mediaUrl } from '../../lib/api';
import { toast } from '../../state/app';
import { pause } from '../../state/transport';

export interface Heard {
  /** What it is called in the list that shows it. */
  id: string;
  asset: Asset;
  start: number;
  end: number;
}

/** `whole` while more than one line is played, for the button that started it. */
export const useHearing = create<{ id: string | null; whole: boolean }>(() => ({ id: null, whole: false }));
let player: HTMLAudioElement | null = null;
let timer = 0;

export function stopHearing(): void {
  cancelAnimationFrame(timer);
  player?.pause();
  player = null;
  useHearing.setState({ id: null, whole: false });
}

export function hear(lines: readonly Heard[]): void {
  stopHearing();
  pause();
  next([...lines], lines.length > 1);
}

function next([line, ...rest]: Heard[], whole: boolean): void {
  if (!line) return stopHearing();
  const url = line.asset.files.audio ?? mediaUrl(line.asset, 'original');
  if (!url) return void toast(`"${line.asset.name}" cannot be played yet.`, { detail: 'It is still being imported, or the file is missing.' });
  // The next line often comes from the same file, which is loaded already.
  const mine = player?.src === new URL(url, location.href).href ? player : new Audio(url);
  if (mine !== player) player?.pause();
  player = mine;
  useHearing.setState({ id: line.id, whole });
  // Lines that follow each other in the recording play on without a jump.
  if (Math.abs(mine.currentTime - line.start) > 0.06) mine.currentTime = line.start;
  // A player tells the time only four times a second, which would let the next word in.
  const watch = () => {
    if (player !== mine) return;
    if (mine.ended || mine.currentTime >= line.end) return rest.length ? next(rest, whole) : stopHearing();
    timer = requestAnimationFrame(watch);
  };
  mine.play().then(watch).catch((error: unknown) => {
    if (player !== mine || (error instanceof DOMException && error.name === 'AbortError')) return;
    stopHearing();
    toast(`"${line.asset.name}" cannot be played here.`, { tone: 'error', detail: 'The file may be damaged, or it is still being imported.' });
  });
}
