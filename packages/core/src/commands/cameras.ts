/** Edits for recordings of the same event: lining them up, one cut from several cameras, and changing the camera by hand. */
import { z } from 'zod';
import type { Match } from '../align';
import { frameLike } from '../cameras';
import { isKeptClosed } from '../closed';
import { makeClip, makeSequence, numbered } from '../defaults';
import { shotsBeside, standIns, STAYS } from '../besides';
import { GLIMPSE } from '../glimpses';
import { jumpsOn, MOVED, smoothable } from '../jumps';
import { pictureSize, showInstead, standsAlone } from '../splitScreen';
import { exactFps } from '../time';
import { clipEnd, insertClip, isFree, positionOfSourceTime, removeClip, sourceSpan, splitClip, trimHead, withPartners, type ClipLocation } from '../timeline';
import { alongside, knownMatch, noteShown, noteTogether, ranWith } from '../together';
import type { Asset, Clip, Ran, Track, TrackRole } from '../types';
import { clone } from '../util';
import { command, CommandError, type CommandContext } from './define';
import { frameOthers } from './framing';
import { at } from './schemas';
import { letVoicesLead } from './voiceFirst';

const pace = z.number().min(0.9).max(1.1).default(1).describe('Seconds of the first recording that go by in one second of this one.');

/** A picture begins with a whole one of its file. Between two of them, rounding would show some twice and others never. */
function onPicture(clip: Clip, { fps }: Asset): Clip {
  if (clip.kind === 'video' && fps > 0) clip.sourceIn = Math.round(clip.sourceIn * exactFps(fps)) / exactFps(fps);
  return clip;
}

/** Ids of effects are part of keyframe paths, so every copy of a clip gets its own. */
function ownEffects(ctx: CommandContext, clip: Clip): void {
  for (const effect of clip.effects) {
    const id = ctx.newId('fx');
    for (const path of Object.keys(clip.keyframes).filter((p) => p.startsWith(`effects.${effect.id}.`))) {
      clip.keyframes[path.replace(effect.id, id)] = clip.keyframes[path]!;
      delete clip.keyframes[path];
    }
    effect.id = id;
  }
}

const bareName = (name: string): string => name.replace(/\.\w{2,4}$/, '');

/** A track where all of these fit: the one they come from, another one for the same purpose, or a new one above the last of those. */
function laneFor(ctx: CommandContext, clips: Clip[], kind: Track['kind'], role: TrackRole, from?: Track): Track {
  const { tracks } = ctx.seq;
  const fits = (t: Track) => t.kind === kind && ctx.canEdit(t) && clips.every((c) => isFree(t, c.start, clipEnd(c)));
  const found = from && fits(from) ? from : tracks.find((t) => t.role === role && fits(t));
  if (found) return found;
  const last = tracks.findLastIndex((t) => t.kind === kind && (t.role === role || (kind === 'video' && t.role === 'main')));
  const track = ctx.newTrack(kind, { role });
  tracks.splice(last < 0 ? tracks.length : last + 1, 0, track);
  return track;
}

/** The clip as if it went on for as long as another recording, so that one beside it can keep its full length. */
function stretched(ctx: CommandContext, clip: Clip, other: Clip, { offset, pace }: Pick<Match, 'offset' | 'pace'>): Clip {
  const rate = exactFps(ctx.fps);
  const start = Math.round(clip.start + (offset + other.sourceIn * pace - clip.sourceIn) * rate);
  return { ...clone(clip), start, sourceIn: clip.sourceIn + (start - clip.start) / rate, duration: Math.max(1, Math.round(sourceSpan(other, ctx.fps) * pace * rate)) };
}

const isPlain = (clip: Clip): boolean => clip.speed === 1 && !clip.ramp && !clip.reversed;

/** Cuts a picture and what is linked to it at a frame, so that both halves stay in step. */
function cutLinked(ctx: CommandContext, { clip, track }: ClipLocation, frame: number): Clip {
  const partners = withPartners(ctx.seq, [clip.id], false);
  const right = splitClip(track, clip, frame, ctx.fps, ctx.clipId)!;
  for (const other of ctx.editableTracks()) {
    const partner = other.clips.find((c) => partners.has(c.id) && c.id !== clip.id && c.start < frame && clipEnd(c) > frame);
    if (partner) splitClip(other, partner, frame, ctx.fps, ctx.clipId);
  }
  return right;
}

