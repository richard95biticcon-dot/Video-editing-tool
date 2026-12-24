/** Putting ready scenes on the film and filling them in. How each of them is laid out is in ../readyScenes.ts. */
import { z } from 'zod';
import { changeCard, givenBy } from '../cards';
import type { Size } from '../layout';
import { basisOf, clearOf, lookOf, sceneParts, planScene, readyScene, READY_SCENES, samplesOf, sceneSeconds, textsInside, textsOn, type Basis, type ReadyScene, type SceneLook } from '../readyScenes';
import { allClips, findClip, removeClip } from '../timeline';
import type { Asset, Clip, Sequence } from '../types';
import { sameShape } from '../versions';
import { command, CommandError, type CommandContext } from './define';
import { onScenes } from './graphics';
import { insideOf, layOver, layScene, refitInside, sceneElement, setWords, swapPicture } from './scenes';
import { at, hex } from './schemas';
import { copySequence } from './structure';

function lay(ctx: CommandContext, ready: ReadyScene, frame: Pick<Sequence, 'width' | 'height' | 'fps'>, basis: Basis): { scene: Sequence; seconds: number } {
  if (!Object.values(basis.words).some((words) => words.trim())) throw new CommandError(`Nothing would be left to read on "${ready.name}".`, 'Fill in at least one of its texts.');
  const { seconds, runs = seconds, elements } = planScene(ready, frame, basis);
  const { look, clear, first } = basis;
  return { seconds, scene: layScene(ctx, { name: ready.name, scene: { id: ready.id, look, clear, ...(first ? { first } : {}) }, frame, seconds: runs }, elements.map((e) => sceneElement.parse(e))) };
}

const plainData = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Takes over what is different in `next`, except what somebody has changed by hand since it was laid out as `was`. */
function takeOver(mine: unknown, was: unknown, next: unknown): unknown {
  if (!plainData(mine) || !plainData(was) || !plainData(next)) return same(mine, was) ? next : mine;
  const keys = [...new Set([...Object.keys(mine), ...Object.keys(next)])];
  return Object.fromEntries(keys.map((key) => [key, takeOver(mine[key], was[key], next[key])]).filter(([, value]) => value !== undefined));
}

type Change = Partial<Pick<Basis, 'words' | 'pictures'>> & { look?: Partial<SceneLook> };

/** Lays a ready scene out again: for other words, another picture, other colours, or another shape of the frame. */
function again(ctx: CommandContext, ready: ReadyScene, seq: Sequence, clip: Clip, scene: Sequence, frame: Size, change: Change): void {
  const old = basisOf(ctx.project, seq, clip, ready, scene);
  const basis: Basis = {
    look: { ...old.look, ...change.look }, clear: clearOf(ctx.project, seq, clip, frame), words: { ...old.words, ...change.words }, pictures: { ...old.pictures, ...change.pictures },
    // Its halves show one scene when it was cut.
    first: [clip, ...allClips(seq).map((c) => c.clip)].some((c) => c.sequenceId === scene.id && c.start === 0),
  };
  const [was, fresh] = [lay(ctx, ready, scene, old).scene, lay(ctx, ready, { ...frame, fps: scene.fps }, basis).scene];
  const [mine, before, after] = [sceneParts(scene), sceneParts(was), sceneParts(fresh)];
  const tracks = fresh.tracks.flatMap((track) => {
    const { name } = track.clips[0]!;
    const own = mine.get(name);
    if (!own) return before.has(name) ? [] : [track];
    const first = before.get(name);
    return [{ ...own.track, clips: own.track.clips.map((c) => (c.id === own.clip.id && first ? (takeOver(c, first.clip, after.get(name)!.clip) as Clip) : c)) }];
  });
  // What somebody added stays on top of it.
  const added = scene.tracks.filter((t) => t.clips.some((c) => !before.has(c.name) && !after.has(c.name)));
  delete ctx.project.sequences[was.id];
  delete ctx.project.sequences[fresh.id];
  Object.assign(scene, frame, { tracks: [...tracks, ...added], scene: fresh.scene });
}

/** A scene in a frame that has another shape now, or that was copied into one. */
export function refitScene(ctx: CommandContext, seq: Sequence, clip: Clip, was: Size): void {
  const nested = ctx.project.sequences[clip.sequenceId ?? ''];
  if (!nested?.scene || !sameShape(nested, was) || sameShape(nested, seq)) return;
  const scene = insideOf(ctx, clip);
  const ready = readyScene(scene.scene!.id);
  const frame = { width: seq.width, height: seq.height };
  if (ready) again(ctx, ready, seq, clip, scene, frame, {});
  else refitInside(scene, frame);
}

