/** Getting sound out of the computer, and knowing exactly what the listener hears at any moment. */
import { RATE, type Stereo } from './sound';
import { QUANTUM } from './voice';
import { loadWorklet, PROCESSOR, type Report, type ToWorklet } from './worklet';

/** One run of playback: numbered pieces of QUANTUM samples, played in order at an even pace. */
export interface Deck {
  /** Hands over a piece. Writing one again replaces it as long as it was not played; `blend` hides the seam. */
  write(index: number, sound: Stereo, blend: boolean): void;
  /** The sound is over after this many pieces, so running out there is not a problem. */
  end(pieces: number): void;
  /** Starts, or holds without losing the place. */
  run(running: boolean): void;
  /** Samples the device has taken so far. Pieces after that can still be replaced. */
  readonly taken: number;
  /** Samples heard at a moment of `performance.now()`. */
  heard(time: number): number;
  /** It ran out of sound and waits for more. */
  readonly dry: boolean;
  /** The sound card went away, or came back after all, so playback has to move to a new deck. */
  readonly lost: boolean;
  stop(): void;
}

/** Playback does not wait longer than this for the sound card. Browsers refuse sound until the page was clicked, and some machines have none. */
const PATIENCE_MS = 600;
/** The audio thread reports many times a second. After this long without a word it is gone, whatever the browser thinks. */
const SILENT_MS = 1_500;
/** An idle sound card keeps headphones and batteries busy, so it is let go after a while. */
const IDLE_MS = 30_000;

export class Speakers {
  private device: Device | null = null;
  private volume = 1;
  private idle: ReturnType<typeof setTimeout> | undefined;

  constructor(/** Called often while a deck is running, also in a hidden tab. */ private readonly tick: () => void) {}

  setVolume(volume: number): void {
    this.volume = Math.min(1, Math.max(0, volume));
    this.device?.setVolume(this.volume);
  }

  /** Call this straight from a click or key press. Falls back to a silent deck when there is no way to make sound. */
  async start(): Promise<Deck> {
    clearTimeout(this.idle);
    const awake = this.wake();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const device = await Promise.race([awake, new Promise<never>((_, reject) => (timer = setTimeout(reject, PATIENCE_MS)))]);
      return (device.deck = new SpeakerDeck(device, () => this.rest()));
    } catch {
      const silent = new SilentDeck(this.tick);
      // Wireless headphones can take a second to wake up. The sound joins in when they have.
      awake.then(() => (silent.lost = true), () => {});
      return silent;
    } finally {
      clearTimeout(timer);
    }
  }

  dispose(): void {
    clearTimeout(this.idle);
    this.device?.close();
    this.device = null;
  }

  /** Everything up to the first wait runs at once, while the click still counts for the browser. */
  private async wake(): Promise<Device> {
    if (this.device?.gone) this.dispose();
    const device = (this.device ??= new Device(this.volume, this.tick));
    try {
      await device.wake();
    } catch (error) {
      if (this.device === device) this.dispose();
      throw error;
    }
    return device;
  }

  private rest(): void {
    clearTimeout(this.idle);
    this.idle = setTimeout(() => this.device?.sleep(), IDLE_MS);
  }
}

/** A connection to the sound card. */
class Device {
  deck: SpeakerDeck | null = null;
  readonly context = new AudioContext({ sampleRate: RATE, latencyHint: 'interactive' });
  private readonly gain: GainNode;
  private readonly port: Promise<MessagePort>;
  private seen = -Infinity;
  /** Seconds between the page's clock and the audio clock at the listener's ear. */
  private offset: number | null = null;

  constructor(
    volume: number,
    private readonly tick: () => void,
  ) {
    this.gain = new GainNode(this.context, { gain: volume });
    this.gain.connect(this.context.destination);
    this.port = this.open();
  }

  setVolume(volume: number): void {
    this.gain.gain.setTargetAtTime(volume, this.context.currentTime, 0.01);
  }

  /** Resolves once the audio thread really runs. */
  async wake(): Promise<void> {
    const resumed = this.context.state === 'running' ? null : this.context.resume();
    const [port] = await Promise.all([this.port, resumed]);
    if (performance.now() - this.seen > 200) await new Promise((resolve) => port.addEventListener('message', resolve, { once: true }));
  }

  /** Lets go of the sound card until the next `wake`. */
  sleep(): void {
    this.deck = null;
    void this.context.suspend().catch(() => {});
  }

  /** It ought to run, but nothing comes from it any more. */
  get gone(): boolean {
    return this.context.state === 'closed' || (this.context.state === 'running' && this.seen > 0 && performance.now() - this.seen > SILENT_MS);
  }

