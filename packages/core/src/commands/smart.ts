/** Edits that would take a person many small steps. They are still plain edits: visible, undoable and adjustable afterwards. */
import { z } from 'zod';
import { beatFrames } from '../beats';
import { clipSource, facesKnown } from '../faces';
import { jumpsOn, NEAR, smoothable } from '../jumps';
import { reframe } from '../reframe';
import { clipEnd, handles, splitClip, trimHead, trimTail } from '../timeline';
import { makeTransition } from '../transitions';
import { audibleClips, fillerRanges, mergeRanges, pauseRanges, sentences, timelineWords } from '../transcripts';
import type { Clip, Track } from '../types';
import { command, CommandError } from './define';
import { cutTime } from './edit';

export const smartCommands = [
  command({
    name: 'tighten_speech', title: 'Tighten speech', group: 'edit',
    description: 'Removes dead air and filler sounds (um, uh) from everything spoken on the timeline and closes the gaps on all tracks except music. Pauses come from the transcript, or from measured silence when there is none; filler removal needs a transcript.',
    input: z.object({
      maxPause: z.number().min(0.1).max(5).nullable().default(0.5).describe('Pauses longer than this are shortened. null leaves pauses alone.'),
      keep: z.number().min(0).max(1).default(0.1).describe('Seconds of breath left on each side of a cut.'),
      fillers: z.boolean().default(true),
      clipIds: z.array(z.string()).optional(),
    }),
    run(ctx, input) {
      const speaking = audibleClips(ctx.project, ctx.seq);
      if (!speaking.length) throw new CommandError('There is no audible speech on the timeline.');
      const known = speaking.filter(({ asset }) => ctx.transcripts[asset.id] || asset.silences);
      if (!known.length) throw new CommandError('The speech has not been analysed yet.', 'Transcribe it first.');
      const words = timelineWords(ctx.project, ctx.seq, ctx.transcripts).filter((w) => !input.clipIds || input.clipIds.includes(w.clipId));
      const pauses = input.maxPause === null ? [] : pauseRanges(ctx.project, ctx.seq, ctx.transcripts, { minSeconds: input.maxPause, padding: Math.min(input.keep, input.maxPause / 2), ...(input.clipIds ? { clipIds: input.clipIds } : {}) });
      const fillers = input.fillers ? fillerRanges(words) : [];
      const ranges = mergeRanges([...pauses, ...fillers]);
      if (!ranges.length) {
        ctx.note('Nothing to remove; the speech is already tight.');
        return { cuts: 0, pauses: 0, fillers: 0, removedSeconds: 0 };
      }
      return { ...cutTime(ctx, ranges), pauses: pauses.length, fillers: fillers.length };
    },
  }),

  command({
    name: 'cut_words', title: 'Cut words', group: 'edit',
    description: 'Removes spoken words from the edit wherever they are heard, and closes up. This is editing by transcript: give the media id and the first and last word numbers shown by get_transcript. Prefer it over delete_ranges for speech, because the cuts land exactly between words.',
    input: z.object({ words: z.array(z.object({ assetId: z.string(), from: z.number().int().min(0), to: z.number().int().min(0).describe('Last word to remove, inclusive.') })).min(1).max(500) }),
    run(ctx, input) {
      const spoken = timelineWords(ctx.project, ctx.seq, ctx.transcripts);
      const doomed = spoken.map((w) => input.words.some((r) => r.assetId === w.assetId && w.index >= r.from && w.index <= r.to));
      const ranges = spoken.flatMap((word, i) => {
        if (!doomed[i]) return [];
        const before = spoken[i - 1];
        const after = spoken[i + 1];
        // Take the pause on one side along with the word, or the edit would keep two breaths in a row.
        const start = before && !doomed[i - 1] && before.clipId === word.clipId ? Math.max(before.end, word.start - 0.06) : word.start;
        const end = after && after.clipId === word.clipId ? (doomed[i + 1] ? after.start : Math.max(word.end, after.start - 0.06)) : word.end;
        return [{ start, end }];
      });
      if (!ranges.length) throw new CommandError('Those words are not on the timeline.', 'Call get_transcript for the words that are currently in the edit.');
      return { words: ranges.length, ...cutTime(ctx, mergeRanges(ranges)) };
    },
  }),

  command({
    name: 'auto_reframe', title: 'Auto reframe', group: 'clip',
    description: 'Keeps the person in shot when footage is wider or taller than the frame, by panning to follow the face. Uses the face track measured on the media (analyze_media tool). Works on video clips with fit "cover".',
    input: z.object({ clipIds: z.array(z.string()).optional().describe('Omit for every video clip on the sequence.'), subject: z.number().int().min(0).max(5).default(0).describe('0 = most prominent face, 1 = the next.'), zoom: z.number().min(1).max(3).default(1) }),
    run(ctx, input) {
      const targets = input.clipIds ? input.clipIds.map((id) => ctx.clip(id)) : ctx.editableTracks().flatMap((track) => track.clips.filter((c) => c.kind === 'video' && !c.front).map((clip) => ({ track, clip })));
      let done = 0;
      const missing = new Set<string>();
      for (const { clip } of targets) {
        const asset = clip.assetId ? ctx.project.assets[clip.assetId] : undefined;
        if (!asset || clip.kind !== 'video') continue;
        if (!facesKnown(asset, [clipSource(clip, ctx.fps)])) { missing.add(`${asset.id} (${asset.name})`); continue; }
        const keys = reframe(clip, asset, ctx.seq, { subject: input.subject, zoom: input.zoom });
        clip.fit = 'cover';
        clip.transform.scale = input.zoom;
        for (const axis of ['x', 'y'] as const) {
          const track = keys[axis];
          delete clip.keyframes[`transform.${axis}`];
          clip.transform[axis] = track[0]?.v ?? 0;
          if (track.length > 1) clip.keyframes[`transform.${axis}`] = track;
        }
        done++;
      }
      if (!done) throw new CommandError(missing.size ? `No face data for ${[...missing].join(', ')}.` : 'There are no video clips to reframe.', missing.size ? 'Run the analyze_media tool on it first, or frame it by hand with set_clip x and y.' : '');
      if (missing.size) ctx.note(`Skipped media without face data: ${[...missing].join(', ')}.`);
      return { reframed: done };
    },
  }),

  command({
    name: 'punch_ins', title: 'Punch-ins', group: 'clip',
    description: 'Alternates a slightly tighter crop from one talking-head cut to the next, which hides jump cuts and keeps a static shot alive. With splitSentences it also cuts at sentence starts to create the changes.',
    input: z.object({ clipIds: z.array(z.string()).optional(), strength: z.number().min(0.2).max(2).default(1), splitSentences: z.boolean().default(false), minSeconds: z.number().min(0.5).max(20).default(2.5) }),
    run(ctx, input) {
      const targets = audibleClips(ctx.project, ctx.seq).filter(({ clip, track }) => clip.kind === 'video' && ctx.canEdit(track) && (!input.clipIds || input.clipIds.includes(clip.id)));
      if (!targets.length) throw new CommandError('No talking video clips found.', 'Punch-ins need video clips with audible sound.');
      if (input.splitSentences) {
        const wanted = new Set(targets.map((t) => t.clip.id));
        const starts = sentences(timelineWords(ctx.project, ctx.seq, ctx.transcripts).filter((w) => wanted.has(w.clipId))).map((s) => s.start);
        const gap = ctx.frames(input.minSeconds);
        for (const track of new Set(targets.map((t) => t.track))) {
          let last = -Infinity;
          for (const start of starts) {
            const frame = Math.max(0, ctx.frames(start) - 1);
            const clip = track.clips.find((c) => frame > c.start && frame < clipEnd(c));
            if (!clip || !(wanted.has(clip.id)) || frame - Math.max(last, clip.start) < gap || clipEnd(clip) - frame < gap / 2) continue;
            const right = splitClip(track, clip, frame, ctx.fps, ctx.clipId)!;
            wanted.add(right.id);
            last = frame;
          }
        }
        targets.length = 0;
        for (const track of ctx.editableTracks()) for (const clip of track.clips) if (wanted.has(clip.id)) targets.push({ clip, track, asset: ctx.project.assets[clip.assetId!]! });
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

