/**
 * Makes the open timeline like a film that somebody likes: measures how that one is made and does one thing after the other the same way. Free, and
 * without any model. Buttons and the copilot both use this.
 */
import { captionsFor, captionsIn, type AnalysisKind, type Asset, type CaptionStyle, type Lettering } from '@cutroom/core';
import { measureColors } from '@cutroom/engine';
import { create } from 'zustand';
import { ApiFailure } from '../lib/api';
import { plural } from '../lib/format';
import { lettering, once } from '../local/run';
import { perProject } from '../state/perProject';
import { getProject, getSequence, run, type RunOptions } from '../state/project';
import { runTask, type Work } from '../state/tasks';
import { whenUsable } from '../state/uploads';
import { captionTimeline, ensureBeats, measure } from './actions';
import { match } from './colors';
import { pixelsOf } from './frames';
import { BEATS, compared, heardAndCut, manyAlike, ownManner, sizeLike, type Compared, type Manner, type Own, type Trait } from './manner';
import type { MakeOptions } from './generate';
import { colorsIn } from './numbers';

type Seen = Pick<Manner, 'captions' | 'colours'>;

/** Moments of a film that are looked at, how many at a time, and the short side of their pictures: enough for the smallest captions people still read. */
const [LOOKS, AT_ONCE, SIDE] = [30, 5, 540];

interface Liked {
  /** What was seen in films, by file. */
  seen: Record<string, Seen>;
  /** The film that a timeline should be like. */
  chosen: Record<string, string>;
  measuring: string | null;
  doing: Trait | 'all' | null;
}

export const useLiked = create<Liked>(() => ({ seen: {}, chosen: {}, measuring: null, doing: null }));
perProject(useLiked);

/** Takes letters out of a picture, or white captions would count as light. */
function wipe({ width, height, data }: ImageData, letters: readonly Lettering[]): void {
  for (const { x, y, width: w, height: h, letter } of letters) {
    const [left, right] = [Math.max(0, Math.floor(x - w / 2 - letter / 2)), Math.min(width, Math.ceil(x + w / 2 + letter / 2))];
    const [top, bottom] = [Math.max(0, Math.floor(y - h / 2 - letter / 2)), Math.min(height, Math.ceil(y + h / 2 + letter / 2))];
    for (let row = top; row < bottom; row++) for (let i = left; i < right; i++) data[(row * width + i) * 4 + 3] = 0;
  }
}

async function lookThrough(asset: Asset, { signal, progress }: Work): Promise<Seen> {
  const [across, down] = [asset.width || 1280, asset.height || 720];
  const width = Math.round(across * Math.min(1, SIDE / Math.min(across, down)));
  const times = Array.from({ length: LOOKS }, (_, i) => (asset.duration * (i + 0.5)) / LOOKS);
  return once(lettering(), { signal, progress }, async ({ call }) => {
    const found: Lettering[][] = [];
    const colours: number[] = [];
    let size = { width: across, height: down };
    for (let i = 0; i < LOOKS; i += AT_ONCE) {
      progress(i / LOOKS, 'Looking at its captions and colours');
      const pictures = await pixelsOf(asset, times.slice(i, i + AT_ONCE), { width, signal });
      const letters = await call('find', [pictures]);
      pictures.forEach((picture, k) => wipe(picture, letters[k]!));
      found.push(...letters);
      colours.push(...colorsIn(pictures));
      size = pictures[0]!;
    }
    return { captions: captionsIn(found, size), colours: colours.length ? measureColors(Float32Array.from(colours)) : null };
  });
}

/** Marks a video that only serves as an example, or its pictures would soon be proposed as footage. One that is used somewhere stays what it is. */
export function asReference(assetId: string, how?: RunOptions): void {
  const { assets, sequences, ad } = getProject();
  const used = Object.values(sequences).some((s) => s.tracks.some((t) => t.clips.some((c) => c.assetId === assetId))) || [...ad.hooks, ...ad.scripts.flatMap((s) => s.beats)].some((idea) => idea.assetId === assetId);
  if (assets[assetId] && !assets[assetId].role && !used) run('set_asset', { assetIds: [assetId], role: 'reference' }, how);
}

const unheard = ({ hasAudio, scenes, beats, loudness }: Asset): AnalysisKind[] => [...(scenes ? [] : ['scenes' as const]), ...(hasAudio && !beats ? ['beats' as const] : []), ...(hasAudio && loudness === undefined ? ['loudness' as const] : [])];

/** What is known of a film already. Null as long as anything has to be measured. */
export const known = (asset: Asset | undefined, seen: Seen | undefined): Manner | null => (asset && seen && !unheard(asset).length ? { ...heardAndCut(asset), ...seen } : null);

/** A video to take as an example. One that was brought in a moment ago is waited for. */
export async function exampleOf(assetId: string, signal?: AbortSignal): Promise<Asset> {
  if (getProject().assets[assetId]?.kind !== 'video') throw new ApiFailure('kind', 'Only a video can be measured like this.', 'Choose a video from your library.', 422);
  return whenUsable(assetId, signal, ({ status }) => status === 'ready');
}

