/** Can the text on screen be read, everywhere it will run? */
import { TITLE_PRESETS, captionHeight, clipEnd, keepSafe, refScale, type Clip, type Sequence, type Track } from '@cutroom/core';
import { contrast, readableOn } from '../../brandkit/colors';
import type { Edit } from '../../state/project';
import { captionStyleOf, during, type Context, type Placed, type Rule } from '../context';
import type { Finding } from '../finding';
import { lasts, listed, plain, quote } from '../say';
import { isMissingShot } from './media';
import { visible } from './picture';

interface Title {
  clip: Clip;
  track: Track;
  text: string;
  words: number;
  /** Reference pixels, with the clip's own scale. */
  size: number;
}

const titles = (c: Context): Title[] =>
  c.shown.filter((p) => p.clip.text && !isMissingShot(p)).map(({ clip, track }) => {
    const text = plain(clip.text!.text);
    return { clip, track, text, words: text.split(' ').filter((w) => /[\p{L}\p{N}]/u.test(w)).length, size: clip.text!.style.size * clip.transform.scale };
  });

/** A close enough guess at the size of a title, as fractions of the frame. The renderer measures the real thing. */
export function textBox(clip: Clip, seq: Pick<Sequence, 'width' | 'height'>): { width: number; height: number } {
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

const move = (clip: Clip, y: number): Edit => ({ name: 'set_clip', input: { clipIds: [clip.id], y: Math.round(y * 1000) / 1000 } });
const canMove = (clip: Clip): boolean => !clip.keyframes['transform.y'];

const underButtons: Rule = (c) => {
  if (!c.area || !(c.short || c.seq.placement)) return [];
  return titles(c).flatMap(({ clip, track, text }): Finding[] => {
    const { y } = clip.transform;
    const safe = keepSafe(y, textBox(clip, c.seq).height, c.area);
    if (Math.abs(safe - y) <= 0.012) return [];
    return [{
      id: `under-buttons:${clip.id}`, severity: 'problem', area: 'text', title: 'Text sits under the app\'s own buttons', at: c.seconds(clip.start), clipIds: [clip.id],
      detail: `${quote(text)} is too ${safe < y ? 'low' : 'high'}. ${listed(c.apps)} ${c.apps.length > 1 ? 'draw' : 'draws'} ${safe < y ? 'the caption and buttons' : 'a menu'} there.`,
      ...(canMove(clip) ? c.fix(safe < y ? 'Move it up' : 'Move it down', [move(clip, safe)], [track]) : {}),
    }];
  });
};

const offFrame: Rule = (c) => titles(c).flatMap(({ clip, text }): Finding[] => {
  const box = textBox(clip, c.seq);
  const { x, y } = clip.transform;
  // Widths are a guess, so only what is clearly outside counts.
  if (Math.abs(x) + box.width / 2 <= 0.56 && Math.abs(y) + box.height / 2 <= 0.52) return [];
  return [{ id: `off-frame:${clip.id}`, severity: 'problem', area: 'text', title: 'Text runs off the frame', at: c.seconds(clip.start), clipIds: [clip.id], detail: `Part of ${quote(text)} is outside the picture. Make it smaller, shorten it or move it in.` }];
});

/** Titles that lie on the captions: neither can be read. */
const onCaptions: Rule = (c) => {
  const captions = c.shown.filter(({ clip }) => clip.caption);
  return titles(c).flatMap(({ clip, track, text }): Finding[] => {
    const box = textBox(clip, c.seq);
    const hit = during(captions, clip.start, clipEnd(clip)).find((caption) => {
      const style = captionStyleOf(caption);
      return Math.abs(style.y - clip.transform.y) < (captionHeight(style, c.seq) + box.height) / 2 - 0.012;
    });
    if (!hit) return [];
    const style = captionStyleOf(hit);
    const distance = (captionHeight(style, c.seq) + box.height) / 2 + 0.015;
    const free = [style.y - distance, style.y + distance].find((y) => Math.abs(keepSafe(y, box.height, c.area) - y) < 0.005 && Math.abs(y) + box.height / 2 <= 0.5);
    return [{
      id: `on-captions:${clip.id}`, severity: 'problem', area: 'text', title: 'Text and captions overlap', at: c.seconds(Math.max(clip.start, hit.clip.start)), clipIds: [clip.id],
      detail: `${quote(text)} is in the same place as the captions, so neither can be read.`,
      ...(free !== undefined && canMove(clip) ? c.fix(free < style.y ? 'Move it above the captions' : 'Move it below the captions', [move(clip, free)], [track]) : {}),
    }];
  });
};

// ---------------------------------------------------------------------------------------------------------------------
// Time and size

const needed = (words: number): number => 0.3 + 0.22 * words;
const comfortable = (words: number): number => Math.round((0.6 + 0.3 * words) * 10) / 10;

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
    const { clip, track, text, words, size } = title;
    const { first, last } = onScreenFor(c, title, all);
    const length = c.seconds(clipEnd(last) - first.start);
    if (first !== clip || words < 2 || length >= needed(words)) return [];
    const next = track.clips.find((other) => other.start >= clipEnd(last) && other !== last);
    const until = Math.min(c.seconds(first.start) + comfortable(words), c.seconds(next?.start ?? c.end), c.seconds(c.end));
    return [{
      id: `too-short:${clip.id}`, severity: size < 32 ? 'tip' : 'problem', area: 'text', title: 'Text is gone before it can be read', at: c.seconds(first.start), clipIds: [clip.id],
      detail: `${quote(text)} has ${words} words and stays for ${lasts(length)}. It needs about ${lasts(comfortable(words))}.`,
      ...(until - c.seconds(first.start) >= needed(words) ? c.fix('Show it longer', [{ name: 'trim_clip', input: { clipId: last.id, end: until } }], [track]) : {}),
    }];
  });
};

