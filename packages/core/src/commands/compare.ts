/** Takes back single differences between a timeline and an earlier state of it, or another timeline. What they are is worked out in compare.ts. */
import { current, isDraft, type Draft } from 'immer';
import { z } from 'zod';
import { takeBuses } from '../buses';
import { retimeWords, wordsText } from '../captions';
import { freePlace, goAlong, mainTrack } from '../closed';
import { atRate, compare, type Comparison, type Piece, type Remedy } from '../compare';
import { filmOf, placesIn, storyOf } from '../notes';
import { exactFps } from '../time';
import { allClips, clipEnd, closeGap, clearRange, findClip, insertClip, isFree, openGap, removeClip, sourceSpan, trimHead, trimTail } from '../timeline';
import type { Clip, Project, Sequence, Track } from '../types';
import { isSoundPath, keysOn, sameEffects, unlikeClips } from '../unlike';
import { clone } from '../util';
import { command, CommandError, type CommandContext } from './define';
import { putClip } from './edit';
import { insideOf } from './scenes';

type Step<T extends Remedy['type']> = Extract<Remedy, { type: T }>;

/** The state of something as it is now, which later changes leave alone. */
const plain = <T extends object>(value: T): T => (isDraft(value) ? current(value as Draft<T>) as T : clone(value));

/** The part of a clip between two frames, as a clip of its own. What stood on an end that is not in it is not in it either. */
function partOf(clip: Clip, from: number, to: number, fps: number): Clip | null {
  const part = clone(clip);
  const [head, tail] = [Math.max(0, from - clip.start), Math.max(0, clipEnd(clip) - to)];
  if (part.duration - head - tail < 1) return null;
  trimTail(part, -tail, fps);
  trimHead(part, head, fps);
  if (tail) {
    delete part.motionOut;
    delete part.transitionOut;
    part.audio.fadeOut = 0;
  }
  if (head) {
    delete part.motionIn;
    delete part.transitionIn;
    part.audio.fadeIn = 0;
  }
  if (part.caption) part.caption.words = part.caption.words.filter((w) => w.start + w.end >= 0 && (w.start + w.end) / 2 < part.duration / exactFps(fps));
  return part;
}

/** Seconds between two words that touch. */
const NEARLY = 0.05;

const give = <K extends keyof Clip>(to: Clip, from: Clip, ...keys: K[]): void => {
  for (const key of keys) {
    if (from[key] === undefined) delete to[key];
    else to[key] = clone(from[key]);
  }
};

class Back {
  private readonly then: Sequence;
  private found!: Comparison;
  private readonly placed = new Set<string>();

  constructor(private readonly ctx: CommandContext, private readonly source: Sequence, private readonly sequences: Project['sequences']) {
    this.then = atRate(source, ctx.fps);
  }

  private look = (): Comparison => compare(this.then, plain(this.ctx.seq), plain(this.ctx.project), this.source, { sequences: this.sequences });

  /** Several can stand in one another's way, so whatever has no room yet is tried again after the others. */
  all(ids: readonly string[]): string[] {
    const { ctx } = this;
    const done: string[] = [];
    let left = [...ids];
    for (let problem: CommandError | undefined, before = -1; left.length && before !== done.length; ) {
      before = done.length;
      left = left.filter((id) => {
        const state = plain(ctx.seq);
        try {
          if (this.take(id)) done.push(id);
          return false;
        } catch (error) {
          if (!(error instanceof CommandError)) throw error;
          problem ??= error;
          ctx.project.sequences[state.id] = clone(state);
          return true;
        }
      });
      if (!done.length && problem) throw problem;
    }
    if (left.length) ctx.note(`${left.length} of them could not be taken back.`);
    return done;
  }

  private take(id: string): boolean {
    this.found = this.look();
    const difference = this.found.differences.find((d) => d.id === id);
    if (!difference) return false;
    if (typeof difference.back === 'string') throw new CommandError(`${difference.what} cannot be taken back alone. ${difference.back}`);
    for (const step of difference.back) this.step(step);
    for (const id of this.placed) {
      const found = findClip(this.ctx.seq, id);
      if (!found) continue;
      if (found.clip.caption) this.whole(found);
      this.ctx.places.set(id, found.clip.start);
    }
    return true;
  }

