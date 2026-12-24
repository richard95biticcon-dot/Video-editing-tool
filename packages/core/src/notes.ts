/**
 * Remarks about a video: where a moment that somebody watched is on the timeline of today, and what people send back from a page that was made
 * for them. Their words come from outside. They are read with a schema and with limits, and `describeSequence` never passes them on.
 */
import { produce } from 'immer';
import { z } from 'zod';
import { isId } from './ids';
import { exactFps } from './time';
import { clipEnd, positionOfSourceTime, sequenceDuration, sourceSpan, sourceTimeAt } from './timeline';
import type { Clip, Footprint, Marker, Project, Sequence, SharedPage, Trace, Track } from './types';

// ---------------------------------------------------------------------------------------------------------------------
// Finding a moment again

/** Music and sounds run on whatever is cut above them, so they only count where nothing else is. */
const BACKGROUND = 9;

/** The story first, then the voice that tells it, then the pictures and the texts that lie over it. */
function rankOf({ role, kind }: Track, clip: Clip): number {
  if (role === 'main') return 0;
  if (role === 'music' || role === 'sfx' || clip.kind === 'adjustment') return BACKGROUND;
  return kind === 'audio' ? 1 : clip.assetId || clip.sequenceId ? 2 : 3;
}

/** What it shows, for clips in which every moment is another one. A still or a frozen frame is the same all the way through. */
export const filmOf = (clip: Clip): string | undefined => ((clip.kind === 'video' || clip.kind === 'audio' || clip.kind === 'sequence') && (clip.speed || clip.ramp?.length) ? (clip.assetId ?? clip.sequenceId) : undefined);

function trace(track: Track, clip: Clip): Trace {
  const { id, start, duration, sourceIn, speed, reversed, ramp } = clip;
  const of = filmOf(clip);
  const rank = rankOf(track, clip);
  return { id, start, duration, ...(rank ? { rank } : {}), ...(of ? { of, ...(sourceIn ? { sourceIn } : {}), ...(speed === 1 ? {} : { speed }), ...(reversed ? { reversed } : {}), ...(ramp ? { ramp } : {}) } : {}) };
}

/** The cut as it is now, for looking up moments of it later. `from` and `to` are the frames that somebody gets to see. */
export function footprintOf(seq: Pick<Sequence, 'tracks' | 'fps'>, from = 0, to = sequenceDuration(seq)): Footprint {
  // Captions are made again so often that they say nothing about a moment, and there are thousands of them.
  const clips = seq.tracks.flatMap((track) => track.clips.filter((c) => c.enabled && c.kind !== 'caption' && c.start < to && clipEnd(c) > from).map((clip) => trace(track, clip)));
  return { fps: seq.fps, from, to, clips };
}

/** Only its main track: what lies over it cannot tell where it belongs itself. */
export const storyOf = (seq: Pick<Sequence, 'tracks' | 'fps'>): Footprint => {
  const whole = footprintOf(seq);
  return { ...whole, clips: whole.clips.filter((t) => !t.rank) };
};

/** What tells the story of a cut: its main track, or the voice where nothing is on that. */
export function storyIn({ clips }: Footprint): Trace[] {
  const first = Math.min(...clips.map((t) => t.rank ?? 0));
  return clips.filter((t) => (t.rank ?? 0) === first);
}

export interface Place {
  /** Frame. */
  at: number;
  /** The moment is not in the video any more. `at` is where it would be. */
  gone?: true;
}

const end = (t: Trace): number => t.start + t.duration;

function frameShowing(clip: Clip, second: number, fps: number): number | null {
  if (second < clip.sourceIn || second >= clip.sourceIn + sourceSpan(clip, fps)) return null;
  return Math.min(clipEnd(clip) - 1, Math.floor(positionOfSourceTime(clip, second, fps) + 1e-6));
}

/**
 * Looks up frames of an earlier cut in the one of today: by the clip that was there, then by the same second of the same file. In a copy the clips
 * have ids of their own: `became` says which is which.
 */
