/** One end card for many videos: who can have it, and what it does to each of them. The work itself is the edit `share_end_card`. */
import { CommandError, endCardClips, endCardOf, endCardPlace, exactFps, MUSIC_OVER, musicShort, runCommand, sequenceDuration, timelinesOf, type CommandInput, type EndCard, type Project, type Sequence } from '@cutroom/core';
import { useEffect, useMemo, useReducer } from 'react';
import { create } from 'zustand';
import { plural } from '../../lib/format';
import { inOrder } from '../../lib/names';
import { toast } from '../../state/app';
import { perProject } from '../../state/perProject';
import { getProject, getSequence, run, runTogether, undo, useProjectStore } from '../../state/project';
import { drawFrame, inTurn } from '../../studios/ads/media/posters';
import { listenTo } from '../musicFit';

export const useSharing = create<{ fromId: string | null }>(() => ({ fromId: null }));
perProject(useSharing);

/** Asks which other videos are to end like this one. */
export const openSharing = (fromId = getSequence().id): void => useSharing.setState({ fromId });
export const closeSharing = (): void => useSharing.setState({ fromId: null });

const heard = () => ({ transcripts: useProjectStore.getState().transcripts });

/** Whether there is anybody to share with. */
export const hasOthers = (): boolean => timelinesOf(getProject()).length > 1;
/** Whether these clips are all on the end card of the open timeline. */
export function onEndCard(clipIds: readonly string[]): boolean {
  const card = endCardOf(getProject(), getSequence(), heard());
  const own = new Set(card && endCardClips(card).map((c) => c.id));
  return clipIds.length > 0 && clipIds.every((id) => own.has(id));
}

/** The end card of a timeline. Where nothing says that it has one, that is its last shot. */
export function cardIn(project: Project, seq: Sequence): { card: EndCard | null; sure: boolean } {
  const card = endCardOf(project, seq, heard());
  return { card: card ?? endCardOf(project, seq, { ...heard(), whatever: true }), sure: !!card };
}

export interface Candidate {
  seq: Sequence;
  /** What it ends with now. */
  card: EndCard | null;
  /** Why it has to stay as it is. */
  why: string | null;
}

/** Every other video of the project. `instead`: the card is to go into the place of the last shot where there is none yet. */
export function candidates(project: Project, from: Sequence, instead: boolean): Candidate[] {
  const { card } = cardIn(project, from);
  if (!card) return [];
  return timelinesOf(project).filter((s) => s.id !== from.id).sort((a, b) => inOrder(a.name, b.name)).map((seq) => {
    const place = (last: boolean) => endCardPlace(project, from, card, seq, { ...heard(), instead: last });
    const { old, why } = place(false);
    return { seq, card: old, why: why ?? (instead && !old ? place(true).why : null) };
  });
}

export interface How {
  /** Only the look: the words and pictures there stay. */
  own: boolean;
  /** It takes the place of the last shot. */
  instead: boolean;
}

/** How a video ends, with the card in it or as it is. */
export interface Ending {
  picture: string | null;
  seconds: number;
  notes: string[];
  /** It has this card already. */
  same: boolean;
  /** The file of its music, when that is over before the card is. */
  song: string | null;
}

const secondsOf = (seq: Sequence): number => sequenceDuration(seq) / exactFps(seq.fps);

const input = (from: string, to: readonly string[], { own, instead }: How, bare: readonly string[]) => ({ from, to: [...to], words: own ? 'own' : 'mine', instead: instead ? [...bare] : [] }) satisfies CommandInput<'share_end_card'>;

/** What differs between two copies of the same thing. */
const HIDDEN = new Set(['id', 'linkId', 'groupId', 'origin', 'seat', 'name']);
function contentOf(project: Project, seq: Sequence): string | null {
  const card = endCardOf(project, seq, heard());
  return card && JSON.stringify(endCardClips(card), (key, value: unknown) => (HIDDEN.has(key) ? undefined : key === 'sequenceId' ? project.sequences[value as string]?.tracks : value));
}

