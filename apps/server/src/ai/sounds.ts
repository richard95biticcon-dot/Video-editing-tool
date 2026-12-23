/** Music and sounds that their makers let everybody use, found through Openverse. That needs no key. Everything here may be used in ads and cut to length. */
import type { FreeSound, ImportResult, MediaRights } from '@cutroom/core';
import { z } from 'zod';
import { ServerError, type Media } from '../contracts';
import { Cache } from './cache';
import { parse, standInHosts, Unreachable, VendorHttp, vendorUrl } from './http';

const Use = z.enum(['music', 'sfx']);
export const SoundQuery = z.object({
  q: z.string().trim().max(200).default(''),
  use: Use.default('music'),
  /** "none": only what asks for no name beside the video. */
  credit: z.enum(['any', 'none']).default('any'),
  page: z.coerce.number().int().min(1).default(1),
});
export const SoundBody = z.object({ id: z.uuid(), use: Use.default('music') });

const SITE = { id: 'openverse', name: 'Openverse', dashboard: 'https://openverse.org' } as const;
const CATEGORY = { music: 'music', sfx: 'sound_effect' };
/** Without an account a page has at most 20 entries, and a search ends after 240. */
const PER_PAGE = 20;
const LAST_PAGE = 12;
/** Mixes and whole concerts are no use under a short video, and take long to fetch. */
const LONGEST = { music: 900, sfx: 120 };
const KEEP_MS = 24 * 3_600_000;

/**
 * The licences that allow advertising and changes. A video with cut music in it counts as a change, which rules out ND, and SA would put
 * the whole video under the same licence.
 */
const LICENSES: Record<string, { name(version: string): string; credit: boolean }> = {
  by: { name: (version) => `CC BY ${version}`.trim(), credit: true },
  cc0: { name: (version) => `CC0 ${version}`.trim(), credit: false },
  pdm: { name: () => 'Public domain', credit: false },
};
const FREE = Object.keys(LICENSES).filter((id) => !LICENSES[id]!.credit);
const SOURCES: Record<string, string> = { jamendo: 'Jamendo', freesound: 'Freesound', wikimedia_audio: 'Wikimedia Commons', ccmixter: 'ccMixter' };

const text = z.string().nullish().transform((value) => value?.trim() ?? '');
const Entry = z.object({
  id: z.string(), title: text, creator: text, url: z.string(), foreign_landing_url: text, license: z.string(), license_version: text, source: text,
  /** Thousandths of a second. */
  duration: z.number().nullish(),
  genres: z.array(z.string()).nullish(),
});
const Page = z.object({ page_count: z.number().nullish(), results: z.array(z.unknown()) });

const nameOf = (source: string): string => SOURCES[source] ?? source.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

/** Null for what must not be used here, whatever was asked for. */
function read(entry: unknown): FreeSound | null {
  const { success, data } = Entry.safeParse(entry);
  const license = success ? LICENSES[data.license.toLowerCase()] : undefined;
  if (!data || !license || !URL.canParse(data.url)) return null;
  const { protocol, host } = new URL(data.url);
  if (protocol !== 'https:' && !standInHosts().includes(host)) return null;
  const page = URL.canParse(data.foreign_landing_url) && /^https?:/.test(data.foreign_landing_url) ? data.foreign_landing_url : `${SITE.dashboard}/audio/${data.id}`;
  const source = nameOf(data.source);
  return {
    id: data.id, title: data.title || `Sound from ${source}`, author: data.creator, source, seconds: Math.round((data.duration ?? 0) / 100) / 10, previewUrl: data.url, pageUrl: page,
    license: license.name(data.license_version), credit: license.credit, genres: data.genres?.slice(0, 5) ?? [],
  };
}

export interface SoundPage {
  items: FreeSound[];
  more: boolean;
}

export class Sounds {
  private readonly searches = new Cache<SoundPage>(KEEP_MS);

  constructor(private readonly media: Media) {}

  async search({ q, use, credit, page }: z.infer<typeof SoundQuery>): Promise<SoundPage & { page: number }> {
    if (!q || page > LAST_PAGE) return { items: [], page, more: false };
    const found = await this.searches.get(JSON.stringify([q.toLowerCase(), use, credit, page]), async () => {
      const query = { q, category: CATEGORY[use], license: (credit === 'none' ? FREE : Object.keys(LICENSES)).join(','), page, page_size: PER_PAGE };
      const { page_count, results } = Page.parse(await this.ask('/v1/audio/', query));
      const items = results.flatMap((entry) => {
        const sound = read(entry);
        return sound && sound.seconds <= LONGEST[use] ? [sound] : [];
      });
      return { items, more: page < Math.min(page_count ?? 1, LAST_PAGE) };
    });
    return { ...found, page };
  }

  /** The entry is there at once; its file follows. What it is and what is allowed with it is asked for again, not taken from the browser. */
  async bringIn(projectId: string, { id, use }: z.infer<typeof SoundBody>): Promise<ImportResult> {
    const sound = read(await this.ask(`/v1/audio/${id}/`));
    if (!sound) throw new ServerError('invalid', 'This one may not be used in ads any more.', 'Pick another one.', 422);
    const { title, author, source, license, pageUrl, genres, previewUrl } = sound;
    const rights: MediaRights = { source, url: pageUrl, license, ...(author ? { author } : {}) };
    const what = use === 'music' ? 'Music' : 'Sound';
    const asset = await this.media.reserve(projectId, {
      kind: 'audio', role: use, name: title.slice(0, 80), rights, description: [`${what}${author && ` by ${author}`} from ${source}, ${license}.`, genres.length && `${genres.join(', ')}.`].filter(Boolean).join(' '),
    });
    void this.media.fulfil(projectId, asset.id, { url: previewUrl }).catch(() => {}); // The entry shows the reason.
    return { assets: [asset], bins: [], skipped: [] };
  }

  private async ask(path: string, query?: Record<string, string | number>): Promise<unknown> {
    const http = new VendorHttp({ site: SITE, bases: [vendorUrl(SITE.id, 'https://api.openverse.org')], headers: {}, redact: (said) => said });
    try {
      return parse(await http.call(path, { ...(query ? { query } : {}), tries: 2 }));
    } catch (error) {
      if (!(error instanceof Unreachable)) throw error;
      throw new ServerError('vendor', 'The free sounds cannot be reached at the moment.', 'Openverse allows only some questions a minute. Wait a little and try again.', 502);
    }
  }
}
