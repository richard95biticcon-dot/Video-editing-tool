/** Every ready-made graphic: what it is for, what can be written on it, and how long it needs. packages/engine draws them (raster/cards). */
import { aspectOf } from '../defaults';
import { refScale, type Size } from '../layout';
import type { CardContent, Clip } from '../types';
import { countWords, lengthInLetters } from '../unspaced';
import { CardFields, readable, type CardField, type Given } from './fields';
import { chartTrouble, linesOf, partsOf } from './figures';
import { CHAT_SHAPE, chartBuilt, chatArrives, chatMessages, chatSeconds, priceLands, searchOpens, searchSeconds, searchTyped } from './moments';
import { STICKER_TEMPLATES } from './stickers';

export interface CardTemplate {
  id: string;
  name: string;
  /** When to use it, for a person who is choosing and for the AI. */
  use: string;
  fields: CardField[];
  /** The field a card is known by on the timeline. */
  title: string;
  /** Reference pixels, for a new card. */
  width: number;
  /** Where its middle goes, as a fraction of the frame from the centre. */
  y: number;
  motionIn?: string;
  /** A soft shadow lifts it off the picture behind it. */
  lifted: boolean;
  /** Belongs to the rest of the video rather than to a moment of it. */
  whole?: boolean;
  /** Seconds until everything has happened and could be read. */
  seconds: (card: CardFields) => number;
  /** About how tall it gets, in reference pixels, for finding a place before anything has measured it. */
  height: (card: CardFields, width: number) => number;
  /** The same for its width, for one that is only as wide as its words. */
  wide?: (card: CardFields, width: number) => number;
  /** The colour its words lie on, for one without a background. Empty when that is the picture. */
  under?: (card: CardFields) => string;
}

// ---------------------------------------------------------------------------------------------------------------------
// Fields that several of them share

type More = Pick<CardField, 'hint' | 'when' | 'appears' | 'trouble'>;
const words = (key: string, name: string, start: Extract<CardField, { type: 'text' }>['start'], max: number, more: More & { lines?: boolean; hidden?: boolean } = {}): CardField => ({ key, name, type: 'text', start, max, ...more });
const amount = (key: string, name: string, start: number, min: number, max: number, step: number, more: More & { unit?: string; usual?: number } = {}): CardField => ({ key, name, type: 'number', start, min, max, step, ...more });

const face = (name = 'Their picture'): CardField => ({ key: 'picture', name, type: 'picture', start: null });
const SOURCE = words('source', 'Source', '', 300, { hidden: true, hint: 'Where it is from: a link, an order number. Never shown in the video.' });

const look = (panel: 'light' | 'ground', font: 'heading' | 'body'): CardField[] => [
  { key: 'background', name: 'Background', type: 'color', start: (given) => given[panel] },
  { key: 'ink', name: 'Text', type: 'color', start: (given) => readable(given[panel], given) },
  { key: 'accent', name: 'Accent', type: 'color', start: ({ accent }) => accent },
  { key: 'font', name: 'Font', type: 'font', start: (given) => given[font] },
];

/** Long texts would break the layout, so only benefits that are short points already are taken over. */
const points = ({ benefits }: Given): string => {
  const short = benefits.filter((b) => b.length <= 40);
  return ['[First point]', '[Second point]', '[Third point]'].map((empty, i) => short[i] ?? empty).join('\n');
};

const counts = (card: CardFields): boolean => card.text('look') !== 'date';

const SMALL_PRINT = words('note', 'Small print', '', 120, { hint: 'Who was asked, when, and where the numbers are from.' });
const BUILD = amount('build', 'Builds up in', 1.2, 0, 10, 0.1, { unit: 's', usual: 4, hint: '0 shows everything at once.' });
/** What charts have in common: a title, their numbers, and where those are from. */
const chart = (kind: Parameters<typeof chartTrouble>[1], start: string, hint: string, own: CardField[] = []): CardField[] => [
  words('title', 'Title', '[What this shows]', 80), words('data', 'Numbers', start, 2000, { lines: true, hint: `${hint} Cells copied from a spreadsheet can be pasted.`, appears: chartBuilt, trouble: (card) => chartTrouble(card, kind) }),
  ...own, SMALL_PRINT, BUILD, ...look('ground', 'body'),
];

