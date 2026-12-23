/** Which sections of a timeline can be drawn as fast as they play, and what to do next about the others. */
import type { Section } from '@cutroom/core';

/** "ready": it plays from a film. "heavy": drawing it takes longer than playing it. "light": it plays by itself. "unknown": nobody has tried yet. "stuck": there cannot be a film of it. */
export type Pace = 'ready' | 'heavy' | 'light' | 'unknown' | 'stuck';

/** How it went when sections were tried or played, by their keys. `pixels` is the size of the picture then. */
export type Tried = Readonly<Record<string, { light: boolean; pixels: number }>>;

export interface Known {
  ready: ReadonlySet<string>;
  stuck: ReadonlySet<string>;
  tried: Tried;
}

/** In a picture that is this much larger, what was light can be heavy. */
const LARGER = 1.6;

export function paceOf({ key, rich }: Section, { ready, stuck, tried }: Known, pixels: number): Pace {
  if (ready.has(key)) return 'ready';
  if (stuck.has(key)) return 'stuck';
  const before = tried[key];
  if (!before) return rich ? 'unknown' : 'light';
  if (!before.light) return 'heavy';
  return rich && pixels > before.pixels * LARGER ? 'unknown' : 'light';
}

export interface Todo {
  section: Section;
  what: 'try' | 'draw';
}

/** Drawing takes longer than trying, so trying may be this many sections ahead of it. */
const AHEAD = 4;

/** All that is left to do: what is played next from the playhead on comes first, and what lies before it last. */
export function todosOf(sections: Section[], known: Known, pixels: number, playhead: number): Todo[] {
  const here = Math.max(0, sections.findIndex((s) => s.to > playhead));
  return [...sections.slice(here), ...sections.slice(0, here)]
    .flatMap((section, i): (Todo & { rank: number })[] => {
      const pace = paceOf(section, known, pixels);
      return pace === 'heavy' ? [{ section, what: 'draw', rank: i + AHEAD }] : pace === 'unknown' ? [{ section, what: 'try', rank: i }] : [];
    })
    .sort((a, b) => a.rank - b.rank)
    .map(({ section, what }) => ({ section, what }));
}

export interface Stretch {
  from: number;
  to: number;
  pace: Pace;
}

/** Neighbours of the same pace as one. */
export function stretchesOf(sections: Section[], known: Known, pixels: number): Stretch[] {
  const stretches: Stretch[] = [];
  for (const section of sections) {
    const { from, to } = section;
    const pace = paceOf(section, known, pixels);
    const last = stretches.at(-1);
    if (last?.to === from && last.pace === pace) last.to = to;
    else stretches.push({ from, to, pace });
  }
  return stretches;
}

/** Frames after the start of playing in which files are still being opened. */
const OPENING = 12;
/** Fewer frames in a row say nothing. */
const TELLING = 20;
/** Shares of the frames that have to arrive on screen: below the first one it stutters, above the second it does not. */
const [STUTTERS, SMOOTH] = [0.8, 0.95];

/** Learns from what was really played, which counts for more than any try. */
export class Watch {
  private from = 0;
  private at: { key: string; first: number; last: number; shown: number } | null = null;

  constructor(private readonly learn: (key: string, light: boolean) => void) {}

  /** Playing begins at a frame. */
  start(frame: number): void {
    this.end();
    this.from = frame + OPENING;
  }

  /** A frame of a section is on screen. */
  frame(frame: number, key: string): void {
    if (frame < this.from) return;
    const { at } = this;
    if (at?.key === key && frame > at.last) {
      at.last = frame;
      at.shown++;
      return;
    }
    this.end();
    this.at = { key, first: frame, last: frame, shown: 1 };
  }

  /** Playing has stopped, or goes on with something else. */
  end(): void {
    const { at } = this;
    this.at = null;
    const passed = at ? at.last - at.first + 1 : 0;
    if (!at || passed < TELLING) return;
    const share = at.shown / passed;
    if (share < STUTTERS || share > SMOOTH) this.learn(at.key, share > SMOOTH);
  }
}
