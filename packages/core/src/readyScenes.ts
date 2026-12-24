/** Scenes that only have to be filled in. Each is laid out for the shape of the frame it stands in, in the colours and fonts of the brand. */
import { sizeInRoom, titleSize } from './boxes';
import { apart, cardTemplate, givenBy, readable, type Given } from './cards';
import type { SceneInput } from './commands/scenes';
import { makeProject } from './defaults';
import { refScale, type Size } from './layout';
import { areaFor, captionHeight } from './safe';
import { DEFAULT_TEXT_STYLE } from './textStyles';
import { exactFps } from './time';
import { allClips, clipEnd, sequenceDuration } from './timeline';
import type { Asset, CaptionStyle, Clip, Project, SceneOrigin, Sequence, TextStyle, Track } from './types';

export type SceneLook = NonNullable<SceneOrigin['look']>;
type Edges = NonNullable<SceneOrigin['clear']>;

/** All that a scene is laid out from. The same always comes out the same, and that is how what somebody changed by hand is told from the rest. */
export interface Basis {
  look: SceneLook;
  clear: Edges;
  /** By the names of the blanks. An empty one is left out. */
  words: Record<string, string>;
  pictures: Record<string, Asset>;
  /** The video begins with it. Else the picture would be seen for a few frames, until it is covered. */
  first?: boolean;
}

export interface Blank {
  /** Also the name of the piece it stands on. */
  name: string;
  /** What stands there until somebody fills it in. One in brackets has to be: the review asks for it. */
  sample: string | ((given: Given) => string);
  max: number;
  hint?: string;
  /** Finds the words again on a piece that does more with them. */
  read?: (shown: string) => string;
}

interface Plan {
  /** Until everything on it has come and been read. */
  seconds: number;
  /** For how long something moves on it, when that is longer. */
  runs?: number;
  /** The lowest first. */
  elements: SceneInput[];
}

export interface ReadyScene {
  id: string;
  name: string;
  about: string;
  /** Other words people look for. */
  words: string;
  blanks: readonly Blank[];
  /** What the pictures on it show, by the names of their pieces. */
  pictures: readonly { name: string; hint: string }[];
  lay: (desk: Desk) => Plan;
}

type Letters = Partial<Omit<TextStyle, 'size'>> & { size: number };
type More = Omit<SceneInput, 'name' | 'text' | 'shape' | 'mark' | 'assetId' | 'graphic' | 'x' | 'y' | 'width' | 'height' | 'style' | 'from' | 'to'>;
interface Spot {
  x: number;
  y: number;
}
interface Room {
  width: number;
  height: number;
}

/** What a scene is laid out on. Places and sizes are pixels from the middle of a frame whose short side is 1080. */
class Desk {
  readonly tall: boolean;
  /** What is written with on the dark colour, and on the accent. */
  readonly onDark: string;
  readonly onAccent: string;
  /** For small things on the dark colour: the accent, or what is written with there when the accent would not show. */
  readonly spice: string;

  constructor(readonly frame: Size, private readonly basis: Basis) {
    const { look } = basis;
    this.tall = frame.height >= frame.width;
    this.onDark = readable(look.dark, look);
    this.onAccent = readable(look.accent, look);
    this.spice = apart(look.accent, look.dark) > 0.18 ? look.accent : this.onDark;
  }

  get look(): SceneLook {
    return this.basis.look;
  }

  get clear(): Edges & { centre: number; middle: number; width: number; height: number } {
    const { left, right, top, bottom } = this.basis.clear;
    return { left, right, top, bottom, centre: (left + right) / 2, middle: (top + bottom) / 2, width: right - left, height: bottom - top };
  }

  get first(): boolean {
    return this.basis.first === true;
  }

  say = (name: string): string => (this.basis.words[name] ?? '').trim();
  picture = (name: string): Asset | undefined => this.basis.pictures[name];

  private place = ({ x, y }: Spot): Spot => ({ x: x / this.frame.width, y: y / this.frame.height });
  /** A part of a scene is never thinner than this. In a very narrow frame a line could be. */
  private size = ({ width, height }: Room): Room => ({ width: Math.max(0.002, width / this.frame.width), height: Math.max(0.002, height / this.frame.height) });

  /** The font for headings, this heavy unless the brand has a weight for them. */
  heading = (weight: number): Pick<TextStyle, 'font' | 'weight'> => ({ font: this.look.heading, weight: this.look.headingWeight ?? weight });

  /** About how large words come out in the room they have. */
  measure(text: string, room: Room, letters: Letters): Room {
    const { width, height } = this.size(room);
    const style = { ...DEFAULT_TEXT_STYLE, tracking: 0, lineHeight: 1.12, ...letters };
    const words = { text, width, style, room: { size: letters.size, height } };
    return titleSize({ text: { ...words, style: { ...style, size: sizeInRoom(words, this.frame) } } }, this.frame);
  }

