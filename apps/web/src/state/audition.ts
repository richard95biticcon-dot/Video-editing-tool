/** Listening to a sound before it is used. One at a time, and never together with the timeline. */
import type { Asset } from '@cutroom/core';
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

/** Plays an address, or stops it when it is what is playing. */
export function auditionAt(id: string, url: string, name: string, why = 'The file may be damaged, or it is still being imported.'): void {
  const again = useAudition.getState().id === id;
  stopAudition();
  if (again) return;
  pause();
  const mine = new Audio(url);
  player = mine;
  mine.onended = stopAudition;
  useAudition.setState({ id });
  mine.play().catch((error: unknown) => {
    // Stopped before it had begun, which is no fault.
    if (player !== mine || (error instanceof DOMException && error.name === 'AbortError')) return;
    stopAudition();
    toast(`"${name}" cannot be played here.`, { tone: 'error', detail: why });
  });
}

export function audition(asset: Asset): void {
  const url = asset.files.audio ?? mediaUrl(asset, 'original');
  if (url) auditionAt(asset.id, url, asset.name);
  else stopAudition();
}

useTransport.subscribe((now, before) => {
  if (now.playing && !before.playing) stopAudition();
});
