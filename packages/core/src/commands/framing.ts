/** Keeps people in the picture: whoever speaks, and both of two who talk to each other. */
import { z } from 'zod';
import { defaultTransform } from '../defaults';
import { clipSource, facesKnown } from '../faces';
import { scenesOf, type Scene } from '../floor';
import { bothParts, cameraScreenOf, eachTheirHalf, partOf, showPiece, sideFilled } from '../pieces';
import { goWithIt, wayOfWhatMoves } from '../moving';
import { coverOverflow, reframe } from '../reframe';
import { freeCaptions, seatCaptions } from '../captionSeat';
import { pieceFor, sharers, whatMatters } from '../splitScreen';
import { framesToSeconds } from '../time';
import { clipEnd, splitClip, withPartners, type ClipLocation } from '../timeline';
import { timelineWords, type TimelineWord } from '../transcripts';
import type { Asset, Clip, Sequence, Track } from '../types';
import { firstAbove } from '../util';
import { whoIsIn, type Who } from '../who';
import { command, CommandError, type CommandContext } from './define';
import { dropOver, inTwoParts } from './pieces';
import { holdHeadlines } from './seam';

/** Seconds that a change of picture comes early or late, to fall where it is noticed least. */
const WAIT = 0.5;
/** Seconds. A rest between two words from which on a cut fits into it, and the most that it comes before the word. */
const REST = 0.06;
const AHEAD = 0.1;
/** Seconds. Titles that stay no longer than this are read with one person on screen: two leave no free place for words. */
const TITLE = 6;

/** Clips of one recording on one track, in order, so that what is decided for one fits the next. */
interface Row {
  track: Track;
  asset: Asset;
  clips: Clip[];
}

/** The place closest to a frame, out of places in order. */
function closestTo(places: readonly number[], frame: number): number | undefined {
  const i = firstAbove(places, frame);
  const [before, after] = [places[i - 1], places[i]];
  return before === undefined || (after !== undefined && after - frame < frame - before) ? after : before;
}

/** The frames right before words that come after a rest. */
const restsBetween = (ctx: CommandContext, words: readonly TimelineWord[]): number[] => words.flatMap(({ start }, i) => {
  const rest = i ? start - words[i - 1]!.end : 0;
  return rest >= REST ? [ctx.frames(start - Math.min(AHEAD, rest / 2))] : [];
});

/** Whose voices are heard at a frame. Undefined when the words do not say who speaks. */
function voicesAt(ctx: CommandContext, words: readonly TimelineWord[]): ((frame: number) => string[]) | undefined {
  if (!words.some((w) => w.speaker)) return undefined;
  const starts = words.map((w) => w.start);
  return (frame) => {
    const at = ctx.seconds(frame);
    // People interrupt each other, so more than the last word can still be heard.
    const near = words.slice(Math.max(0, firstAbove(starts, at + AHEAD) - 4), firstAbove(starts, at + AHEAD));
    return [...new Set(near.flatMap((w) => (w.end > at - AHEAD ? (w.speaker ?? []) : [])))];
  };
}

/** Moves a change to a cut that is there anyway, or into a rest. */
function calmly(ctx: CommandContext, clips: readonly Clip[], rests: readonly number[]): (frame: number) => number {
  const cuts = clips.flatMap((c) => [c.start, clipEnd(c)]);
  const wait = ctx.frames(WAIT);
  return (frame) => [cuts, rests].map((places) => closestTo(places, frame)).find((place) => place !== undefined && Math.abs(place - frame) <= wait) ?? frame;
}

/** Whether short titles stand on the picture at a frame. */
function titlesAt(ctx: CommandContext): (frame: number) => boolean {
  const titles = ctx.seq.tracks.flatMap((t) => (t.hidden ? [] : t.clips.filter((c) => c.text && c.enabled && c.duration <= ctx.frames(TITLE))));
  return (frame) => titles.some((c) => frame >= c.start && frame < clipEnd(c));
}

