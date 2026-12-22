/**
 * Turns "show me the picture at 12.34 s" into decoded frames. A reader keeps one decoder alive at one place in a file:
 * playing forward only ever feeds it the next packet, and a jump restarts it at the key frame before the wanted one.
 */
import type { EncodedPacket } from 'mediabunny';
import { MediaError } from './range';
import { stamp, type VideoTrack } from './track';

/** Packets waiting in the decoder. Enough to keep it busy, few enough that a new request is served at once. */
const QUEUE = 5;
/** A decoder that takes this many packets without handing out a frame is told to finish what it has. */
const SILENT_PACKETS = 100;
const STALL_MS = 5_000;
/** Skipping ahead to a key frame costs about as much as decoding this many frames. */
const RESTART_COST = 6;

interface Goal {
  time: number;
  packet: EncodedPacket;
}

const nothing = () => {};

export class FrameReader {
  /** Why nothing more will come. A reader does not recover from this; a new one may. */
  error: MediaError | null = null;

  private readonly held = new Map<number, VideoFrame>();
  private wants: number[] = [];
  private earliest = Infinity;
  private rewanted = false;
  private running = false;
  private closed = false;

  private decoder: VideoDecoder | null = null;
  /** Last packet the decoder got. Null when the next one has to be a key packet. */
  private fed: EncodedPacket | null = null;
  /** Newest frame that came out since the last start. Frames come out in the order they are shown. */
  private newest: number | null = null;
  private silent = 0;
  /** How often decoding was started to reach a wanted time that still has not come out. */
  private readonly starts = new Map<number, number>();
  /** Set when the last decoder died, with the last frame it delivered. */
  private fault: { lastGood: number | null } | null = null;
  private config: VideoDecoderConfig;
  private wake = nothing;

  constructor(
    readonly track: VideoTrack,
    /** Called whenever a frame arrives or an error is known. */
    private readonly changed: () => void,
  ) {
    this.config = track.config;
  }

  /** What to decode, most urgent first. Replaces the previous request. */
  want(times: number[]): void {
    this.wants = times;
    this.earliest = Math.min(this.earliest, ...times);
    this.rewanted = true;
    for (const time of this.starts.keys()) if (!times.includes(time)) this.starts.delete(time);
    this.wake();
    void this.run();
  }

  /** From now on it works for another part of the file. */
  forget(): void {
    this.earliest = Infinity;
  }

  frameAt(time: number): VideoFrame | null {
    const packet = this.track.known(time);
    return (packet && this.held.get(stamp(packet))) ?? null;
  }

  /**
   * The best frame at hand within a second of `time`: the latest one before it, else the first one after. Frames from
   * before everything that was asked for stay out, because what was cut away must not flash up at a cut.
   */
  near(time: number): VideoFrame | null {
    const at = time * 1e6;
    let best: VideoFrame | null = null;
    for (const frame of this.held.values()) {
      if (Math.abs(frame.timestamp - at) > 1e6 || frame.timestamp + (frame.duration ?? 0) <= this.earliest * 1e6) continue;
      if (!best || (frame.timestamp <= at ? best.timestamp > at || frame.timestamp > best.timestamp : best.timestamp > at && frame.timestamp < best.timestamp)) best = frame;
    }
    return best;
  }

  close(): void {
    this.closed = true;
    this.drop();
    for (const frame of this.held.values()) frame.close();
    this.held.clear();
    this.wake();
  }

  private async run(): Promise<void> {
    if (this.running || this.closed || this.error) return;
    this.running = true;
    try {
      while (!this.closed) {
        this.rewanted = false;
        const goal = await this.goal();
        if (this.rewanted) continue;
        if (!goal) break;
        await this.advance(goal);
      }
    } catch (error) {
      if (this.closed) return;
      this.error = error instanceof MediaError ? error : new MediaError('it could not be decoded', true);
      this.changed();
    } finally {
      this.running = false;
    }
  }

  /** The most urgent wanted frame that is not here yet, looking no further than what can be held at once. */
  private async goal(): Promise<Goal | null> {
    const { wants } = this;
    // All of them are looked up first, so that `trim` recognises the ones that come out ahead of their turn.
    let here = false;
    for (const time of wants) if (!this.track.known(time)) here = this.held.has(stamp(await this.track.locate(time))) || here;
    // Neighbouring moments often fall into one frame, which then does not have to be decoded again.
    if (here) this.changed();
    const seen = new Set<number>();
    for (const time of wants) {
      const packet = this.track.known(time) ?? (await this.track.locate(time));
      const at = stamp(packet);
      if (!this.held.has(at)) return { time, packet };
      this.starts.delete(time);
      if (seen.add(at).size >= this.track.room - 1) return null;
    }
    return null;
  }

