/** Hands out the picture of every clip at every moment: decoded video frames, stills and lookup tables. */
import { decodePeaks, momentIn, type Asset, type Clip, type MediaNeed, type Peaks, type Project } from '@cutroom/core';
import type { Lut, MediaUrl, Picture, PictureSource } from '../contract';
import type { EncodedPacket } from 'mediabunny';
import { describeProblem, MediaError, PieceCache } from './range';
import { FrameReader } from './reader';
import { VideoTrack } from './track';

/** Decoders kept alive. A frame that shows more videos at once gets more. */
const MAX_DECODERS = 8;
/** Open files, whose index stays in memory. */
const MAX_TRACKS = 24;
const FILE_CACHE = 64 * 1024 * 1024;
const STILL_CACHE = 256 * 1024 * 1024;
const TIME_LIMIT_MS = 60_000;
const RETRY_AFTER_MS = 2_000;
/** For a file without a waveform. */
const FLAT: Peaks = { sampleRate: 48_000, bucket: 480, data: new Uint8Array() };

export interface PicturesOptions {
  mediaUrl: MediaUrl;
  /** "preview" reads the small copies made for editing, "full" the best file a browser can decode. */
  quality: 'preview' | 'full';
  parseLut: (text: string) => Lut;
  /** Something arrived: a frame, a still, an error. */
  onChange?: () => void;
  /** A colour table or a waveform arrived, so frames drawn before look different now. */
  onLook?: () => void;
  onProblem?: (assetId: string, message: string) => void;
}

/** Aims a matte at the middle of its colour frame, so rounding in either file cannot pick a neighbour. */
const matteTime = (packet: EncodedPacket): number => packet.timestamp + Math.max(packet.duration / 2, 1e-4);

/** The decoding behind one clip: its picture and, for see-through video, the matte from the same moment. */
class Feed {
  error: MediaError | null = null;
  private colour: FrameReader | null = null;
  private matte: FrameReader | null = null;
  private times: number[] = [];
  private closed = false;
  private turned: { key: string; canvas: OffscreenCanvas } | null = null;

  constructor(
    public clipId: string,
    public asset: Asset,
    readonly url: string,
    readonly matteUrl: string | null,
    open: (url: string) => Promise<VideoTrack>,
    private readonly changed: () => void,
  ) {
    void this.open(open);
  }

  get decoders(): number {
    return this.matteUrl ? 2 : 1;
  }

  /** Works for another clip of the same file from now on. */
  move(clipId: string): void {
    this.clipId = clipId;
    this.colour?.forget();
    this.matte?.forget();
  }

  want(times: number[]): void {
    if (times.length === this.times.length && times.every((time, i) => time === this.times[i])) return;
    this.times = times;
    this.request();
  }

  picture(asset: Asset, time: number, loose: boolean): Picture | null {
    const { colour, matte } = this;
    const frame = colour && (loose ? colour.near(time) : colour.frameAt(time));
    if (!frame) return null;
    const { track } = colour;
    let alpha: VideoFrame | null = null;
    if (matte) {
      const packet = track.known(time);
      alpha = loose ? matte.near((frame.timestamp + (frame.duration ?? 0) / 2) / 1e6) : packet ? matte.frameAt(matteTime(packet)) : null;
      // A see-through picture without its own matte would flash up as a solid rectangle.
      if (!alpha || (loose && Math.abs(alpha.timestamp - frame.timestamp) > (frame.duration ?? 0) / 2)) return null;
    }
    const key = `${track.id}@${frame.timestamp}`;
    return {
      key,
      source: track.flipped ? this.turn(key, frame, track) : frame,
      width: asset.width || track.width,
      height: asset.height || track.height,
      rotation: track.flipped ? 0 : track.rotation,
      ...(alpha ? { matte: alpha } : {}),
      premultiplied: false,
    };
  }

  /** Why no more pictures will come. */
  get failure(): MediaError | null {
    return this.error ?? this.colour?.error ?? this.matte?.error ?? null;
  }

  close(): void {
    this.closed = true;
    this.colour?.close();
    this.matte?.close();
  }

