/**
 * How a video is made, in numbers and in words: how often the picture changes and whether it does so on the beat, how loud it is, its colours and its
 * captions. Of a finished film and of the open timeline, side by side. What the film shows, says and plays is no part of it.
 */
import { audibleClips, beatFrames, captionPreset, clipEnd, exactFps, musicOn, paceOf, rhythmOf, sequenceDuration, shotCuts, visibleTracks, type Asset, type CaptionLook, type CaptionStyle, type OnBeat, type Pace, type Project, type Sequence } from '@cutroom/core';
import type { Measured } from '@cutroom/engine';

export interface Manner {
  seconds: number;
  /** Seconds at which another shot begins. */
  cuts: number[];
  pace: Pace;
  rhythm: OnBeat | null;
  /** LUFS. Null for a silent film. */
  loudness: number | null;
  /** Null when hardly anything shows of it. */
  colours: Measured | null;
  captions: CaptionLook | null;
}

export const TRAITS = { pace: 'Pace', beat: 'Cuts and music', captions: 'Captions', colours: 'Colours', loudness: 'Loudness' } as const;
export type Trait = keyof typeof TRAITS;
/** In the order in which they are done together: cuts first, because the beat moves them. */
export const traits = Object.keys(TRAITS) as Trait[];

/** The part of it that the server knows about a file. */
export function heardAndCut({ duration, scenes = [], beats = [], loudness }: Asset): Pick<Manner, 'seconds' | 'cuts' | 'pace' | 'rhythm' | 'loudness'> {
  const cuts = scenes.filter((at) => at > 0.1 && at < duration - 0.1);
  return { seconds: duration, cuts, pace: paceOf(cuts, duration), rhythm: rhythmOf(cuts, beats), loudness: loudness ?? null };
}

/** The same of a timeline, as far as it can be told without looking at it, and what there is to work with. */
export interface Own {
  seconds: number;
  cuts: number[];
  pace: Pace;
  rhythm: OnBeat | null;
  /** What the finished file is brought to. */
  loudness: number;
  captions: CaptionStyle | null;
  music: boolean;
  /** Somebody can be heard, so captions can be written, and written again. Not on a translation: its captions are not in the language of the footage. */
  speech: boolean;
  /** The track whose cuts may move to a beat. Null when there is none, or when that would clip what people say. */
  beatTrack: string | null;
  /** The clips whose colours can be changed without making a product, a logo or a screen look wrong. */
  footage: string[];
}

const AS_THEY_ARE: ReadonlySet<Asset['role']> = new Set(['product', 'cutout', 'logo', 'screen-recording']);

