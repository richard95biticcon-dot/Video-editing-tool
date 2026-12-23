/** What is written on a scene is judged like a title, by where it comes out in the film. And wherever words stand, no two of them may lie on each other. */
import { captionHeight, cardFields, cardGround, clearOf, clipEnd, groundUnder, hides, keepSafe, overlap, readyScene, sceneSeconds, sourceSpan, stickerOf, type Box, type Clip, type Sequence } from '@cutroom/core';
import { contrast, readableOn } from '../../brandkit/colors';
import type { Edit } from '../../state/project';
import { captionStyleOf, type Context, type Placed, type Rule } from '../context';
import type { Finding } from '../finding';
import { layersOf } from '../layers';
import { lasts, listed, quote } from '../say';
import { LEGIBLE, SMALL, TOO_CLOSE, allWritten, blankIn, canMove, isSmall, makeIt, move, needed, solid, type Written } from './titles';

interface Shown extends Placed {
  scene: Sequence;
  written: Written[];
}

function scenesOn(c: Context): Shown[] {
  const found = new Map<string, Shown>();
  for (const w of allWritten(c)) {
    const { scene, outer } = w.layer;
    if (!scene) continue;
    const shown = found.get(outer.clip.id) ?? { ...outer, scene, written: [] };
    shown.written.push(w);
    found.set(outer.clip.id, shown);
  }
  return [...found.values()];
}

/** One finding for a scene, however many of its pieces have the fault: the first is explained, the others are named. */
const also = (others: Written[]): string => (others.length ? ` The same goes for ${listed(others.map((w) => quote(w.text, 32)), 5)}.` : '');
const each = (rule: (c: Context, shown: Shown) => Finding | null): Rule => (c) => scenesOn(c).flatMap((shown) => rule(c, shown) ?? []);
const where = (c: Context, { clip }: Placed, { layer }: Written): Pick<Finding, 'at' | 'clipIds'> => ({ at: c.seconds(layer.start), clipIds: [clip.id] });

const unfilled = each((c, shown) => {
  const blank = shown.written.filter((w) => blankIn(w.text));
  if (!blank.length) return null;
  const some = blank.length > 1;
  return {
    id: `unfilled:${shown.clip.id}`, severity: 'problem', area: 'text', title: 'Text still has a blank in it', ...where(c, shown, blank[0]!),
    detail: `${quote(shown.scene.name)} still says ${listed(blank.map((w) => quote(blankIn(w.text)!)))}. Fill ${some ? 'them' : 'it'} in, or take ${some ? 'them' : 'it'} out.`,
  };
});

// ---------------------------------------------------------------------------------------------------------------------
// Place

/** Does not move on its way, so that one can say where it is. */
const rests = (...clips: Clip[]): boolean => !clips.some((clip) => Object.keys(clip.keyframes).some((path) => path.startsWith('transform.')));

type Spot = { w: Written; box: Box };
/** What rests on a scene, with its place. */
const resting = ({ clip, written }: Shown): Spot[] => written.flatMap((w) => (w.layer.box && rests(clip, w.clip) ? [{ w, box: w.layer.box }] : []));

/** From the middle of the frame, and how tall: as fractions of it. */
const upDown = (c: Context, { cy, height }: Pick<Box, 'cy' | 'height'>): { y: number; height: number } => ({ y: cy / c.seq.height - 0.5, height: height / c.seq.height });

/** Around all of them. */
function around(spots: Spot[]): Pick<Box, 'cy' | 'height'> {
  const top = Math.min(...spots.map(({ box }) => box.cy - box.height / 2));
  const bottom = Math.max(...spots.map(({ box }) => box.cy + box.height / 2));
  return { cy: (top + bottom) / 2, height: bottom - top };
}

const SIDES = ['left', 'right', 'top', 'bottom'] as const;

