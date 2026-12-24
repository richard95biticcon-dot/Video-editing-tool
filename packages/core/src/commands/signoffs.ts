/** Sign-offs: the last seconds, in which the logo arrives, or the cover of a podcast. Made of ordinary clips, so that every piece can be changed afterwards. */
import { z } from 'zod';
import { lineWidth } from '../boxes';
import { apart, givenBy, readable, type Given } from '../cards';
import { showArt } from '../episode';
import { fitSize, refScale, type Size } from '../layout';
import { clearOf } from '../readyScenes';
import { runsAsAd } from '../safe';
import { exactFps } from '../time';
import { clipEnd, handles } from '../timeline';
import type { Asset, BrandKit, Project, Sequence } from '../types';
import { command, invoke, type CommandContext } from './define';
import { voiceEnd } from './ending';
import { markCommands } from './marks';
import { addClip, addShape, addSolid, addText, linkClips, pile, setClip, setKeyframes, setMotion } from './pile';
import { hex } from './schemas';

const addMark = markCommands[0]!;

export interface SignOff {
  id: 'calm' | 'stamp' | 'colours' | 'circle' | 'strip';
  name: string;
  about: string;
  /** Other names people look for. */
  words: string;
  /** The built-in sound that suits it, by its name on the server, and the second it falls on. */
  sound: { id: string; name: string; at: number };
  /** Seconds until nothing of the film can be seen any more, which it runs on for. Null when the film stays. */
  covers: number | null;
}

export const SIGN_OFFS: readonly SignOff[] = [
  { id: 'calm', name: 'Calm', about: 'The film fades to a colour and the logo comes into focus.', words: 'logo reveal end card outro fade blur focus quiet premium soft closing', sound: { id: 'ding', name: 'Ding', at: 0.65 }, covers: 0.5 },
  { id: 'stamp', name: 'Stamp', about: 'A hard cut, and the logo lands with a bang.', words: 'logo reveal end card outro slam hit loud sale hard closing', sound: { id: 'impact', name: 'Hit', at: 0.32 }, covers: 0 },
  { id: 'colours', name: 'Colours', about: 'Your colours sweep over the film, one after the other.', words: 'logo reveal end card outro colors panels wipe sweep transition closing', sound: { id: 'whoosh', name: 'Whoosh', at: 0.4 }, covers: 0.6 },
  { id: 'circle', name: 'Circle', about: 'A circle opens in the middle and the logo pops out of it.', words: 'logo reveal end card outro iris ring round pop playful closing', sound: { id: 'success', name: 'Success', at: 0.6 }, covers: 0.55 },
  { id: 'strip', name: 'Over the film', about: 'The last shot goes on, and a card with logo and address flies in.', words: 'logo reveal end card outro lower third banner website link closing', sound: { id: 'pop', name: 'Pop', at: 0.3 }, covers: null },
];

/** What a logo stands on when nobody has looked at it: the stamp is loud, the others are not. */
export const signOffGround = (way: SignOff['id'], project: Pick<Project, 'brand' | 'ad'>): string => {
  const { accent, dark } = givenBy(project);
  return way === 'stamp' ? accent : dark;
};

/** What comes in: the logo of the brand, or the cover of its podcast. */
export type Arrival = 'logo' | 'cover';

/** People know a show by its cover. An ad is for the brand, also when that has a podcast. */
export const arrivalFor = (project: Pick<Project, 'assets' | 'brand' | 'kind' | 'clip'>, seq: Sequence): Arrival => (showArt(project) && !runsAsAd(project, seq) ? 'cover' : 'logo');

/** The address without what nobody types. */
const siteOf = ({ website }: BrandKit): string => website.trim().replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');

// ---------------------------------------------------------------------------------------------------------------------
// Where everything stands. In reference pixels from the centre of the frame.

interface Words {
  text: string;
  size: number;
  /** How much room they take from top to bottom, which is more than their size when they go on two lines. */
  tall: number;
  weight: number;
  font: string;
}
interface Layout {
  frame: Size;
  logo: Size & { y: number };
  /** The brand's name is written where there is no logo, this large. */
  name: { text: string; size: number };
  /** What stands under the logo, from the top. */
  lines: (Words & { y: number })[];
  /** On a card the words stand beside the logo, unless they would be too small to read there. */
  beside: boolean;
}

