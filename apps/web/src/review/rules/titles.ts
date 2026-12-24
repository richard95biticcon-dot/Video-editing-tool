/** Can the text on screen be read, everywhere it will run? */
import {
  TITLE_PRESETS, behindWords, captionBand, cardFields, cardGround, cardSeconds, cardTexts, clipEnd, contrast, fieldsInUse, groundUnder, keepSafe, mostOf, overlap, ownGround, readableOn, sameTone, sourceSpan,
  standing,
  type Box, type CardField, type Clip, type Track,
} from '@cutroom/core';
import type { Edit } from '../../state/project';
import { arrangeCard, atEdge, cardOf, drawnThere, hidesFace, putRight } from '../clear';
import { captionStyleOf, during, type Context, type Placed, type Rule } from '../context';
import type { Finding } from '../finding';
import { boxOf, layersOf, type Layer } from '../layers';
import { lasts, plain, quote } from '../say';
import { isMissingShot } from './media';
import { isDrawn, visible } from './picture';

interface Title {
  clip: Clip;
  track: Track;
  text: string;
  words: number;
  /** Reference pixels, with the clip's own scale. */
  size: number;
  /** Seconds to read it: in a hurry, and at ease. */
  needs: { least: number; good: number };
}

export const needed = (words: number): number => 0.3 + 0.22 * words;
const comfortable = (words: number): number => Math.round((0.6 + 0.3 * words) * 10) / 10;

/** Of the smaller of two things, this much may lie on the other one before it shows. */
const TOUCHING = 0.08;

/** The words on most graphics are about this large. */
const CARD_LETTERS = 44;

/** What is written on a title or a graphic. Nothing for everything else. */
function titleOf({ clip, track }: Placed): Title[] {
  const says = clip.card ? cardTexts(clip.card).map((text) => text.replace(/^>\s*/gm, '')).join(' · ') : clip.text?.text;
  if (!says) return [];
  const text = plain(says);
  const words = text.split(' ').filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  // A graphic knows how long it takes to play out, and that is always enough.
  const good = clip.card ? cardSeconds(clip.card) : comfortable(words);
  return [{ clip, track, text, words, size: (clip.text?.style.size ?? CARD_LETTERS) * clip.transform.scale, needs: { least: Math.min(needed(words), good), good } }];
}

/** Titles and graphics with words on them. */
const titles = (c: Context): Title[] => c.shown.flatMap((p) => (isMissingShot(p) ? [] : titleOf(p)));

/** Something written, on the timeline itself or on a scene, with the place it comes out at. */
export interface Written extends Title {
  layer: Layer;
}

export const allWritten = (c: Context, layers = layersOf(c)): Written[] => layers.flatMap((layer) => (isMissingShot(layer) ? [] : titleOf(layer).map((title) => ({ ...title, size: title.size * layer.scale, layer }))));

/** Around its middle, as fractions of the frame. */
const upDown = (c: Context, { cy, height }: Box): { y: number; height: number } => ({ y: cy / c.seq.height - 0.5, height: height / c.seq.height });

const underButtons: Rule = (c) => {
  if (!c.area) return [];
  return titles(c).flatMap(({ clip, track, text }): Finding[] => {
    const box = boxOf(c, clip);
    if (!box) return [];
    const { y, height } = upDown(c, box);
    const safe = keepSafe(y, height, c.area);
    if (Math.abs(safe - y) <= 0.012) return [];
    return [{
      ...atEdge(c), id: `under-buttons:${clip.id}`, area: 'text', at: c.seconds(clip.start), clipIds: [clip.id],
      detail: `${quote(text)} is too ${safe < y ? 'low' : 'high'}. ${drawnThere(c, safe < y)}`, ...putRight(c, { clip, track }),
    }];
  });
};

const offFrame: Rule = (c) => titles(c).flatMap(({ clip, track, text }): Finding[] => {
  const box = boxOf(c, clip);
  if (!box) return [];
  const [x, y] = [box.cx / c.seq.width - 0.5, box.cy / c.seq.height - 0.5];
  const [width, height] = [box.width / c.seq.width, box.height / c.seq.height];
  // Widths are a guess, so only what is clearly outside counts. A line that runs across the picture is meant to be longer than it.
  if ((clip.text?.width ?? 0) > 1 || (Math.abs(x) + width / 2 <= 0.56 && Math.abs(y) + height / 2 <= 0.52)) return [];
  const card = cardOf(c, clip);
  return [{
    id: `off-frame:${clip.id}`, severity: 'problem', area: 'text', title: 'Text runs off the frame', at: c.seconds(clip.start), clipIds: [clip.id], detail: `Part of ${quote(text)} is outside the picture. Make it smaller, shorten it or move it in.`,
    ...(card ? arrangeCard(c, card) : {}),
  }];
});