  /** A caption that is back where it was lasts as long as it did, to the frame. A few of them more or less are in no list of differences. */
  private whole({ clip, track }: { clip: Clip; track: Track }): void {
    const was = allClips(this.then).find((old) => old.clip.caption && this.found.became.get(old.clip.id)?.join() === clip.id)?.clip;
    if (!was || was.start !== clip.start || wordsText(was.caption!.words) !== wordsText(clip.caption!.words) || Math.abs(was.duration - clip.duration) > exactFps(this.ctx.fps) / 4) return;
    if (!isFree({ ...track, clips: track.clips.filter((c) => c.id !== clip.id) }, was.start, clipEnd(was))) return;
    clip.duration = was.duration;
    clip.caption!.words = clone(was.caption!.words);
  }

  private step(step: Remedy): void {
    switch (step.type) {
      case 'bring': return this.bring(step);
      case 'cut': return this.inStory((main) => this.cut(main, step));
      case 'order': return this.order(step);
      case 'put': return this.put(this.old(step.was), step.to);
      case 'drop': return this.drop(step.is);
      case 'time': return this.time(step);
      case 'source': return this.sourceOf(step);
      case 'pace': return this.pace(step);
      case 'words': return this.words(step);
      case 'look': return this.dress(step);
      case 'scene': return this.scene(step);
      case 'lane': return this.lane(step);
      case 'unlane': return this.unlane(step);
      case 'track': return this.track(step);
      case 'buses': return takeBuses(this.ctx.seq, this.then);
      case 'frame': this.ctx.seq.background = this.then.background;
    }
  }

  // -------------------------------------------------------------------------------------------------------------------
  // The main track, and what goes along with it

  /** Changes the main track. What lies over it goes along. */
  private inStory(work: (main: Track) => void): void {
    const { ctx } = this;
    const main = mainTrack(ctx.seq);
    if (!main) throw new CommandError('There is no main track to put it back on.', 'Add one first.');
    ctx.assertEditable(main);
    const before = plain(ctx.seq);
    work(main);
    const places = this.places(before);
    const lengths = this.lengths(before);
    // What gets shorter makes room first.
    for (const [id, [from, to]] of lengths) {
      const { clip } = findClip(ctx.seq, id)!;
      const own = places.get(id) ?? from;
      const at = clip.duration === to - from || own <= from - clip.duration || own >= to ? from : own;
      places.set(id, Math.max(at, from));
      trimTail(clip, Math.min(0, to - at - clip.duration), ctx.fps);
      trimHead(clip, Math.max(0, from - at), ctx.fps);
    }
    goAlong(ctx.seq, before, (track) => ctx.canEdit(track), { assets: ctx.project.assets, places, captions: true });
    for (const [id, [from, to]] of lengths) {
      const { clip, track } = findClip(ctx.seq, id)!;
      const i = track.clips.findIndex((c) => c.id === id);
      trimHead(clip, Math.min(0, Math.max(from, i ? clipEnd(track.clips[i - 1]!) : 0) - clip.start), ctx.fps);
      trimTail(clip, Math.max(0, Math.min(to, track.clips[i + 1]?.start ?? to) - clipEnd(clip)), ctx.fps);
    }
    for (const id of places.keys()) this.placed.add(id);
    this.tails(before);
    this.heal(before);
  }

  /** What only went along with the story and got shorter or longer with it does so again: from where to where, by its id. */
  private lengths(before: Sequence): [string, readonly [number, number]][] {
    const { became, pushed } = this.found;
    const along = [...pushed].filter(([id, [from, to]]) => {
      const [now, ...others] = became.get(id) ?? [];
      const place = now === undefined || others.length ? null : findClip(before, now);
      return place && this.ctx.canEdit(place.track) && place.clip.start === from && clipEnd(place.clip) === to;
    });
    if (!along.some(([id, [from, to]]) => to - from !== this.old(id).clip.duration)) return [];
    const next = this.look().pushed;
    return along.flatMap(([id]) => (next.has(id) ? [[became.get(id)![0]!, next.get(id)!]] : []));
  }

