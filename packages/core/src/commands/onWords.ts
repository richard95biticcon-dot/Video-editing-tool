/**
 * Captions stay on the words they show. After an edit they stand where these are said now, also when that clip was moved, trimmed, cut in two or got
 * another pace, and they go when nobody says them any more. Words an edit brings back get captions like those beside them. What somebody wrote
 * without a recording goes along with whoever speaks below it, or else with the picture.
 */
import { produce } from 'immer';
import { originOf } from '../alternates';
import { ENDS_SENTENCE, wordsText } from '../captions';
import { duringClip, footageOf, freePlace, mainTrack, pull, type Footage } from '../closed';
import type { IdPrefix } from '../ids';
import { heardIn } from '../shelf';
import { clipEnd, framesTo, secondAt, sortTrack, sourceSpan } from '../timeline';
import { exactFps } from '../time';
import { audibleClips, clipReader, type TimelineWord } from '../transcripts';
import type { CaptionWord, Clip, Project, Sequence, Track } from '../types';
import { clone } from '../util';
import { CommandContext, type Actor, type Transcripts } from './define';
import { captionWord, cutsIn, layCaptions, type SpokenWord } from './graphics';

export interface Keeping {
  actor: Actor;
  newId: (prefix: IdPrefix) => string;
  now: number;
  transcripts: Transcripts;
  canEdit: (track: Track) => boolean;
  /** Sequences in which everything went along with the main track. */
  along: ReadonlySet<string>;
  /** Clips the edit has put at a place it knows. */
  places: ReadonlyMap<string, number>;
  /** Sequences whose clips were taken from another one together with their captions. */
  copied: ReadonlySet<string>;
}

/** A clip that can be heard, or could be. */
interface Voice {
  clip: Clip;
  /** The recording, however often it was cleaned up since, and the second of it at which the file begins. */
  of: string;
  at: number;
  heard: boolean;
}

/** Seconds. As near to each other as this, two parts of a caption stay one. */
const TOGETHER = 0.3;
/** Seconds a part stays up after its last word when the next one is somewhere else. */
const HOLD = 0.35;
const NEAR = 1e-3;

/** Nobody understands what is said backwards, nor on a frozen picture. */
function voicesOf(project: Project, seq: Sequence): Voice[][] {
  const heard = new Set(audibleClips(project, seq).map(({ clip }) => clip.id));
  const origins = new Map<string, { id: string; at: number }>();
  return seq.tracks.map(({ clips }) => clips.flatMap((clip): Voice[] => {
    if (!clip.speed || clip.reversed) return [];
    if (clip.kind === 'sequence') return clip.sequenceId ? [{ clip, of: clip.sequenceId, at: 0, heard: clip.enabled && !clip.audio.muted }] : [];
    const asset = clip.assetId ? project.assets[clip.assetId] : undefined;
    if (!asset?.hasAudio) return [];
    if (!origins.has(asset.id)) origins.set(asset.id, originOf(project.assets, asset));
    const { id, at } = origins.get(asset.id)!;
    return [{ clip, of: id, at, heard: heard.has(clip.id) }];
  }));
}

const covers = ({ start, duration }: Clip, frame: number): boolean => frame >= start && frame < start + duration;
const sameTiming = (a: Clip, b: Clip): boolean =>
  a === b || (a.start === b.start && a.duration === b.duration && a.sourceIn === b.sourceIn && a.speed === b.speed && a.reversed === b.reversed && a.assetId === b.assetId && JSON.stringify(a.ramp) === JSON.stringify(b.ramp));

/** What became of the clip that says something: where that is said now, a shift for another file in its place, or nothing to do. */
type Fate = { voice: Voice; now: Voice } | { voice: Voice; by: number } | 'stay' | 'gone';

/** A caption, or a part of one, at its new place. */
interface Piece {
  start: number;
  end: number;
  /** How long it may stay up. */
  until: number;
  words: CaptionWord[];
}

/** One caption after the edit: the parts it is in now, or that the picture it belongs to was trimmed off or taken out. */
type Plan = { pieces: Piece[] } | { lost: 'cut' | 'gone' };

