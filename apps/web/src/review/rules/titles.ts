/** Can the text on screen be read, everywhere it will run? */
import {
  TITLE_PRESETS, captionHeight, cardFields, cardGround, cardSeconds, cardSize, cardTexts, clipEnd, fieldsInUse, groundUnder, keepSafe, refScale, sourceSpan, standing, type CardField, type Clip, type Sequence, type Track,
} from '@cutroom/core';
import { contrast, readableOn } from '../../brandkit/colors';
import type { Edit } from '../../state/project';
import { captionStyleOf, during, type Context, type Placed, type Rule } from '../context';
import type { Finding } from '../finding';
import { layersOf, type Layer } from '../layers';
import { lasts, listed, plain, quote } from '../say';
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

/** A close enough guess at the size of a title or a graphic, as fractions of the frame. The renderer measures the real thing. */
export function textBox(clip: Clip, seq: Pick<Sequence, 'width' | 'height'>): { width: number; height: number } {
  if (clip.card) {
    const { width, height } = cardSize(clip.card, seq);
    return { width: (width / seq.width) * clip.transform.scale, height: (height / seq.height) * clip.transform.scale };
  }
  const { text, style, width } = clip.text!;
  const scale = refScale(seq);
  const letter = style.size * scale * (style.uppercase ? 0.66 : 0.54);
  const perLine = Math.max(1, Math.floor((width * seq.width) / letter));
  const lines = text.split('\n').map(plain);
  const rows = lines.reduce((n, line) => n + Math.max(1, Math.ceil(line.length / perLine)), 0);
  const longest = Math.max(...lines.map((line) => Math.min(line.length, perLine)));
  const [padX, padY] = style.box.mode === 'none' ? [0, 0] : [style.box.padX * 2 * scale, style.box.padY * 2 * scale];
  return { width: ((longest * letter + padX) / seq.width) * clip.transform.scale, height: ((rows * style.size * style.lineHeight * scale + padY) / seq.height) * clip.transform.scale };
}

/** From the point that a text hangs on to its middle, as fractions of the frame. */
function fromPin(clip: Clip, seq: Pick<Sequence, 'width' | 'height'>): { x: number; y: number } {
  const { width, height } = textBox(clip, seq);
  const [x, y] = clip.text?.pin ?? [0.5, 0.5];
  return { x: (0.5 - x) * width, y: (0.5 - y) * height };
}
const middleOf = (clip: Clip, seq: Pick<Sequence, 'width' | 'height'>): number => clip.transform.y + fromPin(clip, seq).y;

export const move = (clip: Clip, y: number): Edit => ({ name: 'set_clip', input: { clipIds: [clip.id], y: Math.round(y * 1000) / 1000 } });
export const canMove = (clip: Clip): boolean => !clip.keyframes['transform.y'];

const underButtons: Rule = (c) => {
  if (!c.area || !(c.short || c.seq.placement)) return [];
  return titles(c).flatMap(({ clip, track, text }): Finding[] => {
    const y = middleOf(clip, c.seq);
    const safe = keepSafe(y, textBox(clip, c.seq).height, c.area);
    if (Math.abs(safe - y) <= 0.012) return [];
    return [{
      id: `under-buttons:${clip.id}`, severity: 'problem', area: 'text', title: 'Text sits under the app\'s own buttons', at: c.seconds(clip.start), clipIds: [clip.id],
      detail: `${quote(text)} is too ${safe < y ? 'low' : 'high'}. ${listed(c.apps)} ${c.apps.length > 1 ? 'draw' : 'draws'} ${safe < y ? 'the caption and buttons' : 'a menu'} there.`,
      ...(canMove(clip) ? c.fix(safe < y ? 'Move it up' : 'Move it down', [move(clip, clip.transform.y + safe - y)], [track]) : {}),
    }];
  });
};

const offFrame: Rule = (c) => titles(c).flatMap(({ clip, text }): Finding[] => {
  const box = textBox(clip, c.seq);
  const pin = fromPin(clip, c.seq);
  const [x, y] = [clip.transform.x + pin.x, clip.transform.y + pin.y];
  // Widths are a guess, so only what is clearly outside counts. A line that runs across the picture is meant to be longer than it.
  if ((clip.text?.width ?? 0) > 1 || (Math.abs(x) + box.width / 2 <= 0.56 && Math.abs(y) + box.height / 2 <= 0.52)) return [];
  return [{ id: `off-frame:${clip.id}`, severity: 'problem', area: 'text', title: 'Text runs off the frame', at: c.seconds(clip.start), clipIds: [clip.id], detail: `Part of ${quote(text)} is outside the picture. Make it smaller, shorten it or move it in.` }];
});

