/**
 * Plays a sequence in a canvas while it is being edited. Sound is the clock: the picture shows whatever frame the
 * listener is hearing, and leaves frames out when it cannot keep up.
 */
import { clipAt, exactFps, framesToSeconds, makeAsset, makeClip, makeTrack, mediaNeeds, sequenceDuration, type MediaNeed, type Project, type Sequence } from '@cutroom/core';
import type { Compositor, DrawnLayer, Levels, MediaUrl, Player, PlayerEvents, PlayerState, Sampled, StillOptions } from './contract';
import { LiveSound, type Run } from './audio/live';
import { RATE } from './audio/sound';
import { frameToSample } from './audio/voice';
import { renderStills } from './exporter';
import { createCompositor, cubeLut } from './gl/index';
import { Pictures } from './media/pictures';

type Canvas = HTMLCanvasElement | OffscreenCanvas;

/** Frames decoded ahead of the playhead, and seconds before a cut at which the next clip gets its decoder. */
const AHEAD = 8;
const WARM_SECONDS = 1.2;
/** Frames to have ready when a clip comes on. */
const OPENING = 3;
/** Time from drawing to the light leaving the screen. */
const DISPLAY_MS = 18;
/** The user is told that playback waits after this long. */
const WAITING_AFTER_MS = 150;
/** With no picture at all for this long, the sound stops and waits. */
const HOLD_AFTER_MS = 250;
/** While the playhead is dragged, a picture gets this long to arrive before the next place is aimed at. */
const AIM_MS = 150;
/** After this long, the closest picture at hand is better than none. */
const ROUGH_AFTER_MS = 60;
/** Two seeks closer together than this are a drag. Playback goes on when the last one is this old. */
const DRAG_MS = 300;
const RESUME_MS = 180;
/** The id of the sequence that is made of films. */
const FILMS = 'films';
/** Films are looked for again once nothing has been changed for this long. */
const SETTLED_MS = 300;

const sameSet = (a: ReadonlySet<string>, b: ReadonlySet<string>): boolean => a.size === b.size && [...a].every((id) => b.has(id));
const sameLayers = (a: DrawnLayer[], b: DrawnLayer[]): boolean =>
  a.length === b.length && a.every((x, i) => x.clipId === b[i]!.clipId && (Object.keys(x.box) as (keyof DrawnLayer['box'])[]).every((k) => x.box[k] === b[i]!.box[k]));

/** Someone who wants to know what is on screen, but not all the time. */
interface Watcher {
  width: number;
  /** Milliseconds between two reports. */
  every: number;
  listener: (sampled: Sampled) => void;
  next: number;
  late: ReturnType<typeof setTimeout> | undefined;
}

class ScreenPlayer implements Player {
  private project: Project | null = null;
  private seq: Sequence | null = null;
  private sequenceId = '';
  private filmsOf: Parameters<Player['setFilms']>[0] = () => [];
  /** The films one after the other at their places. It is in the project as well, and nowhere but here. */
  private films: Sequence | null = null;
  /** From when on it is worth asking for films. Infinity: these are the ones there are. */
  private askAt = 0;
  /** How often a film could not be played, by its address. */
  private readonly lost = new Map<string, number>();
  private readonly compositor: Compositor;
  private readonly pictures: Pictures;
  private readonly sound: LiveSound;
  private readonly listeners = new Map<keyof PlayerEvents, Set<(value: never) => void>>();
  private readonly needs = new Map<number, MediaNeed[]>();
  private status: PlayerState = { playing: false, waiting: false, rate: 1, loop: false };
  private bypass: ReadonlySet<string> = new Set();
  private kept: ReadonlySet<string> = new Set();
  private readonly watchers = new Set<Watcher>();
  private layers: DrawnLayer[] = [];

  /** Where the playhead is. */
  private at = 0;
  /** What is on screen, and whether it was drawn from exactly the right pictures. */
  private shown: { frame: number; exact: boolean } | null = null;
  private raf = 0;
  /** While paused: the frame that pictures are being decoded for. */
  private aim: { frame: number; since: number } | null = null;
  private roughTimer: ReturnType<typeof setTimeout> | undefined;
  private soughtAt = -Infinity;
  private resumeTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly reported = new Set<string>();

  private run: Run | null = null;
  /** The range given to play(), if any. */
  private range: { from: number; to: number } | null = null;
  private stop = 0;
  private going = false;
  /** Since when playback stands still, or since when there is nothing to show. */
  private stuckSince: number | null = null;
  private blankSince: number | null = null;