class Keeper {
  private readonly voices: Voice[];
  /** The same track by track, in the order in which they come there. */
  private readonly rows: Voice[][];
  private readonly nowVoices: Voice[];
  private readonly now: Map<string, Voice>;
  private readonly known: Set<string>;
  /** Those of them that said something. */
  private readonly spoke: Set<string>;
  private readonly film: Footage | null;
  private readonly origins = new Map<string, string>();
  readonly changed: { was: Voice; now: Voice }[] = [];
  /** By the id of a clip that speaks, or of a recording, the track its captions are on. */
  private readonly shownOn = new Map<string, string>();
  private readonly rate: number;
  /** Whether anything happened that captions could mind. */
  readonly needed: boolean;

  constructor(private readonly before: Project, private readonly old: Sequence, private readonly after: Project, private readonly seq: Sequence, along: boolean) {
    this.rate = exactFps(old.fps);
    this.rows = voicesOf(before, old);
    this.voices = this.rows.flat();
    this.nowVoices = voicesOf(after, seq).flat();
    this.now = new Map(this.nowVoices.map((v) => [v.clip.id, v]));
    this.known = new Set(old.tracks.flatMap((t) => t.clips.map((c) => c.id)));
    this.spoke = new Set(this.voices.map((v) => v.clip.id));
    for (const was of this.voices) {
      const now = this.now.get(was.clip.id);
      if (now && !sameTiming(was.clip, now.clip)) this.changed.push({ was, now });
    }
    const main = along ? mainTrack(seq) : undefined;
    this.film = main ? footageOf(old, main.clips, !seq.closedUp) : null;
    this.needed = this.film !== null || this.changed.length > 0 || this.voices.some((v) => !this.now.has(v.clip.id)) || this.nowVoices.some((v) => !this.spoke.has(v.clip.id));
  }

  private originOf(assetId: string): string {
    if (!this.origins.has(assetId)) {
      const asset = this.before.assets[assetId];
      this.origins.set(assetId, asset ? originOf(this.before.assets, asset).id : assetId);
    }
    return this.origins.get(assetId)!;
  }

  /** The clip that says something at a frame of the old timeline: the one that can be heard, of the recording that is named. */
  private speaker(frame: number, below: readonly Voice[], of?: string): Voice | undefined {
    const there = below.filter((v) => covers(v.clip, frame) && (of === undefined ? v.heard : v.of === of || v.clip.kind === 'sequence'));
    return there.find((v) => v.heard && v.of === of) ?? there.find((v) => v.of === of) ?? there[0];
  }

  private says({ clip, at }: Voice, second: number, fps: number): boolean {
    const from = clip.sourceIn + at;
    return second > from - NEAR && second < from + sourceSpan(clip, fps) - NEAR;
  }

  private stillSays(voice: Voice): boolean {
    const now = this.now.get(voice.clip.id);
    return Boolean(now && sameTiming({ ...voice.clip, start: now.clip.start }, now.clip));
  }

  private fateAt(voice: Voice, frame: number): Fate {
    const { fps } = this.old;
    const same = this.now.get(voice.clip.id);
    if (same && sameTiming(voice.clip, same.clip)) return 'stay';
    if (same && same.of !== voice.of) return { voice, by: same.clip.start - voice.clip.start };
    const second = secondAt(voice.clip, frame - voice.clip.start, fps) + voice.at;
    if (same && this.says(same, second, fps)) return { voice, now: same };
    // Said a second time somewhere else, it has captions of its own there.
    const isAnother = (v: Voice) => this.voices.some((o) => o.clip.id === v.clip.id && this.says(o, second, fps));
    const others = this.nowVoices.filter((v) => v.of === voice.of && v !== same && this.says(v, second, fps) && !isAnother(v));
    const far = (v: Voice) => Math.abs(v.clip.start + framesTo(v.clip, second - v.at, fps) - frame) + (v.heard ? 0 : 1e6);
    if (others.length) return { voice, now: others.reduce((a, b) => (far(b) < far(a) ? b : a)) };
    // It was folded into a sequence of its own, or taken out of one.
    const folded = this.nowVoices.some((v) => v.clip.kind === 'sequence' && !this.known.has(v.clip.id) && covers(v.clip, frame));
    return !same && (folded || voice.clip.kind === 'sequence') ? 'stay' : 'gone';
  }