export function placesIn(then: Footprint, now: Pick<Sequence, 'tracks' | 'fps'>, became?: ReadonlyMap<string, readonly string[]>): (frame: number) => Place {
  const clips = now.tracks.flatMap((t) => t.clips.filter((c) => c.enabled));
  const known = new Map(clips.map((c) => [c.id, c]));
  const clipOf = ({ id }: Trace): Clip | undefined => known.get(became?.get(id)?.[0] ?? id);
  const showing = new Map<string, Clip[]>();
  for (const clip of clips) {
    const of = filmOf(clip);
    if (of) showing.set(of, [...(showing.get(of) ?? []), clip]);
  }
  const pace = exactFps(now.fps) / exactFps(then.fps);
  const last = Math.max(0, sequenceDuration(now) - 1);
  const scaled = (frames: number): number => Math.round(frames * pace);
  const paced = (t: Trace) => ({ duration: t.duration, sourceIn: t.sourceIn ?? 0, speed: t.speed ?? 1, reversed: t.reversed ?? false, ...(t.ramp ? { ramp: t.ramp } : {}) });
  const second = (t: Trace, frame: number): number => sourceTimeAt(paced(t), frame - t.start, then.fps);
  const origin = new Map(then.clips.flatMap((t) => (became?.get(t.id) ?? [t.id]).map((id): [string, Trace] => [id, t])));
  /** The same seconds of a file can be in a video twice. Each stays its own moment. */
  const isAnother = (clip: Clip, t: Trace, wanted: number): boolean => {
    const other = origin.get(clip.id);
    if (!other || other === t || other.of !== t.of) return false;
    const { sourceIn } = paced(other);
    return wanted >= sourceIn && wanted < sourceIn + sourceSpan(paced(other), then.fps);
  };

  const find = (t: Trace, frame: number): number | null => {
    const same = clipOf(t);
    // Another picture in the same clip has the same moments: counted from its start.
    if (same && (!t.of || filmOf(same) !== t.of)) return same.start + Math.min(scaled(frame - t.start), same.duration - 1);
    if (!t.of) return null;
    const wanted = second(t, frame);
    const own = same ? frameShowing(same, wanted, now.fps) : null;
    if (own !== null) return own;
    const others = (showing.get(t.of) ?? []).filter((c) => !isAnother(c, t, wanted)).flatMap((c) => frameShowing(c, wanted, now.fps) ?? []);
    return others.length ? others.reduce((a, b) => (Math.abs(b - frame * pace) < Math.abs(a - frame * pace) ? b : a)) : null;
  };

  /** Behind the last moment before a frame that some other clip still shows. */
  const behind = (t: Trace, frame: number): number | null => {
    const first = t.start < frame ? second(t, t.start) : null;
    if (!t.of || first === null) return null;
    const limit = second(t, frame);
    const ends = (showing.get(t.of) ?? []).filter((c) => c.reversed === (t.reversed ?? false) && !isAnother(c, t, limit)).flatMap((c) => {
      const [from, to] = [c.sourceIn, c.sourceIn + sourceSpan(c, now.fps)];
      const edge = c.reversed ? Math.max(from, limit) : Math.min(to, limit);
      return (c.reversed ? edge < Math.min(to, first) : edge > Math.max(from, first)) ? [{ edge, at: Math.round(positionOfSourceTime(c, edge, now.fps)) }] : [];
    });
    return ends.length ? ends.reduce((a, b) => (Math.abs(b.edge - limit) < Math.abs(a.edge - limit) ? b : a)).at : null;
  };

  /** With the first moment from a frame on that is still shown of what a clip had left then. */
  const ahead = (t: Trace, frame: number): number | null => {
    if (!t.of) return null;
    const [limit, over] = [second(t, frame), second(t, end(t))];
    const [low, high] = [Math.min(limit, over), Math.max(limit, over)];
    const starts = (showing.get(t.of) ?? []).filter((c) => c.reversed === (t.reversed ?? false) && !isAnother(c, t, limit)).flatMap((c) => {
      const [from, to] = [Math.max(low, c.sourceIn), Math.min(high, c.sourceIn + sourceSpan(c, now.fps))];
      return to > from ? [{ late: c.reversed ? high - to : from - low, at: Math.round(positionOfSourceTime(c, c.reversed ? to : from, now.fps)) }] : [];
    });
    return starts.length ? starts.reduce((a, b) => (b.late < a.late ? b : a)).at : null;
  };

  const story = storyIn(then).sort((a, b) => a.start - b.start);
  /** The cut that is left where a moment was taken out. */
  const seam = (frame: number): number => {
    for (const t of story.filter((c) => c.start <= frame).reverse()) {
      const same = clipOf(t);
      // One edit can cut a clip into many pieces, of which the first keeps its id. What is left right before the frame counts.
      if (same && frame < end(t)) return behind(t, frame) ?? ((second(t, frame) < same.sourceIn) !== same.reversed ? same.start : clipEnd(same));
      const before = Math.min(frame, end(t)) - 1;
      const at = before < t.start ? null : find(t, before);
      if (at !== null) return at + 1;
      if (same) return clipEnd(same);
      const left = behind(t, before);
      if (left !== null) return left;
    }
    for (const t of story.filter((c) => end(c) > frame)) {
      const at = (t.start > frame ? find(t, t.start) : null) ?? ahead(t, Math.max(frame, t.start));
      if (at !== null) return at;
    }
    return scaled(frame);
  };

  return (frame) => {
    const there = then.clips.filter((c) => c.start <= frame && frame < end(c)).sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));
    const telling = there.filter((c) => (c.rank ?? 0) < BACKGROUND);
    for (const t of telling.length ? telling : there) {
      const at = find(t, frame);
      if (at !== null) return { at };
    }
    if (there.length) return { at: Math.min(seam(frame), last), gone: true };
    // A hole, or behind the end: as far from the clip before it as it was.
    const before = story.filter((c) => end(c) <= frame).at(-1);
    if (!before) return { at: scaled(frame) };
    const edge = find(before, end(before) - 1);
    return { at: (edge === null ? seam(end(before) - 1) : edge + 1) + scaled(frame - end(before)) };
  };
}