  /** Nothing, when there is nothing to say. */
  words(name: string, text: string, { x, y, ...room }: Spot & Room, style: Letters, more: More = {}): SceneInput[] {
    return text ? [{ name, text, ...this.place({ x, y }), ...this.size(room), style: { shadow: { enabled: false }, ...style }, ...more }] : [];
  }

  /** Something with a size, around this spot. */
  shape = (name: string, shape: SceneInput['shape'] & string, { x, y, ...size }: Spot & Room, more: More = {}): SceneInput => ({ name, shape, ...this.place({ x, y }), ...this.size(size), ...more });
  mark = (name: string, mark: SceneInput['mark'] & string, { x, y, ...size }: Spot & Room, more: More = {}): SceneInput => ({ name, mark, ...this.place({ x, y }), ...this.size(size), ...more });
  image = (name: string, asset: Asset, { x, y, ...size }: Spot & Room, more: More = {}): SceneInput => ({ name, assetId: asset.id, ...this.place({ x, y }), ...this.size(size), ...more });
  line = (name: string, from: Spot, to: Spot, more: More = {}): SceneInput => ({ name, shape: 'line', from: this.place(from), to: this.place(to), ...more });

  /** All of the frame and a little more, so that no edge shows. */
  ground = (name: string, fill: string, more: More = {}): SceneInput => this.shape(name, 'rect', { x: 0, y: 0, width: this.frame.width * 1.02, height: this.frame.height * 1.02 }, { fill, in: this.first ? null : { id: 'fade', seconds: 0.3 }, ...more });
}

const wordCount = (text: string): number => text.split(/\s+/).filter(Boolean).length;
/** Seconds to read something at ease. */
const reading = (text: string): number => 0.5 + 0.26 * wordCount(text);
const tenth = (seconds: number): number => Math.ceil(seconds * 10) / 10;
const label = (color: string, padX: number, padY: number, radius = 0) => ({ mode: 'block' as const, color, padX, padY, radius });
const bracketed = (what: string, max: number) => (given: string | undefined): string => (given && given.length <= max ? given : `[${what}]`);

const BETWEEN = ' • ';
/** The words that a line says over and over. */
function repeated(line: string): string {
  const parts = line.split(BETWEEN);
  const length = parts.findIndex((_, n) => n > 0 && parts.every((part, i) => part === parts[i % n]));
  return parts.slice(0, length < 0 ? parts.length : length).join(BETWEEN);
}

const NAME: ReadyScene = {
  id: 'name', name: 'Name and role', about: 'Who is talking, and why to listen to them.',
  words: 'lower third name tag nameplate caption person speaker title job introduce who is this label',
  blanks: [{ name: 'Name', sample: '[First and last name]', max: 60 }, { name: 'Role', sample: '[What they do]', max: 80 }],
  pictures: [],
  lay(d) {
    const { left, bottom, width } = d.clear;
    const [name, role] = [d.say('Name'), d.say('Role')];
    const room = Math.min(820, width);
    const small: Letters = { size: 40, weight: 600, font: d.look.body, fill: d.onAccent, lineHeight: 1.15, box: label(d.look.accent, 28, 14) };
    const own = { width: room - 56, height: 140 };
    const meet = bottom - (role ? d.measure(role, own, small).height : 0);
    return {
      seconds: tenth(1.4 + reading(`${name} ${role}`)),
      elements: [
        ...d.words('Name', name, { x: left, y: meet, width: room - 56, height: 220 }, { size: 72, ...d.heading(800), fill: d.onDark, lineHeight: 1.08, box: label(d.look.dark, 28, 16) }, { pin: 'bottom-left', in: { id: 'wipe', seconds: 0.45 } }),
        ...d.words('Role', role, { x: left, y: meet, ...own }, small, { pin: 'top-left', at: 0.25, in: { id: 'wipe', seconds: 0.4 } }),
      ],
    };
  },
};

