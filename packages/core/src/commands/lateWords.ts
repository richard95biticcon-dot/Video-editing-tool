/** Words that somebody added to a transcript afterwards, on the captions that were there before them. */
import { z } from 'zod';
import { seatCaptions } from '../captionSeat';
import { dresser } from '../dress';
import { timelineWords, type TimelineWord } from '../transcripts';
import type { CaptionContent, Track } from '../types';
import { voicedCaptions } from '../voiced';
import { command, type CommandContext } from './define';
import { captionWord, layWorn, wornWords, type WornWord } from './graphics';

/** Seconds. Words that are closer than this are said in one go. */
const AT_ONCE = 0.45;

/** Words that follow each other in the recording and on the timeline. */
function runsOf(words: readonly TimelineWord[]): TimelineWord[][] {
  const out: TimelineWord[][] = [];
  for (const word of words) {
    const last = out.at(-1)?.at(-1);
    if (last && last.clipId === word.clipId && word.index === last.index + 1) out.at(-1)!.push(word);
    else out.push([word]);
  }
  return out;
}

/** The captions beside them are laid again with them, so that a sentence does not fall into pieces. */
function layAmong(ctx: CommandContext, track: Track, words: readonly TimelineWord[]): void {
  const voiced = voicedCaptions(ctx.project, ctx.seq, ctx.transcripts);
  const dress = dresser(ctx.project, ctx.transcripts);
  for (const run of runsOf(words)) {
    const [from, to] = [run[0]!.start, run.at(-1)!.end];
    const beside = track.clips.filter((clip) => {
      if (!clip.caption || !voiced(clip)) return false;
      const worn = wornWords([clip], ctx.fps);
      return worn[0]!.start < to + AT_ONCE && worn.at(-1)!.end > from - AT_ONCE;
    });
    const content: CaptionContent = { words: run.map((w) => captionWord(w, 0)), style: {} };
    dress(content);
    const late = content.words.map((word): WornWord => ({ text: word.text, start: word.start, end: word.end, word, style: beside[0]?.caption?.style ?? {}, ...(content.speaker ? { speaker: content.speaker } : {}) }));
    const all = [...wornWords(beside, ctx.fps), ...late].sort((a, b) => a.start - b.start);
    track.clips = track.clips.filter((c) => !beside.includes(c));
    const at = ctx.frames(all[0]!.start);
    layWorn(ctx, track, all, track.clips.find((c) => c.start > at)?.start);
  }
}

export const lateWordCommands = [
  command({
    name: 'caption_late_words', title: 'Add captions', group: 'text', ai: false,
    description: 'Puts words that a transcript got later on the captions of every timeline on which they are heard. The other captions stay as they are.',
    input: z.object({ words: z.array(z.object({ assetId: z.string(), from: z.number().int().min(0), to: z.number().int().min(0) })).min(1).max(500) }),
    run(ctx, { words }) {
      const open = ctx.project.activeSequenceId;
      const isLate = (w: TimelineWord): boolean => words.some((r) => r.assetId === w.assetId && w.index >= r.from && w.index <= r.to);
      let timelines = 0;
      for (const { id } of Object.values(ctx.project.sequences)) {
        ctx.project.activeSequenceId = id;
        const track = ctx.seq.tracks.find((t) => t.role === 'captions' && ctx.canEdit(t) && t.captionStyle && t.clips.some((c) => c.caption?.words.some((w) => w.ref)));
        const late = track ? timelineWords(ctx.project, ctx.seq, ctx.transcripts).filter(isLate) : [];
        if (!track || !late.length) continue;
        layAmong(ctx, track, late);
        seatCaptions(ctx.project, ctx.seq);
        timelines++;
      }
      ctx.project.activeSequenceId = open;
      return { timelines };
    },
  }),
];
