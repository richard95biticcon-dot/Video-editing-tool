/** What goes into a page to show to someone, how large that gets, and what speaks against it. Nothing here touches the window. */
import { PAGE_LIMIT, PAGE_VIDEOS, pageBytes, type PageChoice, type PageOrder } from '@cutroom/core';
import { bytes } from '../lib/format';

export type Picked = PageOrder['videos'][number];

/** Of files that are larger than this a small copy is offered first. Bytes. */
const LIGHT = 8e6;
/** What nearly every mail program still sends: mail makes files a third larger, and the usual limit is 20 MB. */
const MAIL_LIMIT = 15e6;
/** Less than this is not worth a worse picture. */
const WORTH_IT = 0.9;

export const pick = ({ jobId, fileName, sizeBytes, plays }: PageChoice): Picked => ({ jobId, name: fileName.replace(/\.\w+$/, ''), small: !plays || sizeBytes > LIGHT });

export interface Weight {
  bytes: number;
  /** There are small copies in it. They nearly always come out smaller. */
  most: boolean;
  /** Bytes with small copies of all of them, when that would help. */
  light: number | null;
  tooLarge: boolean;
  /** Mail programs refuse it. */
  heavy: boolean;
}

type Pair = { choice: PageChoice; picked: Picked };
/** An export that was deleted meanwhile cannot go in any more. */
const pairsOf = (choices: readonly PageChoice[], picks: readonly Picked[]): Pair[] => picks.flatMap((picked) => {
  const choice = choices.find((c) => c.jobId === picked.jobId);
  return choice ? [{ choice, picked }] : [];
});

export function weigh(choices: readonly PageChoice[], picks: readonly Picked[]): Weight {
  const pairs = pairsOf(choices, picks);
  const size = pageBytes(pairs.map(({ choice, picked }) => (picked.small ? choice.smallBytes : choice.sizeBytes)));
  const light = pageBytes(pairs.map(({ choice }) => choice.smallBytes));
  return { bytes: size, most: pairs.some((p) => p.picked.small), light: light < size * WORTH_IT ? light : null, tooLarge: size > PAGE_LIMIT, heavy: size > MAIL_LIMIT };
}

export const orderOf = (choices: readonly PageChoice[], picks: readonly Picked[], title: string, words: string): PageOrder => ({
  title: title.trim(), words: words.trim(), videos: pairsOf(choices, picks).map(({ picked, choice }) => ({ ...picked, name: picked.name.trim() || pick(choice).name })),
});

/** Why it cannot be made like this, or null. */
export function stopOf(order: PageOrder, { tooLarge, light, bytes: size }: Weight): string | null {
  if (!order.videos.length) return 'Tick at least one video.';
  if (order.videos.length > PAGE_VIDEOS) return `One page takes up to ${PAGE_VIDEOS} videos. Make two of it.`;
  if (tooLarge) return `Too large: ${bytes(size)}, and a page takes up to ${bytes(PAGE_LIMIT)}. ${light !== null && light <= PAGE_LIMIT ? 'Take small copies.' : 'Make two pages of it.'}`;
  return order.title ? null : 'Give it a title.';
}