  /** Where a frame of the old timeline is now. Before and behind the clip that speaks, things keep their distance to it. */
  private place(fate: Exclude<Fate, 'stay' | 'gone'>, frame: number): number {
    if ('by' in fate) return frame + fate.by;
    const { voice, now } = fate;
    const into = Math.min(voice.clip.duration, Math.max(0, frame - voice.clip.start));
    return now.clip.start + framesTo(now.clip, secondAt(voice.clip, into, this.old.fps) + voice.at - now.at, this.old.fps) + frame - voice.clip.start - into;
  }

  /** `whole` says whether the piece has the beginning and the end of the caption, `cut` whether another caption cut it short there. */
  private pieceOf(caption: Clip, fate: Exclude<Fate, 'stay' | 'gone'>, words: readonly CaptionWord[], whole: { first: boolean; last: boolean }, cut = false): Piece {
    const { rate } = this;
    const was = fate.voice.clip;
    const frame = (seconds: number) => caption.start + seconds * rate;
    const [from, to] = [frame(words[0]!.start), frame(words.at(-1)!.end)];
    // One that began or ended with its clip, in the middle of a word, has the whole word as soon as that is there again.
    const first = !whole.first ? from : caption.start === was.start ? Math.min(from, caption.start) : caption.start;
    const last = !whole.last ? to : cut || clipEnd(caption) === clipEnd(was) ? Math.max(to, clipEnd(caption)) : clipEnd(caption);
    let [start, end] = [Math.round(this.place(fate, first)), Math.round(this.place(fate, last))];
    if ('now' in fate) {
      // Where its clip ends somebody else may speak. Only what went on over that edge before still does.
      if (!whole.first || caption.start >= was.start) start = Math.max(start, fate.now.clip.start);
      if (!whole.last || clipEnd(caption) <= clipEnd(was)) end = Math.min(end, clipEnd(fate.now.clip));
    }
    start = Math.max(0, start);
    end = Math.max(start + 1, end);
    const time = (seconds: number) => (this.place(fate, frame(seconds)) - start) / rate;
    const until = whole.last ? end : Math.max(end, Math.min(Math.round(end + HOLD * rate), 'now' in fate ? clipEnd(fate.now.clip) : clipEnd(was) + fate.by));
    return { start, end, until, words: words.map((word) => {
      const [from, to] = [time(word.start), time(word.end)];
      return Math.abs(from - word.start) < 1e-6 && Math.abs(to - word.end) < 1e-6 ? word : { ...word, start: from, end: to };
    }) };
  }

  /** Null when the caption stays as the edit left it. `next` is the frame at which the one behind it began. */
  plan(caption: Clip, track: Track, next?: number): Plan | null {
    const { words } = caption.caption!;
    if (!words.length) return null;
    const below = this.rows.flatMap((row) => duringClip(caption, row, ({ clip }) => clip));
    const middle = ({ start, end }: CaptionWord) => caption.start + ((start + end) / 2) * this.rate;
    const speakers = words.map((word) => (word.ref ? this.speaker(middle(word), below, this.originOf(heardIn(word.ref))) : undefined));
    for (const voice of speakers) for (const id of voice ? [voice.clip.id, voice.of] : []) if (!this.shownOn.has(id)) this.shownOn.set(id, track.id);
    if (!speakers.some(Boolean)) return this.byHand(caption, below);

    const runs: { fate: Fate; voice: Voice | undefined; words: CaptionWord[] }[] = [];
    words.forEach((word, i) => {
      const voice = speakers[i] ?? speakers.slice(0, i).findLast(Boolean) ?? speakers.find(Boolean)!;
      const fate = this.fateAt(voice, speakers[i] ? middle(word) : Math.min(clipEnd(voice.clip) - 1, Math.max(voice.clip.start, middle(word))));
      const last = runs.at(-1);
      const alike = last && last.voice === voice && (last.fate === fate || (typeof fate === 'object' && typeof last.fate === 'object' && 'now' in fate && 'now' in last.fate ? last.fate.now === fate.now : typeof fate === 'object' && typeof last.fate === 'object' && 'by' in fate && 'by' in last.fate));
      if (alike) last.words.push(word);
      else runs.push({ fate, voice, words: [word] });
    });
    if (runs.every((r) => r.fate === 'stay')) return null;
    const pieces: Piece[] = [];
    for (const run of runs) {
      if (run.fate === 'gone') continue;
      const whole = { first: run.words[0] === words[0], last: run.words.at(-1) === words.at(-1) };
      const piece = this.pieceOf(caption, run.fate === 'stay' ? { voice: run.voice!, by: 0 } : run.fate, run.words, whole, next === clipEnd(caption));
      const before = pieces.at(-1);
      // Two parts that are said one after the other again stay on one page.
      if (before && piece.start >= before.end - 1 && piece.start - before.end <= TOGETHER * this.rate) {
        const by = (piece.start - before.start) / this.rate;
        before.words.push(...piece.words.map((w) => ({ ...w, start: w.start + by, end: w.end + by })));
        [before.end, before.until] = [piece.end, piece.until];
      } else pieces.push(piece);
    }
    return { pieces: pieces.map((piece) => ({ ...piece, end: piece.until })) };
  }