export function songShort(project: Project, seq: Sequence): string | null {
  const { card } = cardIn(project, seq);
  return (card && musicShort(project, seq, card)?.clip.assetId) ?? null;
}

/** Late enough for everything to have come in, and before anything goes again. */
const LATE = 0.7;
function lookAt(project: Project, seq: Sequence): number {
  const { card } = cardIn(project, seq);
  if (!card) return 0;
  const start = Math.min(card.seam, ...card.parts.map((p) => p.clip.start));
  return Math.round(start + (card.end - start) * LATE);
}

/** Tries it on a copy, and draws how that ends. `how` null: as it is now. */
export async function endingOf(project: Project, fromId: string, seq: Sequence, how: How | null): Promise<Ending> {
  let then = project;
  let notes: string[] = [];
  if (how) {
    try {
      const done = runCommand(project, 'share_end_card', input(fromId, [seq.id], how, [seq.id]), heard());
      then = done.project;
      notes = done.notes.map((note) => note.replace(`"${seq.name}": `, ''));
    } catch (error) {
      if (!(error instanceof CommandError)) throw error;
      notes = [error.message];
    }
  }
  const after = then.sequences[seq.id]!;
  // Without the picture all else is still worth knowing.
  const picture = await drawFrame(then, after, lookAt(then, after), 300).catch(() => null);
  const before = how && contentOf(project, seq);
  return { picture, seconds: secondsOf(after), notes: notes.filter((note) => !note.startsWith(MUSIC_OVER)), same: before !== null && before === contentOf(then, after), song: songShort(then, after) };
}

const keyOf = (seq: Sequence, how: How | null): string => [seq.id, how && [how.own, how.instead]].join();

/** The endings of all of these, found one after the other. Until the wanted one is there it gives the last one that was known, without its notes. */
export function useEndings(project: Project, fromId: string, wanted: readonly { seq: Sequence; how: How | null }[]): (seq: Sequence, how: How | null) => Ending | undefined {
  const [, show] = useReducer((n: number) => n + 1, 0);
  const known = useMemo(() => ({ project, endings: new Map<string, Ending>(), last: new Map<string, Ending>() }), [project]);
  const keys = wanted.map(({ seq, how }) => keyOf(seq, how)).join(' ');
  useEffect(() => {
    let over = false;
    for (const { seq, how } of wanted) {
      const key = keyOf(seq, how);
      inTurn(async () => {
        if (over || known.endings.has(key)) return;
        const ending = await endingOf(known.project, fromId, seq, how);
        known.endings.set(key, ending);
        known.last.set(seq.id, ending);
        if (!over) show();
      });
    }
    return () => { over = true; };
  }, [known, fromId, keys]);
  useEffect(() => () => {
    for (const { picture } of known.endings.values()) if (picture) URL.revokeObjectURL(picture);
  }, [known]);
  return (seq, how) => {
    const last = known.last.get(seq.id);
    return known.endings.get(keyOf(seq, how)) ?? (last && { ...last, notes: [], same: false });
  };
}

/**
 * Puts it into all of these, in one step to take back. `bare`: those of them that did not end with a card. `songs`: music that is to play on until the end,
 * with a part of it again. False when nothing was changed.
 */
export async function share(from: Sequence, to: readonly string[], how: How, bare: readonly string[], songs: readonly string[]): Promise<boolean> {
  const { id, assets } = getProject();
  for (const song of songs) if (assets[song]) await listenTo(assets[song]);
  if (getProject().id !== id) return false;
  const notes: string[] = [];
  if (!runTogether('Same end card', (options) => { notes.push(...run('share_end_card', { ...input(from.id, to, how, bare), music: songs.length ? 'fit' : 'leave' }, options).notes); })) return false;
  toast(`${plural(to.length, 'video')} ${to.length > 1 ? 'end' : 'ends'} with the card of "${from.name}" now.`, {
    tone: 'ok', action: { label: 'Undo', run: undo }, ...(notes.length ? { detail: [...notes.slice(0, 2), ...(notes.length > 2 ? [`${plural(notes.length - 2, 'more note')} like this.`] : [])].join(' ') } : {}),
  });
  return true;
}
