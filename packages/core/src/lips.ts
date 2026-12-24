/** Whose lips move without being heard: what the recording of a shot says where the shot is seen longer than its sound is heard. */
import { recordingOf, soundWithin } from './alternates';
import type { Transcripts } from './commands/define';
import { heardInStep } from './inStep';
import { exactFps } from './time';
import { clipEnd, goesOnWith, handles, type ClipLocation } from './timeline';
import { speechInSource, type Range } from './transcripts';
import type { Clip, Project, Sequence, TranscriptWord } from './types';
import { firstAbove, once } from './util';

/** Frames by which picture and sound may be apart because both are whole numbers of frames. */
const SLACK = 1;

const startsOf = once((words: readonly TranscriptWord[]) => words.map((w) => w.start));

/** Whether seconds of the file follow one another as those of the timeline do. */
const isPlain = (sound: Clip): boolean => !sound.ramp?.length && !sound.reversed && sound.speed > 0;

/** Something that is said, in frames of the timeline. Nobody knows who says it when only the pauses of a recording are known. */
interface Said {
  start: number;
  end: number;
  who?: string | undefined;
}

export class Lips {
  private readonly rate: number;
  private readonly byLink = new Map<string, ClipLocation[]>();
  private readonly faces = new Map<string, ReadonlySet<string>>();

  constructor(private readonly project: Pick<Project, 'assets'>, private readonly seq: Sequence, private readonly transcripts: Transcripts) {
    this.rate = exactFps(seq.fps);
    for (const track of seq.tracks) for (const [index, clip] of track.role === 'captions' ? [] : track.clips.entries()) {
      if (clip.linkId) this.byLink.set(clip.linkId, [...(this.byLink.get(clip.linkId) ?? []), { track, clip, index }]);
    }
  }

  private placesOf(shot: Clip): ClipLocation[] {
    return (this.byLink.get(shot.linkId ?? '') ?? []).filter(({ clip }) => clip.kind === 'audio' && clip.enabled && !clip.audio.muted);
  }

  private sounds(shot: Clip): Clip[] {
    return this.placesOf(shot).map(({ clip }) => clip);
  }

  /** A picture whose sound, if it has one, is a clip of its own, and with which no other picture shares the frame. */
  isAlone(shot: Clip | undefined): shot is Clip {
    return shot?.kind === 'video' && !soundWithin(shot, this.project.assets)
      && !(this.byLink.get(shot.linkId ?? '') ?? []).some(({ clip }) => clip.kind !== 'audio' && clip.id !== shot.id && clip.start < clipEnd(shot) && clipEnd(clip) > shot.start);
  }

  /** The words of a recording, and those that are said from one frame of the timeline to another as if its clip went on there. Null when nobody knows. */
  private words(sound: Clip, from: number, to: number): { words: readonly TranscriptWord[]; first: number; next: number } | null {
    const words = this.transcripts[sound.assetId!]?.words;
    if (!words?.length || !isPlain(sound)) return null;
    const second = (frame: number) => sound.sourceIn + ((frame - sound.start) / this.rate) * sound.speed;
    let first = firstAbove(startsOf(words), second(from));
    while (first > 0 && words[first - 1]!.end > second(from) + SLACK / this.rate) first--;
    return { words, first, next: firstAbove(startsOf(words), second(to) - SLACK / this.rate) };
  }

  /** The frame of the timeline at which a second of a recording would be. */
  private readonly placeOf = (sound: Clip, second: number): number => sound.start + ((second - sound.sourceIn) / sound.speed) * this.rate;

  /** What is said in a recording from one frame to another. Null when nobody knows. */
  private said(sound: Clip, from: number, to: number): Said[] | null {
    if (to - from <= SLACK) return [];
    const known = this.words(sound, from, to);
    const asset = this.project.assets[sound.assetId ?? ''];
    const said = known ? known.words.slice(known.first, known.next) : asset && isPlain(sound) ? speechInSource(asset, this.transcripts) : null;
    return said?.map((s: TranscriptWord | Range) => ({ start: this.placeOf(sound, s.start), end: this.placeOf(sound, s.end), who: 'text' in s ? s.speaker : undefined }))
      .filter((s) => s.end > from && s.start < to) ?? null;
  }

  /** Whether anybody says something in what is heard of a shot between two frames. */
  speaks(shot: Clip, from: number, to: number): boolean {
    return this.sounds(shot).some((sound) => this.said(sound, Math.max(from, sound.start), Math.min(to, clipEnd(sound)))?.length !== 0);
  }