/** Titles that lie on the captions: neither can be read. */
const onCaptions: Rule = (c) => {
  const captions = c.shown.filter(({ clip }) => clip.caption);
  return titles(c).flatMap(({ clip, track, text }): Finding[] => {
    const box = boxOf(c, clip);
    const hit = box && during(captions, clip.start, clipEnd(clip)).find((caption) => overlap(box, captionBand(captionStyleOf(caption), c.seq)) > TOUCHING);
    if (!hit) return [];
    return [{
      id: `on-captions:${clip.id}`, severity: 'problem', area: 'text', title: 'Text and captions overlap', at: c.seconds(Math.max(clip.start, hit.clip.start)), clipIds: [clip.id],
      detail: `${quote(text)} is in the same place as the captions, so neither can be read.`, ...putRight(c, { clip, track }),
    }];
  });
};

/** Words, name labels and graphics that hide the eyes or the mouth of somebody. What stands behind a person does not. */
const onFaces: Rule = (c) => titles(c).flatMap(({ clip, track, text }): Finding[] => {
  if (clip.behind) return [];
  const hides = hidesFace(c, clip);
  return hides ? [{
    id: `on-face:${clip.id}`, severity: hides === 'much' ? 'problem' : 'tip', area: 'text', title: 'Text lies on a face', at: c.seconds(clip.start), clipIds: [clip.id],
    detail: `${quote(text)} hides ${hides === 'much' ? 'the eyes or the mouth of somebody' : 'a part of a face'}. People look there first.`, ...putRight(c, { clip, track }),
  }] : [];
});

// ---------------------------------------------------------------------------------------------------------------------
// Time and size

/** The same words in clips that follow each other read as one, for example when only the picture changes. */
function onScreenFor(c: Context, title: Title, all: Title[]): { first: Clip; last: Clip } {
  let [first, last] = [title.clip, title.clip];
  for (let more = true; more; ) {
    const before = all.find((t) => t.text === title.text && clipEnd(t.clip) === first.start);
    const after = all.find((t) => t.text === title.text && t.clip.start === clipEnd(last));
    if (before) first = before.clip;
    if (after) last = after.clip;
    more = Boolean(before ?? after);
  }
  return { first, last };
}

const tooShort: Rule = (c) => {
  const all = titles(c);
  return all.flatMap((title): Finding[] => {
    const { clip, track, text, words, size, needs } = title;
    const { first, last } = onScreenFor(c, title, all);
    const length = c.seconds(clipEnd(last) - first.start);
    if (first !== clip || words < 2 || length >= needs.least) return [];
    const next = track.clips.find((other) => other.start >= clipEnd(last) && other !== last);
    const until = Math.min(c.seconds(first.start) + needs.good, c.seconds(next?.start ?? c.end), c.seconds(c.end));
    return [{
      id: `too-short:${clip.id}`, severity: size < 32 ? 'tip' : 'problem', area: 'text', title: 'Text is gone before it can be read', at: c.seconds(first.start), clipIds: [clip.id],
      detail: `${quote(text)} has ${words} words and stays for ${lasts(length)}. It needs about ${lasts(needs.good)}.`,
      ...(until - c.seconds(first.start) >= needs.least ? c.fix('Show it longer', [{ name: 'trim_clip', input: { clipId: last.id, end: until } }], [track]) : {}),
    }];
  });
};

/** Messages, suggestions and prices that would only come once their graphic is gone. */
const cutOff: Rule = (c) => c.shown.flatMap(({ clip, track }): Finding[] => {
  if (!clip.card) return [];
  const card = cardFields(clip.card);
  const natural = cardSeconds(clip.card);
  const reached = clip.sourceIn + sourceSpan(clip, c.seq.fps);
  const comes = (field: CardField): number => (field.type === 'text' && card.text(field.key) ? (field.appears?.(card) ?? 0) : 0);
  // A clock that starts at an hour is not meant to reach zero, and what a split graphic lacks may come in its other half.
  const last = fieldsInUse(clip.card).filter((field) => comes(field) > reached && comes(field) <= natural).sort((a, b) => comes(b) - comes(a))[0];
  if (!last || track.clips.some((other) => other.start === clipEnd(clip) && other.card?.template === clip.card!.template && Math.abs(other.sourceIn - reached) < 0.1)) return [];
  const next = track.clips.find((other) => other.start >= clipEnd(clip));
  const lacks = (natural - reached) / (clip.speed || 1);
  const room = next ? c.seconds(next.start - clipEnd(clip)) : Infinity;
  return [{
    id: `cut-off:${clip.id}`, severity: 'problem', area: 'text', title: 'A graphic ends before all of it was shown', at: c.seconds(clip.start), clipIds: [clip.id],
    detail: `"${last.name}" on ${quote(clip.name)} is complete after ${lasts(comes(last))}, and the graphic is gone after ${lasts(reached)}.`,
    ...(room >= lacks ? c.fix('Show it longer', [{ name: 'trim_clip', input: { clipId: clip.id, endBy: lacks } }], [track]) : {}),
  }];
});