  /** What nobody said belongs to whoever speaks below it, or to the picture. It stays whole for as long as any of that is still there. */
  private byHand(caption: Clip, below: readonly Voice[]): Plan | null {
    const { words } = caption.caption!;
    const middle = caption.start + caption.duration / 2;
    const voice = this.speaker(middle, below);
    if (!voice) {
      const by = this.film ? pull(caption, this.film) : 0;
      if (typeof by !== 'number') return { lost: by };
      const start = Math.max(0, caption.start + by);
      return by ? { pieces: [{ start, end: start + caption.duration, until: start + caption.duration, words }] } : null;
    }
    const [first, last] = [Math.max(caption.start, voice.clip.start), Math.min(clipEnd(caption), clipEnd(voice.clip)) - 1];
    const fate = [middle, first, last].map((frame) => this.fateAt(voice, frame)).find((f) => f !== 'gone');
    if (fate === 'stay') return null;
    if (!fate) return { pieces: [] };
    const piece = this.pieceOf(caption, fate, words, { first: true, last: true });
    // In less time, every word still has its turn.
    const fit = (piece.end - piece.start) / this.rate / Math.max(...piece.words.map((w) => w.end), 1e-3);
    return { pieces: [fit < 1 - 1e-6 ? { ...piece, words: piece.words.map((w) => ({ ...w, start: Math.max(0, w.start) * fit, end: Math.max(0, w.end) * fit })) } : piece] };
  }

  /** Words that are heard since a clip shows more of its recording, or since it was put here, by the track their captions belong on. */
  brought(transcripts: Transcripts, added: boolean): Map<string, TimelineWord[]> {
    const out = new Map<string, TimelineWord[]>();
    const [readOld, readNew] = [clipReader(this.before, this.old.fps, transcripts), clipReader(this.after, this.seq.fps, transcripts)];
    for (const { was, now } of this.changed) {
      const heard = transcripts[now.clip.assetId ?? '']?.words;
      const [from, to] = [was, now].map(({ clip, at }) => [clip.sourceIn + at, clip.sourceIn + at + sourceSpan(clip, this.seq.fps)] as const) as [readonly [number, number], readonly [number, number]];
      if (!heard || was.of !== now.of || (to[0] >= from[0] - NEAR && to[1] <= from[1] + NEAR)) continue;
      // One that spoke without captions goes on without them. One in which nobody spoke yet gets them like the rest of its recording.
      const on = this.shownOn.get(was.clip.id) ?? (was.heard && readOld(was.clip).length ? undefined : this.shownOn.get(was.of));
      const words = on && now.heard ? readNew(now.clip).filter(({ index }) => !this.says(was, (heard[index]!.start + heard[index]!.end) / 2 + now.at, this.old.fps)) : [];
      if (words.length) out.set(on!, [...(out.get(on!) ?? []), ...words]);
    }
    // Captions that came with a clip from another timeline show which track its other words belong on.
    for (const track of added ? this.seq.tracks : []) {
      for (const clip of track.captionStyle ? track.clips : []) {
        if (this.known.has(clip.id)) continue;
        for (const { ref } of clip.caption?.words ?? []) if (ref && !this.shownOn.has(this.originOf(heardIn(ref)))) this.shownOn.set(this.originOf(heardIn(ref)), track.id);
      }
    }
    for (const now of added ? this.nowVoices : []) {
      const [heard, on] = [transcripts[now.clip.assetId ?? '']?.words, this.shownOn.get(now.of)];
      if (!heard || !on || !now.heard || this.spoke.has(now.clip.id)) continue;
      // The second half of a clip that was cut in two says what the whole one said before, and that has its captions.
      const lost = this.voices.filter((v) => v.of === now.of && !this.stillSays(v));
      const words = readNew(now.clip).filter(({ index }) => !lost.some((v) => {
        const second = (heard[index]!.start + heard[index]!.end) / 2 + now.at;
        const is = this.now.get(v.clip.id);
        return this.says(v, second, this.old.fps) && !(is && this.says(is, second, this.seq.fps));
      }));
      if (words.length) out.set(on, [...(out.get(on) ?? []), ...words]);
    }
    return out;
  }
}

