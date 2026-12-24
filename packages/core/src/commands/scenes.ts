/**
 * Scenes: words, shapes, pictures and lines that come and go together. Each is a timeline of its own that lies on the film as
 * one clip, so it is moved, trimmed and copied as one thing, and can be opened to change any piece of it.
 */
import { z } from 'zod';
import { groundUnder, roughBox, sizeInRoom } from '../boxes';
import { CARDS, givenBy, readable, refitCard, type Given } from '../cards';
import { makeClip, makeSequence } from '../defaults';
import { DRAWN, drawnMark, refitMark } from '../drawn';
import { fitSize, refScale, type Size } from '../layout';
import { sceneParts } from '../readyScenes';
import { exactFps } from '../time';
import { allClips, clipEnd, insertClip, sequenceDuration, sourceSpan } from '../timeline';
import type { Asset, Clip, DrawnShape, SceneOrigin, Sequence, Track } from '../types';
import { cardCommands, fields } from './cards';
import { command, CommandError, invoke, type CommandContext } from './define';
import { putClip } from './edit';
import { motions } from './graphics';
import { markCommands } from './marks';
import { addClip, addShape, addText, named, pile, setKeyframes } from './pile';
import { at, ease, hex, motionIn, motionLoop, stroke, textStyle } from './schemas';
import { copySequence } from './structure';

const addMark = named(markCommands, 'add_mark');
const addCard = named(cardCommands, 'add_card');

/** What of an element stands at its x and y, as fractions of its box from the top left corner. */
export const PINS = {
  middle: [0.5, 0.5], left: [0, 0.5], right: [1, 0.5], top: [0.5, 0], bottom: [0.5, 1],
  'top-left': [0, 0], 'top-right': [1, 0], 'bottom-left': [0, 1], 'bottom-right': [1, 1],
} as const;

/** What can move on its way, by the short names used here. */
const PATHS = {
  x: 'transform.x', y: 'transform.y', scale: 'transform.scale', scaleX: 'transform.scaleX', scaleY: 'transform.scaleY', rotation: 'transform.rotation', opacity: 'opacity',
  width: 'shape.width', height: 'shape.height', drawn: 'shape.drawn', size: 'text.style.size',
} as const;

const keysOf = <T extends object>(of: T) => Object.keys(of) as [keyof T & string, ...(keyof T & string)[]];
const spot = z.strictObject({ x: z.number().min(-1.5).max(1.5), y: z.number().min(-1.5).max(1.5) });

const CONTENT = ['text', 'shape', 'mark', 'assetId', 'graphic'] as const;