  constructor(
    canvas: Canvas,
    private readonly mediaUrl: MediaUrl,
  ) {
    const onProblem = (assetId: string, message: string) => {
      if (this.reported.has(assetId) || this.withoutFilm(assetId)) return;
      this.reported.add(assetId);
      this.emit('problem', { assetId, message });
    };
    this.compositor = createCompositor(canvas);
    this.compositor.onRestored = this.redraw;
    this.pictures = new Pictures({ mediaUrl, quality: 'preview', parseLut: cubeLut, onProblem, onChange: () => this.arrived(), onLook: this.redraw });
    this.sound = new LiveSound({ mediaUrl, onProblem, onTick: () => this.check() });
    // Text is drawn with a stand-in until its own font has arrived.
    document.fonts.addEventListener('loadingdone', this.redraw);
  }

  get frame(): number {
    return this.at;
  }

  get state(): PlayerState {
    return this.status;
  }

  get size(): { width: number; height: number } {
    const { width, height } = this.compositor;
    return { width, height };
  }

  load(project: Project, sequenceId: string): void {
    if (sequenceId !== this.sequenceId) this.pause();
    this.project = project;
    this.sequenceId = sequenceId;
    this.seq = project.sequences[sequenceId] ?? null;
    this.films = null;
    this.askAt = performance.now() + SETTLED_MS;
    this.needs.clear();
    this.sound.load(project, sequenceId);
    if (this.run) this.follow();
    this.redraw();
  }

  setFilms(filmsOf: Parameters<Player['setFilms']>[0]): void {
    this.filmsOf = filmsOf;
    this.askAt = 0;
  }

  play({ from, to }: { from?: number; to?: number } = {}): void {
    if (!this.seq) return;
    this.range = to === undefined ? null : { from: from ?? 0, to };
    const { first, last } = this.bounds();
    if (last <= first) return;
    // At rest on the last picture there is nothing left to play, so it starts over.
    const start = from ?? (this.at >= last - 1 && this.status.rate > 0 ? first : this.at);
    if (this.status.rate < 0) this.begin(start <= first ? last - 1 : start);
    else this.begin(start >= last ? first : start);
  }

  pause(): void {
    if (!this.status.playing) return;
    clearTimeout(this.resumeTimer);
    // Nothing is drawn in a hidden tab, so there the playhead has to catch up with the sound.
    const at = document.hidden ? this.heard(performance.now()) : this.at;
    this.halt();
    this.set({ playing: false, waiting: false });
    if (at !== this.at) this.emit('frame', (this.at = at));
    this.redraw();
  }

  seek(frame: number): void {
    const at = Math.max(0, Math.round(frame));
    const now = performance.now();
    const dragging = now - this.soughtAt < DRAG_MS;
    this.soughtAt = now;
    clearTimeout(this.resumeTimer);
    if (this.status.playing && !dragging) return this.begin(at);
    if (this.run) this.halt();
    if (dragging && at !== this.at && this.seq) this.sound.scrub(frameToSample(at, this.seq.fps));
    this.at = at;
    if (this.status.playing) this.resumeTimer = setTimeout(() => this.begin(this.at), RESUME_MS);
    this.redraw();
  }

  setRate(rate: number): void {
    const next = Math.min(8, Math.max(-8, rate || 1));
    if (next === this.status.rate) return;
    const at = this.heard(performance.now());
    this.set({ rate: next });
    if (this.run) this.begin(at);
  }

  setLoop(loop: boolean): void {
    if (loop === this.status.loop) return;
    this.set({ loop });
    if (this.run) this.follow();
  }

  setVolume(volume: number): void {
    this.sound.setVolume(volume);
  }

  resize(width: number, height: number): void {
    if (this.compositor.width === Math.round(width) && this.compositor.height === Math.round(height)) return;
    this.compositor.resize(width, height);
    // A resized canvas is empty. Filling it again right away keeps it from flashing.
    if (this.shown) this.draw(this.shown.frame, true);
    this.redraw();
  }

  setBypass(clipIds: ReadonlySet<string>): void {
    if (sameSet(clipIds, this.bypass)) return;
    this.bypass = new Set(clipIds);
    this.needs.clear();
    this.redraw();
  }

  setKept(clipIds: ReadonlySet<string>): void {
    if (sameSet(clipIds, this.kept)) return;
    this.kept = new Set(clipIds);
    this.needs.clear();
    this.redraw();
  }