/** Lets captions on one track keep out of each other's way. The later one of two is seen from when it begins; two that begin together share the time. */
function apart(track: Track): void {
  sortTrack(track);
  track.clips.forEach((clip, i) => {
    const next = track.clips[i + 1];
    if (!next || clipEnd(clip) <= next.start) return;
    if (next.start <= clip.start) {
      const start = clip.start + Math.max(1, Math.floor(Math.min(clip.duration, next.duration) / 2));
      next.duration = Math.max(1, clipEnd(next) - start);
      next.start = start;
    }
    clip.duration = next.start - clip.start;
  });
}

/** Words that are heard again join the caption beside them for as long as that has room, and get captions of their own where it has none. */
function bringBack(ctx: CommandContext, track: Track, words: readonly TimelineWord[], cuts: readonly number[]): void {
  const { fps } = ctx;
  const { maxWords } = track.captionStyle!;
  const ref = (word: SpokenWord, by = 0) => `${word.assetId}:${word.index! + by}`;
  const frame = (seconds: number) => Math.round(seconds * exactFps(fps));
  const nextTo = (at: number) => track.clips.find((c) => c.start > at);
  const seen = new Map<string, number[]>();
  for (const { start, caption } of track.clips) for (const w of caption?.words ?? []) if (w.ref) seen.set(w.ref, [...(seen.get(w.ref) ?? []), start + w.start * exactFps(fps)]);
  const shown = (word: SpokenWord) => seen.get(ref(word))?.some((at) => Math.abs(at - frame(word.start)) < TOGETHER * exactFps(fps)) ?? false;
  const left = words.filter((word) => !shown(word));
  while (left.length) {
    const run = [left.shift()!];
    const next = nextTo(frame(run[0]!.start));
    while (left.length && (!next || frame(left[0]!.start) < next.start)) run.push(left.shift()!);
    const before = track.clips.findLast((c) => c.start <= frame(run[0]!.start));
    const hasRoom = (clip: Clip | undefined): clip is Clip => Boolean(clip?.caption && clip.caption.words.length < maxWords);
    while (run.length && hasRoom(before) && before.caption!.words.at(-1)?.ref === ref(run[0]!, -1) && !ENDS_SENTENCE.test(before.caption!.words.at(-1)!.text) && frame(run[0]!.start) - clipEnd(before) <= TOGETHER * exactFps(fps)) {
      const word = run.shift()!;
      before.caption!.words.push(captionWord(word, before.start / exactFps(fps)));
      before.duration = Math.max(clipEnd(before), Math.min(next?.start ?? Infinity, clipEnd(ctx.clip(word.clipId).clip), frame(word.end + HOLD))) - before.start;
      before.name = wordsText(before.caption!.words);
    }
    while (run.length && hasRoom(next) && next.caption!.words[0]?.ref === ref(run.at(-1)!, 1) && !ENDS_SENTENCE.test(run.at(-1)!.text) && next.start - frame(run.at(-1)!.end) <= TOGETHER * exactFps(fps)) {
      const word = run.pop()!;
      const start = Math.max(before ? clipEnd(before) : 0, frame(word.start));
      const by = (next.start - start) / exactFps(fps);
      next.caption!.words = [captionWord(word, start / exactFps(fps)), ...next.caption!.words.map((w) => ({ ...w, start: w.start + by, end: w.end + by }))];
      next.duration += next.start - start;
      next.start = start;
      next.name = wordsText(next.caption!.words);
    }
    if (run.length) layCaptions(ctx, track, run, maxWords, next?.start, cuts);
  }
}

const counted = (n: number, what: string): string => `${n} ${what}${n === 1 ? '' : 's'}`;

/** Says what an edit took off with the footage below it. */
export const wentWith = (names: readonly string[]): string =>
  `Went with the footage it was over: ${names.slice(0, 3).map((name) => `"${name}"`).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''}.`;