/** A ready one is laid out again when the captions or the buttons are somewhere else by now. All others are moved as a whole, if they fit anywhere. */
function mend(c: Context, { clip, track, scene }: Shown, by: number | undefined): Pick<Finding, 'fix'> {
  const { id, clear } = scene.scene!;
  const now = clearOf(c.project, c.seq, clip, scene);
  if (readyScene(id) && clear && SIDES.some((side) => clear[side] !== now[side])) return c.fix('Lay it out again', [{ name: 'fill_scene', input: { clipId: clip.id } }], [track]);
  return by === undefined || !canMove(clip) ? {} : c.fix(by < 0 ? 'Move it up' : 'Move it down', [move(clip, clip.transform.y + by)], [track]);
}

const underButtons = each((c, shown) => {
  if (!c.area || !(c.short || c.seq.placement)) return null;
  const spots = resting(shown);
  const away = (box: Pick<Box, 'cy' | 'height'>) => {
    const { y, height } = upDown(c, box);
    return keepSafe(y, height, c.area) - y;
  };
  const off = spots.map((spot) => ({ ...spot, by: away(spot.box) })).filter(({ by }) => Math.abs(by) > 0.012).sort((a, b) => Math.abs(b.by) - Math.abs(a.by));
  const [worst, ...others] = off;
  if (!worst) return null;
  const all = around(spots);
  const fits = all.height / c.seq.height <= 1 - c.area.top - c.area.bottom;
  const up = worst.by < 0;
  return {
    id: `under-buttons:${shown.clip.id}`, severity: 'problem', area: 'text', title: 'Text sits under the app\'s own buttons', ...where(c, shown, worst.w),
    detail: `${quote(worst.w.text)} on ${quote(shown.scene.name)} is too ${up ? 'low' : 'high'}. ${listed(c.apps)} ${c.apps.length > 1 ? 'draw' : 'draws'} ${up ? 'the caption and buttons' : 'a menu'} there.${also(others.filter(({ by }) => by < 0 === up).map(({ w }) => w))}`,
    ...mend(c, shown, fits ? away(all) : undefined),
  };
});

const offFrame = each((c, shown) => {
  const { width, height } = c.seq;
  // A line that runs across the picture is meant to be longer than it.
  const [first, ...others] = resting(shown).filter(({ w, box }) => (w.clip.text?.width ?? 0) <= 1 && (Math.abs(box.cx / width - 0.5) + box.width / width / 2 > 0.53 || Math.abs(box.cy / height - 0.5) + box.height / height / 2 > 0.51)).map(({ w }) => w);
  if (!first) return null;
  return {
    id: `off-frame:${shown.clip.id}`, severity: 'problem', area: 'text', title: 'Text runs off the frame', ...where(c, shown, first),
    detail: `Part of ${quote(first.text)} on ${quote(shown.scene.name)} is outside the picture. Make it smaller, shorten it or move it in.${also(others)}`,
  };
});

const onCaptions = each((c, shown) => {
  const captions = c.shown.filter(({ clip }) => clip.caption && clip.start < clipEnd(shown.clip) && clipEnd(clip) > shown.clip.start);
  const spots = resting(shown);
  const hits = spots.flatMap(({ w, box }) => {
    const caption = captions.find((there) => {
      const style = captionStyleOf(there);
      const { y, height } = upDown(c, box);
      return there.clip.start < w.layer.end && clipEnd(there.clip) > w.layer.start && Math.abs(style.y - y) < (captionHeight(style, c.seq) + height) / 2 - 0.012;
    });
    return caption ? [{ w, caption }] : [];
  });
  const [first, ...others] = hits;
  if (!first) return null;
  const { w, caption } = first;
  const style = captionStyleOf(caption);
  const { y, height } = upDown(c, around(spots));
  const distance = (captionHeight(style, c.seq) + height) / 2 + 0.015;
  const free = [style.y - distance, style.y + distance].find((to) => Math.abs(keepSafe(to, height, c.area) - to) < 0.005 && Math.abs(to) + height / 2 <= 0.5);
  return {
    id: `on-captions:${shown.clip.id}`, severity: 'problem', area: 'text', title: 'Text and captions overlap', at: c.seconds(Math.max(w.layer.start, caption.clip.start)), clipIds: [shown.clip.id],
    detail: `${quote(w.text)} on ${quote(shown.scene.name)} is in the same place as the captions, so neither can be read.${also(others.map((hit) => hit.w))}`,
    ...mend(c, shown, free === undefined ? undefined : free - y),
  };
});

