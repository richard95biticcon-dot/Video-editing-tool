/** Looks for the files that a timeline needs: where another program had them, and in a folder that somebody names or chooses. */
import { online } from '../lib/place';
import { isFootage, isMissing, isStandIn, pickMissing, suits, wantedFor, type Asset, type ForeignMedia, type ImportResult } from '@cutroom/core';
import { useEffect, useRef, useState } from 'react';
import { api, ApiFailure } from '../lib/api';
import { showError } from '../state/app';
import { getProject, importAssets, mergeAsset, run, useProjectStore, type RunOptions } from '../state/project';
import { importFiles, whenUsable, type PickedFile } from '../state/uploads';

const AT_ONCE = 4;
/** What the server takes in one question. */
const MOST_PATHS = 10_000;
const MOST_NAMES = 20_000;

const folderOf = (path: string): string => path.replace(/[\\/][^\\/]*$/, '');
const reasonOf = (error: unknown): string => {
  const { message = 'It could not be read.', hint } = error as Partial<ApiFailure>;
  return [message, hint].filter(Boolean).join(' ');
};

/** Paths of files that are where another program had them, by what they are called there. */
export async function whereTheyWere(media: readonly ForeignMedia[]): Promise<Record<string, string>> {
  const withPath = media.filter((m) => m.path).slice(0, MOST_PATHS);
  if (!withPath.length || online) return {};
  const { files } = await api.lookFor(getProject().id, { paths: withPath.map((m) => m.path!) });
  const there = new Set(files.map((f) => f.path));
  return Object.fromEntries(withPath.flatMap(({ key, path }) => (there.has(path!) ? [[key, path!]] : [])));
}

/** The same for a folder on this computer, with everything that lies in it. */
export async function inFolder(media: readonly ForeignMedia[], folder: string): Promise<{ there: Record<string, string>; cutShort: boolean }> {
  const names = [...new Set(media.flatMap((m) => [m.name, ...(m.others ?? [])]))].slice(0, MOST_NAMES);
  const { files, cutShort = false } = await api.lookFor(getProject().id, { folder, names });
  const found = pickMissing(media, files.map(({ name, path }) => ({ name, path: folderOf(path) })));
  return { there: Object.fromEntries([...found].map(([key, i]) => [key, files[i]!.path])), cutShort };
}

export interface Brought {
  /** Files in the library, by what they were looked for as. */
  here: Record<string, string>;
  /** Why the others did not make it. */
  failed: Record<string, string>;
}

/** Links files of this computer into a folder of the library, and waits until it is known how long they are. */
export async function linkFiles(there: Readonly<Record<string, string>>, into?: string, onDone: (done: number, all: number) => void = () => {}): Promise<Brought> {
  const projectId = getProject().id;
  const [ids, reasons] = [new Map<string, string>(), new Map<string, string>()];
  const places = [...new Set(Object.values(there))];
  const known = (path: string): string | undefined => Object.values(getProject().assets).find((a) => a.linkedPath === path && !isMissing(a))?.id;
  const link = async (path: string): Promise<void> => {
    const { assets, bins, skipped }: ImportResult = await api.linkPath(projectId, path, into);
    if (useProjectStore.getState().project?.id !== projectId) throw new DOMException('The project was closed', 'AbortError');
    importAssets(assets, bins);
    // One that is in the project already is not linked a second time.
    const id = assets[0]?.id ?? known(path);
    if (!id) throw new ApiFailure('unsupported', skipped[0]?.reason ?? 'It could not be read.', undefined, 415);
    ids.set(path, (await whenUsable(id)).id);
  };
  let [next, done] = [0, 0];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let path = places[next++]; path !== undefined; path = places[next++]) {
      await link(path).catch((error) => {
        if ((error as Error).name === 'AbortError') throw error;
        reasons.set(path!, reasonOf(error));
      });
      onDone(++done, places.length);
    }
  }));
  const by = (values: ReadonlyMap<string, string>) => Object.fromEntries(Object.entries(there).flatMap(([key, path]) => (values.has(path) ? [[key, values.get(path)!]] : [])));
  return { here: by(ids), failed: by(reasons) };
}

/** Copies those files of a chosen folder that are looked for into the library. */
async function copyFrom(media: readonly ForeignMedia[], files: readonly PickedFile[], into?: string, onDone: (done: number, all: number) => void = () => {}): Promise<Brought> {
  const found = [...pickMissing(media, files.map(({ file, path }) => ({ name: file.name, path: path ?? '' })))];
  const out: Brought = { here: {}, failed: {} };
  let done = 0;
  await Promise.all(found.map(async ([key, i]) => {
    // Whatever goes wrong on the way is told where the files are being added.
    const [asset] = await importFiles([{ file: files[i]!.file, ...(into ? { path: into } : {}) }]);
    if (asset) await whenUsable(asset.id).then(({ id }) => { out.here[key] = id; }, (error) => { out.failed[key] = reasonOf(error); });
    onDone(++done, found.length);
  }));
  return out;
}

/** What of the library can take the place of a missing file: it is known what is in it. */
export const usable = (assets = getProject().assets): Asset[] => Object.values(assets).filter((a) => !isMissing(a) && (a.duration > 0 || a.width > 0 || !isFootage(a)));

/** Files by what they are looked for as: paths on this computer, ids in the library, or reasons. */
type Places = Readonly<Record<string, string>>;