/** The scenes on clips that come from a timeline of another shape. What they were copied from stays as it is, so that it can be pasted once more. */
export function bringScenes(ctx: CommandContext, seq: Sequence, clips: readonly Clip[], was: Size): void {
  if (sameShape(was, seq)) return;
  const { sequences } = ctx.project;
  const own = new Map<string, Sequence>();
  for (const clip of clips) {
    const scene = sequences[clip.sequenceId ?? ''];
    if (!scene?.scene) continue;
    const copy = own.get(scene.id) ?? copySequence(scene, ctx.newId, ctx.now);
    own.set(scene.id, copy);
    sequences[copy.id] ??= copy;
    clip.sequenceId = copy.id;
    refitScene(ctx, seq, clip, was);
  }
}

/** New texts by their keys. A ready scene is laid out again for its own; what somebody added to it only gets its words. An empty text goes. */
function writeTexts(ctx: CommandContext, clip: Clip, scene: Sequence, given: ReadonlyMap<string, string>, more?: Omit<Change, 'words'>): void {
  const ready = readyScene(scene.scene?.id);
  const blanks = new Set(ready?.blanks.map((b) => b.name));
  for (const { key, pieceId, field } of textsInside(ctx.project, clip)) {
    const text = given.get(key);
    if (text === undefined || blanks.has(key)) continue;
    const { clip: piece, track } = findClip(scene, pieceId)!;
    if (field) changeCard(piece, (card) => ({ ...card, fields: { ...card.fields, [field]: text } }));
    else if (text.trim()) setWords(piece, text, scene);
    else {
      removeClip(track, pieceId);
      if (!track.clips.length) scene.tracks = scene.tracks.filter((t) => t.id !== track.id);
    }
  }
  const words = Object.fromEntries([...given].filter(([key]) => blanks.has(key)));
  if (ready && (more || Object.keys(words).length)) again(ctx, ready, ctx.seq, clip, scene, { width: scene.width, height: scene.height }, { ...more, words });
}

/**
 * Puts everything that is written on a scene through `write`, text by text with its key. What comes back empty is taken off.
 * False when nothing to read would be left: then it stays as it is.
 */
export function rewriteScene(ctx: CommandContext, clip: Clip, write: (text: string, key: string) => string): boolean {
  const texts = textsOn(ctx.project, clip).map((t) => ({ ...t, next: write(t.text, t.key) }));
  const changed = texts.filter(({ text, next }) => next !== text);
  if (!changed.length) return true;
  // A quotation mark alone says nothing.
  if (!texts.some(({ next }) => /[\p{L}\p{N}]/u.test(next))) return false;
  writeTexts(ctx, clip, insideOf(ctx, clip), new Map(changed.map(({ key, next }) => [key, next])));
  return true;
}
onScenes.rewrite = rewriteScene;

/** Another picture in place of one on a scene. A ready one is laid out again around it. */
export function swapOnScene(ctx: CommandContext, clip: Clip, scene: Sequence, piece: Clip, asset: Asset): void {
  if (readyScene(scene.scene?.id)?.pictures.some((p) => p.name === piece.name)) writeTexts(ctx, clip, scene, new Map(), { pictures: { [piece.name]: asset } });
  else swapPicture(ctx, scene, piece, asset);
}

/** What was given has to be there. */
function known(given: object, there: readonly string[], what: string, scene: string): void {
  const wrong = Object.keys(given).find((name) => !there.includes(name));
  if (wrong !== undefined) throw new CommandError(`"${scene}" has no ${what} called "${wrong}".`, there.length ? `It has: ${there.join(', ')}.` : `There is no ${what} on it.`);
}

const listed = READY_SCENES.map((s) => `${s.id}: ${s.about} Texts: ${s.blanks.map((b) => b.name).join(', ')}.${s.pictures.length ? ` Pictures: ${s.pictures.map((p) => p.name).join(', ')}.` : ''}`).join('\n');
const texts = z.record(z.string(), z.string().max(400));
const media = z.record(z.string(), z.string());

