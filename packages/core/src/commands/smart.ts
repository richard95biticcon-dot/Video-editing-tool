/** Edits that would take a person many small steps. They are still plain edits: visible, undoable and adjustable afterwards. */
import { z } from 'zod';
import { beatFrames } from '../beats';
import { mainTrack } from '../closed';
import { saidOn, type Said } from '../elsewhere';
import { GLIMPSE, shotStarts, SLIP, withoutGlimpses } from '../glimpses';
import { jumpsOn, NEAR, smoothable } from '../jumps';
import { cutOf } from '../paper';
import { seenWith } from '../splitScreen';
import { clipEnd, handles, sourceTimeAt, splitClip, trimHead, trimTail } from '../timeline';
import { makeTransition } from '../transitions';
import { audibleClips, clipsHeard, fillerRanges, mergeRanges, pausesOn, sentences, timelineWords, withPause } from '../transcripts';
import type { Clip, Track } from '../types';
import { command, CommandError, editableBy, inSteps, type CommandContext } from './define';
import { cutTime } from './edit';

/** Shots of somebody who talks: films with their own sound, and cameras whose sound comes from a recorder that is tied to them. */
export function talkingShots(ctx: CommandContext): { clip: Clip; track: Track }[] {
  const heard = audibleClips(ctx.project, ctx.seq);
  const own = new Set(heard.map((h) => h.clip.id));
  const beside = new Set(heard.flatMap(({ clip, track }) => (track.kind === 'audio' && clip.linkId ? clip.linkId : [])));
  return ctx.editableTracks().flatMap((track) => track.clips.flatMap((clip) => (clip.kind === 'video' && clip.enabled && (own.has(clip.id) || beside.has(clip.linkId ?? '')) ? [{ clip, track }] : [])));
}

/** A picture that shares the frame with another one would grow over it. */
export const fillsFrame = (ctx: CommandContext, clip: Clip): boolean => seenWith(ctx.seq, clip).length < 2;

/** Cuts words out of the open timeline, wherever they are heard on it, with the silence beside them. */
function cutSaid(ctx: CommandContext, words: readonly Said[]): { words: number; cuts: number; removedSeconds: number; cut: string[]; timelines?: { sequenceId: string; name: string; removedSeconds: number }[] } {
  const spoken = timelineWords(ctx.project, ctx.seq, ctx.transcripts);
  const pieces: { from: number; to: number }[] = [];
  spoken.forEach((word, i) => {
    if (!words.some((r) => r.assetId === word.assetId && word.index >= r.from && word.index <= r.to)) return;
    const last = pieces.at(-1);
    // What stands between two clips, such as a shot without words, stays.
    if (last?.to === i - 1 && spoken[last.to]!.clipId === word.clipId) last.to = i;
    else pieces.push({ from: i, to: i });
  });
  if (!pieces.length) throw new CommandError('Those words are not on the timeline.', ctx.actor === 'ai' ? 'Call get_transcript for the words that are currently in the edit.' : 'They were cut out before.');
  const clips = new Map(ctx.seq.tracks.flatMap((t) => t.clips).map((c) => [c.id, { start: ctx.seconds(c.start), end: ctx.seconds(clipEnd(c)) }]));
  const said = ({ from, to }: { from: number; to: number }) => spoken.slice(from, to + 1).map((w) => w.text.trim());
  const cut = pieces.map((piece) => said(piece)).map((list) => (list.length > 12 ? [...list.slice(0, 6), '…', ...list.slice(-5)] : list).join(' '));
  return {
    words: pieces.reduce((sum, { from, to }) => sum + to - from + 1, 0),
    ...cutTime(ctx, withoutGlimpses(ctx.project, ctx.seq, ctx.transcripts, mergeRanges(pieces.map((piece) => cutOf(spoken, piece, clips))))),
    // So that a number that was read wrongly is seen at once.
    cut: cut.length > 8 ? [...cut.slice(0, 8), `and ${cut.length - 8} more`] : cut,
  };
}

