/** Edits for recordings of the same event: lining them up, one cut from several cameras, and changing the camera by hand. */
import { z } from 'zod';
import type { Match } from '../align';
import { frameLike } from '../cameras';
import { isKeptClosed } from '../closed';
import { makeClip, makeSequence, numbered } from '../defaults';
import { shotsBeside, standIns, STAYS } from '../besides';
import { seatCaptions } from '../captionSeat';
import { jumpsOn, MOVED, smoothable, type Jump } from '../jumps';
import { MOST_AT_ONCE, pictureSize, showInstead, splitOf, standsAlone } from '../splitScreen';
import { exactFps } from '../time';
import { clipEnd, insertClip, positionOfSourceTime, removeClip, sourceSpan, splitClip, trimHead, withPartners } from '../timeline';
import { alongside, knownMatch, noteShown, noteTogether, ranWith } from '../together';
import type { Asset, Clip, Ran, Track } from '../types';
import { clone } from '../util';
import { cutOut, filmedWith, framesOf, listed, lookFor, ranDuring, sayMissing, showBeside, showOnly, within } from './atOnce';
import { cutLinked, keepSound, laneFor, onPicture, ownEffects, usualColors } from './cameraClips';
import { command, CommandError, type CommandContext } from './define';
import { frameOthers } from './framing';
import { at } from './schemas';
import { holdWords } from './seam';
import { letVoicesLead } from './voiceFirst';

const pace = z.number().min(0.9).max(1.1).default(1).describe('Seconds of the first recording that go by in one second of this one.');

const bareName = (name: string): string => name.replace(/\.\w{2,4}$/, '');

/** The clip as if it went on for as long as another recording, so that one beside it can keep its full length. */
function stretched(ctx: CommandContext, clip: Clip, other: Clip, { offset, pace }: Pick<Match, 'offset' | 'pace'>): Clip {
  const rate = exactFps(ctx.fps);
  const start = Math.round(clip.start + (offset + other.sourceIn * pace - clip.sourceIn) * rate);
  return { ...clone(clip), start, sourceIn: clip.sourceIn + (start - clip.start) / rate, duration: Math.max(1, Math.round(sourceSpan(other, ctx.fps) * pace * rate)) };
}

const isPlain = (clip: Clip): boolean => clip.speed === 1 && !clip.ramp && !clip.reversed;

/**
 * Gives pieces of a sound recorder the pictures of the cameras that ran beside it: whoever speaks, shot after shot on the main track, each linked to its
 * piece of the sound. Other sounds stay without one. `middle` are the pictures that show their middle, because nobody has looked for faces in them yet.
 */
export function filmSounds(ctx: CommandContext, clipIds: readonly string[]): { pictures: Clip[]; middle: Clip[] } {
  const rate = exactFps(ctx.fps);
  const main = ctx.seq.tracks.find((t) => t.role === 'main')!;
  const played = clipIds.map((id) => ctx.clip(id).clip).map((c) => ({ assetId: c.assetId!, from: c.sourceIn, start: c.start / rate, end: clipEnd(c) / rate }));
  const shots = shotsBeside(ctx.project, ctx.transcripts, played).map(({ assetId, start, end }) => ({ camera: ctx.asset(assetId), start: Math.round(start * rate), end: Math.round(end * rate) }));
  const laid: string[] = [];
  for (const id of clipIds) {
    const { clip, track } = ctx.clip(id);
    let sound: Clip | null = clip;
    for (const { camera, start, end } of shots) {
      if (!sound || end <= sound.start || start >= clipEnd(sound)) continue;
      const rest: Clip | null = splitClip(track, sound, end, ctx.fps, ctx.clipId);
      const like = makeClip('video', { id: ctx.clipId(), name: camera.name, assetId: camera.id, start: sound.start, duration: 1, origin: ctx.actor });
      const picture = alongside(sound, like, knownMatch(ctx.project, sound.assetId!, camera.id)!, camera.duration, ctx.fps);
      if (picture) {
        picture.audio.muted = true;
        picture.linkId = sound.linkId = ctx.newId('lnk');
        insertClip(main, onPicture(picture, camera));
        laid.push(picture.id);
      }
      sound = rest;
    }
  }
  const pictures = laid.map((id) => ctx.clip(id).clip);
  return { pictures, middle: frameOthers(ctx, pictures, new Set(laid)) };
}

