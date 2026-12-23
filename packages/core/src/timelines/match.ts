/** Finds the files of a timeline from another program in the library, by name first and then by what else is known about them. */
import { isFootage } from '../alternates';
import type { Asset } from '../types';
import { fileNameOf, type ForeignMedia } from './foreign';

export interface Match {
  assetId: string;
  /** What speaks against it, in a sentence. */
  doubt?: string;
}

/** Names are the same whatever their letters look like: a Mac takes é apart, and cameras like capitals. */
const plain = (name: string): string => name.normalize('NFC').toLowerCase().trim();
/** A name for comparing, without its ending: a proxy or a finished sound can be another kind of file. */
export const fileStem = (name: string): string => plain(name).replace(/\.[a-z0-9]{2,5}$/, '');

const lastPart = (address: string | undefined): string[] => {
  const name = fileNameOf((address ?? '').split('?')[0]!);
  try {
    return name ? [decodeURIComponent(name)] : [];
  } catch {
    return [name];
  }
};
/** What a file in the library is called now, and what it was called on the disk. */
const namesOf = ({ name, linkedPath, files }: Asset): string[] => [name, ...lastPart(linkedPath), ...lastPart(files.original)];

/** It is in the library, but there is no file that could be used. */
export const isMissing = ({ status }: Pick<Asset, 'status'>): boolean => status === 'offline' || status === 'error';
/** Something that a timeline from another program shows and that was never here. */
export const isStandIn = ({ status, sizeBytes }: Pick<Asset, 'status' | 'sizeBytes'>): boolean => status === 'offline' && !sizeBytes;

/** What there is to know about a file that is looked for. Somebody may have given it another name in the library. */
export const wantedFor = ({ id, name, kind, hasAudio, duration, fps, width, height, startsAt, linkedPath }: Asset): ForeignMedia => {
  const there = fileNameOf(linkedPath ?? '');
  return {
    key: id, name, kind: kind === 'audio' || kind === 'image' ? kind : 'video', hasVideo: kind !== 'audio', hasAudio, ...(there && there !== name ? { others: [there] } : {}), ...(linkedPath ? { path: linkedPath } : {}), ...(duration ? { duration } : {}),
    ...(fps ? { fps } : {}), ...(width && height ? { width, height } : {}), ...(startsAt === undefined ? {} : { startsAt }),
  };
};

const seconds = (value: number): string => `${Math.round(value * 10) / 10} s`;
const near = (a: number | undefined, b: number | undefined, by: number): boolean | null => (a === undefined || b === undefined ? null : Math.abs(a - b) <= by);

/** Whether a file can be what a timeline shows or lets one hear. */
export function suits(media: ForeignMedia, asset: Asset): boolean {
  if (!isFootage(asset) || asset.status === 'error') return false;
  return media.hasVideo ? asset.kind !== 'audio' : asset.kind !== 'image' && (asset.hasAudio || asset.status !== 'ready');
}

const sameLength = (media: ForeignMedia, asset: Asset): boolean | null => (asset.kind === 'image' || media.kind === 'image' || !asset.duration ? null : near(media.duration, asset.duration, 0.25));
/** Even a file that was chosen by hand can be another cut of the same thing. */
export const lengthDoubt = (media: ForeignMedia, asset: Asset): string | undefined => (sameLength(media, asset) === false ? `It is ${seconds(media.duration!)} long there and ${seconds(asset.duration)} here.` : undefined);

/** Whether a path leads to this very file, or to the copy of it that lies with the project. */
const leadsTo = (path: string, { id, linkedPath }: Asset): boolean => (linkedPath ? plain(path) === plain(linkedPath) : path.replace(/\\/g, '/').includes(`/media/${id}/`));

function compare(media: ForeignMedia, asset: Asset): { points: number; doubt?: string } {
  const [length, start] = [sameLength(media, asset), near(media.startsAt, asset.startsAt, 0.1)];
  const exact = namesOf(asset).some((name) => plain(name) === plain(media.name));
  const points = (media.path && leadsTo(media.path, asset) ? 16 : 0) + (exact ? 4 : 0) + (length ? 3 : 0) + (start ? 3 : 0)
    + (media.width === asset.width && media.height === asset.height ? 1 : 0) - (length === false ? 2 : 0) - (start === false ? 2 : 0);
  const doubt = lengthDoubt(media, asset);
  return { points, ...(doubt ? { doubt } : {}) };
}

