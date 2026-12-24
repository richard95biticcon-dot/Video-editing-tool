/**
 * What the services say today about the models that Cutroom uses: how a request has to look, what comes back, which models
 * there are, and what one costs. All of these questions are free, and fal.ai and ElevenLabs answer the first one to anybody.
 */
import type { ProviderId } from '@cutroom/core';
import { VendorError, type VendorHttp } from '../http';
import { API } from '../vendors/fal';
import type { Sending } from './rehearse';
import { matching, type Schema } from './schema';

/** One address: what goes in and what comes back. References in both lead into `root`. */
export interface Sheet {
  root: object;
  takes?: Schema;
  gives?: Schema;
  /** Still offered, but marked as something that goes away. */
  leaving?: boolean;
}

export interface Known {
  /** By the path of a request. "gone": not offered any more. About what is left out, nobody can say anything. */
  sheets?: Map<string, Sheet | 'gone'>;
  /** The models that are there for this account, for requests to these addresses that name one. */
  names?: { at: RegExp; listed: string[] };
  /** For one unit, by path. */
  prices?: Map<string, { usd: number; unit: string }>;
}

export type Asked = Pick<Sending, 'path' | 'type'>;

export interface Source {
  /** Answers only to somebody with a key. */
  needsKey?: true;
  /** `keyed` is the way there with the person's key, where there is one. */
  read(http: VendorHttp, asked: Asked[], keyed: VendorHttp | null): Promise<Known>;
}

const refused = (error: unknown, ...troubles: VendorError['trouble'][]): boolean => error instanceof VendorError && troubles.includes(error.trouble);

// ---------------------------------------------------------------------------------------------------------------------
// OpenAPI

interface Operation {
  requestBody?: { content?: Record<string, { schema?: Schema }> };
  responses?: Record<string, { content?: Record<string, { schema?: Schema }> }>;
}
interface Description {
  paths?: Record<string, { get?: Operation; post?: Operation }>;
}

const JSON_TYPE = 'application/json';
const whole = (root: object, takes: Schema | undefined, gives?: Schema): Sheet => ({ root, ...(takes && { takes }), ...(gives && { gives }) });

// ---------------------------------------------------------------------------------------------------------------------
// fal.ai: one small description for every model

interface FalModel {
  endpoint_id: string;
  metadata?: { status?: string };
  openapi?: Description;
}

/** Each comes with its whole description, so they are fetched a few at a time. */
const TOGETHER = 10;
const RATES_TOGETHER = 50;

const groups = <T>(all: T[], size: number): T[][] => Array.from({ length: Math.ceil(all.length / size) }, (_, i) => all.slice(i * size, (i + 1) * size));
const naming = (ids: string[]): string => ids.map((id) => `endpoint_id=${encodeURIComponent(id)}`).join('&');

/** Null for one that the question itself trips over: then nobody knows. */
async function falModels(http: VendorHttp, ids: string[]): Promise<Map<string, FalModel | 'gone' | null>> {
  const found = new Map<string, FalModel | 'gone' | null>();
  try {
    let cursor: string | null | undefined;
    do {
      const page = await http.get<{ models?: FalModel[]; next_cursor?: string | null }>(`${API()}/models?${naming(ids)}`, { expand: 'openapi-3.0', cursor: cursor ?? undefined });
      for (const model of page.models ?? []) found.set(model.endpoint_id, model);
      cursor = page.next_cursor;
    } while (cursor && found.size < ids.length);
    for (const id of ids) if (!found.has(id)) found.set(id, 'gone');
  } catch (error) {
    if (!refused(error, 'gone', 'input')) throw error;
    if (ids.length === 1) return new Map([[ids[0]!, refused(error, 'gone') ? 'gone' : null]]);
    // One name that it does not know can spoil the question for all.
    for (const id of ids) for (const [name, model] of await falModels(http, [id])) found.set(name, model);
  }
  return found;
}

