/** One track in the mix: its clips as one sound, at its level and balance, and further down for as long as it makes way for speech. */
import type { Track } from '@cutroom/core';
import type { Ducker } from './duck';
import { stereo, type Stereo } from './sound';
import { Gains, POINTS, QUANTUM, type Voice } from './voice';

/** What a clip counts for: what is heard, how its group is evened out, or both. It differs where only the voices or only the music is mixed. */
type Part = 'both' | 'heard' | 'key';

export const clear = ({ left, right }: Stereo): void => {
  left.fill(0);
  right.fill(0);
};

export function add(from: Stereo, to: Stereo): void {
  for (let i = 0; i < QUANTUM; i++) {
    to.left[i]! += from.left[i]!;
    to.right[i]! += from.right[i]!;
  }
}

export const peakOf = ({ left, right }: Stereo): number => {
  let peak = 0;
  for (let i = 0; i < QUANTUM; i++) peak = Math.max(peak, Math.abs(left[i]!), Math.abs(right[i]!));
  return peak;
};

export class Strip {
  ducker: Ducker | null = null;
  private readonly voices: { voice: Voice; part: Part }[] = [];
  private readonly clips = stereo(QUANTUM);
  private readonly whole = stereo(QUANTUM);
  private readonly sound = stereo(QUANTUM);
  private readonly gains = new Gains();

  constructor(
    readonly track: Track,
    /** The group it plays into. */
    readonly busId: string,
    private readonly level: number,
  ) {}

  add(voice: Voice, part: Part = 'both'): void {
    this.voices.push({ voice, part });
  }

  plays(from: number, to: number): boolean {
    return this.voices.some(({ voice }) => voice.begin < to && voice.end > from);
  }

  load(from: number, to: number): (Promise<unknown> | null)[] {
    const playing = this.voices.filter(({ voice }) => voice.begin < to && voice.end > from);
    return playing.length ? [...playing.map(({ voice }) => voice.load(from, to)), this.ducker?.load(from, to) ?? null] : [];
  }

  /**
   * One quantum of it, valid until the next one. `key` is given where that is not all that decides how its group is evened out: what decides is added
   * to it, which is every clip of the track, and as loud as if nobody spoke.
   */
  mix(index: number, by: number, key?: Stereo): Stereo {
    const { clips, whole, sound } = this;
    const from = index * QUANTUM;
    const playing = this.voices.filter(({ voice }) => voice.begin < from + QUANTUM && voice.end > from);
    clear(clips);
    clear(sound);
    for (const { voice, part } of playing) if (!key || part === 'both') voice.mix(index, clips);
    if (key) {
      whole.left.set(clips.left);
      whole.right.set(clips.right);
      for (const { voice, part } of playing) if (part !== 'both') voice.mix(index, part === 'key' ? whole : clips);
      this.bring(whole, key, () => this.level * by);
    }
    this.bring(clips, sound, (p) => this.level * by * (this.ducker?.level(from + (p * QUANTUM) / (POINTS - 1)) ?? 1));
    return sound;
  }

  private bring(from: Stereo, to: Stereo, levelAt: (point: number) => number): void {
    for (let p = 0; p < POINTS; p++) this.gains.set(p, levelAt(p), this.track.pan);
    this.gains.mix(from, to);
  }
}
