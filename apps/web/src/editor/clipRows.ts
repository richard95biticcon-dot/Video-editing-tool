/** Every clip of a timeline in words, for finding one: the list beside the timeline and the command search. */
import { allClips, cardTexts, effectDef, look, transitionDef, wordsText, type Clip, type Project, type Sequence } from '@cutroom/core';
import { speedText } from '../lib/format';
import { KIND_NAMES } from './inspector/clips';
import { matches } from './panels/match';
import { clipLook, displayTracks, type ClipLook } from './timeline/geometry';

export interface ClipRow {
  id: string;
  name: string;
  kind: Clip['kind'];
  /** Its colour on the timeline. */
  look: ClipLook;
  trackId: string;
  track: string;
  /** Frames. */
  start: number;
  duration: number;
  /** Neither seen nor heard. */
  off: boolean;
  assetId?: string;
  /** Other things it is found by: its file, its track, its effects, what was done to it. */
  words: string;
}

/** What stands on a clip: the words of a title or a caption, else its name. */
export function nameOfClip(clip: Clip, nested?: Sequence): string {
  if (clip.text) return clip.text.text.replace(/\*/g, '').replace(/\n/g, ' ') || 'Empty title';
  if (clip.caption) return wordsText(clip.caption.words);
  return nested?.name ?? clip.name;
}

function wordsFor(clip: Clip, track: string, file: string | undefined, nested: Sequence | undefined): string {
  return [
    KIND_NAMES[clip.kind], track, file, clip.note, ...(clip.card ? cardTexts(clip.card) : []), ...(nested?.scene ? ['scene', ...allClips(nested).map(({ clip: piece }) => piece.text?.text)] : []),
    look(clip.color.lut)?.name, ...clip.effects.map((e) => effectDef(e.type)?.name), clip.transitionIn && `${transitionDef(clip.transitionIn.type)?.name} transition`,
    clip.origin === 'ai' && 'made by AI', !clip.enabled && 'off disabled', clip.assetId && clip.audio.muted && 'muted', clip.reversed && 'reversed', clip.speed === 0 && 'frozen freeze',
    clip.ramp ? 'speed ramp' : clip.speed !== 0 && clip.speed !== 1 && `speed ${speedText(clip.speed)}`,
  ].filter(Boolean).join(' ');
}

/** In the order in which they play. What starts together is listed from the top track down. */
export function clipRows(project: Project, seq: Sequence): ClipRow[] {
  return displayTracks(seq)
    .flatMap((track) => track.clips.map((clip): ClipRow => {
      const asset = clip.assetId ? project.assets[clip.assetId] : undefined;
      const nested = clip.sequenceId ? project.sequences[clip.sequenceId] : undefined;
      return {
        id: clip.id, name: nameOfClip(clip, nested), kind: clip.kind, look: clipLook(clip, track), trackId: track.id, track: track.name, start: clip.start, duration: clip.duration,
        off: !clip.enabled || (track.kind === 'audio' ? track.muted || clip.audio.muted : track.hidden), ...(asset ? { assetId: asset.id } : {}), words: wordsFor(clip, track.name, asset?.name, nested),
      };
    }))
    .sort((a, b) => a.start - b.start);
}

export const SHOWN = {
  all: { label: 'All', kinds: null },
  footage: { label: 'Footage', kinds: ['video', 'image', 'sequence'] },
  words: { label: 'Titles', kinds: ['text', 'card', 'shape', 'solid', 'adjustment'] },
  captions: { label: 'Captions', kinds: ['caption'] },
  sound: { label: 'Sound', kinds: ['audio'] },
} as const satisfies Record<string, { label: string; kinds: readonly Clip['kind'][] | null }>;
export type Shown = keyof typeof SHOWN;

export const findRows = (rows: readonly ClipRow[], query: string, shown: Shown): ClipRow[] => {
  const kinds: readonly string[] | null = SHOWN[shown].kinds;
  return rows.filter((row) => (!kinds || kinds.includes(row.kind)) && matches(query, row.name, row.words));
};

/** The last row that has begun at a frame: where a playing video is in the list. -1 before the first. */
export function rowAt(rows: readonly Pick<ClipRow, 'start'>[], frame: number): number {
  let [low, high] = [0, rows.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (rows[middle]!.start <= frame) low = middle + 1;
    else high = middle;
  }
  return low - 1;
}
