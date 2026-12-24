/**
 * Stickers: what there is, what can be written on each, what else people call it, and how it moves. Every one is a
 * graphic like the others, so all that works on a graphic works on a sticker. packages/engine draws them (raster/stickers).
 */
import type { CardContent, CardValue } from '../types';
import { countWords, lengthInLetters } from '../unspaced';
import { readable, startOf, type CardField, type CardFields, type Given } from './fields';
import type { CardTemplate } from './table';

/** What the whole sticker does while it stands. Its parts may move as well: the hand of a watch, the lid of a gift. */
export const STICKER_MOVES = {
  wobble: { id: 'wiggle', seconds: 1.2 }, pulse: { id: 'pulse', seconds: 1.2 }, float: { id: 'float', seconds: 2.6 }, turn: { id: 'rotate', seconds: 14 }, none: null,
} as const;
export type StickerMove = keyof typeof STICKER_MOVES;

/** A colour of its own, or one the project gives. "on" is what can be read on the main colour, "on paper" on the white edge. */
type Tone = `#${string}` | 'accent' | 'ground' | 'on' | 'on paper';

export interface Sticker {
  id: string;
  name: string;
  /** What it is for, for a person who is choosing and for the AI. */
  about: string;
  /** Other names people look for. */
  words: string;
  group: 'words' | 'buttons' | 'pointing' | 'signs';
  /** Its box in reference pixels when it is new. */
  width: number;
  height: number;
  /** Goes around its words, however long they are: the size of the letters, what is added to their width, and how wide it is at least and at most. */
  hug?: { size: number; pad: number; least: number; most?: number };
  says?: string | ((given: Given) => string);
  small?: string;
  main: Tone;
  /** What the second colour is for, and which it is. */
  second?: [name: string, tone: Tone];
  /** Words, and lines drawn on it. */
  ink?: Tone;
  /** Its words are written on white, not on its main colour. */
  paper?: true;
  edge: number;
  edgeColor?: Tone;
  move: StickerMove;
  /** What moves by itself on it. */
  alive?: string;
  /** Where it goes on a thing in the picture: on its corner, over it, all around it, or beside it and pointing at it. */
  spot: 'corner' | 'over' | 'around' | 'beside' | 'above';
  /** Degrees it is put on at. */
  tilt?: number;
  /** Where on its box the tip is that points at something, as fractions from the top left. */
  tip?: [x: number, y: number];
}

const [RED, ORANGE, YELLOW, GREEN, BLUE, PINK, HAND, INK, PAPER] = ['#ff4a56', '#ff7a2f', '#ffc531', '#23b26b', '#2f7bff', '#ff86b3', '#ffcb47', '#17181c', '#ffffff'] as const;

/** A label or a button in the project's colours, unless said otherwise. */
const words = (id: string, name: string, [width, height]: [number, number], about: string, called: string, more: Partial<Sticker>): Sticker => ({ id, name, about, words: called, group: 'words', width, height, main: 'accent', ink: 'on', edge: 10, move: 'wobble', spot: 'corner', ...more });
const button = (id: string, says: string, about: string, called: string, alive: string): Sticker => ({
  id: `${id}-button`, name: `${says.split(' ')[0]} button`, about, words: `${called} button cta press`, group: 'buttons', width: 380, height: 116, hug: { size: 52, pad: 156, least: 240 }, says,
  main: 'accent', ink: 'on', edge: 0, move: 'none', alive, spot: 'over',
});
const sign = (id: string, name: string, [width, height]: [number, number], main: Tone, about: string, called: string, more: Partial<Sticker>): Sticker => ({ id, name, about, words: called, group: 'signs', width, height, main, edge: 10, move: 'none', spot: 'corner', ...more });

const CLICK = 'A cursor comes in and presses it.';

