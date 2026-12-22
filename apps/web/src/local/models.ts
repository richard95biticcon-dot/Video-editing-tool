/** Models are downloaded the first time they are needed and then stay in this browser, so the next time works without internet. */
import { Refusal, type Tell } from './calls';

export const MODEL_CACHE = 'cutroom-models';
const MB = 1024 * 1024;

const megabytes = (bytes: number): string => (bytes < 10 * MB ? (bytes / MB).toFixed(1) : Math.round(bytes / MB).toString());

/** `what` completes "Downloading the model for …". */
export async function loadModel(url: string, what: string, tell: Tell): Promise<Uint8Array> {
  // Private windows may refuse storage. Then the model is simply downloaded each time.
  const cache = await caches.open(MODEL_CACHE).catch(() => undefined);
  const kept = await cache?.match(url);
  if (kept) return new Uint8Array(await kept.arrayBuffer());
  const unreachable = () => new Refusal(`The model for ${what} could not be downloaded from ${new URL(url).host}.`, 'Check the internet connection and try again. It is only needed once, after that this works offline.', 'offline');
  const response = await fetch(url).catch(() => undefined);
  if (!response?.ok || !response.body) throw unreachable();
  const total = Number(response.headers.get('content-length')) || 0;
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read().catch(() => {
      throw unreachable();
    });
    if (done) break;
    parts.push(value);
    size += value.length;
    tell.progress(total ? size / total : null, `Downloading the model for ${what}, once: ${megabytes(size)}${total ? ` of ${megabytes(total)}` : ''} MB`);
  }
  if (total && size < total) throw unreachable();
  const model = new Blob(parts, { type: 'application/octet-stream' });
  // A full disk is no reason to stop, the model is here already.
  await cache?.put(url, new Response(model)).catch(() => {});
  return new Uint8Array(await model.arrayBuffer());
}
