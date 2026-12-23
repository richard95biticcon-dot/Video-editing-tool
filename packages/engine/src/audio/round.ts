/** A sound that begins again when it is over. The end of each round goes under the beginning of the next, so that nobody hears where that is. */
import { roundOf, type Asset, type Clip } from '@cutroom/core';
import { RATE, type Sound, type Stereo } from './sound';
import { Scratch } from './stretch';

class Round implements Sound {
  private readonly scratch = new Scratch();

  constructor(
    private readonly source: Sound,
    /** Samples from the beginning of one round to that of the next. */
    readonly length: number,
    /** Samples for which the end of the one before is still heard. */
    readonly blend: number,
  ) {}

  load(from: number, to: number): Promise<unknown> | null {
    const { source, length } = this;
    const waiting: Promise<unknown>[] = [];
    const fetch = (at: number, count: number) => {
      const job = count > 0 && source.load(at, at + count);
      if (job) waiting.push(job);
    };
    const start = Math.max(0, from);
    // After a round and one that blends everything there is was asked for.
    for (const { into, count, under } of this.stretches(start, Math.min(to, start + 2 * length))) {
      fetch(into, count);
      fetch(length + into, under);
    }
    return waiting.length ? Promise.all(waiting) : null;
  }

  read(from: number, count: number, out: Stereo): void {
    const before = Math.min(count, Math.max(0, -from));
    for (const side of [out.left, out.right]) side.fill(0, 0, before);
    for (const { at, into, count: length, under } of this.stretches(from + before, from + count)) {
      const part = { left: out.left.subarray(at - from), right: out.right.subarray(at - from) };
      this.source.read(into, length, part);
      if (under) this.lay(into, under, part);
    }
  }

  /** From one beginning to the next, and for how long the round before is heard there. */
  private *stretches(from: number, to: number): Generator<{ at: number; into: number; count: number; under: number }> {
    for (let at = from; at < to; ) {
      const into = at % this.length;
      const count = Math.min(to - at, this.length - into);
      yield { at, into, count, under: at < this.length ? 0 : Math.max(0, Math.min(count, this.blend - into)) };
      at += count;
    }
  }

  /** Two different parts of a sound add up in power, not in height. */
  private lay(into: number, count: number, out: Stereo): void {
    const ending = this.scratch.take(count);
    this.source.read(this.length + into, count, ending);
    for (let i = 0; i < count; i++) {
      const turn = ((into + i) / this.blend) * (Math.PI / 2);
      const [come, go] = [Math.sin(turn), Math.cos(turn)];
      out.left[i] = out.left[i]! * come + ending.left[i]! * go;
      out.right[i] = out.right[i]! * come + ending.right[i]! * go;
    }
  }
}

export class Rounds {
  private readonly known = new WeakMap<Sound, Round[]>();

  /** The sound of a file as a clip plays it. The same one again for the same settings, so that playback carries on undisturbed. */
  of(clip: Clip, asset: Asset, source: Sound): Sound {
    const loop = clip.loop === undefined ? null : roundOf(asset, clip);
    if (!loop) return source;
    const blend = Math.round(loop.blend * RATE);
    const length = Math.max(1, Math.round(asset.duration * RATE) - blend);
    const known = this.known.get(source) ?? [];
    const same = known.find((r) => r.length === length && r.blend === blend);
    if (same) return same;
    const round = new Round(source, length, blend);
    this.known.set(source, [...known, round]);
    return round;
  }
}
