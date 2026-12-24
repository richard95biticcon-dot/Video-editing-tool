/**
 * Shapes, and ready combinations of several clips. Each one is a function that only uses commands, so the same function
 * draws the card on a made-up project and puts the thing on the real timeline.
 */
import {
  areaFor, arrivalFor, brandStyle, closingWords, DEFAULT_TEXT_STYLE, emptyBrand, groundFor, logoOn, mergeStyle, offerSize, packshotOf, readableOn, refScale, showArt, standingFree, titlePreset, titleSize,
  type Asset, type BrandKit, type CommandInput, type CommandName, type CommandOutput, type Project, type Sequence, type SplitLayout, type StyleChanges,
} from '@cutroom/core';
import { dealOf } from '../../../studios/ads/craft/known';

export type Act = <N extends CommandName>(name: N, input: CommandInput<N>) => CommandOutput<N>;

export interface Spot {
  /** Seconds on the timeline. */
  at: number;
  seconds: number;
  /** Only for things made of one clip. */
  trackId?: string;
  /** At the end of the video, whatever `at` says. */
  last?: true;
  /** What is selected on the picture, for marks that go around something and stickers that go on it. The box as fractions of the frame, x and y from its centre. */
  thing?: { clipId: string; words: boolean; box: { x: number; y: number; width: number; height: number } };
}

export interface Element {
  id: string;
  name: string;
  about: string;
  /** Other names people look for. */
  words?: string;
  /** Seconds it stays when no part of the timeline is marked. */
  seconds: number;
  /** Runs along with the whole video instead. */
  whole?: boolean;
  /** Fills the frame, so the video can go on with it past its end. Anything else would stand on black there. */
  fills?: true;
  /** Belongs at the end of the video, and goes there when it is clicked. */
  last?: boolean;
  /** Belongs at this second, and goes there when it is clicked. */
  at?: number;
  /** The clip it has been made into already. A click goes to that one. */
  made?: string;
  /** Moves with the sound of the video. */
  sound?: boolean;
  /** Goes on or around what is selected on the picture, and goes when that goes. */
  on?: true;
  /** What it is called when a click makes it a video of its own. It is several shots that go one after the other, and the clips of anything else are held together. */
  own?: (project: Project) => string;
  /** Pictures or videos to choose first. */
  pictures?: string[] | ((project: Project) => string[]);
  /** Shots that share the frame: those that are selected, or files the person chooses. `build` only draws its card. */
  split?: { layout?: SplitLayout };
  /** How far along it looks most like itself, 0 to 1. */
  rest?: number;
  /** Shown this much larger on its card, for things that are small on a frame. */
  zoom?: number;
  /** Its card is a page with words on it, for things that only make sense there. */
  page?: boolean;
  /** The colour of its card, for things that are hard to see on the usual one. */
  ground?: string;
  /** Returns its clips, the lowest first. `pictures` are the chosen files, or clips of the timeline that show them. */
  build: (act: Act, spot: Spot, project: Project, pictures: string[]) => string[];
  /** For things that have to choose or look at a picture, or make a sound first; `at` is the second where it goes. Returns how it is built then, or null when the person thought better of it. */
  prepare?: (at: number) => Promise<Element['build'] | null>;
}

const PLAIN = emptyBrand().colors;
/** The brand's colour for whole cards. */
export const cardColor = ({ colors }: Pick<BrandKit, 'colors'>): string => colors[1] ?? PLAIN[1]!;

/** What an element is made to fit: the brand, the product, the shape of the video, and how far up and down the apps leave it free. */
function given(project: Project) {
  const { brand, ad, sequences, activeSequenceId } = project;
  const [light = PLAIN[0]!, , accent = PLAIN[2]!] = brand.colors;
  const dark = cardColor(brand);
  const seq = sequences[activeSequenceId]!;
  const { width, height } = seq;
  const covered = areaFor(project, seq);
  return { brand, product: ad.product, light, dark, accent, seq, width, height, tall: height >= width, top: (covered?.top ?? 0) - 0.5, bottom: 0.5 - (covered?.bottom ?? 0) };
}