/**
 * Puts what another camera filmed at the same moment in place of clips, as far as they lie between two frames. `missing` are the names of those it did not
 * run with, `middle` those that show the middle of their picture, because nobody has looked for faces in it yet.
 */
export function showOther(ctx: CommandContext, camera: Asset, clipIds: readonly string[], start = 0, end = Infinity): Shown {
  const shown: string[] = [];
  const [missing, full] = [new Set<string>(), new Set<string>()];
  const usual = usualColors(ctx.seq);
  for (const id of clipIds) {
    const place = ctx.clip(id);
    let { clip } = place;
    if (clip.assetId === camera.id) continue;
    // It may have run for only a part of this clip.
    const during = ranDuring(ctx, [place], camera, start, end);
    if (!during) {
      missing.add(clip.name);
      continue;
    }
    const [first, last] = during;
    if (last < clipEnd(clip)) cutLinked(ctx, place, last);
    if (first > clip.start) clip = cutLinked(ctx, place, first);
    if (!clip.audio.muted && ctx.project.assets[clip.assetId!]?.hasAudio) keepSound(ctx, clip);
    const { sourceIn, speed, ramp, preservePitch } = alongside(clip, clip, knownMatch(ctx.project, clip.assetId!, camera.id)!, camera.duration, ctx.fps)!;
    const frame = showInstead(ctx.project, ctx.seq, clip, true);
    if (clip.fit === 'cover' && standsAlone(clip, pictureSize(ctx.project, clip)!, ctx.seq)) full.add(clip.id);
    // Two cameras seldom see the same colours. What was done to those of this one stays with it, unless this very shot was treated in a way of its own.
    const [mine, theirs] = [usual(clip.assetId!, clip), usual(camera.id)];
    if (theirs && (!mine || JSON.stringify(mine) === JSON.stringify(clip.color))) clip.color = theirs;
    Object.assign(clip, { assetId: camera.id, name: camera.name, sourceIn, speed, preservePitch, ...(ramp ? { ramp } : {}) });
    onPicture(clip, camera);
    frame();
    shown.push(clip.id);
  }
  return { shown, missing, middle: frameOthers(ctx, shown.map((id) => ctx.clip(id).clip), full).map((c) => c.id) };
}

interface Shown {
  shown: string[];
  missing: Set<string>;
  middle: string[];
}

/** Lets a camera be seen beside what these clips show, for as long as it ran. */
function showNext(ctx: CommandContext, camera: Asset, clipIds: readonly string[], start: number, end: number): Shown {
  const missing = new Set<string>();
  const open = framesOf(ctx, clipIds).filter((frame) => !frame.some((at) => at.clip.assetId === camera.id)).flatMap((frame) => {
    const during = ranDuring(ctx, frame, camera, start, end);
    if (!during) missing.add(frame[0]!.clip.name);
    return during ? [cutOut(ctx, frame, during)] : [];
  });
  const { shown, middle } = open.length ? showBeside(ctx, open, [camera]) : { shown: [], middle: [] };
  return { shown, missing, middle };
}