/** Cuts a clip together with what is linked to it. Gives the part on the right. */
function cutAt(ctx: CommandContext, clip: Clip, frame: number): Clip {
  const linked = clip.linkId ? withPartners(ctx.seq, [clip.id], false) : new Set([clip.id]);
  let right = clip;
  for (const track of ctx.editableTracks()) {
    for (const one of track.clips.filter((c) => linked.has(c.id))) {
      const made = splitClip(track, one, frame, ctx.fps, ctx.clipId);
      if (one === clip && made) right = made;
    }
  }
  return right;
}

/** Whether two people fit into the frame together, heads and a little room around them, without showing less of the picture than there is. */
function fitTogether({ seen }: Scene, room: { x: number; y: number }): boolean {
  const pairs = seen.filter(({ faces }) => faces.length === 2);
  return pairs.length > 0 && pairs.every(({ faces }) => {
    const reach = (axis: 'x' | 'y', size: 'w' | 'h') => Math.max(...faces.map((f) => f[axis] + f[size] * 0.8)) - Math.min(...faces.map((f) => f[axis] - f[size] * 0.8));
    return reach('x', 'w') <= 1 / room.x && reach('y', 'h') <= 1 / room.y;
  });
}

/** Shows all of a clip's picture again, by itself. */
function inOnePart(ctx: CommandContext, base: ClipLocation, over: ClipLocation | null): void {
  if (over) dropOver(ctx, base, over);
  const { flipX, flipY } = base.clip.transform;
  Object.assign(base.clip, { crop: { left: 0, right: 0, top: 0, bottom: 0 }, transform: { ...defaultTransform(), flipX, flipY } });
}

/** Moves the picture of a clip with whoever its scenes show, or with what moves where nobody is seen. False when neither is there, and it shows its middle. */
export function follow(clip: Clip, asset: Asset, seq: Sequence, scenes: readonly Scene[], zoom: number): boolean {
  const keys = reframe(clip, asset, seq, scenes, zoom);
  clip.fit = 'cover';
  clip.transform.scale = zoom;
  for (const axis of ['x', 'y'] as const) {
    delete clip.keyframes[`transform.${axis}`];
    clip.transform[axis] = keys[axis][0]!.v;
    if (keys[axis].length > 1) clip.keyframes[`transform.${axis}`] = keys[axis];
  }
  if (scenes.some((s) => s.seen.some(({ frame, faces }) => faces.length && frame >= clip.start && frame < clipEnd(clip)))) return true;
  const way = wayOfWhatMoves(clip, asset, seq, zoom);
  if (way) goWithIt(clip, way);
  return way !== null;
}

/** Where a camera that is left running has somebody all the time, for a moment at which nobody has looked: whoever speaks most, or the only one it shows. */
function usually({ angles: [angle, another] }: Who, clip: Clip, words: readonly TimelineWord[], fps: number): Scene[] {
  const people = angle && !another ? angle.people : [];
  const [start, end] = [framesToSeconds(clip.start, fps), framesToSeconds(clipEnd(clip), fps)];
  const said = (name: string | null) => words.reduce((sum, w) => (name && w.speaker === name && w.start < end && w.end > start ? sum + w.end - w.start : sum), 0);
  const [first, second] = people.map((face) => ({ face, said: said(face.name) })).sort((a, b) => b.said - a.said);
  if (!first || (second && first.said <= second.said)) return [];
  const { x, y, w, h } = first.face;
  return [{ start: clip.start, end: clipEnd(clip), people: 1, seen: [{ frame: clip.start, faces: [{ x, y, w, h }] }] }];
}

/** Whether only a part of its picture is in sight, so that it matters which. */
function showsPart({ fit, crop, transform }: Clip, asset: Asset, seq: Sequence): boolean {
  const { x, y } = coverOverflow(asset, seq, transform.scale);
  return fit === 'cover' ? Math.max(x, y) > 1.02 : crop.left + crop.right + crop.top + crop.bottom > 0.02;
}

/**
 * Frames shots that show another camera now, where people are somewhere else in the picture: whoever speaks, as near as before. `full` are those that fill
 * the frame. Gives the shots that show their middle, because nobody has looked for people there yet.
 */
