/** What a file most likely is: by its name, by what is heard, and by a few things that can be seen without understanding the picture. */
import { soundRole, speaksIn, type Asset, type AssetRole } from '@cutroom/core';

export interface Guess {
  role: AssetRole;
  /** For the person who decides. */
  why: string;
  /** False when it is only the likeliest of several. */
  sure: boolean;
}

/** From a few small pictures of a file. All but `plainEdge` and `colours` are shares from 0 to 1. */
export interface Seen {
  /** Neighbouring points that are as good as alike. */
  even: number;
  /** Neighbouring points between which something changes. */
  busy: number;
  /** Those of them that lie in long lines straight across or down, as the frames of windows do. */
  straight: number;
  /** Points in the three colours that are used most, to the shade. Screens are painted in a few, and no camera hits the same shade that often. */
  painted: number;
  /** Whether the picture stands on one even colour. */
  plainEdge: boolean;
  /** Points that are see-through. */
  clear: number;
  /** How many kinds of colour cover nearly everything. */
  colours: number;
}

type Pixels = Pick<ImageData, 'data' | 'width' | 'height'>;

const count = <K>(counts: Map<K, number>, key: K): void => void counts.set(key, (counts.get(key) ?? 0) + 1);
const largest = (counts: Map<number, number>): number[] => [...counts.values()].sort((a, b) => b - a);

/** How many of the points where the light changes from one line to the next lie in a row that goes on for a while. */
function straightIn(steps: Int8Array, length: number): { busy: number; straight: number } {
  const long = Math.max(8, length * 0.14);
  let [busy, straight] = [0, 0];
  for (let from = 0; from < steps.length; from += length) {
    let run = 0;
    for (let i = from; i <= from + length; i++) {
      const goesOn = i < from + length && i > from && steps[i] !== 0 && steps[i] === steps[i - 1];
      if (!goesOn) {
        if (run >= long) straight += run;
        run = 0;
      }
      if (i < from + length && steps[i] !== 0) {
        busy++;
        run++;
      }
    }
  }
  return { busy, straight };
}

export function seenIn(pictures: readonly Pixels[]): Seen {
  let [even, pairs, clear, all, edges, busy, straight] = [0, 0, 0, 0, 0, 0, 0];
  const [kinds, shades] = [new Map<number, number>(), new Map<number, number>()];
  for (const { data, width, height } of pictures) {
    const light = new Float32Array(width * height);
    const rim: number[] = [];
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const at = y * width + x;
      const i = at * 4;
      const [r, g, b] = [data[i]!, data[i + 1]!, data[i + 2]!];
      all++;
      light[at] = 0.299 * r + 0.587 * g + 0.114 * b;
      if (data[i + 3]! < 128) clear++;
      else {
        count(kinds, ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5));
        count(shades, (((r + 1) >> 2) << 16) | (((g + 1) >> 2) << 8) | ((b + 1) >> 2));
      }
      if (x + 1 < width) {
        pairs++;
        if (Math.abs(r - data[i + 4]!) + Math.abs(g - data[i + 5]!) + Math.abs(b - data[i + 6]!) < 4) even++;
      }
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) rim.push(i);
    }
    const step = (a: number, b: number): number => { const d = light[b]! - light[a]!; return d > 5 ? 1 : d < -5 ? -1 : 0; };
    const across = straightIn(Int8Array.from({ length: width * (height - 1) }, (_, i) => step(i, i + width)), width);
    const down = straightIn(Int8Array.from({ length: height * (width - 1) }, (_, i) => { const at = (i % height) * width + Math.floor(i / height); return step(at, at + 1); }), height);
    busy += across.busy + down.busy;
    straight += across.straight + down.straight;
    const middle = [0, 1, 2].map((c) => rim.map((i) => data[i + c]!).sort((a, b) => a - b)[Math.floor(rim.length / 2)]!);
    if (rim.filter((i) => middle.every((m, c) => Math.abs(data[i + c]! - m) < 14)).length > rim.length * 0.94) edges++;
  }
  const covered = largest(kinds);
  let [sum, most] = [0, 0];
  while (most < covered.length && sum < (all - clear) * 0.96) sum += covered[most++]!;
  const share = (n: number, of: number): number => (of ? n / of : 0);
  return {
    even: share(even, pairs), busy: share(busy, all * 2), straight: share(straight, busy), painted: share(largest(shades).slice(0, 3).reduce((n, v) => n + v, 0), all),
    plainEdge: pictures.length > 0 && edges === pictures.length, clear: share(clear, all), colours: most,
  };
}

/**
 * Measured on 21 photos and clips from cameras, 6 product pictures and 9 screens. Screens: painted 0.42 to 0.52, busy from 0.18, straight from 0.25.
 * Cameras: painted up to 0.22, once 0.72 with a white wall, but then straight 0.14.
 */