/** Shows a camera in place of these clips. Where all that share a frame are meant, `everywhere` or because every one of them was named, it has the frame for itself then. */
function showInPlace(ctx: CommandContext, camera: Asset, clipIds: readonly string[], start: number, end: number, everywhere: boolean): Shown {
  const { project, seq } = ctx;
  const settle = holdWords(project, seq);
  const [missing, alone, own] = [new Set<string>(), new Set<string>(), new Set<string>()];
  let parted = false;
  for (const frame of framesOf(ctx, clipIds)) {
    const there = frame.findIndex((at) => at.clip.assetId === camera.id);
    if (frame.length < 2 || !splitOf(project, seq, frame[0]!.clip.id)?.look || !(everywhere || frame.every((at) => clipIds.includes(at.clip.id)))) {
      const wanted = frame.filter(({ clip }) => clipIds.includes(clip.id));
      const [one] = wanted.filter(({ clip }) => clip.assetId !== camera.id);
      if (there >= 0 && one) {
        // It is seen in another part already, so the two change places.
        const other = one.clip.assetId;
        const cut = cutOut(ctx, frame, within(ctx, one.clip, Math.max(start, one.clip.start), Math.min(end, clipEnd(one.clip))));
        const done = showBeside(ctx, [cut], [], { order: frame.map(({ clip: { assetId } }) => (assetId === camera.id ? other! : assetId === other ? camera.id : assetId!)) });
        own.add(done.seen.find((id) => ctx.clip(id).clip.assetId === camera.id)!);
      } else for (const { clip } of wanted) alone.add(clip.id);
      continue;
    }
    const from = there < 0 ? frame.findIndex((at) => at === filmedWith(ctx, frame, camera)) : there;
    const [first, last] = [frame[0]!.clip.start, clipEnd(frame[0]!.clip)];
    const during = there < 0 ? ranDuring(ctx, frame, camera, start, end) : within(ctx, frame[0]!.clip, Math.max(first, start), Math.min(last, end));
    if (!during) {
      missing.add(frame[Math.max(0, from)]!.clip.name);
      continue;
    }
    const cut = cutOut(ctx, frame, during);
    const { id } = showOnly(ctx, cut, cut[from]!);
    (there < 0 ? alone : own).add(id);
    parted = true;
  }
  const done = showOther(ctx, camera, [...alone], start, end);
  if (parted) {
    settle();
    seatCaptions(project, seq);
  }
  return { shown: [...own, ...done.shown], missing: new Set([...missing, ...done.missing]), middle: done.middle };
}

