/**
 * Tells the voices of a recording apart by how they sound, without a model and without knowing anybody.
 *
 * Every hundredth of a second becomes a row of numbers for the colour of the sound. Stretches that very likely hold one voice, such as a sentence up to a
 * pause, are grouped by their means. Then every group gets a picture of where its rows lie, and the way through the words that fits these pictures best says
 * who speaks. The last two steps are repeated until they agree.
 */
import { Fft } from './fft';
import type { TranscriptWord } from './types';

/** Samples a second that are listened to. */
export const VOICE_RATE = 16_000;
/** Rows a second. */
const ROWS = 100;
const HOP = VOICE_RATE / ROWS;
const LENGTH = 400;
const SIZE = 512;
const BANDS = 30;
/** Numbers in a row. The first one of the transform is left out: it is only how loud it is. */
const D = 19;
/** The most people it tries to tell apart. */
export const MOST_VOICES = 6;

type Word = Pick<TranscriptWord, 'text' | 'start' | 'end'>;

const mel = (hz: number) => 1127 * Math.log(1 + hz / 700);
const hertz = (m: number) => 700 * (Math.exp(m / 1127) - 1);

/** Hears a recording from its beginning to its end and keeps what it sounds like, not the sound itself. */
export class VoiceEar {
  private readonly fft = new Fft(SIZE);
  private readonly window = Float64Array.from({ length: LENGTH }, (_, i) => 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (LENGTH - 1)));
  private readonly bands: { from: number; share: Float64Array }[];
  private readonly turn = Array.from({ length: D }, (_, c) => Float64Array.from({ length: BANDS }, (_, b) => Math.sqrt(2 / BANDS) * Math.cos((Math.PI * (c + 1) * (b + 0.5)) / BANDS)));
  private readonly re = new Float64Array(SIZE);
  private readonly im = new Float64Array(SIZE);
  private readonly logs = new Float64Array(BANDS);
  /** What came last and is needed for the next row, with the sample before it. */
  private held = new Float32Array(1);
  private rows = new Float32Array(D * 6000);
  private loud = new Float32Array(6000);
  count = 0;

  constructor() {
    const edges = Array.from({ length: BANDS + 2 }, (_, i) => (hertz(mel(100) + ((mel(7000) - mel(100)) * i) / (BANDS + 1)) * SIZE) / VOICE_RATE);
    this.bands = Array.from({ length: BANDS }, (_, b) => {
      const [low, middle, high] = [edges[b]!, edges[b + 1]!, edges[b + 2]!];
      const from = Math.ceil(low);
      const share = Float64Array.from({ length: Math.max(1, Math.floor(high) - from + 1) }, (_, i) => Math.max(0, Math.min((from + i - low) / (middle - low), (high - from - i) / (high - middle))));
      return { from, share };
    });
  }

  /** The next samples of the recording, one channel. */
  hear(samples: Float32Array): void {
    const all = new Float32Array(this.held.length + samples.length);
    all.set(this.held);
    all.set(samples, this.held.length);
    let at = 1;
    for (; at + LENGTH <= all.length; at += HOP) this.row(all, at);
    this.held = all.slice(at - 1);
  }

  private row(s: Float32Array, at: number): void {
    const { re, im, window, logs, count } = this;
    if (count === this.loud.length) {
      const [rows, loud] = [new Float32Array(this.rows.length * 2), new Float32Array(this.loud.length * 2)];
      rows.set(this.rows);
      loud.set(this.loud);
      Object.assign(this, { rows, loud });
    }
    re.fill(0);
    im.fill(0);
    let energy = 0;
    for (let i = 0; i < LENGTH; i++) {
      const x = s[at + i]!;
      energy += x * x;
      re[i] = (x - 0.97 * s[at + i - 1]!) * window[i]!;
    }
    this.fft.run(re, im);
    this.bands.forEach(({ from, share }, b) => {
      let sum = 1e-9;
      for (let i = 0, k = from; i < share.length; i++, k++) sum += share[i]! * (re[k]! * re[k]! + im[k]! * im[k]!);
      logs[b] = Math.log(sum);
    });
    for (let c = 0; c < D; c++) {
      const turn = this.turn[c]!;
      let sum = 0;
      for (let b = 0; b < BANDS; b++) sum += turn[b]! * logs[b]!;
      this.rows[count * D + c] = sum;
    }
    this.loud[count] = Math.log(energy / LENGTH + 1e-10);
    this.count++;
  }

  /** The rows in which somebody really speaks, and for each the word it belongs to. */
  voiced(words: readonly Word[]): Heard {
    const found: number[] = [];
    const word: number[] = [];
    words.forEach((w, i) => {
      for (let f = Math.max(0, Math.round(w.start * ROWS)); f < Math.min(this.count, Math.round(w.end * ROWS)); f++) {
        found.push(f);
        word.push(i);
      }
    });
    // Loud next to what is around it: one of them may sit further away from the microphone.
    const near = 1.5 * ROWS;
    const loud = found.map((f) => this.loud[f]!);
    const kept = found.flatMap((_, i) => {
      let top = -Infinity;
      for (let j = Math.max(0, i - near); j < Math.min(found.length, i + near); j += 3) top = Math.max(top, loud[j]!);
      return loud[i]! > top - 4 ? [i] : [];
    });
    const rows = new Float32Array(kept.length * D);
    kept.forEach((i, n) => rows.set(this.rows.subarray(found[i]! * D, (found[i]! + 1) * D), n * D));
    return { rows, word: Int32Array.from(kept, (i) => word[i]!), count: kept.length };
  }
}

