/** A caption written by hand: for a line that nobody wrote down, or where nobody speaks. */
import { z } from 'zod';
import { fillCaption } from '../captions';
import { seatCaptions } from '../captionSeat';
import { makeClip } from '../defaults';
import { pictureEnd } from '../musicFit';
import { framesToSeconds } from '../time';
import { clipEnd, insertClip, trimEdges } from '../timeline';
import { command, CommandError } from './define';
import { captionPresetId, captionTrack, styleCaptions } from './graphics';
import { at } from './schemas';

/** Seconds that a word takes to be read, and that a caption stays at least when there is room for it. */
const [PER_WORD, LEAST] = [0.4, 1];
/** Seconds. Nobody could read one that is there for less. */
const ROOM = 0.3;

export const captionByHandCommands = [
  command({
    name: 'add_caption', title: 'Add a caption', group: 'text',
    description: 'Writes one caption by hand, at a time where there is none: a line that the transcript missed, or words for a part in which nobody speaks. It looks like the others, which stay as they are, and begins the captions when there are none yet. Its words come one after the other over its whole time, set_word_times puts them on the voice. For everything that is said use add_captions, for many lines write_captions.',
    input: z.object({
      text: z.string().trim().min(1).max(400), at,
      duration: z.number().min(0.1).max(600).optional().describe('Seconds. Omit it for as long as the words take to be read. The next caption ends it in any case.'),
      preset: captionPresetId.optional().describe('The look, when it is the first caption. Later ones look like those that are there.'),
    }),
    run(ctx, { text, at: from, duration, preset }) {
      const track = captionTrack(ctx);
      styleCaptions(ctx, track, track.clips.length ? undefined : preset);
      const start = ctx.frames(from);
      const there = track.clips.find((c) => c.start <= start && clipEnd(c) > start);
      if (there) {
        const over = there.start + ctx.frames(there.caption?.words.at(-1)?.end ?? Infinity);
        if (there.start === start || over > start + 1) {
          throw new CommandError(`"${there.name}" is on the screen at ${ctx.at(start)}.`, ctx.actor === 'ai' ? `Change its words with edit_caption (${there.id}), or give a time after ${ctx.at(over)}.` : 'Change its words, or go to a moment between two captions.');
        }
        // Its words are over. It only stayed because nothing came after it.
        trimEdges(there, 0, start - clipEnd(there), ctx.fps);
      }
      const next = track.clips.find((c) => c.start > start)?.start;
      const end = pictureEnd(ctx.seq);
      const room = (next ?? (end > start ? end : Infinity)) - start;
      if (room < ctx.frames(ROOM)) throw new CommandError(`${next === undefined ? 'The video ends' : 'The next caption comes'} right after ${ctx.at(start)}, so nobody could read this one.`, 'Go to a moment with more room.');
      const words = text.split(/\s+/);
      const wanted = ctx.frames(duration ?? Math.max(LEAST, words.length * PER_WORD));
      const length = Math.min(wanted, room);
      if (duration !== undefined && length < wanted) ctx.note(`It ends at ${ctx.at(start + length)}, ${next === undefined ? 'with the video' : 'where the next caption begins'}.`);
      const clip = makeClip('caption', {
        id: ctx.clipId(), name: text, start, duration: length, origin: ctx.actor,
        caption: { words: fillCaption(words.map((word) => ({ text: word, start: 0, end: 0 })), framesToSeconds(length, ctx.fps)), style: {} },
      });
      insertClip(track, clip);
      seatCaptions(ctx.project, ctx.seq);
      return ctx.describe(clip.id);
    },
  }),
];
