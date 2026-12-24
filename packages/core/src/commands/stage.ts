/** Puts product shots and closing cards in order: each thing where it can be seen, on a colour it can be read on. */
import { produce } from 'immer';
import { z } from 'zod';
import { givenBy } from '../cards';
import { coveredBy, COVERS_MORE } from '../clearPlace';
import { contrast, sameTone } from '../contrast';
import { behindWords, groundFor, inkFor, logoVersions, ownGround, showsOn, standsOutOn, type Ink } from '../legible';
import { arrangedShots, logoBy, needs, shotParts, seatedShots, seatsFor, shotAt, sizeChosen, sizeMeant, type Seat, type Shot } from '../stage';
import { SEEN } from '../standing';
import { mergeStyle } from '../textStyles';
import { clipEnd, findClip } from '../timeline';
import type { Asset, Clip, Project, Sequence, TextStyle, Tones, Track } from '../types';
import { command, CommandContext, CommandError, editableBy } from './define';
import { at, clipIds } from './schemas';

/** How much of the outline of a logo and of a product has to be told from what they stand on. A product is large, and has a shadow. */
const CLEAR = { logo: 0.8, product: 0.5 };
/** A button that is hard to tell from the card does not look like one. */
const BUTTON = 1.7;

const assetOf = (project: Project, clip: Clip | null): Asset | undefined => (clip ? project.assets[clip.assetId ?? ''] : undefined);

/** How well a logo can be told from a colour. One that was saved on a plain colour stands in a box on any other. */
const seenOn = ({ tones }: Asset, color: string): number => (!tones ? 1 : tones.ground ? (sameTone(tones.ground, color) ? 1 : 0.4) : showsOn(tones, color));

/** The version of the brand's logo for a card of this colour. The one that is there stays as long as it can be seen, and so does the logo of somebody else. */
function signOn(project: Project, logo: Asset, color: string): Asset {
  if (seenOn(logo, color) >= CLEAR.logo) return logo;
  const versions = logoVersions(project);
  return (versions.includes(logo) && versions.find((v) => seenOn(v, color) >= CLEAR.logo)) || logo;
}

/** A colour for the card on which the logo and the product can both be seen: the one it has, if that will do, else one of the brand's own. */
export function groundUnderAll(project: Project, logo: Asset | undefined, product: Asset | undefined, now: string): string {
  const { light, dark, accent } = givenBy(project);
  const own = product && !product.hasAlpha ? product.tones?.ground : undefined;
  const fits = (color: string) => {
    const at = { logo: logo ? seenOn(signOn(project, logo, color), color) : 1, product: product?.hasAlpha && product.tones ? standsOutOn(product.tones, color) : 1 };
    return { color, good: at.logo >= CLEAR.logo && at.product >= CLEAR.product, share: Math.min(at.logo / CLEAR.logo, at.product / CLEAR.product) };
  };
  const all = [...(own ? [own] : []), now, ...(logo?.tones?.ground ? [logo.tones.ground] : []), dark, light, accent, '#101010', '#ffffff'].map((c) => fits(c.slice(0, 7)));
  return (all.find((c) => c.good) ?? all.toSorted((a, b) => b.share - a.share)[0]!).color;
}

const FRAMED = { radius: 36, shadow: { enabled: true, color: '#00000059', blur: 50, x: 0, y: 22 } };
/** How soft the border of a photo is where it goes on: enough for the grain of a picture, and too little to lose the light on its wall. */
const BORDER = 24;

/** The ground of a photo goes on to the edge of the frame, so that the product stands in one room with the words. On another colour than its own it is a picture on a card. */
export function dressPhoto(photo: Clip, { tones }: Pick<Asset, 'tones'>, color: string): void {
  const stands = !!tones?.subject && sameTone(tones.ground, color);
  photo.radius = stands ? 0 : FRAMED.radius;
  photo.shadow = { ...FRAMED.shadow, enabled: !stands };
  photo.backdrop = stands ? { type: 'edges', color, blur: BORDER, dim: 0 } : { ...photo.backdrop, type: 'none' };
  photo.mask.shape = 'none';
}

export const solidName = (color: string): string => `Colour ${color}`;

