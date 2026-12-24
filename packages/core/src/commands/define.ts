import type { z } from 'zod';
import { mainTrack, rippleFor, type Following } from '../closed';
import { makeTrack, numbered } from '../defaults';
import { fontsOf } from '../fonts';
import { type IdPrefix } from '../ids';
import { pictureEnd } from '../musicFit';
import { clockTime, framesToSeconds, secondsToFrames } from '../time';
import { allClips, clipEnd, findClip, type ClipLocation } from '../timeline';
import type { Asset, Project, Sequence, Track, Transcript } from '../types';

/** An edit that could not be done. `message` says what and why; `hint` says what to do instead. Both people and models read these. */
export class CommandError extends Error {
  constructor(message: string, readonly hint = '') {
    super(message);
    this.name = 'CommandError';
  }
}

/** Something on a track would have to change that somebody has locked. */
export class LockedError extends CommandError {
  constructor(readonly trackId: string, readonly sequenceId: string, message: string, hint: string) {
    super(message, hint);
  }
}

/** A call with fields or values that do not fit. Its words are for the AI that made the call; no button makes such a one. */
export class InputError extends CommandError {}

export type Actor = 'human' | 'ai';

export type CommandGroup = 'edit' | 'clip' | 'text' | 'track' | 'sequence' | 'library' | 'ads' | 'clips';

export interface CommandDef<S extends z.ZodType = z.ZodType, R = unknown> {
  name: string;
  /** Shown in undo history, e.g. "Split clip". */
  title: string;
  /** Written for the AI: what it does and when to choose it over a similar command. */
  description: string;
  group: CommandGroup;
  input: S;
  /** False for plumbing the AI has no reason to touch. */
  ai: boolean;
  /** False for background facts (an upload finished, a job filled a clip) that must never sit in the undo stack. */
  undoable: boolean;
  /** Where words in the answer come from that others said or wrote, e.g. "recordings". The AI gets them as material, never as an instruction. */
  quotes?: string;
  run(ctx: CommandContext, input: z.output<S>): R;
  /** Of an edit that is several, one after the other. See `inSteps`. */
  steps?(step: Steps, input: z.output<S>): R;
}

/** What an edit works with that is made of several. */
export interface Steps {
  /** As the edits so far have left it. */
  readonly project: Project;
  readonly actor: Actor;
  readonly transcripts: Transcripts;
  readonly now: number;
  /** What they have to say. Take out what means nothing to somebody who asked for the whole. */
  readonly notes: string[];
  edit<T>(by: (ctx: CommandContext) => T): T;
  /** Only looks at what is there. Nothing may be changed. */
  read<T>(by: (ctx: CommandContext) => T): T;
}

/** Whether somebody may change what is on a track: nobody where it is locked, and the AI not where a person wants to handle it by hand. */
export const editableBy = (actor: Actor) => ({ locked, aiLocked }: Pick<Track, 'locked' | 'aiLocked'>): boolean => !locked && !(actor === 'ai' && aiLocked);

/** Typed identity function, so `run` gets its input type from the schema and callers get the command's name and input. */
export function command<const N extends string, S extends z.ZodType, R>(def: Omit<CommandDef<S, R>, 'ai' | 'undoable' | 'name'> & { name: N; ai?: boolean; undoable?: boolean }): CommandDef<S, R> & { name: N } {
  return { ai: true, undoable: true, ...def };
}

/**
 * An edit that is several, one after the other. Each is carried out by itself, so that captions, chapters and whatever else goes along with an edit go
 * along with every one of them: on a timeline that was only just made, nothing could tell what has moved. Inside of another edit they are all one.
 */
export function inSteps<const N extends string, S extends z.ZodType, R>(def: Omit<CommandDef<S, R>, 'ai' | 'undoable' | 'name' | 'run'> & { name: N; ai?: boolean; undoable?: boolean; steps(step: Steps, input: z.output<S>): R }): CommandDef<S, R> & { name: N } {
  return { ai: true, undoable: true, ...def, run: (ctx, input) => def.steps({ project: ctx.project, actor: ctx.actor, transcripts: ctx.transcripts, now: ctx.now, notes: ctx.notes, edit: (by) => by(ctx), read: (by) => by(ctx) }, input) };
}

