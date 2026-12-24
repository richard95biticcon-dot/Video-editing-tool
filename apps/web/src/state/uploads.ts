/** Getting files and whole folders into the project. */
import { foreignFolder, isFootage, numbered, RAW_ENDINGS, rawTwins, TWIN_LEFT, type Asset, type AssetRole, type Feed } from '@cutroom/core';
import { create } from 'zustand';
import { openTimelines, timelineIn } from '../foreign/store';
import { api, ApiFailure, type UploadOptions } from '../lib/api';
import { DOCS } from '../lib/docs';
import { list, plural } from '../lib/format';
import { isDrawing, pictureOf } from '../lib/svg';
import { notesIn, openArrivals } from '../notes/store';
import { isPack } from '../pack/open';
import { showError, toast, useApp } from './app';
import { fetchTranscript, getProject, importAssets, oldWords, useProjectStore } from './project';

export interface Upload {
  id: number;
  name: string;
  progress: number;
  status: 'waiting' | 'sending' | 'failed';
  error?: string;
  /** Only because the server was gone. It is sent again as soon as that is back. */
  waits?: boolean;
  retry?: () => void;
  cancel: () => void;
}

export const useUploads = create<{ items: Upload[] }>(() => ({ items: [] }));
const set = useUploads.setState;
const patch = (id: number, fields: Partial<Upload>) => set((s) => ({ items: s.items.map((u) => (u.id === id ? { ...u, ...fields } : u)) }));
const drop = (id: number): void => set((s) => ({ items: s.items.filter((u) => u.id !== id) }));
/** Whoever waits for the file is told that it will not come. */
export const dismissUpload = (id: number): void => useUploads.getState().items.find((u) => u.id === id)?.cancel();

const sendAgain = (which: (upload: Upload) => boolean): void => {
  for (const upload of useUploads.getState().items) if (upload.status === 'failed' && which(upload)) upload.retry?.();
};
useApp.subscribe(({ connected }, before) => { if (connected && !before.connected) sendAgain((u) => u.waits === true); });

export interface PickedFile {
  file: File;
  /** Folder path inside a dropped folder, without the file name. */
  path?: string;
}

interface ImportOptions {
  role?: AssetRole;
  binId?: string | null;
  /** The picture that this one was cut out of here, so that it is known as a cut-out of that. */
  cutOut?: UploadOptions['cutOut'];
  /** The recording that a transcript belongs to when it comes alone and none has the name of its file. */
  wordsFor?: string | undefined;
}

/** Files every operating system scatters into folders. */
const JUNK = /^(\.|~\$|Thumbs\.db$|desktop\.ini$)/i;
const AT_ONCE = 3;
let nextId = 1;
let active = 0;
const queue: (() => Promise<void>)[] = [];

function pump(): void {
  while (active < AT_ONCE && queue.length) {
    active++;
    void queue.shift()!().finally(() => {
      active--;
      pump();
    });
  }
}

const bare = (name: string): string => name.replace(/\.[^.]+$/, '');
/** "bottle cutout" for the first try, "bottle cutout 2" for the next: side by side, files of one name cannot be told apart. */
export const cutoutName = ({ name }: Pick<Asset, 'name'>): string => numbered(`${bare(name)} cutout`, Object.values(getProject().assets).filter((a) => a.status !== 'error').map((a) => ({ name: bare(a.name) })));

const isTranscript = (name: string): boolean => /\.(srt|vtt)$/i.test(name);

/** Says to which recording a transcript went. The file itself is not in the library, so it would seem to have disappeared. `then` is what there was before. */
async function tellWords(given: { file: string; asset: Asset }[], then: Parameters<typeof oldWords>[1]): Promise<void> {
  const [first, ...more] = given;
  if (!first) return;
  const back = oldWords(given.map((g) => g.asset.id), then);
  const options = { tone: 'ok', ...(back ? { action: back, life: 12_000 } : {}) } as const;
  if (more.length) {
    toast(`${given.length} transcripts belong to their recordings now.`, options);
    return;
  }
  const { words } = await fetchTranscript(first.asset.id);
  const speakers = [...new Set(words.flatMap((w) => w.speaker ?? []))];
  toast(`"${first.file}" is the transcript of "${first.asset.name}" now.`, { ...options, detail: `${plural(words.length, 'word')}${speakers.length ? `, said by ${list(speakers)}` : ''}.` });
}