const QUOTE: ReadyScene = {
  id: 'quote', name: 'Quote, word by word', about: 'What somebody said, as if it was being said, and who it was.',
  words: 'quotation testimonial review citation saying statement kinetic typography words appear',
  blanks: [
    { name: 'Quote', sample: ({ review }) => bracketed('What they said, word for word', 240)(review.text), max: 240, hint: 'Only what was really said or written.' },
    { name: 'Who said it', sample: ({ review }) => bracketed('Who said it, and where', 80)(review.source), max: 80 },
  ],
  pictures: [],
  lay(d) {
    const { left, middle, width, height: free } = d.clear;
    const [quote, who] = [d.say('Quote'), d.say('Who said it')];
    const wide = Math.min(d.tall ? 920 : 1240, width);
    const x = d.tall ? left : -wide / 2;
    const [above, below] = [130, who ? 128 : 0];
    const room = { width: wide, height: Math.min(d.tall ? 820 : 560, free - above - below) };
    const letters: Letters = { size: d.tall ? 96 : 88, ...d.heading(800), fill: d.onDark, lineHeight: 1.16 };
    const { height } = d.measure(quote, room, letters);
    const from = middle - (above + height + below) / 2 + above;
    const spoken = Math.min(5, Math.max(0.6, wordCount(quote) * 0.24));
    const foot = from + height + 62;
    return {
      seconds: tenth(0.4 + spoken + 1 + (who ? reading(who) : 0.4)),
      elements: [
        d.ground('Background', `${d.look.dark}e0`),
        ...d.words('Quotation mark', '“', { x: x - 8, y: from + 112, width: 220, height: 400 }, { size: 300, weight: 400, font: 'DM Serif Display', fill: d.spice, lineHeight: 1 }, { pin: 'bottom-left', at: 0.1, in: { id: 'pop' } }),
        ...d.words('Quote', quote, { x, y: from, ...room }, letters, { pin: 'top-left', at: 0.35, in: { id: 'words', seconds: spoken } }),
        ...(who ? [d.line('Line', { x, y: foot }, { x: x + 84, y: foot }, { fill: d.spice, thickness: 7, at: 0.35 + spoken, in: { id: 'wipe', seconds: 0.3 } })] : []),
        ...d.words('Who said it', who, { x: x + 112, y: foot, width: wide - 112, height: 110 }, { size: 42, weight: 600, font: d.look.body, fill: d.onDark, lineHeight: 1.2 }, { pin: 'left', at: 0.5 + spoken }),
      ],
    };
  },
};

const benefit = (n: number, sample: string) => ({ benefits }: Given): string => benefits.filter((b) => b.length <= 34)[n - 1] ?? sample;

interface Pointer {
  /** Where the label hangs, and by which of its points. */
  x: number;
  y: number;
  pin: 'left' | 'right' | 'top' | 'bottom-left' | 'bottom-right';
  /** The spot on the product, and where the line goes under the label. */
  to: Spot;
  from: Spot;
}

/** Where a product stands with three labels, and how wide each of those may be. `tallness` is how much height one takes then. */
function pointers({ clear: { left, right, centre, middle: y, width: free, height: high }, tall }: Desk, ratio: number, tallness: (n: number, room: number) => number): { product: Spot & Room; room: number; labels: Pointer[] } {
  const fitted = (width: number, height: number): Room => ({ width: Math.min(width, height * ratio), height: Math.min(width / ratio, height) });
  if (!tall) {
    const { width, height } = fitted(760, high - 10);
    const rows = [-0.32, 0.02, 0.33].map((part) => y + part * height);
    return {
      product: { x: centre, y, width, height }, room: Math.min(412, (free - width) / 2 - 48),
      labels: rows.map((row, i) => (i === 1 ? { x: right, y: row, pin: 'right', to: { x: centre + width * 0.14, y: row }, from: { x: right - 40, y: row } } : { x: left, y: row, pin: 'left', to: { x: centre - width * 0.1, y: row }, from: { x: left + 40, y: row } })),
    };
  }
  // A narrow product leaves a column beside it. The labels of a wide one stand above and below it.
  if (ratio < 0.85) {
    const { width, height } = fitted(free * 0.48, Math.min(980, high - 10));
    const x = right - width / 2;
    const apart = Math.max(height * 0.33, 214);
    return { product: { x, y, width, height }, room: free - width - 84, labels: [-1, 0, 1].map((row) => ({ x: left, y: y + row * apart, pin: 'left', to: { x: x - width * 0.12, y: y + row * height * 0.33 }, from: { x: left + 40, y: y + row * apart } })) };
  }
  const room = free / 2 - 62;
  const [over, under] = [Math.max(tallness(1, room), tallness(2, room)), tallness(3, room)];
  const { width, height } = fitted(free, Math.min(720, high - over - under - 96));
  const mid = y + (over - under) / 2;
  const [above, below] = [mid - height / 2 - 48, mid + height / 2 + 48];
  return {
    product: { x: centre, y: mid, width, height }, room,
    labels: [
      { x: left, y: above, pin: 'bottom-left', to: { x: centre - width * 0.3, y: mid - height * 0.14 }, from: { x: centre - width * 0.3, y: above - 30 } },
      { x: right, y: above, pin: 'bottom-right', to: { x: centre + width * 0.3, y: mid - height * 0.06 }, from: { x: centre + width * 0.3, y: above - 30 } },
      { x: centre, y: below, pin: 'top', to: { x: centre, y: mid + height * 0.2 }, from: { x: centre, y: below + 30 } },
    ],
  };
}