export const readySceneCommands = [
  command({
    name: 'add_ready_scene', title: 'Add scene', group: 'text',
    description: `Adds a small moving graphic in the colours and fonts of the brand that only has to be filled in: a name tag, a quote, a comparison, a price ladder. Prefer it to building one yourself when it fits what is wanted. It lies on the film as one clip, clear of the captions and of the buttons the apps draw. Texts you leave out keep a sample; those in [square brackets] are blanks that must be filled in, and an empty text is left out. Never invent a quote, a name, a price or a fact. Change its words and colours later with fill_scene.\n${listed}`,
    input: z.object({
      scene: z.enum(READY_SCENES.map((s) => s.id) as [string, ...string[]]),
      at,
      duration: z.number().min(0.5).max(60).optional().describe('Seconds. Left out: until all of it has come and been read.'),
      words: texts.default({}).describe('Texts by their names. *Asterisks* colour some of the words.'),
      pictures: media.default({}).describe('Media ids by the names of the pictures.'),
      trackId: z.string().optional(),
    }),
    run(ctx, input) {
      const ready = readyScene(input.scene)!;
      known(input.words, ready.blanks.map((b) => b.name), 'text', ready.name);
      known(input.pictures, ready.pictures.map((p) => p.name), 'picture', ready.name);
      const without = ready.pictures.find(({ name }) => !input.pictures[name]);
      if (without) throw new CommandError(`"${ready.name}" needs a picture: ${without.name}.`, `Give the id of a picture from the library in "pictures". ${without.hint}`);
      const { seq, project } = ctx;
      const start = ctx.frames(input.at);
      const given = givenBy(project);
      const { scene, seconds } = lay(ctx, ready, seq, {
        look: lookOf(given), clear: clearOf(project, seq, { start, duration: ctx.frames(input.duration ?? 4) }), first: start === 0, words: { ...samplesOf(ready, given), ...input.words },
        pictures: Object.fromEntries(Object.entries(input.pictures).map(([name, id]) => [name, ctx.asset(id)])),
      });
      const clip = layOver(ctx, scene, { start, duration: Math.max(1, ctx.frames(input.duration ?? seconds)), trackId: input.trackId });
      return { ...ctx.describe(clip.id), sequenceId: scene.id, needs: seconds };
    },
  }),

  command({
    name: 'fill_scene', title: 'Fill in the scene', group: 'text',
    description: 'Changes what stands on a small moving graphic made with add_ready_scene or make_scene, or on the titles in any nested sequence: texts and pictures by the names of their pieces, and on a ready one its colours and fonts. Longer words are set smaller so that they fit their room. An empty text leaves that piece of a ready one out. With nothing but the clipId, a ready one is laid out again clear of the captions that are there now. What was changed on it by hand stays.',
    input: z.object({
      clipId: z.string(),
      words: texts.default({}), pictures: media.default({}),
      look: z.object({ accent: hex, dark: hex, light: hex, heading: z.string(), body: z.string() }).partial().default({}).describe('Colours: dark and light are the grounds and what is written on them. heading and body are fonts.'),
    }),
    run(ctx, { clipId, words, pictures, look }) {
      const { seq, project } = ctx;
      const { clip } = ctx.clip(clipId);
      const scene = insideOf(ctx, clip);
      const ready = readyScene(scene.scene?.id);
      const media = Object.fromEntries(Object.entries(pictures).map(([name, id]) => [name, ctx.asset(id)]));
      const having = textsInside(project, clip).filter((t) => !t.field).map((t) => t.key);
      known(words, [...new Set([...(ready?.blanks.map((b) => b.name) ?? []), ...having])], 'text', ready?.name ?? scene.name);
      known(pictures, ready ? ready.pictures.map((p) => p.name) : [...sceneParts(scene)].filter(([, { clip: piece }]) => piece.assetId).map(([name]) => name), 'picture', ready?.name ?? scene.name);
      const given = new Map(Object.entries(words));
      if (ready) {
        for (const font of ['heading', 'body'] as const) if (look[font]) look[font] = ctx.font(look[font]);
        writeTexts(ctx, clip, scene, given, { pictures: media, look });
      } else {
        if (Object.keys(look).length) throw new CommandError(`The colours of "${scene.name}" are set piece by piece.`, 'Only ready scenes have them in one place. Change the pieces inside it.');
        for (const [name, text] of given) if (!text.trim()) throw new CommandError(`"${name}" cannot be empty.`, 'Take that piece out of the scene instead.');
        writeTexts(ctx, clip, scene, given);
        for (const [name, asset] of Object.entries(media)) swapPicture(ctx, scene, sceneParts(scene).get(name)!.clip, asset);
      }
      return { clipId, sequenceId: scene.id, needs: sceneSeconds(project, seq, clip) };
    },
  }),
];
