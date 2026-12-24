/** Captions: there when someone speaks, in step with the voice, and readable. */
import {
  captionHeight, captionPlace, captionsCovered, captionsInTheWay, cardTexts, clipEnd, contrast, keepSafe, mergeRanges, readableOn, subtractRanges, wordsText, type Asset, type CaptionStyle, type Clip, type Track,
} from '@cutroom/core';
import { plural } from '../../lib/format';
import { atEdge, drawnThere } from '../clear';
import { captionStyleOf, isSpeech, isVoice, tracksOf, type Context, type Placed, type Rule } from '../context';
import type { Finding } from '../finding';
import { lasts, listed, quote } from '../say';
import { blankIn } from './titles';

const captions = (c: Context): Placed[] => c.shown.filter(({ clip }) => clip.caption);

/** Voices whose words nobody has written down yet. */
const unheard = (c: Context): (Placed & { asset: Asset })[] => c.heard.filter((p) => isVoice(p) && !c.transcripts[p.asset.id]);

const wordsIn = (text: string): string[] => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
/** A graphic with the words that are said meanwhile, such as a review that is read out, does the work of captions. */
const readOut = (c: Context): Placed[] => c.shown.filter(({ clip }) => {
  if (!clip.card) return false;
  const written = new Set(wordsIn(cardTexts(clip.card).join(' ')));
  const said = c.words.filter((w) => w.start < clipEnd(clip) / c.rate && w.end > clip.start / c.rate).flatMap((w) => wordsIn(w.text));
  return said.filter((w) => written.has(w)).length >= Math.max(3, said.length / 2);
});

/** The id is known to the list, which offers to write the captions where that needs a transcript first. */
export const NO_CAPTIONS = 'no-captions';
/** So many words in a row are a line. Among captions people see somebody talk and nothing written, however long the video is. */
const LINE = 4;

const missing: Rule = (c) => {
  const shown = captions(c);
  const speech = mergeRanges(c.words.map((w) => ({ start: w.start, end: w.end })), 0.6);
  const silent = subtractRanges(speech, [...shown, ...readOut(c)].map(({ clip }) => ({ start: clip.start / c.rate - 0.15, end: clipEnd(clip) / c.rate + 0.15 }))).filter((r) => r.end - r.start > 0.3);
  const spoken = speech.reduce((n, r) => n + r.end - r.start, 0);
  const without = silent.reduce((n, r) => n + r.end - r.start, 0);
  const unwritten = shown.length ? [] : unheard(c);
  const much = without > Math.max(1.5, spoken * 0.12);
  if (!much && shown.length) {
    const lines = silent.map(({ start, end }) => c.words.filter((w) => w.start + w.end > 2 * start && w.start + w.end < 2 * end)).filter((words) => words.length >= LINE);
    return lines.map((words): Finding => ({
      id: `${NO_CAPTIONS}:${words[0]!.assetId}:${words[0]!.index}`, severity: 'tip', area: 'text', title: 'A line has no caption', at: words[0]!.start,
      detail: `${quote(words.map((w) => w.text).join(' '))} is heard, and nothing is written.`,
      ...c.fix('Write them again', [{ name: 'add_captions', input: {} }], c.seq.tracks.filter((t) => t.role === 'captions')),
    }));
  }
  if (!much && !unwritten.length) return [];
  const at = silent[0]?.start ?? c.seconds(unwritten[0]!.clip.start);
  const hidden = c.seq.tracks.find((t) => t.hidden && t.clips.some((clip) => clip.caption));
  // Footage nobody has described or transcribed may just as well have no speech in it.
  const certain = c.words.length > 0 || unwritten.some(isSpeech);
  const base = { id: NO_CAPTIONS, severity: c.short && certain ? ('problem' as const) : ('tip' as const), area: 'text' as const, at };
  if (hidden) return [{ ...base, title: 'Captions are hidden', detail: 'There are captions, but their track is switched off, so they will not be in the video.', ...c.fix('Show the captions', [{ name: 'set_track', input: { trackId: hidden.id, hidden: false } }]) }];
  const locked = c.seq.tracks.filter((t) => t.role === 'captions');
  return [{
    ...base, title: shown.length ? 'Some speech has no captions' : 'There are no captions',
    detail: shown.length ? `${lasts(without)} of speech have no captions, first at the marked spot.` : [
      'Many people watch with the sound off and would not know what is being said.',
      c.short ? '' : 'A captions file beside the video, which people can switch on, does as well: in Export, set Captions to "As a file".',
      certain ? '' : 'If nobody speaks here, ignore this.',
    ].filter(Boolean).join(' '),
    ...(c.words.length ? c.fix(shown.length ? 'Write them again' : 'Add captions', [{ name: 'add_captions', input: {} }], locked) : {}),
  }];
};