/** Puts the sound of a clip on a track of its own, so that the picture can be exchanged. */
function keepSound(ctx: CommandContext, clip: Clip): void {
  const sound = makeClip('audio', { id: ctx.clipId(), name: clip.name, assetId: clip.assetId!, start: clip.start, duration: clip.duration, sourceIn: clip.sourceIn, speed: clip.speed, reversed: clip.reversed, preservePitch: clip.preservePitch, audio: { ...clip.audio }, origin: ctx.actor, ...(clip.ramp ? { ramp: clone(clip.ramp) } : {}) });
  const volume = clip.keyframes['audio.volume'];
  if (volume) sound.keyframes['audio.volume'] = clone(volume);
  delete clip.keyframes['audio.volume'];
  clip.linkId ??= ctx.newId('lnk');
  sound.linkId = clip.linkId;
  clip.audio.muted = true;
  insertClip(laneFor(ctx, [sound], 'audio', 'voice'), sound);
}

const listed = (names: string[]): string => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : (names[0] ?? ''));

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
function showOther(ctx: CommandContext, camera: Asset, clipIds: readonly string[], start = 0, end = Infinity): { shown: string[]; missing: Set<string>; middle: string[] } {
  const [event, brief] = [ranWith(ctx.project, camera.id), ctx.frames(GLIMPSE)];
  const shown: string[] = [];
  const [missing, full] = [new Set<string>(), new Set<string>()];
  for (const id of clipIds) {
    const place = ctx.clip(id);
    let { clip } = place;
    const own = event.find((r) => r.assetId === clip.assetId);
    if (!own) {
      missing.add(clip.name);
      continue;
    }
    if (own.assetId === camera.id) continue;
    // It may have run for only a part of this clip.
    const there = alongside(clip, clip, knownMatch(ctx.project, own.assetId, camera.id)!, camera.duration, ctx.fps);
    // What a cut would leave of the other picture for less than a moment only flashes up.
    const [begins, ends] = [start - clip.start < brief ? clip.start : start, clipEnd(clip) - end < brief ? clipEnd(clip) : end];
    const [first, last] = [Math.max(begins, there?.start ?? Infinity), Math.min(ends, there ? clipEnd(there) : 0)];
    if (last <= first) {
      missing.add(clip.name);
      continue;
    }
    if (last < clipEnd(clip)) cutLinked(ctx, place, last);
    if (first > clip.start) clip = cutLinked(ctx, place, first);
    if (!clip.audio.muted && ctx.project.assets[own.assetId]?.hasAudio) keepSound(ctx, clip);
    const { sourceIn, speed, ramp, preservePitch } = alongside(clip, clip, knownMatch(ctx.project, own.assetId, camera.id)!, camera.duration, ctx.fps)!;
    const frame = showInstead(ctx.project, ctx.seq, clip, true);
    if (clip.fit === 'cover' && standsAlone(clip, pictureSize(ctx.project, clip)!, ctx.seq)) full.add(clip.id);
    Object.assign(clip, { assetId: camera.id, name: camera.name, sourceIn, speed, preservePitch, ...(ramp ? { ramp } : {}) });
    onPicture(clip, camera);
    frame();
    shown.push(clip.id);
  }
  return { shown, missing, middle: frameOthers(ctx, shown.map((id) => ctx.clip(id).clip), full).map((c) => c.id) };
}