  private async open(open: (url: string) => Promise<VideoTrack>): Promise<void> {
    try {
      const [colour, matte] = await Promise.all([open(this.url), this.matteUrl ? open(this.matteUrl) : null]);
      if (this.closed) return;
      this.colour = new FrameReader(colour, this.changed);
      this.matte = matte && new FrameReader(matte, this.changed);
      this.request();
    } catch (error) {
      this.error = error instanceof MediaError ? error : new MediaError('it could not be opened', true);
    }
    this.changed();
  }

  private request(): void {
    const { colour, matte, times } = this;
    if (!colour) return;
    colour.want(times);
    if (!matte) return;
    Promise.all(times.map((time) => colour.track.locate(time))).then(
      (packets) => {
        if (times === this.times && !this.closed) matte.want(packets.map(matteTime));
      },
      () => {},
    );
  }

  /** Mirrored recordings are rare, so they are straightened here instead of in the shaders. */
  private turn(key: string, frame: VideoFrame, track: VideoTrack): OffscreenCanvas {
    if (this.turned?.key === key) return this.turned.canvas;
    const upright = track.rotation % 180 === 0;
    const { displayWidth: w, displayHeight: h } = frame;
    const canvas = new OffscreenCanvas(upright ? w : h, upright ? h : w);
    const ctx = canvas.getContext('2d')!;
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.scale(-1, 1);
    ctx.rotate((track.rotation * Math.PI) / 180);
    ctx.drawImage(frame, -w / 2, -h / 2, w, h);
    this.turned = { key, canvas };
    return canvas;
  }
}

interface Loaded<T> {
  asset: Asset;
  value: T | null;
  error: MediaError | null;
  bytes: number;
  /** Request that last asked for it. */
  turn: number;
}

export class Pictures implements PictureSource {
  /** Also hand out the closest frame at hand while the right one is being decoded. */
  loose = false;

  private turn = 0;
  private readonly files = new PieceCache(FILE_CACHE);
  private readonly tracks = new Map<string, Promise<VideoTrack>>();
  /** Least recently used first. */
  private readonly feeds = new Map<string, Feed>();
  private readonly stills = new Map<string, Loaded<ImageBitmap>>();
  private readonly luts = new Map<string, Loaded<Lut>>();
  private readonly waves = new Map<string, Loaded<Peaks>>();
  private readonly waiting = new Set<() => void>();
  private readonly reported = new Set<string>();
  private disposed = false;

  constructor(private readonly options: PicturesOptions) {}

  /**
   * Says what the coming frames show, the next one first. Decoders keep working towards that list until the next call.
   * Clips that are not in it give up their decoder as soon as another clip needs one.
   */
  expect(project: Project, frames: MediaNeed[][]): void {
    if (this.disposed) return;
    this.turn++;
    const wanted = new Map<string, { asset: Asset; clipId: string; times: number[]; urgent: boolean }>();
    frames.forEach((needs, index) => {
      const copies = new Map<string, number>();
      for (const need of needs) {
        const asset = project.assets[need.assetId];
        if (!asset) continue;
        if (asset.kind === 'image') {
          this.loadStill(asset);
          continue;
        }
        // A nested sequence used twice shows the same clip at two different moments, which takes two decoders.
        const copy = copies.get(need.clipId) ?? 0;
        copies.set(need.clipId, copy + 1);
        const key = `${need.clipId}/${copy}`;
        const entry = wanted.get(key) ?? { asset, clipId: need.clipId, times: [], urgent: index === 0 };
        entry.times.push(momentIn(asset, need.time));
        wanted.set(key, entry);
      }
    });
    for (const [key, { asset, clipId, times, urgent }] of wanted) {
      const url = this.url(asset);
      if (!url) continue;
      const matteUrl = asset.hasAlpha ? this.options.mediaUrl(asset, 'matte') : null;
      let feed = this.feeds.get(key);
      // A new asset record can mean the file was repaired, so an error is worth another try then.
      if (feed && (feed.url !== url || feed.matteUrl !== matteUrl || (feed.failure && feed.asset !== asset))) {
        feed.close();
        this.feeds.delete(key);
        feed = undefined;
      }
      feed ??= this.claim(clipId, asset, url, matteUrl, wanted, urgent) ?? undefined;
      if (!feed) continue;
      feed.asset = asset;
      this.feeds.delete(key);
      this.feeds.set(key, feed);
      feed.want(times);
    }
    this.makeRoom(0, wanted);
  }

