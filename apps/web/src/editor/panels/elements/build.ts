/**
 * Shapes, and ready combinations of several clips. Each one is a function that only uses commands, so the same function
 * draws the card on a made-up project and puts the thing on the real timeline.
 */
import { emptyBrand, type BrandKit, type CommandInput, type CommandName, type CommandOutput, type Project } from '@cutroom/core';
import { readableOn } from '../../../brandkit/colors';
import { brandStyle, type StyleChanges } from '../../../brandkit/titles';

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
  /** Belongs at the end of the video, and goes there when it is clicked. */
  last?: boolean;
  /** Moves with the sound of the video. */
  sound?: boolean;
  /** Pictures or videos to choose first. */
  pictures?: string[];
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
  /** For things that have to look at a picture or make a sound first. Returns how it is built then. */
  prepare?: () => Promise<Element['build']>;
}

/** What an element is made to fit: the brand, the product, and the shape of the video. */
function given({ brand, ad, sequences, activeSequenceId }: Project) {
  const plain = emptyBrand().colors;
  const [light = plain[0]!, dark = plain[1]!, accent = plain[2]!] = brand.colors;
  const { width, height } = sequences[activeSequenceId]!;
  return { brand, product: ad.product, light, dark, accent, width, height, tall: height >= width };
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

/** Writes one text in the brand's look. The style given here goes over the brand's. */
function write(act: Act, brand: BrandKit, spot: Spot, preset: TextInput['preset'] & string, text: string, { style = {}, ...more }: Partial<TextInput>): string {
  const own = brandStyle(preset, brand);
  const both: StyleChanges = { ...own, ...style, ...(own.box || style.box ? { box: { ...own.box, ...style.box } } : {}) };
  return act('add_text', { text: text.slice(0, LONGEST), preset, at: spot.at, duration: spot.seconds, style: both, loop: null, ...more } as TextInput).clipId;
}

const panel = (act: Act, { at, seconds }: Spot, more: Partial<ShapeInput>): string => act('add_shape', { shape: 'rect', at, duration: seconds, in: { id: 'fade' }, ...more } as ShapeInput).clipId;

const FLAT = { shadow: { enabled: false } } as const;
const BOXLESS = { ...FLAT, box: { mode: 'none' } } as const;

/** A short fact from the product, or a word that asks to be replaced. Long ones would break the layout. */
const short = (texts: string[], count: number, instead: string[]): string[] => {
  const fitting = texts.filter((t) => t.length <= 24);
  return Array.from({ length: count }, (_, i) => fitting[i] ?? instead[i]!);
};

export const COMBINATIONS: Element[] = [
  {
    id: 'end-card', name: 'End card', about: 'Your logo, one line and a button. For the last seconds.', seconds: 3,
    build(act, spot, project) {
      const { brand, product, dark } = given(project);
      const ink = readableOn(dark);
      const ids = [act('add_solid', { color: dark, at: spot.at, duration: spot.seconds, role: 'overlay' }).clipId];
      if (brand.logoAssetId && project.assets[brand.logoAssetId]) {
        const { clipId } = act('add_clip', { assetId: brand.logoAssetId, at: spot.at, duration: spot.seconds, role: 'overlay', fit: 'contain' });
        act('set_clip', { clipIds: [clipId], scale: 0.4, y: -0.2 });
        ids.push(clipId);
      } else ids.push(write(act, brand, spot, 'headline', brand.name || product.name || 'Your brand', { y: -0.2, style: { size: 96, fill: ink, ...FLAT } }));
      ids.push(write(act, brand, spot, 'headline', product.offer || 'The one thing to *remember*', { y: 0.02, style: { size: 58, weight: 700, fill: ink, ...FLAT } }));
      ids.push(write(act, brand, spot, 'button', 'Shop now', { y: 0.2 }));
      const site = brand.website.trim().replace(/^https?:\/\/(www\.)?|\/$/g, '');
      if (site) ids.push(write(act, brand, spot, 'disclaimer', site, { y: 0.31, style: { size: 34, fill: ink, ...FLAT } }));
      return ids;
    },
  },
  {
    id: 'offer', name: 'Offer card', about: 'The deal in big letters, and until when.', seconds: 3,
    build(act, spot, project) {
      const { brand, product, accent, tall } = given(project);
      const ink = readableOn(accent);
      return [
        panel(act, spot, { width: tall ? 0.82 : 0.46, height: tall ? 0.24 : 0.48, y: 0.08, fill: accent, radius: 44, in: { id: 'pop' } }),
        write(act, brand, spot, 'stat', product.offer || '20% off', { y: tall ? 0.055 : 0.03, width: tall ? 0.74 : 0.42, style: { size: (product.offer || '').length > 14 ? 64 : 124, fill: ink, accent: ink, ...BOXLESS } }),
        write(act, brand, spot, 'disclaimer', product.price ? `Now ${product.price}` : 'Until Sunday', { y: tall ? 0.15 : 0.24, style: { size: 42, weight: 700, fill: ink, ...BOXLESS } }),
      ];
    },
  },
  {
    id: 'before-after', name: 'Before and after', about: 'A line moves across and uncovers the second picture. You choose the two first, or select both on the timeline.', seconds: 4, rest: 0.5, pictures: ['The picture before', 'The picture after'],
    build: (act, { at, seconds }, _project, [before, after]) => act('before_after', { before: before!, after: after!, at, duration: seconds }).clipIds,
  },
  {
    id: 'comparison', name: 'Comparison', about: 'You on one side, the usual way on the other, point by point.', seconds: 5,
    build(act, spot, project) {
      const { brand, product, accent, dark, tall } = given(project);
      const [x, width, height] = tall ? [0.225, 0.43, 0.36] : [0.17, 0.32, 0.6];
      const column = (side: -1 | 1, title: string, lines: string[], mark: string, fill: string) => {
        const ink = readableOn(fill);
        return [
          panel(act, spot, { x: side * x, width, height, fill, radius: 32 }),
          write(act, brand, spot, 'versus', title, { x: side * x, y: -height / 2 + (tall ? 0.05 : 0.09), width: width - 0.04, style: { size: title.length > 10 ? 38 : 52, fill: ink, accent: ink, ...BOXLESS } }),
          write(act, brand, spot, 'disclaimer', lines.map((line) => `${mark} ${line}`).join('\n'), { x: side * x, y: 0.03, width: width - 0.06, in: { id: 'fade' }, style: { size: 34, weight: 600, align: 'left', lineHeight: 1.7, fill: ink, ...BOXLESS } }),
        ];
      };
      return [
        ...column(-1, brand.name || product.callIt || product.name || 'Ours', short(product.benefits, 3, ['First reason', 'Second reason', 'Third reason']), '✓', accent),
        ...column(1, 'The usual', ['First problem', 'Second problem', 'Third problem'], '✕', dark),
      ];
    },
  },
  {
    id: 'lower-third', name: 'Lower third', about: 'Who is talking, and why to listen to them.', seconds: 4,
    build(act, spot, project) {
      const { brand, accent, dark, tall } = given(project);
      const [x, y, width, height] = tall ? [0, 0.22, 0.7, 0.085] : [-0.24, 0.33, 0.42, 0.15];
      // Centred on the panel, so that a longer name still sits in the middle of it.
      const line = (text: string, at: number, size: number, weight: number) => write(act, brand, spot, 'disclaimer', text, { x, y: y + at * height, width: width - 0.05, in: { id: 'fade' }, style: { size, weight, fill: readableOn(dark), ...BOXLESS } });
      return [
        panel(act, spot, { x, y, width, height, fill: dark, radius: 14 }),
        panel(act, spot, { x: x - width / 2, y, width: tall ? 0.014 : 0.008, height, fill: accent }),
        line('First and last name', -0.16, 46, 800),
        line('What they do', 0.24, 32, 500),
      ];
    },
  },
  {
    id: 'countdown-bar', name: 'Running out', about: 'A bar that gets shorter until the offer ends.', seconds: 5, rest: 0.4,
    build(act, spot, project) {
      const { brand, accent, dark, tall } = given(project);
      const bar = { y: tall ? -0.3 : -0.36, width: 0.8, height: tall ? 0.014 : 0.026, in: null };
      const track = panel(act, spot, { ...bar, fill: dark });
      const left = panel(act, spot, { ...bar, fill: accent });
      act('set_clip', { clipIds: [left], anchorX: 0 });
      act('set_keyframes', { clipId: left, path: 'transform.scaleX', keys: [{ t: 0, v: 1, ease: 'linear' }, { t: spot.seconds, v: 0 }] });
      return [track, left, write(act, brand, spot, 'badge', 'Offer ends soon', { y: bar.y - (tall ? 0.045 : 0.08) })];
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
