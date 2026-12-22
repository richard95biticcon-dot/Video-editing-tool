import type { StockItem } from '@cutroom/core';
import { vendorUrl } from '../http';
import type { StockSearch, Vendor } from '../model';
import { rightSize } from './pexels';

interface Hit {
  id: number;
  tags: string;
  user: string;
  user_id?: number;
  pageURL: string;
}
interface VideoFile {
  url: string;
  width: number;
  height: number;
  thumbnail?: string;
}
interface PixabayVideo extends Hit {
  duration: number;
  videos: Partial<Record<'large' | 'medium' | 'small' | 'tiny', VideoFile>>;
}
interface PixabayPhoto extends Hit {
  imageWidth: number;
  imageHeight: number;
  webformatURL: string;
  largeImageURL: string;
}
interface Page<T> {
  totalHits: number;
  hits: T[];
}

const ORIENTATION = { upright: 'vertical', wide: 'horizontal', square: 'all' };
/** Pixabay never returns more than this for one search. */
const MOST = 500;
const LARGE_PHOTO = 1280;

const fits = (shape: StockSearch['shape'], { width, height }: { width: number; height: number }): boolean =>
  !shape || (shape === 'upright' ? width < height * 0.9 : shape === 'wide' ? width > height * 1.1 : Math.abs(width / height - 1) <= 0.1);

const shared = ({ id, tags, user, user_id, pageURL }: Hit) => ({
  id: `pixabay-${id}`,
  provider: 'pixabay' as const,
  title: tags ? tags[0]!.toUpperCase() + tags.slice(1) : `By ${user}`,
  author: user,
  authorUrl: user_id ? `https://pixabay.com/users/${encodeURIComponent(user)}-${user_id}/` : pageURL,
  pageUrl: pageURL,
});

function video(hit: PixabayVideo): StockItem[] {
  // The largest one can be there without a file.
  const files = Object.values(hit.videos).filter((f) => f.url && f.width);
  const best = rightSize(files);
  if (!best) return [];
  const { tiny, small } = hit.videos;
  const thumbnail = tiny?.thumbnail || best.thumbnail || '';
  return [{ ...shared(hit), kind: 'video', previewUrl: thumbnail, previewVideoUrl: tiny?.url || small?.url || best.url, width: best.width, height: best.height, duration: hit.duration, downloadUrl: best.url }];
}

function photo(hit: PixabayPhoto): StockItem {
  const scale = Math.min(1, LARGE_PHOTO / Math.max(hit.imageWidth, hit.imageHeight));
  return { ...shared(hit), kind: 'image', previewUrl: hit.webformatURL, width: Math.round(hit.imageWidth * scale), height: Math.round(hit.imageHeight * scale), duration: 0, downloadUrl: hit.largeImageURL };
}

/** At most 100 characters are accepted. Cut between words. */
const short = (text: string): string => (text.length <= 100 ? text : text.slice(0, 101).replace(/\s+\S*$/, '').slice(0, 100));

export const pixabay: Vendor = {
  id: 'pixabay',
  name: 'Pixabay',
  unlocks: 'More free stock videos and photos',
  keyUrl: 'https://pixabay.com/api/docs/',
  keyHint: '12345678-…',
  dashboard: 'https://pixabay.com/api/docs/',
  env: ['PIXABAY_API_KEY'],
  slots: 1,
  connect: (key) => ({ bases: [vendorUrl('pixabay', 'https://pixabay.com/api')], headers: {}, query: { key } }),
  async test(http) {
    await http.get('/', { q: 'ocean', per_page: 3 });
    return 'The key works. Pixabay is free.';
  },
  models: [],
  async stock(http, { text, kind, shape, page }) {
    const query = { q: short(text), safesearch: true, page };
    if (kind === 'image') {
      const perPage = 30;
      const { hits, totalHits } = await http.get<Page<PixabayPhoto>>('/', { ...query, image_type: 'photo', orientation: shape ? ORIENTATION[shape] : 'all', per_page: perPage });
      return { items: hits.filter((hit) => fits(shape, { width: hit.imageWidth, height: hit.imageHeight })).map(photo), more: page * perPage < Math.min(totalHits, MOST) };
    }
    // Videos cannot be searched by shape, and few of them are upright. So more are asked for, and the others left out.
    const perPage = shape && shape !== 'wide' ? 200 : 30;
    const { hits, totalHits } = await http.get<Page<PixabayVideo>>('/videos/', { ...query, video_type: 'film', per_page: perPage });
    return { items: hits.flatMap(video).filter((item) => fits(shape, item)), more: page * perPage < Math.min(totalHits, MOST) };
  },
};