/** About the same area for every logo, so that a wide one does not look larger than a round one. */
function logoSize({ width, height }: Size, area: number, most: Size): Size {
  const shape = width && height ? width / height : 1;
  const wide = Math.min(most.width, most.height * shape, Math.sqrt(area * shape));
  return { width: wide, height: wide / shape };
}

/** The card that lies over the film: how wide it may be, the room around everything and between logo and words, and how small words beside the logo may get. */
const CARD = { tall: 0.86, wide: 0.6, pad: 48, gap: 44, small: 40 };

/** The size at which a text stays on one line. */
const oneLine = (text: string, size: number, width: number): number => Math.round(Math.min(size, (width * size) / Math.max(1, lineWidth(text, size))));

/** Smaller than this, words that are there for two seconds are not read on a phone. They go on two lines instead, which stay together. */
const [SMALL, TOGETHER] = [46, 1.2];
const WIDE = 0.84;
/** How large the words under a logo or a cover are, so that they keep to their place there. */
export const wordsUnder = (text: string, { width, height }: Size): number => Math.max(SMALL, oneLine(text, (height > width ? SIZES.tall : SIZES.wide).line, (width / refScale({ width, height })) * WIDE));

/** Covers have round corners in every podcast app. As a share of their width. */
const ROUND = 0.06;

/** A little above the middle, where the eye takes something for the middle. */
const HIGH = -0.015;
const GAPS = { logo: 84, lines: 38 };
/** The last line of a stamp stands on a label, which needs more room: so much lower, and so much around it. */
const LABEL = { down: 30, padX: 38, padY: 20 };
/** How large things are. The logo as the side of a square of its area, words as the size of their letters. */
const SIZES = {
  tall: { logo: 540, name: 150, line: 62, site: 54, most: { width: 0.74, height: 0.28 } },
  wide: { logo: 430, name: 150, line: 58, site: 48, most: { width: 0.5, height: 0.42 } },
  // On a card, beside its words.
  card: { logo: 200, name: 80, line: 46, site: 46, most: { width: 0.34, height: 0.17 } },
};

/** Where words are neither under the buttons of the apps nor on the captions. */
type Free = ReturnType<typeof clearOf>;
/** As close to y as something this tall can stand there. The address at the bottom is what people should read. */
const keepIn = (y: number, height: number, { top, bottom }: Free): number => (bottom - top < height ? (top + bottom) / 2 : Math.min(bottom - height / 2, Math.max(top + height / 2, y)));

function layout(ctx: CommandContext, given: Given, logo: Asset | undefined, texts: { name: string; line: string; site: string }, way: SignOff['id'], clear: Free): Layout {
  const { seq } = ctx;
  const card = way === 'strip';
  const ref = refScale(seq);
  const frame = { width: seq.width / ref, height: seq.height / ref };
  const tall = frame.height > frame.width;
  const sizes = card ? SIZES.card : tall ? SIZES.tall : SIZES.wide;
  const text = texts.name;
  const size = oneLine(text, sizes.name, frame.width * (card ? sizes.most.width : 0.8));
  const picture = logo ? logoSize(logo, sizes.logo ** 2, { width: frame.width * sizes.most.width, height: frame.height * sizes.most.height }) : { width: lineWidth(text, size), height: size * 1.1 };
  const inside = frame.width * (tall ? CARD.tall : CARD.wide) - CARD.pad * 2;
  const fitted = (room: number): Words[] => ([
    [texts.line, sizes.line, given.headingWeight ?? 700, given.heading], [texts.site, sizes.site, 600, given.body],
  ] as const).flatMap(([text, most, weight, font], i) => {
    if (!text) return [];
    const single = oneLine(text, most, room);
    const size = card || i ? single : wordsUnder(text, seq);
    return [{ text, size, tall: size > single ? size * (1 + TOGETHER) : size, weight, font }];
  });
  const next = fitted(inside - picture.width - CARD.gap);
  const beside = card && next.every((w) => w.size >= CARD.small);
  const words = beside ? next : fitted(card ? inside : frame.width * WIDE);
  const height = words.reduce((sum, w, i) => sum + (i ? GAPS.lines : GAPS.logo) + w.tall, picture.height);
  const under = way === 'stamp' ? LABEL.down + LABEL.padY + 10 : 10;
  const middle = keepIn(frame.height * HIGH + under / 2, height + under, clear) - under / 2;
  let bottom = middle - height / 2 + picture.height;
  const lines = words.map((w, i) => {
    bottom += (i ? GAPS.lines : GAPS.logo) + w.tall;
    return { ...w, y: bottom - w.tall / 2 };
  });
  return { beside, frame, name: { text, size }, logo: { ...picture, y: middle - height / 2 + picture.height / 2 }, lines };
}

