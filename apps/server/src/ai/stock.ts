/** Free footage and photos from Pexels and Pixabay: searching, and bringing one into a project with its credit and its terms. */
import type { ImportResult, MediaRights, StockItem } from '@cutroom/core';
import { z } from 'zod';
import { ServerError, type Media } from '../contracts';
import { Cache } from './cache';
import { VENDORS } from './catalog';
import type { Connections } from './connections';
import { standInHosts } from './http';
import type { StockPage, StockSearch } from './model';

export const SearchQuery = z.object({
  q: z.string().trim().max(300).default(''),
  kind: z.enum(['video', 'image']).default('video'),
  aspect: z.string().max(20).optional(),
  page: z.coerce.number().int().min(1).max(100).default(1),
});

const link = z.url({ protocol: /^https?$/ }).max(4000);
const Item = z.object({
  id: z.string().max(200),
  provider: z.enum(['pexels', 'pixabay']),
  kind: z.enum(['video', 'image']),
  title: z.string().max(1000),
  previewUrl: z.string().max(4000),
  previewVideoUrl: z.string().max(4000).optional(),
  width: z.number(),
  height: z.number(),
  duration: z.number(),
  author: z.string().max(300),
  authorUrl: z.string().max(4000),
  pageUrl: link,
  downloadUrl: link,
}) satisfies z.ZodType<StockItem>;
export const ImportBody = z.object({ item: Item });

/** Pixabay asks everybody to keep results for a day. Pexels allows 200 searches an hour, so its results are kept too. */
const KEEP_MS = 24 * 3_600_000;

interface Library {
  name: string;
  host: RegExp;
  license: string;
}
const LIBRARIES: Record<z.infer<typeof Item>['provider'], Library> = {
  pexels: { name: 'Pexels', host: /(^|\.)pexels\.com$/, license: 'Pexels License' },
  pixabay: { name: 'Pixabay', host: /(^|\.)pixabay\.com$/, license: 'Pixabay Content License' },
};
const MAX_NAME = 80;
const LIMITS = 'People, brands and places shown must not seem to recommend the product. Nobody has checked whether they agreed to be in an ad';

function shapeOf(aspect: string | undefined): StockSearch['shape'] {
  const [w, h] = (aspect ?? '').split(':').map(Number);
  if (!w || !h) return null;
  return w / h < 0.9 ? 'upright' : w / h > 1.1 ? 'wide' : 'square';
}

/** Takes turns, so that the second library is not hidden behind the first. */
const interleave = <T>(lists: T[][]): T[] => Array.from({ length: Math.max(0, ...lists.map((l) => l.length)) }, (_, i) => lists.flatMap((l) => (i < l.length ? [l[i]!] : []))).flat();

export class Stock {
  private readonly searches = new Cache<StockPage>(KEEP_MS);

  constructor(
    private readonly connections: Connections,
    private readonly media: Media,
  ) {}

  async search({ q, kind, aspect, page }: z.infer<typeof SearchQuery>): Promise<StockPage & { page: number }> {
    const libraries = VENDORS.filter((v) => v.stock && this.connections.has(v.id));
    if (!libraries.length) throw new ServerError('no_key', 'No stock library is connected.', 'Add a key for Pexels or Pixabay in Settings. Both are free.', 401);
    if (!q) return { items: [], page, more: false };
    const search: StockSearch = { text: q, kind, shape: shapeOf(aspect), page };
    const found = await Promise.allSettled(libraries.map((v) => this.searches.get(JSON.stringify([v.id, search]), () => v.stock!(this.connections.open(v), search))));
    const pages = found.flatMap((f) => (f.status === 'fulfilled' ? [f.value] : []));
    if (!pages.length) throw (found[0] as PromiseRejectedResult).reason;
    return { items: interleave(pages.map((p) => p.items)), page, more: pages.some((p) => p.more) };
  }

  /** The entry is there at once; its file follows, and if it cannot be fetched the entry says why. */
  async bringIn(projectId: string, { id, provider, kind, title, author, pageUrl, downloadUrl }: z.infer<typeof Item>): Promise<ImportResult> {
    const library = LIBRARIES[provider];
    const { host, hostname, protocol } = new URL(downloadUrl);
    // The item comes back from the browser, so the address is checked again.
    if (!(protocol === 'https:' && library.host.test(hostname)) && !standInHosts().includes(host)) throw new ServerError('invalid', `That file is not from ${library.name}.`, 'Search again and pick it from the results.', 422);
    const credit = `${kind === 'video' ? 'Video' : 'Photo'} by ${author} on ${library.name}`;
    const rights: MediaRights = { source: library.name, author, url: pageUrl, license: library.license, limits: LIMITS };
    const asset = await this.media.reserve(projectId, { kind, role: 'broll', name: title.slice(0, MAX_NAME) || id, description: title && title !== credit ? `${title}. ${credit}.` : `${credit}.`, rights });
    void this.media.fulfil(projectId, asset.id, { url: downloadUrl }).catch(() => {}); // The entry shows the reason.
    return { assets: [asset], bins: [], skipped: [] };
  }
}
