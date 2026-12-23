/**
 * Who speaks. A transcriber only numbers the voices it tells apart, file by file. The names, the colours and who really says
 * what are kept in the project, by the seconds of the file, so that they outlive a new transcript that counts differently.
 */
import { inkOn } from './captions';
import type { CaptionStyle, Person, Project, TranscriptWord, Turn } from './types';
import type { Range } from './transcripts';

/** Light enough to read on footage and on a dark label. Neighbours differ clearly. */
export const SPEAKER_COLORS = ['#ffd23f', '#5cc8ff', '#ff8f6b', '#7fe08c', '#ff9ac6', '#5fe0cf', '#ffb057', '#c9d8e8'];

type Voices = Pick<Project, 'people' | 'voices'>;

const middle = (word: Pick<TranscriptWord, 'start' | 'end'>): number => (word.start + word.end) / 2;

export const sameName = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

export const personNamed = (project: Pick<Project, 'people'>, name: string): Person | undefined => Object.values(project.people ?? {}).find((p) => sameName(p.name, name));

/** What a voice is called as long as nobody has given it a name. */
export const isNumbered = (name: string): boolean => /^speaker \d+$/i.test(name.trim());

/** Answers who speaks at a moment of a recording. Null when nothing is known beyond the transcript. Ask in the order of time: it walks along. */
export function whoSpeaks(project: Voices, assetId: string): ((word: Pick<TranscriptWord, 'start' | 'end'>) => Person | undefined) | null {
  const turns = project.voices?.[assetId];
  if (!turns?.length) return null;
  let at = 0;
  return (word) => {
    const time = middle(word);
    if (time < turns[at]!.start) at = 0;
    while (at < turns.length - 1 && time >= turns[at]!.end) at++;
    const turn = turns[at]!;
    return time >= turn.start && time < turn.end ? project.people?.[turn.person] : undefined;
  };
}

/** Gives a stretch to one person, or to nobody with null, whoever had it before. */
export function giveTurn(turns: readonly Turn[], { start, end }: Range, person: string | null): Turn[] {
  const rest = turns.flatMap((t) => (t.end <= start || t.start >= end ? [t] : [{ ...t, end: start }, { ...t, start: end }].filter((part) => part.end - part.start > 1e-6)));
  const all = [...rest, ...(person ? [{ person, start, end }] : [])].sort((a, b) => a.start - b.start);
  const out: Turn[] = [];
  for (const turn of all) {
    const last = out[out.length - 1];
    if (last && last.person === turn.person && turn.start - last.end < 1e-6) last.end = Math.max(last.end, turn.end);
    else out.push({ ...turn });
  }
  return out;
}

/**
 * The stretches in which these words are said, each from halfway after the word before to halfway before the word after. That leaves
 * room for a new transcript that hears a word begin a little earlier.
 */
export function stretchesOf<W extends TranscriptWord>(words: readonly W[], wanted: (word: W, index: number) => boolean, length: number): Range[] {
  const out: Range[] = [];
  words.forEach((word, i) => {
    if (!wanted(word, i)) return;
    const before = words[i - 1];
    const after = words[i + 1];
    // People interrupt each other, so the edges of two words can lie the wrong way round. The middle of a word always counts.
    const start = before ? Math.min(middle(word), (before.end + word.start) / 2) : 0;
    const end = after ? Math.max(middle(word) + 1e-3, (word.end + after.start) / 2) : Math.max(length, word.end);
    const last = out[out.length - 1];
    if (last && start <= last.end + 1e-6) last.end = Math.max(last.end, end);
    else out.push({ start, end });
  });
  return out;
}

/** The next colour that nobody has yet. */
export function freeColor(people: readonly Pick<Person, 'color'>[]): string {
  return SPEAKER_COLORS.find((color) => !people.some((p) => p.color === color)) ?? SPEAKER_COLORS[people.length % SPEAKER_COLORS.length]!;
}

/** What a style has from whoever speaks, in place of its own. */
function fromSpeaker(style: CaptionStyle, color: string): Partial<Pick<CaptionStyle, 'fill' | 'activeColor' | 'activeBox' | 'box'>> {
  const ink = inkOn(color);
  if (style.animation === 'box') return { activeBox: color, activeColor: ink };
  const lightLabel = style.box.mode !== 'none' && inkOn(style.box.color) === '#101010';
  if (lightLabel) return { box: { ...style.box, color }, fill: ink, activeColor: ink };
  return style.animation === 'highlight' || style.animation === 'pop' ? { activeColor: color } : { fill: color, activeColor: color };
}

/**
 * A caption style in the colour of whoever speaks. Styles that mark the spoken word mark it in that colour, a light label takes it as its
 * background, and everything else is written in it. So the look stays what was chosen.
 */
export function inSpeakerColor(style: CaptionStyle, color: string): CaptionStyle {
  const { fillTo, ...plain } = style;
  const theirs = fromSpeaker(style, color);
  return { ...plain, ...theirs, ...(fillTo && !theirs.fill ? { fillTo } : {}) };
}

/** The colours of a style that do not show as long as captions are in those of the speakers. */
export const speakersTake = (style: CaptionStyle): ReadonlySet<string> => new Set(Object.keys(fromSpeaker(style, style.fill)));
