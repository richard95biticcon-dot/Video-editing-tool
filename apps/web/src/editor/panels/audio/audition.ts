/** Listening to a file of the library before it is used. One at a time, and never together with the timeline. */
import type { Asset } from '@cutroom/core';
import { create } from 'zustand';
import { mediaUrl } from '../../../lib/api';
import { toast } from '../../../state/app';
import { pause, useTransport } from '../../../state/transport';

export const useAudition = create<{ id: string | null }>(() => ({ id: null }));
let player: HTMLAudioElement | null = null;

export function stopAudition(): void {
  player?.pause();
  player = null;
  useAudition.setState({ id: null });
}

export function audition(asset: Asset): void {
  const again = useAudition.getState().id === asset.id;
  stopAudition();
  const url = asset.files.audio ?? mediaUrl(asset, 'original');
  if (again || !url) return;
  pause();
  const mine = new Audio(url);
  player = mine;
  mine.onended = stopAudition;
  useAudition.setState({ id: asset.id });
  mine.play().catch((error: unknown) => {
    // Stopped before it had begun, which is no fault.
    if (player !== mine || (error instanceof DOMException && error.name === 'AbortError')) return;
    stopAudition();
    toast(`"${asset.name}" cannot be played here.`, { tone: 'error', detail: 'The file may be damaged, or it is still being imported.' });
  });
}

useTransport.subscribe((now, before) => {
  if (now.playing && !before.playing) stopAudition();
});