// ---------------------------------------------------------------------------------------------------------------------
// Sizes and times

const rows = (text: string, size: number, width: number): number => text.split('\n').reduce((n, line) => n + Math.max(1, Math.ceil((lengthInLetters(line) * size * 0.54) / width)), 0);
/** People read about three words a second, and need a moment to notice that there is something to read. */
const reading = (...texts: string[]): number => 1 + countWords(texts.join(' ')) / 3;
const between = (low: number, seconds: number, high: number): number => Math.round(Math.min(high, Math.max(low, seconds)) * 2) / 2;
/** Charts are read while they build themselves up, and stay for a moment once they have. */
const charted = (card: CardFields): number => between(3, Math.max(chartBuilt(card) + 1.5, reading(...['title', 'data', 'label', 'value', 'text', 'note'].map((key) => card.text(key)))), 12);
/** What stands above and below the numbers. */
const around = (card: CardFields, width: number): number =>
  104 + (card.text('title') ? 36 + rows(card.text('title'), 50, width - 104) * 58 : 0) + (card.text('note') ? 30 + rows(card.text('note'), 30, width - 104) * 39 : 0);

export const CARDS: readonly CardTemplate[] = [
  {
    id: 'comment', name: 'Comment', use: 'The comment or question a video answers, as its first picture. Only what somebody really wrote.', title: 'text',
    fields: [
      words('label', 'Line above', 'Reply to', 30), words('name', 'Name', '[Their name]', 40), words('text', 'Comment', '[The comment you are answering]', 300),
      face(), SOURCE, ...look('light', 'body'),
    ],
    width: 860, y: -0.2, motionIn: 'pop', lifted: true,
    seconds: (card) => between(3, reading(card.text('text')), 8),
    height: (card, width) => 170 + rows(card.text('text'), 50, width - 190) * 62,
  },
  {
    id: 'review', name: 'Review', use: 'A testimonial: a customer\'s own words with stars and their name, as proof. Only a review that exists, copied as it was written.', title: 'text',
    fields: [
      amount('stars', 'Stars', 5, 0, 5, 0.5, { hint: '0 leaves them out.' }), words('text', 'Review', ({ review }) => review.text || '[What the customer wrote]', 500), words('name', 'Name', ({ review }) => review.name ?? '[Their name]', 40),
      words('about', 'Below it', '', 60, { hint: 'Under the name: what they bought, or where they live.' }), face(), { ...SOURCE, start: ({ review }) => review.source } as CardField, ...look('ground', 'body'),
    ],
    width: 860, y: 0.04, motionIn: 'slide-up', lifted: true,
    seconds: (card) => between(3.5, reading(card.text('text')), 10),
    height: (card, width) => 300 + rows(card.text('text'), 46, width - 100) * 60,
  },
  {
    id: 'chat', name: 'Chat', use: 'A conversation that appears message by message: a question and its answer, a doubt that is cleared up. Do not pass an invented one off as real.', title: 'messages',
    fields: [
      words('name', 'Chat with', '[Name]', 40), words('messages', 'Messages', '[First message]\n> [Your answer]\n[Next message]', 1200, { lines: true, hint: 'One per line. A line that starts with > is written by you and stands on the right.', appears: chatArrives }),
      amount('pace', 'Pace', 1.4, 0.3, 6, 0.1, { unit: 's', hint: 'Time between two messages.' }), { key: 'typing', name: 'Typing dots', type: 'switch', start: true, hint: 'Three dots before each of their messages.' }, face(), ...look('light', 'body'),
    ],
    width: 820, y: 0, motionIn: 'slide-up', lifted: true,
    seconds: (card) => between(3, chatSeconds(card), 60),
    height: (card, width) => Math.min(width * CHAT_SHAPE, 170 + chatMessages(card).reduce((n, m) => n + 56 + rows(m.text, 40, width * 0.6) * 50, 0)),
  },
  {
    id: 'notification', name: 'Phone notification', use: 'A message that drops in from the top, for news, an order that came in, or a hook that looks familiar.', title: 'title',
    fields: [
      words('app', 'Sender', ({ brand }) => brand.slice(0, 40) || '[Your brand]', 40), words('title', 'Title', '[What happened]', 80), words('text', 'Text', '[One more line]', 200), words('when', 'When', 'now', 20),
      { ...face('Symbol'), start: ({ logo }) => logo, hint: 'Without one, a bell is drawn.' } as CardField, ...look('light', 'body'),
    ],
    width: 900, y: -0.36, motionIn: 'slide-down', lifted: true,
    seconds: (card) => between(3, reading(card.text('title'), card.text('text')), 7),
    height: (card, width) => 104 + (rows(card.text('title'), 40, width - 190) + rows(card.text('text'), 36, width - 190)) * 47,
  },
  {
    id: 'search', name: 'Search bar', use: 'Something being typed into a search bar. Opens a video on the question people really ask.', title: 'text',
    fields: [
      words('text', 'Search for', '[What they would look for]', 100, { appears: searchTyped }), amount('speed', 'Typing speed', 14, 2, 60, 1, { hint: 'Letters a second.' }),
      words('results', 'Suggestions', '', 400, { lines: true, hint: 'One per line, shown when the typing is done.', appears: searchOpens }), ...look('light', 'body'),
    ],
    width: 880, y: -0.2, motionIn: 'pop', lifted: true,
    seconds: (card) => between(2.5, searchSeconds(card), 12),
    height: (card) => { const found = card.lines('results').length; return 116 + (found ? 44 + found * 84 : 0); },
  },
  {
    id: 'countdown', name: 'Countdown', use: 'A timer: seconds that run to zero, or until when something lasts, in words. Only for an end that is real. A video is watched on any day, so name the date instead of counting down to it.', title: 'label',
    fields: [
      { key: 'look', name: 'Shows', type: 'choice', start: 'ring', options: [{ value: 'ring', name: 'Seconds in a ring' }, { value: 'clock', name: 'A running clock' }, { value: 'date', name: 'A date in words' }] },
      amount('from', 'Counts from', 5, 1, 359_999, 1, { unit: 's', usual: 60, hint: 'For the ring and the clock.', when: counts }), words('until', 'Until', '[Sunday at midnight]', 60, { hint: 'For the date in words.', when: (card) => !counts(card) }),
      words('label', 'Line above', 'Time left', 40), words('end', 'At zero', 'Time is up', 40, { when: counts, appears: (card) => card.number('from') }), ...look('ground', 'heading'),
    ],
    width: 760, y: -0.1, motionIn: 'pop', lifted: true,
    seconds: (card) => (card.text('look') === 'date' ? 4 : card.number('from') <= 15 ? card.number('from') + 1 : 5),
    height: (card, width) => (card.text('look') === 'ring' ? width * 0.6 : 104 + (card.text('look') === 'clock' ? 170 : rows(card.text('until'), 84, width - 104) * 92) + (card.text('label') ? 80 : 0)),
  },
  {
    id: 'price', name: 'Price drop', use: 'A discount: the old price is struck through and the new one lands. Only with a price that was really asked before.', title: 'now',
    fields: [
      words('label', 'Line above', '', 40, { hint: 'For example "This week".' }), words('was', 'Old price', '[Old price]', 20), words('now', 'New price', ({ price }) => price.slice(0, 20) || '[New price]', 20, { appears: priceLands }),
      words('note', 'Line below', '', 80, { hint: 'Until when, or for whom.' }), ...look('ground', 'heading'),
    ],
    width: 760, y: 0.02, motionIn: 'pop', lifted: true,
    seconds: () => 3.5,
    height: (card) => 290 + (card.text('was') ? 86 : 0) + (card.text('label') ? 86 : 0) + (card.text('note') ? 58 : 0),
  },
  {
    id: 'checklist', name: 'Checklist', use: 'Points that are ticked off one after the other: what somebody gets, or what they need.', title: 'title',
    fields: [
      words('title', 'Title', '[What this is a list of]', 80), words('items', 'Points', points, 600, { lines: true, hint: 'One per line.' }), amount('pace', 'Pace', 0.8, 0.2, 6, 0.1, { unit: 's', hint: 'Time between two ticks.' }), ...look('ground', 'body'),
    ],
    width: 820, y: 0, motionIn: 'slide-up', lifted: true,
    seconds: (card) => between(3, 2 + card.lines('items').length * card.number('pace'), 30),
    height: (card, width) => 100 + (card.text('title') ? 40 + rows(card.text('title'), 48, width - 100) * 58 : 0) + card.lines('items').reduce((n, item) => n + 28 + rows(item, 42, width - 190) * 54, 0),
  },
  {
    id: 'poll', name: 'Poll', use: 'A question or a quiz with answers to choose from, to get comments. With numbers it shows a result: only a real one.', title: 'question',
    fields: [
      words('question', 'Question', '[Your question]', 120), words('options', 'Answers', '[First answer]\n[Second answer]', 300, { lines: true, hint: 'One per line, up to four. End each with a number such as 62% to show a result.' }), ...look('light', 'body'),
    ],
    width: 820, y: 0.02, motionIn: 'pop', lifted: true,
    seconds: (card) => between(3.5, reading(card.text('question'), card.text('options')), 8),
    height: (card, width) => 120 + rows(card.text('question'), 50, width - 100) * 62 + card.lines('options').slice(0, 4).length * 122,
  },
  {
    id: 'steps', name: 'Step', use: 'Which step of how many this is, and what to do. One card for each step of a how-to.', title: 'text',
    fields: [
      amount('number', 'Step', 1, 1, 20, 1), amount('of', 'Out of', 3, 1, 20, 1), words('label', 'Word for it', 'Step', 20), words('text', 'What to do', '[What to do]', 120), ...look('ground', 'heading'),
    ],
    width: 860, y: -0.24, motionIn: 'slide-right', lifted: true,
    seconds: (card) => between(3, reading(card.text('text')), 6),
    height: (card, width) => 264 + Math.max(0, rows(card.text('text'), 50, width - 250) * 58 - 84),
  },
  {
    id: 'number', name: 'Counting number', use: 'One number that counts up and lands: how many, how much, how fast. Only a true one.', title: 'value',
    fields: [
      words('label', 'Line above', '', 60), words('value', 'Number', '[214]', 24, { hint: 'As it should be shown: 214, €1.2M, 3 days.', appears: chartBuilt }), words('text', 'Line below', '[What it counts]', 120), SMALL_PRINT, BUILD, ...look('ground', 'heading'),
    ],
    width: 760, y: -0.04, motionIn: 'pop', lifted: true,
    seconds: charted,
    height: (card, width) => around(card, width) + 210 + (card.text('label') ? 58 : 0) + (card.text('text') ? 14 + rows(card.text('text'), 44, width - 104) * 55 : 0),
  },
  {
    id: 'bars', name: 'Bar chart', use: 'A few numbers beside each other: before and after, ours and others, the answers of a survey. Only true ones.', title: 'title',
    fields: chart('bars', '* [First] 60%\n[Second] 35%\n[Third] 20%', 'One per line: a name, then the number as it should be shown. A line that starts with * is picked out.', [
      { key: 'look', name: 'Bars', type: 'choice', start: 'sideways', options: [{ value: 'sideways', name: 'Sideways' }, { value: 'upright', name: 'Upright' }], hint: 'Upright ones are for short names.' },
    ]),
    width: 860, y: 0, motionIn: 'slide-up', lifted: true,
    seconds: charted,
    height: (card, width) => around(card, width) + (card.text('look') === 'upright' ? 560 : partsOf(card).reduce((n, part) => n + 82 + (part.label ? rows(part.label, 36, width - 104) * 46 : 0), -30)),
  },
  {
    id: 'line', name: 'Line chart', use: 'How something changed over time: sales by month, weight by week. Only true numbers.', title: 'title',
    fields: chart('line', '[Start] 12\n[Later] 18\n[Now] 31', 'One per line, in order: when it was, then the number. A line that starts with * shows its number on the way. Several columns of numbers make several lines.', [
      { key: 'zero', name: 'Starts at zero', type: 'switch', start: true, hint: 'Off, small changes look larger than they are.' },
    ]),
    width: 900, y: 0, motionIn: 'slide-up', lifted: true,
    seconds: charted,
    height: (card, width) => around(card, width) + 470 + (linesOf(card).some((l) => l.name) && linesOf(card).length > 1 ? 66 : 0),
  },
  {
    id: 'ring', name: 'Ring chart', use: 'One share of a whole, such as 3 out of 4, or how a whole is split into up to six parts. Only true numbers.', title: 'title',
    fields: chart('ring', '* [Who or what] 75%', 'One share, such as "would buy it again 3 out of 4", or one line for every part. A line that starts with * is picked out.'),
    width: 760, y: 0, motionIn: 'slide-up', lifted: true,
    seconds: charted,
    height: (card, width) => {
      const [parts, room, small] = [partsOf(card), width - 104, Math.min(320, width * 0.4)];
      if (parts.length < 2) return around(card, width) + Math.min(520, width * 0.58) + (parts[0]?.label ? 30 + rows(parts[0].label, 42, room) * 52 : 0);
      const [word, number] = [parts.flatMap((part) => part.label.split(' ')), parts.map((part) => part.figure.text)].map((texts) => Math.max(...texts.map((text) => text.length)));
      // With a long word in a name, the names stand below the ring instead of beside it.
      return around(card, width) + (word! * 16 > room - small - number! * 23 - 112 ? Math.min(400, room * 0.6) + 40 : 0) + parts.length * 70;
    },
  },
  {
    id: 'wave', name: 'Sound wave', use: 'An audiogram: bars that move with the sound of the video at that moment. Gives a recording without a picture something to look at.', title: 'look',
    fields: [
      { key: 'look', name: 'Shape', type: 'choice', start: 'middle', options: [{ value: 'middle', name: 'Out from the middle' }, { value: 'passing', name: 'Passing by' }] },
      { key: 'sound', name: 'Moves with', type: 'choice', start: 'voice', options: [{ value: 'voice', name: 'Voices' }, { value: 'all', name: 'Everything you hear' }] },
      amount('height', 'Height', 220, 40, 900, 10, { unit: 'px' }), amount('strength', 'Strength', 1, 0.3, 3, 0.1, { unit: 'x' }),
      { key: 'accent', name: 'Bars', type: 'color', start: ({ accent }) => accent }, { key: 'background', name: 'Background', type: 'color', start: '#00000000' },
    ],
    width: 860, y: 0.02, lifted: false, whole: true,
    seconds: () => 5,
    height: (card) => card.number('height'),
  },
];