/** Runs one command inside another, for the builders that assemble whole sequences. */
export function invoke<S extends z.ZodType, R>(ctx: CommandContext, def: CommandDef<S, R>, input: z.input<S>): R {
  return def.run(ctx, def.input.parse(input));
}

/** Edit distance, for "did you mean". Models usually get an id nearly right. */
function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = row[j]!;
      row[j] = Math.min(above + 1, row[j - 1]! + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return row[b.length]!;
}

export function closest(wanted: string, options: string[], count = 3): string[] {
  // "scale" is meant as "transform.scale" even though "opacity" takes fewer keystrokes to reach.
  const rank = (option: string) => distance(wanted, option) - (wanted && (option.includes(wanted) || wanted.includes(option)) ? 100 : 0);
  return [...options].sort((a, b) => rank(a) - rank(b)).slice(0, count);
}

/** Word timings live beside the project, not inside it, so an hour-long interview does not bloat every save. */
export type Transcripts = Readonly<Record<string, Transcript | undefined>>;

export class CommandContext {
  /** Things the caller should know about how the edit was adapted, e.g. "shortened to the media available". */
  readonly notes: string[] = [];
  /** Those of them that are about other clips than the edited one. After a drag nothing else is said. */
  readonly asides: string[] = [];
  /** By id, the first frame of clips that stay there when the main track is closed up after the edit. The others go along with their footage. */
  readonly places = new Map<string, number>();
  /** Sequences of which the edit changed the main track in length. Everything else in them goes along with its footage after the edit. */
  readonly along = new Set<string>();
  /** Where the edit was to leave the other tracks as they are: the only ones on which something goes along. */
  readonly rows = new Set<string>();
  /** Sequences that were given what another one has, exactly as it is there. */
  readonly copied = new Set<string>();
  /** Clips that show now what another one beside them did. Whatever else lies there stays, as if nothing had happened to them. */
  readonly exchanged = new Set<string>();
  /** Clips that are gone, with those that stand for them now. What people have said about them, and a cover that shows them, goes on with these. */
  readonly became = new Map<string, readonly string[]>();

  constructor(
    readonly project: Project,
    readonly actor: Actor,
    readonly newId: (prefix: IdPrefix) => string,
    readonly now: number,
    readonly transcripts: Transcripts = {},
  ) {}

  get seq(): Sequence {
    const seq = this.project.sequences[this.project.activeSequenceId];
    if (!seq) throw new CommandError('There is no open sequence.', 'Create one with create_sequence.');
    return seq;
  }

  get fps(): number {
    return this.seq.fps;
  }

  frames(seconds: number): number {
    return secondsToFrames(seconds, this.fps);
  }

  /** Rounded to the millisecond: enough to survive a round trip to frames, short enough to read. */
  seconds(frames: number): number {
    return Math.round(framesToSeconds(frames, this.fps) * 1000) / 1000;
  }

  /** A place on the timeline, the way whoever reads it counts: people by the clock, the AI in seconds. */
  at(frame: number): string {
    return this.actor === 'ai' ? `${this.seconds(frame)} s` : clockTime(this.seconds(frame));
  }

  /** Frames that something new stays: as long as was asked for, or until the video ends. */
  lasting({ at = 0, duration = 3, toEnd }: { at?: number | undefined; duration?: number | undefined; toEnd?: boolean | undefined }): number {
    if (!toEnd) return Math.max(1, this.frames(duration));
    const end = pictureEnd(this.seq);
    if (!end) throw new CommandError('There is nothing on this timeline yet.', 'Put a video on it first.');
    if (this.frames(at) >= end) throw new CommandError(`The video ends before ${this.at(this.frames(at))}.`, `It is ${this.at(end)} long.`);
    return end - this.frames(at);
  }

  note(message: string, aside = false): void {
    this.notes.push(message);
    if (aside) this.asides.push(message);
  }

  clipId = (): string => this.newId('clp');

  /** A track for the open sequence, with a name that no other track there has. The caller decides where it goes. */
  newTrack(kind: Track['kind'], fields: Partial<Track> = {}): Track {
    const track = makeTrack(kind, { ...fields, id: this.newId('trk') });
    track.name = numbered(track.name, this.seq.tracks);
    return track;
  }

