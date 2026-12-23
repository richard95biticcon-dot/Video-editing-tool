/** A sound group in the mix: what plays into it becomes one sound, and that is repaired, coloured and evened out the way the sound of a clip is. */
import type { Bus } from '@cutroom/core';
import { toneChain } from './filters';
import { stereo, type Stereo } from './sound';
import { add, clear, peakOf, type Strip } from './strip';
import { amplitude, Gains, POINTS, QUANTUM } from './voice';

/** Quanta before a place that still matter to the filters there, and for which they ring on after the last sound. What evens out lets go more slowly, and the narrow filters against hum most slowly of all. */
const RUN_UP = 24;
const RUN_UP_EVEN = 48;
const RUN_UP_HUM = 140;
/** Settings that need other filters. */
const TONE = ['highpass', 'deHum', 'humHz', 'deEss', 'eqLow', 'eqMid', 'eqHigh', 'compress'] as const satisfies readonly (keyof Bus)[];

/** Whether it turns anything down by how loud it is. Then a part of the group cannot be treated without knowing the rest of it. */
export const evens = (bus: Bus): boolean => bus.compress > 0 || bus.deEss > 0;

export class Submix {
  private readonly runUp: number;
  private strips: Strip[] = [];
  /** Set where what decides how the group is evened out is not just what is heard of it: something in it makes way for speech, or is left out. */
  private apart = false;
  private readonly tone: ReturnType<typeof toneChain>;
  private readonly sum = stereo(QUANTUM);
  private readonly key = stereo(QUANTUM);
  private readonly sound = stereo(QUANTUM);
  private readonly gains = new Gains();
  /** The quantum that would carry on from the last one. */
  private next = NaN;

  /** `loudness` is that of everything in it together. */
  constructor(private bus: Bus, private readonly loudness: number | undefined) {
    this.tone = toneChain(bus, loudness);
    this.runUp = bus.deHum ? RUN_UP_HUM : evens(bus) ? RUN_UP_EVEN : this.tone.length ? RUN_UP : 0;
  }

  /** True when the group only differs in things that `set` can change. */
  fits(bus: Bus, loudness: number | undefined): boolean {
    return loudness === this.loudness && TONE.every((key) => bus[key] === this.bus[key]);
  }

  set(bus: Bus, strips: Strip[], partly: boolean): void {
    this.bus = bus;
    this.strips = strips;
    this.apart = evens(bus) && (partly || strips.some((s) => s.ducker));
  }

  /** Fetches what is needed to mix from..to, from a standing start. */
  load(from: number, to: number): (Promise<unknown> | null)[] {
    return this.strips.flatMap((strip) => strip.load(from - this.runUp * QUANTUM, to));
  }

  /** One quantum of it, valid until the next one. Null where nothing can be heard. `peaks` takes the levels of its tracks. */
  mix(index: number, by: number, peaks: Map<string, number>): Stereo | null {
    const from = index - this.runUp;
    if (!this.strips.some((s) => s.plays(from * QUANTUM, (index + 1) * QUANTUM))) return null;
    if (index !== this.next) {
      for (const filter of this.tone) filter.reset();
      for (let i = from; i < index; i++) this.render(i);
    }
    this.render(index, (strip, sound) => peaks.set(strip.track.id, peakOf(sound) * by));
    this.next = index + 1;
    clear(this.sound);
    for (let p = 0; p < POINTS; p++) this.gains.set(p, amplitude(this.bus.volume) * by, this.bus.pan);
    this.gains.mix(this.sum, this.sound);
    return this.sound;
  }

  private render(index: number, seen?: (strip: Strip, sound: Stereo) => void): void {
    const { sum, key, apart } = this;
    clear(sum);
    clear(key);
    for (const strip of this.strips) {
      if (!strip.plays(index * QUANTUM, (index + 1) * QUANTUM)) continue;
      const sound = strip.mix(index, 1, apart ? key : undefined);
      seen?.(strip, sound);
      add(sound, sum);
    }
    for (const filter of this.tone) filter.run(apart ? key : sum, QUANTUM, apart ? sum : undefined);
  }
}