const BY_ID = new Map([...CARDS, ...STICKER_TEMPLATES].map((t) => [t.id, t]));
/** Undefined for a card from a newer version of the app. */
export const cardTemplate = (id: string): CardTemplate | undefined => BY_ID.get(id);

const read = new WeakMap<CardContent, CardFields>();
/** Every frame asks for this, and a card that was not edited is the same object. */
export function cardFields(card: CardContent): CardFields {
  let fields = read.get(card);
  if (!fields) read.set(card, (fields = new CardFields(cardTemplate(card.template)?.fields ?? [], card.fields)));
  return fields;
}

/** Seconds until everything on a card has happened and could be read. 0 for one that goes along with the whole video. */
export function cardSeconds(card: CardContent): number {
  const template = cardTemplate(card.template);
  return template && !template.whole ? template.seconds(cardFields(card)) : 0;
}

/** What on a card cannot be shown the way it is filled in, and what to do about it. */
export function cardTroubles(card: CardContent): string[] {
  const fields = cardFields(card);
  return cardTemplate(card.template)?.fields.flatMap((field) => field.trouble?.(fields) ?? []) ?? [];
}

/** The colour the words on a card lie on. Empty when they lie on the picture. */
export const cardGround = (card: CardContent): string => (cardTemplate(card.template)?.under ?? ((fields: CardFields) => fields.text('background')))(cardFields(card));

