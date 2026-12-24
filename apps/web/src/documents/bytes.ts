/** The file behind a document of the library. */
import type { Asset } from '@cutroom/core';
import { ApiFailure, mediaUrl } from '../lib/api';

/** Read anew each time: a document that is only linked may have been written on since, and even a long one takes less than a second. */
export async function bytesOf(asset: Asset, signal?: AbortSignal): Promise<Uint8Array<ArrayBuffer>> {
  const address = asset.status === 'ready' ? mediaUrl(asset, 'original') : null;
  const response = address ? await fetch(address, signal ? { signal } : {}).catch((error: Error) => (error.name === 'AbortError' ? Promise.reject(error) : null)) : null;
  if (!response?.ok) throw new ApiFailure('not_found', `"${asset.name}" is not there.`, asset.error ?? 'It may have been moved or deleted. Add it again.', response?.status ?? 0);
  return new Uint8Array(await response.arrayBuffer());
}