export const STICKERS: readonly Sticker[] = [
  words('seal', 'Seal', [340, 340], 'The loud one: sale, new, an amount off.', 'sale badge starburst percent discount offer off promo special', { says: 'Sale', small: '', tilt: -8 }),
  words('scallop', 'Scalloped badge', [320, 320], 'A softer badge: new, vegan, handmade.', 'cookie round badge label new wavy flower', { says: 'New', small: '', tilt: 6, move: 'pulse' }),
  words('orbit', 'Words in a circle', [340, 340], 'Words that run around a star, slowly turning.', 'round text circular rotating spin badge', { says: 'New in', move: 'turn' }),
  words('blast', 'Comic burst', [430, 350], 'A bang in the picture.', 'pow bang boom explosion comic wow splash', { says: 'Wow!', main: YELLOW, second: ['Behind it', RED], ink: INK, tilt: -7, move: 'pulse' }),
  words('price-tag', 'Price tag', [370, 230], 'What it costs.', 'price cost label euro dollar tag from only cheap', { says: ({ price }) => (price.length <= 14 && price) || '[Price]', small: '', tilt: -6 }),
  words('fall', 'Falling price', [290, 330], 'An arrow down with the amount that comes off. Only a real one.', 'price drop down discount cheaper less save percent arrow', { says: '[-20%]', main: RED, ink: PAPER, move: 'float' }),
  words('ribbon', 'Ribbon', [470, 150], 'A band with a few words, such as until when. Only an end that is real.', 'banner bow only today limited band', { says: 'Only today', hug: { size: 62, pad: 190, least: 300 }, tilt: -4 }),
  words('coupon', 'Coupon', [450, 190], 'A code to type in when paying.', 'voucher code ticket discount gift card promo', { says: '[Code]', small: 'Your code', tilt: -3 }),
  { id: 'stamp', name: 'Rubber stamp', about: 'Stamped on, a little rough.', words: 'approved ink seal checked official', group: 'words', width: 400, height: 160, hug: { size: 84, pad: 96, least: 220 }, says: 'Our pick', main: RED, edge: 0, move: 'none', spot: 'corner', tilt: -10 },
  words('tape', 'Strip of tape', [420, 104], 'A label as if stuck on by hand.', 'washi label sticky scotch strip', { says: 'How to', hug: { size: 56, pad: 96, least: 200 }, edge: 0, tilt: -3, move: 'none' }),
  words('note', 'Sticky note', [310, 320], 'Something not to forget.', 'post it paper reminder memo yellow', { says: "Don't forget", main: '#ffe27a', ink: INK, second: ['Tape', '#ffffff'], edge: 0, tilt: 3, move: 'wobble' }),
  words('bubble', 'Speech bubble', [360, 200], 'What somebody says.', 'talk say chat comment balloon speak hello', { says: 'Hello!', hug: { size: 66, pad: 100, least: 190, most: 640 }, main: PAPER, ink: INK, edgeColor: INK, edge: 7, move: 'float' }),
  words('shout', 'Shout', [430, 340], 'What somebody shouts.', 'scream loud spiky bubble comic angry', { says: 'What?!', main: PAPER, ink: INK, edgeColor: INK, edge: 7, tilt: -4 }),
  words('thought', 'Thought', [390, 330], 'What somebody thinks.', 'think cloud bubble dream hmm wonder', { says: 'Hmm…', main: PAPER, ink: INK, edgeColor: INK, edge: 7, move: 'float' }),
  words('calendar', 'Calendar page', [280, 300], 'A day that matters.', 'date day month event launch appointment', { says: '[Day]', small: '[Month]', main: RED, ink: INK, paper: true, tilt: 4 }),
  words('medal', 'Medal', [260, 350], 'First place, or any other number.', 'award winner rosette prize number one best first trophy', { says: '1', main: YELLOW, second: ['Ribbons', RED], ink: INK, move: 'float' }),
  words('light', 'Label with a light', [300, 100], 'A small label whose light blinks.', 'live new tag pill dot blinking recording rec', { says: 'New', hug: { size: 54, pad: 134, least: 190 }, main: 'ground', second: ['Light', 'accent'], edge: 0, move: 'none', alive: 'The light blinks.' }),

  button('follow', 'Follow', 'Asks people to follow.', 'follow account profile plus', CLICK),
  button('like', 'Like', 'Asks for a like.', 'like heart love thumbs', CLICK),
  button('subscribe', 'Subscribe', 'Asks people to subscribe.', 'subscribe channel bell abo notification', CLICK),
  button('comment', 'Comment', 'Asks for a comment.', 'comment reply answer write bubble', CLICK),
  button('share', 'Share', 'Asks people to pass it on.', 'share send forward friend', CLICK),
  button('save', 'Save', 'Asks people to keep it for later.', 'save bookmark later keep favourite favorite', CLICK),
  button('shop', 'Shop now', 'The way to the shop.', 'shop buy order cart bag basket', CLICK),
  button('link', 'Link in bio', 'Says where the link is.', 'link bio url website chain', CLICK),
  { id: 'swipe-up', name: 'Swipe up', about: 'Arrows that run upwards, for the end of a story.', words: 'swipe up button slide scroll arrows link story', group: 'buttons', width: 270, height: 320, says: 'Swipe up', main: 'accent', ink: 'on paper', paper: true, edge: 10, move: 'none', alive: 'The arrows run up.', spot: 'over' },
  { id: 'tap', name: 'Tap', about: 'A finger that taps.', words: 'tap touch press finger click here', group: 'buttons', width: 250, height: 330, main: HAND, second: ['Rings and sleeve', 'accent'], edge: 10, move: 'none', alive: 'The finger taps, and rings run out from it.', spot: 'over' },
  { id: 'cursor', name: 'Cursor with a click', about: 'The pointer of a computer that clicks.', words: 'cursor mouse pointer click arrow computer', group: 'buttons', width: 230, height: 250, main: INK, second: ['Click', 'accent'], edge: 10, move: 'none', alive: 'It clicks.', spot: 'over' },
  { id: 'play', name: 'Play button', about: 'Says that there is something to watch.', words: 'play video watch start triangle', group: 'buttons', width: 260, height: 260, main: 'accent', ink: 'on', edge: 10, move: 'pulse', spot: 'over' },

  { id: 'hand', name: 'Pointing hand', about: 'Points at something beside it.', words: 'hand finger point right left here look', group: 'pointing', width: 350, height: 240, main: HAND, second: ['Sleeve', 'accent'], edge: 10, move: 'none', alive: 'It pokes at what it shows.', spot: 'beside', tip: [1, 0.4] },
  { id: 'hand-down', name: 'Hand pointing down', about: 'Points down: to a button, a link or the caption.', words: 'hand finger point down below here look', group: 'pointing', width: 240, height: 350, main: HAND, second: ['Sleeve', 'accent'], edge: 10, move: 'none', alive: 'It pokes at what it shows.', spot: 'above', tip: [0.6, 1] },
  { id: 'arrow-sign', name: 'Fat arrow', about: 'A big arrow that nudges.', words: 'arrow point right left here direction next', group: 'pointing', width: 320, height: 240, main: 'accent', edge: 10, move: 'none', alive: 'It nudges in its direction.', spot: 'beside' },
  { id: 'eyes', name: 'Eyes', about: 'Look at this.', words: 'eyes look see watch peek stare', group: 'pointing', width: 290, height: 190, main: INK, edge: 8, edgeColor: INK, move: 'none', alive: 'They look around and blink.', spot: 'corner' },
  { id: 'pin', name: 'Map pin', about: 'Where something is.', words: 'location place map address here store shop pin', group: 'pointing', width: 210, height: 290, main: RED, edge: 10, move: 'none', alive: 'It hops.', spot: 'above' },
  { id: 'thumb-up', name: 'Thumb up', about: 'Good, or yes.', words: 'thumbs up like good yes ok great', group: 'pointing', width: 280, height: 300, main: HAND, second: ['Sleeve', 'accent'], edge: 10, move: 'wobble', spot: 'corner' },
  { id: 'thumb-down', name: 'Thumb down', about: 'Bad, or no.', words: 'thumbs down dislike bad no', group: 'pointing', width: 280, height: 300, main: HAND, second: ['Sleeve', 'accent'], edge: 10, move: 'wobble', spot: 'corner' },

  sign('heart', 'Heart', [310, 285], RED, 'Love it.', 'love like favourite favorite valentine beat', { alive: 'It beats.' }),
  sign('hearts', 'Rising hearts', [300, 380], RED, 'Hearts that rise, as when many people like something.', 'love likes live floating many', { second: ['Second heart', PINK], edge: 7, alive: 'They rise.', spot: 'over' }),
  sign('broken-heart', 'Broken heart', [330, 290], RED, 'For what went wrong before.', 'sad breakup love hurt broken', { move: 'wobble' }),
  sign('star', 'Star', [310, 300], YELLOW, 'A favourite.', 'favourite favorite best rating gold', { move: 'wobble' }),
  sign('sparkles', 'Sparkles', [300, 300], YELLOW, 'New, clean, a bit of magic.', 'shine glitter magic clean new stars twinkle', { edge: 8, alive: 'They twinkle.' }),
  sign('confetti', 'Confetti', [760, 760], RED, 'Something to celebrate.', 'party celebrate birthday win congratulations', { second: ['Second colour', YELLOW], edge: 0, alive: 'It is thrown up and falls.', spot: 'around' }),
  sign('flame', 'Flame', [250, 320], ORANGE, 'Hot right now.', 'fire hot lit trending burn popular bestseller', { second: ['Inside', '#ffd84d'], alive: 'It flickers.' }),
  sign('question', 'Question mark', [220, 320], BLUE, 'For a question or a doubt.', 'question why what how ask help', { move: 'wobble', tilt: 8 }),
  sign('exclamation', 'Exclamation mark', [150, 320], RED, 'Pay attention.', 'exclamation attention important warning alert', { move: 'wobble', tilt: 8 }),
  sign('check', 'Tick in a circle', [270, 270], GREEN, 'Right, or done.', 'tick check yes correct right done ok approved', { ink: PAPER, alive: 'The tick draws itself.' }),
  sign('nope', 'Cross in a circle', [270, 270], RED, 'Wrong, or not any more.', 'cross no wrong x stop false bad', { ink: PAPER, alive: 'The cross draws itself.' }),
  sign('bulb', 'Light bulb', [290, 350], YELLOW, 'An idea or a tip.', 'idea tip light lamp think hint hack', { second: ['Socket', '#8b93a3'], alive: 'It shines.' }),
  sign('bolt', 'Lightning', [220, 320], YELLOW, 'Fast, or full of energy.', 'flash energy power fast quick thunder electric', { move: 'wobble' }),
  sign('crown', 'Crown', [320, 250], YELLOW, 'The best of them.', 'king queen best winner royal premium', { second: ['Stones', RED], move: 'float' }),
  sign('gift', 'Gift', [280, 310], RED, 'A present, or something extra.', 'present box bow free extra birthday christmas', { second: ['Bow', '#ffd84d'], alive: 'The lid hops.' }),
  sign('timer', 'Stopwatch', [270, 310], RED, 'How long something takes.', 'clock time stopwatch fast quick seconds minutes hurry', { alive: 'The hand runs.' }),
  sign('bell', 'Bell', [280, 300], YELLOW, 'A reminder or news.', 'notification ring alarm reminder alert subscribe', { alive: 'It rings.' }),
  sign('smile', 'Smile', [280, 280], YELLOW, 'Happy.', 'smiley face happy emoji laugh good', { alive: 'It blinks.' }),
  sign('amazed', 'Amazed face', [280, 280], YELLOW, 'Cannot believe it.', 'wow face surprised shocked emoji omg', { alive: 'Its mouth opens.' }),
  sign('in-love', 'Face in love', [280, 280], YELLOW, 'In love with it.', 'heart eyes face emoji love adore', { second: ['Hearts', RED], alive: 'The hearts beat.' }),
  sign('coin', 'Coin', [260, 260], YELLOW, 'Money, or money saved.', 'money cash euro dollar save gold price cheap', { says: ({ price }) => /[$€£¥₹]/.exec(price)?.[0] ?? '€', ink: '#9a5b00', alive: 'It turns over.' }),
  sign('sun', 'Sun', [320, 320], YELLOW, 'Summer, light, warmth.', 'summer warm weather bright morning day', { second: ['Rays', ORANGE], alive: 'Its rays turn.' }),
  sign('drop', 'Drop', [220, 300], BLUE, 'Water, moisture, oil.', 'water rain liquid moisture hydration oil serum', { move: 'float' }),
  sign('leaf', 'Leaf', [280, 280], GREEN, 'From nature.', 'plant nature green vegan eco organic bio', { move: 'float' }),
  sign('snowflake', 'Snowflake', [290, 290], '#5cc3ff', 'Cold, winter, frozen.', 'cold winter ice frozen cool snow christmas', { move: 'turn' }),
];

