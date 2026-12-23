/** Documents in the library: which one is open in the window, and what is written in them. */
import { endingOf, type Asset } from '@cutroom/core';
import { create } from 'zustand';
import { attach } from '../ai/chat/text';
import { ApiFailure, mediaUrl } from '../lib/api';
import { picturesIn, readDoc, type Written } from '../lib/docs';
import { plural } from '../lib/format';
import { toast } from '../state/app';
import { perProject } from '../state/perProject';
import { importFiles } from '../state/uploads';
import { askCopilot, showInLibrary } from '../state/view';

export const useOpenDocument = create<{ assetId: string | null }>(() => ({ assetId: null }));
perProject(useOpenDocument);
export const openDocument = (assetId: string | null): void => useOpenDocument.setState({ assetId });

/** Read anew each time: a document that is only linked may have been written on since, and even a long one takes less than a second. */
export async function bytesOf(asset: Asset, signal?: AbortSignal): Promise<Uint8Array<ArrayBuffer>> {
  const address = asset.status === 'ready' ? mediaUrl(asset, 'original') : null;
  const response = address ? await fetch(address, signal ? { signal } : {}).catch((error: Error) => (error.name === 'AbortError' ? Promise.reject(error) : null)) : null;
  if (!response?.ok) throw new ApiFailure('not_found', `"${asset.name}" is not there.`, asset.error ?? 'It may have been moved or deleted. Add it again.', response?.status ?? 0);
  return new Uint8Array(await response.arrayBuffer());
}

export const wordsOf = async (asset: Asset, signal?: AbortSignal): Promise<Written> => readDoc(await bytesOf(asset, signal), asset.name, endingOf(asset));

export const picturesOf = async (asset: Asset, signal?: AbortSignal): Promise<File[]> => picturesIn(await bytesOf(asset, signal), asset.name);

/** Puts pictures out of a document into the library, in a folder with its name. */
export async function takeOut({ name }: Asset, pictures: File[]): Promise<void> {
  const folder = name.replace(/\.\w{2,8}$/, '').replaceAll('/', ' ');
  const made = await importFiles(pictures.map((file) => ({ file, path: folder })));
  if (made.length) toast(`${plural(made.length, 'picture')} in your library.`, { tone: 'ok', detail: `They are in the folder "${folder}".`, action: { label: 'Show them', run: () => showInLibrary(made[0]!.id) } });
}

/** Puts it into the message that is being written to the copilot. */
export function giveToCopilot(assetIds: string[]): void {
  attach(assetIds);
  askCopilot('');
}
