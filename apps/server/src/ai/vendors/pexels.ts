import type { StockItem } from '@cutroom/core';
import { vendorUrl } from '../http';
import type { Vendor } from '../model';

interface PexelsVideo {
  id: number;
  width: number;
  height: number;
  duration: number;
  url: string;
  image: string;
  user: { name: string; url: string };
  video_files: { quality: string | null; file_type: string; width: number | null; height: number | null; link: string }[];
}
interface PexelsPhoto {
  id: number;
  width: number;
  height: number;
  url: string;
  alt: string | null;
  photographer: string;
  photographer_url: string;
  src: { original: string; medium: string };
}
interface Page {
  next_page?: string;
  videos?: PexelsVideo[];
  photos?: PexelsPhoto[];
}

const ORIENTATION = { upright: 'portrait', wide: 'landscape', square: 'square' };
const PER_PAGE = 30;

/** The smallest file that fills a full HD frame. The very large ones only make the import slower. */
export function rightSize<T extends { width: number; height: number }>(files: T[]): T | undefined {
  const sorted = files.toSorted((a, b) => a.width * a.height - b.width * b.height);
  return sorted.find((f) => Math.min(f.width, f.height) >= 1080) ?? sorted.at(-1);
}

/** Videos have no title, but their address has one: /video/woman-pouring-tea-2499611/ */
const titleOf = (url: string): string => {
  const words = /\/([^/]+?)-?\d*\/?$/.exec(new URL(url).pathname)?.[1]?.replace(/-/g, ' ').trim() ?? '';
  return words && !/^(video|photo)$/.test(words) ? words[0]!.toUpperCase() + words.slice(1) : '';
};

function video({ id, duration, url, image, user, video_files }: PexelsVideo): StockItem[] {
  // Entries for streaming are playlists, not files, and some have no size.
  const files = video_files.flatMap((f) => (f.file_type === 'video/mp4' && f.quality !== 'hls' && f.width && f.height ? [{ link: f.link, width: f.width, height: f.height }] : []));
  const best = rightSize(files);
  const small = files.toSorted((a, b) => a.width * a.height - b.width * b.height).find((f) => Math.min(f.width, f.height) >= 360);
  if (!best) return [];
  const { link: downloadUrl, width, height } = best;
  return [{ id: `pexels-video-${id}`, provider: 'pexels', kind: 'video', title: titleOf(url) || `Video by ${user.name}`, previewUrl: image, ...(small && { previewVideoUrl: small.link }), width, height, duration, author: user.name, authorUrl: user.url, pageUrl: url, downloadUrl }];
}

const photo = ({ id, width, height, url, alt, photographer, photographer_url, src }: PexelsPhoto): StockItem => ({
  id: `pexels-photo-${id}`, provider: 'pexels', kind: 'image', title: alt?.trim() || titleOf(url) || `Photo by ${photographer}`, previewUrl: src.medium, width, height, duration: 0, author: photographer, authorUrl: photographer_url, pageUrl: url, downloadUrl: src.original,
});

export const pexels: Vendor = {
  id: 'pexels',
  name: 'Pexels',
  unlocks: 'Free stock videos and photos',
  keyUrl: 'https://www.pexels.com/api/',
  keyHint: '56 letters and digits',
  dashboard: 'https://www.pexels.com/api/',
  env: ['PEXELS_API_KEY'],
  slots: 1,
  connect: (key) => ({ bases: [vendorUrl('pexels', 'https://api.pexels.com')], headers: { authorization: key } }),
  async test(http) {
    await http.get('/v1/search', { query: 'ocean', per_page: 1 });
    return 'The key works. Pexels is free, up to 200 searches an hour.';
  },
  models: [],
  async stock(http, { text, kind, shape, page }) {
    const query = { query: text, orientation: shape ? ORIENTATION[shape] : undefined, per_page: PER_PAGE, page };
    const found = await http.get<Page>(kind === 'video' ? '/v1/videos/search' : '/v1/search', query);
    return { items: kind === 'video' ? (found.videos ?? []).flatMap(video) : (found.photos ?? []).map(photo), more: Boolean(found.next_page) };
  },
};