  /** Music that lasted as long as the video still does, and gets no more of its file than it had. */
  private tails(before: Sequence): void {
    const { ctx, then } = this;
    const endOf = (seq: Sequence) => clipEnd(mainTrack(seq)?.clips.at(-1) ?? { start: 0, duration: 0 });
    const second = (clip: Clip) => clip.sourceIn + sourceSpan(clip, ctx.fps);
    for (const id of this.found.tails) {
      const [found, last] = [findClip(ctx.seq, id), findClip(before, id)?.clip];
      const was = allClips(then).find(({ clip }) => this.found.became.get(clip.id)?.at(-1) === id)?.clip;
      if (!found || !last || !was || !ctx.canEdit(found.track)) continue;
      const { clip, track } = found;
      // It runs over the end again as soon as the video is as long as it was.
      const over = clipEnd(last) !== endOf(before) || endOf(ctx.seq) >= endOf(then) ? clipEnd(was) - endOf(then) : 0;
      const by = Math.min(endOf(ctx.seq) + over - clipEnd(clip), Math.round(((second(was) - second(clip)) / clip.speed) * exactFps(ctx.fps)));
      if (by < 0 || isFree(track, clipEnd(clip), clipEnd(clip) + by)) trimTail(clip, Math.max(1 - clip.duration, by), ctx.fps);
    }
  }

  /**
   * Where the clips that both timelines have belong after a change of the story: as far as it is again what it was, so are they. Those that stayed
   * where they were when it changed do so now as well. Those that somebody moved since are not in here, and go along with their footage.
   */
  private places(before: Sequence): Map<string, number> {
    const { fps } = this.ctx;
    const story = storyOf(this.then);
    const [last, next] = [before, plain(this.ctx.seq)].map((seq) => placesIn(story, seq, this.found.became)) as [ReturnType<typeof placesIn>, ReturnType<typeof placesIn>];
    const places = new Map<string, number>();
    for (const { clip: was, track } of allClips(this.then)) {
      for (const id of track === mainTrack(this.then) ? [] : (this.found.became.get(was.id) ?? [])) {
        const clip = findClip(before, id)?.clip;
        if (!clip) continue;
        // A part of it says by its seconds which one it is. Titles and captions keep count of them as well.
        const then = was.start + (clip.ramp?.length ? 0 : Math.round(((clip.sourceIn - was.sourceIn) / (clip.speed || 1)) * exactFps(fps)));
        const { at, gone } = last(then);
        const close = was.caption ? exactFps(fps) / 4 : 1;
        const near = Math.abs(at - clip.start) <= close;
        const off = gone || !near ? 0 : clip.start - at;
        const to = next(then).at;
        // At another speed, a frame can be found one beside its place.
        if (near || (this.ctx.seq.closedUp && this.found.inPlace.has(was.id))) places.set(id, Math.abs(off) <= 1 && Math.abs(to - then) <= 1 ? then : to + off);
        else if (Math.abs(clip.start - then) <= (was.caption ? close : 0)) places.set(id, then);
      }
    }
    return places;
  }

  /** Two parts of one clip that something stood between are one again when nothing does any more. */
  private heal(before: Sequence): void {
    for (const [was, ids] of this.found.became) {
      for (let i = 1; i < ids.length; i++) {
        const [a, b] = [findClip(before, ids[i - 1]!), findClip(before, ids[i]!)];
        const [left, right] = [findClip(this.ctx.seq, ids[i - 1]!), findClip(this.ctx.seq, ids[i]!)];
        if (!a || !b || !left || !right || left.track.id !== right.track.id || clipEnd(a.clip) === b.clip.start || clipEnd(left.clip) !== right.clip.start || left.clip.ramp?.length || !this.alike(left.track, left.clip, right.clip)) continue;
        removeClip(right.track, right.clip.id);
        this.extendTail(left.clip, right.clip, this.old(was).clip);
        ids.splice(i--, 1);
      }
    }
  }

