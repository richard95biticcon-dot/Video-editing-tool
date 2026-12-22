/** Pexels and Pixabay: forty results for every search. Pictures and clips are only made when they are looked at. */
import { No, type Host, type StandIn } from './kit';
import type { Size } from './media';

const SCENES = ['on a table', 'by the window', 'from above', 'in the morning', 'in a busy street', 'held in one hand', 'in slow motion', 'close up'];
const PEOPLE = ['Joey Farina', 'Ana Beltrán', 'Kwame Mensah', 'Lena Vogt'];
const SHAPES: Record<string, Size[]> = {
  portrait: [{ width: 1080, height: 1920 }], landscape: [{ width: 1920, height: 1080 }], square: [{ width: 1080, height: 1080 }], all: [{ width: 1920, height: 1080 }, { width: 1080, height: 1920 }, { width: 1920, height: 1080 }],
};
const TOTAL = 40;

interface Find extends Size {
  id: number;
  title: string;
  author: string;
  seconds: number;
}

function find(words: string, shape: string, page: number, perPage: number): Find[] {
  const shapes = SHAPES[shape] ?? SHAPES.all!;
  return Array.from({ length: TOTAL }, (_, i) => ({
    id: 2_499_600 + i, title: `${words} ${SCENES[i % SCENES.length]}${i < SCENES.length ? '' : `, take ${Math.floor(i / SCENES.length) + 1}`}`, author: PEOPLE[i % PEOPLE.length]!, seconds: 4 + (i % 5), ...shapes[i % shapes.length]!,
  })).slice((page - 1) * perPage, page * perPage);
}

const scaled = ({ width, height }: Size, factor: number): Size => ({ width: Math.round(width * factor), height: Math.round(height * factor) });
const number = (query: URLSearchParams, name: string, fallback: number, low: number, high: number): number => {
  const value = Number(query.get(name) ?? fallback);
  if (!Number.isInteger(value) || value < low || value > high) throw new No('input', `"${name}" is out of valid range.`);
  return value;
};

export function pexels(host: Host): StandIn {
  const { studio, link } = host;
  const words = (query: URLSearchParams): string => {
    const text = query.get('query');
    if (!text) throw new No('input', 'No query param given.');
    if (query.has('orientation') && !/^(landscape|portrait|square)$/.test(query.get('orientation')!)) throw new No('input', 'Orientation is not valid.');
    return text;
  };
  const answer = (query: URLSearchParams, name: string, each: (item: Find) => object) => {
    const [text, page, perPage] = [words(query), number(query, 'page', 1, 1, 1000), number(query, 'per_page', 15, 1, 80)];
    const more = page * perPage < TOTAL;
    return { headers: { 'x-ratelimit-limit': '20000', 'x-ratelimit-remaining': '19684' }, body: { page, per_page: perPage, total_results: TOTAL, ...(more && { next_page: `${host.url}/pexels/v1/search?page=${page + 1}` }), [name]: find(text, query.get('orientation') ?? 'all', page, perPage).map(each) } };
  };
  const slug = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const STATUS = { key: 401, plan: 403, credit: 402, busy: 429, refused: 400, input: 400, gone: 404, broken: 500 };

  return {
    key: ({ headers }) => headers.get('authorization')?.replace(/^Bearer .*/, '') || null,
    say: ({ trouble, message }) => ({ status: STATUS[trouble], body: { error: message || (trouble === 'key' ? 'Invalid API key' : 'Something went wrong') } }),
    routes: [
      {
        on: 'GET', path: /^\/v1\/videos\/search$/,
        answer: ({ query }) =>
          answer(query, 'videos', (item) => {
            const { id, title, author, seconds, width, height } = item;
            const film = (factor: number) => ({ width: width * factor, height: height * factor, fps: 24, link: link(() => studio.film(scaled(item, factor), seconds, { words: title, sound: null })) });
            return {
              id, width, height, duration: seconds, url: `https://www.pexels.com/video/${slug(title)}-${id}/`, image: link(() => studio.picture(scaled(item, 1 / 3), title)), user: { id: 1, name: author, url: `https://www.pexels.com/@${slug(author)}` },
              video_files: [{ id: 1, quality: 'hd', file_type: 'video/mp4', ...film(1) }, { id: 2, quality: 'sd', file_type: 'video/mp4', ...film(0.5) }, { id: 3, quality: 'hls', file_type: 'video/mp4', width: null, height: null, fps: null, link: 'https://player.example.com/playlist.m3u8' }],
              video_pictures: [],
            };
          }),
      },
      {
        on: 'GET', path: /^\/v1\/search$/,
        answer: ({ query }) =>
          answer(query, 'photos', (item) => {
            const { id, title, author, width, height } = item;
            const photo = (factor: number) => link(() => studio.picture(scaled(item, factor), title));
            return { id, width, height, url: `https://www.pexels.com/photo/${slug(title)}-${id}/`, alt: title, photographer: author, photographer_url: `https://www.pexels.com/@${slug(author)}`, photographer_id: 1, avg_color: '#7A6F5D', src: { original: photo(1), large: photo(0.5), medium: photo(1 / 3), small: photo(1 / 6) }, liked: false };
          }),
      },
    ],
  };
}

