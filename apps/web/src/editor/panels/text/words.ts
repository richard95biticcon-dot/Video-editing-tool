/** What can be worked out from the words of a title alone. */
import { SMALL_PRINT, type RequiredLine, type TitlePreset } from '@cutroom/core';
import { countWords } from '../../../studios/ads/craft/wording';

/** What a style says while nobody has written anything. Small print has the line that every video of the brand needs, first one that is not in this one yet. */
export const firstWords = ({ id, sample }: Pick<TitlePreset, 'id' | 'sample'>, required: readonly RequiredLine[], titles: readonly string[]): string =>
  (id === SMALL_PRINT && (required.find(({ text }) => !titles.includes(text)) ?? required[0])?.text) || sample;

/** Long enough to read it, and never shorter than an opening title needs. */
export const secondsFor = (text: string): number => Math.max(3, Math.round((1 + countWords(text) * 0.33) * 10) / 10);

/** Something in square brackets still has to be filled in. */
export const hasBlank = (text: string): boolean => /\[[^\]]+\]/.test(text);

/** The same title with only its first letters or words visible: the rest keeps its place, marked as accent, to be painted in nothing. */
export function revealed(text: string, by: 'chars' | 'words', share: number): string {
  const plain = text.replace(/\*/g, '');
  const steps = [...plain.matchAll(by === 'chars' ? /\S/g : /\S+/g)];
  const last = steps[Math.ceil(steps.length * share) - 1];
  const cut = last ? last.index + last[0].length : 0;
  return plain.slice(0, cut) + plain.slice(cut).split('\n').map((line) => (line.trim() ? `*${line}*` : line)).join('\n');
}