export interface Stretch extends Place {
  duration: number;
}

/** The same for a stretch. It is gone when neither end of it is left. */
export function stretchIn(place: (frame: number) => Place, at: number, duration: number): Stretch {
  const first = place(at);
  if (!duration) return { ...first, duration: 0 };
  const second = place(at + duration - 1);
  if (first.gone && second.gone) return { ...first, duration: 0 };
  const stop = second.at + (second.gone ? 0 : 1);
  return { at: first.at, duration: stop > first.at ? stop - first.at : duration };
}

/** What a clip shows up to a frame. How long it goes on after that makes no difference, unless its speed is spread over all of it. */
const looks = ({ id, start, duration, of, sourceIn = 0, speed = 1, reversed = false, ramp }: Trace, to: number): string =>
  [id, start, ramp ? duration : Math.min(duration, to - start), of, sourceIn, speed, reversed].join();

/** Whether the clips somebody watched are still the same ones at the same times. Colours, texts and sound are not looked at. */
export function sameCut(then: Footprint, now: Pick<Sequence, 'tracks' | 'fps'>): boolean {
  const { clips } = footprintOf(now, then.from, then.to);
  const known = new Set(then.clips.map((t) => looks(t, then.to)));
  const longer = sequenceDuration(now) > then.to && then.clips.every((t) => end(t) <= then.to);
  return then.fps === now.fps && !longer && clips.length === then.clips.length && clips.every((t) => known.has(looks(t, then.to)));
}

export const remarksOf = (seq: Pick<Sequence, 'markers'>): Marker[] => seq.markers.filter((m) => m.feedback);

/** Takes away what people said about it, for a copy that becomes something else. */
export function forgetRemarks(seq: Sequence): void {
  seq.markers = seq.markers.filter((m) => !m.feedback);
  delete seq.verdicts;
}

/**
 * Remarks stay with what they are about: after an edit that moved, cut or removed clips, they stand where that moment is now. What an edit did to
 * a remark itself is left as it is.
 */