/** Its errors are plain text, and it wants the key in the address. */
export function pixabay(host: Host): StandIn {
  const { studio, link } = host;
  const answer = (query: URLSearchParams, shape: string, each: (item: Find) => object) => {
    const words = query.get('q') ?? '';
    if (words.length > 100) throw new No('input', '[ERROR 400] "q" is out of valid range.');
    const [page, perPage] = [number(query, 'page', 1, 1, 1000), number(query, 'per_page', 20, 3, 200)];
    return { headers: { 'x-ratelimit-remaining': '99' }, body: { total: TOTAL, totalHits: TOTAL, hits: find(words, shape, page, perPage).map(each) } };
  };
  const shared = ({ id, title, author }: Find, kind: string) => ({ id, pageURL: `https://pixabay.com/${kind}/id-${id}/`, tags: title.replace(/ /g, ', '), user: author, user_id: 1_281_706 });
  const STATUS = { key: 400, plan: 403, credit: 402, busy: 429, refused: 400, input: 400, gone: 404, broken: 500 };

  return {
    key: ({ query }) => query.get('key'),
    say: ({ trouble, message }) => ({ status: STATUS[trouble], headers: { 'content-type': 'text/plain' }, body: Buffer.from(message || (trouble === 'key' ? '[ERROR 400] Invalid or missing API key (https://pixabay.com/api/docs/).' : 'API rate limit exceeded')) }),
    routes: [
      {
        on: 'GET', path: /^\/videos\/$/,
        answer({ query }) {
          if (query.has('orientation')) throw new No('input', '[ERROR 400] "orientation" is not a parameter for videos.');
          return answer(query, 'all', (item) => {
            const film = (factor: number) => ({ url: link(() => studio.film(scaled(item, factor), item.seconds, { words: item.title, sound: null })), ...scaled(item, factor), size: 1_000_000, thumbnail: link(() => studio.picture(scaled(item, 1 / 3), item.title)) });
            return { ...shared(item, 'videos'), type: 'film', duration: item.seconds, videos: { large: { url: '', width: 0, height: 0, size: 0, thumbnail: '' }, medium: film(1), small: film(0.5), tiny: film(1 / 3) } };
          });
        },
      },
      {
        on: 'GET', path: /^\/$/,
        answer({ query }) {
          const orientation = query.get('orientation') ?? 'all';
          if (!/^(all|horizontal|vertical)$/.test(orientation)) throw new No('input', '[ERROR 400] "orientation" is out of valid range.');
          return answer(query, { all: 'all', horizontal: 'landscape', vertical: 'portrait' }[orientation]!, (item) => {
            const photo = (factor: number) => link(() => studio.picture(scaled(item, factor), item.title));
            const { width, height } = scaled(item, 2);
            return { ...shared(item, 'photos'), type: 'photo', imageWidth: width, imageHeight: height, previewURL: photo(1 / 12), webformatURL: photo(1 / 3), largeImageURL: photo(2 / 3) };
          });
        },
      },
    ],
  };
}