// ---------------------------------------------------------------------------------------------------------------------
// Shapes

type ShapeInput = CommandInput<'add_shape'>;
const shape = (id: ShapeInput['shape'], name: string, about: string, more: Partial<ShapeInput>, whole?: boolean): Element => ({
  id, name, about, seconds: 3, rest: 0.6, ...(whole ? { whole } : {}),
  build: (act, { at, seconds, trackId }, project) => [act('add_shape', { shape: id, at, duration: seconds, fill: given(project).accent, ...more, ...(trackId ? { trackId } : {}) } as ShapeInput).clipId],
});

export const SHAPES: Element[] = [
  shape('rect', 'Box', 'A panel behind words, or a frame around something.', { width: 0.6, height: 0.2, radius: 24 }),
  shape('ellipse', 'Circle', 'Draws the eye to one spot.', { width: 0.4 }),
  shape('triangle', 'Triangle', 'A pointer or a play sign.', { width: 0.36 }),
  shape('star', 'Star', 'For ratings and special offers.', { width: 0.4 }),
  shape('line', 'Line', 'Separates or underlines.', { width: 0.6, height: 0.008 }),
  shape('arrow', 'Arrow', 'Points at the part that matters.', { width: 0.5 }),
  shape('progress', 'Progress bar', 'Fills up over the whole video. People stay longer when they see the end coming.', { width: 1, height: 0.012, y: -0.494 }, true),
];

// ---------------------------------------------------------------------------------------------------------------------
// Ready combinations

type TextInput = CommandInput<'add_text'>;
/** Letters. What people wrote about their product can be a whole page. */
const LONGEST = 160;

type Preset = TextInput['preset'] & string;
/** The brand's look of a text. The style given here goes over it. */
function dressed(brand: BrandKit, preset: Preset, style: StyleChanges = {}): StyleChanges {
  const own = brandStyle(preset, brand);
  return { ...own, ...style, ...(own.box || style.box ? { box: { ...own.box, ...style.box } } : {}) };
}

/** Writes one text in the brand's look. */
const write = (act: Act, brand: BrandKit, spot: Spot, preset: Preset, text: string, { style, ...more }: Partial<TextInput>): string =>
  act('add_text', { text: text.slice(0, LONGEST), preset, at: spot.at, duration: spot.seconds, style: dressed(brand, preset, style as StyleChanges), loop: null, ...more } as TextInput).clipId;

interface Line { preset: Preset; text: string; width: number; style: StyleChanges }
/** How much of the height of the frame such a text takes up. */
const heightOf = (seq: Sequence, brand: BrandKit, { preset, text, width, style }: Line): number =>
  titleSize({ text: { text: text.slice(0, LONGEST), width, style: mergeStyle(mergeStyle(DEFAULT_TEXT_STYLE, titlePreset(preset).style), dressed(brand, preset, style)) } }, seq).height / seq.height;

const panel = (act: Act, { at, seconds }: Spot, more: Partial<ShapeInput>): string => act('add_shape', { shape: 'rect', at, duration: seconds, in: { id: 'fade' }, ...more } as ShapeInput).clipId;

const FLAT = { shadow: { enabled: false } } as const;
const BOXLESS = { ...FLAT, box: { mode: 'none' } } as const;

/** Nobody makes up an offer, its end or a price: on an ad it would be a promise. The check goes on asking until the brackets are gone. */
const TO_FILL_IN = { brand: '[Your brand]', product: '[Product]', price: '[Price]', deal: '[20% off]', until: '[Until Sunday]' };

/** A short fact from the product, or a word that asks to be replaced. Long ones would break the layout. */
const short = (texts: string[], count: number, instead: string[]): string[] => {
  const fitting = texts.filter((t) => t.length <= 24);
  return Array.from({ length: count }, (_, i) => fitting[i] ?? instead[i]!);
};