  private async advance(goal: Goal): Promise<void> {
    const { packet } = goal;
    const { fed } = this;
    if (fed && packet.sequenceNumber <= fed.sequenceNumber && (this.newest === null || stamp(packet) > this.newest)) return this.feed(1);
    const key = await this.track.keyBefore(packet);
    // The decoder may have died while the key packet was fetched.
    const ahead = this.fed === fed && fed !== null && packet.sequenceNumber > fed.sequenceNumber;
    if (ahead && (key.sequenceNumber <= fed.sequenceNumber || key.timestamp - fed.timestamp < RESTART_COST * packet.duration)) return this.feed(QUEUE);
    return this.start(goal, key);
  }

  private async feed(queue: number): Promise<void> {
    if (this.decoder!.decodeQueueSize > queue) return this.event();
    const packet = await this.track.next(this.fed!);
    if (!this.fed) return;
    if (packet && this.silent < SILENT_PACKETS) this.decode(packet);
    else await this.finish();
  }

  private async start(goal: Goal, key: EncodedPacket): Promise<void> {
    const { fault } = this;
    const starts = this.starts.get(goal.time) ?? 0;
    this.fault = null;
    // Twice is enough to tell a damaged file from a decoder that was merely interrupted.
    if (starts >= 2) {
      this.starts.delete(goal.time);
      await (fault ? this.track.skipGroup(goal.packet, fault.lastGood) : this.track.skip(goal.packet));
      // The frame shown instead may have been here all along.
      return this.changed();
    }
    this.starts.set(goal.time, starts + 1);
    if (fault && starts) await this.retreat();
    if (this.closed) return;
    if (!this.decoder) this.decoder = this.build();
    else if (this.fed) {
      this.decoder.reset();
      this.decoder.configure(this.config);
    }
    this.newest = null;
    this.decode(key);
  }

  /** After a second crash in a row: a short rest, then the software decoder, which does not depend on the graphics card. */
  private async retreat(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 100));
    const soft: VideoDecoderConfig = { ...this.config, hardwareAcceleration: 'prefer-software' };
    if ((await VideoDecoder.isConfigSupported(soft)).supported) this.config = soft;
  }

  private build(): VideoDecoder {
    const decoder = new VideoDecoder({
      output: (frame) => (decoder === this.decoder ? this.receive(frame) : frame.close()),
      error: () => {
        if (decoder === this.decoder) this.broken();
      },
    });
    decoder.ondequeue = () => this.wake();
    decoder.configure(this.config);
    return decoder;
  }

  private decode(packet: EncodedPacket): void {
    if (!this.decoder) return;
    this.fed = packet;
    this.silent++;
    try {
      this.decoder.decode(packet.toEncodedVideoChunk());
    } catch {
      this.broken();
    }
  }

  private receive(frame: VideoFrame): void {
    const at = frame.timestamp;
    this.newest = Math.max(this.newest ?? at, at);
    this.silent = 0;
    this.held.get(at)?.close();
    this.held.set(at, frame);
    this.trim();
    this.wake();
    this.changed();
  }

  /** Gets the frames out that the decoder still holds back. Afterwards it needs a key packet. */
  private async finish(): Promise<void> {
    const decoder = this.decoder!;
    let done = false;
    const settled = () => {
      done = true;
      this.wake();
    };
    decoder.flush().then(settled, settled);
    while (!done && decoder === this.decoder) await this.event();
    if (decoder !== this.decoder) return;
    // One that swallows everything is as good as dead.
    if (this.newest === null) this.broken();
    this.fed = null;
  }

  /** Resolves when the decoder or the caller did something. A decoder that stays quiet for too long is replaced. */
  private event(): Promise<void> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.broken();
        resolve();
      }, STALL_MS);
      this.wake = () => {
        clearTimeout(timer);
        this.wake = nothing;
        resolve();
      };
    });
  }

  /** Decoders die in normal use: the tab was in the background, the graphics driver restarted. The next step builds a new one. */
  private broken(): void {
    this.fault = { lastGood: this.newest };
    this.drop();
    this.wake();
  }

  private drop(): void {
    const { decoder } = this;
    this.decoder = null;
    this.fed = null;
    if (decoder && decoder.state !== 'closed') decoder.close();
  }

  /** Lets go of frames nobody asked for when more are held than the decoder can spare. */
  private trim(): void {
    const excess = this.held.size - this.track.room;
    if (excess <= 0) return;
    const wanted = new Set<number>();
    for (const time of this.wants) {
      const packet = this.track.known(time);
      if (packet) wanted.add(stamp(packet));
    }
    const [first = this.newest ?? 0, ...rest] = wanted;
    // The playhead does not come back to frames it has just passed, so those go first.
    const forward = rest.length > 0 && rest.every((at) => at > first);
    const backward = rest.length > 0 && rest.every((at) => at < first);
    const distance = (at: number) => Math.abs(at - first) * ((forward && at < first) || (backward && at > first) ? 100 : 1);
    const spare = [...this.held.keys()].filter((at) => !wanted.has(at)).sort((a, b) => distance(b) - distance(a));
    for (const at of spare.slice(0, excess)) {
      this.held.get(at)!.close();
      this.held.delete(at);
    }
  }
}