interface Heard {
  rows: Float32Array;
  word: Int32Array;
  count: number;
}

const endsSentence = ({ text }: Word): boolean => /[.?!…。？！]["'”’)]*$/.test(text);

/** Numbers the stretches that very likely hold one voice: they end with a sentence, with a pause, and at the latest after a few seconds. */
function piecesOf(words: readonly Word[]): Int32Array {
  let id = 0;
  let from = 0;
  return Int32Array.from(words, (w, i) => {
    const last = words[i - 1];
    if (last && (endsSentence(last) || w.start - last.end > 0.25 || w.end - words[from]!.start > 5)) {
      id++;
      from = i;
    }
    return id;
  });
}

/** Turns the rows so that what one voice does by itself counts the same in every direction. What is left then are the differences between voices. */
function whitened({ rows, count }: Heard, piece: (row: number) => number, pieces: number): Float32Array {
  const sums = Array.from({ length: pieces }, () => new Float64Array(D));
  const sizes = new Float64Array(pieces);
  for (let f = 0; f < count; f++) {
    const p = piece(f);
    sizes[p]!++;
    for (let i = 0; i < D; i++) sums[p]![i]! += rows[f * D + i]!;
  }
  const spread = new Float64Array(D * D);
  const off = new Float64Array(D);
  for (let f = 0; f < count; f++) {
    const p = piece(f);
    for (let i = 0; i < D; i++) off[i] = rows[f * D + i]! - sums[p]![i]! / sizes[p]!;
    for (let i = 0; i < D; i++) for (let j = 0; j <= i; j++) spread[i * D + j]! += (off[i]! * off[j]!) / count;
  }
  // The root of the spread, and row by row its inverse on the numbers.
  const root = spread;
  for (let j = 0; j < D; j++) {
    for (let i = j; i < D; i++) {
      let sum = root[i * D + j]!;
      for (let k = 0; k < j; k++) sum -= root[i * D + k]! * root[j * D + k]!;
      root[i * D + j] = i === j ? Math.sqrt(Math.max(sum, 1e-4)) : sum / root[j * D + j]!;
    }
  }
  const out = new Float32Array(rows.length);
  for (let o = 0; o < out.length; o += D) {
    for (let i = 0; i < D; i++) {
      let sum = rows[o + i]!;
      for (let k = 0; k < i; k++) sum -= root[i * D + k]! * out[o + k]!;
      out[o + i] = sum / root[i * D + i]!;
    }
  }
  return out;
}

const dice = (seed: number) => () => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647;

/** Groups the pieces by their means, from many beginnings. The best few that are really different, the best one first. */
function groupings(means: { mean: Float64Array; size: number }[], people: number): number[][] {
  const next = dice(7);
  const off = (a: Float64Array, b: Float64Array) => {
    let sum = 0;
    for (let i = 0; i < D; i++) sum += (a[i]! - b[i]!) ** 2;
    return sum;
  };
  const tries = Array.from({ length: 30 }, () => {
    const centres = [means[Math.floor(next() * means.length)]!.mean];
    while (centres.length < people) {
      const far = means.map((m) => m.size * Math.min(...centres.map((c) => off(m.mean, c))));
      let left = next() * far.reduce((a, b) => a + b, 0);
      centres.push(means[Math.max(0, far.findIndex((f) => (left -= f) <= 0))]!.mean);
    }
    let of: number[] = [];
    let cost = Infinity;
    for (let round = 0; round < 25; round++) {
      let sum = 0;
      of = means.map(({ mean, size }) => {
        const away = centres.map((c) => off(mean, c));
        const least = Math.min(...away);
        sum += least * size;
        return away.indexOf(least);
      });
      if (sum >= cost) break;
      cost = sum;
      centres.forEach((_, k) => {
        const mine = means.filter((_, i) => of[i] === k);
        const size = mine.reduce((a, m) => a + m.size, 0);
        if (size) centres[k] = Float64Array.from({ length: D }, (_, i) => mine.reduce((a, m) => a + m.mean[i]! * m.size, 0) / size);
      });
    }
    return { of, cost };
  }).sort((a, b) => a.cost - b.cost);
  const best: typeof tries = [];
  for (const t of tries) if (best.length < 4 && !best.some((b) => t.cost - b.cost < b.cost * 1e-4)) best.push(t);
  return best.map((b) => b.of);
}

/** Where the rows of a voice lie: a few heaps, each with its middle, its width and its share. */
class Heaps {
  private readonly at: Float64Array;
  private readonly wide: Float64Array;
  /** The part of the logarithm that does not depend on the row. */
  private readonly base: Float64Array;
  private readonly logs: Float64Array;

  constructor(rows: Float32Array, mine: readonly number[], private readonly n: number) {
    const next = dice(11);
    this.at = new Float64Array(n * D);
    this.wide = new Float64Array(n * D).fill(1);
    this.base = new Float64Array(n).fill(-Math.log(n));
    this.logs = new Float64Array(n);
    for (let m = 0; m < n; m++) this.at.set(rows.subarray(mine[Math.floor(next() * mine.length)]! * D).subarray(0, D), m * D);
    // A few thousand rows say as much as all of them.
    const step = Math.max(1, Math.floor(mine.length / 6000));
    for (let round = 0; round < 8; round++) this.learn(rows, mine, step);
  }

  private learn(rows: Float32Array, mine: readonly number[], step: number): void {
    const { n, at, wide, base, logs } = this;
    const [size, sum, squares] = [new Float64Array(n), new Float64Array(n * D), new Float64Array(n * D)];
    for (let k = 0; k < mine.length; k += step) {
      const o = mine[k]! * D;
      const all = this.fit(rows, o);
      for (let m = 0; m < n; m++) {
        const share = Math.exp(logs[m]! - all);
        if (share < 1e-4) continue;
        size[m]! += share;
        for (let i = 0; i < D; i++) {
          const v = rows[o + i]!;
          sum[m * D + i]! += share * v;
          squares[m * D + i]! += share * v * v;
        }
      }
    }
    const total = size.reduce((a, b) => a + b, 0);
    for (let m = 0; m < n; m++) {
      const s = size[m]!;
      let log = Math.log(s / total + 1e-12);
      for (let i = 0; i < D; i++) {
        const o = m * D + i;
        if (s >= 5) {
          at[o] = sum[o]! / s;
          // A little of the usual width is mixed in, so that a heap of few rows does not become a needle.
          wide[o] = Math.max(0.05, (squares[o]! - s * at[o]! * at[o]! + 10) / (s + 10));
        }
        log -= 0.5 * Math.log(wide[o]!);
      }
      base[m] = log;
    }
  }

  /** How well the row that begins at `o` fits this voice. */
  fit(rows: Float32Array, o: number): number {
    const { n, at, wide, base, logs } = this;
    let top = -Infinity;
    for (let m = 0, p = 0; m < n; m++) {
      let sum = 0;
      for (let i = 0; i < D; i++, p++) {
        const d = rows[o + i]! - at[p]!;
        sum += (d * d) / wide[p]!;
      }
      const log = base[m]! - 0.5 * sum;
      logs[m] = log;
      if (log > top) top = log;
    }
    let all = 0;
    for (let m = 0; m < n; m++) all += Math.exp(logs[m]! - top);
    return top + Math.log(all);
  }
}

/** Rows that follow each other are much alike, so each says less than a row of its own would. */
const WEIGHT = 0.25;
/** What it costs to go over to another voice in the middle of a sentence, at a comma, and after a sentence or a pause. */
const [INSIDE, COMMA, AFTER] = [14, 8.5, 3];

interface Way {
  /** The voice of every word. */
  who: Int32Array;
  /** How well all of it fits. */
  score: number;
}

/** The voices of the words that fit best as a whole. */
function wayThrough(words: readonly Word[], fits: Float64Array, people: number): Way {
  const from = new Int32Array(words.length * people);
  let now = fits.slice(0, people);
  for (let i = 1; i < words.length; i++) {
    const last = words[i - 1]!;
    const gap = words[i]!.start - last.end;
    const cost = endsSentence(last) || gap > 0.25 ? AFTER : /[,;:，、]$/.test(last.text) || gap > 0.12 ? COMMA : INSIDE;
    const top = now.indexOf(Math.max(...now));
    now = now.map((stays, k) => {
      const changes = now[top]! - cost;
      from[i * people + k] = stays >= changes ? k : top;
      return Math.max(stays, changes) + fits[i * people + k]!;
    });
  }
  const score = Math.max(...now);
  const who = new Int32Array(words.length);
  for (let i = words.length - 1, k = now.indexOf(score); i >= 0; i--) {
    who[i] = k;
    k = from[i * people + k]!;
  }
  return { who, score };
}

/** Everything that is said in a recording, ready to be given to so and so many voices. */
class Talk {
  private readonly heard: Heard;
  private readonly rows: Float32Array;
  private readonly piece: Int32Array;
  /** The means of the stretches that are long enough to say something. */
  private readonly means: { id: number; size: number; mean: Float64Array }[];
  /** For finding out where to begin, a part of the rows is enough. */
  private readonly step: number;

  constructor(ear: VoiceEar, private readonly words: readonly Word[]) {
    this.heard = ear.voiced(words);
    const { word, count } = this.heard;
    this.piece = piecesOf(words);
    const pieces = (this.piece.at(-1) ?? -1) + 1;
    this.rows = whitened(this.heard, (f) => this.piece[word[f]!]!, pieces);
    this.step = Math.max(1, Math.floor(count / 30_000));
    const sums = Array.from({ length: pieces }, (_, id) => ({ id, size: 0, mean: new Float64Array(D) }));
    for (let f = 0; f < count; f++) {
      const p = sums[this.piece[word[f]!]!]!;
      p.size++;
      for (let i = 0; i < D; i++) p.mean[i]! += this.rows[f * D + i]!;
    }
    this.means = sums.filter((p) => p.size >= 0.6 * ROWS);
    for (const p of this.means) p.mean.forEach((v, i) => (p.mean[i] = v / p.size));
  }

  /** Less than a few seconds for each of them says nothing. */
  enoughFor = (people: number): boolean => this.heard.count >= people * 3 * ROWS && this.means.length >= people;

  /** The rows of every voice. */
  private shared(who: ArrayLike<number>, people: number): number[][] {
    const { word, count } = this.heard;
    const mine = Array.from({ length: people }, (): number[] => []);
    for (let f = 0; f < count; f++) mine[who[word[f]!]!]?.push(f);
    return mine;
  }

  /** Learns the voices from who says what, and says again who says what. */
  listen(who: ArrayLike<number>, people: number, step = this.step): Way {
    const { heard: { word, count }, rows, words } = this;
    const voices = this.shared(who, people).map((mine) => learned(rows, mine));
    const fits = new Float64Array(words.length * people);
    for (let f = 0; f < count; f += step) {
      for (let k = 0; k < people; k++) fits[word[f]! * people + k]! += (voices[k]?.fit(rows, f * D) ?? -1e3) * WEIGHT * step;
    }
    return wayThrough(words, fits, people);
  }

  /** From several beginnings a little way each, and the one that explains best what is heard. */
  begin(people: number): Way {
    const ways = groupings(this.means, people).map((of) => {
      const group = new Int32Array(this.piece.at(-1)! + 1).fill(-1);
      this.means.forEach(({ id }, i) => (group[id] = of[i]!));
      let way = this.listen(this.piece.map((p) => group[p]!), people);
      for (let round = 0; round < 2; round++) way = this.listen(way.who, people);
      return way;
    });
    return ways.reduce((a, b) => (b.score > a.score ? b : a));
  }

  /**
   * Whether these really are different people. Every row is judged by pictures of the voices that were made without its stretch, or a voice would fit
   * itself better only because it is its own. One person who is taken for two comes out near, and with little to go by a wider gap is asked for.
   */
  different(who: ArrayLike<number>, people: number): boolean {
    const { rows, heard: { word } } = this;
    const halves = this.shared(who, people).map((mine) => {
      const own = [...new Set(mine.map((f) => this.piece[word[f]!]!))];
      const second = new Set(own.filter((_, i) => i % 2));
      return [false, true].map((later) => {
        const part = mine.filter((f) => second.has(this.piece[word[f]!]!) === later);
        return { part, voice: learned(rows, part) };
      });
    });
    const gap = (a: number, b: number): number => {
      let sum = 0;
      let count = 0;
      halves[a]!.forEach(({ part }, h) => {
        const [own, other] = [halves[a]![1 - h]!.voice, halves[b]![1 - h]!.voice];
        if (!own || !other) return;
        for (let i = 0; i < part.length; i += this.step) sum += own.fit(rows, part[i]! * D) - other.fit(rows, part[i]! * D);
        count += Math.ceil(part.length / this.step);
      });
      return count ? sum / count : 0;
    };
    const size = (k: number) => halves[k]!.reduce((sum, { part }) => sum + part.length, 0);
    return halves.every((_, a) => halves.every((_, b) => b <= a || gap(a, b) + gap(b, a) >= 9 + 4000 / Math.max(1, Math.min(size(a), size(b)))));
  }
}

const learned = (rows: Float32Array, mine: readonly number[]): Heaps | null => (mine.length < 50 ? null : new Heaps(rows, mine, Math.min(8, Math.ceil(mine.length / 60))));

export interface ToldApart {
  /** Which voice says each of the words, from 0 in the order in which they are heard. */
  who: number[];
  voices: number;
  /** Two of them sound so much alike that they may be one person, or were mixed up here and there. */
  alike: boolean;
}

/** `people` is how many speak, if somebody knows. Without it that is found out as well. Null when too little is said to tell so many apart. */
export function tellApart(ear: VoiceEar, words: readonly Word[], people?: number): ToldApart | null {
  const talk = new Talk(ear, words);
  if (people && people > 1 && !talk.enoughFor(people)) return null;
  let best: { way: Way; voices: number; alike: boolean } | null = null;
  for (let voices = people ?? 2; voices > 1 && voices <= (people ?? MOST_VOICES) && talk.enoughFor(voices); voices++) {
    const way = talk.begin(voices);
    const alike = !talk.different(way.who, voices);
    if (alike && !people) break;
    best = { way, voices, alike };
  }
  if (!best) return { who: words.map(() => 0), voices: 1, alike: false };
  let { who } = best.way;
  for (let round = 0; round < 3; round++) who = talk.listen(who, best.voices, 1).who;
  const order = [...new Set(who)];
  return { who: Array.from(who, (k) => order.indexOf(k)), voices: order.length, alike: best.alike };
}