const ID = 'sticker-';
const BY_ID = new Map(STICKERS.map((s) => [s.id, s]));
/** The sticker a graphic is, or undefined for one of the other graphics. */
export const stickerOf = (template: string | undefined): Sticker | undefined => (template?.startsWith(ID) ? BY_ID.get(template.slice(ID.length)) : undefined);
export const stickerTemplate = (id: string): string => ID + id;

const toned = (tone: Tone, main: string, given: Given): string =>
  tone === 'on' ? readable(main, given) : tone === 'on paper' ? readable(PAPER, given) : tone === 'accent' || tone === 'ground' ? given[tone] : tone;

/** The colours a sticker starts with: its own, or all of them the brand's. */
export function stickerColors(sticker: Sticker, given: Given, from: 'own' | 'brand' = 'own'): Record<string, string> {
  const main = from === 'brand' ? given.accent : toned(sticker.main, given.accent, given);
  // The one of the brand's plain colours that the accent shows best on.
  const second = sticker.second && (from === 'brand' ? given.ground : toned(sticker.second[1], main, given));
  return { color: main, ...(second ? { second } : {}), ...(sticker.ink ? { ink: toned(from === 'brand' && sticker.ink !== 'on paper' ? 'on' : sticker.ink, main, given) } : {}) };
}