/**
 * Puts files in the place of missing ones, which are named by their ids: files of the library (`here`), and files on this computer (`there`).
 * One that was a link before only has to know where the file lies now, and keeps everything that was found out about it.
 */
export async function putInPlace({ here, there }: { here: Places; there: Places }, options: RunOptions = {}, onDone?: (done: number, all: number) => void): Promise<{ done: string[]; failed: Record<string, string>; edited: boolean }> {
  const { id: projectId, assets } = getProject();
  const [moved, others] = [{} as Record<string, string>, {} as Record<string, string>];
  for (const [id, path] of Object.entries(there)) (assets[id]?.linkedPath && !isStandIn(assets[id]) ? moved : others)[id] = path;
  const done: string[] = [];
  const failed: Record<string, string> = {};
  for (const [id, path] of Object.entries(moved)) {
    try {
      const { asset } = await api.relinkAsset(projectId, id, path);
      if (useProjectStore.getState().project?.id !== projectId) throw new DOMException('The project was closed', 'AbortError');
      mergeAsset(asset);
      done.push(id);
    } catch (error) {
      if ((error as Error).name === 'AbortError') throw error;
      failed[id] = reasonOf(error);
    }
  }
  const brought = await linkFiles(others, undefined, onDone);
  Object.assign(failed, brought.failed);
  const files = Object.entries({ ...here, ...brought.here }).flatMap(([missing, assetId]) => {
    const [lost, fresh] = [getProject().assets[missing], getProject().assets[assetId]];
    if (!lost || !fresh) return [];
    const fits = isFootage(lost) ? suits(wantedFor(lost), fresh) : fresh.kind === lost.kind;
    if (!fits) failed[missing] = `"${fresh.name}" is ${lost.hasVideo || lost.kind === 'image' ? 'no picture' : 'without sound'}, so it cannot be it.`;
    return fits ? [{ missing, assetId }] : [];
  });
  const edited = files.length > 0 && run('replace_missing', { files }, options) !== null;
  if (edited) done.push(...files.map((f) => f.missing));
  return { done, failed, edited };
}

export interface Finding {
  /** Files that are on this computer, by what they are looked for as. Nothing is done with them yet. */
  there: Places;
  /** Files that came into the library from here. */
  here: Places;
  failed: Places;
  /** What is going on, in words. */
  busy: string | null;
  /** What the last search came to. */
  said: string | null;
  lookIn: (wanted: readonly ForeignMedia[], folder: string) => void;
  /** Copies what is wanted from these files, such as those of a folder that was chosen or dropped. */
  takeFrom: (wanted: readonly ForeignMedia[], files: PickedFile[]) => void;
  /** Does something with files that takes a while, and shows how far it is. */
  work: <T>(what: string, job: (onDone: (done: number, all: number) => void) => Promise<T>) => Promise<T | undefined>;
  take: (brought: Partial<Brought>) => void;
}

/** `all`: every file that is needed, which are looked for where they were. `into`: the folder of the library for those that come in. */
export function useFinding(all: readonly ForeignMedia[], into?: string): Finding {
  const [there, setThere] = useState<Places>({});
  const [{ here, failed }, setBrought] = useState<Brought>({ here: {}, failed: {} });
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  useEffect(() => {
    // Without an answer the files can still be shown by hand.
    whereTheyWere(all).then((found) => alive.current && setThere((now) => ({ ...found, ...now })), () => {});
  }, [all]);

  const work: Finding['work'] = async (what, job) => {
    setBusy(what);
    setSaid(null);
    try {
      return await job((done, of) => alive.current && setBusy(`${what}, ${done} of ${of}`));
    } catch (error) {
      if ((error as Error).name === 'AbortError') return undefined;
      if (error instanceof ApiFailure && alive.current) setSaid(reasonOf(error));
      else showError(error);
      return undefined;
    } finally {
      if (alive.current) setBusy(null);
    }
  };
  const take: Finding['take'] = (brought) => {
    if (alive.current) setBrought((now) => ({ here: { ...now.here, ...brought.here }, failed: { ...now.failed, ...brought.failed } }));
  };
  return {
    there, here, failed, busy, said, work, take,
    lookIn: (wanted, folder) => void work('Looking through the folder', async () => {
      const found = await inFolder(wanted, folder);
      setThere((now) => ({ ...now, ...found.there }));
      // Another file of that name gets a chance of its own.
      setBrought((now) => ({ ...now, failed: Object.fromEntries(Object.entries(now.failed).filter(([key]) => !found.there[key])) }));
      setSaid(foundIn(Object.keys(found.there).length, wanted.length, found.cutShort) || null);
    }),
    takeFrom: (wanted, files) => {
      if (files.length) void work('Adding the files', async (onDone) => {
        const brought = await copyFrom(wanted, files, into, onDone);
        take(brought);
        setSaid(foundIn(Object.keys(brought.here).length + Object.keys(brought.failed).length, wanted.length) || null);
      });
    },
  };
}

/** What a search came to. Nothing when everything was found, because the list says that already. */
export function foundIn(found: number, wanted: number, cutShort = false): string {
  const some = found === wanted ? '' : found ? `${found} of ${wanted} are in there. Show the folder of the others next.` : `${wanted === 1 ? 'The file is not' : 'None of the files is'} in there, going by the name.`;
  const part = cutShort && found < wanted ? 'There is so much in this folder that only a part of it was looked through. Name the folder inside it that they are in.' : '';
  return [some, part].filter(Boolean).join(' ');
}