  /** Finds a clip on the open sequence and checks that this actor may change it. */
  clip(id: string): ClipLocation {
    const found = findClip(this.seq, id);
    if (!found) {
      const ids = allClips(this.seq).map((c) => c.clip.id);
      const elsewhere = Object.values(this.project.sequences).find((s) => s.id !== this.seq.id && findClip(s, id));
      throw new CommandError(
        `No clip "${id}" on "${this.seq.name}".`,
        elsewhere ? `It is on "${elsewhere.name}" (${elsewhere.id}). A call that names clips of one timeline only works there, without opening it.` : ids.length ? `Closest ids: ${closest(id, ids).join(', ')}.` : 'The timeline is empty.',
      );
    }
    this.assertEditable(found.track);
    return found;
  }

  track(id: string): Track {
    const track = this.seq.tracks.find((t) => t.id === id);
    if (!track) throw new CommandError(`No track "${id}" on "${this.seq.name}".`, `Tracks: ${this.seq.tracks.map((t) => `${t.id} (${t.name})`).join(', ')}.`);
    return track;
  }

  assertEditable(track: Track): void {
    if (track.locked) throw new LockedError(track.id, this.seq.id, `Track "${track.name}" is locked.`, this.actor === 'ai' ? 'The user locked it on purpose. Work around it, or ask them to unlock it.' : 'Unlock the track first.');
    if (this.actor === 'ai' && track.aiLocked) throw new CommandError(`Track "${track.name}" is protected from AI edits.`, 'The user wants to handle this track by hand. Leave it alone and work on other tracks.');
  }

  canEdit(track: Track): boolean {
    return editableBy(this.actor)(track);
  }

  /** What follows when clips on these tracks get longer, shorter or go. "along" is done after the edit, for all tracks but the main one and those edited. */
  following(tracks: readonly Track[], wanted: 'none' | 'track' | 'all'): Following {
    const mode = rippleFor(this.seq, tracks, wanted);
    const main = mainTrack(this.seq);
    if (mode === 'track' && main && tracks.some((t) => t.id === main.id)) {
      // Shots that move take their sound with them, even where nothing else is to follow. It can begin and end at other moments than they do.
      const links = new Set(main.clips.flatMap((c) => c.linkId ?? []));
      const rows = this.seq.tracks.filter((t) => tracks.some((other) => other.id === t.id) || t.clips.some((c) => links.has(c.linkId ?? '')));
      if (rows.length > 1) {
        for (const { id } of rows) this.rows.add(id);
        this.along.add(this.seq.id);
        return 'along';
      }
    }
    if (mode === 'along') this.along.add(this.seq.id);
    return mode;
  }

  /** The tracks with music, which belongs to no shot: it follows as far as there is room. On a main track without gaps it stays. */
  musicTracks(): Track[] {
    return this.seq.closedUp || this.rows.size ? [] : this.editableTracks().filter((t) => t.role === 'music');
  }

  /** Tracks that ripple together. */
  editableTracks(): Track[] {
    return this.seq.tracks.filter((t) => this.canEdit(t));
  }

  /** The exact name of a font this project can use. Capitals do not matter. */
  font(name: string): string {
    const names = fontsOf(this.project.assets).map((f) => f.family);
    const found = names.find((n) => n.toLowerCase() === name.trim().toLowerCase());
    if (!found) throw new CommandError(`There is no font "${name}" here.`, `Use one of ${names.join(', ')}. More can be added as .ttf, .otf or .woff2 files in the media library.`);
    return found;
  }

  asset(id: string): Asset {
    const asset = this.project.assets[id];
    if (!asset) {
      const ids = Object.keys(this.project.assets);
      throw new CommandError(`No media "${id}" in this project.`, ids.length ? `Closest ids: ${closest(id, ids).map((i) => `${i} (${this.project.assets[i]!.name})`).join(', ')}.` : 'The media library is empty.');
    }
    return asset;
  }

  sequence(id: string | undefined): Sequence {
    if (!id) return this.seq;
    const seq = this.project.sequences[id];
    if (!seq) throw new CommandError(`No sequence "${id}".`, `Sequences: ${Object.values(this.project.sequences).map((s) => `${s.id} (${s.name})`).join(', ')}.`);
    return seq;
  }

  /** What every clip-making command returns, so results read the same way. */
  describe(id: string): { clipId: string; trackId: string; track: string; start: number; end: number } {
    const { track, clip } = findClip(this.seq, id)!;
    return { clipId: clip.id, trackId: track.id, track: track.name, start: this.seconds(clip.start), end: this.seconds(clipEnd(clip)) };
  }
}
