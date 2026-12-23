/** What the window for cutting to music works out: which files are meant and in which order, what is asked for, and what would come of it. */
import { byFilming, clipEnd, CommandError, mainTrack, runCommand, secondAt, type Asset, type CommandInput, type CommandOutput, type MontagePace, type Project, type Track } from '@cutroom/core';
import { byName, listLibrary, type Look } from '../panels/media/listing';
import { guessRole } from '../panels/media/tidy/guess';

/** `given`: as they were marked. `own`: as they were dragged in the window. */
export type Order = 'given' | 'filmed' | 'name' | 'own';

export interface Wishes {
  pace: MontagePace | 'beats';
  /** For every shot, when that is the pace. */
  beats: number;
  /** Each shot once, a number of seconds, or until the music ends. */
  length: 'once' | 'seconds' | 'end';
  seconds: number;
  slow: boolean;
  /** The sound of the shots stays, quietly. */
  quiet: boolean;
  /** In place of what is on the main track. */
  replace: boolean;
}
export const USUAL: Wishes = { pace: 'music', beats: 2, length: 'once', seconds: 30, slow: true, quiet: false, replace: false };

export interface Song {
  id: string;
  /** The second at which it begins. Null for one that stays where it lies on the timeline. */
  from: number | null;
}

type Assets = Project['assets'];

const NO_SHOT: ReadonlySet<string> = new Set(['logo', 'cutout', 'reference', 'export']);
const isFilmed = ({ role, layer, still }: Asset): boolean => !NO_SHOT.has(role ?? '') && !layer && !still;

/** In a folder from a phone that is a map or a ticket. */
const showsScreen = (asset: Asset): boolean => (asset.role ?? guessRole(asset)?.role) === 'screen-recording';

/**
 * The films and pictures among these files. Whoever marks a whole folder does not mean the logos and cut-outs in it, nor the screenshots: those only come
 * along when they were marked themselves, as `picked` says.
 */
export function shotsIn(assets: Assets, ids: readonly string[], picked: readonly string[] = ids): string[] {
  const seen = ids.filter((id) => assets[id]?.status === 'ready' && (assets[id].kind === 'video' || assets[id].kind === 'image'));
  const own = new Set(picked);
  const filmed = seen.filter((id) => isFilmed(assets[id]!) && (own.has(id) || !showsScreen(assets[id]!)));
  return filmed.length ? filmed : seen;
}
/** What is meant when nobody has marked anything: all that was filmed and photographed. */
export const allShots = (assets: Assets): string[] => shotsIn(assets, Object.keys(assets), []).filter((id) => isFilmed(assets[id]!));

/** Whether files were marked in an order of their own. Marked with one drag or as a folder, they come as the library shows them, and nobody meant anything by that. */
export function markedOneByOne(project: Pick<Project, 'assets' | 'bins'>, ids: readonly string[], look: Look): boolean {
  const shown = new Map(listLibrary(project, new Set(), look).assets.map((a, i) => [a.id, i]));
  const places = ids.map((id) => shown.get(id));
  return places.every((at) => at !== undefined) && places.some((at, i) => i > 0 && at! < places[i - 1]!);
}

/** `given` and `own` are orders that somebody made, so the ids are in it already. */
export function sorted(assets: Assets, ids: readonly string[], order: Order): string[] {
  if (order === 'given' || order === 'own') return [...ids];
  return ids.flatMap((id) => assets[id] ?? []).sort(order === 'name' ? byName : byFilming).map((a) => a.id);
}

/** Takes one out and puts it in front of another, or at the end. */
export function moved(ids: readonly string[], from: number, to: number): string[] {
  const rest = ids.filter((_, i) => i !== from);
  rest.splice(to > from ? to - 1 : to, 0, ids[from]!);
  return rest;
}

export const inputOf = (shots: readonly string[], song: Song | null, { pace, beats, length, seconds, slow, quiet, replace }: Wishes): CommandInput<'cut_to_music'> => ({
  shots: shots.map((assetId) => ({ assetId })),
  ...(song && song.from !== null ? { songId: song.id, songFrom: song.from } : {}),
  ...(length === 'seconds' ? { seconds } : length === 'end' ? { toEnd: true } : {}),
  ...(pace === 'beats' ? { beats } : { pace }),
  slow, sound: quiet ? 'quiet' : 'off', replace,
});

export interface Plan extends Pick<CommandOutput<'cut_to_music'>, 'cuts' | 'left'> {
  /** Frames of the timeline, which is the one that would be there afterwards. */
  start: number;
  end: number;
  fps: number;
  main: Track;
  music: Track;
}

/** Makes the edit on a copy, so that what is shown is what would be made. Gives the reason when it cannot be made. */
export function planOf(project: Project, input: CommandInput<'cut_to_music'>): Plan | CommandError {
  try {
    const made = runCommand(project, 'cut_to_music', input);
    const { cuts, left, trackId } = made.output as CommandOutput<'cut_to_music'>;
    const seq = made.project.sequences[made.project.activeSequenceId]!;
    const main = mainTrack(seq)!;
    const ids = new Set(cuts.map((c) => c.clipId));
    const clips = main.clips.filter((c) => ids.has(c.id));
    return { cuts, left, start: clips[0]!.start, end: clipEnd(clips.at(-1)!), fps: seq.fps, main, music: seq.tracks.find((t) => t.id === trackId)! };
  } catch (error) {
    if (error instanceof CommandError) return error;
    throw error;
  }
}

/** Which seconds of the song are heard under the shots. */
export function heardOf({ music, start, end, fps }: Plan, songId: string): { from: number; to: number } | null {
  const pieces = music.clips.filter((c) => c.assetId === songId && c.start < end && clipEnd(c) > start);
  const [first, last] = [pieces[0], pieces.at(-1)];
  if (!first || !last) return null;
  return { from: secondAt(first, Math.max(0, start - first.start), fps), to: secondAt(last, Math.min(last.duration, end - last.start), fps) };
}

/** The beginning of a bar that is nearest to a second, or the nearest beat where nobody knows the bars. Before anybody has listened to it, the second itself. */
export function nearestBar({ beats = [], repeats }: Asset, second: number): number {
  const first = repeats ? beats.findIndex((at) => at >= repeats.one - 0.05) : 0;
  const starts = repeats ? beats.filter((_, i) => (i - first) % repeats.bar === 0) : beats;
  return starts.length ? starts.reduce((best, at) => (Math.abs(at - second) < Math.abs(best - second) ? at : best)) : second;
}