/** Endings of films, photos and timelines that browsers do not know. */
const FOOTAGE = new RegExp(`\\.(mkv|mov|mxf|avi|m2?ts|braw|r3d|insv|psd|hei[cf]|srt|vtt|cube|fcpxml|otio|edl|${RAW_ENDINGS.join('|')})$`, 'i');
/** More messages than this at once would push each other away. */
const MOST_REASONS = 3;
const someOf = (names: string[]): string => list(names.length > 5 ? [...names.slice(0, 4), `${names.length - 4} more`] : names);

/**
 * Says why files were left out, in one message for all with the same reason. A film that broke off while it was copied is not the same as the notes beside
 * it: somebody will miss it, so it comes last, where it is seen first, and in red.
 */
function tellLeftOut(files: { name: string; reason: string }[], given: File[]): void {
  const missed = new Set(given.filter(({ name, type }) => /^(video|audio|image)\//.test(type) || FOOTAGE.test(name)).map(({ name }) => name));
  const [plain, bad] = [files.filter(({ name }) => !missed.has(name)), files.filter(({ name }) => missed.has(name))];
  const tell = (left: typeof files, tone: 'info' | 'error') => {
    const byReason = new Map<string, string[]>();
    for (const { name, reason } of left) byReason.set(reason, [...(byReason.get(reason) ?? []), name]);
    const groups = [...byReason];
    const told = groups.length > MOST_REASONS ? [['', groups.slice(MOST_REASONS - 1).flatMap(([, names]) => names)] as const, ...groups.slice(0, MOST_REASONS - 1)] : groups;
    for (const [reason, names] of told) toast(names.length === 1 ? `"${names[0]!}" was left out.` : `${plural(names.length, 'file')} left out.`, { tone, detail: [names.length > 1 && `${someOf(names)}.`, reason].filter(Boolean).join(' '), life: 9000 });
  };
  tell(plain, 'info');
  tell(bad, 'error');
}

/** Takes a transcript that somebody has already, for this recording. */
export async function giveTranscript(assetId: string, file: File): Promise<void> {
  const { id } = getProject();
  const then = useProjectStore.getState();
  const { asset } = await api.giveTranscript(id, assetId, file);
  if (useProjectStore.getState().project?.id === id) await tellWords([{ file: file.name, asset }], then);
}

/** Uploads files and resolves with the new media, in the order given. Files that could not be read are reported, not thrown. */
export async function importFiles(files: PickedFile[], { wordsFor, ...options }: ImportOptions = {}): Promise<Asset[]> {
  const projectId = getProject().id;
  const then = useProjectStore.getState();
  /** Folders of other programs, each named once however many files lie in it. */
  const foreign = new Map<string, string>();
  const there = files.filter(({ file, path }) => {
    const folders = path?.split('/') ?? [];
    if (JUNK.test(file.name) || folders.some((part) => JUNK.test(part))) return false;
    const library = folders.find((part) => foreignFolder(part));
    if (library) foreign.set(library, foreignFolder(library)!);
    return !library;
  });
  const full = ({ file, path }: PickedFile): string => `${path ?? ''}/${file.name}`;
  const twins = rawTwins(there.map(full));
  const wanted = there.filter((picked) => !twins.has(full(picked)));
  const skipped = [...[...foreign].map(([name, reason]) => ({ name, reason })), ...there.filter((picked) => twins.has(full(picked))).map(({ file }) => ({ name: file.name, reason: TWIN_LEFT }))];
  const given: { file: string; asset: Asset }[] = [];
  const results = await Promise.all(
    wanted.map(({ file, path }) => new Promise<Asset[]>((resolve) => {
      const id = nextId++;
      let abort = new AbortController();
      const cancel = () => {
        abort.abort();
        drop(id);
        resolve([]);
      };
      const send = async (): Promise<void> => {
        if (abort.signal.aborted) return;
        patch(id, { status: 'sending', progress: 0 });
        try {
          if (await isPack(file)) {
            skipped.push({ name: file.name, reason: 'It is a whole project. Go to the start page and open it there.' });
            drop(id);
            resolve([]);
            return;
          }
          const timeline = await timelineIn(file, path);
          if (timeline) {
            openTimelines([timeline]);
            drop(id);
            resolve([]);
            return;
          }
          const notes = await notesIn(file);
          if (notes !== null) {
            openArrivals(notes);
            drop(id);
            resolve([]);
            return;
          }
          const words = isTranscript(file.name);
          const give = (it: File) => api.upload(projectId, it, it.name, {
            ...options, ...(path ? { path } : {}), signal: abort.signal,
            onProgress: (progress) => patch(id, { progress }),
          });
          let result = await give(file);
          const picture = !result.assets.length && isDrawing(file) && (await pictureOf(file));
          if (picture) result = await give(picture);
          if (words && wordsFor && wanted.length === 1 && !result.assets.length) result = { assets: [(await api.giveTranscript(projectId, wordsFor, file)).asset], bins: [], skipped: [] };
          if (words) given.push(...result.assets.map((asset) => ({ file: file.name, asset })));
          if (useProjectStore.getState().project?.id === projectId) importAssets(result.assets, result.bins);
          skipped.push(...result.skipped);
          drop(id);
          resolve(result.assets);
        } catch (error) {
          if ((error as Error).name === 'AbortError') return;
          const failure = error as ApiFailure;
          if (failure.code === 'unsupported') {
            // One line per folder of documents is enough; see the summary below.
            skipped.push({ name: file.name, reason: failure.message });
            drop(id);
            resolve([]);
            return;
          }
          const waits = failure.code === 'offline';
          // One message for all of them. While the server is gone, the page says so already.
          if (!waits && !useUploads.getState().items.some((u) => u.status === 'failed')) toast(`"${file.name}" could not be added.`, { tone: 'error', detail: [failure.message, failure.hint].filter(Boolean).join(' '), action: { label: 'Try again', run: () => sendAgain(() => true) } });
          patch(id, {
            status: 'failed', error: failure.message, waits,
            retry: () => {
              abort = new AbortController();
              patch(id, { status: 'waiting', error: undefined });
              queue.push(send);
              pump();
            },
          });
        }
      };
      set((s) => ({ items: [...s.items, { id, name: file.name, progress: 0, status: 'waiting', cancel }] }));
      queue.push(send);
      pump();
    })),
  );
  tellLeftOut(skipped, wanted.map(({ file }) => file));
  if (useProjectStore.getState().project?.id === projectId) void tellWords(given, then).catch(showError);
  return results.flat();
}

/** Adds a picture that was cut out of another one in this browser. Resolves when it is known where it is see-through. Null when it could not be saved, which has been said then. */
export async function addCutout(of: Asset, picture: Blob, by: { model: string; points?: string }, { name = cutoutName(of), signal, ...options }: ImportOptions & { name?: string | undefined; signal?: AbortSignal } = {}): Promise<Asset | null> {
  const [made] = await importFiles([{ file: new File([picture], `${name}.png`, { type: 'image/png' }) }], { role: 'cutout', binId: of.binId, ...options, cutOut: { of: of.id, ...by } });
  return made ? whenUsable(made.id, signal, ({ status }) => status === 'ready') : null;
}

/** The address was the feed of a podcast, and nobody has said yet which episode is wanted. */
export class PodcastFound extends Error {
  constructor(readonly feed: Feed) {
    super(`"${feed.title}" is a podcast. Use the address of one of its episodes.`);
  }
}

/** Loads one file from the web into the library. Its address is kept with it, so that a table can call for it by that. */
export async function importFromWeb({ url, name }: { url: string; name?: string }, { role, signal }: { role?: AssetRole; signal?: AbortSignal } = {}): Promise<Asset> {
  const projectId = getProject().id;
  const { assets: [asset], bins, skipped, feed } = await api.importUrl(projectId, { url, ...(name ? { name } : {}), ...(role ? { role } : {}) });
  if (useProjectStore.getState().project?.id !== projectId) throw new DOMException('The project was closed', 'AbortError');
  if (feed) throw new PodcastFound(feed);
  if (!asset) throw new ApiFailure('vendor', skipped[0]?.reason ?? 'It could not be imported.', undefined, 0);
  importAssets([{ ...asset, rights: { source: new URL(url).hostname.replace(/^www\./, ''), url, ...asset.rights } }], bins);
  return whenUsable(asset.id, signal);
}

/** Fonts, colour tables and documents have no length to wait for. */
const canStart = (asset: Asset): boolean => (isFootage(asset) ? asset.duration > 0 || (asset.kind === 'image' && asset.width > 0) : asset.status === 'ready');

/** Resolves once media can go on the timeline: its length is known. Rejects when the file turns out to be unusable. */
export function whenUsable(assetId: string, signal?: AbortSignal, ready = canStart): Promise<Asset> {
  return new Promise((resolve, reject) => {
    const check = (): boolean => {
      const asset = useProjectStore.getState().project?.assets[assetId];
      if (!asset) return false;
      if (asset.status === 'error' || asset.status === 'offline') {
        stop();
        reject(new Error(asset.error ?? `"${asset.name}" could not be read.`));
        return true;
      }
      if (!ready(asset)) return false;
      stop();
      resolve(asset);
      return true;
    };
    const unsubscribe = useProjectStore.subscribe(check);
    const stop = () => {
      unsubscribe();
      signal?.removeEventListener('abort', aborted);
    };
    const aborted = () => {
      stop();
      reject(new DOMException('Stopped waiting', 'AbortError'));
    };
    signal?.addEventListener('abort', aborted, { once: true });
    check();
  });
}

/** Reads dropped files and walks dropped folders. Must be called while the drop event is still being handled. */
export async function filesFromDrop(data: DataTransfer): Promise<PickedFile[]> {
  const entries = [...data.items].filter((i) => i.kind === 'file').map((i) => i.webkitGetAsEntry());
  if (!entries.some((entry) => entry?.isDirectory)) return [...data.files].map((file) => ({ file }));
  const out: PickedFile[] = [];
  const walk = async (entry: FileSystemEntry, path: string): Promise<void> => {
    if (entry.isFile) {
      const file = await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject));
      out.push(path ? { file, path } : { file });
      return;
    }
    const here = path ? `${path}/${entry.name}` : entry.name;
    // One file that is empty stands for all of them. Reading the library of the Photos app would take minutes, and none of it is taken.
    if (foreignFolder(entry.name)) return void out.push({ file: new File([], entry.name), path: here });
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    // readEntries hands back at most 100 at a time.
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
      if (!batch.length) return;
      for (const child of batch.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))) await walk(child, here);
    }
  };
  for (const entry of entries) if (entry) await walk(entry, '');
  return out;
}

