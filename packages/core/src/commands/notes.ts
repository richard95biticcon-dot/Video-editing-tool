/** Notes on moments of a video: made here, or sent back by the people a page was made for. */
import { z } from 'zod';
import { knownNotes, letterShape, noteKey, placesIn, stretchIn, type Letter } from '../notes';
import { exactFps, floorFrame } from '../time';
import { sequenceDuration } from '../timeline';
import type { Feedback, Footprint, Marker, Sequence, SharedPage, SharedVideo } from '../types';
import { command, CommandError, type CommandContext } from './define';
import { at } from './schemas';

export const NOTE_COLOR = '#ff8a4c';
/** The footprint of a long cut takes some room, and nobody answers to the fortieth page before. */
const MOST_PAGES = 40;

const id = z.string().max(40);
const frame = z.number().int().min(0);
/** Also read by the server, which keeps it with every export. */
export const footprintShape = z.object({
  fps: z.number().positive().max(240), from: frame, to: frame,
  clips: z.array(z.object({
    id, start: frame, duration: frame, of: id.optional(), rank: z.number().optional(), sourceIn: z.number().optional(), speed: z.number().optional(), reversed: z.boolean().optional(),
    ramp: z.array(z.object({ t: z.number(), speed: z.number() })).max(1000).optional(),
  })).max(50_000),
}) as z.ZodType<Footprint>;
export const pageShape = z.object({
  id, title: z.string().max(300), at: z.number(), videos: z.array(z.object({ id, name: z.string().max(300), sequenceId: id, footprint: footprintShape.optional() })).max(60),
}) as z.ZodType<SharedPage>;

const text = z.string().trim().min(1).max(2000);
const spot = z.number().min(-0.5).max(0.5);

interface Found {
  seq: Sequence;
  marker: Marker & { feedback: Feedback };
}

/** Notes are worked through across all timelines, so the open one does not matter. */
function findNote(ctx: CommandContext, noteId: string): Found {
  for (const seq of Object.values(ctx.project.sequences)) {
    const marker = seq.markers.find((m) => m.id === noteId);
    if (marker?.feedback) return { seq, marker: marker as Found['marker'] };
  }
  throw new CommandError(`There is no note "${noteId}".`, 'It may have been deleted. List the notes again.');
}

/** Sorting what is in order already would still count as a change. */
function inOrder({ markers }: Sequence): void {
  if (markers.some((m, i) => i > 0 && m.at < markers[i - 1]!.at)) markers.sort((a, b) => a.at - b.at);
}
/** Seconds from one moment to another, in frames. A stretch has at least one. */
const lasting = (from: number, to: number | null | undefined, fps: number): number => (to === undefined || to === null || to <= from ? 0 : Math.max(1, Math.round((to - from) * exactFps(fps))));

export interface Taken {
  added: number;
  /** Known before, and written differently now. */
  changed: number;
  known: number;
  /** Of the new ones: at another time than in the file they watched, and about something that is cut out. */
  moved: number;
  gone: number;
  /** About videos of which nobody said which timeline they are. */
  left: number;
  sequenceIds: string[];
}

/** Where a note belongs in the timeline of today. */
function placeFor(seq: Sequence, footprint: Footprint | undefined, { t, to }: Letter['videos'][number]['notes'][number]) {
  const then = footprint ?? { fps: seq.fps, from: 0, to: sequenceDuration(seq), clips: [] };
  const first = Math.min(then.from + floorFrame(t, then.fps), Math.max(then.from, then.to - 1));
  const duration = Math.min(lasting(t, to, then.fps), then.to - first);
  if (!footprint) return { at: first, duration, gone: false, moved: false };
  const place = stretchIn(placesIn(footprint, seq), first, duration);
  return { at: place.at, duration: place.duration, gone: place.gone ?? false, moved: !place.gone && place.at !== Math.round((first * exactFps(seq.fps)) / exactFps(then.fps)) };
}