  private bring({ from, to: wanted, was }: Step<'bring'>): void {
    const { ctx } = this;
    const end = from.at + from.duration;
    let to = wanted;
    this.inStory((main) => {
      // A beginning that was trimmed left its hole in front of the clip.
      const next = main.clips.find((c) => c.start === to);
      if (next) to -= Math.max(0, Math.min(from.duration, this.holeBefore(main.clips, next) - this.hadBefore(next)));
      if (!isFree(main, to, to + from.duration)) {
        openGap([main], to, from.duration, ctx.fps, ctx.clipId);
        this.absorb(main, to + from.duration, from.duration);
      }
      for (const clip of mainTrack(this.then)?.clips ?? []) if (clip.start < end && clipEnd(clip) > from.at) this.lay(main, clip, from.at, end, to);
    });
    for (const id of was) {
      const { clip, track } = this.old(id);
      const home = this.homeOf(track);
      const start = to + clip.start - from.at;
      if (!ctx.canEdit(home)) ctx.note(`"${home.name}" is locked, so nothing came back there.`);
      // What went completely comes back whole, also when it reached over the stretch.
      else if (!this.found.became.get(id)?.length && start >= 0 && isFree(home, start, start + clip.duration)) this.put({ clip, track }, start);
      else this.lay(home, clip, from.at, end, to);
    }
  }

  /** A hole that was not there before was left by what is coming back, so it takes up what moved on. */
  private absorb(main: Track, from: number, most: number): void {
    const later = main.clips.filter((c) => c.start > from).find((c) => this.holeBefore(main.clips, c) > this.hadBefore(c));
    if (later) closeGap([main], later.start, Math.min(most, this.holeBefore(main.clips, later) - this.hadBefore(later)));
  }

  private holeBefore = (clips: readonly Clip[], clip: Clip | undefined): number => (clip ? clip.start - Math.max(0, ...clips.filter((c) => c.start < clip.start).map(clipEnd)) : 0);

  /** The hole that was in front of a clip of the story in the earlier timeline. */
  private hadBefore(clip: Clip | undefined): number {
    const story = mainTrack(this.then)?.clips ?? [];
    return this.holeBefore(story, story.find((c) => clip && this.found.became.get(c.id)?.[0] === clip.id));
  }

  /** Puts a stretch of an earlier clip back. Where the clip still has a part beside it, that part becomes longer instead. */
  private lay(track: Track, was: Clip, from: number, end: number, to: number): void {
    const { ctx } = this;
    const part = partOf(was, from, end, ctx.fps);
    if (!part) return;
    part.start += to - from;
    if (!isFree(track, part.start, clipEnd(part))) return;
    const parts = new Set(this.found.became.get(was.id));
    const mine = (clip: Clip | undefined) => (clip && parts.has(clip.id) && !clip.ramp?.length && this.runsOn(track, clip, part) ? clip : undefined);
    const left = mine(track.clips.find((c) => clipEnd(c) === part.start));
    const right = mine(track.clips.find((c) => c.start === clipEnd(part)));
    if (!left && !right) {
      insertClip(track, this.asOwn(part));
      return void this.found.became.set(was.id, [...parts, part.id]);
    }
    if (!left) return this.extendHead(right!, part, was);
    this.extendTail(left, part, was);
    if (!right || !this.alike(track, left, right)) return;
    removeClip(track, right.id);
    this.extendTail(left, right, was);
  }

  /** Whether nothing is missing between two parts of a clip that touch. */
  private runsOn(track: Track, a: Clip, b: Clip): boolean {
    // In the story, any part of a still is as good as another.
    if (!filmOf(a) && !filmOf(b) && track.id === mainTrack(this.ctx.seq)?.id) return true;
    if (filmOf(a) !== filmOf(b) || a.reversed !== b.reversed || Math.abs(a.speed - b.speed) > 1e-4) return false;
    const [first, second] = a.start < b.start ? [a, b] : [b, a];
    const shift = ((second.start - first.start) / exactFps(this.ctx.fps)) * a.speed;
    const jump = a.reversed ? second.sourceIn + (second.duration / exactFps(this.ctx.fps)) * a.speed - (first.sourceIn + (first.duration / exactFps(this.ctx.fps)) * a.speed) + shift : second.sourceIn - first.sourceIn - shift;
    return Math.abs(jump) * exactFps(this.ctx.fps) < 1.5;
  }