  /** Whom one sees in the recording of a shot: whoever says a good part of what is heard of its shots. Others may throw in a word there. Nobody when the voices have no names. */
  private seenIn(shot: Clip): ReadonlySet<string> {
    const recording = recordingOf(this.project.assets, shot) ?? shot.id;
    const known = this.faces.get(recording);
    if (known) return known;
    const spoken = new Map<string, number>();
    for (const places of this.byLink.values()) for (const { clip } of places) {
      if (clip.kind !== 'video' || recordingOf(this.project.assets, clip) !== recordingOf(this.project.assets, shot)) continue;
      for (const sound of this.sounds(clip)) for (const { who, start, end } of this.said(sound, sound.start, clipEnd(sound)) ?? []) if (who) spoken.set(who, (spoken.get(who) ?? 0) + end - start);
    }
    const all = [...spoken.values()].reduce((sum, frames) => sum + frames, 0);
    const faces = new Set([...spoken].flatMap(([who, frames]) => (frames >= all / 4 ? [who] : [])));
    this.faces.set(recording, faces);
    return faces;
  }

  /** Whether a shot that ends or begins there can be seen from one frame to another without lips that say something else than what is heard. */
  canBeSeen(shot: Clip, from: number, to: number): boolean {
    const { head, tail } = handles(shot, this.project.assets[shot.assetId ?? ''], this.seq.fps);
    if (shot.start - from > head || to - clipEnd(shot) > tail || this.speaksElsewhere(shot, from, to)) return false;
    const faces = this.seenIn(shot);
    const isQuiet = (sound: Clip, a: number, b: number): boolean => !!this.said(sound, a, b)?.every((s) => s.who && faces.size && !faces.has(s.who));
    return this.sounds(shot).every((sound) => isQuiet(sound, from, Math.min(to, sound.start)) && isQuiet(sound, Math.max(from, clipEnd(sound)), to));
  }

  /** The first frame at which somebody in a shot is seen saying something that nobody hears, if the shot goes on until `to`. */
  silentUntil(shot: Clip, to: number): number {
    const faces = this.seenIn(shot);
    return Math.min(to, ...this.placesOf(shot).map(({ clip: sound, track, index }) => {
      const [end, next] = [clipEnd(sound), track.clips[index + 1]];
      if (next && goesOnWith(sound, next, this.seq.fps)) return to;
      // Where the voices have no names, it is what was cut out of this recording. Another microphone can have heard somebody else there.
      const cut = next?.start === end && next.assetId === sound.assetId;
      const word = this.said(sound, end, to)?.find((s) => (faces.size && s.who ? faces.has(s.who) : cut));
      return word ? Math.max(end, Math.floor(word.start)) : to;
    }));
  }

  /** Whether somebody whom one sees in the recording of a shot says something between two frames that belongs to another moment of it. */
  private speaksElsewhere(shot: Clip, from: number, to: number): boolean {
    const faces = this.seenIn(shot);
    if (!faces.size) return false;
    const own = new Set(heardInStep(shot, this.sounds(shot), this.seq.fps));
    return this.seq.tracks.some((track) => track.kind === 'audio' && !track.muted && track.clips.some((sound) => sound.enabled && !sound.audio.muted && !own.has(sound)
      && this.said(sound, Math.max(from, sound.start), Math.min(to, clipEnd(sound)))?.some((s) => s.who && faces.has(s.who))));
  }

  /**
   * The sounds that go on together with a shot, each with what was left of it behind the cut, so that picture and sound stay in step when the same
   * camera goes on. Null when they cannot, or when somebody says something in what would be heard then.
   */
  goingOn(shot: Clip, rest: Clip, to: number): { sound: Clip; rest: ClipLocation }[] | null {
    const own = new Set(this.sounds(shot).map((c) => c.id));
    const left = this.placesOf(rest).filter(({ clip }) => clip.start < to && clipEnd(clip) > rest.start);
    const pairs = left.map((at) => ({ sound: at.track.clips[at.track.clips.findIndex((c) => c.id === at.clip.id) - 1], rest: at }));
    return pairs.every(({ sound, rest: { clip } }) => sound && own.has(sound.id) && clipEnd(sound) === clip.start && sound.assetId === clip.assetId && sound.speed === clip.speed
      && handles(sound, this.project.assets[sound.assetId ?? ''], this.seq.fps).tail >= clip.duration && this.said(sound, clip.start, clipEnd(clip))?.length === 0)
      ? pairs as { sound: Clip; rest: ClipLocation }[] : null;
  }
}
