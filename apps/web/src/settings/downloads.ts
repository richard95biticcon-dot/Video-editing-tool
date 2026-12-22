/** The models that run in the browser are kept in its Cache Storage, under this one name. */
const CACHE = 'cutroom-models';

export interface Downloaded {
  files: number;
  bytes: number;
}

export async function downloadedModels(): Promise<Downloaded> {
  // Opening a cache creates it, so look first.
  if (!('caches' in window) || !(await caches.has(CACHE))) return { files: 0, bytes: 0 };
  const files = await (await caches.open(CACHE)).matchAll();
  return { files: files.length, bytes: files.reduce((sum, f) => sum + Number(f.headers.get('content-length') ?? 0), 0) };
}

export const forgetModels = (): Promise<boolean> => caches.delete(CACHE);