  private alike(track: Track, left: Clip, right: Clip): boolean {
    const { look, sound } = unlikeClips(plain(left), plain(right), { head: right.start - left.start, first: false, last: false, reshaped: false });
    return this.runsOn(track, left, right) && !look.length && !sound.length && left.text?.text === right.text?.text;
  }

  private extendTail(clip: Clip, by: Clip, was: Clip): void {
    const had = clip.duration;
    const shift = had / exactFps(this.ctx.fps);
    const words = by.caption && clone(by.caption.words).map((w) => ({ ...w, start: w.start + shift, end: w.end + shift }));
    trimTail(clip, by.duration, this.ctx.fps);
    // A caption that was cut short can still have the words behind the cut.
    const said = clip.caption?.words.at(-1)?.end ?? 0;
    if (clip.caption && words) clip.caption.words.push(...words.filter((w) => w.start > said - NEARLY));
    give(clip, by, 'motionOut', 'transitionOut');
    clip.audio.fadeOut = by.audio.fadeOut;
    this.regrow(clip, was, [had, by.duration]);
    if (clip.caption) clip.name = wordsText(clip.caption.words);
  }

  private extendHead(clip: Clip, by: Clip, was: Clip): void {
    const had = clip.duration;
    trimHead(clip, -by.duration, this.ctx.fps);
    const first = clip.caption?.words[0]?.start ?? Infinity;
    if (clip.caption && by.caption) clip.caption.words.unshift(...clone(by.caption.words.filter((w) => w.end < first + NEARLY)));
    give(clip, by, 'motionIn', 'transitionIn');
    clip.audio.fadeIn = by.audio.fadeIn;
    this.regrow(clip, was, [had, by.duration]);
    if (clip.caption) clip.name = wordsText(clip.caption.words);
  }

  /** An entrance, an exit or a fade that only got shorter because one of the two parts was too short for it gets its length back. */
  private regrow(clip: Clip, was: Clip, parts: readonly number[]): void {
    for (const key of ['motionIn', 'motionOut'] as const) {
      const [now, old] = [clip[key], was[key]];
      if (now && old && parts.includes(now.duration) && old.duration > now.duration) now.duration = Math.min(old.duration, clip.duration);
    }
    for (const key of ['fadeIn', 'fadeOut'] as const) if (parts.includes(clip.audio[key]) && was.audio[key] > clip.audio[key]) clip.audio[key] = Math.min(was.audio[key], clip.duration);
  }

  /** Takes a stretch out of the main track and closes it, except for a gap that was there before. */
  private cut(main: Track, { from }: Step<'cut'>): void {
    const { ctx } = this;
    const end = from.at + from.duration;
    const next = main.clips.find((c) => c.start >= end);
    const keep = Math.max(0, Math.min(from.duration, this.hadBefore(next) - this.holeBefore(main.clips, next)));
    clearRange(main, from.at, end, ctx.fps, ctx.clipId);
    closeGap([main], end, from.duration - keep);
  }

  private order({ was, is }: Step<'order'>): void {
    const { ctx } = this;
    const first = this.old(was[0]!);
    // The frame of the earlier clip that comes back first.
    const at = this.headIn(first.clip, plain(ctx.clip(is[0]!).clip), was, is);
    const moving = is.map((id) => ctx.clip(id)).map(({ clip, track }) => ({ clip: plain(clip), track }));
    const home = this.homeOf(first.track);
    const start = first.clip.start + (first.track.id === mainTrack(this.then)?.id ? at : 0);
    let to = start;
    const next = (clip: Clip): Clip => {
      to += clip.duration;
      return { ...clone(clip), start: to - clip.duration };
    };
    this.inStory((main) => {
      for (const { clip, track } of moving) {
        const end = clipEnd(findClip(ctx.seq, clip.id)!.clip);
        removeClip(track, clip.id);
        if (track.id === main.id) closeGap([main], end, clip.duration);
      }
      // Without them, a comparison says where they are missing.
      const gone = this.look().differences.find((d) => Array.isArray(d.back) && d.back.some((s) => (s.type === 'bring' && start >= s.from.at && start < s.from.at + s.from.duration) || (s.type === 'put' && s.was === first.clip.id)));
      to = gone?.now.at ?? start;
      if (home.id !== main.id) return;
      const length = moving.reduce((sum, { clip }) => sum + clip.duration, 0);
      if (!isFree(main, to, to + length)) openGap([main], to, length, ctx.fps, ctx.clipId);
      for (const { clip } of moving) insertClip(main, next(clip));
    });
    if (home.id !== mainTrack(ctx.seq)?.id) for (const { clip } of moving) this.settle(home, next(clip));
  }