/** What somebody has to do where a new picture shows its middle. For people the page looks for faces by itself, and frames the shot when it is done. */
const lookFor = (ctx: CommandContext, middle: readonly string[]): void => {
  if (middle.length && ctx.actor === 'ai') ctx.note(`Nobody has looked yet for faces in what these show now, so they show the middle of the picture: ${middle.join(', ')}. analyze_media with "people" looks for them, auto_reframe then moves the picture to them.`);
};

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
      shots: z.array(z.object({ assetId: z.string(), start: z.number(), end: z.number() })).min(1).describe('Seconds on the shared clock, in order.'),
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
        for (const { track, asset: sound, ran: own } of lanes) {
          const piece = lay(own, makeClip('audio', { id: ctx.clipId(), name: sound.name, assetId: sound.id, start, duration: 1, origin: ctx.actor }), sound.duration);
          if (piece) insertClip(track, { ...piece, linkId: picture.linkId });
        }
      }
      if (input.voiceFirst) letVoicesLead(ctx, input.voiceFirst);
      return { sequenceId: seq.id, shots: main.clips.length, seconds: ctx.seconds(Math.max(0, ...main.clips.map(clipEnd))) };
    },
  }),

  command({
    name: 'show_camera', title: 'Show another camera', group: 'edit',
    description: 'Shows what another camera filmed at the same moment, for whole clips (clipIds) or for a stretch of time (from, to). Sound, timing and everything else stay as they are, and where only a part of the picture is in sight it goes to whoever speaks in the new one. Only for recordings that were lined up by their sound, which get_timeline lists as "recorded together". Use it to change single shots of a cut between cameras; when someone says "show Ben here", find the camera that shows Ben.',
    input: z.object({
      assetId: z.string().describe('The recording to show.'),
      clipIds: z.array(z.string()).min(1).optional(),
      from: at.optional().describe('Seconds on the timeline.'),
      to: at.optional(),
    }),
    run(ctx, { assetId, clipIds, from, to }) {
      const camera = ctx.asset(assetId);
      if (camera.kind !== 'video') throw new CommandError(`"${camera.name}" has no picture.`);
      const [start, end] = [from === undefined ? 0 : ctx.frames(from), to === undefined ? Infinity : ctx.frames(to)];
      if (!clipIds && from === undefined && to === undefined) throw new CommandError('Nothing says where.', 'Give clipIds, or from and to.');
      const event = ranWith(ctx.project, assetId);
      const chosen = ctx.seq.tracks.filter((t) => t.kind === 'video' && (clipIds || ctx.canEdit(t))).flatMap((t) => t.clips.filter((c) => c.kind === 'video' && (clipIds ? clipIds.includes(c.id) : event.some((r) => r.assetId === c.assetId)) && c.start < end && clipEnd(c) > start));
      if (!event.length || !chosen.length) throw new CommandError(event.length ? 'Nothing there was filmed together with it.' : `"${camera.name}" has not been lined up with other recordings.`, 'Line the recordings up by their sound first.');
      const { shown, missing, middle } = showOther(ctx, camera, chosen.map((c) => c.id), start, end);
      if (missing.size) ctx.note(`"${camera.name}" did not run during ${listed([...missing].map((name) => `"${name}"`))}, so that part stayed.`);
      if (!shown.length && !missing.size) ctx.note(`"${camera.name}" is what is shown there already.`);
      lookFor(ctx, middle);
      return { clipIds: shown, ...(middle.length ? { inTheMiddle: middle } : {}) };
    },
  }),

  command({
    name: 'cover_jumps', title: 'Hide the jumps with another camera', group: 'edit',
    description: 'Where a part of a talk was cut out and the same camera goes on, shows another camera that ran at that moment for a few seconds, so that nobody sees the jump: the closest other picture of whoever speaks there, or that of everybody. Finds the jumps by itself; sound and timing stay as they are. For recordings that were lined up by their sound. Where only one camera ran, smooth_jumps or punch_ins hide jumps.',
    input: z.object({
      clipIds: z.array(z.string()).optional().describe('Only the jumps between these clips. Omit for the whole timeline.'),
      seconds: z.number().min(2).max(30).default(STAYS).describe('How long the other camera stays. It keeps the rest of a shot of which hardly anything would be left.'),
      missing: z.number().min(0.1).max(3600).default(MOVED).describe('Seconds of the recording that have to be missing. After less, such as a filler word, people still sit as they did.'),
    }),
    run(ctx, input) {
      const { assets } = ctx.project;
      const jumps = ctx.editableTracks().filter((t) => t.kind === 'video').flatMap((t) => smoothable(jumpsOn(t, assets, ctx.fps, Infinity))).filter(({ from, to, missing }) => missing >= input.missing && (!input.clipIds || (input.clipIds.includes(from.id) && input.clipIds.includes(to.id))));
      if (!jumps.length) throw new CommandError('No jumps were found.', 'A jump is where something was cut out of a recording and the same camera goes on.');
      const standIn = standIns(ctx.project, ctx.transcripts, ctx.fps);
      const shown: string[] = [];
      const middle: string[] = [];
      for (const { to: { id } } of jumps) {
        const { clip, track } = ctx.clip(id);
        // Another camera in the shot before may have hidden this one too.
        const other = jumpsOn(track, assets, ctx.fps, Infinity).some((j) => j.to.id === id) && standIn(clip, input.seconds);
        if (!other) continue;
        delete clip.transitionIn;
        const done = showOther(ctx, ctx.asset(other.assetId), [id], 0, other.until === undefined ? Infinity : Math.round(positionOfSourceTime(clip, other.until, ctx.fps)));
        shown.push(...done.shown);
        middle.push(...done.middle);
      }
      if (!shown.length) throw new CommandError('No other camera shows whoever speaks at these jumps.', ctx.actor === 'ai' ? 'line_up_recordings puts recordings of the same talk beside each other. smooth_jumps hides jumps with one camera.' : 'Line the recordings up by their sound first. With one camera, "Smooth the jumps" glides across.');
      const left = jumps.filter(({ to: { id } }) => jumpsOn(ctx.clip(id).track, assets, ctx.fps, Infinity).some((j) => j.to.id === id)).length;
      if (left && ctx.actor === 'ai') ctx.note(`${left} of the jumps stayed, because no other camera shows whoever speaks there, or the shot is too short.`);
      lookFor(ctx, middle);
      return { hidden: jumps.length - left, left, clipIds: shown, ...(middle.length ? { inTheMiddle: middle } : {}) };
    },
  }),
];