const together = (layout?: SplitLayout): Element['build'] => (act, { at, seconds }, _project, pictures) => {
  const clipIds = pictures.map((assetId) => act('add_clip', { assetId, at, duration: seconds, role: 'broll' }).clipId);
  const made = act('split_screen', { clipIds, ...(layout && { layout }) });
  return 'splits' in made ? made.splits![0]!.parts.map((p) => p.clipId) : clipIds;
};

/** What a closing card can say of what is known about the product. The words of a button are those that everybody knows, in English, or the address of the shop. */
function asking({ ad: { product }, brand }: Project): { line: string; button: string } {
  const known = { vo: [product.description, ...product.benefits].join(' '), overlay: `${product.name} ${product.offer}` };
  const { line, button } = closingWords({ overlay: product.offer }, { beats: [known] }, { product, brand });
  return { line, button: button || 'Shop now' };
}

interface Closing {
  /** Whether it is a shot of its own or lies over the last one. */
  role: 'main' | 'overlay';
  /** In place of the logo. */
  cover: Asset | null;
  line: string;
  button: string;
}

function closingCard(act: Act, spot: Spot, project: Project, { role, cover, line, button }: Closing): string[] {
  const { brand, product, dark, top, bottom } = given(project);
  const logo = cover ?? logoOn(project, dark);
  const color = logo?.tones && !cover ? groundFor(logo.tones, dark, project) : dark;
  const ink = readableOn(color);
  const sender = brand.name || product.name || TO_FILL_IN.brand;
  // In the middle of what the apps leave free, and closer together where that is little.
  const y = (place: number) => (top + bottom) / 2 + place * Math.min(1, (bottom - top) / 0.7);
  const ids = [act('add_solid', { color, at: spot.at, duration: spot.seconds, role, ...(role === 'main' ? { mode: 'insert' } : {}) }).clipId];
  if (logo) {
    const { clipId } = act('add_clip', { assetId: logo.id, at: spot.at, duration: spot.seconds, role: 'overlay', fit: 'contain' });
    act('set_clip', { clipIds: [clipId], scale: 0.4, y: y(-0.2), ...(cover ? { radius: 36 } : {}) });
    ids.push(clipId);
  } else ids.push(write(act, brand, spot, 'headline', sender, { y: y(-0.2), style: { size: 96, fill: ink, ...FLAT } }));
  // Whatever stands there already is not said again below it.
  const words = !logo && line.split('\n')[0] === sender ? line.split('\n').slice(1).join('\n') : line;
  if (words) ids.push(write(act, brand, spot, 'headline', words, { y: y(0.02), style: { ...(cover ? { size: 58, weight: 700 } : { size: offerSize(words) }), fill: ink, ...FLAT } }));
  ids.push(write(act, brand, spot, 'button', button, { y: y(0.2) }));
  const site = brand.website.trim().replace(/^https?:\/\/(www\.)?|\/$/g, '');
  if (site && site !== button) ids.push(write(act, brand, spot, 'disclaimer', site, { y: y(0.31), style: { size: 34, fill: ink, ...FLAT } }));
  // A cover is larger than a logo and stays where it is.
  if (!cover) act('arrange_shot', { at: spot.at });
  return ids;
}

/** How much of a ready ad shows the product. The rest is its last card. */
const SHOWN = 0.6;
/** Seconds until the price joins what is there from the first frame. */
const LATER = 0.8;