  /** Frames of an earlier clip before the first one that a part of it shows. */
  private headIn(old: Clip, part: Clip, was: readonly string[], is: readonly string[]): number {
    if (was.flatMap((id) => this.found.became.get(id) ?? []).length === is.length || !filmOf(part)) return 0;
    const seconds = part.reversed ? old.sourceIn - part.sourceIn + ((old.duration - part.duration) / exactFps(this.ctx.fps)) * part.speed : part.sourceIn - old.sourceIn;
    return Math.max(0, Math.min(old.duration - 1, Math.round((seconds / part.speed) * exactFps(this.ctx.fps))));
  }

  // -------------------------------------------------------------------------------------------------------------------
  // The other tracks

  private old(id: string): { clip: Clip; track: Track } {
    const found = findClip(this.then, id);
    if (!found) throw new CommandError('The earlier timeline does not have that clip any more.', 'Compare them again.');
    return found;
  }

  /** The track something was on, made again when it is gone. */
  private homeOf(was: Track): Track {
    const { ctx, then } = this;
    const { tracks } = ctx.seq;
    const now = tracks.find((t) => t.id === was.id) ?? tracks.find((t) => t.kind === was.kind && t.role === was.role);
    if (now) return now;
    const below = then.tracks.slice(0, then.tracks.indexOf(was)).findLast((t) => tracks.some((n) => n.id === t.id));
    const at = below ? tracks.findIndex((t) => t.id === below.id) + 1 : 0;
    const taken = Object.values(ctx.project.sequences).some((s) => s.tracks.some((t) => t.id === was.id));
    tracks.splice(at, 0, { ...clone({ ...was, clips: [] }), id: taken ? ctx.newId('trk') : was.id });
    return tracks[at]!;
  }

  /** The id it had, unless another timeline of this project uses it: then this is a copy. */
  private asOwn(clip: Clip): Clip {
    const { ctx } = this;
    if (!Object.values(ctx.project.sequences).some((s) => findClip(s, clip.id))) return clip;
    clip.id = ctx.clipId();
    const ids = new Map(clip.effects.map((e) => [e.id, ctx.newId('fx')]));
    clip.keyframes = keysOn(clip.keyframes, ids, 0);
    for (const effect of clip.effects) effect.id = ids.get(effect.id)!;
    if (this.source.id !== ctx.seq.id) {
      delete clip.linkId;
      delete clip.groupId;
    }
    return clip;
  }

  /** On the track it belongs to, or beside it when something else is there by now. Captions stay together. */
  private settle(home: Track, clip: Clip): void {
    const { ctx } = this;
    ctx.assertEditable(home);
    if (isFree(home, clip.start, clipEnd(clip))) return insertClip(home, clip);
    if (home.role !== 'captions') return void putClip(ctx, clip, { track: home, ...(home.role ? { role: home.role } : {}), mode: 'place' });
    const start = freePlace(home.clips, clip.duration, clip.start);
    if (Math.abs(start - clip.start) > exactFps(ctx.fps) / 4) throw new CommandError(`Another caption is where "${clip.name}" belongs.`, 'Take back the other changes around it first.');
    insertClip(home, { ...clip, start });
  }

  private put({ clip, track }: { clip: Clip; track: Track }, to: number): void {
    this.settle(this.homeOf(track), this.asOwn({ ...clone(clip), start: to }));
  }

  private drop(ids: readonly string[]): void {
    for (const id of ids) removeClip(this.ctx.clip(id).track, id);
  }