/** Another colour for a card. It is called by its colour, unless somebody gave it a name. */
export function paintCard(card: Clip, color: string): void {
  if (/^Colour #[\da-f]{6,8}$/i.test(card.name)) card.name = solidName(color);
  card.fill = color;
}

/** After somebody chose another colour for a card. A photo on it would go on hiding that colour with its own ground. One that somebody dressed in another way stays so. */
export function redressOn(project: Project, seq: Sequence, card: Clip): void {
  const { ground, product } = shotAt(project, seq, card.start) ?? {};
  const asset = assetOf(project, product ?? null);
  if (ground?.id !== card.id || !product || !asset || asset.hasAlpha) return;
  if (product.backdrop.type === 'edges' || (product.radius === FRAMED.radius && product.shadow.enabled)) dressPhoto(product, asset, card.fill ?? '#000000');
}

const near = (a: string, b: string): boolean => [1, 3, 5].reduce((sum, i) => sum + Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)), 0) <= 90;
/** Paints a whole picture in one colour. */
const inOneColor = (clip: Clip) => clip.effects.find((e) => e.type === 'duotone' && e.params.dark === e.params.light);

/** Over a film nobody knows what comes. A logo of one colour is set in light, as brands do it on photos, and any other brings its own surroundings. */
function logoOnFilm(ctx: CommandContext, clip: Clip, tones: Tones): void {
  const given = givenBy(ctx.project);
  const [first] = tones.rim ?? [];
  if (!first) return;
  const light = contrast(given.light, '#000000') >= 14 ? given.light : '#ffffff';
  const plain = tones.rim!.reduce((sum, { color, share }) => sum + (near(color, first.color) ? share : 0), 0) >= 0.85;
  const bright = contrast(first.color, '#000000') >= 10;
  if (plain && !bright && !inOneColor(clip)) clip.effects.push({ id: ctx.newId('fx'), type: 'duotone', enabled: true, params: { dark: light, light } });
  clip.shadow = plain ? { enabled: true, color: '#000000b3', blur: 34, x: 0, y: 4 } : { enabled: true, color: `${groundFor({ rim: tones.rim! }, given.dark, ctx.project)}cc`, blur: 40, x: 0, y: 0 };
}

/** On a card it has its own colours again. */
function logoOnCard(clip: Clip): void {
  const painted = inOneColor(clip);
  if (!painted) return;
  clip.effects = clip.effects.filter((e) => e !== painted);
  clip.shadow.enabled = false;
}

/** Whether anybody would notice these letters: the second colour is only for words between asterisks. */
const makesDifference = ({ text }: Clip, ink: Ink | null): boolean => !!ink && (ink.fill !== text!.style.fill || !!ink.stroke || !!ink.box || text!.text.includes('*'));

/** Changes the look of words. What stands on nothing it could be read on gets an outline. Says whether that can be seen. */
export function applyInk(clip: Clip, ink: Ink | null): boolean {
  const seen = makesDifference(clip, ink);
  if (ink) clip.text!.style = mergeStyle(clip.text!.style, ink);
  return seen;
}

/** The titles of the open timeline that can be read where they stand. */
export function readableTitles({ project, seq }: CommandContext): Set<string> {
  const given = givenBy(project);
  return new Set(seq.tracks.flatMap((track) => track.clips.filter((c) => c.text && !makesDifference(c, inkFor(c.text.style, behindWords(project, seq, c, track), given))).map((c) => c.id)));
}

/** Colours first, because the words on a card go by it, then the places. */
export function arrange(ctx: CommandContext, shot: Shot, seq = ctx.seq): void {
  paint(ctx, shot);
  seat(ctx.project, seq, shot);
}

/** A movement that somebody gave it stays. It ends in the new place, and the largest it gets is what there is room for. */
function bringAlong({ keyframes }: Clip, { x, y, scale }: Seat): void {
  for (const [keys, to] of [[keyframes['transform.x'], x], [keyframes['transform.y'], y]] as const) {
    const by = to - (keys?.at(-1)?.v ?? to);
    for (const key of keys ?? []) key.v += by;
  }
  const grows = keyframes['transform.scale'] ?? [];
  const largest = Math.max(0, ...grows.map((k) => k.v));
  if (scale !== undefined && largest) for (const key of grows) key.v *= scale / largest;
}