/** Opens the system file picker. Resolves with nothing when it is closed. */
export function pickFiles(options: { folder?: boolean; multiple?: boolean; accept?: string } = {}): Promise<PickedFile[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = options.multiple ?? true;
    if (options.folder) input.webkitdirectory = true;
    if (options.accept) input.accept = options.accept;
    input.onchange = () => resolve([...(input.files ?? [])].map((file) => {
      const path = file.webkitRelativePath.split('/').slice(0, -1).join('/');
      return path ? { file, path } : { file };
    }));
    input.oncancel = () => resolve([]);
    input.click();
  });
}

export async function pickAndImport(options: ImportOptions & { folder?: boolean; multiple?: boolean; accept?: string } = {}): Promise<Asset[]> {
  const { folder, multiple, accept, ...rest } = options;
  const files = await pickFiles({ ...(folder ? { folder } : {}), ...(multiple === undefined ? {} : { multiple }), ...(accept ? { accept } : {}) });
  return files.length ? importFiles(files, rest) : [];
}

/** Timelines of other programs. */
export const TIMELINE_TYPES = '.xml,.fcpxml,.otio,.edl';
/** Transcripts with a time for every line. */
export const TRANSCRIPT_TYPES = '.srt,.vtt';
export const RECORDING_TYPES = `video/*,audio/*,.mkv,.mov,.mxf,.avi,.webm,${TRANSCRIPT_TYPES}`;
/** Not every system knows the files of cameras as pictures. */
export const PICTURE_TYPES = ['image/*', ...RAW_ENDINGS.map((ending) => `.${ending}`)].join();
export const MEDIA_TYPES = `${RECORDING_TYPES},${PICTURE_TYPES},.cube,.ttf,.otf,.woff2,${DOCS},${TIMELINE_TYPES}`;

export function reportImport(error: unknown): void {
  showError(error, 'The import did not finish.');
}