const covered: Rule = (c) => {
  if (!c.area) return [];
  const bad = captions(c).filter((p) => captionsCovered(captionStyleOf(p), c.seq, c.area));
  return tracksOf(bad).map((track): Finding => {
    const clips = bad.filter((p) => p.track === track);
    const style = captionStyleOf(clips[0]!);
    const low = keepSafe(style.y, captionHeight(style, c.seq), c.area) < style.y;
    return {
      ...atEdge(c), id: `captions-covered:${track.id}`, area: 'text', title: c.apps.length ? 'Captions sit under the app\'s own buttons' : 'Captions are very close to the edge',
      at: c.seconds(clips[0]!.clip.start), clipIds: clips.map(({ clip }) => clip.id), detail: `They are too ${low ? 'low' : 'high'}. ${drawnThere(c, low)}`, ...putCaptionsRight(c, track),
    };
  });
};

/** One place for all of them, clear of buttons, faces and other words. */
const putCaptionsRight = (c: Context, track: Track): Pick<Finding, 'fix'> => c.fix('Put them in the clear', [{ name: 'place_captions', input: {} }], [track]);

/** How much of the time captions may spend on the eyes or the mouth of somebody. */
const ON_FACES = 0.15;

/** Nobody can see whether somebody means it when words lie on the mouth. */
const onFaces: Rule = (c) => tracksOf(captions(c)).filter((t) => t.captionStyle).flatMap((track): Finding[] => {
  const on = (y?: number) => captionsInTheWay(c.project, c.seq, track, y, ['face']);
  const covers = on();
  if (covers <= ON_FACES) return [];
  const best = on(captionPlace(c.project, c.seq, track));
  const helps = best < covers - 0.08;
  return [{
    id: `captions-on-face:${track.id}`, severity: helps ? 'problem' : 'tip', area: 'text', title: 'Captions lie on a face', at: c.seconds(track.clips[0]!.start), clipIds: track.clips.map((clip) => clip.id),
    detail: `They hide eyes or a mouth ${covers > 0.7 ? 'most of the time' : covers > 0.35 ? 'about half of the time' : 'for a part of the time'}.${helps ? '' : ' No height is free all the time: smaller letters, or a picture that is less close, would help.'}`,
    ...(helps ? putCaptionsRight(c, track) : {}),
  }];
});

/** Seconds a caption may be away from its word before people notice. */
const LATE = 0.35;

/** Cuts made after the captions were written leave them behind. */
const outOfStep: Rule = (c) => {
  const now = new Map<string, number[]>();
  for (const w of c.words) now.set(`${w.assetId}:${w.index}`, [...(now.get(`${w.assetId}:${w.index}`) ?? []), w.start]);
  const known = new Set(c.words.map((w) => w.assetId));
  const off = captions(c).filter(({ clip }) => {
    const words = clip.caption!.words.filter((w) => w.ref && known.has(w.ref.slice(0, w.ref.lastIndexOf(':'))));
    const wrong = words.filter((w) => !now.get(w.ref!)?.some((at) => Math.abs(at - (clip.start / c.rate + w.start)) <= LATE));
    return words.length > 0 && wrong.length > words.length / 2;
  });
  if (!off.length) return [];
  return [{
    id: 'captions-late', severity: 'problem', area: 'text', title: 'Captions no longer match the voice', at: c.seconds(off[0]!.clip.start), clipIds: off.map(({ clip }) => clip.id),
    detail: `${plural(off.length, 'caption')} ${off.length === 1 ? 'shows' : 'show'} words that are said at another moment now, or not at all. Write them again after the last cut.`,
    ...c.fix('Write them again', [{ name: 'add_captions', input: {} }], tracksOf(off)),
  }];
};