/** Every thing to its place. It remembers that place, so that one can tell later whether somebody has moved it. */
export function seat(project: Project, seq: Sequence, shot: Shot): void {
  for (const place of seatsFor(project, seq, shot)) {
    const { clipId, x, y, scale, width, size } = place;
    const { clip } = findClip(seq, clipId)!;
    const given = sizeChosen(clip) ? clip.seat!.size : undefined;
    const full = clip.text && given === undefined ? sizeMeant(clip) : 0;
    const larger = clipId === shot.logo?.id ? logoBy(clip) : 1;
    bringAlong(clip, place);
    Object.assign(clip.transform, { x, y, ...(scale === undefined ? {} : { scale }) });
    if (clip.text && width !== undefined) clip.text.width = width;
    if (clip.text && size !== undefined) clip.text.style.size = size;
    if (clip.card && width !== undefined) clip.card.width = width;
    clip.seat = { x, y, scale: clip.transform.scale / larger, ...(clip.text ? { width: clip.text.width, size: given ?? clip.text.style.size, ...(full > clip.text.style.size ? { full } : {}) } : clip.card ? { width: clip.card.width } : {}) };
  }
}

/**
 * For changes that fit a timeline into another frame than it `was` made for: call it before, and what comes back after. Says which clips it takes care
 * of. A shot in which somebody has moved something is only arranged again when things lie on each other then that did not before, or for one of the clips
 * that `settle` is given.
 */
export function holdSeats(project: Project, seq: Sequence, was: Pick<Sequence, 'width' | 'height'> = seq): { held: ReadonlySet<string>; settle: (anew?: ReadonlySet<string>) => void } {
  const shots = arrangedShots(project, seq);
  const covered = (shot: Shot, frame: Sequence) => Math.max(0, ...shotParts(shot).map((c) => coveredBy(project, frame, c, SEEN).share));
  const [mine, moved] = [shots.filter((s) => s.asPut), shots.filter((s) => !s.asPut)];
  const before = moved.map(({ shot }) => ({ at: shot.ground.start, on: covered(shot, { ...seq, width: was.width, height: was.height }) }));
  return {
    held: new Set(mine.flatMap(({ shot }) => shotParts(shot)).map((c) => c.id)),
    settle: (anew) => {
      const again = (at: number, worse: (shot: Shot) => boolean = () => true) => { const shot = shotAt(project, seq, at); if (shot && worse(shot)) seat(project, seq, shot); };
      for (const { shot } of mine) again(shot.ground.start);
      for (const { at, on } of before) again(at, (shot) => shotParts(shot).some((c) => anew?.has(c.id)) || covered(shot, seq) > on + COVERS_MORE);
    },
  };
}

/** After things on a card were hidden or made larger or smaller as somebody had them: the others make room, where nobody has moved anything. */
export function makeWay(project: Project, seq: Sequence, clipIds: ReadonlySet<string>): void {
  const clips = seq.tracks.flatMap((t) => (t.kind === 'video' ? t.clips.filter((c) => c.seat && clipIds.has(c.id)) : []));
  for (const shot of clips.length ? seatedShots(project, seq) : []) {
    if (clips.some((c) => c.start < clipEnd(shot.ground) && clipEnd(c) > shot.ground.start)) seat(project, seq, shot);
  }
}

const picturesOf = ({ product, logo }: Shot): string => `${product?.assetId} ${logo?.assetId}`;

/** For a copy that gets other words and pictures than its original: call it before, and what comes back after. Shots that were arranged are arranged for those. */
export function watchSeats(ctx: CommandContext, seq: Sequence): () => void {
  const { project } = ctx;
  const before = new Map(seatedShots(project, seq).map((shot) => [shot.ground.id, { needs: needs(project, seq, shot), pictures: picturesOf(shot) }]));
  return () => {
    for (const shot of before.size ? seatedShots(project, seq) : []) {
      const then = before.get(shot.ground.id);
      if (!then || then.needs === needs(project, seq, shot)) continue;
      // A table that gives the card its colour has the last word about it.
      if (then.pictures === picturesOf(shot) || shot.ground.column) seat(project, seq, shot);
      else arrange(ctx, shot, seq);
    }
  };
}

/**
 * Arranges shots again whose words, pictures, frame or captions an edit has changed. What somebody has placed by hand stays there, and so does all of
 * a shot of which one part lies on a track that nobody may change.
 */