function take(ctx: CommandContext, letter: Letter, timelines: Readonly<Record<string, string>>, done: Taken): void {
  const pages = (ctx.project.pages ??= {});
  const page = (pages[letter.page] ??= { id: letter.page, title: letter.title, at: letter.at, videos: [] });
  const before = page.answers?.find((a) => a.reader === letter.reader);
  // Files can arrive in any order. What an older one says about a note was put right by the newer one already.
  const newer = !before || letter.at > before.at;
  if (newer) page.answers = [...(page.answers ?? []).filter((a) => a !== before), { reader: letter.reader, by: letter.by, at: letter.at, words: letter.words }];
  for (const video of letter.videos) {
    let sent: SharedVideo | undefined = page.videos.find((v) => v.id === video.id);
    const seq = ctx.project.sequences[timelines[video.id] ?? sent?.sequenceId ?? ''];
    if (!seq) {
      done.left += video.notes.length;
      continue;
    }
    if (!sent) page.videos.push((sent = { id: video.id, name: video.name, sequenceId: seq.id }));
    sent.sequenceId = seq.id;
    done.sequenceIds.push(seq.id);
    const known = knownNotes(ctx.project);
    for (const note of video.notes) {
      const from = noteKey(letter.page, note.id);
      const place = placeFor(seq, sent.footprint, note);
      const said = { text: note.text, seen: note.t, ...(note.x === undefined || note.y === undefined ? {} : { x: note.x - 0.5, y: note.y - 0.5 }) };
      const old = known.get(from);
      if (!old) {
        seq.markers.push({
          id: ctx.newId('mrk'), at: place.at, duration: place.duration, name: '', color: NOTE_COLOR, kind: 'feedback',
          feedback: { ...said, by: letter.by, at: note.at, from, ...(place.gone ? { gone: true } : {}) },
        });
        done.added++;
        if (place.moved) done.moved++;
        if (place.gone) done.gone++;
        continue;
      }
      const same = old.every(({ marker: { feedback } }) => feedback!.text === note.text && feedback!.seen === note.t && feedback!.x === said.x && feedback!.y === said.y);
      if (same || !newer) {
        done.known++;
        continue;
      }
      for (const { marker } of old) {
        const { x: _x, y: _y, ...rest } = marker.feedback!;
        // Where it stands was found out once, and it has gone along with every edit since.
        if (rest.seen !== note.t) Object.assign(marker, { at: place.at, duration: place.duration });
        marker.feedback = { ...rest, ...said };
      }
      done.changed++;
    }
    inOrder(seq);
    if (video.verdict && newer) {
      const isSame = (v: { reader: string; pageId: string; by: string }) => v.reader === letter.reader || (v.pageId !== letter.page && v.by.toLowerCase() === letter.by.toLowerCase());
      if (!(seq.verdicts ?? []).some((v) => isSame(v) && v.at > letter.at)) seq.verdicts = [...(seq.verdicts ?? []).filter((v) => !isSame(v)), { ok: video.verdict === 'approved', by: letter.by, at: letter.at, pageId: letter.page, reader: letter.reader }];
    }
  }
}