// ---------------------------------------------------------------------------------------------------------------------
// Time, size and colour

/** A scene that was trimmed is gone before the last of it was read. One that is cut in two goes on in its other half. */
const tooShort = each((c, shown) => {
  const { clip, track, scene, written } = shown;
  const base = { id: `too-short:${clip.id}`, severity: 'problem' as const, area: 'text' as const, title: 'Text is gone before it can be read' };
  const reached = clip.sourceIn + sourceSpan(clip, c.seq.fps);
  const needs = sceneSeconds(c.project, c.seq, clip) ?? 0;
  const goesOn = track.clips.some((other) => other.sequenceId === clip.sequenceId && Math.abs(other.start - clipEnd(clip)) <= 1);
  if (reached < needs * 0.75 && !goesOn) {
    const next = track.clips.find((other) => other.start >= clipEnd(clip));
    const lacks = (needs - reached) / (clip.speed || 1);
    return {
      ...base, at: c.seconds(clip.start), clipIds: [clip.id],
      detail: `Until all of ${quote(scene.name)} has come and been read, it takes ${lasts(needs)}. It is gone after ${lasts(reached)}.`,
      ...(!next || c.seconds(next.start - clipEnd(clip)) >= lacks ? c.fix('Show it longer', [{ name: 'trim_clip', input: { clipId: clip.id, endBy: Math.round(lacks * 100) / 100 } }], [track]) : {}),
    };
  }
  if (readyScene(scene.scene!.id) || goesOn) return null;
  const [hasty, ...others] = written.filter(({ words, layer }) => words > 1 && c.seconds(layer.end - layer.start) < needed(words));
  return hasty ? { ...base, ...where(c, shown, hasty), detail: `${quote(hasty.text)} on ${quote(scene.name)} has ${hasty.words} words and stays for ${lasts(c.seconds(hasty.layer.end - hasty.layer.start))}. It needs about ${lasts(hasty.needs.good)}.${also(others)}` } : null;
});

const tooSmall = each((c, shown) => {
  const [least, ...others] = shown.written.filter(isSmall).sort((a, b) => a.size - b.size);
  return least ? {
    id: `too-small:${shown.clip.id}`, severity: least.size < SMALL.problem ? 'problem' : 'tip', area: 'text', title: 'Text is too small for a phone', ...where(c, shown, least),
    detail: `${quote(least.text)} on ${quote(shown.scene.name)} would be hard to read on a phone. ${least.clip.text?.room ? 'Fewer words come out larger.' : 'Make it larger.'}${also(others)}`,
  } : null;
});

/** Edits of what lies on the timeline inside. */
const inside = (c: Context, scene: Sequence, edits: Edit[]): Edit[] => [{ name: 'activate_sequence', input: { sequenceId: scene.id } }, ...edits, { name: 'activate_sequence', input: { sequenceId: c.seq.id } }];