/** How wide a new card is, as a fraction of the frame. */
export const cardWidth = ({ width }: CardTemplate, frame: Size): number => Math.round(Math.min(0.92, (width * refScale(frame)) / frame.width) * 1000) / 1000;

/** The largest part of the height of the frame a card takes. With more to say it gets smaller letters. */
export const TALLEST_CARD = 0.92;

/** About how large a card gets, in pixels of the frame. The renderer measures the real thing. */
export function cardSize(card: CardContent, frame: Size): Size {
  const ref = refScale(frame);
  const width = card.width * frame.width;
  const [template, fields] = [cardTemplate(card.template), cardFields(card)];
  return { width: template?.wide ? template.wide(fields, width / ref) * ref : width, height: Math.min(TALLEST_CARD * frame.height, (template?.height(fields, width / ref) ?? 0) * ref) };
}

/** The same card in a frame of another shape, as large as it was where that fits. */
export function refitCard(card: CardContent, was: Size, frame: Size): CardContent {
  const width = Math.min(0.92, (card.width * was.width * refScale(frame)) / (refScale(was) * frame.width));
  return { ...card, width: Math.round(width * 1000) / 1000 };
}

/** Where the middle of a new card goes. Wide frames have less room above and below it. */
export const cardY = ({ y }: CardTemplate, frame: Size): number => (aspectOf(frame.width, frame.height) === '16:9' ? y * 0.8 : y);