// ---------------------------------------------------------------------------------------------------------------------
// Putting the pieces up, each above the one before

interface Colours {
  ground: string;
  ink: string;
  /** The accent, or the ink where the accent would not show. */
  spice: string;
  /** The brand's plain colour that is least like the ground. */
  other: string;
}
type Enter = NonNullable<z.input<typeof setMotion.input>['in']>;
type Key = { t: number; v: number; ease?: 'out' | 'inOut' | 'expo' };

const PLAIN = { tracking: 0, lineHeight: 1.2, shadow: { enabled: false }, box: { mode: 'none' } } as const;

/** Times are seconds from the start of the sign-off, places are reference pixels from the centre. */
class Stage {
  readonly made: string[] = [];
  private readonly lane: ReturnType<typeof pile>;

  constructor(readonly ctx: CommandContext, readonly at: { start: number; seconds: number }, readonly given: Given, readonly colours: Colours, readonly plan: Layout, readonly clear: Free, private readonly picture: Asset | undefined, private readonly arrives: Arrival) {
    this.lane = pile(ctx, at.start, at.start + at.seconds);
  }

  /** Whole frames, so that all that stays until the end goes in the same one. */
  private time(from: number, seconds: number) {
    const { ctx, at: { start, seconds: length } } = this;
    const end = ctx.frames(start) + ctx.frames(length);
    const [first, last] = [ctx.frames(start + from), from + seconds >= length ? end : Math.min(ctx.frames(start + from + seconds), end)];
    const [at, duration] = [first / exactFps(ctx.fps), Math.max(1, last - first) / exactFps(ctx.fps)];
    return { at, duration, trackId: this.lane(at, duration) };
  }

  private keep(clipId: string, name?: string): string {
    if (name) this.ctx.clip(clipId).clip.name = name;
    this.made.push(clipId);
    return clipId;
  }

  private place(x: number, y: number) {
    return { x: x / this.plan.frame.width, y: y / this.plan.frame.height };
  }

  /** The whole frame in the colour behind the logo. */
  ground(enter?: Enter): void {
    const { clipId } = invoke(this.ctx, addSolid, { color: this.colours.ground, ...this.time(0, Infinity) });
    if (enter) invoke(this.ctx, setMotion, { clipIds: [clipId], in: enter });
    this.keep(clipId, 'Background');
  }

  shape(name: string, from: number, seconds: number, { width, height, x = 0, y = 0, ...look }: Size & { x?: number; y?: number } & Partial<Omit<z.input<typeof addShape.input>, 'width' | 'height' | 'x' | 'y'>>): string {
    const { frame } = this.plan;
    return this.keep(invoke(this.ctx, addShape, { shape: 'rect', ...look, width: width / frame.width, height: height / frame.height, ...this.place(x, y), ...this.time(from, seconds) }).clipId, name);
  }

  logo(from: number, enter: Enter, x = 0, y = this.plan.logo.y): void {
    const { name, logo } = this.plan;
    if (!this.picture) return void this.keep(invoke(this.ctx, addText, { text: name.text, ...this.time(from, Infinity), preset: 'headline', ...this.place(x, y), width: 1, in: enter, loop: null, style: { ...PLAIN, size: name.size, weight: this.given.headingWeight ?? 800, font: this.given.heading, fill: this.colours.ink } }).clipId);
    const { clipId } = invoke(this.ctx, addClip, { assetId: this.picture.id, ...this.time(from, Infinity), fit: 'contain' });
    const { seq } = this.ctx;
    invoke(this.ctx, setClip, { clipIds: [clipId], ...this.place(x, y), scale: (logo.width * refScale(seq)) / fitSize('contain', this.picture, seq).width });
    if (this.arrives === 'cover') invoke(this.ctx, setClip, { clipIds: [clipId], radius: Math.round(logo.width * ROUND) });
    invoke(this.ctx, setMotion, { clipIds: [clipId], in: enter });
    this.keep(clipId, this.arrives === 'cover' ? 'Cover' : 'Logo');
  }

