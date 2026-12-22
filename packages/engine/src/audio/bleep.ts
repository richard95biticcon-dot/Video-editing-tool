/** Takes single words out of a recording and puts a tone in their place. It works on the seconds of the file, so it goes along with every clip that plays them. */
import type { Asset, Bleep, Project } from '@cutroom/core';
import { fromDb } from './filters';
import { RATE, type Sound, type Stereo } from './sound';

const HZ = 1000;
/** Samples in which the voice goes and the tone comes: 5 ms leave nothing of the word and do not click. */
const RAMP = 240;
/** The tone is a little softer than the voice, dB. */
const BELOW = 2;
/** Loudness of ordinary speech, for recordings that nobody has measured. */
const SPEECH = -20;

interface Span {
  from: number;
  to: number;
}

class Covered implements Sound {
  constructor(
    private readonly source: Sound,
    private readonly spans: readonly Span[],
    /** Peak of the tone. Zero leaves silence. */
    private readonly level: number,
  ) {}

  load(from: number, to: number): Promise<unknown> | null {
    return this.source.load(from, to);
  }

  read(from: number, count: number, out: Stereo): void {
    this.source.read(from, count, out);
    for (const span of this.spans) {
      const end = Math.min(count, span.to - from);
      for (let i = Math.max(0, span.from - from); i < end; i++) {
        const into = from + i - span.from;
        const cover = Math.min(1, into / RAMP, (span.to - from - i) / RAMP);
        const tone = this.level * cover * Math.sin((2 * Math.PI * HZ * into) / RATE);
        out.left[i] = out.left[i]! * (1 - cover) + tone;
        out.right[i] = out.right[i]! * (1 - cover) + tone;
      }
    }
  }
}

/** Words said right after each other are covered in one go, without the voice peeping through in between. */
function spansOf(words: Bleep['words']): Span[] {
  const out: Span[] = [];
  for (const { start, end } of [...words].sort((a, b) => a.start - b.start)) {
    const span = { from: Math.round(start * RATE), to: Math.round(end * RATE) };
    const last = out[out.length - 1];
    if (last && span.from - last.to < RAMP * 4) last.to = Math.max(last.to, span.to);
    else out.push(span);
  }
  return out;
}

interface Cover {
  bleep: Bleep;
  source: Sound;
  loudness: number | undefined;
  /** Everything that can be heard of it. */
  recipe: string;
  sound: Sound;
}

export class Bleeps {
  private readonly covers = new Map<string, Cover>();

  /** The sound of a file without the words that are bleeped. The same one again for as long as nothing about it changes, so that playback carries on undisturbed. */
  cover({ bleep }: Project, { id, loudness }: Asset, source: Sound): Sound {
    if (!bleep?.on) return source;
    const known = this.covers.get(id);
    const same = known?.source === source && known.loudness === loudness;
    if (same && known.bleep === bleep) return known.sound;
    const spans = spansOf(bleep.words.filter((w) => w.assetId === id));
    const recipe = JSON.stringify([bleep.sound, spans]);
    const level = bleep.sound === 'silence' ? 0 : fromDb(Math.min(-12, Math.max(-40, loudness ?? SPEECH)) - BELOW);
    const sound = !spans.length ? source : same && known.recipe === recipe ? known.sound : new Covered(source, spans, level);
    this.covers.set(id, { bleep, source, loudness, recipe, sound });
    return sound;
  }
}