/** Reference pixels. Legal lines may be small, but still have to be readable. */
const SMALL = { problem: 24, tip: 32 };

const tooSmall: Rule = (c) => titles(c).flatMap(({ clip, track, text, words, size }): Finding[] => {
  const smallPrint = words > 5 && size >= SMALL.problem;
  if (size >= SMALL.tip || smallPrint) return [];
  return [{
    id: `too-small:${clip.id}`, severity: size < SMALL.problem ? 'problem' : 'tip', area: 'text', title: 'Text is too small for a phone', at: c.seconds(clip.start), clipIds: [clip.id],
    detail: `${quote(text)} would be hard to read on a phone.`,
    ...c.fix('Make it larger', [{ name: 'set_text', input: { clipIds: [clip.id], style: { size: Math.ceil((words > 5 ? 26 : 40) / clip.transform.scale) } } }], [track]),
  }];
});

// ---------------------------------------------------------------------------------------------------------------------
// Colour and wording

/** Large type needs at least this much contrast by the accessibility guidelines. */
const LEGIBLE = 3;
/** Eight digits carry an alpha channel. A box that is mostly see-through does not count as a background. */
const solid = (hex: string): boolean => hex.length < 9 || parseInt(hex.slice(7), 16) >= 150;

const contrasts: Rule = (c) => titles(c).flatMap(({ clip, track, text }): Finding[] => {
  const { style, text: raw } = clip.text!;
  const boxed = style.box.mode !== 'none' && solid(style.box.color);
  const under = visible(c, clip.start, clipEnd(clip)).findLast((p) => p.clip.kind !== 'text' && p.clip.kind !== 'shape');
  const card = under?.clip.kind === 'solid' && !under.clip.keyframes.opacity ? under.clip.fill : undefined;
  const background = boxed ? style.box.color : card;
  const base = { area: 'text' as const, at: c.seconds(clip.start), clipIds: [clip.id] };
  if (!background) {
    if (under === undefined || style.stroke.width >= 3 || style.box.mode !== 'none' || (style.shadow.enabled && style.shadow.blur >= 6)) return [];
    return [{
      ...base, id: `contrast:${clip.id}`, severity: 'tip', title: 'Text may get lost in the picture', detail: `${quote(text)} has no outline, shadow or box, so it disappears where the picture has the same colour.`,
      ...c.fix('Add a shadow', [{ name: 'set_text', input: { clipIds: [clip.id], style: { shadow: { enabled: true, color: '#00000099', blur: 18, x: 0, y: 6 } } } }], [track]),
    }];
  }
  const readable = readableOn(background);
  const weakFill = contrast(style.fill, background) < LEGIBLE && !style.fillTo;
  const weakAccent = /\*(?=\S)[^*]*[^*\s]\*/.test(raw) && contrast(style.accent, background) < LEGIBLE;
  if (!weakFill && !weakAccent) return [];
  return [{
    ...base, id: `contrast:${clip.id}`, severity: 'problem', title: 'Text is hard to tell from its background',
    detail: weakFill ? `The colour of ${quote(text)} is too close to the ${boxed ? 'box' : 'card'} behind it.` : `The highlighted words in ${quote(text)} are too close in colour to the ${boxed ? 'box' : 'card'} behind them.`,
    ...c.fix(readable === '#ffffff' ? 'Make it white' : 'Make it black', [{ name: 'set_text', input: { clipIds: [clip.id], style: { ...(weakFill ? { fill: readable } : {}), ...(weakAccent ? { accent: readable } : {}) } } }], [track]),
  }];
});