/** The one of these files that each file of a timeline most probably is. Those that are not there are missing in the answer. */
export function matchMedia(media: readonly ForeignMedia[], list: readonly Asset[]): Map<string, Match> {
  const [byName, byBare] = [new Map<string, Asset[]>(), new Map<string, Asset[]>()];
  const put = (into: Map<string, Asset[]>, key: string, asset: Asset): void => void into.set(key, [...(into.get(key) ?? []).filter((a) => a !== asset), asset]);
  for (const asset of list) for (const name of namesOf(asset)) {
    put(byName, plain(name), asset);
    put(byBare, fileStem(name), asset);
  }
  const out = new Map<string, Match>();
  for (const file of media) {
    const names = [file.name, ...(file.others ?? [])];
    const usable = (found: readonly Asset[]) => found.filter((asset) => suits(file, asset));
    const search = (index: Map<string, Asset[]>, key: (name: string) => string): Asset[] => names.reduce<Asset[]>((found, name) => (found.length ? found : usable(index.get(key(name)) ?? [])), []);
    const exact = search(byName, plain);
    const named = exact.length ? exact : search(byBare, fileStem);
    // Another name, but the same length and the same timecode: somebody renamed it.
    const alike = named.length || !file.startsAt || !file.duration ? [] : usable(list).filter((a) => a.startsAt && near(file.startsAt, a.startsAt, 0.02) && near(file.duration, a.duration, 0.1));
    // Of files that are equally good, the one that was brought in for this timeline came last.
    const [best, second] = [...named, ...alike].map((asset) => ({ asset, ...compare(file, asset) })).sort((a, b) => b.points - a.points || b.asset.createdAt - a.asset.createdAt);
    if (!best) continue;
    const doubt = best.doubt ?? (alike.length ? `It is called "${best.asset.name}" here, but length and timecode are the same.` : second?.points === best.points ? 'Several files here have this name. This is the one that came last.' : undefined);
    out.set(file.key, { assetId: best.asset.id, ...(doubt ? { doubt } : {}) });
  }
  return out;
}

/** Which of the files in a folder are those that are looked for. The answer names them by their place in the list. */
export function pickMissing(media: readonly ForeignMedia[], files: readonly { name: string; path?: string }[]): Map<string, number> {
  const [byName, byBare] = [new Map<string, number[]>(), new Map<string, number[]>()];
  files.forEach(({ name }, i) => {
    for (const [index, key] of [[byName, plain(name)], [byBare, fileStem(name)]] as const) {
      const same = index.get(key);
      if (same) same.push(i);
      else index.set(key, [i]);
    }
  });
  /** How many folders above it are called the same. */
  const alike = (file: ForeignMedia, i: number): number => {
    const [there, here] = [(file.path ?? '').split(/[\\/]/).slice(0, -1).reverse(), (files[i]!.path ?? '').split(/[\\/]/).reverse()];
    const until = there.findIndex((part, at) => plain(part) !== plain(here[at] ?? ''));
    return until < 0 ? there.length : until;
  };
  const out = new Map<string, number>();
  for (const file of media) {
    const names = [file.name, ...(file.others ?? [])];
    const found = names.flatMap((name) => byName.get(plain(name)) ?? []);
    // With another ending it has to be the same kind of thing: a proxy for its footage, not a picture for its sound.
    const [best] = (found.length ? found : names.flatMap((name) => byBare.get(fileStem(name)) ?? []).filter((i) => !/\.(xml|edl|otio|fcpxml|txt|srt|xmp|thm|json|pdf)$/i.test(files[i]!.name))).sort((a, b) => alike(file, b) - alike(file, a));
    if (best !== undefined) out.set(file.key, best);
  }
  return out;
}