const FEATURES: ReadyScene = {
  id: 'features', name: 'Three features', about: 'Your product, and three lines to the parts that matter.',
  words: 'product callouts benefits lines pointers annotations labels details explainer hotspots points',
  blanks: [1, 2, 3].map((n) => ({ name: `Feature ${n}`, sample: benefit(n, `[Feature ${n}]`), max: 60 })),
  pictures: [{ name: 'Product', hint: 'Best with its background removed.' }],
  lay(d) {
    const picture = d.picture('Product');
    const { dark, light, accent, body } = d.look;
    const text = (n: number): string => d.say(`Feature ${n}`);
    const letters: Letters = { size: 46, weight: 700, font: body, fill: d.onDark, align: 'left', lineHeight: 1.14, box: label(dark, 24, 18, 16) };
    const { product, room, labels } = pointers(d, picture?.width && picture.height ? picture.width / picture.height : 1, (n, width) => (text(n) ? d.measure(text(n), { width, height: 196 }, letters).height : 0));
    const step = 0.8;
    const pieces = labels.map((own, i) => ({ ...own, n: i + 1, text: text(i + 1), at: 0.6 + i * step })).filter((p) => p.text);
    return {
      seconds: tenth(0.6 + pieces.length * step + 1.6),
      elements: [
        d.ground('Background', light),
        ...(picture ? [d.image('Product', picture, product, { ...(picture.hasAlpha ? {} : { radius: 28 }), at: 0.1, in: { id: 'zoom', seconds: 0.5 } })] : []),
        ...pieces.map((p) => d.line(`Line ${p.n}`, p.to, p.from, { fill: dark, thickness: 5, at: p.at + 0.1, in: { id: 'wipe', seconds: 0.35 } })),
        ...pieces.map((p) => d.shape(`Dot ${p.n}`, 'ellipse', { ...p.to, width: 34, height: 34 }, { fill: accent, stroke: { color: dark, width: 6 }, at: p.at, in: { id: 'zoom', seconds: 0.25 } })),
        ...pieces.flatMap((p) => d.words(`Feature ${p.n}`, p.text, { x: p.x, y: p.y, width: room, height: 196 }, letters, { pin: p.pin, at: p.at + 0.3, in: { id: 'pop', seconds: 0.3 } })),
      ],
    };
  },
};

const COLUMNS: ReadyScene = {
  id: 'columns', name: 'Two columns', about: 'You against the usual way, one point after the other.',
  words: 'comparison compare versus vs us them table side by side pros cons better difference alternative price',
  blanks: [
    { name: 'Left', sample: ({ brand }) => bracketed('You', 16)(brand), max: 24, hint: 'What stands above the left column.' },
    ...[1, 2, 3].map((n) => ({ name: `Left ${n}`, sample: benefit(n, `[Your point ${n}]`), max: 60 })),
    { name: 'Right', sample: 'The usual way', max: 24, hint: 'What stands above the right column.' },
    ...[1, 2, 3].map((n) => ({ name: `Right ${n}`, sample: `[Their point ${n}]`, max: 60 })),
  ],
  pictures: [],
  lay(d) {
    const { centre, middle, width: free, height: high } = d.clear;
    const all = Math.min(d.tall ? 1000 : 1240, free);
    const column = all / 2 - 6;
    const rows = [1, 2, 3].filter((n) => d.say(`Left ${n}`) || d.say(`Right ${n}`));
    const [head, row] = [136, Math.min(150, (high - 168) / 3)];
    const height = head + rows.length * row + 24;
    const from = middle - height / 2;
    const step = 0.75;
    const side = (name: 'Left' | 'Right'): SceneInput[] => {
      const mine = name === 'Left';
      const fill = mine ? d.look.accent : '#2a2b30';
      const ink = readable(fill, d.look);
      const x = centre + (mine ? -all / 2 : 6);
      const come = mine ? 0 : 0.12;
      return [
        d.shape(`${name} column`, 'rect', { x: x + column / 2, y: middle, width: column, height }, { fill, radius: 30, at: come, in: { id: 'slide-up', seconds: 0.4 } }),
        ...d.words(name, d.say(name), { x: x + column / 2, y: from + head / 2 + 8, width: column - 44, height: 90 }, { size: 54, ...d.heading(800), fill: ink, lineHeight: 1 }, { at: come + 0.2 }),
        ...rows.flatMap((n, i) => {
          const text = d.say(`${name} ${n}`);
          const y = from + head + (i + 0.5) * row;
          const at = 0.6 + i * step + (mine ? 0 : 0.3);
          return text ? [
            d.mark(`${name} mark ${n}`, mine ? 'tick' : 'cross', { x: x + 56, y, width: mine ? 74 : 46, height: mine ? 62 : 46 }, { fill: mine ? ink : `${ink}99`, thickness: mine ? 11 : 9, hand: n, at, in: { id: 'draw', seconds: 0.25 } }),
            ...d.words(`${name} ${n}`, text, { x: x + 104, y, width: column - 124, height: row - 18 }, { size: 42, weight: 600, font: d.look.body, fill: mine ? ink : `${ink}d9`, lineHeight: 1.14 }, { pin: 'left', at: at + 0.05 }),
          ] : [];
        }),
      ];
    };
    const last = rows.at(-1);
    return { seconds: tenth(0.9 + rows.length * step + (last ? reading(`${d.say(`Left ${last}`)} ${d.say(`Right ${last}`)}`) : 0.5)), elements: [...side('Left'), ...side('Right')] };
  },
};