/** Titles that lie on the captions: neither can be read. */
const onCaptions: Rule = (c) => {
  const captions = c.shown.filter(({ clip }) => clip.caption);
  return titles(c).flatMap(({ clip, track, text }): Finding[] => {
    const box = textBox(clip, c.seq);
    const middle = middleOf(clip, c.seq);
    const hit = during(captions, clip.start, clipEnd(clip)).find((caption) => {
      const style = captionStyleOf(caption);
      return Math.abs(style.y - middle) < (captionHeight(style, c.seq) + box.height) / 2 - 0.012;
    });
    if (!hit) return [];
    const style = captionStyleOf(hit);
    const distance = (captionHeight(style, c.seq) + box.height) / 2 + 0.015;
    const free = [style.y - distance, style.y + distance].find((y) => Math.abs(keepSafe(y, box.height, c.area) - y) < 0.005 && Math.abs(y) + box.height / 2 <= 0.5);
    return [{
      id: `on-captions:${clip.id}`, severity: 'problem', area: 'text', title: 'Text and captions overlap', at: c.seconds(Math.max(clip.start, hit.clip.start)), clipIds: [clip.id],
      detail: `${quote(text)} is in the same place as the captions, so neither can be read.`,
      ...(free !== undefined && canMove(clip) ? c.fix(free < style.y ? 'Move it above the captions' : 'Move it below the captions', [move(clip, clip.transform.y + free - middle)], [track]) : {}),
    }];
  });
};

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
    if (under === undefined || style.stroke.width >= 3 || style.box.mode !== 'none' || (style.shadow.enabled && style.shadow.blur >= 6)) return [];
    return [{
      ...base, id: `contrast:${clip.id}`, severity: 'tip', area: 'text', title: 'Text may get lost in the picture', detail: `${quote(text)} has no outline, shadow or box, so it disappears where the picture has the same colour.`,
      ...c.fix('Add a shadow', [{ name: 'set_text', input: { clipIds: [clip.id], style: { shadow: { enabled: true, color: '#00000099', blur: 18, x: 0, y: 6 } } } }], [track]),
    }];
  }
  const readable = readableOn(background);
  const weakFill = contrast(style.fill, background) < LEGIBLE && !style.fillTo;
  const weakAccent = /\*(?=\S)[^*]*[^*\s]\*/.test(raw) && contrast(style.accent, background) < LEGIBLE;
  if (!weakFill && !weakAccent) return [];
  return [{
    ...TOO_CLOSE, ...base, id: `contrast:${clip.id}`,
    detail: weakFill ? `The colour of ${quote(text)} is too close to the ${boxed ? 'box' : 'card'} behind it.` : `The highlighted words in ${quote(text)} are too close in colour to the ${boxed ? 'box' : 'card'} behind them.`,
    ...c.fix(makeIt(readable), [{ name: 'set_text', input: { clipIds: [clip.id], style: { ...(weakFill ? { fill: readable } : {}), ...(weakAccent ? { accent: readable } : {}) } } }], [track]),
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

/** Where new text of a certain height fits: clear of the buttons, the captions and the other titles. The first wish that is free wins. */
export function freeSpot(c: Context, height: number, start: number, end: number, wishes: number[]): number {
  const taken = [
    ...during(titles(c), start, end).map(({ clip }) => ({ y: middleOf(clip, c.seq), height: textBox(clip, c.seq).height })),
    ...allWritten(c).flatMap(({ layer: { scene, box, ...on } }) => (scene && box && on.start < end && on.end > start ? [{ y: box.cy / c.seq.height - 0.5, height: box.height / c.seq.height }] : [])),
    ...during(c.shown.filter(({ clip }) => clip.caption), start, end).slice(0, 1).map((p) => ({ y: captionStyleOf(p).y, height: captionHeight(captionStyleOf(p), c.seq) })),
  ];
  const beside = taken.flatMap((t) => [t.y - (t.height + height) / 2 - 0.02, t.y + (t.height + height) / 2 + 0.02]);
  const spots = [...wishes, ...beside].map((y) => keepSafe(y, height, c.area));
  const free = spots.find((y) => taken.every((t) => Math.abs(t.y - y) >= (t.height + height) / 2)) ?? spots[0]!;
  return Math.round(free * 1000) / 1000;
}

export const titleRules: Rule[] = [underButtons, offFrame, onCaptions, tooShort, cutOff, tooSmall, cardContrasts, contrasts, unfilled, cameForward];

/** Text that is part of the picture, for the rules that read it, with the clip on the timeline that shows it. */
export const onScreenText = (c: Context): (Placed & Pick<Title, 'text' | 'words'> & { layer: Layer })[] => allWritten(c).map(({ text, words, layer }) => ({ ...layer.outer, text, words, layer }));