/** Strict, because a misspelt field that is left aside without a word would look like success. */
export const sceneElement = z.strictObject({
  name: z.string().trim().min(1).max(40).describe('What it is, such as Headline or Price 2. Every element has another one. Its words are filled in by this name later.'),
  text: z.string().min(1).max(400).optional().describe('Words. *Asterisks* put some of them in the accent colour, \\n begins a new line.'),
  shape: z.enum(['rect', 'ellipse', 'triangle', 'line', 'arrow', 'star']).optional(),
  mark: z.enum(DRAWN.map((m) => m.id) as [DrawnShape, ...DrawnShape[]]).optional().describe('A line drawn by hand, as in add_mark. x, y, width and height are then the thing it is about: a circle goes around it, a line under it, a cross over it.'),
  assetId: z.string().optional().describe('A picture or a video of the library.'),
  graphic: z.enum(CARDS.map((c) => c.id) as [string, ...string[]]).optional().describe('A ready-made graphic, as in add_card, with its "fields".'),
  x: z.number().min(-1.5).max(1.5).default(0), y: z.number().min(-1.5).max(1.5).default(0).describe('Fractions of the frame from its middle; y grows downwards.'),
  pin: z.enum(keysOf(PINS)).default('middle').describe('Which point of it stands at x and y. With "left", texts below each other begin at the same edge; with "bottom-left", one grows upwards when it gets longer.'),
  width: z.number().min(0.002).max(4).optional().describe('Fraction of the frame. Where words wrap, how wide a shape, a mark or a graphic is, or the room a picture is shown in.'),
  height: z.number().min(0.002).max(3).optional().describe('Fraction of the frame. For words the room they may take: they are set smaller when they would be taller. A graphic is as tall as it needs to be.'),
  from: spot.optional().describe('Where a line or an arrow begins, in place of x, y and width.'),
  to: spot.optional().describe('Where it ends. The tip of an arrow is here.'),
  at: z.number().min(0).max(120).default(0).describe('Seconds in the scene at which it comes.'),
  until: z.number().min(0).max(120).optional().describe('Seconds in the scene at which it goes. It stays to the end when left out.'),
  style: textStyle.strict().optional().describe('For words. Left out: the fonts of the brand, and a colour that can be read on the shape behind them.'),
  fill: hex.optional().describe("Colour of a shape or a mark. The brand's accent when left out."),
  fillTo: hex.optional(), stroke: stroke.optional(),
  radius: z.number().min(0).max(999).optional().describe('Rounded corners of a shape or a picture, in pixels when the short side of the frame is 1080.'),
  thickness: z.number().min(0.5).max(300).optional().describe('Of a line, an arrow or a mark, in the same pixels.'),
  hand: z.number().int().min(1).max(9999).optional().describe('Another number draws the same mark a little differently.'),
  fit: z.enum(['contain', 'cover']).default('contain').describe('contain shows all of a picture, cover fills its room and cuts off the rest.'),
  fields: fields.optional().describe('What stands on a graphic, as in add_card.'),
  rotation: z.number().min(-360).max(360).default(0), opacity: z.number().min(0).max(1).default(1),
  in: motionIn.nullable().optional().describe('Left out, words and pictures fade in, lines wipe on and marks draw themselves. null: it is simply there.'),
  out: motionIn.nullable().optional(), loop: motionLoop.nullable().optional(),
  moves: z.array(z.strictObject({ of: z.enum(keysOf(PATHS)), keys: z.array(z.strictObject({ t: z.number().min(-10).max(120), v: z.number(), ease: ease.optional() })).min(1).max(60) })).max(8).optional().describe('Keyframes of its own, with t in seconds of the scene. v is what the property is at that moment, x and y being the place of its pin.'),
});
export type SceneElement = z.output<typeof sceneElement>;
export type SceneInput = z.input<typeof sceneElement>;

type Frame = Pick<Sequence, 'width' | 'height' | 'fps'>;

