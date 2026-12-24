/** Where things are on screen. There is one timeline, so its element and drag feedback live here rather than in React context. */
import { exactFps, sequenceDuration, type Track } from '@cutroom/core';
import { create } from 'zustand';
import { leave, leftAt } from '../../state/left';
import { getSequence } from '../../state/project';
import { useView } from '../../state/view';
import { HEADER, MAX_ZOOM, MIN_ZOOM, RULER, pxPerFrame } from './geometry';

interface DragUi {
  /** Frame a dragged edge is stuck to. */
  guide: number | null;
  /** Follows the pointer: how far, how long. `keys` says what holding a key would do instead. With `warns` something would be lost. */
  hint: { x: number; y: number; text: string; keys?: string; warns?: boolean } | null;
  /** Where dropped media would land. Track is null for a new one. */
  ghost: { trackId: string | 'new-video' | 'new-audio'; start: number; duration: number } | null;
  /** In content pixels. */
  marquee: { x: number; y: number; width: number; height: number } | null;
  /** Highlighted drop strip for a new track. */
  zone: 'video' | 'audio' | null;
}

export const useDragUi = create<DragUi>(() => ({ guide: null, hint: null, ghost: null, marquee: null, zone: null }));
export const clearDragUi = (): void => useDragUi.setState({ guide: null, hint: null, ghost: null, marquee: null, zone: null });

let scroller: HTMLElement | null = null;
let held = false;
/** The timeline that `showSight` has shown. Until then, what is in sight belongs to the one before, or to nobody. */
let shown = '';
/** Takes the element of the timeline, until the returned function is called. */
export function attachScroller(element: HTMLElement): () => void {
  scroller = element;
  const press = () => {
    held = true;
  };
  const release = () => {
    held = false;
  };
  element.addEventListener('pointerdown', press, true);
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  return () => {
    element.removeEventListener('pointerdown', press, true);
    window.removeEventListener('pointerup', release);
    window.removeEventListener('pointercancel', release);
    scroller = null;
    shown = '';
    held = false;
  };
}
export const getScroller = (): HTMLElement | null => scroller;
/** Somebody has a hand on the timeline, and sees what happens there. */
export const isHeld = (): boolean => held;

export const ppf = (): number => pxPerFrame(useView.getState().zoom, getSequence().fps);

/** Horizontal position inside the lanes, counting what is scrolled away. */
export function laneX(clientX: number): number {
  return scroller ? clientX - scroller.getBoundingClientRect().left + scroller.scrollLeft - HEADER : 0;
}

export function contentY(clientY: number): number {
  return scroller ? clientY - scroller.getBoundingClientRect().top + scroller.scrollTop : 0;
}

/** Nearest frame boundary under the pointer, not below zero. */
export const frameAt = (clientX: number): number => Math.max(0, Math.round(laneX(clientX) / ppf()));

/** The track under the pointer, or the strip above or below all tracks. */
export function trackAt(clientY: number): Track | 'above' | 'below' {
  const rows = [...(scroller?.querySelectorAll<HTMLElement>('[data-track]') ?? [])];
  for (const row of rows) {
    const box = row.getBoundingClientRect();
    if (clientY >= box.top && clientY < box.bottom) return getSequence().tracks.find((t) => t.id === row.dataset.track)!;
  }
  return clientY < (rows[0]?.getBoundingClientRect().top ?? 0) ? 'above' : 'below';
}

/** Scrolls when the pointer is held near the left or right end. Returns whether it moved. */
export function edgeScroll(clientX: number): boolean {
  if (!scroller) return false;
  const box = scroller.getBoundingClientRect();
  const past = clientX < box.left + HEADER + 28 ? clientX - (box.left + HEADER + 28) : clientX > box.right - 28 ? clientX - (box.right - 28) : 0;
  if (!past) return false;
  const before = scroller.scrollLeft;
  scroller.scrollLeft += Math.max(-36, Math.min(36, past / 3));
  return scroller.scrollLeft !== before;
}