  /** True when a frame can be drawn, exactly or with the closest pictures. Media that cannot be shown at all counts as ready, because waiting would not help. */
  ready(project: Project, needs: MediaNeed[], loose = false): boolean {
    return needs.every((need) => this.has(project, need) || (loose && this.has(project, need, true)) || this.failure(project, need) !== null);
  }

  /** Waits for exactly the pictures of `needs` and throws, naming the media, when one of them cannot be had. */
  async load(project: Project, needs: MediaNeed[], next: MediaNeed[][] = [], signal?: AbortSignal): Promise<void> {
    this.expect(project, [needs, ...next]);
    const started = performance.now();
    for (;;) {
      signal?.throwIfAborted();
      let missing: MediaNeed | null = null;
      for (const need of needs) {
        if (this.has(project, need)) continue;
        const failure = this.failure(project, need);
        if (failure) throw new Error(failure);
        missing = need;
      }
      if (!missing) return;
      if (performance.now() - started > TIME_LIMIT_MS) throw new Error(describeProblem(project.assets[missing.assetId]!, new MediaError(`decoding it at ${missing.time.toFixed(2)} s took too long. Close other programs and try again`)));
      await this.change(signal);
    }
  }

  picture(asset: Asset, clip: Clip, time: number): Picture | null {
    return this.find(asset, clip.id, time, false) ?? (this.loose ? this.find(asset, clip.id, time, true) : null);
  }

  lut(asset: Asset): Lut | null {
    return this.loadLut(asset).value;
  }

  peaks(asset: Asset): Peaks | null {
    const { value, error } = this.loadWave(asset);
    return error ? FLAT : value;
  }

  /** Makes sure every table used by these clips is here, and throws when one cannot be read. */
  loadLuts(assets: Asset[], signal?: AbortSignal): Promise<void> {
    return this.await((asset) => this.loadLut(asset), assets, signal);
  }

  /** The same for the waveforms of these files. */
  loadWaves(assets: Asset[], signal?: AbortSignal): Promise<void> {
    return this.await((asset) => this.loadWave(asset), assets, signal);
  }

  dispose(): void {
    this.disposed = true;
    for (const feed of this.feeds.values()) feed.close();
    for (const { value } of this.stills.values()) value?.close();
    for (const track of this.tracks.values()) track.then((t) => t.dispose(), () => {});
    for (const map of [this.feeds, this.stills, this.luts, this.waves, this.tracks]) map.clear();
    this.files.clear();
    this.changed();
  }

  private url(asset: Asset): string | null {
    const { mediaUrl, quality } = this.options;
    return (quality === 'preview' ? mediaUrl(asset, 'proxy') : null) ?? mediaUrl(asset, 'mezzanine') ?? mediaUrl(asset, 'original');
  }

  private find(asset: Asset, clipId: string, time: number, loose: boolean): Picture | null {
    if (asset.kind === 'image') {
      const still = this.stills.get(asset.id)?.value;
      return still ? { key: `${asset.id} ${this.url(asset)}`, source: still, width: asset.width || still.width, height: asset.height || still.height, rotation: 0, premultiplied: true } : null;
    }
    for (const feed of this.feeds.values()) {
      const picture = feed.clipId === clipId ? feed.picture(asset, momentIn(asset, time), loose) : null;
      if (picture) return picture;
    }
    return null;
  }

  private has(project: Project, need: MediaNeed, loose = false): boolean {
    const asset = project.assets[need.assetId];
    return !!asset && this.find(asset, need.clipId, need.time, loose) !== null;
  }

  /** Why a picture will not come, in words for the user, or null while there is hope. */
  private failure(project: Project, need: MediaNeed): string | null {
    const asset = project.assets[need.assetId];
    if (!asset) return 'A clip uses media that is no longer in the project. Delete the clip or replace its media.';
    const problem = (error: MediaError | null | undefined) => (error ? describeProblem(asset, error) : null);
    if (!this.url(asset)) return problem(new MediaError(asset.error ?? (asset.status === 'offline' ? 'its file is offline. Relink it' : 'it is still being imported. Wait until it is ready')));
    if (asset.kind === 'image') return problem(this.stills.get(asset.id)?.error);
    for (const feed of this.feeds.values()) if (feed.clipId === need.clipId && feed.failure) return problem(feed.failure);
    return null;
  }