export const COMBINATIONS: Element[] = [
  {
    id: 'product-ad', name: 'Product ad', about: 'A whole ad without a voice: the product with its name and price, then your offer and a button.', words: 'silent no voice static picture image catalogue catalog price list sale product card',
    seconds: 8, rest: 0.45, own: ({ ad: { product } }) => `${product.name.trim() || 'Product'} ad`, pictures: (project) => (packshotOf(project) ? [] : ['A picture of your product']),
    build(act, { at, seconds }, project, [chosen]) {
      const { brand, product, light } = given(project);
      const photo = packshotOf(project) ?? project.assets[chosen!]!;
      const picture = standingFree(project.assets, photo) ?? photo;
      const shown = Math.round(seconds * SHOWN * 10) / 10;
      // The first frame is the one people see before anything plays, so nothing is on its way there.
      const still = at ? {} : { in: null };
      const ground = act('add_solid', { color: light, at, duration: shown, role: 'main', mode: 'insert' }).clipId;
      const { clipId } = act('add_clip', { assetId: picture.id, at, duration: shown, role: 'broll', fit: 'contain' });
      if (picture.hasAlpha) act('set_clip', { clipIds: [clipId], shadow: { enabled: true, color: '#00000066', blur: 60, x: 0, y: 30 } });
      act('set_motion', { clipIds: [clipId], loop: picture.hasAlpha ? { id: 'float' } : { id: 'push-in', strength: 0.5 } });
      // Both get their places when the shot is arranged. Until then they stand in their order, the name first.
      const name = write(act, brand, { at, seconds: shown }, 'headline', product.name || TO_FILL_IN.product, { ...still, y: -0.3 });
      const price = write(act, brand, { at: at + LATER, seconds: shown - LATER }, 'price', product.price ? `*${product.price}*` : TO_FILL_IN.price, { y: -0.2 });
      act('arrange_shot', { at });
      const { line, button } = asking(project);
      const last = closingCard(act, { at: at + shown, seconds: seconds - shown }, project, { role: 'main', cover: null, line: line || TO_FILL_IN.product, button });
      act('link_clips', { clipIds: last, action: 'group' });
      return [ground, clipId, name, price, ...last];
    },
  },
  {
    id: 'end-card', name: 'End card', about: 'Your logo or the cover of your podcast, one line and a button. For the last seconds.', seconds: 3, fills: true,
    build(act, spot, project) {
      const cover = arrivalFor(project, given(project).seq) === 'cover' ? showArt(project) : null;
      const { line, button } = cover ? { line: project.brand.show!.name, button: 'Listen now' } : asking(project);
      return closingCard(act, spot, project, { role: 'overlay', cover, line: line || 'The one thing to *remember*', button });
    },
  },
  {
    id: 'offer', name: 'Offer card', about: 'The deal in big letters, and until when, if your offer says so.', seconds: 3,
    build(act, spot, project) {
      const { brand, product, accent, tall, bottom, seq } = given(project);
      const ink = readableOn(accent);
      const { deal, until } = product.offer.trim() ? dealOf(product.offer) : TO_FILL_IN;
      const width = tall ? 0.74 : 0.42;
      const all: Line[] = [
        { preset: 'stat', text: deal, width, style: { size: deal.length > 14 ? 64 : 124, fill: ink, accent: ink, ...BOXLESS } },
        ...(until ? [{ preset: 'disclaimer' as const, text: until, width, style: { size: 42, weight: 700, fill: ink, ...BOXLESS } }] : []),
      ];
      // The card is as tall as its words, however long the offer is.
      const [edge, gap] = [72, 24].map((pixels) => (pixels * refScale(seq)) / seq.height) as [number, number];
      const lines = all.map((line) => ({ line, tall: heightOf(seq, brand, line) }));
      const height = lines.reduce((sum, l) => sum + l.tall, 0) + gap * (lines.length - 1) + edge * 2;
      // Below the middle, unless the apps write there.
      const y = Math.min(0.08, bottom - height / 2);
      let top = y - height / 2 + edge;
      return [
        panel(act, spot, { width: tall ? 0.82 : 0.46, height, y, fill: accent, radius: 44, in: { id: 'pop' } }),
        ...lines.map(({ line: { preset, text, ...line }, tall: own }) => {
          top += own + gap;
          return write(act, brand, spot, preset, text, { ...line, y: top - gap - own / 2 } as Partial<TextInput>);
        }),
      ];
    },
  },
  {
    id: 'before-after', name: 'Before and after', about: 'A line moves across and uncovers the second picture. You choose the two first, or select both on the timeline.', seconds: 4, rest: 0.5, fills: true, pictures: ['The picture before', 'The picture after'],
    build: (act, { at, seconds }, _project, [before, after]) => act('before_after', { before: before!, after: after!, at, duration: seconds }).clipIds,
  },
  {
    id: 'split-screen', name: 'Split screen', about: 'Two to four shots at the same time. Select them first, or choose files for the shot at the playhead.', words: 'collage side by side stacked top bottom grid duet versus compare two videos at once layout',
    seconds: 4, split: {}, build: together(),
  },
  {
    id: 'corner-screen', name: 'In the corner', about: 'A second shot over the first one, small, in a corner. Select both first, or choose a file for the shot at the playhead.', words: 'picture in picture pip facecam webcam reaction react inset overlay two videos at once',
    seconds: 4, split: { layout: 'corner' }, build: together('corner'),
  },
  {
    id: 'countdown-bar', name: 'Running out', about: 'A bar that gets shorter until the offer ends.', seconds: 5, rest: 0.4,
    build(act, spot, project) {
      const { brand, product, accent, dark, tall, top } = given(project);
      const above = tall ? 0.045 : 0.08;
      // The words over it have to stay below the menu of the apps.
      const y = Math.max(tall ? -0.3 : -0.36, top + above + (tall ? 0.02 : 0.034));
      const bar = { y, width: 0.8, height: tall ? 0.014 : 0.026, in: null };
      const track = panel(act, spot, { ...bar, fill: dark });
      const left = panel(act, spot, { ...bar, fill: accent });
      act('set_clip', { clipIds: [left], anchorX: 0 });
      act('set_keyframes', { clipId: left, path: 'transform.scaleX', keys: [{ t: 0, v: 1, ease: 'linear' }, { t: spot.seconds, v: 0 }] });
      return [track, left, write(act, brand, spot, 'badge', dealOf(product.offer).until ?? TO_FILL_IN.until, { y: y - above })];
    },
  },
  {
    id: 'three-two-one', name: '3, 2, 1', about: 'Counts down, one number a second.', seconds: 3, rest: 0.2,
    build: (act, { at, seconds }, { brand }) => ['3', '2', '1'].map((digit, i) => write(act, brand, { at: at + (i * seconds) / 3, seconds: seconds / 3 }, 'stat', `*${digit}*`, { y: 0, style: { size: 380 } })),
  },
  {
    id: 'list', name: 'Numbered list', about: 'Three points that come one after the other and stay.', seconds: 6,
    build(act, { at, seconds }, project) {
      const { brand, product, tall } = given(project);
      const step = Math.min(1.2, seconds / 5);
      return short(product.benefits, 3, ['First point', 'Second point', 'Third point']).map((text, i) => write(act, brand, { at: at + i * step, seconds: seconds - i * step }, 'step', `*${i + 1}* ${text}`, { y: (i - 1) * (tall ? 0.1 : 0.2), width: tall ? 0.8 : 0.6, style: { align: 'left' } }));
    },
  },
];

export const LOGO: Element = {
  id: 'logo', name: 'Logo', about: 'Small in the corner, for the whole video.', seconds: 3, whole: true,
  build(act, { at, seconds, trackId }, project) {
    const { tall } = given(project);
    const { clipId } = act('add_clip', { assetId: project.brand.logoAssetId!, at, duration: seconds, role: 'overlay', fit: 'contain', ...(trackId ? { trackId } : {}) });
    act('set_clip', { clipIds: [clipId], scale: tall ? 0.2 : 0.12, x: tall ? -0.34 : -0.42, y: tall ? -0.36 : -0.4 });
    return [clipId];
  },
};