  send(message: ToWorklet, transfer: Transferable[] = []): void {
    void this.port.then((port) => port.postMessage(message, transfer));
  }

  /** Audio clock time of what reaches the ear at a moment of `performance.now()`. */
  audible(time: number): number {
    const { context } = this;
    const taken = performance.now() / 1000 - context.currentTime;
    const { contextTime = 0, performanceTime = 0 } = context.getOutputTimestamp();
    const reported = performanceTime / 1000 - contextTime;
    const plausible = contextTime > 0 && reported > taken - 0.05 && reported < taken + 1;
    const measured = plausible ? reported : taken + (context.outputLatency || context.baseLatency || 0);
    // Single readings are off by a few milliseconds, which would make the picture stutter.
    this.offset = this.offset === null || Math.abs(measured - this.offset) > 0.03 ? measured : this.offset + (measured - this.offset) * 0.05;
    return time / 1000 - this.offset;
  }

  close(): void {
    this.deck = null;
    void this.port.then((port) => (port.onmessage = null), () => {});
    void this.context.close().catch(() => {});
  }

  private async open(): Promise<MessagePort> {
    await loadWorklet(this.context);
    const node = new AudioWorkletNode(this.context, PROCESSOR, { numberOfInputs: 0, outputChannelCount: [2] });
    node.port.onmessage = ({ data }: MessageEvent<Report>) => {
      this.seen = performance.now();
      this.deck?.report(data);
      this.tick();
    };
    node.connect(this.gain);
    return node.port;
  }
}

let decks = 0;

class SpeakerDeck implements Deck {
  private readonly id = ++decks;
  private last: Report = { id: this.id, at: 0, time: 0, still: true, dry: false };
  private moving: Report | null = null;
  /** Where it last set off. What is heard cannot be from before that. */
  private from = 0;
  private written = 0;

  constructor(
    private readonly device: Device,
    private readonly stopped: () => void,
  ) {
    device.send({ type: 'deck', id: this.id });
  }

  write(index: number, { left, right }: Stereo, blend: boolean): void {
    this.written = Math.max(this.written, (index + 1) * QUANTUM);
    this.device.send({ type: 'piece', id: this.id, index, left, right, blend }, [left.buffer, right.buffer]);
  }

  end(pieces: number): void {
    this.device.send({ type: 'end', id: this.id, pieces });
  }

  run(running: boolean): void {
    this.device.send({ type: 'run', id: this.id, running });
  }

  get taken(): number {
    const { at, time, still } = this.last;
    return still ? at : Math.min(this.written, at + Math.max(0, this.device.context.currentTime - time) * RATE);
  }

  heard(time: number): number {
    const { last, moving } = this;
    if (!moving) return 0;
    // When it stops, the listener still hears what is on its way to the ear.
    const position = moving.at + (this.device.audible(time) - moving.time) * RATE;
    return Math.max(this.from, Math.min(last.still ? last.at : this.written, position));
  }

  get dry(): boolean {
    return this.last.dry;
  }

  get lost(): boolean {
    return this.device.context.state !== 'running' || this.device.gone;
  }

  stop(): void {
    // An empty deck takes its place, which fades this one out.
    this.device.send({ type: 'deck', id: ++decks });
    this.stopped();
  }

  report(report: Report): void {
    if (report.id !== this.id) return;
    if (!report.still) {
      if (this.last.still) this.from = this.last.at;
      this.moving = report;
    }
    this.last = report;
  }
}

/** Keeps time without a sound card. */
class SilentDeck implements Deck {
  lost = false;
  dry = false;
  private at = 0;
  private since: number | null = null;
  private written = 0;
  private last = Infinity;
  private readonly timer: ReturnType<typeof setInterval>;

  constructor(tick: () => void) {
    this.timer = setInterval(tick, 15);
  }

  write(index: number): void {
    this.move(performance.now());
    this.written = Math.max(this.written, (index + 1) * QUANTUM);
  }

  end(pieces: number): void {
    this.last = pieces * QUANTUM;
  }

  run(running: boolean): void {
    const now = performance.now();
    this.move(now);
    this.since = running ? now : null;
  }

  get taken(): number {
    return this.heard(performance.now());
  }

  heard(time: number): number {
    this.move(performance.now());
    return this.since === null || this.dry ? this.at : Math.min(this.written, this.at + ((time - this.since) / 1000) * RATE);
  }

  stop(): void {
    clearInterval(this.timer);
  }

  private move(now: number): void {
    if (this.since === null) return;
    const next = this.at + ((now - this.since) / 1000) * RATE;
    this.since = now;
    this.at = Math.min(this.written, next);
    this.dry = next > this.written && this.written < this.last;
  }
}