  /** Short lines on every side of the logo, there for a moment. */
  rays(from: number): void {
    const { logo, frame } = this.plan;
    const around = { ...this.place(0, logo.y), width: (logo.width * 1.06) / frame.width, height: (logo.height * 1.12) / frame.height };
    this.keep(invoke(this.ctx, addMark, { mark: 'burst', around, color: this.colours.ink, ...this.time(from, 0.55), in: { id: 'draw', seconds: 0.2 }, out: { id: 'fade', seconds: 0.2 } }).clipId);
  }

  text({ text, size, tall, weight, font }: Words, from: number, y: number, { style, ...more }: Partial<z.input<typeof addText.input>>): void {
    this.keep(invoke(this.ctx, addText, { text, ...this.time(from, Infinity), preset: 'headline', ...this.place(0, y), width: tall > size ? WIDE : 0.96, loop: null, ...more, style: { ...PLAIN, size, weight, font, fill: this.colours.ink, ...style } }).clipId);
  }

  keys(clipId: string, path: string, keys: Key[]): void {
    invoke(this.ctx, setKeyframes, { clipId, path, keys });
  }
}

const WAYS: Record<SignOff['id'], (stage: Stage) => void> = {
  calm(stage) {
    const { logo, lines } = stage.plan;
    stage.ground({ id: 'fade', seconds: 0.45 });
    // Not before the colour is there: a logo on white paper would show its edges.
    stage.logo(0.42, { id: 'blur', seconds: 0.7 });
    const [first] = lines;
    if (first) {
      const y = (logo.y + logo.height / 2 + first.y - first.tall / 2) / 2;
      stage.keys(stage.shape('Line', 0.85, Infinity, { width: 120, height: 5, y, fill: stage.colours.spice }), 'transform.scaleX', [{ t: 0, v: 0, ease: 'out' }, { t: 0.5, v: 1 }]);
    }
    lines.forEach((line, i) => stage.text(line, 1.05 + i * 0.2, line.y, { in: { id: 'fade', seconds: 0.5 } }));
  },

  stamp(stage) {
    const { lines } = stage.plan;
    const { ink, ground } = stage.colours;
    stage.ground();
    stage.logo(0.1, { id: 'slam', seconds: 0.26 });
    stage.rays(0.24);
    // They come when the rays are gone, which would run through them.
    lines.forEach((line, i) => stage.text(line, 0.79 + i * 0.12, line.y + (i ? LABEL.down : 0), {
      in: { id: 'pop', seconds: 0.3 }, ...(i === lines.length - 1 ? { style: { fill: ground, box: { mode: 'block', color: ink, padX: LABEL.padX, padY: LABEL.padY, radius: 999 } } } : {}),
    }));
  },

  colours(stage) {
    const { frame, lines } = stage.plan;
    const { spice, other, ground } = stage.colours;
    const tall = frame.height >= frame.width;
    // Longer than the frame and turned, so that a slanted edge runs over the picture.
    const size = tall ? { width: frame.width * 2, height: frame.height * 1.18 } : { width: frame.width * 1.18, height: frame.height * 2 };
    [spice, other, ground].forEach((fill, i, all) => {
      const at = i * 0.12;
      const last = i === all.length - 1;
      const panel = stage.shape(last ? 'Background' : 'Panel', at, last ? Infinity : 0.76 - at, { ...size, rotation: -11, fill });
      stage.keys(panel, tall ? 'transform.y' : 'transform.x', [{ t: 0, v: tall ? 1.25 : -1.25, ease: 'expo' }, { t: 0.5, v: 0 }]);
    });
    stage.logo(0.42, { id: 'slide-up', seconds: 0.5 });
    lines.forEach((line, i) => stage.text(line, 0.62 + i * 0.12, line.y, { in: { id: 'slide-up', seconds: 0.45 } }));
  },

  circle(stage) {
    const { frame, logo, lines } = stage.plan;
    const { spice, ground } = stage.colours;
    const across = Math.hypot(frame.width, frame.height) * 1.03;
    // A shape is at most three times as wide or high as the frame. In a banner the circle grows past that.
    const size = Math.min(across, 3 * Math.min(frame.width, frame.height));
    [spice, ground].forEach((fill, i) => {
      const disc = stage.shape(i ? 'Background' : 'Circle', i * 0.1, i ? Infinity : 0.6, { shape: 'ellipse', width: size, height: size, fill });
      stage.keys(disc, 'transform.scale', [{ t: 0, v: 0.01, ease: 'inOut' }, { t: 0.45, v: across / size }]);
    });
    const around = Math.hypot(logo.width, logo.height) * 1.08;
    const ring = stage.shape('Ring', 0.5, 0.7, { shape: 'ellipse', width: around, height: around, y: logo.y, fill: '#00000000', stroke: { color: spice, width: 12 } });
    stage.keys(ring, 'transform.scale', [{ t: 0, v: 0.95, ease: 'out' }, { t: 0.7, v: 1.7 }]);
    stage.keys(ring, 'opacity', [{ t: 0, v: 1, ease: 'out' }, { t: 0.7, v: 0 }]);
    stage.logo(0.36, { id: 'pop', seconds: 0.45 });
    lines.forEach((line, i) => stage.text(line, 0.8 + i * 0.35, line.y, { in: { id: 'write', seconds: 0.5 } }));
  },

  strip(stage) {
    const { ctx, clear, plan: { frame, logo, lines, beside } } = stage;
    const [first, second] = lines;
    const size = Math.min(...lines.map((l) => l.size));
    const words = first ? { width: Math.max(...lines.map((l) => lineWidth(l.text, size))), height: lines.length * 1.3 * size } : { width: 0, height: 0 };
    const gap = first ? CARD.gap : 0;
    const width = (beside ? logo.width + gap + words.width : Math.max(logo.width, words.width)) + CARD.pad * 2;
    const height = (beside ? Math.max(logo.height, words.height) : logo.height + gap * 0.7 + words.height) + CARD.pad * 1.5;
    const y = keepIn(frame.height * 0.36, height, clear);
    // All of it moves by the same, so that it comes in as one thing.
    const enter = { id: 'slide-up' as const, seconds: 0.5, strength: 1.8 };
    const card = stage.shape('Card', 0, Infinity, { width, height, y, radius: 36, fill: stage.colours.ground, in: enter });
    ctx.clip(card).clip.shadow = { enabled: true, color: '#00000066', blur: 44, x: 0, y: 14 };
    const [atLogo, atWords] = beside
      ? [{ x: CARD.pad + (logo.width - width) / 2, y }, { x: width / 2 - CARD.pad - words.width / 2, y }]
      : [{ x: 0, y: y - (height - logo.height) / 2 + CARD.pad * 0.75 }, { x: 0, y: y + (height - words.height) / 2 - CARD.pad * 0.75 }];
    stage.logo(0, enter, atLogo.x, atLogo.y);
    // One text, because only its own lines begin exactly below each other.
    if (first) stage.text({ ...first, size, text: second ? `${first.text}\n*${second.text}*` : first.text }, 0, atWords.y, { x: atWords.x / frame.width, in: enter, style: { align: beside ? 'left' : 'center', lineHeight: 1.3, accent: stage.colours.spice } });
  },
};

