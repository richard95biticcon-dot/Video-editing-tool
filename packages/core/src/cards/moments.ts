/**
 * What moves on a card, as a function of the seconds since it began: nothing remembers the frame before, so scrubbing
 * back and forth shows the same as playing. Times are the clip's own, which a trimmed or split card keeps.
 */
import type { CardFields } from './fields';
import { partsOf } from './figures';

/** How far something is that starts at `from` and takes `seconds`: 0 to 1. In hundredths, so that a card at rest is always the same picture. */
const done = (t: number, from: number, seconds: number): number => Math.round(Math.min(1, Math.max(0, (t - from) / seconds)) * 100) / 100;
const lettersOf = (text: string): number => [...text].length;

export interface ChatMessage {
  text: string;
  /** Written by the person whose phone it is: on the right. */
  mine: boolean;
  at: number;
}

export const chatMessages = (card: CardFields): ChatMessage[] =>
  card.lines('messages').map((line, i) => ({ mine: line.startsWith('>'), text: line.replace(/^>\s*/, ''), at: i * card.number('pace') }));

/** A conversation grows until it is this much taller than wide. After that the oldest messages move out at the top. */
export const CHAT_SHAPE = 1.2;

/** How long one message takes to pop in. */
const ARRIVES = 0.2;

/** Until the last message is there. */
export const chatArrives = (card: CardFields): number => (chatMessages(card).at(-1)?.at ?? 0) + ARRIVES;

export const chatSeconds = (card: CardFields): number => {
  const last = chatMessages(card).at(-1);
  return (last?.at ?? 0) + 1.5 + lettersOf(last?.text ?? '') / 20;
};

/** `arrived` is 0 to 1 for each message. `typing` says which one is being written on the other side, how far the dots for it have come in, and which dot is up. */
export function chatAt(card: CardFields, t: number): { arrived: number[]; typing: { message: number; shown: number; dot: number } | null } {
  const messages = chatMessages(card);
  // The first one is there from the start: a card that begins empty looks broken.
  const arrived = messages.map(({ at }, i) => (i ? done(t, at, ARRIVES) : 1));
  const wait = card.number('pace') * 0.6;
  // The dots stay until there is something of the message to see, so that nothing flickers between the two.
  const message = card.on('typing') ? messages.findIndex(({ mine, at }, i) => !mine && !arrived[i] && t >= at - wait) : -1;
  return { arrived, typing: message < 0 ? null : { message, shown: done(t, messages[message]!.at - wait, ARRIVES), dot: Math.floor(t * 5) % 3 } };
}

/** Before the first letter is typed. */
const LOOKING = 0.4;
export const searchTyped = (card: CardFields): number => LOOKING + lettersOf(card.text('text')) / Math.max(1, card.number('speed'));
/** From the last letter until the suggestions are open. */
const OPENS = { wait: 0.2, takes: 0.25 };
export const searchOpens = (card: CardFields): number => searchTyped(card) + OPENS.wait + OPENS.takes;

export const searchSeconds = (card: CardFields): number => searchTyped(card) + (card.lines('results').length ? 2.5 : 1.5);

export function searchAt(card: CardFields, t: number): { letters: number; cursor: boolean; results: number } {
  const end = searchTyped(card);
  const letters = Math.min(lettersOf(card.text('text')), Math.max(0, Math.floor((t - LOOKING) * card.number('speed') + 1e-6)));
  const waiting = t < LOOKING ? t : t - end;
  return { letters, cursor: waiting < 0 || waiting % 1 < 0.5, results: done(t, end + OPENS.wait, OPENS.takes) };
}

/** `left` is in whole seconds, the way a clock counts; `share` is what is left of the ring. */
export function countdownAt(card: CardFields, t: number): { left: number; share: number } {
  const from = card.number('from');
  const left = Math.min(from, Math.max(0, from - t));
  return { left: Math.max(0, Math.ceil(left - 1e-6)), share: Math.round((left / from) * 500) / 500 };
}

const DROP = { struck: 0.5, lands: 0.8, takes: 0.3 };
/** Nothing is struck through when there is no old price, and then the new one is there at once. */
export const priceAt = (card: CardFields, t: number): { struck: number; landed: number } =>
  card.text('was') ? { struck: done(t, DROP.struck, DROP.takes), landed: done(t, DROP.lands, DROP.takes) } : { struck: 0, landed: 1 };
export const priceLands = (card: CardFields): number => (card.text('was') ? DROP.lands + DROP.takes : 0);

export const checklistAt = (card: CardFields, t: number): { ticked: number[] } => ({ ticked: card.lines('items').map((_, i) => done(t, 0.5 + i * card.number('pace'), 0.35)) });

export const reviewAt = (_card: CardFields, t: number): { shown: number } => ({ shown: done(t, 0.25, 0.8) });
export const pollAt = (_card: CardFields, t: number): { filled: number } => ({ filled: done(t, 0.5, 0.9) });
export const stepsAt = (_card: CardFields, t: number): { filled: number } => ({ filled: done(t, 0.3, 0.6) });

// ---------------------------------------------------------------------------------------------------------------------
// Charts

/** They begin to build themselves up when they have arrived on the picture. */
export const CHART_BEGINS = 0.35;
/** Fine enough for a line that takes ten seconds. Something that takes no time is there from the start. */
const along = (t: number, from: number, seconds: number): number => (seconds > 0 ? Math.round(Math.min(1, Math.max(0, (t - from) / seconds)) * 1000) / 1000 : 1);

/** Until every number is there. */
export const chartBuilt = (card: CardFields): number => (card.number('build') > 0 ? CHART_BEGINS + card.number('build') : 0);

/** Bars grow one after the other, and the last one is done when the time is up. */
export function barsAt(card: CardFields, t: number): { grown: number[] } {
  const [count, seconds] = [partsOf(card).length, card.number('build')];
  const each = count > 1 ? seconds * 0.6 : seconds;
  return { grown: Array.from({ length: count }, (_, i) => along(t, CHART_BEGINS + (count > 1 ? ((seconds - each) * i) / (count - 1) : 0), each)) };
}

/** `built` is how far a line, a ring or a number is, and `landed` how far the end of it has settled. */
export const chartAt = (card: CardFields, t: number): { built: number; landed: number } =>
  ({ built: along(t, CHART_BEGINS, card.number('build')), landed: card.number('build') > 0 ? done(t, chartBuilt(card) - 0.05, 0.3) : 1 });