/** Reference pixels. Legal lines may be small, but still have to be readable. */
export const SMALL = { problem: 24, tip: 32 };
export const isSmall = ({ words, size }: Pick<Title, 'words' | 'size'>): boolean => size < SMALL.tip && !(words > 5 && size >= SMALL.problem);

const tooSmall: Rule = (c) => titles(c).flatMap((title): Finding[] => {
  const { clip, track, text, words, size } = title;
  if (!isSmall(title)) return [];
  const larger: Edit = clip.card
    ? { name: 'set_clip', input: { clipIds: [clip.id], scale: 0.75 } }
    : { name: 'set_text', input: { clipIds: [clip.id], style: { size: Math.ceil((words > 5 ? 26 : 40) / clip.transform.scale) } } };
  return [{
    id: `too-small:${clip.id}`, severity: size < SMALL.problem ? 'problem' : 'tip', area: 'text', title: 'Text is too small for a phone', at: c.seconds(clip.start), clipIds: [clip.id],
    detail: `${quote(text)} would be hard to read on a phone.`,
    ...c.fix('Make it larger', [larger], [track]),
  }];
});

// ---------------------------------------------------------------------------------------------------------------------
// Colour and wording

/** Large type needs at least this much contrast by the accessibility guidelines. */
export const LEGIBLE = 3;
/** A soft shadow around the letters helps, but does not work wonders. */
const SHADED = 1.8;
/** Words cannot be read any more when this much of what is behind them has nearly their colour. */
const LOST = 0.25;
/** Eight digits carry an alpha channel. A box that is mostly see-through does not count as a background. */
export const solid = (hex: string): boolean => hex.length < 9 || parseInt(hex.slice(7), 16) >= 150;

export const TOO_CLOSE = { severity: 'problem', area: 'text', title: 'Text is hard to tell from its background' } as const;
export const makeIt = (color: string): string => (color === '#ffffff' ? 'Make it white' : 'Make it black');

/** On a graphic both colours are known. */
const cardContrasts: Rule = (c) => titles(c).flatMap(({ clip, track, text }): Finding[] => {
  const ground = clip.card && cardGround(clip.card);
  if (!ground || !solid(ground) || contrast(cardFields(clip.card!).text('ink'), ground) >= LEGIBLE) return [];
  const ink = readableOn(ground);
  return [{
    ...TOO_CLOSE, id: `contrast:${clip.id}`, at: c.seconds(clip.start), clipIds: [clip.id], detail: `The text ${quote(text)} is too close in colour to the graphic it is on.`,
    ...c.fix(makeIt(ink), [{ name: 'set_card', input: { clipIds: [clip.id], fields: { ink } } }], [track]),
  }];
});