/** Lets the music run on when it stopped with the film and there is more of it. */
function carryMusic(ctx: CommandContext, end: number, until: number): boolean {
  let carried = false;
  for (const track of ctx.editableTracks()) {
    const last = track.role === 'music' ? track.clips.at(-1) : undefined;
    if (!last || Math.abs(clipEnd(last) - end) > ctx.frames(0.1)) continue;
    const more = Math.min(until - clipEnd(last), handles(last, ctx.project.assets[last.assetId ?? ''], ctx.fps).tail);
    last.duration += Math.max(0, more);
    carried ||= more > 0;
  }
  return carried;
}

export const signOffCommands = [
  command({
    name: 'add_sign_off', title: 'Add sign-off', group: 'text',
    // The copilot has sign_off, which picks a background the logo can be read on and makes the sound first.
    ai: false,
    description: 'Lets the logo or the cover of the podcast arrive at the end of the video, with the address of the website and one of the built-in sounds, as a group of ordinary clips.',
    input: z.object({
      way: z.enum(SIGN_OFFS.map((s) => s.id) as [SignOff['id'], ...SignOff['id'][]]),
      at: z.number().min(0).optional().describe('Left out, it comes in over the last picture and makes the video longer.'),
      duration: z.number().min(1.5).max(15).default(3).describe('It stays longer when a voice goes on over it.'),
      ground: hex.optional().describe('The colour behind the logo.'),
      arrives: z.enum(['logo', 'cover']).optional().describe('What comes in: the logo of the brand, or the cover of its podcast. Left out, the cover when there is one and the video is no ad.'),
      line: z.string().max(70).default('').describe('A few words under it, such as the slogan. Under a cover, the name of the show when left out.'),
      website: z.string().max(80).optional().describe("The brand's own when left out. Empty for none."),
      sound: z.object({ assetId: z.string(), loudest: z.number().min(0).describe('Seconds into the sound.') }).optional(),
    }),
    run(ctx, input) {
      const { seq, project } = ctx;
      const said = ctx.notes.length;
      const way = SIGN_OFFS.find((s) => s.id === input.way)!;
      const given = givenBy(project);
      const end = Math.max(0, ...seq.tracks.filter((t) => t.kind === 'video').flatMap((t) => t.clips.map(clipEnd)));
      const start = input.at ?? Math.max(0, ctx.seconds(end) - (way.covers ?? input.duration));
      // The last words may be spoken over the logo, but not over black.
      const spoken = ctx.seconds(voiceEnd(project, seq)) + 0.4 - start;
      const seconds = input.at === undefined && way.covers !== null ? Math.min(15, Math.max(input.duration, spoken)) : input.duration;
      const ground = (input.ground ?? signOffGround(way.id, project)).slice(0, 7);
      const ink = readable(ground, given);
      const colours = { ground, ink, spice: apart(given.accent, ground) > 0.18 ? given.accent : ink, other: apart(given.light, ground) > apart(given.dark, ground) ? given.light : given.dark };
      const arrives = input.arrives ?? arrivalFor(project, seq);
      const cover = arrives === 'cover';
      const logo = project.assets[project.brand.logoAssetId ?? ''];
      const picture = cover ? showArt(project) ?? undefined : logo && logo.status !== 'error' && logo.status !== 'offline' ? logo : undefined;
      const name = (cover && project.brand.show?.name.trim()) || given.brand;
      // The last caption of the film may still be there while the colour comes in. The words only come later.
      const clear = clearOf(project, seq, { start: ctx.frames(start + (way.covers === null ? 0 : 1)), duration: ctx.frames(seconds) });
      // Asterisks mark words in titles, and nobody means that here.
      const line = input.line.replaceAll('*', '').trim() || (cover && picture ? name : '');
      const plan = layout(ctx, given, picture, { name: name || 'Your brand', line, site: input.website?.trim() ?? siteOf(project.brand) }, way.id, clear);
      const stage = new Stage(ctx, { start, seconds }, given, colours, plan, clear, picture, arrives);
      WAYS[way.id](stage);
      const made = [...stage.made];
      if (input.sound) {
        const { assetId, loudest } = input.sound;
        // Near the start of the timeline there may be no room for all that comes before the loudest moment.
        const from = Math.max(0, loudest - start - way.sound.at);
        made.push(invoke(ctx, addClip, { assetId, at: start + way.sound.at - loudest + from, from, role: 'sfx', volume: -8 }).clipId);
      }
      invoke(ctx, linkClips, { clipIds: made, action: 'group' });
      // Which track each piece went on means nothing to somebody who asked for a sign-off.
      ctx.notes.length = said;
      const last = ctx.frames(start) + ctx.frames(seconds);
      if (input.at === undefined && carryMusic(ctx, end, last)) ctx.note('The music goes on under it.');
      return { clipIds: made, start: ctx.seconds(ctx.frames(start)), end: ctx.seconds(last) };
    },
  }),
];