const unsure: Rule = (c) => {
  const found = captions(c).flatMap((p) => p.clip.caption!.words.filter((w) => w.unsure).map((w) => ({ ...p, word: w.text })));
  if (!found.length) return [];
  return [{
    id: 'unsure-words', severity: 'tip', area: 'text', title: 'Check how these words are written', at: c.seconds(found[0]!.clip.start), clipIds: [...new Set(found.map(({ clip }) => clip.id))],
    detail: `The transcriber was not sure about ${listed(found.map(({ word }) => quote(word)), 4)}.`,
  }];
};

/** A caption that was put there by hand and still waits for its words. */
const unwritten: Rule = (c) => captions(c).filter(({ clip }) => blankIn(wordsText(clip.caption!.words))).map(({ clip }): Finding => ({
  id: `unwritten:${clip.id}`, severity: 'problem', area: 'text', title: 'A caption still waits for its words', at: c.seconds(clip.start), clipIds: [clip.id],
  detail: `It shows ${quote(wordsText(clip.caption!.words))}. Write what is said there, or delete the caption.`,
}));

const LEGIBLE = 3;
/** Reference pixels. */
const SMALL = { problem: 30, tip: 40 };

/** The first pair of colours that belong together and cannot be told apart, with the field to change. */
function clash(style: CaptionStyle): { field: 'fill' | 'activeColor'; on: string } | null {
  const boxed = style.box.mode !== 'none' && (style.box.color.length < 9 || parseInt(style.box.color.slice(7), 16) >= 150);
  const spoken = style.animation === 'box' ? style.activeBox : boxed && style.animation !== 'none' ? style.box.color : null;
  if (boxed && !style.fillTo && contrast(style.fill, style.box.color) < LEGIBLE) return { field: 'fill', on: style.box.color };
  if (spoken && contrast(style.activeColor, spoken) < LEGIBLE) return { field: 'activeColor', on: spoken };
  return null;
}

/** One finding for all captions that look the same. */
function looks(c: Context, test: (style: CaptionStyle) => boolean, finding: (clips: Clip[], style: CaptionStyle, scope: { clipIds?: string[] }) => Finding): Finding[] {
  const bad = captions(c).filter((p) => test(captionStyleOf(p)));
  return tracksOf(bad).filter((t) => t.clips.length).map((track) => {
    const clips = bad.filter((p) => p.track === track).map((p) => p.clip);
    const all = clips.length === track.clips.length && track.role === 'captions';
    return finding(clips, captionStyleOf({ clip: clips[0]!, track }), all ? {} : { clipIds: clips.map((clip) => clip.id) });
  });
}

const tooSmall: Rule = (c) => (c.short ? looks(c, (style) => style.size < SMALL.tip, (clips, style, scope) => ({
  id: `captions-small:${clips[0]!.id}`, severity: style.size < SMALL.problem ? 'problem' : 'tip', area: 'text', title: 'Captions are too small for a phone', at: c.seconds(clips[0]!.start), clipIds: clips.map((clip) => clip.id),
  detail: 'People hold the phone at arm\'s length, and read captions while watching something else.',
  ...c.fix('Make them larger', [{ name: 'set_caption_style', input: { ...scope, style: { size: 52 } } }], c.seq.tracks.filter((t) => t.clips.includes(clips[0]!))),
})) : []);

const contrasts: Rule = (c) => looks(c, (style) => clash(style) !== null, (clips, style, scope) => {
  const { field, on } = clash(style)!;
  return {
    id: `captions-contrast:${clips[0]!.id}`, severity: 'problem', area: 'text', title: 'Captions are hard to tell from their background', at: c.seconds(clips[0]!.start), clipIds: clips.map((clip) => clip.id),
    detail: field === 'fill' ? 'The colour of the text is too close to the box behind it.' : 'The spoken word is too close in colour to the box behind it.',
    ...c.fix(readableOn(on) === '#ffffff' ? 'Make it white' : 'Make it black', [{ name: 'set_caption_style', input: { ...scope, style: { [field]: readableOn(on) } } }], c.seq.tracks.filter((t) => t.clips.includes(clips[0]!))),
  };
});

export const captionRules: Rule[] = [missing, covered, onFaces, outOfStep, unwritten, unsure, tooSmall, contrasts];