export function ownManner(project: Project, seq: Sequence): Own {
  const rate = exactFps(seq.fps);
  const seconds = sequenceDuration(seq) / rate;
  const cuts = shotCuts(project, seq).map((frame) => frame / rate);
  const written = seq.tracks.find((t) => t.role === 'captions' && t.clips.length > 0);
  const heard = audibleClips(project, seq);
  // Only where one clip follows right after another is there a cut to move.
  const movable = seq.tracks.filter((t) => !t.locked && t.clips.some((c, i) => i > 0 && clipEnd(t.clips[i - 1]!) === c.start));
  const beatTrack = movable.find((t) => t.role === 'broll') ?? movable.find((t) => t.role === 'main' && heard.every(({ track }) => track.id !== t.id));
  return {
    seconds, cuts, pace: paceOf(cuts, seconds), rhythm: rhythmOf(cuts, beatFrames(project, seq).map((frame) => frame / rate)), loudness: seq.loudness,
    captions: written ? (written.captionStyle ?? captionPreset('punch')) : null, music: musicOn(project, seq).length > 0, speech: heard.length > 0 && !seq.language, beatTrack: beatTrack?.id ?? null,
    footage: visibleTracks(seq).filter((t) => !t.locked).flatMap((t) => t.clips.filter((c) => {
      const asset = project.assets[c.assetId ?? ''];
      return c.enabled && (c.kind === 'video' || c.kind === 'image') && asset && !asset.hasAlpha && !AS_THEY_ARE.has(asset.role);
    }).map((c) => c.id)),
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// In words

const paceWords = ({ shots, perMinute, usual }: Pace): string => (shots < 2 ? 'One shot from beginning to end' : `${Math.round(perMinute)} shots a minute, mostly ${usual.toFixed(1)} s each`);

export const BEATS = { 1: 'the beat', 2: 'every second beat', 4: 'every fourth beat' } as const;
const beatWords = (rhythm: OnBeat | null): string =>
  !rhythm ? 'Too few cuts, or no steady beat' : rhythm.every ? `${rhythm.on} of ${rhythm.of} cuts on ${BEATS[rhythm.every]}` : `${rhythm.on} of ${rhythm.of} cuts on a beat`;

const PLACES: [below: number, words: string][] = [[-0.3, 'at the top'], [-0.12, 'above the middle'], [0.08, 'in the middle'], [0.2, 'below the middle'], [0.34, 'in the lower third'], [Infinity, 'at the bottom']];
const captionWords = (size: number, y: number, words: number): string => `Size ${Math.round(size)}, ${PLACES.find(([below]) => y < below)![1]}, ${words < 2 ? 'one word' : `up to ${words} words`} at once`;

/** Nobody sees the difference of one word. */
export const manyAlike = (some: number, others: number): boolean => Math.abs(some - others) <= 1;

/** The size that letters of a font need to be as high as those of a film. `capital` is the height of its capitals at size 1. */
export const sizeLike = ({ letter }: Pick<CaptionLook, 'letter'>, capital: number): number => Math.round((letter * 1080) / capital);

export function colourWords({ tones, casts, colour }: Measured): string {
  const middle = tones[4]!;
  const contrast = tones[7]! - tones[1]!;
  const [blue, red] = [0, 1].map((i) => (casts[1]![i]! + casts[2]![i]!) / 2) as [number, number];
  const pick = (v: number, ...steps: [least: number, words: string][]): string[] => steps.filter(([least]) => v >= least).slice(-1).map(([, words]) => words).filter(Boolean);
  const words = [
    ...pick(middle, [0, 'dark'], [0.27, 'rather dark'], [0.36, ''], [0.55, 'rather bright'], [0.66, 'bright']),
    ...pick(contrast, [0, 'soft'], [0.38, ''], [0.7, 'with strong contrast']),
    ...pick(red - blue, [-1, 'cool'], [-0.025, ''], [0.025, 'warm']),
    ...pick(colour, [0, 'almost without colour'], [0.03, 'muted colours'], [0.07, ''], [0.13, 'strong colours']),
    ...pick(tones[0]!, [0.1, 'faded blacks']),
  ].join(', ');
  return words ? words[0]!.toUpperCase() + words.slice(1) : 'Natural light and colours';
}

// ---------------------------------------------------------------------------------------------------------------------
// Side by side

export interface Compared {
  trait: Trait;
  theirs: string;
  /** Null where it takes a look to know, or where there is nothing yet. */
  ours: string | null;
  /** It is like that here already. */
  alike: boolean;
  /** Why it cannot be done the same way. */
  why: string | null;
  /** Something worth knowing before it is done. */
  note?: string;
}

const NOTHING = 'The timeline is still empty.';

/** Every trait of a film beside the open timeline. `capital` is the height of a capital letter at size 1 in the font of its captions. */
export function compared(film: Manner, own: Own, capital: number): Compared[] {
  const row = (trait: Trait, theirs: string, ours: string | null, alike: boolean, why: string | null = null, note?: string): Compared => ({ trait, theirs, ours, alike: alike && !why, why, ...(note ? { note } : {}) });
  const { captions, loudness } = film;
  const every = film.rhythm?.every;
  // Every fourth beat is on every second one too.
  const onBeat = !!every && !!own.rhythm?.every && own.rhythm.every % every === 0;
  const [size, mine] = [captions && sizeLike(captions, capital), own.captions];
  return [
    row('pace', paceWords(film.pace), own.seconds ? paceWords(own.pace) : null, own.pace.perMinute >= 0.9 * film.pace.perMinute, film.pace.shots < 2 ? 'There are no cuts in it.' : own.seconds ? null : NOTHING,
      own.pace.perMinute > 1.25 * film.pace.perMinute ? 'Yours changes more often than that.' : undefined),
    row('beat', beatWords(film.rhythm), own.rhythm && beatWords(own.rhythm), onBeat,
      !every ? 'It is not cut to its music.' : onBeat ? null : !own.music ? 'Put music on the music track first.' : own.pace.shots < 2 ? 'There are no cuts on this timeline yet.' : !own.beatTrack ? 'The cuts here are in what people say, and moving them would clip words. New ones from “Pace” do land on a beat.' : null),
    row('captions', captions ? captionWords(size!, captions.y, captions.words) : 'None were found', mine && captionWords(mine.size, mine.y, mine.maxWords),
      !!captions && !!mine && Math.abs(Math.log(mine.size / size!)) < 0.06 && Math.abs(mine.y - captions.y) < 0.03 && (!own.speech || manyAlike(mine.maxWords, captions.words)), !captions ? 'There is nothing to take over.' : !mine && !own.speech ? 'Nobody can be heard on this timeline.' : null),
    row('colours', film.colours ? colourWords(film.colours) : 'Hardly anything shows', null, false, !film.colours ? 'There is nothing to take over.' : own.footage.length ? null : 'There is no footage on this timeline whose colours could change.'),
    row('loudness', loudness === null ? 'Silent' : `${loudness.toFixed(1)} LUFS`, `${own.loudness.toFixed(1)} LUFS`, loudness !== null && Math.abs(loudness - own.loudness) < 0.75, loudness === null ? 'There is nothing to take over.' : null,
      loudness !== null && loudness > -13 ? 'TikTok, Instagram and YouTube turn everything down to about -14, so louder than that is not heard there.' : undefined),
  ];
}