  /** Finds a feed for a clip that has none: an unused one on the same file, or a new one. */
  private claim(clipId: string, asset: Asset, url: string, matteUrl: string | null, wanted: Map<string, unknown>, urgent: boolean): Feed | null {
    const idle = [...this.feeds].filter(([key]) => !wanted.has(key));
    const same = idle.find(([, feed]) => feed.url === url && feed.matteUrl === matteUrl && !feed.failure);
    if (same) {
      const [key, feed] = same;
      this.feeds.delete(key);
      feed.move(clipId);
      return feed;
    }
    if (!this.makeRoom(matteUrl ? 2 : 1, wanted) && !urgent) return null;
    const feed: Feed = new Feed(clipId, asset, url, matteUrl, (from) => this.track(from), () => {
      if (feed.failure) this.failed(this.feeds, feed, feed.failure);
      this.changed();
    });
    return feed;
  }

  /** Closes unused feeds, the longest unused first, until so many decoders are free. */
  private makeRoom(decoders: number, wanted: Map<string, unknown>): boolean {
    let live = decoders;
    for (const feed of this.feeds.values()) live += feed.decoders;
    for (const [key, feed] of this.feeds) {
      if (live <= MAX_DECODERS) break;
      if (wanted.has(key)) continue;
      feed.close();
      this.feeds.delete(key);
      live -= feed.decoders;
    }
    return live <= MAX_DECODERS;
  }

  private track(url: string): Promise<VideoTrack> {
    let track = this.tracks.get(url);
    if (!track) {
      track = VideoTrack.open(url, this.files);
      this.tracks.set(url, track);
      track.catch(() => this.tracks.delete(url));
      const used = new Set([...this.feeds.values()].flatMap((feed) => [feed.url, feed.matteUrl]).concat(url));
      for (const [old, idle] of this.tracks) {
        if (this.tracks.size <= MAX_TRACKS) break;
        if (used.has(old)) continue;
        this.tracks.delete(old);
        idle.then((t) => t.dispose(), () => {});
      }
    }
    return track;
  }

  private loadStill(asset: Asset): void {
    const url = this.url(asset);
    const known = this.stills.get(asset.id);
    if (known) {
      known.turn = this.turn;
      this.stills.delete(asset.id);
      this.stills.set(asset.id, known);
    }
    if (!url || (known && (known.asset === asset || (!known.error && this.url(known.asset) === url)))) return;
    known?.value?.close();
    const entry: Loaded<ImageBitmap> = { asset, value: null, error: null, bytes: 0, turn: this.turn };
    this.stills.set(asset.id, entry);
    void this.fill(this.stills, entry, async () => {
      const bitmap = await decodeStill(url, this.options.quality === 'preview' ? 2048 : 4096);
      entry.bytes = bitmap.width * bitmap.height * 4;
      if (this.stills.get(asset.id) === entry && !this.disposed) return bitmap;
      bitmap.close();
      return null;
    }).then(() => this.trimStills());
  }

  private loadLut(asset: Asset): Loaded<Lut> {
    const known = this.luts.get(asset.id);
    if (known && (known.asset === asset || !known.error)) return known;
    const entry: Loaded<Lut> = { asset, value: null, error: null, bytes: 0, turn: this.turn };
    this.luts.set(asset.id, entry);
    void this.fill(this.luts, entry, async () => {
      const text = await (await fetchWhole(this.options.mediaUrl(asset, 'original'))).text();
      try {
        return this.options.parseLut(text);
      } catch (error) {
        throw new MediaError((error as Error).message, true);
      }
    }).then(() => entry.value && this.options.onLook?.());
    return entry;
  }

  private loadWave(asset: Asset): Loaded<Peaks> {
    const url = this.options.mediaUrl(asset, 'peaks');
    const known = this.waves.get(asset.id);
    if (known && this.options.mediaUrl(known.asset, 'peaks') === url && (known.asset === asset || !known.error)) return known;
    const entry: Loaded<Peaks> = { asset, value: url ? null : FLAT, error: null, bytes: 0, turn: this.turn };
    this.waves.set(asset.id, entry);
    if (url) void this.fill(this.waves, entry, async () => decodePeaks(new Uint8Array(await (await fetchWhole(url)).arrayBuffer()))).then(() => entry.value && this.options.onLook?.());
    return entry;
  }