export function carryRemarks(before: Project, after: Project, became?: ReadonlyMap<string, readonly string[]>): Project {
  const changed = Object.values(after.sequences).filter((seq) => {
    const old = before.sequences[seq.id];
    return old && old.tracks !== seq.tracks && remarksOf(seq).length > 0;
  });
  const moves = changed.flatMap((seq) => {
    const old = before.sequences[seq.id]!;
    const known = new Map(old.markers.map((m) => [m.id, m]));
    const place = placesIn(footprintOf(old), seq, became);
    return remarksOf(seq).flatMap((m) => {
      const was = known.get(m.id);
      if (!was || was.at !== m.at || was.duration !== m.duration) return [];
      const now = stretchIn(place, m.at, m.duration);
      const gone = Boolean(m.feedback!.gone ?? now.gone);
      return now.at === m.at && now.duration === m.duration && gone === Boolean(m.feedback!.gone) ? [] : [{ seqId: seq.id, id: m.id, now, gone }];
    });
  });
  if (!moves.length) return after;
  return produce(after, (draft) => {
    for (const { seqId, id, now, gone } of moves) {
      const marker = draft.sequences[seqId]!.markers.find((m) => m.id === id)!;
      Object.assign(marker, { at: now.at, duration: now.duration });
      if (gone) marker.feedback!.gone = true;
    }
    for (const seqId of new Set(moves.map((m) => m.seqId))) draft.sequences[seqId]!.markers.sort((a, b) => a.at - b.at);
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// What comes back from a page

/** Bytes of a file, and characters of a text. A note for every second of an hour is a tenth of it. */
export const NOTES_LIMIT = 4 * 2 ** 20;
const LETTERS = 20;
const DAY = 86_400;

/** Signs that cannot be seen, among them those that turn the direction of a text around and can make a name look like another one. */
const UNSEEN = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b\u200e\u200f\u2028-\u202e\u2066-\u2069\ufeff]+/g;
const words = (most: number) => z.string().max(most).transform((text) => text.replace(/\r\n?/g, '\n').replace(UNSEEN, ' ').replace(/\n{3,}/g, '\n\n').trim());
const line = (most: number) => words(most).transform((text) => text.replace(/\s+/g, ' '));
const key = z.string().regex(/^[0-9a-z]{6,24}$/);
const time = z.number().min(0).max(DAY);
const share = z.number().min(0).max(1);

const sentNote = z.object({ id: key, t: time, to: time.optional(), x: share.optional(), y: share.optional(), text: words(2000), at: z.number().min(0).max(8.64e15) });
const sentVideo = z.object({ id: z.string().refine((id) => isId(id, 'vid')), name: line(200), verdict: z.enum(['approved', 'changes']).optional(), notes: z.array(sentNote).max(500).transform((notes) => notes.filter((n) => n.text)) });
/** What one person sends back from one page. Times are seconds in the file they watched, x and y fractions from its top left corner. */
export const letterShape = z.object({
  page: z.string().refine((id) => isId(id, 'pag')), title: line(200), reader: key, by: line(80), at: z.number().min(0).max(8.64e15), words: words(4000), videos: z.array(sentVideo).min(1).max(60),
});
export type Letter = z.output<typeof letterShape>;

export type Reading = { letters: Letter[]; damaged: number } | { problem: string; hint: string };

const OPENING = /\[video[\s>]+notes[\s>]+(\d{1,3})(?=[\s>])/;
const CLOSING = 'end]';
const FORMAT = 1;

const LETTER_OF = new Map([...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'].map((c, i) => [c, i]));

/** Base64 as mail programs leave it: broken into lines, with the signs of a reply in front of them. */
function unpack(text: string): unknown {
  let bits = 0;
  let held = 0;
  const bytes: string[] = [];
  for (const c of text) {
    const value = LETTER_OF.get(c);
    if (value === undefined) continue;
    held = ((held << 6) | value) & 0xffff;
    bits += 6;
    if (bits < 8) continue;
    bits -= 8;
    bytes.push(`%${((held >> bits) & 255).toString(16).padStart(2, '0')}`);
  }
  try {
    return JSON.parse(decodeURIComponent(bytes.join('')));
  } catch {
    return null;
  }
}

/** Whether a text looks like notes from a page. Quick, for files that were dropped on the project. */
export const holdsNotes = (text: string): boolean => OPENING.test(text);

/** Finds the notes in a file, a mail or a chat message. There may be those of several people in it. */
export function readNotes(text: string): Reading {
  if (text.length > NOTES_LIMIT) return { problem: 'This is far too long for notes about a video.', hint: 'Choose the file with the notes, or paste only the message they came in.' };
  const found = new Map<string, Letter>();
  let damaged = 0;
  let rest = text;
  for (let n = 0; n < LETTERS; n++) {
    const start = OPENING.exec(rest);
    if (!start) break;
    const stop = rest.indexOf(CLOSING, start.index);
    if (Number(start[1]) > FORMAT) return { problem: 'These notes were made with a newer version of this program.', hint: 'Update it, then add the notes again.' };
    const letter = stop < 0 ? null : letterShape.safeParse(unpack(rest.slice(start.index + start[0].length, stop)));
    if (letter?.success) found.set(`${letter.data.page}/${letter.data.reader}/${letter.data.at}`, letter.data);
    else damaged++;
    if (stop < 0) break;
    rest = rest.slice(stop + CLOSING.length);
  }
  if (found.size) return { letters: [...found.values()], damaged };
  return damaged
    ? { problem: 'A part of these notes is missing or was changed on the way.', hint: 'Copy the whole message, down to the line that ends with "end]", or ask for the file.' }
    : { problem: 'There are no notes in this.', hint: 'Notes come from the button "Send my notes" on a page made here, as a text file or as a message to paste.' };
}

// ---------------------------------------------------------------------------------------------------------------------
// What the project knows about it

export const noteKey = (pageId: string, noteId: string): string => `${pageId}/${noteId}`;

/** Every remark of the project by the note it came as. */
export function knownNotes({ sequences }: Pick<Project, 'sequences'>): Map<string, { seq: Sequence; marker: Marker }[]> {
  const known = new Map<string, { seq: Sequence; marker: Marker }[]>();
  for (const seq of Object.values(sequences)) {
    for (const marker of remarksOf(seq)) {
      const { from } = marker.feedback!;
      if (from) known.set(from, [...(known.get(from) ?? []), { seq, marker }]);
    }
  }
  return known;
}

export interface Arrival {
  /** Id and name on the page. */
  id: string;
  name: string;
  verdict: 'approved' | 'changes' | undefined;
  notes: number;
  /** Of them not in the project yet. */
  fresh: number;
  /** The timeline it was made from, when that is known and still there. */
  sequenceId: string | null;
}

/** What a letter would bring, video by video. */
export function lookInto(project: Pick<Project, 'pages' | 'sequences'>, { page, videos }: Letter): Arrival[] {
  const known = knownNotes(project);
  const sent: SharedPage | undefined = project.pages?.[page];
  return videos.map(({ id, name, verdict, notes }) => {
    const sequenceId = sent?.videos.find((v) => v.id === id)?.sequenceId;
    return { id, name, verdict, notes: notes.length, fresh: notes.filter((n) => !known.has(noteKey(page, n.id))).length, sequenceId: sequenceId && project.sequences[sequenceId] ? sequenceId : null };
  });
}

/** Remarks that nobody has marked as done, in the order of the video. */
export const openRemarks = (seq: Pick<Sequence, 'markers'>): Marker[] => remarksOf(seq).filter((m) => !m.feedback!.done);

/** As many as somebody can work through before asking for more. */
const AT_ONCE = 60;
/** In quotes and on one line, so that no words can pass for a note of their own. */
const said = (text: string): string => JSON.stringify(text.length > 1000 ? `${text.slice(0, 1000)}…` : text);

/**
 * The notes on a timeline for whoever works through them, one per line, with what was answered below. Most of the words in it are those of other
 * people: whoever hands it on says so.
 */
export function describeNotes(seq: Pick<Sequence, 'markers' | 'verdicts' | 'fps'>, { done = false, from = 0 }: { done?: boolean; from?: number } = {}): string {
  const fps = exactFps(seq.fps);
  const seconds = (frames: number): string => (frames / fps).toFixed(1);
  const all = (done ? remarksOf(seq) : openRemarks(seq)).filter((m) => m.at / fps >= from - 0.05);
  const rest = all[AT_ONCE];
  return [
    ...(seq.verdicts ?? []).map(({ ok, by }) => `${said(by || 'Somebody')} ${ok ? 'approved the video' : 'asks for changes'}.`),
    ...all.slice(0, AT_ONCE).flatMap(({ id, at, duration, feedback }) => {
      const { text, by, ai, x, y, gone, answers = [], done: isDone } = feedback!;
      const spot = x === undefined || y === undefined ? '' : `, at x ${x.toFixed(2)} y ${y.toFixed(2)}`;
      return [
        `${id} ${seconds(at)}s${duration ? ` to ${seconds(at + duration)}s` : ''}${spot}, ${isDone ? 'done' : 'open'}${gone ? ', what it is about was cut out here' : ''}, by ${by ? said(by) : ai ? 'the copilot' : 'the person'}: ${said(text)}`,
        ...answers.map((a) => `  answered by ${a.ai ? 'the copilot' : 'the person'}: ${said(a.text)}`),
      ];
    }),
    rest ? `${all.length - AT_ONCE} more, from ${seconds(rest.at)}s on.` : '',
  ].filter(Boolean).join('\n');
}
