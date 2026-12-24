/** Music that ends with the video: listening to it once, and then the edit. The menu, the Inspector and the Audio panel share it. */
import { clipEnd, findClip, musicEnding, musicJoins, musicRun, soundGroup, type Asset, type Clip, type CommandInput, type CommandOutput, type Heard, type Project, type Sequence, type Track } from '@cutroom/core';
import { create } from 'zustand';
import { measure } from '../ai/actions';
import { showError, toast } from '../state/app';
import { getProject, getSequence, run, select } from '../state/project';
import type { MenuEntry } from '../ui';
import { openMontage } from './montage/open';

export interface Music {
  track: Track;
  asset: Asset;
  /** All its pieces, in order. */
  run: Clip[];
}

const isMusic = (track: Track, clip: Clip, asset: Asset | undefined): asset is Asset => clip.kind === 'audio' && soundGroup(track, asset) === 'music';

/** The music these clips are pieces of. Null when they are something else, or belong to more than one piece of music. */
export function musicOf(assets: Project['assets'], seq: Sequence, ids: readonly string[]): Music | null {
  const found = findClip(seq, ids[0] ?? '');
  const asset = assets[found?.clip.assetId ?? ''];
  if (!found || !isMusic(found.track, found.clip, asset)) return null;
  const pieces = musicRun(found.track, found.clip);
  return ids.every((id) => pieces.some((c) => c.id === id)) ? { track: found.track, asset, run: pieces } : null;
}

/** The music that is heard last. */
export function lastMusic(assets: Project['assets'], seq: Sequence): Music | null {
  const clips = seq.tracks.flatMap((track) => (track.locked ? [] : track.clips.filter((clip) => isMusic(track, clip, assets[clip.assetId ?? '']))));
  const last = clips.reduce<Clip | null>((a, b) => (!a || clipEnd(b) > clipEnd(a) ? b : a), null);
  return last && musicOf(assets, seq, [last.id]);
}

export interface Join {
  clipId: string;
  /** Frame. */
  at: number;
  /** Null: nobody compared these two places, because the cut was made by hand. */
  heard: Heard | null;
}

export const joinsOf = ({ asset, run: pieces }: Music, fps: number): Join[] => musicJoins(asset, pieces, fps).map(({ clip, heard }) => ({ clipId: clip.id, at: clip.start, heard }));

/** How the music ends next to the frame it should end on. `apart`: frames by which it is over before that, or less than 0 after it. */
export function endingOf({ asset, run: pieces }: Music, goal: number, fps: number): { own: boolean; apart: number; fades: boolean } {
  const last = pieces.at(-1)!;
  const { at, own } = musicEnding(asset, last, fps);
  return { own, apart: goal - at, fades: last.audio.fadeOut > 0 };
}

interface Fitting {
  /** Files that are being listened to. */
  listening: Record<string, boolean>;
  /** Which way a piece of music was cut last, and how many there are, by its first clip. */
  ways: Record<string, { way: number; ways: number }>;
}
export const useFitting = create<Fitting>(() => ({ listening: {}, ways: {} }));

const setListening = (id: string, on: boolean): void => useFitting.setState(({ listening }) => ({ listening: { ...listening, [id]: on } }));

/** Music can only be cut once somebody has listened to it, which is free and takes a few seconds. False when that did not work, or is going on already. */
export async function listenTo({ id, name, repeats }: Asset): Promise<boolean> {
  if (repeats) return true;
  if (useFitting.getState().listening[id]) return false;
  const project = getProject().id;
  setListening(id, true);
  try {
    await measure(id, ['repeats']);
  } catch (error) {
    showError(error, `Could not listen to "${name}".`);
    return false;
  } finally {
    setListening(id, false);
  }
  return getProject().id === project;
}

/** Cuts music so that it ends with the video. */
export async function cutToFit(input: CommandInput<'fit_music'> = {}): Promise<CommandOutput<'fit_music'> | null> {
  const project = getProject();
  const music = input.clipId ? musicOf(project.assets, getSequence(), [input.clipId]) : lastMusic(project.assets, getSequence());
  if (!music) {
    toast('There is no music on the timeline.', { detail: 'Add some from the Audio panel first.' });
    return null;
  }
  if (!(await listenTo(music.asset))) return null;
  const done = run('fit_music', { ...input, clipId: music.run[0]!.id });
  if (!done) return null;
  const { clipIds, way, ways } = done.output;
  useFitting.setState((s) => ({ ways: { ...s.ways, [clipIds[0]!]: { way, ways } } }));
  // Whatever is changed next, such as the volume, is meant for all of it.
  select(clipIds);
  return done.output;
}

/** What the menu of a clip offers for music. */
export function musicEntries(ids: string[]): MenuEntry[] {
  const music = musicOf(getProject().assets, getSequence(), ids);
  return music ? [
    { label: 'Cut shots to it…', run: () => openMontage({ songId: music.asset.id }) },
    { label: 'Cut it to fit the video', run: () => void cutToFit({ clipId: music.run[0]!.id }) },
  ] : [];
}
