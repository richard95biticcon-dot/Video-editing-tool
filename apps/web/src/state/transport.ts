/** The playhead and everything that moves it. Kept apart from the project so playing does not re-render the editor. */
import { allClips, clipEnd, exactFps, sequenceDuration, type Clip, type ClipKind, type Project, type Sequence } from '@cutroom/core';
import type { DrawnLayer, Player, PlayerState } from '@cutroom/engine';
import { create } from 'zustand';
import { filmsOf, loseFilm, useFilms } from '../films/state';
import { toast } from './app';
import { leave, leftAt, whenLeaving } from './left';
import { getSequence, useProjectStore } from './project';

interface TransportState extends PlayerState {
  frame: number;
  layers: DrawnLayer[];
  volume: number;
}

export const useTransport = create<TransportState>(() => ({ frame: 0, playing: false, waiting: false, rate: 1, loop: false, layers: [], volume: 1 }));

const set = useTransport.setState;
let player: Player | null = null;

export const getPlayer = (): Player | null => player;

/** A clip that is shown without its mask, for as long as a new one is drawn on it. */
const useWhole = create<{ clipId: string }>(() => ({ clipId: '' }));
export const showWhole = (clipId: string): void => useWhole.setState({ clipId });

function withWhole(project: Project, clipId: string): Project {
  const seq = project.sequences[project.activeSequenceId]!;
  const tracks = seq.tracks.map((t) => (t.clips.some((c) => c.id === clipId) ? { ...t, clips: t.clips.map((c) => (c.id === clipId ? { ...c, mask: { ...c.mask, shape: 'none' as const } } : c)) } : t));
  return { ...project, sequences: { ...project.sequences, [seq.id]: { ...seq, tracks } } };
}

let notePlace = (): void => {};
whenLeaving(() => player && notePlace());

/** Called by the preview once its canvas exists. Returns the clean-up. */
export function attachPlayer(next: Player): () => void {
  player = next;
  const reported = new Set<string>();
  const stops = [
    next.on('frame', (frame) => set({ frame })),
    next.on('state', (state) => set(state)),
    next.on('layers', (layers) => set({ layers })),
    next.on('problem', ({ assetId, message }) => {
      if (reported.has(assetId)) return;
      reported.add(assetId);
      toast(message, { tone: 'error' });
    }),
    next.on('lost', loseFilm),
    useFilms.subscribe((now, before) => now.ready !== before.ready && next.setFilms(filmsOf)),
  ];
  next.setFilms(filmsOf);
  let sequenceId = '';
  // Playing moves the playhead without a word to anybody.
  notePlace = () => {
    if (sequenceId) leave(sequenceId, { frame: useTransport.getState().frame });
  };
  const sync = () => {
    const { project } = useProjectStore.getState();
    if (!project) return;
    if (sequenceId !== project.activeSequenceId) notePlace();
    const changed = sequenceId !== project.activeSequenceId;
    sequenceId = project.activeSequenceId;
    const { clipId } = useWhole.getState();
    next.load(clipId ? withWhole(project, clipId) : project, sequenceId);
    if (changed) seek(Math.min(leftAt(sequenceId)?.frame ?? 0, Math.max(0, sequenceDuration(getSequence()) - 1)));
  };
  let last = useProjectStore.getState().project;
  sync();
  next.setVolume(useTransport.getState().volume);
  stops.push(
    useProjectStore.subscribe((s) => {
      if (s.project === last) return;
      last = s.project;
      sync();
    }),
    useWhole.subscribe(sync),
  );
  return () => {
    for (const stop of stops) stop();
    if (player === next) {
      notePlace();
      player = null;
    }
    next.dispose();
  };
}

export const currentFrame = (): number => useTransport.getState().frame;
export const currentSeconds = (): number => currentFrame() / exactFps(getSequence().fps);

/** The playhead may rest one frame past the last picture, which is where the next clip gets added. */
export function seek(frame: number): void {
  const at = Math.max(0, Math.round(frame));
  set({ frame: at });
  // A jump from a studio page happens before there is a picture. The player picks it up from here.
  leave(getSequence().id, { frame: at });
  player?.seek(at);
}

export const seekSeconds = (seconds: number): void => seek(seconds * exactFps(getSequence().fps));

export function togglePlay(): void {
  if (!player) return;
  if (useTransport.getState().playing) player.pause();
  else play();
}

export function play(): void {
  const seq = getSequence();
  const end = sequenceDuration(seq);
  if (!end || !player) return;
  if (useTransport.getState().rate !== 1) player.setRate(1);
  // A loop runs from the in point to the out point, or over the whole sequence. The player sees to that.
  const { frame } = useTransport.getState();
  player.play({ from: frame >= end - 1 ? 0 : frame });
}

export const pause = (): void => player?.pause();

export function step(frames: number): void {
  pause();
  seek(currentFrame() + frames);
}

/** J and L: each press doubles the speed in that direction, as on an edit deck. */
export function shuttle(direction: 1 | -1): void {
  if (!player) return;
  const { rate, playing } = useTransport.getState();
  const next = playing && Math.sign(rate) === direction ? Math.min(8, Math.abs(rate) * 2) * direction : direction;
  player.setRate(next);
  if (!playing) player.play({ from: currentFrame() });
}

export function setLoop(loop: boolean): void {
  set({ loop });
  player?.setLoop(loop);
}

export function setVolume(volume: number): void {
  set({ volume });
  player?.setVolume(volume);
}

/** Every place a cut happens, sorted, for jumping between edits. */
export function editPoints(seq: Sequence): number[] {
  const points = new Set<number>([0]);
  for (const { clip, track } of allClips(seq)) {
    if (track.role === 'captions') continue;
    points.add(clip.start).add(clipEnd(clip));
  }
  return [...points].sort((a, b) => a - b);
}

export function jumpToEdit(direction: 1 | -1): void {
  const at = currentFrame();
  const points = editPoints(getSequence());
  const next = direction > 0 ? points.find((p) => p > at) : points.findLast((p) => p < at);
  if (next !== undefined) seek(next);
}

/** Pauses on a clip: at the playhead, or at the closest moment the clip is on screen. Says which frame that is. */
export function pauseOn(clip: Clip): number {
  pause();
  const frame = Math.min(clipEnd(clip) - 1, Math.max(clip.start, currentFrame()));
  if (frame !== currentFrame()) seek(frame);
  return frame;
}

const SHOTS: ReadonlySet<ClipKind> = new Set(['video', 'image', 'sequence', 'solid']);

/** The clip a person most likely means at the playhead: the selected one, else the topmost that is `wanted`, else the topmost shot, and a title or a logo only where nothing lies under it. */
export function clipUnderPlayhead(wanted?: (clip: Clip) => boolean): Clip | null {
  const seq = getSequence();
  const at = currentFrame();
  const { selection } = useProjectStore.getState();
  const here = allClips(seq).filter(({ clip }) => clip.start <= at && clipEnd(clip) > at);
  const seen = here.filter(({ clip, track }) => track.kind === 'video' && track.role !== 'captions' && !clip.front && clip.kind !== 'adjustment');
  const found = here.find(({ clip }) => selection.includes(clip.id)) ?? (wanted && seen.findLast(({ clip }) => wanted(clip)))
    ?? seen.findLast(({ clip, track }) => SHOTS.has(clip.kind) && track.role !== 'overlay') ?? seen.at(-1) ?? here[0];
  return found?.clip ?? null;
}