export const noteCommands = [
  command({
    name: 'add_note', title: 'Add note', group: 'sequence',
    description: 'Writes a note on a moment of a sequence, for somebody to work through later: about one moment or, with `until`, a stretch, and with x and y about a spot in the picture. It stays with what it is about when the cut changes. For chapters, beats and plain marks use add_marker.',
    input: z.object({ at, until: at.optional(), text, x: spot.optional().describe('Fraction of the frame from its centre.'), y: spot.optional().describe('Downwards.'), sequenceId: z.string().optional().describe('Left out: the open sequence.') }),
    run(ctx, { at: from, until, text: said, x, y, sequenceId }) {
      const seq = sequenceId === undefined ? ctx.seq : ctx.project.sequences[sequenceId];
      if (!seq) throw new CommandError(`There is no sequence "${sequenceId}".`, 'Leave sequenceId out for the open one.');
      const marker: Marker = {
        id: ctx.newId('mrk'), at: floorFrame(from, seq.fps), duration: lasting(from, until, seq.fps), name: '', color: NOTE_COLOR, kind: 'feedback',
        feedback: { text: said, by: '', ...(ctx.actor === 'ai' ? { ai: true } : {}), at: ctx.now, ...(x === undefined || y === undefined ? {} : { x, y }) },
      };
      seq.markers.push(marker);
      inOrder(seq);
      return { noteId: marker.id };
    },
  }),

  command({
    name: 'set_note', title: 'Edit note', group: 'sequence',
    description: 'Works on notes, of any sequence: marks them as done or as open again, and writes a short answer under them that says what was changed or why not. A note that was written here can also get other words, another moment or another spot; the words of somebody else stay as they are. read_notes lists them.',
    input: z.object({
      noteIds: z.array(z.string()).min(1).max(500), done: z.boolean().optional(), answer: text.optional(), text: text.optional(), at: at.optional(), until: at.nullable().optional().describe('null: about one moment only.'),
      x: spot.nullable().optional().describe('null takes the spot away.'), y: spot.nullable().optional(),
    }),
    run(ctx, { noteIds, done, answer, text: said, at: from, until, x, y }) {
      for (const noteId of new Set(noteIds)) {
        const { seq, marker } = findNote(ctx, noteId);
        const { feedback } = marker;
        if (said !== undefined) {
          if (feedback.from) throw new CommandError('These are the words of somebody else, so they stay as they are.', 'Write an answer under it instead.');
          feedback.text = said;
        }
        if (done === true) feedback.done = true;
        else if (done === false) delete feedback.done;
        if (answer) feedback.answers = [...(feedback.answers ?? []), { text: answer, by: '', ...(ctx.actor === 'ai' ? { ai: true } : {}), at: ctx.now }];
        const start = from ?? marker.at / exactFps(seq.fps);
        if (from !== undefined) {
          marker.at = floorFrame(from, seq.fps);
          delete feedback.gone;
        }
        if (until !== undefined) marker.duration = lasting(start, until, seq.fps);
        if (x === null || y === null) {
          delete feedback.x;
          delete feedback.y;
        } else if (x !== undefined && y !== undefined) Object.assign(feedback, { x, y });
        inOrder(seq);
      }
      return { noteIds };
    },
  }),

  command({
    name: 'remove_notes', title: 'Delete notes', group: 'sequence',
    description: 'Deletes notes, of any sequence. Only when the person asks for it: what is finished is marked as done with set_note, so that it can still be looked up.',
    input: z.object({ noteIds: z.array(z.string()).min(1).max(2000) }),
    run(ctx, { noteIds }) {
      for (const noteId of new Set(noteIds)) {
        const { seq } = findNote(ctx, noteId);
        seq.markers = seq.markers.filter((m) => m.id !== noteId);
      }
      return { removed: noteIds.length };
    },
  }),

  command({
    name: 'take_notes', title: 'Add notes from others', group: 'sequence', ai: false,
    description: 'Puts what came back from a page on the timelines it was made from, at the moments that were watched.',
    input: z.object({ letters: z.array(letterShape).min(1).max(20), timelines: z.record(z.string(), z.string()).default({}) }),
    run(ctx, { letters, timelines }) {
      const done: Taken = { added: 0, changed: 0, known: 0, moved: 0, gone: 0, left: 0, sequenceIds: [] };
      for (const letter of [...letters].sort((a, b) => a.at - b.at)) take(ctx, letter, timelines, done);
      return { ...done, sequenceIds: [...new Set(done.sequenceIds)] };
    },
  }),

  command({
    name: 'keep_page', title: 'Remember a page', group: 'sequence', ai: false, undoable: false,
    description: 'Notes which timelines a page for somebody was made from, so that what comes back finds its place.',
    input: z.object({ page: pageShape }),
    run(ctx, { page }) {
      const { [page.id]: known, ...others } = ctx.project.pages ?? {};
      // Answers can be here before this is, and then somebody may have said which timeline a video is.
      const videos = page.videos.map((video) => ({ ...video, ...known?.videos.find((v) => v.id === video.id) }));
      const all = [...Object.values(others), { ...known, ...page, videos }].sort((a, b) => b.at - a.at);
      ctx.project.pages = Object.fromEntries(all.slice(0, MOST_PAGES).map((p) => [p.id, p]));
      return { pageId: page.id };
    },
  }),
];
