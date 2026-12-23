/** Which openings can be made from the files there are: nobody has to film anything, and nobody has to have lived it. */
import type { AdHook, Asset, Transcripts } from '@cutroom/core';
import { clock } from '../../../lib/format';
import type { Facts } from './facts';
import { matchFootage, picturesOf, type Library } from './match';
import { hookCondition, isFree } from './score';
import { sourceForShot } from './script';

/**
 * What an opening still needs, the least first.
 * nothing: it has its picture, a file fits its first frame, or it is words on a card.
 * frame: anybody can say the line. Only the first frame that is described is not among the files.
 * filming: the picture has to show it really happening.
 * somebody: a person has to have lived it, or it has to be true of the business.
 */
export type Need = 'nothing' | 'frame' | 'filming' | 'somebody';

/** People who talk, and what is no footage at all. */
const SPOKEN: ReadonlySet<string> = new Set(['talking-head', 'testimonial', 'export', 'reference', 'logo']);

type Opening = Pick<AdHook, 'patternId' | 'verbal' | 'onScreen' | 'visual' | 'shotId' | 'assetId'>;

export function needOf(hook: Opening, facts: Facts, library: Library, transcripts: Transcripts): Need {
  const own = library.assets[hook.assetId ?? ''];
  if (own && own.status !== 'error') return 'nothing';
  const free = isFree(hook, facts);
  if (!free && hookCondition(hook, facts)?.by !== 'shot') return 'somebody';
  // Somebody who talks about something else is no picture for this line.
  const found = matchFootage({ role: 'hook', visual: hook.visual, vo: hook.verbal, shotId: hook.shotId, seconds: 3 }, library, transcripts).filter(({ asset, said }) => said || !SPOKEN.has(asset.role ?? ''));
  if (!free) return found.some(({ asset, strong }) => asset.kind === 'video' && strong) ? 'nothing' : 'filming';
  return found.length || sourceForShot(hook.shotId) === 'text' ? 'nothing' : 'frame';
}

/** What the need for a camera or for somebody's story takes off its score when hooks are suggested for a test. */
export const EFFORT: Record<Need, number> = { nothing: 0, frame: 5, filming: 18, somebody: 28 };

/** What can run under any line: films in which nobody speaks, then the pictures of the product, cut-outs last. */
export function undersOf(library: Library, transcripts: Transcripts): Asset[] {
  const films = Object.values(library.assets).filter((a) => a.kind === 'video' && a.status !== 'error' && !SPOKEN.has(a.role ?? '') && !a.filmedFor && a.ai?.capability !== 'avatar' && (transcripts[a.id]?.words.length ?? 0) < 8);
  return [...films, ...picturesOf(library).sort((a, b) => Number(a.hasAlpha) - Number(b.hasAlpha))];
}

export interface Frame {
  hookId: string;
  assetId: string;
  sourceIn: number;
  visual: string;
  shotId: string | null;
}

/** A first frame out of the files for each of these, as different ones as there are: openings that look alike test nothing but the words. Whoever asks for something that one file shows gets that file. */
export function framesFrom(hooks: readonly AdHook[], all: readonly AdHook[], library: Library, transcripts: Transcripts): Frame[] {
  const unders = undersOf(library, transcripts);
  if (!unders.length) return [];
  const used = new Map(unders.map((a) => [a.id, all.filter((h) => h.assetId === a.id && !hooks.includes(h)).length]));
  const open = new Map(hooks.map((hook) => [hook.id, new Map(matchFootage({ role: 'hook', visual: hook.visual, vo: hook.verbal, shotId: hook.shotId, seconds: 3 }, library, transcripts).map((m) => [m.asset.id, m.score]))]));
  const frames = new Map<string, Frame>();
  while (open.size) {
    const least = Math.min(...used.values());
    const spare = unders.filter((a) => used.get(a.id) === least);
    const pairs = [...open].flatMap(([hookId, likes]) => spare.map((asset) => ({ hookId, asset, likes: likes.get(asset.id) ?? 0 })));
    const { hookId, asset } = pairs.reduce((best, pair) => (pair.likes > best.likes ? pair : best));
    open.delete(hookId);
    used.set(asset.id, least + 1);
    // The same film once more begins at another moment, as long as three seconds are left of it.
    const sourceIn = asset.kind === 'image' ? 0 : Math.floor(Math.max(0, Math.min(least * 4, asset.duration - 3)));
    frames.set(hookId, {
      hookId, assetId: asset.id, sourceIn, shotId: asset.kind === 'image' ? 'product-hero' : null,
      visual: asset.kind === 'image' ? `"${asset.name}", filling the frame.` : sourceIn ? `"${asset.name}" from ${clock(sourceIn)} on.` : `The start of "${asset.name}".`,
    });
  }
  return hooks.map((h) => frames.get(h.id)!);
}