/** The fields that make a difference on this card, as it is set now. */
export const fieldsInUse = (card: CardContent): CardField[] => (cardTemplate(card.template)?.fields ?? []).filter((f) => !f.when || f.when(cardFields(card)));

/** Everything a card says on screen. */
export const cardTexts = (card: CardContent): string[] =>
  fieldsInUse(card).filter((f) => f.type === 'text' && !f.hidden).map((f) => cardFields(card).text(f.key)).filter(Boolean);

/** Media shown on a card. */
export const cardPictures = (card: CardContent): string[] =>
  (cardTemplate(card.template)?.fields ?? []).filter((f) => f.type === 'picture').map((f) => cardFields(card).text(f.key)).filter(Boolean);

/** What the timeline calls a card: its kind and what it says. */
export function cardName(card: CardContent): string {
  const template = cardTemplate(card.template);
  if (!template) return 'Graphic';
  const field = template.fields.find((f) => f.key === template.title);
  const says = field?.type === 'text' ? cardFields(card).text(field.key).replace(/^>\s*/, '').replace(/\*/g, '').replace(/\s+/g, ' ') : '';
  return (says ? `${template.name}: ${says}` : template.name).slice(0, 60);
}

/** Puts something else on a card. Its name goes along, unless somebody chose one. */
export function changeCard(clip: Clip, change: (card: CardContent) => CardContent): void {
  // A copy, because the one inside an edit still changes while names are read from it.
  const old: CardContent = { ...clip.card!, fields: { ...clip.card!.fields } };
  const next = change(old);
  if (clip.name === cardName(old)) clip.name = cardName(next);
  clip.card = next;
}

/** The same card with everything it says passed through a function. */
export function rewriteCard(card: CardContent, write: (text: string) => string): CardContent {
  const own = (cardTemplate(card.template)?.fields ?? []).filter((f) => f.type === 'text' && !f.hidden && typeof card.fields[f.key] === 'string');
  return { ...card, fields: { ...card.fields, ...Object.fromEntries(own.map((f) => [f.key, write(card.fields[f.key] as string)])) } };
}