const LADDER: ReadyScene = {
  id: 'ladder', name: 'Price ladder', about: 'From the highest price down to yours. The others are crossed out by hand.',
  words: 'price prices drop anchor offer discount sale instead of now today only deal value steps stairs cheaper save old new list comparison compare tiers packages plans next each other',
  blanks: [
    { name: 'First', sample: 'Elsewhere', max: 28 }, { name: 'First price', sample: '[Price]', max: 14, hint: 'Only a price that is really asked.' },
    { name: 'Second', sample: 'Normally', max: 28 }, { name: 'Second price', sample: '[Price]', max: 14, hint: 'Only a price that was really asked.' },
    { name: 'Last', sample: 'Today', max: 28 }, { name: 'Last price', sample: ({ price }) => bracketed('Price', 14)(price), max: 14 },
  ],
  pictures: [],
  lay(d) {
    const { left, centre, middle, width: free } = d.clear;
    const steps = (['First', 'Second', 'Last'] as const).filter((name) => d.say(`${name} price`)).map((name) => ({ name, last: name === 'Last', height: name === 'Last' ? 220 : 150 }));
    const [shift, gap, beat] = [d.tall ? 56 : 110, 22, 0.95];
    const wide = Math.min(d.tall ? 760 : 900, free - shift * (steps.length - 1));
    const height = steps.reduce((sum, s) => sum + s.height + gap, -gap);
    const x0 = d.tall ? left : centre - (wide + shift * (steps.length - 1)) / 2;
    return {
      seconds: tenth(steps.length * beat + 2),
      elements: steps.flatMap(({ name, last, height: high }, i) => {
        const x = x0 + i * shift;
        const y = middle - height / 2 + steps.slice(0, i).reduce((sum, s) => sum + s.height + gap, 0) + high / 2;
        const at = i * beat;
        const ink = last ? d.onAccent : d.onDark;
        const letters: Letters = { size: last ? 128 : 80, ...d.heading(900), fill: ink, lineHeight: 1, align: 'right' };
        const room = { width: wide * 0.64, height: high };
        const price = d.say(`${name} price`);
        const { width } = d.measure(price, room, letters);
        return [
          d.shape(`${name} step`, 'rect', { x: x + wide / 2, y, width: wide, height: high }, { fill: last ? d.look.accent : d.look.dark, radius: last ? 32 : 24, at, in: { id: last ? 'pop' : 'slide-right', seconds: 0.35 } }),
          ...d.words(name, d.say(name), { x: x + 40, y, width: wide - width * 1.06 - 110, height: high - 30 }, { size: last ? 54 : 44, weight: 700, font: d.look.body, fill: ink, lineHeight: 1.1 }, { pin: 'left', at: at + 0.15 }),
          ...d.words(`${name} price`, price, { x: x + wide - 40, y, ...room }, letters, { pin: 'right', at: at + 0.2, in: { id: last ? 'slam' : 'fade' } }),
          // Crossed out just before the next one comes.
          ...(last ? [] : [d.mark(`${name} strike`, 'underline', { x: x + wide - 40 - width / 2, y: y - 20, width: width + 30, height: 8 }, { fill: d.spice, thickness: 13, rotation: -5, at: at + 0.75, in: { id: 'draw', seconds: 0.22 } })]),
        ];
      }),
    };
  },
};

const WRONG = '#ff5a4d';