  /** The time it had. How it looks and what it says stays as it is now. */
  private time({ was, is, to, head }: Step<'time'>): void {
    const [first] = is.map((id) => clone(plain(this.ctx.clip(id).clip)));
    const old = was.map((id) => this.old(id));
    this.drop(is);
    old.forEach(({ clip, track }, i) => {
      const now = i ? this.asOwn(clone(clip)) : first!;
      give(now, clip, 'sourceIn', 'speed', 'reversed', 'ramp', 'duration');
      if (!i) {
        now.keyframes = keysOn(now.keyframes, new Map(), -head);
        if (now.caption && clip.caption && wordsText(now.caption.words) === wordsText(clip.caption.words)) now.caption.words = clone(clip.caption.words);
      }
      now.start = to + clip.start - old[0]!.clip.start;
      this.settle(this.homeOf(track), now);
    });
  }

  // -------------------------------------------------------------------------------------------------------------------
  // What a clip shows and says

  private sourceOf({ was, is }: Step<'source'>): void {
    const { clip, track } = this.ctx.clip(is[0]!);
    const old = this.old(was).clip;
    const rest = is.slice(1);
    const end = clipEnd(this.ctx.clip(is.at(-1)!).clip);
    this.resize(track, clip, end, clip.start + old.duration - end, () => {
      for (const id of rest) removeClip(track, id);
      give(clip, old, 'kind', 'name', 'assetId', 'sequenceId', 'fill', 'sourceIn', 'speed', 'reversed', 'ramp', 'preservePitch', 'duration', 'timed');
      delete clip.pendingJobId;
    });
  }

  private pace({ was, is }: Step<'pace'>): void {
    const { fps } = this.ctx;
    const old = this.old(was).clip;
    // Parts of odd lengths would add up to a frame too many.
    let rest = 0;
    for (const id of is) {
      const { clip, track } = this.ctx.clip(id);
      const exact = (sourceSpan(clip, fps) / old.speed) * exactFps(fps) + rest;
      const duration = Math.max(1, Math.round(exact));
      rest = exact - duration;
      this.resize(track, clip, clipEnd(clip), duration - clip.duration, () => {
        give(clip, old, 'speed', 'reversed', 'ramp', 'preservePitch');
        clip.duration = duration;
      });
    }
  }

  /** Changes a clip that gets longer or shorter by that. The story opens or closes behind it. Elsewhere it goes beside its track when there is no room. */
  private resize(track: Track, clip: Clip, end: number, longer: number, change: () => void): void {
    const { ctx } = this;
    if (track.id === mainTrack(ctx.seq)?.id) {
      return this.inStory((main) => {
        if (longer > 0 && !isFree(main, end, end + longer)) openGap([main], end, longer, ctx.fps, ctx.clipId);
        change();
        if (longer < 0) closeGap([main], end, -longer);
      });
    }
    const room = longer <= 0 || isFree(track, end, end + longer);
    change();
    if (room) return;
    const moved = clone(plain(clip));
    removeClip(track, clip.id);
    this.settle(track, moved);
  }

  private words({ was, is }: Step<'words'>): void {
    const { clip } = this.ctx.clip(is);
    const old = this.old(was).clip;
    if (clip.text && old.text) clip.text.text = old.text.text;
    if (clip.caption && old.caption) clip.caption.words = clip.duration === old.duration ? clone(old.caption.words) : retimeWords(clone(plain(clip.caption.words)), wordsText(old.caption.words));
    if (clip.card && old.card) clip.card.fields = clone(old.card.fields);
    clip.name = old.name;
  }

  private scene({ was, is }: Step<'scene'>): void {
    const scene = insideOf(this.ctx, this.ctx.clip(is).clip);
    Object.assign(scene, clone(this.sequences[this.old(was).clip.sequenceId!]), { id: scene.id });
  }

  private dress({ was, is, fields, sound }: Step<'look'>): void {
    const old = this.old(was).clip;
    for (const piece of is) this.wear(this.ctx.clip(piece.id).clip, old, piece, fields, sound);
  }