function fieldsOf(sticker: Sticker): CardField[] {
  const { says, small, second, ink, alive } = sticker;
  const color = (key: string, name: string): CardField => ({ key, name, type: 'color', start: (given) => stickerColors(sticker, given)[key]! });
  return [
    ...(says === undefined ? [] : [{ key: 'words', name: 'Words', type: 'text', start: says, max: 40 } satisfies CardField]),
    ...(small === undefined ? [] : [{ key: 'small', name: 'Small words', type: 'text', start: small, max: 24 } satisfies CardField]),
    { key: 'style', name: 'Style', type: 'choice', start: 'clean', options: [{ value: 'clean', name: 'Clean' }, { value: 'inked', name: 'Inked' }], hint: 'Clean is flat with a soft side. Inked has a dark line, and the colour a little beside it, like a print.' },
    color('color', 'Colour'), ...(second ? [color('second', second[0])] : []), ...(ink ? [color('ink', says === undefined ? 'Sign colour' : 'Word colour')] : []),
    { key: 'edge', name: 'Cut edge', type: 'number', start: sticker.edge, min: 0, max: 40, step: 1, unit: 'px', hint: 'The border around a sticker that was cut out.' },
    { key: 'edgeColor', name: 'Edge colour', type: 'color', start: sticker.edgeColor ?? PAPER, when: (card: CardFields) => card.number('edge') > 0 },
    ...(says === undefined ? [] : [{ key: 'font', name: 'Font', type: 'font', start: ({ heading }: Given) => heading } satisfies CardField]),
    ...(alive ? [{ key: 'alive', name: 'Moves by itself', type: 'switch', start: true, hint: alive } satisfies CardField] : []),
  ];
}