  private async await(load: (asset: Asset) => Loaded<unknown>, assets: Asset[], signal?: AbortSignal): Promise<void> {
    for (const asset of assets) {
      for (let entry = load(asset); !entry.value; entry = load(asset)) {
        if (entry.error) throw new Error(describeProblem(asset, entry.error));
        await this.change(signal);
      }
    }
  }

  private async fill<T>(from: Map<string, Loaded<T>>, entry: Loaded<T>, load: () => Promise<T | null>): Promise<void> {
    try {
      entry.value = await load();
    } catch (error) {
      entry.error = error instanceof MediaError ? error : new MediaError('it could not be read', true);
      this.failed(from, entry, entry.error);
    }
    this.changed();
  }

  /** Lets go of the stills that were not asked for lately. */
  private trimStills(): void {
    let total = [...this.stills.values()].reduce((sum, { bytes }) => sum + bytes, 0);
    for (const [id, entry] of this.stills) {
      if (total <= STILL_CACHE) return;
      if (!entry.value || entry.turn >= this.turn - 2) continue;
      entry.value.close();
      this.stills.delete(id);
      total -= entry.bytes;
    }
  }

  private failed<T extends { asset: Asset }>(from: Map<string, T>, entry: T, error: MediaError): void {
    if (this.disposed) return;
    const { asset } = entry;
    // While an import is running, a playable copy may still be on its way.
    if (asset.status === 'ready' && !this.reported.has(asset.id)) {
      this.reported.add(asset.id);
      this.options.onProblem?.(asset.id, describeProblem(asset, error));
    }
    if (error.permanent) return;
    // The server may only have been restarting: once this is forgotten, the next request tries again.
    setTimeout(() => {
      for (const [key, value] of from) if (value === entry) from.delete(key);
      if (entry instanceof Feed) entry.close();
      this.changed();
    }, RETRY_AFTER_MS);
  }

  private changed(): void {
    for (const go of [...this.waiting]) go();
    if (!this.disposed) this.options.onChange?.();
  }

  private change(signal?: AbortSignal): Promise<void> {
    return new Promise((resolve) => {
      const go = () => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', go);
        this.waiting.delete(go);
        resolve();
      };
      const timer = setTimeout(go, 1000);
      signal?.addEventListener('abort', go);
      this.waiting.add(go);
    });
  }
}

async function fetchWhole(url: string | null): Promise<Blob> {
  if (!url) throw new MediaError('its file is missing. Import it again', true);
  const response = await fetch(url, { cache: 'no-cache' }).catch(() => null);
  if (!response) throw new MediaError('the media server does not answer. Check that the app is still running');
  if (!response.ok) throw new MediaError(response.status === 404 ? 'its file is missing. Import it again, or relink it if it was moved' : `the media server answered with error ${response.status}`, response.status === 404);
  return response.blob();
}

async function decodeStill(url: string, limit: number): Promise<ImageBitmap> {
  const blob = await fetchWhole(url);
  const how: ImageBitmapOptions = { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none', imageOrientation: 'from-image' };
  const whole = await createImageBitmap(blob, how).catch(() => drawn(blob, limit));
  const scale = limit / Math.max(whole.width, whole.height);
  if (scale >= 1) return whole;
  const small = await createImageBitmap(whole, { ...how, resizeWidth: Math.max(1, Math.round(whole.width * scale)), resizeHeight: Math.max(1, Math.round(whole.height * scale)), resizeQuality: 'high' });
  whole.close();
  return small;
}

/** Drawings such as SVG only load through an image element, and are drawn large enough to stay sharp. */
async function drawn(blob: Blob, limit: number): Promise<ImageBitmap> {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const [w, h] = [image.naturalWidth || 1024, image.naturalHeight || 1024];
    const scale = Math.min(limit, Math.max(1024, w, h)) / Math.max(w, h);
    const canvas = new OffscreenCanvas(Math.round(w * scale), Math.round(h * scale));
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await createImageBitmap(canvas, { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' });
  } catch {
    throw new MediaError('it is not a picture this browser can show. Save it as PNG or JPEG and import it again', true);
  } finally {
    URL.revokeObjectURL(url);
  }
}