/** How a film from the library is made. The server listens to it and finds its cuts, once for each file. */
export async function study(assetId: string, signal?: AbortSignal): Promise<Manner> {
  const asset = await exampleOf(assetId, signal);
  const missing = unheard(asset);
  const seen = useLiked.getState().seen[assetId];
  const [heard, looked] = await Promise.all([
    missing.length ? measure(assetId, missing, signal) : asset,
    seen ?? runTask({ title: `Measuring ${asset.name}`, kind: 'analyze', assetId, ...(signal ? { signal } : {}) }, (work) => lookThrough(asset, work)).done,
  ]);
  if (getProject().assets[assetId]) useLiked.setState((s) => ({ seen: { ...s.seen, [assetId]: looked } }));
  return { ...heardAndCut(heard), ...looked };
}

/** Height of a capital letter at size 1, once its font is there. */
export async function capitalOf({ font, weight, italic }: Pick<CaptionStyle, 'font' | 'weight' | 'italic'>): Promise<number> {
  const letters = `${italic ? 'italic ' : ''}${weight} 200px "${font}"`;
  // A font that does not load is drawn with another one here and in the film.
  await document.fonts.load(letters).catch(() => []);
  const ctx = new OffscreenCanvas(1, 1).getContext('2d')!;
  ctx.font = letters;
  return ctx.measureText('H').actualBoundingBoxAscent / 200;
}

const ownNow = (): Own => ownManner(getProject(), getSequence());
/** How captions look here, or would look. */
export function captionLetters({ captions }: Own): CaptionStyle {
  const { brand } = getProject();
  return captions ?? captionsFor(brand, brand);
}

/** A film beside the open timeline as it is now. */
export async function beside(film: Manner): Promise<Compared[]> {
  const own = ownNow();
  return compared(film, own, await capitalOf(captionLetters(own)));
}

type Extra = MakeOptions & { run?: RunOptions };

const within = (v: number, least: number, most: number): number => Math.min(most, Math.max(least, v));

/** Each of them says what became of it. Null when an edit was refused, or when somebody said no to a price. */
const WAYS: Record<Trait, (film: Manner, extra: Extra) => Promise<string | null>> = {
  async pace({ pace, rhythm }, { run: how, signal }) {
    if (rhythm?.every) await ensureBeats(signal);
    const done = run('quicken_shots', { perMinute: within(Math.round(pace.perMinute * 10) / 10, 2, 120), onBeat: !!rhythm?.every }, how);
    return done && `${plural(done.output.cuts, 'more cut')}. It is ${Math.round(done.output.perMinute)} shots a minute now.`;
  },
  async beat({ rhythm }, { run: how, signal }) {
    await ensureBeats(signal);
    const every = rhythm!.every!;
    const done = run('snap_cuts_to_beat', { trackId: ownNow().beatTrack!, every }, how);
    return done && (done.output.moved ? `${plural(done.output.moved, 'cut')} moved to ${BEATS[every]}.` : 'No cut could move: the nearest beat is too far away, or there is no more footage beside the cut.');
  },
  async captions({ captions }, extra) {
    const { y, words, lines } = captions!;
    const maxWords = within(words, 1, 12);
    const { captions: written, speech } = ownNow();
    if (!written && !(await captionTimeline({ maxWords }, extra))) return null;
    const size = within(sizeLike(captions!, await capitalOf(captionLetters(ownNow()))), 12, 300);
    if (!run('set_caption_style', { style: { size, y: Math.round(y * 100) / 100, maxLines: within(lines, 1, 4) } }, extra.run)) return null;
    // Lines break where the letters have no more room, so they are written once more in their new size.
    if (speech && (!written || !manyAlike(written.maxWords, words)) && !(await captionTimeline({ maxWords }, extra))) return null;
    return `Captions stand in the same place now, as large as in that video${speech ? `, with ${words < 2 ? 'one word' : `up to ${words} words`} at once` : ''}.`;
  },
  async colours({ colours }, extra) {
    const done = await match(ownNow().footage, { colours: colours! }, extra);
    const changed = done?.filter((d) => d.words).length;
    return done && (changed ? `${plural(changed, 'clip')} matched to its colours. The colour settings of each clip show how.` : 'The footage has these colours already.');
  },
  async loudness({ loudness }, { run: how }) {
    const target = within(Math.round(loudness! * 2) / 2, -30, -6);
    return run('set_sequence', { loudness: target }, how) && `The finished file comes out at ${target} LUFS.`;
  },
};

export interface Told {
  trait: Trait;
  words: string;
}

/** Does these the same way, one after the other, as one step to undo. What is alike already or cannot be done is left out. */
export async function doLike(film: Manner, wanted: readonly Trait[], { run: how = { group: `like ${Date.now()}`, groupTitle: 'Do it like that video' }, ...options }: Extra = {}): Promise<Told[]> {
  const place = (): string => `${getProject().id} ${getSequence().id}`;
  const here = place();
  const told: Told[] = [];
  for (const trait of wanted) {
    // Each of them changes what the next one finds.
    const { alike, why } = (await beside(film)).find((r) => r.trait === trait)!;
    options.signal?.throwIfAborted();
    if (place() !== here) throw new ApiFailure('elsewhere', 'Another timeline was opened, so the rest was not done.', 'Go back to the first one and start it again.', 409);
    const words = alike || why ? null : await WAYS[trait](film, { run: how, ...options });
    if (words) told.push({ trait, words });
  }
  return told;
}