export const smartCommands = [
  command({
    name: 'tighten_speech', title: 'Tighten speech', group: 'edit',
    description: 'Removes dead air and filler sounds (um, uh) from everything spoken on the timeline and closes the gaps on all tracks except music. Pauses come from the transcript, or from measured silence when there is none; filler removal needs a transcript. A laugh, a cheer or a clap between the words is no pause and stays, with a breath around it. A cut a few frames beside a change of camera moves onto it, once analyze_media found where the camera changes ("scenes").',
    input: z.object({
      maxPause: z.number().min(0.1).max(5).nullable().default(0.5).describe('Pauses longer than this are shortened. null leaves pauses alone.'),
      keep: z.number().min(0).max(1).default(0.1).describe('Seconds of breath left on each side of a cut.'),
      fillers: z.boolean().default(true),
      reactions: z.boolean().default(false).describe('Cuts what is heard between the words as well, as if it were a pause: laughs, cheers and claps, but also a line that the transcriber missed.'),
      clipIds: z.array(z.string()).optional(),
    }),
    run(ctx, input) {
      const speaking = audibleClips(ctx.project, ctx.seq);
      if (!speaking.length) throw new CommandError('There is no audible speech on the timeline.');
      const known = speaking.filter(({ asset }) => ctx.transcripts[asset.id] || asset.silences);
      if (!known.length) throw new CommandError('The speech has not been analysed yet.', 'Transcribe it first.');
      const words = timelineWords(ctx.project, ctx.seq, ctx.transcripts).filter((w) => !input.clipIds || input.clipIds.includes(w.clipId));
      const found = input.maxPause === null ? [] : pausesOn(ctx.project, ctx.seq, ctx.transcripts, {
        minSeconds: input.maxPause, padding: Math.min(input.keep, input.maxPause / 2), reactions: input.reactions, ...(input.clipIds ? { clipIds: input.clipIds } : {}),
      });
      const pauses = found.filter((p) => !p.meant);
      const kept = found.length - pauses.length;
      const fillers = input.fillers ? fillerRanges(words) : [];
      const ranges = withoutGlimpses(ctx.project, ctx.seq, ctx.transcripts, mergeRanges([...pauses, ...fillers]), input.reactions);
      if (!ranges.length) {
        ctx.note(kept ? 'Nothing to remove; the pauses that are left are meant.' : 'Nothing to remove; the speech is already tight.');
        return { cuts: 0, pauses: 0, fillers: 0, kept, removedSeconds: 0 };
      }
      return { ...cutTime(ctx, ranges), pauses: pauses.length, fillers: fillers.length, kept };
    },
  }),

  command({
    name: 'keep_pauses', title: 'Keep pauses', group: 'edit',
    description: 'Marks pauses in the speech as meant, such as the silence after a punchline or before an answer that is hard to give. tighten_speech and the clips made from the recording leave them alone from then on, on every timeline.',
    input: z.object({
      at: z.array(z.number().min(0)).min(1).max(500).describe('For each pause a second on the timeline inside it.'),
      keep: z.boolean().default(true).describe('false: it may be shortened again.'),
    }),
    run(ctx, input) {
      const all = pausesOn(ctx.project, ctx.seq, ctx.transcripts, { minSeconds: 0, padding: 0, reactions: true });
      const wanted = [...new Set(input.at.map((second) => {
        const pause = all.find((p) => second >= p.start - 0.02 && second <= p.end + 0.02);
        if (!pause) throw new CommandError(`Nobody pauses at ${Math.round(second * 100) / 100} seconds.`, ctx.actor === 'ai' ? 'Somebody speaks there, or nobody in this clip does. get_transcript says when the words end and begin.' : 'Somebody speaks there, or it is a shot without words, which stays anyway.');
        return pause;
      }))];
      const seconds = (ctx.project.pauses ??= {});
      const heard = clipsHeard(ctx.project, ctx.seq, ctx.transcripts).map(({ clip }) => clip);
      for (const { start, end } of wanted) {
        for (const clip of heard) {
          const [from, to] = [Math.max(ctx.frames(start), clip.start), Math.min(ctx.frames(end), clipEnd(clip))];
          if (to <= from) continue;
          const id = clip.assetId!;
          const [a, b] = [from, to - 1].map((frame) => sourceTimeAt(clip, frame - clip.start, ctx.fps)).sort((x, y) => x - y) as [number, number];
          const others = (seconds[id] ?? []).filter((at) => at < a - SLIP || at > b + SLIP);
          if (input.keep) seconds[id] = withPause(others, (a + b) / 2);
          else if (others.length) seconds[id] = others;
          else delete seconds[id];
        }
      }
      return { pauses: wanted.length, seconds: Math.round(wanted.reduce((sum, p) => sum + p.end - p.start, 0) * 10) / 10 };
    },
  }),

  inSteps({
    name: 'cut_words', title: 'Cut words', group: 'edit',
    description: 'Removes spoken words, sentences or whole parts wherever they are heard, with the silence beside them, and closes up. Give the media id and the first and last word numbers shown by get_transcript. Better than delete_ranges for speech: the cuts land exactly between words. The headline of a clip stays at its start. To bring words back, make the clip beside the cut longer with trim_clip.',
    input: z.object({
      words: z.array(z.object({ assetId: z.string(), from: z.number().int().min(0), to: z.number().int().min(0).describe('Last word to remove, inclusive.') })).min(1).max(500),
      everywhere: z.boolean().default(false).describe('From every timeline, for something that must not be said any more.'),
    }),
    steps(step, { words, everywhere }) {
      if (!everywhere) return step.edit((ctx) => cutSaid(ctx, words));
      const open = step.project.activeSequenceId;
      const all = saidOn(step.project, words, step.transcripts, editableBy(step.actor)).sort((a, b) => +(b.seq.id === open) - +(a.seq.id === open));
      if (!all.length) throw new CommandError('Those words are not on any timeline.', 'They were cut out before.');
      const found = all.filter((place) => !place.held);
      const kept = all.flatMap(({ seq, held }) => (held ? `"${seq.name}"` : []));
      const some = (names: string[]) => (names.length > 5 ? `${names.length} videos` : names.join(' and '));
      const locked = step.actor === 'ai' ? 'locked or protected from AI edits' : 'locked';
      if (!found.length) throw new CommandError(`They are said on tracks that are ${locked}.`, `Unlock "${all[0]!.held!}"${kept.length > 1 ? ' and the tracks like it' : ''} in ${kept.slice(0, 5).join(', ')} first.`);
      if (kept.length) step.notes.push(`Still said in ${some(kept)}, on a track that is ${locked}.`);
      const cuts = found.map((place) => step.edit((ctx) => {
        ctx.project.activeSequenceId = place.seq.id;
        return { sequenceId: place.seq.id, name: place.seq.name, ...cutSaid(ctx, place.words) };
      }));
      step.edit((ctx) => { ctx.project.activeSequenceId = open; });
      const empty = found.flatMap(({ seq }) => (mainTrack(step.project.sequences[seq.id]!)?.clips.length ? [] : `"${seq.name}"`));
      if (empty.length) step.notes.push(`There is no film left in ${some(empty)}.`);
      const sum = (key: 'words' | 'cuts' | 'removedSeconds') => cuts.reduce((all, c) => all + c[key], 0);
      return { words: sum('words'), cuts: sum('cuts'), removedSeconds: Math.round(sum('removedSeconds') * 1000) / 1000, cut: cuts[0]!.cut, timelines: cuts.map(({ sequenceId, name, removedSeconds }) => ({ sequenceId, name, removedSeconds })) };
    },
  }),

  command({
    name: 'punch_ins', title: 'Punch-ins', group: 'clip',
    description: 'Alternates a slightly tighter crop from one talking-head cut to the next, which hides jump cuts and keeps a static shot alive. With splitSentences it also cuts at sentence starts to create the changes.',
    input: z.object({ clipIds: z.array(z.string()).optional(), strength: z.number().min(0.2).max(2).default(1), splitSentences: z.boolean().default(false), minSeconds: z.number().min(0.5).max(20).default(2.5) }),
    run(ctx, input) {
      const speaking = talkingShots(ctx).filter(({ clip }) => !input.clipIds || input.clipIds.includes(clip.id));
      const targets = speaking.filter(({ clip }) => fillsFrame(ctx, clip));
      if (!targets.length) throw new CommandError(speaking.length ? 'Every talking clip here is one of two pictures at once, or of more.' : 'No talking video clips found.', speaking.length ? 'Punch-ins are for clips that fill the frame by themselves.' : 'Punch-ins need video clips with audible sound.');
      if (input.splitSentences) {
        const wanted = new Set(targets.map((t) => t.clip.id));
        const links = new Set(targets.flatMap((t) => t.clip.linkId ?? []));
        const voices = ctx.editableTracks().filter((t) => t.kind === 'audio');
        const says = new Set([...wanted, ...voices.flatMap((t) => t.clips.flatMap((c) => (links.has(c.linkId ?? '') ? c.id : [])))]);
        const starts = sentences(timelineWords(ctx.project, ctx.seq, ctx.transcripts).filter((w) => says.has(w.clipId))).map((s) => s.start);
        const gap = ctx.frames(input.minSeconds);
        const shots = shotStarts(ctx.project, ctx.seq);
        for (const track of new Set(targets.map((t) => t.track))) {
          let last = -Infinity;
          for (const start of starts) {
            const said = Math.max(0, ctx.frames(start) - 1);
            // Beside a change of camera, a change of size a few frames earlier or later would only flicker.
            const frame = shots.find((at) => Math.abs(at - said) < ctx.frames(GLIMPSE)) ?? said;
            const clip = track.clips.find((c) => frame > c.start && frame < clipEnd(c));
            if (!clip || !(wanted.has(clip.id)) || frame - Math.max(last, clip.start) < gap || clipEnd(clip) - frame < gap / 2) continue;
            const { linkId } = clip;
            const right = splitClip(track, clip, frame, ctx.fps, ctx.clipId)!;
            wanted.add(right.id);
            // Its sound is cut with it, so that every piece keeps its own.
            for (const t of linkId ? voices : []) for (const sound of t.clips.filter((c) => c.linkId === linkId)) splitClip(t, sound, frame, ctx.fps, ctx.clipId);
            last = frame;
          }
        }
        targets.length = 0;
        for (const track of ctx.editableTracks()) for (const clip of track.clips) if (wanted.has(clip.id)) targets.push({ clip, track });
      }
      let changed = 0;
      // Along each track by itself: a cutaway with sound in between must not break the rhythm.
      for (const track of new Set(targets.map((t) => t.track))) {
        let tight = false;
        let previous: Clip | null = null;
        for (const { clip } of targets.filter((t) => t.track === track).sort((a, b) => a.clip.start - b.clip.start)) {
          if (previous && previous.assetId !== clip.assetId) tight = false;
          if (tight) {
            clip.motionLoop = { id: 'punch-in', duration: clip.duration, strength: input.strength };
            changed++;
          } else if (clip.motionLoop?.id === 'punch-in') delete clip.motionLoop;
          tight = !tight;
          previous = clip;
        }
      }
      return { clips: targets.length, punchedIn: changed };
    },
  }),

  command({
    name: 'smooth_jumps', title: 'Smooth the jumps', group: 'clip',
    description: 'Puts a smooth cut on every jump inside one shot, where a pause, a filler word or a sentence was cut out of a recording: whoever moved glides across instead of jumping. Finds them by itself and leaves everything else alone: cuts to another shot, cuts with a change of size (punch_ins) and cuts with a transition. Works best where the person and the camera stay in place; for busy, handheld pictures punch_ins is the better choice.',
    input: z.object({
      clipIds: z.array(z.string()).optional().describe('Only the jumps between these clips. Omit for the whole timeline.'),
      seconds: z.number().min(0.08).max(1).default(0.25), within: z.number().min(0.1).max(3600).default(NEAR).describe('Seconds of the recording that may be missing at a jump. After longer, people sit differently and it shows.'),
    }),
    run(ctx, input) {
      const jumps = ctx.editableTracks().filter((t) => t.kind === 'video').flatMap((t) => jumpsOn(t, ctx.project.assets, ctx.fps, Infinity)).filter(({ from, to }) => !input.clipIds || (input.clipIds.includes(from.id) && input.clipIds.includes(to.id)));
      const near = jumps.filter((j) => j.missing <= input.within);
      if (!near.length) throw new CommandError(jumps.length ? `More than ${input.within} s of the recording are missing at every jump.` : 'No jumps were found.', jumps.length ? 'Allow more with within, or hide them with punch_ins.' : 'A jump is a cut between two parts of one shot, without a change of size.');
      const open = smoothable(near);
      if (!open.length) throw new CommandError('Every jump there has a transition of its own already.', 'Take it off first: set_transition with type null.');
      for (const { to } of open) to.transitionIn = makeTransition('smooth', Math.max(2, ctx.frames(input.seconds)));
      return { smoothed: open.length, jumps: jumps.length };
    },
  }),

  command({
    name: 'snap_cuts_to_beat', title: 'Cut to the beat', group: 'edit',
    description: 'Nudges the cuts on a track onto the nearest beat of the music. Needs music with detected beats on the timeline. Do not use it on the track that carries speech.',
    input: z.object({ trackId: z.string().optional().describe('Defaults to the B-roll track, else the main track.'), within: z.number().min(0.05).max(1.5).default(0.4).describe('How far a cut may move, seconds.'), every: z.number().int().min(1).max(8).default(1).describe('2 = every other beat.') }),
    run(ctx, input) {
      const beats = beatFrames(ctx.project, ctx.seq, input.every);
      if (!beats.length) throw new CommandError('No beats found on the timeline.', 'Add music, then run the analyze_media tool on it to detect its beats.');
      const track = input.trackId ? ctx.track(input.trackId) : (ctx.seq.tracks.find((t) => t.role === 'broll' && t.clips.length > 1) ?? ctx.seq.tracks.find((t) => t.role === 'main'));
      if (!track || track.clips.length < 2) throw new CommandError('That track has no cuts to move.');
      ctx.assertEditable(track);
      const limit = ctx.frames(input.within);
      const room = (c: Clip) => handles(c, c.assetId ? ctx.project.assets[c.assetId] : undefined, ctx.fps);
      let moved = 0;
      let last = 0;
      for (let i = 1; i < track.clips.length; i++) {
        const left = track.clips[i - 1]!;
        const right = track.clips[i]!;
        if (clipEnd(left) !== right.start) continue;
        const nearest = beats.reduce((best, b) => (Math.abs(b - right.start) < Math.abs(best - right.start) ? b : best));
        const delta = Math.min(room(left).tail, right.duration - 1, Math.max(-(left.duration - 1), -room(right).head, nearest - right.start));
        if (!delta || Math.abs(nearest - right.start) > limit || right.start + delta <= last) continue;
        trimTail(left, delta, ctx.fps);
        trimHead(right, delta, ctx.fps);
        last = right.start;
        moved++;
      }
      return { cuts: track.clips.length - 1, moved };
    },
  }),
];