export function keepSeated(before: Project, after: Project, means: Pick<CommandContext, 'actor' | 'newId' | 'now'>): Project {
  const canEdit = editableBy(means.actor);
  const due = Object.values(after.sequences).flatMap((seq) => {
    const old = before.sequences[seq.id];
    if (!old || old === seq || !seq.tracks.some((t) => t.clips.some((c) => c.seat))) return [];
    return seatedShots(after, seq).flatMap((shot) => {
      const ground = findClip(old, shot.ground.id)?.clip;
      const then = ground && shotAt(before, old, ground.start);
      const open = (clip: Clip): boolean => canEdit(findClip(seq, clip.id)!.track);
      if (!then || !shotParts(shot).every(open) || needs(before, old, then) === needs(after, seq, shot)) return [];
      return [{ id: seq.id, at: shot.ground.start, repaint: open(shot.ground) && picturesOf(then) !== picturesOf(shot) }];
    });
  });
  if (!due.length) return after;
  return produce(after, (draft) => {
    const project = draft as Project;
    const ctx = new CommandContext(project, means.actor, means.newId, means.now, {});
    for (const { id, at, repaint } of due) {
      const seq = project.sequences[id]!;
      const shot = shotAt(project, seq, at);
      if (!shot) continue;
      if (repaint) arrange(ctx, shot, seq);
      else seat(project, seq, shot);
    }
  });
}

function paint(ctx: CommandContext, shot: Shot): void {
  const { project } = ctx;
  const given = givenBy(project);
  const [product, logo] = [assetOf(project, shot.product), assetOf(project, shot.logo)];
  if (shot.ground.kind === 'solid') {
    const color = groundUnderAll(project, logo, product, shot.ground.fill ?? '#111111');
    paintCard(shot.ground, color);
    if (shot.product && product && !product.hasAlpha) dressPhoto(shot.product, product, color);
    if (shot.logo) {
      const sign = logo && signOn(project, logo, color);
      if (sign && sign !== logo) Object.assign(shot.logo, { assetId: sign.id, name: sign.name });
      logoOnCard(shot.logo);
    }
    const button = shot.button?.text?.style;
    if (button && contrast(button.box.color, color) < BUTTON) button.box.color = [given.accent, given.light, given.dark, '#ffffff', '#101010'].find((c) => contrast(c, color) >= BUTTON)!;
  } else if (shot.logo && logo?.tones) logoOnFilm(ctx, shot.logo, logo.tones);
}

/** Letters for all titles that nobody could read where they are. Says which were changed. */
export function inkTitles(ctx: CommandContext, wanted?: ReadonlySet<string>): string[] {
  const given = givenBy(ctx.project);
  const changed: string[] = [];
  for (const track of ctx.seq.tracks) {
    if (track.kind !== 'video' || track.hidden || !ctx.canEdit(track)) continue;
    for (const clip of track.clips) {
      if (!clip.text || !clip.enabled || clip.note || (wanted && !wanted.has(clip.id))) continue;
      if (applyInk(clip, inkFor(clip.text.style, behindWords(ctx.project, ctx.seq, clip, track), given))) changed.push(clip.id);
    }
  }
  return changed;
}

/** An outline for captions that are lost on what is behind some of them. One look for all, because one video has one. */
export function inkCaptions(ctx: CommandContext, track: Track | undefined): boolean {
  const style = track?.captionStyle;
  if (!style || ownGround(style)) return false;
  const lost = track.clips.some((clip) => {
    const { colors, calm } = behindWords(ctx.project, ctx.seq, clip, track);
    return calm && colors.some((c) => contrast(style.fill, c) < 2.4);
  });
  if (lost) style.stroke = { color: contrast(style.fill, '#000000') > contrast(style.fill, '#ffffff') ? '#000000' : '#ffffff', width: Math.round(style.size * 0.09) };
  return lost;
}

export const captionsTrack = (seq: Sequence): Track | undefined => seq.tracks.find((t) => t.captionStyle && t.clips.some((c) => c.caption));

/** Every stretch of the timeline with one thing at the bottom. */
export function shotsOf(ctx: CommandContext): Shot[] {
  const main = ctx.seq.tracks.find((t) => t.kind === 'video' && t.role === 'main') ?? ctx.seq.tracks.find((t) => t.kind === 'video');
  return (main?.clips ?? []).flatMap((c) => shotAt(ctx.project, ctx.seq, c.start) ?? []);
}

