/** Listening to a sound before it is used. One at a time, and never together with the timeline. */
import type { Asset, Range } from '@cutroom/core';
import { create } from 'zustand';
import { mediaUrl } from '../lib/api';
import { toast } from './app';
import { pause, useTransport } from './transport';

export const useAudition = create<{ id: string | null }>(() => ({ id: null }));
let player: HTMLAudioElement | null = null;

export function stopAudition(): void {
  player?.pause();
  player = null;
  useAudition.setState({ id: null });
}

/** Plays an address or a part of it, or stops it when it is what is playing. */
export function auditionAt(id: string, url: string, name: string, why = 'The file may be damaged, or it is still being imported.', part?: Range): void {
  const again = useAudition.getState().id === id;
  stopAudition();
  if (again) return;
  pause();
  const mine = new Audio(url);
  player = mine;
  mine.onended = stopAudition;
  if (part) {
    mine.currentTime = part.start;
    mine.ontimeupdate = () => player === mine && mine.currentTime >= part.end && stopAudition();
  }
  useAudition.setState({ id });
  mine.play().catch((error: unknown) => {
    // Stopped before it had begun, which is no fault.
    if (player !== mine || (error instanceof DOMException && error.name === 'AbortError')) return;
    stopAudition();
    toast(`"${name}" cannot be played here.`, { tone: 'error', detail: why });
  });
}

/** `part` is a stretch of it that has a name of its own, such as what one person says. */
export function audition(asset: Asset, part?: Range & { id: string }): void {
  const url = asset.files.audio ?? mediaUrl(asset, 'original');
  if (url) auditionAt(part ? `${asset.id} ${part.id}` : asset.id, url, asset.name, undefined, part);
  else stopAudition();
}

useTransport.subscribe((now, before) => {
  if (now.playing && !before.playing) stopAudition();
});