const BLANK = /\[[^\]\n]{2,40}\]|\{[^}\n]{2,40}\}|\blorem ipsum\b|\byour (?:text|headline|title|brand|product|offer|logo|name) here\b/i;
/** Samples that nobody would publish by accident. "Shop now" and the like are real copy. */
const SAMPLES = new Set(TITLE_PRESETS.filter((p) => !['shout', 'button', 'badge', 'versus'].includes(p.id)).map((p) => plain(p.sample)));

const unfilled: Rule = (c) => titles(c).flatMap(({ clip, text }): Finding[] => {
  const blank = BLANK.exec(text)?.[0];
  if (!blank && !SAMPLES.has(text)) return [];
  return [{
    id: `unfilled:${clip.id}`, severity: 'problem', area: 'text', title: blank ? 'Text still has a blank in it' : 'Sample text was left in', at: c.seconds(clip.start), clipIds: [clip.id],
    detail: blank ? `${quote(text)} still says ${quote(blank)}. Fill it in or take it out.` : `${quote(text)} is the example that comes with this style. Write your own words.`,
  }];
});

/** Where new text of a certain height fits: clear of the buttons, the captions and the other titles. The first wish that is free wins. */
export function freeSpot(c: Context, height: number, start: number, end: number, wishes: number[]): number {
  const taken = [
    ...during(titles(c), start, end).map(({ clip }) => ({ y: clip.transform.y, height: textBox(clip, c.seq).height })),
    ...during(c.shown.filter(({ clip }) => clip.caption), start, end).slice(0, 1).map((p) => ({ y: captionStyleOf(p).y, height: captionHeight(captionStyleOf(p), c.seq) })),
  ];
  const beside = taken.flatMap((t) => [t.y - (t.height + height) / 2 - 0.02, t.y + (t.height + height) / 2 + 0.02]);
  const spots = [...wishes, ...beside].map((y) => keepSafe(y, height, c.area));
  const free = spots.find((y) => taken.every((t) => Math.abs(t.y - y) >= (t.height + height) / 2)) ?? spots[0]!;
  return Math.round(free * 1000) / 1000;
}

export const titleRules: Rule[] = [underButtons, offFrame, onCaptions, tooShort, tooSmall, contrasts, unfilled];

/** Text that is part of the picture, for the rules that read it. */
export const onScreenText = (c: Context): (Placed & { text: string })[] => titles(c).map(({ clip, track, text }) => ({ clip, track, text }));