const MYTH: ReadyScene = {
  id: 'myth', name: 'Myth and fact', about: 'What people believe is crossed out, and what is true comes instead.',
  words: 'myth fact true false wrong right mistake misconception debunk truth correct belief',
  blanks: [
    { name: 'Myth label', sample: 'Myth', max: 20 }, { name: 'Myth', sample: '[What many believe]', max: 120 },
    { name: 'Fact label', sample: 'Fact', max: 20 }, { name: 'Fact', sample: '[What is true]', max: 120, hint: 'Only what you can prove.' },
  ],
  pictures: [],
  lay(d) {
    const { left, middle, width: free, height: high } = d.clear;
    const wide = Math.min(d.tall ? 940 : 1200, free);
    const x = d.tall ? left : -wide / 2;
    const [myth, fact] = [d.say('Myth'), d.say('Fact')];
    const [pad, gap, tag] = [44, 74, 62];
    const room = { width: wide - pad * 2, height: Math.min(300, (high - gap - tag) / 2 - pad * 2) };
    const letters: Letters = { size: 68, ...d.heading(800), lineHeight: 1.12 };
    const [first, second] = [myth, fact].map((text) => d.measure(text, room, letters).height + pad * 2) as [number, number];
    const from = middle - (first + gap + second - tag / 2) / 2;
    const crossed = 0.4 + reading(myth);
    const part = (name: 'Myth' | 'Fact', y: number, height: number, fill: string, ink: string, at: number): SceneInput[] => [
      d.shape(`${name} panel`, 'rect', { x: x + wide / 2, y: y + height / 2, width: wide, height }, { fill, radius: 28, at, in: { id: 'slide-up', seconds: 0.4 } }),
      ...d.words(name, d.say(name), { x: x + pad, y: y + height / 2 + 6, ...room }, { ...letters, fill: ink }, { pin: 'left', at: at + 0.15 }),
      ...d.words(`${name} label`, d.say(`${name} label`), { x: x + pad - 8, y, width: wide * 0.6, height: 80 }, { size: 36, weight: 800, font: d.look.body, uppercase: true, tracking: 60, fill: name === 'Myth' ? readable(d.look.light, d.look) : d.onDark, box: label(name === 'Myth' ? d.look.light : d.look.dark, 24, 11, 999) }, { pin: 'left', at: at + 0.25, in: { id: 'pop', seconds: 0.3 } }),
    ];
    const below = from + first + gap;
    return {
      seconds: tenth(crossed + 0.9 + reading(fact) + 0.6),
      elements: [
        ...part('Myth', from, first, d.look.dark, d.onDark, 0),
        d.mark('Myth cross', 'cross', { x: x + wide / 2, y: from + first / 2, width: wide * 0.62, height: first * 0.98 }, { fill: WRONG, thickness: 24, at: crossed, in: { id: 'draw', seconds: 0.35 } }),
        ...part('Fact', below, second, d.look.accent, d.onAccent, crossed + 0.6),
        d.mark('Fact tick', 'tick', { x: x + wide - 62, y: below + 6, width: 140, height: 118 }, { fill: d.onAccent, thickness: 19, stroke: { color: d.look.accent, width: 12 }, at: crossed + 1, in: { id: 'draw', seconds: 0.3 } }),
      ],
    };
  },
};

const CHAPTER: ReadyScene = {
  id: 'chapter', name: 'Chapter', about: 'A number and a title on your colours, between two parts.',
  words: 'title card section part step intro heading opener divider number episode full screen',
  blanks: [{ name: 'Number', sample: '1', max: 6 }, { name: 'Title', sample: '[What comes now]', max: 80 }],
  pictures: [],
  lay(d) {
    const { left, right, middle } = d.clear;
    const [number, title] = [d.say('Number'), d.say('Title')];
    const x = d.tall ? left : Math.max(left, -d.frame.width * 0.36);
    const large = Math.min(330, d.clear.height * 0.42);
    const high = number ? large * 0.94 : 0;
    const room = { width: Math.min(right - x, 1300), height: Math.min(430, d.clear.height - high) };
    const letters: Letters = { size: d.tall ? 124 : 116, ...d.heading(900), fill: d.onDark, lineHeight: 1.04 };
    const { height } = d.measure(title, room, letters);
    const y = middle - (high + height) / 2 + high;
    const sweep = (name: string, fill: string, at: number): SceneInput => ({
      ...d.shape(name, 'rect', { x: 0, y: 0, width: d.frame.width * 1.3, height: d.frame.height * 1.3 }, { fill, rotation: d.tall ? -9 : -6, at, in: null }),
      moves: [{ of: d.tall ? 'y' : 'x', keys: [{ t: at, v: 1.35, ease: 'expo' }, { t: at + 0.5, v: 0 }] }],
    });
    const covered = d.first ? 0.1 : 0.42;
    return {
      seconds: tenth(covered + 0.9 + reading(title)),
      elements: [
        ...(d.first ? [d.ground('Background', d.look.dark)] : [{ ...sweep('Panel', d.spice, 0), until: 0.7 }, sweep('Background', d.look.dark, 0.12)]),
        ...d.words('Number', number, { x: x - 6, y, width: right - x, height: 400 }, { size: large, ...d.heading(900), fill: d.spice, lineHeight: 0.94, tracking: -30 }, { pin: 'bottom-left', at: covered, in: { id: 'slide-up', seconds: 0.4 } }),
        ...d.words('Title', title, { x, y, ...room }, letters, { pin: 'top-left', at: covered + 0.14, in: { id: 'words', seconds: Math.min(1.2, 0.14 * wordCount(title) + 0.1) } }),
      ],
    };
  },
};