/** Longer words get smaller letters, and then a second line. */
export const WIDEST = 900;

/** About how wide a sticker is that goes around its words, in its own units. */
function around({ width, hug }: Sticker, card: CardFields): number {
  if (!hug) return width;
  const longest = Math.max(1, ...card.text('words').split('\n').map(lengthInLetters));
  return Math.min(hug.most ?? WIDEST, Math.max(hug.least, hug.pad + longest * hug.size * 0.58));
}

export const STICKER_TEMPLATES: readonly CardTemplate[] = STICKERS.map((sticker) => ({
  id: ID + sticker.id, name: sticker.name, use: sticker.about, title: 'words', fields: fieldsOf(sticker), width: sticker.width, y: sticker.group === 'buttons' ? 0.2 : -0.1, motionIn: 'pop', lifted: true,
  // A sign is understood at once. Words want to be read.
  seconds: (card) => (sticker.says === undefined ? 0 : Math.max(1, 0.5 + countWords(`${card.text('small')} ${card.text('words')}`) / 3)),
  height: (_card, width) => (width * sticker.height) / sticker.width,
  wide: (card, width) => (width * around(sticker, card)) / sticker.width,
  under: (card) => (sticker.says === undefined || !sticker.ink ? '' : sticker.paper ? PAPER : card.text('color')),
}));

/**
 * Another sticker in the place of one. What was written, and colours that somebody chose, go along; what the old one
 * started with does not. `width` keeps the new one as large as the old one was for its kind.
 */
export function changeSticker(card: CardContent, was: Sticker, next: Sticker, given: Given): CardContent {
  const [old, own] = [fieldsOf(was), fieldsOf(next)];
  const fields = Object.fromEntries(own.map((field): [string, CardValue] => {
    const before = old.find((f) => f.key === field.key);
    const value = card.fields[field.key];
    // The colours of the brand stay the brand's, whichever part of the sticker they are on.
    const kept = before && value !== undefined && value !== startOf(before, given) && (field.type !== 'color' || field.key === 'edgeColor' || !isBranded(card, was, given));
    return [field.key, kept ? value : isBranded(card, was, given) ? (stickerColors(next, given, 'brand')[field.key] ?? startOf(field, given)) : startOf(field, given)];
  }));
  return { template: ID + next.id, fields, width: Math.round(((card.width * next.width) / was.width) * 1000) / 1000 };
}

/** Whether a sticker wears the brand's colours instead of its own. */
export function isBranded(card: CardContent, sticker: Sticker, given: Given): boolean {
  const [own, brand] = [stickerColors(sticker, given), stickerColors(sticker, given, 'brand')];
  const wears = (colors: Record<string, string>) => Object.entries(colors).every(([key, color]) => card.fields[key] === color);
  return wears(brand) && !wears(own);
}