const contrasts = each((c, shown) => {
  const { scene, track } = shown;
  const pale = shown.written.flatMap((w) => {
    const { clip, layer } = w;
    const boxed = !!clip.text && clip.text.style.box.mode !== 'none' && solid(clip.text.style.box.color);
    const ground = clip.card ? cardGround(clip.card) : boxed ? clip.text!.style.box.color : groundUnder(c.project, scene, clip, layer.track);
    if (!ground || !solid(ground) || clip.text?.style.fillTo || contrast(clip.card ? cardFields(clip.card).text('ink') : clip.text!.style.fill, ground) >= LEGIBLE) return [];
    return [{ w, color: readableOn(ground) }];
  });
  const [first, ...others] = pale;
  if (!first) return null;
  const edits = pale.map(({ w: { clip }, color }): Edit => (clip.card ? { name: 'set_card', input: { clipIds: [clip.id], fields: { ink: color } } } : { name: 'set_text', input: { clipIds: [clip.id], style: { fill: color } } }));
  return {
    ...TOO_CLOSE, id: `contrast:${shown.clip.id}`, ...where(c, shown, first.w), detail: `The colour of ${quote(first.w.text)} on ${quote(scene.name)} is too close to what is behind it.${also(others.map(({ w }) => w))}`,
    ...c.fix(others.length ? 'Change their colours' : makeIt(first.color), inside(c, scene, edits), [track, ...pale.map(({ w }) => w.layer.track)]),
  };
});

// ---------------------------------------------------------------------------------------------------------------------
// Words on words

/** One text may take over from another while that one fades out. */
const HANDOVER = 0.4;
/** How much of the smaller one may be covered. The words on a graphic do not fill it. */
const TOUCHING = { text: 0.15, card: 0.35 };

const onEachOther: Rule = (c) => {
  const layers = layersOf(c);
  // A sticker is made to be stuck onto things, and a large quotation mark is nothing to read.
  const written = allWritten(c, layers).filter(({ clip, words, layer }) => words > 0 && layer.box && !stickerOf(clip.card?.template) && rests(clip, layer.outer.clip));
  const collide = (lower: Written, upper: Written): boolean => {
    const [from, to] = [Math.max(lower.layer.start, upper.layer.start), Math.min(lower.layer.end, upper.layer.end)];
    const [under, over] = [lower.layer.box!, upper.layer.box!];
    if (lower.text === upper.text || c.seconds(to - from) <= HANDOVER || overlap(under, over) <= TOUCHING[lower.clip.card || upper.clip.card ? 'card' : 'text']) return false;
    // Under a full card nobody sees that something is still there.
    return !layers.slice(layers.indexOf(lower.layer) + 1, layers.indexOf(upper.layer) + 1).some(({ clip, box, start, end }) =>
      box && start <= from && end >= to && hides(clip, c.project.assets) && box.width * box.height >= under.width * under.height && overlap(box, under) > 0.9);
  };
  const pairs = written.flatMap((upper, i) => {
    const lower = written.slice(0, i).find((w) => collide(w, upper));
    return lower ? [{ lower, upper }] : [];
  });
  return [...new Set(pairs.map(({ upper }) => upper.layer.outer.clip.id))].map((id): Finding => {
    const [first, ...others] = pairs.filter(({ upper }) => upper.layer.outer.clip.id === id);
    const { lower, upper } = first!;
    const { scene } = upper.layer;
    const more = others.length ? ` The same goes for ${listed(others.map((pair) => `${quote(pair.lower.text, 32)} with ${quote(pair.upper.text, 32)}`), 4)}.` : '';
    return {
      id: `on-words:${id}`, severity: 'problem', area: 'text', title: 'Two texts lie on each other', at: c.seconds(Math.max(lower.layer.start, upper.layer.start)), clipIds: [...new Set([id, ...[first!, ...others].map((pair) => pair.lower.layer.outer.clip.id)])],
      detail: `${quote(lower.text)} and ${quote(upper.text)}${scene && scene === lower.layer.scene ? ` on ${quote(scene.name)}` : ''} are in the same place at the same time. Move one of them, or let one go before the other comes.${more}`,
    };
  });
};

export const sceneRules: Rule[] = [unfilled, underButtons, offFrame, onCaptions, tooShort, tooSmall, contrasts, onEachOther];
/** For the timeline of a scene when it is open: its own words lie there like titles. */
export const insideRules: Rule[] = [onEachOther];