const BAND: ReadyScene = {
  id: 'band', name: 'Running band', about: 'Your words run across the picture, over and over.',
  words: 'ticker marquee scrolling text banner ribbon news strip loop tape running text moving sale',
  blanks: [{ name: 'Words', sample: '[Your offer]', max: 60, read: repeated }],
  pictures: [],
  lay(d) {
    const { accent, dark } = d.look;
    const words = d.say('Words');
    const letters: Letters = { size: 74, ...d.heading(900), uppercase: true, lineHeight: 1 };
    const [runs, speed, turn] = [16, 125, -3];
    const way = runs * speed;
    // How wide letters are is a guess here, so there are some more of them at both ends.
    const long = (way + d.frame.width * 1.08) / 0.9;
    const each = d.measure(words + BETWEEN, { width: 1e5, height: 200 }, letters).width;
    const text = Array.from({ length: Math.min(Math.ceil(long / each), Math.floor(400 / (words.length + BETWEEN.length))) }, () => words).join(BETWEEN);
    const y = d.clear.bottom - (d.tall ? 130 : 70);
    const strip = (name: string, fill: string, rotation: number, at: number) => d.shape(name, 'rect', { x: 0, y, width: d.frame.width * 1.2, height: 132 }, { fill, rotation, at, in: { id: 'wipe', seconds: 0.45 } });
    const [across, down] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
    const along = (of: 'x' | 'y', by: number, from: number) => ({ of, keys: [{ t: 0, v: from + by * (way / 2), ease: 'linear' as const }, { t: runs, v: from - by * (way / 2) }] });
    return {
      seconds: 4, runs,
      elements: [
        strip('Tape', d.spice === accent ? dark : d.onDark, -turn, 0.1),
        strip('Band', accent, turn, 0),
        ...d.words('Words', text, { x: 0, y, width: d.frame.width * 4, height: 200 }, { ...letters, fill: d.onAccent }, { rotation: turn, at: 0.35, in: { id: 'fade', seconds: 0.2 }, moves: [along('x', across / d.frame.width, 0), along('y', down / d.frame.height, y / d.frame.height)] }),
      ],
    };
  },
};

export const READY_SCENES: readonly ReadyScene[] = [NAME, QUOTE, FEATURES, COLUMNS, LADDER, MYTH, CHAPTER, BAND];

export const readyScene = (id: string | undefined): ReadyScene | undefined => READY_SCENES.find((s) => s.id === id);

/** What stands on a new one. */
export const samplesOf = ({ blanks }: ReadyScene, given: Given): Record<string, string> => Object.fromEntries(blanks.map(({ name, sample }) => [name, typeof sample === 'string' ? sample : sample(given)]));

export const lookOf = ({ light, dark, accent, heading, headingWeight, body }: Given): SceneLook => ({ light, dark, accent, heading, ...(headingWeight ? { headingWeight } : {}), body });

/** The pieces of a scene by name, the first of each when somebody has doubled one. */
export function sceneParts(scene: Sequence): Map<string, { clip: Clip; track: Track }> {
  const parts = new Map<string, { clip: Clip; track: Track }>();
  for (const { clip, track } of allClips(scene)) if (!parts.has(clip.name)) parts.set(clip.name, { clip, track });
  return parts;
}

/** What a scene was laid out from, with what stands on it now, whether it was filled in or typed on the piece itself. */
export function basisOf(project: Project, seq: Sequence, clip: Clip, ready: ReadyScene, scene: Sequence): Basis {
  const pieces = sceneParts(scene);
  const words = ready.blanks.map(({ name, read = (shown) => shown }) => [name, read(pieces.get(name)?.clip.text?.text ?? '')]);
  const pictures = ready.pictures.flatMap(({ name }) => {
    const asset = project.assets[pieces.get(name)?.clip.assetId ?? ''];
    return asset ? [[name, asset]] : [];
  });
  const { look = lookOf(givenBy(project)), clear = clearOf(project, seq, clip, scene), first = false } = scene.scene ?? {};
  return { look, clear, first, words: Object.fromEntries(words), pictures: Object.fromEntries(pictures) };
}

/** A text on a scene. */
export interface SceneText {
  /** The name of its piece, by which fill_scene changes it, with a number when another one is called the same. On a graphic the field as well. */
  key: string;
  /** The clip inside. */
  pieceId: string;
  field?: string;
  text: string;
}

