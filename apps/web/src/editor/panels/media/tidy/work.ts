/** Finding doubles and saying what files are for. The windows of the library and the copilot use the same. */
import { isFootage, type Asset, type AssetRole } from '@cutroom/core';
import { plural } from '../../../../lib/format';
import { getProject, run, runTogether, useProjectStore, type RunOptions } from '../../../../state/project';
import { usedKey } from '../listing';
import { groupAlike, type Group, type Relation } from './alike';
import type { Described } from './ask';
import { guessRole, isBare, seenIn } from './guess';
import { each, faceShare, lookAt, moments, stillOf } from './pictures';

const FOLDER = 'Doubles';

/** Colour tables, fonts and documents show nothing, and what did not arrive cannot be looked at. A finished video knows what it is. */
export const canTidy = (asset: Asset): boolean => asset.status === 'ready' && isFootage(asset) && asset.role !== 'export';

export const usedNow = (): Set<string> => new Set(usedKey(getProject()).split(' '));

/** Compares these files with each other. */
export async function findDoubles(files: readonly Asset[], how: { signal: AbortSignal; onDone?: (done: number) => void }): Promise<Group[]> {
  return groupAlike([...(await each(files, (asset) => lookAt(asset, how.signal), how)).values()], usedNow());
}

/** What a file is, compared with the one that stays. */
export function inWords(is: Relation, file: Asset, kept: Asset): string {
  if (is === 'copy') return 'The same file again';
  if (is === 'alike') return 'Another take or version';
  const [a, b] = [file.width * file.height, kept.width * kept.height];
  return a && a < b ? 'The same, smaller' : 'The same, saved differently';
}

/** Moves files into the folder for doubles, which is made when it is missing. The name of that folder, or null when it did not work. */
export function putAway(ids: string[]): string | null {
  let folder = Object.values(getProject().bins).find((b) => b.name === FOLDER && !b.parentId)?.id;
  const done = runTogether(`Put ${plural(ids.length, 'double')} away`, (o) => {
    folder ??= run('create_bin', { name: FOLDER }, o).output.binId;
    run('set_asset', { assetIds: ids, binId: folder }, o);
  });
  return done ? FOLDER : null;
}

export interface Row {
  role: AssetRole | null;
  why: string;
  /** False when it is only the likeliest of several. */
  sure: boolean;
  /** What Claude wrote about it. */
  said?: Described;
}

const spokenIn = (assetId: string): string[] | undefined => useProjectStore.getState().transcripts[assetId]?.words.map((w) => w.text);
/** The first words that are heard in a file, when they are known. */
export const heardIn = (assetId: string): string => spokenIn(assetId)?.slice(0, 40).join(' ') ?? '';

/** A first guess for every file, by rules. */
export async function guessAll(files: readonly Asset[], signal: AbortSignal): Promise<Record<string, Row>> {
  const guesses = await each(files, async (asset) => {
    const still = asset.kind === 'audio' ? undefined : await stillOf(asset, signal);
    let seen = still ? seenIn([still]) : null;
    // Many videos begin in the dark.
    if (!seen || isBare(seen)) {
      const later = (await moments(asset, signal)).map(([first]) => first!);
      if (later.length) seen = seenIn(later);
    }
    const words = spokenIn(asset.id)?.length;
    const faces = faceShare(asset);
    return guessRole(asset, { seen, ads: getProject().kind === 'ad', ...(words === undefined ? {} : { words }), ...(faces === undefined ? {} : { faces }) });
  }, { signal });
  return Object.fromEntries(files.map(({ id }) => [id, guesses.get(id) ?? { role: null, why: 'Nothing gives it away', sure: false }]));
}

/** With another use than before, or with something Claude wrote. */
export const tellsMore = (asset: Asset, row: Row | undefined): boolean => Boolean(row && (row.said || row.role !== (asset.role ?? null)));

/** Writes it down. A description somebody wrote stays, and so do all tags. */
export function keepRows(files: readonly Asset[], rows: Record<string, Row>, how?: RunOptions): void {
  for (const asset of files) {
    const { role, said } = rows[asset.id]!;
    run('set_asset', { assetIds: [asset.id], ...(role === (asset.role ?? null) ? {} : { role }), ...(said ? { addTags: said.tags, ...(said.description && !asset.description ? { description: said.description } : {}) } : {}) }, { ...how, strict: true });
  }
}