export function frameOthers(ctx: CommandContext, clips: readonly Clip[], full: ReadonlySet<string>): Clip[] {
  const { seq } = ctx;
  const words = timelineWords(ctx.project, seq, ctx.transcripts);
  const [rests, heard] = [restsBetween(ctx, words), voicesAt(ctx, words)];
  const casts = new Map<string, Who>();
  return clips.filter((clip) => {
    const asset = ctx.asset(clip.assetId!);
    const known = facesKnown(asset, [clipSource(clip, ctx.fps)]);
    if (!full.has(clip.id)) return !known && showsPart(clip, asset, seq);
    const who = casts.get(asset.id) ?? whoIsIn(ctx.project, asset.id, ctx.transcripts);
    casts.set(asset.id, who);
    const scenes = known ? scenesOf([clip], asset, ctx.fps, { names: who.names, calm: calmly(ctx, [clip], rests), ...(heard ? { heard } : {}) }) : [];
    const seen = scenes.some((s) => s.seen.some(({ faces }) => faces.length));
    return !follow(clip, asset, seq, seen ? scenes : usually(who, clip, words, ctx.fps), clip.transform.scale) && !known && showsPart(clip, asset, seq);
  });
}

export const framingCommands = [
  command({
    name: 'auto_reframe', title: 'Auto reframe', group: 'clip',
    description: 'Keeps people in shot when footage is wider or taller than the frame, by moving the picture with their faces, which it looks for when that was not done yet. With several people in one shot it shows whoever speaks and cuts to the next one in a pause. Where no face is seen it goes with what moves, such as a tram or somebody seen from behind.',
    input: z.object({
      clipIds: z.array(z.string()).optional().describe('Omit for every video clip on the sequence.'),
      subject: z.number().int().min(0).max(5).default(0).describe('0 = whoever speaks, or the most prominent face. 1 = always the next most prominent, and so on.'),
      zoom: z.number().min(1).max(3).default(1),
      both: z.union([z.boolean(), z.literal('always')]).optional().describe('For two people in one shot. true: while they talk at once or take quick turns both are shown, one above the other (beside each other in a wide frame), and whoever speaks the rest of the time; clips are cut there. "always": both in every shot that shows two, and whoever is filmed alone fills the frame. false: never more than one. Omit to leave alone what shows two people now.'),
    }),
    run(ctx, { clipIds, subject, zoom, both }) {
      const { seq } = ctx;
      const found = clipIds?.map((id) => ctx.clip(id)) ?? ctx.editableTracks().flatMap((track) => track.clips.flatMap((clip, index) => (clip.kind === 'video' && !clip.front ? [{ clip, track, index }] : [])));
      // The two halves of a moment that shows two people count as one.
      const pairs = new Map(found.map((at) => bothParts(seq, at)).map((pair) => [pair.base.clip.id, pair]));
      const missing = new Set<string>();
      const unseen: string[] = [];
      const rows = new Map<string, Row>();
      const apart: { base: ClipLocation; over: ClipLocation | null }[] = [];
      let [stayed, inPart] = [0, 0];
      for (const { base, over } of pairs.values()) {
        const { clip, track } = base;
        const asset = clip.kind === 'video' && clip.assetId ? ctx.project.assets[clip.assetId] : undefined;
        if (!asset) continue;
        const sharing = sharers(ctx.project, seq, clip).length > 0;
        const parts = over !== null || sharing || sideFilled(clip, asset, seq) !== null;
        // A screen with its camera was laid out on purpose, and so were two people, unless it is said what becomes of them.
        if (!clipIds && parts && (both === undefined || cameraScreenOf(seq, base, asset))) {
          stayed++;
          continue;
        }
        const shown = clipSource(clip, ctx.fps);
        if (!facesKnown(asset, [shown])) {
          missing.add(`${asset.id} (${asset.name})`);
          unseen.push(`${ctx.actor === 'ai' ? `${clip.id}, ` : ''}${shown.start.toFixed(1)}-${shown.end.toFixed(1)} s of "${asset.name}"`);
          continue;
        }
        if (sharing) {
          const [part, size] = [partOf(clip, asset, seq), { width: asset.width!, height: asset.height! }];
          showPiece(clip, size, seq, { piece: pieceFor(size, seq, part, whatMatters(ctx.project, seq, clip, size, part, zoom)), part });
          inPart++;
          continue;
        }
        if (parts) apart.push({ base, over });
        const key = `${track.id} ${asset.id}`;
        rows.set(key, rows.get(key) ?? { track, asset, clips: [] }).get(key)!.clips.push(clip);
      }
      if (!rows.size && !inPart) {
        if (missing.size) throw new CommandError(`No face data for ${[...missing].join(', ')}.`, ctx.actor === 'ai' ? 'Run the analyze_media tool on it first, or frame it by hand with set_clip x and y.' : 'Let it be looked through for faces first, or drag the picture where you want it.');
        throw new CommandError(stayed ? 'Every video here shows two pictures at once, which was left as it is.' : 'There are no video clips to reframe.', stayed ? 'Pass clipIds, or both: true or false, to decide it again.' : '');
      }

      const always = both === 'always';
      const again = both !== undefined || apart.length > 0;
      const headlines = holdHeadlines(ctx.project, seq);
      if (again) freeCaptions(ctx.project, seq);
      for (const { base, over } of apart) inOnePart(ctx, base, over);
      const words = timelineWords(ctx.project, seq, ctx.transcripts);
      const [rests, heard, alone] = [restsBetween(ctx, words), voicesAt(ctx, words), titlesAt(ctx)];
      let [reframed, together] = [inPart, 0];
      const middle: Clip[] = [];
      for (const { track, asset, clips } of rows.values()) {
        clips.sort((a, b) => a.start - b.start);
        const [room, plain] = [coverOverflow(asset, seq, zoom), coverOverflow(asset, seq)];
        const loose = room.x > 1.02 || room.y > 1.02;
        const { names } = whoIsIn(ctx.project, asset.id, ctx.transcripts);
        const scenes = scenesOf(clips, asset, ctx.fps, { both: always ? both : both === true && loose, only: subject, calm: calmly(ctx, clips, rests), names, ...(always ? {} : { alone }), ...(heard ? { heard } : {}) });
        const twos = scenes.filter((s) => s.people === 2);
        for (const edge of twos.flatMap((s) => [s.start, s.end])) {
          const at = clips.findIndex((c) => edge > c.start && edge < clipEnd(c));
          if (at >= 0) clips.splice(at + 1, 0, cutAt(ctx, clips[at]!, edge));
        }
        for (const clip of clips) {
          const scene = twos.find((s) => clip.start >= s.start && clip.start < s.end);
          const halves = scene && (always || !fitTogether(scene, plain)) ? eachTheirHalf(scene.seen.map((s) => s.faces), asset, seq) : null;
          if (halves) inTwoParts(ctx, { clip, track }, asset, halves);
          else if (!follow(clip, asset, seq, scenes, scene ? 1 : zoom) && loose) middle.push(clip);
        }
        reframed += clips.length;
        together += twos.length;
      }
      headlines.settle();
      seatCaptions(ctx.project, seq);
      if (middle.length) {
        const one = middle.length === 1;
        const which = ctx.actor === 'ai' ? `${middle.slice(0, 12).map((c) => c.id).join(', ')}${middle.length > 12 ? ` and ${middle.length - 12} more` : ''}` : one ? `"${middle[0]!.name}"` : `${middle.length} shots`;
        ctx.note(`${which} ${one ? 'shows its middle, because no face is seen in it' : 'show their middle, because no face is seen in them'} and nothing stands out by moving. ${ctx.actor === 'ai' ? 'Look at them, and choose the part with set_clip x and y.' : `Select ${one ? 'it' : 'one'} and drag the picture to choose another part.`}`);
      }
      if (unseen.length) ctx.note(`Not framed, because nobody has looked for faces there yet: ${unseen.slice(0, 8).join('; ')}${unseen.length > 8 ? `, and ${unseen.length - 8} more` : ''}.${ctx.actor === 'ai' ? ' analyze_media with "people" looks for them.' : ''}`);
      return { reframed, ...(both ? { together } : {}), ...(stayed ? { leftAsTheyAre: stayed } : {}) };
    },
  }),
];
