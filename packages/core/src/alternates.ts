/** Other takes of a shot: which files they are, which clips show one of them, and where a clip goes on when another one takes its place. */
import type { Capability } from './api';
import { UNSPACED } from './captions';
import type { Transcripts } from './commands/define';
import { takesOfLines } from './recorded';
import { allClips, sourceSpan } from './timeline';
import type { Asset, Clip, Sequence } from './types';

type Files = Readonly<Record<string, Asset>>;

/** Only what can be seen is put next to each other. */
export const isPictured = ({ kind }: Pick<Asset, 'kind'>): boolean => kind === 'image' || kind === 'video';

// ---------------------------------------------------------------------------------------------------------------------
// Which files are takes of the same shot

/** These show the same as before, only sharper, cut out or with other lips. */
const SAME_PICTURE = new Set<string>(['remove-background', 'upscale-image', 'upscale-video', 'remove-video-background', 'edit-video', 'lipsync'] satisfies Capability[]);
/** These begin with something that is there and change it. */
const CHANGES = new Set<string>([...SAME_PICTURE, 'edit-image' satisfies Capability]);
/** Two wishes that share this much of their words are for the same shot. */
const ALIKE = 0.6;

const sourceOf = (assets: Files, { ai }: Asset): Asset | undefined => ai?.sourceAssetIds?.flatMap((id) => assets[id] ?? []).find(isPictured);

/** The shot as it was made or filmed, before it was sharpened, cut out and so on. */
function shotOf(assets: Files, asset: Asset): Asset {
  let shot = asset;
  for (const seen = new Set<string>(); SAME_PICTURE.has(shot.ai?.capability ?? '') && !seen.has(shot.id); ) {
    seen.add(shot.id);
    shot = sourceOf(assets, shot) ?? shot;
  }
  return shot;
}

const wordsIn = (text: string): Set<string> => new Set((text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).flatMap((word) => (UNSPACED.test(word) ? [...word] : word)));

function shared(a: string, b: string): number {
  const [x, y] = [wordsIn(a), wordsIn(b)];
  const both = [...x].filter((word) => y.has(word)).length;
  return both / Math.max(1, x.size + y.size - both);
}

/** What is wanted comes first. After it stand light, style and what must not happen, which many shots have in common. */
const wish = (asset: Asset): string => asset.ai?.prompt?.trim().split(/(?<=[.!?。])\s+|\n/)[0] ?? '';
/** Several that are made at once are called "Kitchen, 1", "Kitchen, 2". */
const plainName = ({ name }: Asset): string => name.replace(/\.[^.\s]{2,5}$/, '').replace(/, \d+$/, '').toLowerCase();

function sameWish(a: Asset, b: Asset): boolean {
  if (!a.ai || !b.ai || a.kind !== b.kind || a.ai.capability !== b.ai.capability) return false;
  const from = ({ ai }: Asset): string => [...(ai!.sourceAssetIds ?? [])].sort().join(' ');
  if (from(a) !== from(b)) return false;
  return plainName(a) === plainName(b) || (wish(a) || wish(b) ? shared(wish(a), wish(b)) >= ALIKE : from(a) !== '');
}

/** 3: another take. 2: the same one, sharper or cut out. 1: what it was before it was changed, or what was made of it. 0: another shot. */
function closeness(assets: Files, a: Asset, b: Asset): number {
  const [x, y] = [shotOf(assets, a), shotOf(assets, b)];
  if (x.id === y.id) return 2;
  if ((x.filmedFor && x.filmedFor === y.filmedFor) || sameWish(x, y)) return 3;
  const madeFrom = (made: Asset, before: Asset): boolean => CHANGES.has(made.ai?.capability ?? '') && sourceOf(assets, made)?.id === before.id;
  return madeFrom(x, y) || madeFrom(y, x) ? 1 : 0;
}

/** The other takes of what a file shows: those that come closest first, and of these the newest. */
export function alternatesOf(assets: Files, asset: Asset): Asset[] {
  if (!isPictured(asset)) return [];
  return Object.values(assets)
    .filter((a) => a.id !== asset.id && isPictured(a) && a.status === 'ready')
    .map((other) => ({ other, close: closeness(assets, asset, other) }))
    .filter(({ close }) => close > 0)
    .sort((a, b) => b.close - a.close || b.other.createdAt - a.other.createdAt)
    .map(({ other }) => other);
}

// ---------------------------------------------------------------------------------------------------------------------
// Where one of them goes

/** The clips that show one of these files, from the start of the timeline on. What only stands in front of a title belongs to the clip below it. */
export function clipsShowing(seq: Sequence, assetIds: ReadonlySet<string>): Clip[] {
  return allClips(seq).flatMap(({ clip }) => (clip.kind !== 'audio' && !clip.front && clip.assetId && assetIds.has(clip.assetId) ? [clip] : [])).sort((a, b) => a.start - b.start);
}

/** Files whose lengths differ by less than this are equally long. */
const SAME_LENGTH = 0.12;
/** Enough words to find a line again. */
const LINE = 12;

/** Where the words that a clip begins with are said in another take, with as much time before them. */
function wordsAgain(clip: Clip, take: Asset, fps: number, transcripts: Transcripts): number | null {
  const end = clip.sourceIn + sourceSpan(clip, fps);
  const heard = (transcripts[clip.assetId!]?.words ?? []).filter((w) => w.start >= clip.sourceIn && w.end <= end).slice(0, LINE);
  const words = transcripts[take.id]?.words ?? [];
  if (!heard.length || !words.length) return null;
  const line = { id: 'line', text: heard.map((w) => w.text).join(' ') };
  const found = takesOfLines([line], [{ assetId: take.id, words: words.map((word, index) => ({ ...word, index })) }]).get('line')?.[0];
  const first = found && words.find((w) => w.start >= found.start);
  return first ? Math.max(0, first.start - (heard[0]!.start - clip.sourceIn)) : null;
}

/**
 * The second of another take at which a clip begins that shows `before` now. Two that are equally long show the same at the same moment, as two
 * versions of one shot do. If not, the same words count, and without any the beginning of the file.
 */
export function goesOnAt(clip: Clip, before: Asset | undefined, take: Asset, fps: number, transcripts: Transcripts = {}): number {
  if (!before || !take.duration) return 0;
  if (before.duration > 0 && Math.abs(take.duration - before.duration) < SAME_LENGTH) return clip.sourceIn;
  return clip.reversed ? 0 : (wordsAgain(clip, take, fps, transcripts) ?? 0);
}