const contrasts: Rule = (c) => titles(c).flatMap(({ clip, track, text }): Finding[] => {
  if (!clip.text) return [];
  const { style, text: raw } = clip.text;
  const boxed = style.box.mode !== 'none' && solid(style.box.color);
  const under = visible(c, clip.start, clipEnd(clip)).findLast((p) => !isDrawn(p));
  const card = under?.clip.kind === 'solid' && !under.clip.keyframes.opacity ? under.clip.fill : groundUnder(c.project, c.seq, clip, track);
  const background = boxed ? style.box.color : card;
  const base = { at: c.seconds(clip.start), clipIds: [clip.id] };
  if (!background) {
    const { stroke, shadow, box, fill, fillTo } = style;
    if (under === undefined || (stroke.width >= 3 && contrast(fill, stroke.color) >= LEGIBLE)) return [];
    const shaded = shadow.enabled && shadow.blur >= 6;
    const behind = behindWords(c.project, c.seq, clip, track);
    const lost = mostOf(behind, (color) => contrast(fill, color) < (shaded ? SHADED : LEGIBLE));
    if (!fillTo && lost >= LOST) return [{
      ...TOO_CLOSE, ...base, id: `contrast:${clip.id}`, detail: `${quote(text)} has nearly the same colour as the picture behind it${lost < 0.99 ? ' in some places' : ''}.`,
      ...c.fix('Make it readable', [{ name: 'make_readable', input: { clipIds: [clip.id] } }], [track]),
    }];
    if (stroke.width >= 3 || box.mode !== 'none' || shaded || (behind.calm && !lost)) return [];
    return [{
      ...base, id: `contrast:${clip.id}`, severity: 'tip', area: 'text', title: 'Text may get lost in the picture', detail: `${quote(text)} has no outline, shadow or box, so it disappears where the picture has the same colour.`,
      ...c.fix('Add a shadow', [{ name: 'set_text', input: { clipIds: [clip.id], style: { shadow: { enabled: true, color: '#00000099', blur: 18, x: 0, y: 6 } } } }], [track]),
    }];
  }
  const readable = readableOn(background);
  // An outline holds letters together on any card, unless there is nothing but the card inside of it.
  const outline = boxed ? null : ownGround(style);
  const weak = (color: string) => contrast(color, outline ?? background) < LEGIBLE || (!!outline && sameTone(color, background));
  const weakFill = weak(style.fill) && !style.fillTo;
  const weakAccent = /\*(?=\S)[^*]*[^*\s]\*/.test(raw) && weak(style.accent);
  if (!weakFill && !weakAccent) return [];
  return [{
    ...TOO_CLOSE, ...base, id: `contrast:${clip.id}`,
    detail: weakFill ? `The colour of ${quote(text)} is too close to the ${boxed ? 'box' : 'card'} behind it.` : `The highlighted words in ${quote(text)} are too close in colour to the ${boxed ? 'box' : 'card'} behind them.`,
    // On a card the letters get a colour of the brand before black or white, and lose a dark shadow that would only smudge dark ones.
    ...(boxed || style.fillTo
      ? c.fix(makeIt(readable), [{ name: 'set_text', input: { clipIds: [clip.id], style: { ...(weakFill ? { fill: readable } : {}), ...(weakAccent ? { accent: readable } : {}) } } }], [track])
      : c.fix('Make it readable', [{ name: 'make_readable', input: { clipIds: [clip.id] } }], [track])),
  }];
});

const BLANK = /\[[^\]\n]{2,40}\]|\{[^}\n]{2,40}\}|\blorem ipsum\b|\byour (?:text|headline|title|brand|product|offer|logo|name) here\b/i;
/** Samples that nobody would publish by accident. "Shop now" and the like are real copy. */
const SAMPLES = new Set(TITLE_PRESETS.filter((p) => !['shout', 'button', 'badge', 'versus'].includes(p.id)).map((p) => plain(p.sample)));

/** Something in brackets that still has to be filled in. */
export const blankIn = (text: string): string | undefined => BLANK.exec(text)?.[0];

const unfilled: Rule = (c) => titles(c).flatMap(({ clip, text }): Finding[] => {
  const blank = blankIn(text);
  if (!blank && !SAMPLES.has(text)) return [];
  return [{
    id: `unfilled:${clip.id}`, severity: 'problem', area: 'text', title: blank ? 'Text still has a blank in it' : 'Sample text was left in', at: c.seconds(clip.start), clipIds: [clip.id],
    detail: blank ? `${quote(text)} still says ${quote(blank)}. Fill it in or take it out.` : `${quote(text)} is the example that comes with this style. Write your own words.`,
  }];
});

/** Words that were put behind somebody, and come out in front for a while. */
const cameForward: Rule = (c) => titles(c).flatMap(({ clip, track, text }): Finding[] => {
  const stand = clip.behind && standing(c.project, c.seq, clip.id);
  if (!stand || (!stand.missing.length && !stand.moved)) return [];
  const bare = stand.missing.reduce((sum, m) => sum + m.end - m.start, 0);
  const base: Omit<Finding, 'detail'> = { id: `came-forward:${clip.id}`, severity: 'problem', area: 'text', title: 'Text comes out in front of the person', at: c.seconds(stand.missing[0]?.start ?? clip.start), clipIds: [clip.id] };
  if (bare) return [{ ...base, detail: `${quote(text)} stands behind the picture, but for ${lasts(c.seconds(bare))} of it nothing was cut out. "Put behind the person" in its menu cuts out the rest.` }];
  return [{ ...base, detail: `What was cut out to stand in front of ${quote(text)} was moved or taken away.`, ...c.fix('Put it back', [{ name: 'set_text_behind', input: { clipId: clip.id } }], [track]) }];
});

export const titleRules: Rule[] = [underButtons, offFrame, onCaptions, onFaces, tooShort, cutOff, tooSmall, cardContrasts, contrasts, unfilled, cameForward];

/** Text that is part of the picture, for the rules that read it, with the clip on the timeline that shows it. */
export const onScreenText = (c: Context): (Placed & Pick<Title, 'text' | 'words'> & { layer: Layer })[] => allWritten(c).map(({ text, words, layer }) => ({ ...layer.outer, text, words, layer }));