/** Runs edits on another timeline than the open one. */
export function within<T>({ project }: CommandContext, sequenceId: string, edits: () => T): T {
  const open = project.activeSequenceId;
  project.activeSequenceId = sequenceId;
  try {
    return edits();
  } finally {
    project.activeSequenceId = open;
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// One element

interface Time {
  at: number;
  duration: number;
  trackId: string;
}

/** Whole frames, so that all that stays to the end goes in the same one. */
function timeOf(ctx: CommandContext, e: SceneElement, seconds: number, trackId: string): Time {
  const end = ctx.frames(seconds);
  const start = ctx.frames(e.at);
  if (start >= end) throw new CommandError(`"${e.name}" comes at ${e.at} s, but the scene ends after ${seconds} s.`, 'Let it come earlier, or give the scene a longer duration.');
  if (e.until !== undefined && e.until <= e.at) throw new CommandError(`"${e.name}" would go before it comes.`, '"until" has to be later than "at".');
  const last = Math.min(end, Math.max(start + 1, e.until === undefined ? end : ctx.frames(e.until)));
  return { at: start / exactFps(ctx.fps), duration: (last - start) / exactFps(ctx.fps), trackId };
}

const PLAIN = { tracking: 0, lineHeight: 1.12, box: { mode: 'none' } } as const;
/** Letters from this size on are set in the font for headings. */
const LARGE = 56;

function putWords(ctx: CommandContext, e: SceneElement, time: Time, given: Given): Clip {
  const size = e.style?.size ?? 64;
  const [pinX] = PINS[e.pin];
  const boxed = e.style?.box?.mode === 'block' || e.style?.box?.mode === 'line';
  const { clipId } = invoke(ctx, addText, {
    text: e.text!, ...time, preset: 'headline', x: 0, y: 0, width: Math.min(1, Math.max(0.05, e.width ?? 0.86)),
    in: e.in === undefined ? { id: 'fade' } : e.in, out: e.out, loop: e.loop ?? null,
    style: { ...PLAIN, size, weight: size >= LARGE ? (given.headingWeight ?? 800) : 600, font: size >= LARGE ? given.heading : given.body, align: pinX === 0 ? 'left' : pinX === 1 ? 'right' : 'center', accent: given.accent, ...e.style },
  });
  const { clip, track } = ctx.clip(clipId);
  const text = clip.text!;
  Object.assign(clip.transform, { x: e.x, y: e.y });
  // One line may run on past the edges.
  if (e.width && e.width > 1) text.width = e.width;
  if (e.pin !== 'middle') text.pin = [...PINS[e.pin]];
  if (e.height) {
    text.room = { size, height: e.height };
    text.style.size = sizeInRoom(text, ctx.seq);
  }
  const ground = boxed ? text.style.box.color : groundUnder(ctx.project, ctx.seq, clip, track);
  if (ground && !e.style?.fill) text.style.fill = readable(ground, given);
  // On a flat colour a shadow only looks like dirt. On the film it is what lets the words be read.
  if (ground && !e.style?.shadow) text.style.shadow = { ...text.style.shadow, enabled: false };
  return clip;
}

function putShape(ctx: CommandContext, e: SceneElement, time: Time, given: Given): Clip {
  const { seq } = ctx;
  const ref = refScale(seq);
  const look = { ...time, shape: e.shape!, fill: e.fill ?? given.accent, fillTo: e.fillTo, stroke: e.stroke, radius: e.radius, out: e.out, loop: e.loop, in: e.in === undefined ? (e.moves ? null : { id: e.shape === 'line' ? 'wipe' : 'fade' }) : e.in };
  const thick = (e.thickness ?? 6) * ref;
  if (e.from && e.to) {
    const [across, down] = [(e.to.x - e.from.x) * seq.width, (e.to.y - e.from.y) * seq.height];
    const { clipId } = invoke(ctx, addShape, { ...look, width: Math.max(0.001, Math.hypot(across, down) / seq.width), height: (e.shape === 'arrow' ? thick * 6 : thick) / seq.height, rotation: (Math.atan2(down, across) * 180) / Math.PI });
    const { clip } = ctx.clip(clipId);
    Object.assign(clip.transform, { x: (e.from.x + e.to.x) / 2, y: (e.from.y + e.to.y) / 2 });
    return clip;
  }
  return ctx.clip(invoke(ctx, addShape, { ...look, width: e.width, height: e.height ?? (e.shape === 'line' ? thick / seq.height : undefined) }).clipId).clip;
}

function putMark(ctx: CommandContext, e: SceneElement, time: Time, given: Given): Clip {
  const { seq } = ctx;
  const [pinX, pinY] = PINS[e.pin];
  const mark = drawnMark(e.mark)!;
  const [width, height] = [e.width ?? (mark.width * refScale(seq)) / seq.width, e.height ?? (mark.height * refScale(seq)) / seq.height];
  const place = e.from || e.to ? { from: e.from, to: e.to } : { around: { x: Math.min(1, Math.max(-1, e.x + (0.5 - pinX) * width)), y: Math.min(1, Math.max(-1, e.y + (0.5 - pinY) * height)), width: Math.min(2, Math.max(0.01, width)), height: Math.min(2, Math.max(0.01, height)) } };
  return ctx.clip(invoke(ctx, addMark, { mark: mark.id, ...place, ...time, color: e.fill ?? given.accent, thickness: e.thickness, outline: e.stroke, hand: e.hand, in: e.in, out: e.out, loop: e.loop }).clipId).clip;
}

/** Shows a picture in the room it has: all of it, or as much as fills the room. */
function frameIn(clip: Clip, natural: Size, room: Size, canvas: Size, fit: SceneElement['fit']): void {
  const { width, height } = fitSize('contain', natural, canvas);
  const scale = (fit === 'cover' ? Math.max : Math.min)(room.width / width, room.height / height);
  const cut = (side: 'width' | 'height', full: number) => (fit === 'cover' ? Math.max(0, (1 - room[side] / (full * scale)) / 2) : 0);
  const [across, down] = [cut('width', width), cut('height', height)];
  clip.fit = 'contain';
  clip.transform.scale = scale;
  clip.crop = { left: across, right: across, top: down, bottom: down };
}

type Picture = Asset & Size & { kind: 'image' | 'video' };
const isPicture = (asset: Asset): asset is Picture => (asset.kind === 'image' || asset.kind === 'video') && !!asset.width && !!asset.height;

function putPicture(ctx: CommandContext, e: SceneElement, time: Time): Clip {
  const { seq } = ctx;
  const asset = ctx.asset(e.assetId!);
  if (!isPicture(asset)) throw new CommandError(`"${asset.name}" is not a picture or a video.`, `Choose another file for "${e.name}".`);
  const { clip } = ctx.clip(invoke(ctx, addClip, { assetId: asset.id, ...time, part: 'picture' }).clipId);
  frameIn(clip, asset, { width: (e.width ?? 0.6) * seq.width, height: (e.height ?? 0.6) * seq.height }, seq, e.fit);
  clip.radius = Math.min(540, e.radius ?? 0);
  motions(ctx, clip, { in: e.in === undefined ? { id: 'fade' } : e.in, out: e.out, loop: e.loop });
  return clip;
}

/** Puts one element on a track. */
function put(ctx: CommandContext, e: SceneElement, seconds: number, track: Track): void {
  const kinds = CONTENT.filter((key) => e[key] !== undefined);
  if (kinds.length !== 1) throw new CommandError(`"${e.name}" has ${kinds.length ? kinds.join(' and ') : 'nothing to show'}.`, `An element is exactly one of ${CONTENT.join(', ')}. Words on a shape are two elements, the shape first.`);
  const time = timeOf(ctx, e, seconds, track.id);
  const given = givenBy(ctx.project);
  const [kind] = kinds;
  const clip = kind === 'text' ? putWords(ctx, e, time, given)
    : kind === 'shape' ? putShape(ctx, e, time, given)
    : kind === 'mark' ? putMark(ctx, e, time, given)
    : kind === 'assetId' ? putPicture(ctx, e, time)
    : ctx.clip(invoke(ctx, addCard, { template: e.graphic!, ...time, fields: e.fields, y: 0, width: e.width === undefined ? undefined : Math.min(1, Math.max(0.1, e.width)), in: e.in, out: e.out, loop: e.loop }).clipId).clip;
  clip.name = e.name;
  clip.opacity = e.opacity;
  if (e.rotation) clip.transform.rotation = e.rotation;
  // Words hang on their pin however long they are. All else is placed by its middle.
  const placed = kind === 'text' || kind === 'mark' || (e.from && e.to);
  const box = placed ? null : roughBox(ctx.project, ctx.seq, { ...clip, transform: { ...clip.transform, rotation: 0 } });
  const [pinX, pinY] = PINS[e.pin];
  const off = { x: box ? ((0.5 - pinX) * box.width) / ctx.seq.width : 0, y: box ? ((0.5 - pinY) * box.height) / ctx.seq.height : 0 };
  if (!placed) Object.assign(clip.transform, { x: e.x + off.x, y: e.y + off.y });
  const start = ctx.seconds(clip.start);
  for (const { of, keys } of e.moves ?? []) {
    const more = of === 'x' || of === 'y' ? off[of] : 0;
    invoke(ctx, setKeyframes, { clipId: clip.id, path: PATHS[of], keys: keys.map((k) => ({ ...k, t: k.t - start, v: k.v + more })) });
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// The whole

function addPieces(ctx: CommandContext, scene: Sequence, elements: readonly SceneElement[], seconds: number): void {
  const said = ctx.notes.length;
  within(ctx, scene.id, () => {
    for (const e of elements) {
      const there = sceneParts(scene).get(e.name);
      if (there) there.track.clips = there.track.clips.filter((c) => c !== there.clip && c.id !== there.clip.id);
      const track = there?.track ?? ctx.newTrack('video', { role: 'overlay', name: e.name });
      if (!there) scene.tracks.push(track);
      put(ctx, e, seconds, scene.tracks.find((t) => t.id === track.id)!);
    }
  });
  // Which track a piece went on is nobody's business. What was wrong with a piece is.
  const about = ctx.notes.splice(said).filter((note) => !note.includes(' was occupied there'));
  for (const note of new Set(about)) ctx.note(note);
}

/** Builds a scene as a timeline of the project. */
export function layScene(ctx: CommandContext, { name, scene, frame: { width, height, fps }, seconds }: { name: string; scene: SceneOrigin; frame: Frame; seconds: number }, elements: readonly SceneElement[]): Sequence {
  const twice = elements.find((e, i) => elements.findIndex((o) => o.name === e.name) !== i);
  if (twice) throw new CommandError(`Two elements are called "${twice.name}".`, 'Every element needs a name of its own.');
  const made = makeSequence({ id: ctx.newId('seq'), name, width, height, fps, background: '#00000000', tracks: [], createdAt: ctx.now, scene });
  ctx.project.sequences[made.id] = made;
  addPieces(ctx, made, elements, seconds);
  return made;
}

/** Lays a scene over the film as one clip, above everything that is there. */
export function layOver(ctx: CommandContext, scene: Sequence, { start, duration, trackId }: { start: number; duration: number; trackId?: string | undefined }): Clip {
  const clip = makeClip('sequence', { id: ctx.clipId(), name: scene.name, sequenceId: scene.id, start, duration, origin: ctx.actor });
  motions(ctx, clip, { out: { id: 'fade', seconds: 0.25 } });
  const [from, length] = [start, duration].map((frames) => frames / exactFps(ctx.fps)) as [number, number];
  putClip(ctx, clip, { role: 'overlay', mode: 'place', track: ctx.track(trackId ?? pile(ctx, from, from + length)(from, length)) });
  return clip;
}

/**
 * The scene inside a clip, for changing it. When another clip shows the same part of it, that one stays as it is, and this one gets a copy.
 * The halves of a scene that was cut show different parts: they are still one scene and stay together.
 */
export function insideOf(ctx: CommandContext, clip: Clip): Sequence {
  const { sequences } = ctx.project;
  const nested = sequences[clip.sequenceId ?? ''];
  if (!nested) throw new CommandError(`${clip.id} is a ${clip.kind} clip, not a scene.`, 'Scenes are the clips of kind "sequence".');
  const span = (c: Clip) => [c.sourceIn, c.sourceIn + sourceSpan(c, ctx.fps)] as const;
  const same = (a: Clip, b: Clip) => span(a)[0] < span(b)[1] - 0.05 && span(a)[1] > span(b)[0] + 0.05;
  const showing = Object.values(sequences).map((s) => allClips(s).map((c) => c.clip).filter((c) => c.sequenceId === nested.id));
  if (!showing.flat().some((c) => c.id !== clip.id && same(c, clip))) return nested;
  const copy = copySequence(nested, ctx.newId, ctx.now);
  sequences[copy.id] = copy;
  const parts = [clip];
  const near = showing.find((clips) => clips.some((c) => c.id === clip.id))?.toSorted((a, b) => Math.abs(a.start - clip.start) - Math.abs(b.start - clip.start)) ?? [];
  for (const c of near) if (!parts.some((part) => same(part, c))) parts.push(c);
  for (const part of parts) part.sequenceId = copy.id;
  return copy;
}

/** Takes those of some scenes out of the project that nothing shows any more. */
export function dropScenes({ project: { sequences, activeSequenceId } }: CommandContext, ids: readonly (string | undefined)[]): void {
  const shown = new Set([activeSequenceId, ...Object.values(sequences).flatMap(allClips).map(({ clip }) => clip.sequenceId)]);
  for (const id of ids) if (id && sequences[id]?.scene && !shown.has(id)) delete sequences[id];
}

/** Another picture where one is, in the room that one took up. */
export function swapPicture(ctx: CommandContext, scene: Sequence, clip: Clip, asset: Asset): void {
  if (!isPicture(asset)) throw new CommandError(`"${asset.name}" is not a picture or a video.`, `Choose another file for "${clip.name}".`);
  const cut = Object.values(clip.crop).some((side) => side > 0);
  const { width, height } = roughBox(ctx.project, scene, { ...clip, transform: { ...clip.transform, rotation: 0 } })!;
  Object.assign(clip, { kind: asset.kind, assetId: asset.id, sourceIn: 0 });
  frameIn(clip, asset, { width: Math.abs(width), height: Math.abs(height) }, scene, cut ? 'cover' : 'contain');
}

/** New words for a piece, as large as its room allows. */
export function setWords({ text }: Clip, words: string, frame: Size): void {
  text!.text = words;
  text!.style.size = sizeInRoom(text!, frame);
}

/** What was laid out for another shape of frame, piece by piece. Places are fractions and stay; what has a size in pixels is fitted again. */
export function refitInside(scene: Sequence, now: Size): void {
  const was = { width: scene.width, height: scene.height };
  Object.assign(scene, now);
  for (const { clip } of allClips(scene)) {
    if (clip.text) clip.text.style.size = sizeInRoom(clip.text, scene);
    if (clip.card) clip.card = refitCard(clip.card, was, scene);
    refitMark(clip, was, scene);
  }
}

const result = (ctx: CommandContext, clip: Clip, scene: Sequence) => ({ ...ctx.describe(clip.id), sequenceId: scene.id, pieces: Object.fromEntries([...sceneParts(scene)].map(([name, { clip: c }]) => [name, c.id])) });

const elements = z.array(sceneElement).max(60).describe('The lowest first.');
const duration = z.number().min(0.5).max(60);

export const sceneCommands = [
  command({
    name: 'add_scene', title: 'Add scene', group: 'text',
    // The copilot has make_scene, which checks what was built and shows it.
    ai: false,
    description: 'Builds a small moving graphic from its elements, as a timeline of its own that lies on the film as one clip.',
    input: z.object({ name: z.string().trim().min(1).max(60).default('Scene'), at, duration: duration.default(5), elements: elements.min(1), trackId: z.string().optional() }),
    run(ctx, input) {
      const { width, height, fps } = ctx.seq;
      const scene = layScene(ctx, { name: input.name, scene: { id: 'own' }, frame: { width, height, fps }, seconds: input.duration }, input.elements);
      const clip = layOver(ctx, scene, { start: ctx.frames(input.at), duration: Math.max(1, ctx.frames(input.duration)), trackId: input.trackId });
      return result(ctx, clip, scene);
    },
  }),

  command({
    name: 'change_scene', title: 'Change scene', group: 'text', ai: false,
    description: 'Changes a scene: elements with a name it has already take the place of those, others come on top, and the rest stays as it is.',
    input: z.object({ clipId: z.string(), duration: duration.optional(), elements: elements.default([]), remove: z.array(z.string()).default([]) }),
    run(ctx, input) {
      const { clip, track, index } = ctx.clip(input.clipId);
      const scene = insideOf(ctx, clip);
      const names = [...sceneParts(scene).keys()];
      const unknown = input.remove.find((name) => !names.includes(name));
      if (unknown !== undefined) throw new CommandError(`Nothing in "${scene.name}" is called "${unknown}".`, `It has: ${names.join(', ')}.`);
      scene.tracks = scene.tracks.filter((t) => !t.clips.some((c) => input.remove.includes(c.name)));
      const before = sequenceDuration(scene);
      const seconds = input.duration ?? before / exactFps(scene.fps);
      if (input.duration !== undefined) {
        const end = ctx.frames(seconds);
        for (const { clip: piece } of allClips(scene)) {
          if (piece.start >= end && !input.elements.some((e) => e.name === piece.name)) throw new CommandError(`"${piece.name}" only comes after ${seconds} s.`, 'Give it again with an earlier "at", or put it into "remove".');
          if (clipEnd(piece) === before || clipEnd(piece) > end) piece.duration = Math.max(1, end - piece.start);
        }
        clip.duration = Math.max(1, end);
        // What comes next on its track stays there. The scene is laid over it.
        if (track.clips[index + 1] && clipEnd(clip) > track.clips[index + 1]!.start) {
          const [from, length] = [clip.start, clip.duration].map((frames) => ctx.seconds(frames)) as [number, number];
          track.clips.splice(index, 1);
          insertClip(ctx.track(pile(ctx, from, from + length)(from, length)), clip);
        }
      }
      addPieces(ctx, scene, input.elements, seconds);
      if (!allClips(scene).length) throw new CommandError('Nothing would be left of the scene.', 'Delete its clip with delete_clips instead.');
      return result(ctx, clip, scene);
    },
  }),
];