function falSheet({ openapi = {}, metadata }: FalModel, path: string): Sheet {
  const all = Object.entries(openapi.paths ?? {});
  const post = openapi.paths?.[path]?.post ?? all.find(([, on]) => on.post?.requestBody)?.[1].post;
  const result = all.find(([at, on]) => at.endsWith('/requests/{request_id}') && on.get)?.[1].get;
  return { ...whole(openapi, post?.requestBody?.content?.[JSON_TYPE]?.schema, result?.responses?.['200']?.content?.[JSON_TYPE]?.schema), ...(metadata?.status === 'deprecated' && { leaving: true }) };
}

const fal: Source = {
  async read(http, asked, keyed) {
    const ids = [...new Set(asked.map((a) => a.path.slice(1)))];
    const sheets: NonNullable<Known['sheets']> = new Map();
    for (const group of groups(ids, TOGETHER)) {
      for (const [id, model] of await falModels(http, group)) if (model) sheets.set(`/${id}`, model === 'gone' ? model : falSheet(model, `/${id}`));
    }
    const prices: NonNullable<Known['prices']> = new Map();
    // Good to know, but no reason to fail: the key may be one that cannot ask this.
    if (keyed) {
      for (const group of groups(ids.filter((id) => sheets.get(`/${id}`) !== 'gone'), RATES_TOGETHER)) {
        const page = await keyed.get<{ prices?: { endpoint_id: string; unit_price: number; unit: string; currency?: string }[] }>(`${API()}/models/pricing?${naming(group)}`).catch(() => null);
        for (const { endpoint_id: id, unit_price: usd, unit, currency = 'USD' } of page?.prices ?? []) if (currency === 'USD') prices.set(`/${id}`, { usd, unit });
      }
    }
    return { sheets, prices };
  },
};

// ---------------------------------------------------------------------------------------------------------------------
// ElevenLabs: one large description for everything

const elevenlabs: Source = {
  async read(http, asked, keyed) {
    const description = await http.get<Description>('/openapi.json');
    const posts = Object.entries(description.paths ?? {}).flatMap(([template, { post }]) => (post ? [{ at: matching(template), post }] : []));
    const sheets: NonNullable<Known['sheets']> = new Map();
    for (const { path, type } of asked) {
      const post = posts.find(({ at }) => at.test(path))?.post;
      sheets.set(path, post ? whole(description, post.requestBody?.content?.[type]?.schema) : 'gone');
    }
    const speaking = await keyed?.get<{ model_id: string; can_do_text_to_speech?: boolean }[]>('/v1/models').catch(() => null);
    return { sheets, ...(speaking && { names: { at: /^\/v1\/text-to-speech\//, listed: speaking.filter((m) => m.can_do_text_to_speech !== false).map((m) => m.model_id) } }) };
  },
};

// ---------------------------------------------------------------------------------------------------------------------
// Hedra: a form for every model. OpenAI and Google: only the names of the models

const hedra: Source = {
  needsKey: true,
  async read(http, asked) {
    const sheets: NonNullable<Known['sheets']> = new Map();
    for (const path of new Set(asked.map((a) => a.path))) {
      try {
        const { input_schema: input } = await http.get<{ input_schema?: Schema }>(path);
        sheets.set(path, whole(input ?? {}, input && { type: 'object', properties: { input }, required: ['input'] }));
      } catch (error) {
        if (!refused(error, 'gone')) throw error;
        sheets.set(path, 'gone');
      }
    }
    return { sheets };
  },
};

const openai: Source = {
  needsKey: true,
  read: async (http) => ({ names: { at: /./, listed: (await http.get<{ data?: { id: string }[] }>('/models')).data?.map((m) => m.id) ?? [] } }),
};

const google: Source = {
  needsKey: true,
  async read(http) {
    const listed: string[] = [];
    let pageToken: string | undefined;
    do {
      const page = await http.get<{ models?: { name: string }[]; nextPageToken?: string }>('/v1beta/models', { pageSize: 1000, pageToken });
      listed.push(...(page.models ?? []).map((m) => m.name.replace(/^models\//, '')));
      pageToken = page.models?.length ? page.nextPageToken : undefined;
    } while (pageToken);
    return { names: { at: /./, listed } };
  },
};

/** The others publish nothing that a program could compare. */
export const SOURCES: Partial<Record<ProviderId, Source>> = { fal, elevenlabs, google, openai, hedra };
