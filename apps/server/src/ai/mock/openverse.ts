/** Openverse: forty pieces of music or sounds for every search, with several licences. It takes no key. A file is only made when somebody listens to it. */
import { No, type Host, type StandIn } from './kit';

const MAKERS = ['Nia Roelofs', 'Tomasz Wilk', 'The Low Tide', 'Ingrid Aune'];
const KINDS = { music: { source: 'jamendo', titles: ['at dawn', 'on the ferry', 'for two hands', 'in the kitchen', 'without words'] }, sound_effect: { source: 'freesound', titles: ['close', 'far away', 'twice', 'on wood', 'with some room'] } };
const LICENSES = ['by', 'cc0', 'by-nc', 'pdm', 'by-sa'];
const TOTAL = 40;
/** What an account may ask for, so nobody without one. */
const MOST = 20;

export function openverse({ studio, link }: Host): StandIn {
  const ids = new Map<string, { words: string; kind: keyof typeof KINDS; n: number }>();
  const idOf = (kind: keyof typeof KINDS, words: string, n: number): string => {
    const id = `${kind === 'music' ? 'a' : 'b'}0000000-0000-4000-8000-${Buffer.from(words).toString('hex').slice(0, 8).padEnd(8, '0')}${String(n).padStart(4, '0')}`;
    ids.set(id, { words, kind, n });
    return id;
  };
  const entry = (kind: keyof typeof KINDS, words: string, n: number) => {
    const { source, titles } = KINDS[kind];
    const id = idOf(kind, words, n);
    const license = LICENSES[n % LICENSES.length]!;
    const seconds = kind === 'music' ? 24 + (n % 7) * 9 : 1 + (n % 4);
    const page = `https://www.${source}.example/track/${1_000_000 + n}`;
    return {
      id, title: n === 6 ? null : `${words} ${titles[n % titles.length]}`, creator: n === 6 ? null : MAKERS[n % MAKERS.length], creator_url: null, foreign_landing_url: page,
      url: link(() => (kind === 'music' ? studio.music(words, seconds) : studio.effect(words, seconds))),
      license, license_version: license === 'pdm' ? '1.0' : license === 'cc0' ? '1.0' : '3.0', license_url: `https://creativecommons.org/licenses/${license}/`, provider: source, source, category: kind,
      genres: kind === 'music' ? ['ambient'] : null, filesize: null, filetype: 'mp3', duration: seconds * 1000, attribution: '', tags: [],
    };
  };
  const list = (query: URLSearchParams, name: string, known: readonly string[]): string[] => {
    const wanted = query.get(name)?.split(',') ?? [...known];
    const odd = wanted.find((w) => !known.includes(w));
    if (odd !== undefined) throw new No('input', `Invalid value '${odd}' in ${name}.`);
    return wanted;
  };
  const STATUS = { key: 401, plan: 403, credit: 402, busy: 429, refused: 400, input: 400, gone: 404, broken: 500 };

  return {
    key: ({ headers }) => (headers.has('authorization') ? 'bad: it was sent a key' : 'nobody needs one'),
    say: ({ trouble, message }) => ({ status: STATUS[trouble], body: { detail: message || 'Something went wrong.' } }),
    routes: [
      {
        on: 'GET', path: /^\/v1\/audio\/$/,
        answer({ query }) {
          const words = query.get('q') ?? '';
          const [page, size] = [Number(query.get('page') ?? 1), Number(query.get('page_size') ?? MOST)];
          if (size > MOST) throw new No('key', 'Authentication credentials were not provided.');
          if (!Number.isInteger(page) || page < 1) throw new No('input', 'A valid integer is required.');
          const kinds = list(query, 'category', Object.keys(KINDS)) as (keyof typeof KINDS)[];
          const licenses = list(query, 'license', ['by', 'by-nc', 'by-nc-nd', 'by-nc-sa', 'by-nd', 'by-sa', 'cc0', 'pdm', 'nc-sampling+', 'sampling+']);
          const found = kinds.flatMap((kind) => Array.from({ length: words.includes('nothing') ? 0 : TOTAL }, (_, n) => ({ kind, n }))).filter(({ n }) => licenses.includes(LICENSES[n % LICENSES.length]!));
          return { body: { result_count: found.length, page_count: Math.ceil(found.length / size), page_size: size, page, results: found.slice((page - 1) * size, page * size).map(({ kind, n }) => entry(kind, words, n)) } };
        },
      },
      {
        on: 'GET', path: /^\/v1\/audio\/([0-9a-f-]{36})\/$/,
        answer({ found: [id = ''] }) {
          const known = ids.get(id);
          if (!known) throw new No('gone', 'No Audio matches the given query.');
          return { body: entry(known.kind, known.words, known.n) };
        },
      },
    ],
  };
}