  levels(): Levels {
    return this.run?.levels() ?? { left: 0, right: 0, tracks: {} };
  }

  onScreen(): DrawnLayer[] {
    if (!this.shown || !this.isFilmed(this.shown.frame)) return this.layers;
    const { layers } = this.compositor.render(this.project!, this.sequenceId, this.shown.frame, this.pictures);
    // Nobody has seen that yet, and the film goes on.
    this.draw(this.shown.frame, true);
    return layers;
  }

  on<K extends keyof PlayerEvents>(event: K, listener: (value: PlayerEvents[K]) => void): () => void {
    const list = this.listeners.get(event) ?? new Set();
    this.listeners.set(event, list);
    list.add(listener);
    return () => void list.delete(listener);
  }

  watch(width: number, perSecond: number, listener: (sampled: Sampled) => void): () => void {
    const watcher: Watcher = { width, every: 1000 / perSecond, listener, next: 0, late: undefined };
    this.watchers.add(watcher);
    this.redraw();
    return () => {
      clearTimeout(watcher.late);
      this.watchers.delete(watcher);
    };
  }

  async stills(frames: number[], options: StillOptions, sequenceId = this.sequenceId): Promise<Blob[]> {
    if (!this.project) return [];
    return renderStills({ project: this.project, sequenceId, mediaUrl: this.mediaUrl, frames, ...options });
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    clearTimeout(this.roughTimer);
    clearTimeout(this.resumeTimer);
    this.listeners.clear();
    for (const { late } of this.watchers) clearTimeout(late);
    this.watchers.clear();
    this.project = null;
    this.seq = null;
    this.run = null;
    document.fonts.removeEventListener('loadingdone', this.redraw);
    this.sound.dispose();
    this.pictures.dispose();
    this.compositor.dispose();
  }

  private emit<K extends keyof PlayerEvents>(event: K, value: PlayerEvents[K]): void {
    for (const listener of this.listeners.get(event) ?? []) (listener as (value: PlayerEvents[K]) => void)(value);
  }