export function keepOnWords(before: Project, after: Project, means: Keeping): { project: Project; notes: string[] } {
  const jobs = Object.values(after.sequences).flatMap((seq) => {
    const old = before.sequences[seq.id];
    if (!old || old.tracks === seq.tracks || old.fps !== seq.fps || ![old, seq].some(({ tracks }) => tracks.some((t) => t.role === 'captions' && t.clips.length))) return [];
    const keeper = new Keeper(before, old, after, seq, Boolean(seq.closedUp) || means.along.has(seq.id));
    const known = new Map(old.tracks.filter((t) => t.role === 'captions').flatMap((t) => t.clips.map((c, i) => [c.id, { was: c, next: t.clips[i + 1]?.start }])));
    const plans = new Map<string, Plan>();
    for (const track of seq.tracks) {
      if (track.role !== 'captions' || !means.canEdit(track)) continue;
      for (const clip of track.clips) {
        if (!clip.caption) continue;
        const { was, next } = known.get(clip.id) ?? {};
        // Cut in the moment after its last word, a caption leaves a piece that says nothing.
        if (!clip.caption.words.length && (!was || was.caption?.words.length)) plans.set(clip.id, { pieces: [] });
        // Whose words the edit itself has changed, it has put where they belong.
        else if (keeper.needed && was?.caption && was.caption.words === clip.caption.words && !means.places.has(clip.id)) {
          const plan = keeper.plan(was, track, next);
          if (plan) plans.set(clip.id, plan);
        }
      }
    }
    const brought = seq.id === after.activeSequenceId ? keeper.brought(means.transcripts, !means.copied.has(seq.id)) : new Map<string, TimelineWord[]>();
    return plans.size || brought.size ? [{ id: seq.id, plans, brought }] : [];
  });
  if (!jobs.length) return { project: after, notes: [] };

  const [said, written]: [string[], string[]] = [[], []];
  const project = produce(after, (draft) => {
    for (const { id, plans, brought } of jobs) {
      const seq = draft.sequences[id]!;
      for (const track of seq.tracks) {
        if (!track.clips.some((c) => plans.has(c.id))) continue;
        const loose: { clip: Clip; lost: 'cut' | 'gone' }[] = [];
        const firm: Clip[] = [];
        for (const clip of track.clips as Clip[]) {
          const plan = plans.get(clip.id);
          if (!plan) firm.push(clip);
          else if ('lost' in plan) loose.push({ clip, lost: plan.lost });
          else if (!plan.pieces.length) {
            const { words } = clip.caption!;
            if (words.length) (words.some((w) => w.ref) ? said : written).push(clip.name);
          }
          else plan.pieces.forEach((piece, i) => {
            const own = i ? { ...clone(clip), id: means.newId('clp') } : clip;
            if (own.start !== piece.start) own.start = piece.start;
            if (own.duration !== piece.end - piece.start) own.duration = piece.end - piece.start;
            const words = own.caption!.words;
            if (words.length !== piece.words.length || piece.words.some((w, n) => w.start !== words[n]!.start || w.end !== words[n]!.end || w.text !== words[n]!.text)) {
              own.caption!.words = piece.words.map((w) => ({ ...w }));
              own.name = wordsText(own.caption!.words);
            }
            firm.push(own);
          });
        }
        track.clips = firm;
        apart(track);
        for (const { clip, lost } of loose) {
          const start = freePlace(track.clips, clip.duration, clip.start);
          if (lost === 'gone' && start !== clip.start) {
            written.push(clip.name);
            continue;
          }
          clip.start = start;
          track.clips.push(clip);
          sortTrack(track);
        }
      }
      if (!brought.size) continue;
      const ctx = new CommandContext(draft as Project, means.actor, means.newId, means.now, means.transcripts);
      const cuts = cutsIn(ctx);
      for (const [trackId, words] of brought) {
        const track = seq.tracks.find((t) => t.id === trackId) as Track | undefined;
        if (track?.captionStyle) bringBack(ctx, track, words, cuts);
      }
    }
  });
  const notes = [
    // A person sees that captions go with what was said, and expects it.
    ...(said.length && means.actor === 'ai' ? [`${counted(said.length, 'caption')} went with the words ${said.length === 1 ? 'it' : 'they'} showed.`] : []),
    ...(written.length ? [wentWith(written)] : []),
  ];
  return { project, notes };
}