const readableStyle = (style: TextStyle): string => (ownGround(style) ? 'an outline or a label' : 'another colour');

export const stageCommands = [
  command({
    name: 'arrange_shot', title: 'Arrange shot', group: 'clip',
    description: 'Puts a product shot or a closing card in order: the product as large as possible, the logo above it, words and button where they can be read, nothing on top of anything else, under the captions or under the buttons that the apps draw. On a colour card it also picks a background and letters that can be told apart. Over a film it only places logo, titles and button. Leave "at" out to do it for every colour card of the timeline.',
    input: z.object({ at: at.optional().describe('A moment of the shot.') }),
    run(ctx, input) {
      const all = input.at === undefined;
      const shots = all ? shotsOf(ctx).filter((s) => s.ground.kind === 'solid') : [shotAt(ctx.project, ctx.seq, ctx.frames(input.at!))].filter((s) => s !== null);
      const wanted = shots.filter((s) => s.product || s.logo || s.button || s.lines.length);
      if (!wanted.length) throw new CommandError(all ? 'There is no product shot or closing card with something on it.' : 'There is nothing to arrange at this moment.', 'It works on a logo, titles, a button and the picture of a product that lie on a colour card, a photo or a film.');
      for (const { ground, product, logo, button, lines } of wanted) for (const c of [ground, product, logo, button, ...lines]) if (c) ctx.assertEditable(ctx.clip(c.id).track);
      const partsNow = () => JSON.stringify(wanted.map((s) => shotParts(s).map((c) => [c.transform, c.keyframes, c.text?.style, c.text?.width, c.card?.width])), (_, v: unknown) => (typeof v === 'number' ? Math.round(v * 1000) : v));
      const [before, sizes] = [partsNow(), wanted.map(({ logo }) => logo?.transform.scale ?? 0)];
      for (const shot of wanted) arrange(ctx, shot);
      inkTitles(ctx, new Set(wanted.flatMap((s) => [...s.lines, ...(s.button ? [s.button] : [])].map((c) => c.id))));
      if (partsNow() === before) ctx.note(wanted.length === 1 ? 'Everything on this card is in its place already.' : 'Everything on these cards is in its place already.');
      const logos = wanted.flatMap(({ logo }, i) => (logo && logo.transform.scale < sizes[i]! * 0.98 ? [logo] : []));
      if (logos.length) ctx.note(`The logo is ${Math.round(logos[0]!.transform.scale * 100)}% now, so that there is room for everything else on the card.`);
      return { arranged: wanted.length, from: ctx.seconds(wanted[0]!.ground.start), to: ctx.seconds(clipEnd(wanted.at(-1)!.ground)) };
    },
  }),

  command({
    name: 'make_readable', title: 'Make text readable', group: 'text',
    description: 'Mends titles and captions that are hard to read, with too little contrast to the background: another colour on a calm picture, an outline or a label on a busy one or a film. Leave clipIds out for all of them. Text that can be read already stays as it is.',
    input: z.object({ clipIds: clipIds.optional() }),
    run(ctx, input) {
      const wanted = input.clipIds && new Set(input.clipIds);
      for (const id of input.clipIds ?? []) {
        const { clip, track } = ctx.clip(id);
        if (!clip.text && !clip.caption) throw new CommandError(`${id} is a ${clip.kind} clip, not text.`);
        ctx.assertEditable(track);
      }
      const changed = inkTitles(ctx, wanted);
      const track = captionsTrack(ctx.seq);
      const captions = track && ctx.canEdit(track) && (!wanted || track.clips.some((c) => wanted.has(c.id))) ? inkCaptions(ctx, track) : false;
      const [first] = changed;
      if (!changed.length && !captions) ctx.note(wanted ? 'It can be read already.' : 'All of it can be read already.');
      else ctx.note([changed.length === 1 ? `The title got ${readableStyle(ctx.clip(first!).clip.text!.style)}.` : changed.length ? `${changed.length} titles can be read better now.` : '', captions ? 'The captions got an outline.' : ''].filter(Boolean).join(' '));
      return { changed, captions };
    },
  }),
];