export const cameraCommands = [
  command({
    name: 'line_up', title: 'Line up by sound', group: 'edit',
    // The copilot has line_up_recordings, which compares the sound first.
    ai: false,
    description: 'Moves recordings of the same event to where they belong beside a clip that stays, and links them to it. A separate sound is cut where the picture is cut.',
    input: z.object({
      clipId: z.string().describe('A clip of the recording that stays.'),
      others: z.array(z.object({ clipId: z.string(), offset: z.number().describe('Seconds into the recording that stays at which this one begins.'), pace })).min(1),
    }),
    run(ctx, input) {
      const { track: home, clip: kept } = ctx.clip(input.clipId);
      if (!kept.assetId) throw new CommandError(`"${kept.name}" is not a recording.`);
      const pieces = home.clips.filter((c) => c.assetId === kept.assetId && c.kind === kept.kind);
      // A camera whose sound lies on a track of its own takes it along.
      const others = new Map(input.others.map((o) => [o.clipId, o]));
      for (const other of input.others) {
        const [{ assetId }, partners] = [ctx.clip(other.clipId).clip, withPartners(ctx.seq, [other.clipId], false)];
        for (const { clips } of ctx.editableTracks()) for (const c of clips) if (c.assetId === assetId && partners.has(c.id) && !others.has(c.id)) others.set(c.id, { ...other, clipId: c.id });
      }

      const going = [...others.values()].flatMap(({ clipId, offset, pace: clock }) => {
        const { clip, track: from } = ctx.clip(clipId);
        const asset = ctx.asset(clip.assetId ?? '');
        if (asset.id === kept.assetId) return [];
        const match = { offset, pace: clock };
        noteTogether(ctx.project, kept.assetId!, asset.id, match, () => ctx.newId('evt'));
        const whole = clip.kind === 'video' && pieces.length === 1 && isPlain(kept) && isPlain(clip);
        if (whole || pieces.some((piece) => alongside(piece, clip, match, asset.duration, ctx.fps))) return [{ clip, from, asset, match, whole }];
        ctx.note(`"${asset.name}" ran at another time than what is left of "${kept.name}", so it stayed where it was.`);
        return [];
      });
      for (const { clip, from } of going) removeClip(from, clip.id);
      // A main track without gaps closes up as soon as something leaves it, and then leaves alone what has a new id.
      const closed = isKeptClosed(ctx.seq, home);
      if (closed) home.clips.reduce((at, c) => (c.start = at) + c.duration, 0);

      const laid = new Map<string, { assetId: string; clipIds: string[] }>();
      for (const { clip, from, asset, match, whole } of going) {
        const recording = `${asset.id} ${clip.kind}`;
        // The first piece of a sound that was cut before stands for all of it.
        if (!whole && laid.has(recording)) continue;
        const copies = (whole ? [stretched(ctx, kept, clip, match)] : pieces).flatMap((piece, i): Clip[] => {
          const copy = alongside(piece, clip, match, asset.duration, ctx.fps);
          if (!copy) return [];
          if (clipEnd(copy) <= 0) throw new CommandError(`"${asset.name}" belongs before the beginning of the timeline.`, `Move "${kept.name}" to a later place, then line them up again.`);
          if (copy.start < 0) trimHead(copy, -copy.start, ctx.fps);
          delete copy.transitionIn;
          delete copy.transitionOut;
          delete copy.groupId;
          copy.linkId = pieces[i]!.linkId ??= ctx.newId('lnk');
          return [onPicture(copy, asset)];
        });
        for (const [i, copy] of copies.entries()) {
          if (copies.length > 1) Object.assign(copy.audio, { fadeIn: 0, fadeOut: 0 });
          if (!i && !closed) continue;
          copy.id = ctx.clipId();
          ownEffects(ctx, copy);
        }
        const lane = laneFor(ctx, copies, from.kind, clip.kind === 'audio' ? 'voice' : 'broll', from);
        for (const copy of copies) insertClip(lane, copy);
        laid.set(recording, { assetId: asset.id, clipIds: [...(laid.get(recording)?.clipIds ?? []), ...copies.map((c) => c.id)] });
      }
      const names = [...new Set([...laid.values()].map(({ assetId }) => `"${ctx.asset(assetId).name}"`))];
      if (names.length) ctx.note(`${listed(names)} ${names.length > 1 ? 'are' : 'is'} lined up with "${kept.name}" and linked to it.`);
      return { kept: pieces.map((c) => c.id), laid: [...laid.values()] };
    },
  }),

  command({
    name: 'cut_cameras', title: 'Cut between cameras', group: 'sequence',
    // The copilot has cut_between_cameras, which lines the recordings up and finds out who speaks.
    ai: false,
    description: 'Makes a sequence from recordings of the same event: one camera after the other on the main track, with the chosen sounds under every shot. Everything in it is an ordinary clip.',
    input: z.object({
      name: z.string().max(200).default('Several cameras'),
      recordings: z.array(z.object({
        assetId: z.string(), at: z.number().describe('When it began, in seconds on a clock that all of them share.'), pace,
        shows: z.array(z.string().trim().min(1).max(80)).max(20).optional().describe('Whom a camera shows, by name. An empty list: everybody.'),
      })).min(2),
      shots: z.array(z.object({ assetId: z.string(), beside: z.array(z.string()).max(MOST_AT_ONCE - 1).optional().describe('Cameras that are seen next to it, in one frame.'), start: z.number(), end: z.number() })).min(1)
        .describe('Seconds on the shared clock, in order.'),
      sounds: z.array(z.string()).min(1).describe('The recordings that are heard.'),
      voiceFirst: z.number().min(0).max(1).default(0).describe('Seconds that whoever begins to speak is heard before they are seen. 0: the picture changes in the pause before.'),
    }),
    run(ctx, input) {
      const [first, ...others] = input.recordings as [Ran, ...Ran[]];
      for (const other of others) noteTogether(ctx.project, first.assetId, other.assetId, { offset: (other.at - first.at) / first.pace, pace: other.pace / first.pace }, () => ctx.newId('evt'));
      noteShown(ctx.project, input.recordings);
      const ran = (assetId: string): Ran => {
        const found = input.recordings.find((r) => r.assetId === assetId);
        if (!found) throw new CommandError(`"${ctx.asset(assetId).name}" is not among the recordings.`);
        return found;
      };
      const frame = frameLike(input.shots.map((s) => ctx.asset(s.assetId)));
      if (!frame) throw new CommandError(`"${ctx.asset(input.shots[0]!.assetId).name}" has no picture.`, 'Shots need recordings of cameras.');
      const seq = makeSequence({ id: ctx.newId('seq'), name: numbered(input.name, Object.values(ctx.project.sequences)), ...frame, createdAt: ctx.now });
      for (const track of seq.tracks) track.id = ctx.newId('trk');
      ctx.project.sequences[seq.id] = seq;
      ctx.project.activeSequenceId = seq.id;

      const main = seq.tracks.find((t) => t.role === 'main')!;
      const lanes = input.sounds.map((assetId, i) => {
        const asset = ctx.asset(assetId);
        const last = seq.tracks.findLastIndex((t) => t.role === 'voice');
        if (i) seq.tracks.splice(last + 1, 0, ctx.newTrack('audio', { role: 'voice' }));
        const track = seq.tracks[i ? last + 1 : last]!;
        // The mixer shows whose microphone it is.
        if (input.sounds.length > 1) track.name = numbered(bareName(asset.name), seq.tracks);
        return { track, asset, ran: ran(assetId) };
      });
      const begins = input.shots[0]!.start;
      const shared = new Map<string, { cameras: string[]; clipIds: string[] }>();
      for (const shot of input.shots) {
        const asset = ctx.asset(shot.assetId);
        const [start, end] = [ctx.frames(shot.start - begins), ctx.frames(shot.end - begins)];
        if (end <= start) continue;
        const camera = ran(shot.assetId);
        const clock: Clip = makeClip('video', { id: '', start, duration: end - start, sourceIn: begins + start / exactFps(seq.fps) });
        const lay = (own: Ran, like: Clip, length: number) => alongside(clock, like, { offset: own.at, pace: own.pace }, length, seq.fps);
        const picture = lay(camera, makeClip('video', { id: ctx.clipId(), name: asset.name, assetId: asset.id, start, duration: 1, origin: ctx.actor }), asset.duration);
        if (!picture) continue;
        onPicture(picture, asset);
        picture.audio.muted = true;
        picture.linkId = ctx.newId('lnk');
        insertClip(main, picture);
        if (shot.beside?.length) {
          const cameras = [shot.assetId, ...shot.beside];
          shared.set(cameras.join(), { cameras, clipIds: [...(shared.get(cameras.join())?.clipIds ?? []), picture.id] });
        }
        for (const { track, asset: sound, ran: own } of lanes) {
          const piece = lay(own, makeClip('audio', { id: ctx.clipId(), name: sound.name, assetId: sound.id, start, duration: 1, origin: ctx.actor }), sound.duration);
          if (piece) insertClip(track, { ...piece, linkId: picture.linkId });
        }
      }
      if (input.voiceFirst) letVoicesLead(ctx, input.voiceFirst);
      const middle = [...shared.values()].flatMap(({ cameras, clipIds }) => showBeside(ctx, framesOf(ctx, clipIds), cameras.slice(1).map((id) => ctx.asset(id)), { order: cameras }).middle);
      return { sequenceId: seq.id, shots: main.clips.length, seconds: ctx.seconds(Math.max(0, ...main.clips.map(clipEnd))), ...(middle.length ? { inTheMiddle: middle } : {}) };
    },
  }),

  command({
    name: 'show_camera', title: 'Show another camera', group: 'edit',
    description: 'Shows what another camera filmed at the same moment, for whole clips (clipIds) or for a stretch of time (from, to), in place of the picture that is there, or with beside next to it in one frame. Sound, timing and everything else stay as they are, and where only a part of the picture is in sight it goes to whoever speaks in the new one. Only for recordings that were lined up by their sound, which get_timeline lists as "recorded together". Use it to change single shots of a cut between cameras; when someone says "show Ben here", find the camera that shows Ben.',
    input: z.object({
      assetId: z.string().describe('The recording to show.'),
      clipIds: z.array(z.string()).min(1).optional(),
      from: at.optional().describe('Seconds on the timeline.'),
      to: at.optional(),
      beside: z.boolean().default(false).describe('Shows both at once, side by side. split_screen changes how they lie.'),
    }),
    run(ctx, { assetId, clipIds, from, to, beside }) {
      const camera = ctx.asset(assetId);
      if (camera.kind !== 'video') throw new CommandError(`"${camera.name}" has no picture.`);
      const [start, end] = [from === undefined ? 0 : ctx.frames(from), to === undefined ? Infinity : ctx.frames(to)];
      if (!clipIds && from === undefined && to === undefined) throw new CommandError('Nothing says where.', 'Give clipIds, or from and to.');
      const event = ranWith(ctx.project, assetId);
      const chosen = ctx.seq.tracks.filter((t) => t.kind === 'video' && (clipIds || ctx.canEdit(t)))
        .flatMap((t) => t.clips.filter((c) => c.kind === 'video' && (clipIds ? clipIds.includes(c.id) : event.some((r) => r.assetId === c.assetId)) && c.start < end && clipEnd(c) > start)).map((c) => c.id);
      if (!event.length || !chosen.length) throw new CommandError(event.length ? 'Nothing there was filmed together with it.' : `"${camera.name}" has not been lined up with other recordings.`, 'Line the recordings up by their sound first.');
      const { shown, missing, middle } = (beside ? showNext : showInPlace)(ctx, camera, chosen, start, end, !clipIds);
      if (missing.size) sayMissing(ctx, new Map([[camera.name, missing]]));
      else if (!shown.length) ctx.note(`"${camera.name}" is ${beside ? '' : 'what is '}shown there already.`);
      lookFor(ctx, middle);
      return { clipIds: shown, ...(middle.length ? { inTheMiddle: middle } : {}) };
    },
  }),

  command({
    name: 'hide_camera', title: 'Take a camera out of the frame', group: 'edit',
    description: 'Where several cameras are seen next to each other, takes one of them out, for whole clips (clipIds) or for a stretch of time (from, to). The others get its room, and one that is left alone fills the frame. What is heard stays. The opposite of show_camera with beside.',
    input: z.object({ assetId: z.string().describe('The recording that is not to be seen.'), clipIds: z.array(z.string()).min(1).optional(), from: at.optional(), to: at.optional() }),
    run(ctx, { assetId, clipIds, from, to }) {
      const camera = ctx.asset(assetId);
      const [start, end] = [from === undefined ? 0 : ctx.frames(from), to === undefined ? Infinity : ctx.frames(to)];
      const there = clipIds ?? ctx.editableTracks().flatMap((t) => t.clips.flatMap((c) => (c.kind === 'video' && c.assetId === assetId ? [c.id] : [])));
      const frames = framesOf(ctx, there).filter((frame) => {
        const [{ clip }] = frame as [(typeof frame)[number]];
        const others = frame.filter((one) => one.clip.assetId !== assetId);
        return clip.start < end && clipEnd(clip) > start && others.length > 0 && others.length < frame.length && filmedWith(ctx, others, camera);
      });
      if (!frames.length) throw new CommandError(`"${camera.name}" is not seen beside another camera there.`, 'delete_clips takes out a shot that has the frame for itself.');
      const parts = frames.map((frame) => cutOut(ctx, frame, within(ctx, frame[0]!.clip, Math.max(start, frame[0]!.clip.start), Math.min(end, clipEnd(frame[0]!.clip)))));
      const { seen, middle } = showBeside(ctx, parts, [], { without: new Set([assetId]) });
      lookFor(ctx, middle);
      return { clipIds: seen, ...(middle.length ? { inTheMiddle: middle } : {}) };
    },
  }),

  command({
    name: 'cover_jumps', title: 'Hide the jumps with another camera', group: 'edit',
    description: 'Where a part of a talk was cut out and the same camera goes on, shows another camera that ran at that moment for a few seconds, so that nobody sees the jump: the closest other picture of whoever speaks there, or that of everybody. Finds the jumps by itself; sound and timing stay as they are. For recordings that were lined up by their sound. Where only one camera ran, smooth_jumps or punch_ins hide jumps.',
    input: z.object({
      clipIds: z.array(z.string()).optional().describe('Only the jumps between these clips, also where the talk goes back. Omit for the whole timeline.'),
      seconds: z.number().min(2).max(30).default(STAYS).describe('How long the other camera stays. It keeps the rest of a shot of which hardly anything would be left.'),
      missing: z.number().min(0.1).max(3600).default(MOVED).describe('Seconds of the recording that have to be missing. After less, such as a filler word, people still sit as they did.'),
    }),
    run(ctx, input) {
      const { assets } = ctx.project;
      const jumpsIn = (track: Track): Jump[] => jumpsOn(track, assets, ctx.fps, Infinity, !!input.clipIds);
      const jumps = ctx.editableTracks().filter((t) => t.kind === 'video').flatMap((t) => smoothable(jumpsIn(t))).filter(({ from, to, missing }) => Math.abs(missing) >= input.missing && (!input.clipIds || (input.clipIds.includes(from.id) && input.clipIds.includes(to.id))));
      if (!jumps.length) throw new CommandError('No jumps were found.', 'A jump is where something was cut out of a recording and the same camera goes on.');
      const standIn = standIns(ctx.project, ctx.transcripts, ctx.fps);
      const shown: string[] = [];
      const middle: string[] = [];
      for (const { to: { id } } of jumps) {
        const { clip, track } = ctx.clip(id);
        // Another camera in the shot before may have hidden this one too.
        const other = jumpsIn(track).some((j) => j.to.id === id) && standIn(clip, input.seconds);
        if (!other) continue;
        delete clip.transitionIn;
        const done = showOther(ctx, ctx.asset(other.assetId), [id], 0, other.until === undefined ? Infinity : Math.round(positionOfSourceTime(clip, other.until, ctx.fps)));
        shown.push(...done.shown);
        middle.push(...done.middle);
      }
      if (!shown.length) throw new CommandError('No other camera shows whoever speaks at these jumps.', ctx.actor === 'ai' ? 'line_up_recordings puts recordings of the same talk beside each other. smooth_jumps hides jumps with one camera.' : 'Line the recordings up by their sound first. With one camera, "Smooth the jumps" glides across.');
      const left = jumps.filter(({ to: { id } }) => jumpsIn(ctx.clip(id).track).some((j) => j.to.id === id)).length;
      if (left && ctx.actor === 'ai') ctx.note(`${left} of the jumps stayed, because no other camera shows whoever speaks there, or the shot is too short.`);
      lookFor(ctx, middle);
      return { hidden: jumps.length - left, left, clipIds: shown, ...(middle.length ? { inTheMiddle: middle } : {}) };
    },
  }),
];