  private set(change: Partial<PlayerState>): void {
    const next = { ...this.status, ...change };
    if ((Object.keys(next) as (keyof PlayerState)[]).every((k) => next[k] === this.status[k])) return;
    this.status = next;
    this.emit('state', next);
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Drawing

  /** Draws the current frame again at the next opportunity. */
  private readonly redraw = (): void => {
    if (this.shown) this.shown.exact = false;
    this.wake();
  };

  private wake(): void {
    this.raf ||= requestAnimationFrame((now) => {
      this.raf = 0;
      if (!this.seq) return;
      if (this.run) {
        this.show(now);
        this.wake();
      } else this.settle();
    });
  }

  /** A picture or an error came in. */
  private arrived(): void {
    if (this.run) this.check();
    else if (!this.shown?.exact || this.shown.frame !== this.at) this.wake();
  }

  /** Asks for the films of what is loaded, and lines them up. */
  private takeFilms(): void {
    this.askAt = Infinity;
    const [project, seq] = [this.project!, this.seq!];
    const { width, height, fps } = seq;
    const films = this.filmsOf(project, seq.id);
    this.films = null;
    this.needs.clear();
    if (!films.length) return;
    // Trouble with a file is only heard of once. One that comes again gets another chance, and has to be able to fail once more.
    const idOf = (url: string) => `${url} ${this.lost.get(url) ?? 0}`;
    const assets = films.map(({ from, to, url }) => makeAsset({ id: idOf(url), kind: 'video', name: 'Film of a section', status: 'ready', width, height, fps: exactFps(fps), duration: framesToSeconds(to - from, fps), files: { proxy: url } }));
    const clips = films.map(({ from, to, url }) => makeClip('video', { id: `${url}@${from}`, start: from, duration: to - from, assetId: idOf(url) }));
    this.films = { ...seq, id: FILMS, tracks: [makeTrack('video', { clips })] };
    this.project = { ...project, assets: { ...project.assets, ...Object.fromEntries(assets.map((asset) => [asset.id, asset])) }, sequences: { ...project.sequences, [FILMS]: this.films } };
  }

  /** Whether a film is played there in place of the timeline. */
  private isFilmed(frame: number): boolean {
    return !!this.run && !!this.films && !this.bypass.size && !this.kept.size && !!clipAt(this.films.tracks[0]!, frame);
  }

  /** Goes on without a film that cannot be played. False when it is none. */
  private withoutFilm(assetId: string): boolean {
    const track = this.films?.tracks[0];
    if (!track?.clips.some((clip) => clip.assetId === assetId)) return false;
    track.clips = track.clips.filter((clip) => clip.assetId !== assetId);
    this.needs.clear();
    const url = this.project!.assets[assetId]!.files.proxy!;
    this.lost.set(url, (this.lost.get(url) ?? 0) + 1);
    this.emit('lost', url);
    return true;
  }

  private needsAt(frame: number): MediaNeed[] {
    let needs = this.needs.get(frame);
    if (!needs) this.needs.set(frame, (needs = mediaNeeds(this.project!, this.isFilmed(frame) ? this.films! : this.seq!, frame)));
    if (this.needs.size > 600) for (const old of [...this.needs.keys()].slice(0, 300)) this.needs.delete(old);
    return needs;
  }

  /** Paused: gets the exact frame on screen, passing through others while the playhead is being dragged. */
  private settle(): void {
    const now = performance.now();
    if (!this.aim || (this.aim.frame !== this.at && now - this.aim.since > AIM_MS)) this.aim = { frame: this.at, since: now };
    const { frame, since } = this.aim;
    const project = this.project!;
    // Steps in either direction, and pressing play, should not have to wait.
    const around = [0, 1, -1, 2, -2, 3, 4, 5, 6, 7, 8].map((by) => frame + by).filter((f) => f >= 0);
    this.pictures.expect(project, around.map((f) => this.needsAt(f)));
    clearTimeout(this.roughTimer);
    const exact = this.pictures.ready(project, this.needsAt(frame));
    if (exact || (now - since >= ROUGH_AFTER_MS && this.pictures.ready(project, this.needsAt(frame), true))) this.draw(frame, !exact);
    if (!exact) this.roughTimer = setTimeout(() => this.wake(), now - since < ROUGH_AFTER_MS ? ROUGH_AFTER_MS : AIM_MS);
    else {
      this.aim = null;
      if (frame === this.at) this.sound.prepare(frameToSample(frame, this.seq!.fps));
      else this.wake();
    }
  }

  private draw(frame: number, rough: boolean): void {
    this.pictures.loose = rough;
    const filmed = this.isFilmed(frame);
    const { layers } = this.compositor.render(this.project!, filmed ? FILMS : this.sequenceId, frame, this.pictures, { bypass: this.bypass, kept: this.kept });
    this.shown = { frame, exact: !rough };
    for (const watcher of this.watchers) this.report(watcher, frame);
    if (filmed || sameLayers(layers, this.layers)) return;
    this.layers = layers;
    this.emit('layers', layers);
  }

  /** Hands pixels of the frame just drawn to whoever watches, unless it had some a moment ago. */
  private report(watcher: Watcher, frame: number): void {
    const now = performance.now();
    if (now < watcher.next) {
      // What is on screen when things come to rest must not be missed. It has to be drawn again to be read.
      if (!this.run) watcher.late ??= setTimeout(this.redraw, watcher.next - now);
      return;
    }
    clearTimeout(watcher.late);
    watcher.late = undefined;
    watcher.next = now + watcher.every;
    const { width: w, height: h } = this.compositor;
    const [width, height] = [Math.min(watcher.width, w), Math.max(1, Math.min(h, Math.round((watcher.width * h) / w)))];
    // A frame that got lost on the way is of no interest any more.
    this.compositor.sample(width, height).then((data) => this.watchers.has(watcher) && watcher.listener({ frame, width, height, data }), () => {});
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Playing

  /** First and last (exclusive) frame of what is played. */
  private bounds(): { first: number; last: number } {
    const { inPoint, outPoint } = this.seq!;
    const end = sequenceDuration(this.seq!);
    const whole = this.status.loop ? { from: inPoint ?? 0, to: outPoint ?? end } : { from: 0, to: end };
    const { from, to } = this.range ?? whole;
    return { first: this.status.loop ? Math.min(from, end) : 0, last: Math.min(to, end) };
  }

  private halt(): void {
    this.sound.stop();
    this.run = null;
    this.needs.clear();
    this.set({ waiting: false });
  }

  private begin(at: number): void {
    if (!this.seq) return;
    const { first, last } = this.bounds();
    const { rate, loop } = this.status;
    const { fps } = this.seq;
    this.at = loop && (at < first || at >= last) ? first : Math.max(0, at);
    if (this.at >= last && rate > 0) return this.pause();
    this.going = false;
    this.stuckSince = performance.now();
    this.blankSince = null;
    this.aim = null;
    this.stop = last;
    this.run = this.sound.start({ at: frameToSample(this.at, fps), rate, from: frameToSample(first, fps), to: frameToSample(last, fps), loop });
    this.needs.clear();
    if (this.askAt < Infinity) this.takeFilms();
    this.set({ playing: true });
    this.lookAhead(this.at);
    this.wake();
  }

  /** The project or the loop changed during playback. */
  private follow(): void {
    const { first, last } = this.bounds();
    const { fps } = this.seq!;
    if (last <= first) return this.pause();
    this.stop = last;
    if (this.status.loop && (this.at >= last || this.at < first)) return this.begin(first);
    this.run!.bound(frameToSample(first, fps), frameToSample(last, fps), this.status.loop);
  }

  /** The frame that belongs to what is heard at a moment of `performance.now()`. */
  private heard(time: number): number {
    if (!this.run || !this.going) return this.at;
    const frame = (this.run.position(time).at * exactFps(this.seq!.fps)) / RATE;
    return Math.max(0, Math.min(this.stop - 1, Math.floor(frame + 1e-3)));
  }

  /** Starts, holds and ends playback. Runs with every report from the sound card, also while the tab is hidden. */
  private check(): void {
    const { run } = this;
    if (!run || !this.seq) return;
    const now = performance.now();
    if (run.lost) return this.begin(this.heard(now));
    if (now > this.askAt) this.takeFilms();
    if (!this.going && run.primed && this.pictures.ready(this.project!, this.needsAt(this.at))) {
      this.going = true;
      this.blankSince = null;
      run.go(true);
    }
    if (this.going && !run.dry) this.stuckSince = null;
    else this.stuckSince ??= now;
    this.set({ waiting: this.stuckSince !== null && now - this.stuckSince > WAITING_AFTER_MS });
    if (this.going && run.position(now).over) this.finish();
  }

  private finish(): void {
    this.at = this.status.rate < 0 ? this.bounds().first : Math.max(0, this.stop - 1);
    this.pause();
    this.emit('frame', this.at);
  }

  /** Puts the frame on screen that will be heard when it lights up. */
  private show(now: number): void {
    this.check();
    if (!this.run) return;
    const frame = this.heard(now + DISPLAY_MS);
    if (this.shown?.exact && this.shown.frame === frame) return;
    this.lookAhead(frame);
    const needs = this.needsAt(frame);
    const exact = this.pictures.ready(this.project!, needs);
    if (!exact && !(this.going && this.pictures.ready(this.project!, needs, true))) {
      this.blankSince ??= now;
      if (this.going && now - this.blankSince > HOLD_AFTER_MS) {
        this.at = frame;
        this.going = false;
        this.run.go(false);
      }
      return;
    }
    this.blankSince = null;
    const moved = this.shown?.frame !== frame;
    if (!moved && !exact) return;
    this.draw(frame, !exact);
    this.at = frame;
    if (moved) this.emit('frame', frame);
  }

  /** Keeps decoders working on what comes next, and gives clips that start soon theirs in time. */
  private lookAhead(from: number): void {
    const { rate, loop } = this.status;
    const { first } = this.bounds();
    const last = this.stop;
    const step = Math.sign(rate) * Math.max(1, Math.round(Math.abs(rate) / 2));
    const frames: MediaNeed[][] = [];
    const seen = new Map<string, number>();
    const warm = Math.ceil(WARM_SECONDS * exactFps(this.seq!.fps) * Math.max(1, Math.abs(rate)));
    for (let i = 0, frame = from; i <= warm; i++) {
      const needs = this.needsAt(frame);
      if (i <= AHEAD) {
        frames.push(needs);
        for (const { clipId } of needs) seen.set(clipId, Infinity);
      } else {
        const opening = needs.filter(({ clipId }) => (seen.get(clipId) ?? 0) < OPENING);
        for (const { clipId } of opening) seen.set(clipId, (seen.get(clipId) ?? 0) + 1);
        if (opening.length) frames.push(opening);
      }
      frame += i < AHEAD ? step : Math.sign(rate);
      if (frame >= first && (frame < last || rate < 0)) continue;
      if (!loop) break;
      frame = rate > 0 ? first : last - 1;
    }
    this.pictures.expect(this.project!, frames);
  }
}

/** Shows a sequence in a canvas. Nothing appears until load() is called. */
export const createPlayer = ({ canvas, mediaUrl }: { canvas: Canvas; mediaUrl: MediaUrl }): Player => new ScreenPlayer(canvas, mediaUrl);