/** Everything that is written in a nested timeline. */
export function textsInside({ sequences }: Pick<Project, 'sequences'>, clip: Clip): SceneText[] {
  const scene = sequences[clip.sequenceId ?? ''];
  if (!scene) return [];
  const blanks = new Map(readyScene(scene.scene?.id)?.blanks.map((b) => [b.name, b]));
  const seen = new Map<string, number>();
  return allClips(scene).flatMap(({ clip: { id: pieceId, name, text, card } }): SceneText[] => {
    const nth = (seen.get(name) ?? 0) + 1;
    seen.set(name, nth);
    const key = nth > 1 ? `${name} (${nth})` : name;
    if (text) return [{ key, pieceId, text: blanks.get(key)?.read?.(text.text) ?? text.text }];
    return ((card && cardTemplate(card.template)?.fields) ?? []).flatMap((field) => {
      const words = card!.fields[field.key];
      return field.type === 'text' && !field.hidden && typeof words === 'string' ? [{ key: `${key}/${field.key}`, pieceId, field: field.key, text: words }] : [];
    });
  });
}

/** The same for a scene, which is a piece of the timeline it lies on. Nothing for a clip that is none. */
export const textsOn = (project: Pick<Project, 'sequences'>, clip: Clip): SceneText[] => (project.sequences[clip.sequenceId ?? '']?.scene ? textsInside(project, clip) : []);

/** What shows a picture or a video: the clip itself, or the pieces inside when it is a scene. */
export function picturesOn({ sequences }: Pick<Project, 'sequences'>, clip: Clip): Clip[] {
  const scene = sequences[clip.sequenceId ?? ''];
  return (scene?.scene ? allClips(scene).map((piece) => piece.clip) : [clip]).filter((c) => c.kind === 'image' || c.kind === 'video');
}

/** Seconds a scene takes until everything on it has come and been read. Null for a clip that is none. */
export function sceneSeconds(project: Project, seq: Sequence, clip: Clip): number | null {
  const scene = project.sequences[clip.sequenceId ?? ''];
  const ready = readyScene(scene?.scene?.id);
  if (scene && ready) return planScene(ready, scene, basisOf(project, seq, clip, ready, scene)).seconds;
  return scene?.scene ? sequenceDuration(scene) / exactFps(scene.fps) : null;
}

/** The frame as scenes are laid out on it. */
const inPixels = ({ width, height }: Size): Size => ({ width: width / refScale({ width, height }), height: height / refScale({ width, height }) });

export const planScene = (ready: ReadyScene, frame: Size, basis: Basis): Plan => ready.lay(new Desk(inPixels(frame), basis));

/** No closer to the edge than this, also where no app has buttons. */
const MARGIN = 72;

/** About how long one takes, for before anything is known that will stand on it. */
export function usualSeconds(ready: ReadyScene): number {
  const given = givenBy(makeProject('', 'edit'));
  return planScene(ready, { width: 1080, height: 1920 }, { look: lookOf(given), clear: { left: -460, right: 460, top: -800, bottom: 800 }, words: samplesOf(ready, given), pictures: {} }).seconds;
}

/** How the captions look that can be seen while a clip is there. */
export const captionsDuring = (seq: Sequence, { start, duration }: Pick<Clip, 'start' | 'duration'>): CaptionStyle | undefined =>
  seq.tracks.find((t) => !t.hidden && t.clips.some((c) => c.caption && c.start < start + duration && clipEnd(c) > start))?.captionStyle;

/** What is free for words on a clip: not under the buttons of the apps, and not on the captions. Those leave more room on one side than on the other, which is the one that is meant when none is given. */
export function clearOf(project: Pick<Project, 'kind' | 'ad' | 'clip'>, seq: Sequence, time: Pick<Clip, 'start' | 'duration'>, shape: Size = seq, side?: 'above' | 'below'): Edges {
  const frame = inPixels(shape);
  const area = areaFor(project, { ...seq, width: shape.width, height: shape.height });
  const edge = (side: 'left' | 'right' | 'top' | 'bottom', length: number) => Math.round(length / 2 - Math.max(MARGIN, (area?.[side] ?? 0) * length));
  const out = { left: -edge('left', frame.width), right: edge('right', frame.width), top: -edge('top', frame.height), bottom: edge('bottom', frame.height) };
  const style = captionsDuring(seq, time);
  if (!style) return out;
  const [y, half] = [style.y * frame.height, (captionHeight(style, shape) * frame.height) / 2 + 36];
  return (side ? side === 'above' : y - out.top > out.bottom - y) ? { ...out, bottom: Math.round(Math.min(out.bottom, y - half)) } : { ...out, top: Math.round(Math.max(out.top, y + half)) };
}