const isScreen = ({ painted, busy, straight, clear }: Seen): boolean => painted > 0.35 && busy > 0.15 && straight > 0.2 && !clear;
/** One thing in front of a wall or a sheet of paper that gets darker to one side. */
const standsAlone = ({ even, busy }: Seen): boolean => even > 0.78 && busy > 0.02 && busy < 0.15;
/** Black, white, or a few words on it. */
export const isBare = ({ even, busy }: Seen): boolean => even > 0.93 && busy < 0.02;

const NAMES: [RegExp, AssetRole][] = [
  [/\b(logo|logotype|wordmark|brandmark)\b/, 'logo'],
  [/\b(screen ?(recording|capture|cast|shot|grab|flow|studio)|simulator screen|bildschirm(aufnahme|foto)|capture d ?(e|é)cran|grabaci(o|ó)n de pantalla|loom)\b/, 'screen-recording'],
  [/\b(testimonials?|customer (story|review)|review|kundenstimme)\b/, 'testimonial'],
  [/\b(b ?roll|cutaways?|establishing|drone|pexels|pixabay|stock)\b/, 'broll'],
  [/\b(talking ?heads?|a ?roll|interviews?|piece to camera|to camera|selfie|webcam|podcast)\b/, 'talking-head'],
  [/\b(cut ?out|freigestellt|no ?bg|remove ?bg|transparent)\b/, 'cutout'],
  [/\b(pack ?shots?|products?|produkt\w*|unboxing)\b/, 'product'],
  [/\b(mood ?board|references?|inspo|inspiration|competitors?|swipe)\b/, 'reference'],
];

/** Words a minute from which on somebody is speaking and not only heard in passing. Before the words are known, the share of its seconds that sound like a voice. */
const TALK = { words: 60, voiced: 0.5 };

/**
 * `words` is how many words are spoken, when that is known. `faces` is the share of the time in which a large face is seen, when
 * somebody looked for faces. Outside of ads (`ads: false`) a tower before the sky is no product. Null for what nobody could tell without watching.
 */
export function guessRole(asset: Asset, { seen, words, faces, ads = true }: { seen?: Seen | null; words?: number; faces?: number; ads?: boolean } = {}): Guess | null {
  const sound = soundRole(asset);
  if (asset.kind === 'audio') return sound ? { role: sound, why: { voiceover: 'Sounds like somebody speaking', music: 'Plays on without a pause', sfx: asset.duration < 4 || speaksIn(asset) !== false ? 'Short, or named like one' : 'Nobody speaks in it' }[sound], sure: asset.duration < 4 || Boolean(asset.hasTranscript) } : null;
  if (asset.kind !== 'video' && asset.kind !== 'image') return null;
  const name = asset.name.toLowerCase().replace(/\.\w+$/, '').replace(/[_.\-()]+/g, ' ');
  const named = NAMES.find(([like]) => like.test(name));
  if (named) return { role: named[1], why: 'Its name says so', sure: true };
  const spoken = asset.duration ? ((words ?? 0) / asset.duration) * 60 : 0;
  const screen = seen && isScreen(seen);

  if (asset.kind === 'image') {
    if (asset.hasAlpha && seen && seen.clear > 0.05) return seen.colours <= 6 ? { role: 'logo', why: 'See-through, with few colours', sure: false } : { role: 'cutout', why: 'Has no background', sure: true };
    if (screen) return { role: 'screen-recording', why: 'A few exact colours and straight lines, like a screen', sure: false };
    if (seen?.plainEdge && seen.colours <= 4 && !isBare(seen)) return { role: 'logo', why: 'Few colours on one even colour', sure: false };
    return seen && !isBare(seen) && (seen.plainEdge || (ads && standsAlone(seen))) ? { role: 'product', why: 'Stands alone in front of an even background', sure: false } : null;
  }
  if (screen) return { role: 'screen-recording', why: 'A few exact colours and straight lines, like a screen', sure: false };
  if (seen && isBare(seen) && !spoken) return null;
  const talking = words === undefined ? (asset.voiced ?? 0) > TALK.voiced : spoken > TALK.words;
  const silent = words === undefined ? speaksIn(asset) === false : spoken < 15;
  if (faces !== undefined && faces > 0.5 && (talking || (words === undefined && !silent))) return { role: 'talking-head', why: talking ? 'A face, and somebody speaks' : 'A face for most of the time', sure: talking };
  if (talking) return { role: 'talking-head', why: 'Somebody speaks nearly all the time', sure: false };
  if (!asset.hasAudio) return { role: 'broll', why: 'Has no sound', sure: false };
  return silent ? { role: 'broll', why: 'Nobody speaks', sure: false } : null;
}