  private wear(clip: Clip, old: Clip, { head, first, last }: Piece, fields: readonly (keyof Clip)[], sound: boolean): void {
    const { ctx } = this;
    const ids = sameEffects(old.effects, clip.effects);
    if (fields.includes('effects')) {
      for (const { id } of old.effects) if (!ids.has(id)) ids.set(id, ctx.newId('fx'));
      clip.effects = clone(old.effects).map((effect) => ({ ...effect, id: ids.get(effect.id)! }));
    }
    for (const field of fields) {
      if (field === 'effects') continue;
      if (field === 'text') clip.text = { ...clone(old.text!), text: clip.text!.text };
      else if (field === 'caption') clip.caption!.style = clone(old.caption!.style);
      else if (field === 'audio') clip.audio = { ...clone(old.audio), fadeIn: first ? Math.min(old.audio.fadeIn, clip.duration) : clip.audio.fadeIn, fadeOut: last ? Math.min(old.audio.fadeOut, clip.duration) : clip.audio.fadeOut };
      else if (field === 'keyframes') {
        const mine = ([path]: [string, unknown]) => isSoundPath(path) === sound;
        clip.keyframes = Object.fromEntries([...Object.entries(clip.keyframes).filter((e) => !mine(e)), ...Object.entries(keysOn(old.keyframes, ids, head)).filter(mine)]);
      } else give(clip, old, field);
    }
    for (const motion of [clip.motionIn, clip.motionOut]) if (motion) motion.duration = Math.max(1, Math.min(motion.duration, clip.duration));
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Tracks

  private lane({ was }: Step<'lane'>): void {
    const track = this.then.tracks.find((t) => t.id === was)!;
    const place = placesIn(storyOf(this.then), plain(this.ctx.seq), this.found.became);
    const gone = track.clips.filter((c) => !this.found.became.get(c.id)?.length);
    let after = 0;
    for (const clip of gone) {
      if ((clip.assetId && !this.ctx.project.assets[clip.assetId]) || (clip.sequenceId && !this.ctx.project.sequences[clip.sequenceId])) {
        this.ctx.note(`"${clip.name}" is not in this project any more, so it stayed out.`);
        continue;
      }
      const at = place(clip.start);
      // Captions of a part that was cut out have nothing to stand over.
      if (at.gone) continue;
      const start = Math.max(after, at.at);
      this.put({ clip, track }, start);
      after = start + clip.duration;
    }
  }

  private unlane({ is }: Step<'unlane'>): void {
    const { seq } = this.ctx;
    const track = seq.tracks.find((t) => t.id === is);
    if (!track) return;
    this.ctx.assertEditable(track);
    if (this.then.tracks.some((t) => t.id === is || (t.kind === track.kind && t.role === track.role))) track.clips = [];
    else seq.tracks.splice(seq.tracks.indexOf(track), 1);
  }

  private track({ was, is, fields }: Step<'track'>): void {
    const [old, now] = [this.then.tracks.find((t) => t.id === was)!, this.ctx.track(is)] as unknown as [Record<string, unknown>, Record<string, unknown>];
    // A lock keeps clips from being changed. Whether a track is heard or seen can be set at any time.
    for (const field of fields) {
      if (old[field] === undefined) delete now[field];
      else now[field] = clone(old[field]);
    }
  }
}

export const compareCommands = [
  command({
    name: 'take_back', title: 'Take back a change', group: 'sequence', ai: false,
    description: 'Puts single differences between the open sequence and an earlier state of it back to how they were. "from" is that earlier sequence as a whole, "ids" are those that compare() gave the differences. "sequences" are all of the earlier project, for what stood on its scenes; left out, "from" is one of this project.',
    input: z.object({
      from: z.custom<Sequence>((v) => typeof v === 'object' && v !== null && 'tracks' in v && 'fps' in v),
      ids: z.array(z.string()).min(1).max(500),
      sequences: z.custom<Project['sequences']>((v) => typeof v === 'object' && v !== null).optional(),
    }),
    run(ctx, { from, ids, sequences = plain(ctx.project).sequences }) {
      const done = new Back(ctx, from, sequences).all(ids);
      if (!done.length) throw new CommandError('That is not different any more.', 'Compare the timelines again.');
      return { takenBack: done };
    },
  }),
];