let anchor: { frame: number; clientX: number } | null = null;

/** Zooms while the frame under the pointer, or the playhead, stays where it is on screen. */
export function zoomTo(zoom: number, clientX?: number, frame?: number): void {
  const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
  if (!scroller || next === useView.getState().zoom) return;
  const box = scroller.getBoundingClientRect();
  const x = clientX ?? (frame !== undefined ? Math.min(box.right - 40, Math.max(box.left + HEADER + 40, box.left + HEADER + frame * ppf() - scroller.scrollLeft)) : box.left + HEADER);
  anchor = { frame: frame !== undefined && clientX === undefined ? frame : laneX(x) / ppf(), clientX: x };
  useView.setState({ zoom: next });
}

/** Called once the new zoom has been laid out. */
export function settleZoom(): void {
  if (!anchor || !scroller) return;
  scroller.scrollLeft = anchor.frame * ppf() - (anchor.clientX - scroller.getBoundingClientRect().left - HEADER);
  anchor = null;
}

export function scrollToFrame(frame: number, place: 'nearest' | 'start' = 'nearest'): void {
  if (!scroller) return;
  const x = frame * ppf();
  const width = scroller.clientWidth - HEADER;
  if (place === 'start') scroller.scrollLeft = x - 40;
  else if (x < scroller.scrollLeft + 10) scroller.scrollLeft = x - width * 0.2;
  else if (x > scroller.scrollLeft + width - 10) scroller.scrollLeft = x - width * 0.8;
}

/** Writes down what is in sight, for the next time this timeline is opened. */
export function noteSight(): void {
  const [seq, { zoom }] = [getSequence(), useView.getState()];
  const length = sequenceDuration(seq);
  if (scroller && length && shown === seq.id) leave(seq.id, { sight: { zoom, from: scroller.scrollLeft / ppf(), top: scroller.scrollTop, length } });
}

/** A timeline that is opened again looks the way it was left. A new one, or one that has become another since, is shown whole. */
export function showSight(): void {
  if (!scroller) return;
  const seq = getSequence();
  const [length, room] = [sequenceDuration(seq), scroller.clientWidth - HEADER - 80];
  const sight = leftAt(seq.id)?.sight;
  const same = sight && Math.abs(length - sight.length) <= sight.length / 4 ? sight : null;
  shown = seq.id;
  scroller.scrollTop = same?.top ?? 0;
  anchor = { frame: same?.from ?? 0, clientX: scroller.getBoundingClientRect().left + HEADER };
  const zoom = same?.zoom ?? (length && room > 0 ? Math.min(140, Math.max(1, (room / length) * seq.fps)) : useView.getState().zoom);
  if (zoom === useView.getState().zoom) settleZoom();
  else useView.setState({ zoom });
  // Somebody may have come here for a certain moment. The player, which knows where the playhead is, can still be on its way.
  if (same) requestAnimationFrame(() => shown === seq.id && scrollToFrame(leftAt(seq.id)!.frame));
}

/** Scrolls up or down until a track can be seen. */
export function showTrack(trackId: string): void {
  const row = scroller?.querySelector(`[data-track="${trackId}"]`)?.getBoundingClientRect();
  if (!scroller || !row) return;
  const box = scroller.getBoundingClientRect();
  if (row.top < box.top + RULER) scroller.scrollTop -= box.top + RULER - row.top;
  else if (row.bottom > box.bottom) scroller.scrollTop += row.bottom - box.bottom;
}

/** "+0.40s" for hints that say how far something moved. */
export function signed(frames: number): string {
  const s = frames / exactFps(getSequence().fps);
  return `${s < 0 ? '−' : '+'}${Math.abs(s).toFixed(2)}s`;
}

export const secondsOf = (frames: number): number => frames / exactFps(getSequence().fps);
