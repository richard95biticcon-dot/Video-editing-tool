/**
 * Talking to vendors. Two kinds of request: free ones, which are repeated through short trouble, and paid ones, which are
 * attempted exactly once. When a paid request may have arrived but no answer came back, the outcome is "unknown" and a
 * person decides, because sending it again could charge twice.
 */
import { setTimeout as sleep } from 'node:timers/promises';
import type { ProviderId } from '@cutroom/core';
import { ServerError } from '../contracts';
import { NoAnswer, NotSent, exchange, json, type Body, type Outgoing, type Reply } from './wire';

/** Openverse needs no key, so it is not among the services that people connect. */
export type SiteId = ProviderId | 'openverse';

export interface VendorSite {
  id: SiteId;
  name: string;
  /** Where a person can see what was run and charged. */
  dashboard: string;
}

/**
 * The vendor's address. CUTROOM_<VENDOR>_URL replaces it for one vendor and CUTROOM_VENDORS_URL for all of them, with the
 * vendor's name added as a folder, so that tests and trial runs can talk to a stand-in (see mock.ts).
 */
export function vendorUrl(vendor: SiteId, real: string, service = ''): string {
  const own = process.env[`CUTROOM_${vendor.toUpperCase()}_URL`];
  const all = process.env.CUTROOM_VENDORS_URL;
  const base = own || (all && `${all.replace(/\/+$/, '')}/${vendor}`);
  return base ? `${base.replace(/\/+$/, '')}${service}` : real;
}

/** Where those stand-ins run. Their files are on this computer, and downloads from there are refused otherwise. */
export const standInHosts = (): string[] =>
  Object.entries(process.env).flatMap(([name, value]) => (/^CUTROOM_[A-Z]+_URL$/.test(name) && value && URL.canParse(value) ? [new URL(value).host] : []));

const isStandIn = (url: string): boolean => standInHosts().includes(new URL(url).host);

// ---------------------------------------------------------------------------------------------------------------------
// What went wrong, in words

export type Trouble = 'key' | 'plan' | 'credit' | 'refused' | 'busy' | 'input' | 'gone' | 'other';

const CODES: [RegExp, Trouble][] = [
  [/insufficient[_ ](quota|balance|credit|funds)|quota_exceeded|billing_(hard_limit|not_active)|payment_required|credit_balance|exhausted_balance|out[_ ]of[_ ]credit/i, 'credit'],
  [/paid_plan_required|missing_permissions|resolution_not_allowed|permission_denied|feature_not_available|plan_limit/i, 'plan'],
  [/content_policy|moderation|safety|nsfw|sensitive|no_media_generated|prohibited|policy_violation/i, 'refused'],
  [/invalid_api_key|api_key_invalid|api key not valid|unauthori[sz]ed|unauthenticated|authentication_error/i, 'key'],
  [/rate_limit|concurren|system_busy|slow_down|overloaded|resource_exhausted|too_many/i, 'busy'],
  [/model_not_found|deprecated|^gone$/i, 'gone'],
];

/** For vendors that send only a sentence. */
const WORDS: [RegExp, Trouble][] = [
  [/api key (is )?(not valid|invalid)|invalid (or missing )?api key/i, 'key'],
  [/insufficient (credit|balance|funds)|out of credit|exhausted balance|credit balance is too low|exceeded your current quota/i, 'credit'],
  [/content (policy|checker)|flagged|moderation|safety (system|filter)/i, 'refused'],
];

const BY_STATUS: Record<number, Trouble> = { 400: 'input', 401: 'key', 402: 'credit', 403: 'plan', 404: 'gone', 410: 'gone', 413: 'input', 415: 'input', 422: 'input', 429: 'busy', 503: 'busy', 529: 'busy' };

/** The code and the sentence inside an error body. Vendors use at least eight shapes for it. */
export function readProblem(body: unknown): { code: string; text: string } {
  if (typeof body === 'string') return { code: '', text: /^\s*</.test(body) ? '' : body.trim() };
  if (Array.isArray(body)) {
    const found = body.map(readProblem);
    return { code: found.map((f) => f.code).filter(Boolean).join(' '), text: found.map((f) => f.text).filter(Boolean).join('; ') };
  }
  if (!body || typeof body !== 'object') return { code: '', text: '' };
  const o = body as Record<string, unknown>;
  const inner = o.error ?? o.detail ?? o.errors;
  const word = (value: unknown) => (typeof value === 'string' ? value : '');
  const code = [o.error_type, o.code, o.status, o.type].map(word).filter(Boolean).join(' ');
  if (inner && inner !== body) {
    const found = readProblem(inner);
    return { code: `${found.code} ${code}`.trim(), text: found.text || word(o.message) };
  }
  // Validation errors say where the problem is in `loc`, e.g. ["body", "prompt"].
  const field = Array.isArray(o.loc) ? String(o.loc.at(-1) ?? '') : '';
  const text = word(o.message) || word(o.msg) || word(o.reason);
  const details = Array.isArray(o.details) ? o.details.flatMap((d: { field?: unknown; message?: unknown }) => (word(d?.message) ? [`${word(d.field)} ${word(d.message)}`.trim()] : [])) : [];
  const full = details.length ? `${text} (${details.join('; ')})` : text;
  return { code, text: field && field !== 'body' && full ? `${field}: ${full}` : full };
}

/** The code is the surest sign, then the words. The status comes last: a bad key can be a 400, and an empty account a 403. */
export function troubleOf(status: number, code: string, text: string): Trouble {
  const match = (rules: [RegExp, Trouble][], what: string) => rules.find(([pattern]) => pattern.test(what))?.[1];
  return match(CODES, code) ?? match(WORDS, text) ?? BY_STATUS[status] ?? 'other';
}

/** A clear "no" from a vendor. */
export class VendorError extends ServerError {
  /**
   * Nothing is running there any more, so trying again starts afresh. False when only a question about a running job was
   * turned down, for example because the key was changed in the meantime.
   */
  over = true;

  constructor(
    readonly trouble: Trouble,
    ...rest: ConstructorParameters<typeof ServerError>
  ) {
    super(...rest);
  }
}

/** Those that publish what their models take, see published/. */
const PUBLISHING: ReadonlySet<SiteId> = new Set<SiteId>(['fal', 'elevenlabs', 'google', 'openai', 'hedra']);

/** One short sentence about what happened, the vendor's own words, and what to do next. */
export function vendorError(site: VendorSite, trouble: Trouble, said: string, status?: number): VendorError {
  const { id, name, dashboard } = site;
  const compare = PUBLISHING.has(id);
  const quote = said ? ` ${name} said: “${said.length > 300 ? `${said.slice(0, 299)}…` : said}”` : '';
  const error = (...rest: ConstructorParameters<typeof ServerError>) => new VendorError(trouble, ...rest);
  switch (trouble) {
    case 'key':
      return error('no_key', `${name} did not accept the key.${quote}`, `Open Settings, paste the ${name} key again and press Test.`, 401);
    case 'plan':
      return error('vendor', `Your ${name} account or key is not allowed to do this.${quote}`, `Check your plan and the key’s permissions at ${dashboard}, or pick another model.`, 403);
    case 'credit':
      return error('vendor', `Your ${name} account is out of credit.${quote}`, `Add credit at ${dashboard}, then try again. Nothing was made.`, 402);
    case 'refused':
      return error('vendor', `${name} refused this because of its content rules.${quote}`, 'Change the wording or the picture and try again. The same request will be refused again.', 422);
    case 'busy':
      if (/quota|limit/i.test(said)) return error('busy', `${name} takes no more requests from your account at the moment.${quote}`, `Nothing was made. Wait a minute and try again. If it says the same again, look at the limits of your plan at ${dashboard}.`, 503);
      return error('busy', `${name} is too busy right now.${quote}`, 'Nothing was made. Wait a minute and try again.', 503);
    case 'gone':
      return error('vendor', `${name} could not find this model or file. It may have been retired.${quote}`, `Pick another model.${compare ? ` Settings, Models compares all of them with what ${name} publishes today, for free.` : ''}`, 502);
    case 'input':
      return error('vendor', `${name} did not accept these settings or this file.${quote}`, `Change what it complains about and try again.${compare ? ` If that is not it, ${name} may have changed what it takes. Settings, Models compares that for free.` : ''}`, 422);
    default:
      return error('vendor', `${name} answered with an error${status ? ` (${status})` : ''}.${quote}`, 'Try again in a minute. If it keeps happening, pick another model.', 502);
  }
}

export const outcomeUnknown = (site: VendorSite, what: string, replays = false): ServerError =>
  new ServerError(
    'unknown',
    `${what}, so nobody knows yet whether ${site.name} is working on this. It may have been started and charged.`,
    replays
      ? `Trying again today is safe: ${site.name} recognises the request and does not charge twice. You can also look at ${site.dashboard}.`
      : `Look at ${site.dashboard} before you try again. Trying again sends it a second time.`,
    502,
  );

/** No useful answer at the moment. Asking again later is fine. */
export class Unreachable extends ServerError {
  constructor(site: VendorSite, why: string) {
    super('vendor', `${site.name} cannot be reached at the moment: ${why}.`, 'Check the internet connection and try again in a minute. Work that was already paid for carries on and is not charged again.', 502);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Requests

export type Query = Record<string, string | number | boolean | undefined>;
export type Call = Omit<Outgoing, 'url' | 'method'> & { method?: Outgoing['method']; query?: Query };
export type PaidCall = Call & {
  /** The answer is the result itself, so there is no job that could be left behind when the connection is broken off. */
  stoppable?: boolean;
  /** The vendor recognises this request by a key in it, and answers a second one with the first job. */
  replays?: boolean;
};

export interface HttpOptions {
  site: VendorSite;
  /** Allowed starts of an address. The first one is used for paths. The key is never sent anywhere else. */
  bases: string[];
  headers: Record<string, string>;
  /** Added to every address, for a vendor that wants its key there. */
  query?: Query;
  redact(text: string): string;
  /** Told when the vendor turned the key down, or took it for something that costs money. Free questions prove little: some are answered without a key. */
  judged?(good: boolean): void;
  signal?: AbortSignal;
}

const TRIES = 4;
/** Troubles that end a job. The others can be put right while it goes on, or say nothing about it. */
const OVER = new Set<Trouble>(['gone', 'input', 'refused']);
/** A stand-in on this computer does not mind being asked often, and nobody wants to wait for it. */
const STAND_IN_PACE = 0.02;
/** Longer than this and it is kinder to stop and say so. */
const MAX_WAIT_MS = 60_000;

export const parse = <T>(reply: Reply): T => JSON.parse(reply.body.toString('utf8')) as T;

function retryAfter(reply: Reply): number | null {
  const value = reply.headers.get('retry-after');
  if (!value) return null;
  const seconds = Number(value);
  const ms = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(value) - Date.now();
  return Number.isFinite(ms) ? Math.max(0, ms) : null;
}

export class VendorHttp {
  constructor(private readonly options: HttpOptions) {}

  get site(): VendorSite {
    return this.options.site;
  }

  async get<T>(path: string, query?: Query): Promise<T> {
    return parse<T>(await this.call(path, { query }));
  }

  async post<T>(path: string, body: unknown): Promise<T> {
    return parse<T>(await this.call(path, { method: 'POST', body: json(body) }));
  }

  /** For requests that cost nothing and may be repeated: reading, uploading, cancelling. */
  call(path: string, { tries, ...call }: Call & { tries?: number } = {}): Promise<Reply> {
    return this.repeat(this.outgoing(path, call), tries);
  }

  /** Uploads to an address the vendor signed for this one file. The key is not sent there. */
  give(url: string, body: Body, headers: Record<string, string> = {}, method: 'PUT' | 'POST' = 'PUT'): Promise<Reply> {
    if (!URL.canParse(url) || (new URL(url).protocol !== 'https:' && !isStandIn(url))) throw this.astray();
    return this.repeat({ method, url, headers, body, timeoutMs: 1_800_000, signal: this.options.signal });
  }

  /** The answer to a free question, also when it is an error. */
  async look(path: string): Promise<Reply> {
    return exchange(this.outgoing(path, {}));
  }

  private async repeat(out: Outgoing, tries = TRIES): Promise<Reply> {
    for (let attempt = 1; ; attempt++) {
      let why: string;
      let wait = 500 * 2 ** attempt;
      try {
        const reply = await exchange(out);
        if (reply.ok || (out.saveTo && reply.status < 400 && reply.headers.has('location'))) return reply;
        const problem = this.problem(reply);
        if (reply.status < 500 && problem.trouble !== 'busy') {
          problem.over = OVER.has(problem.trouble);
          throw problem;
        }
        why = `it answers with an error (${reply.status})`;
        wait = retryAfter(reply) ?? wait;
      } catch (error) {
        if (!(error instanceof NotSent || error instanceof NoAnswer)) throw error;
        why = error.message;
      }
      if (attempt >= tries) throw new Unreachable(this.site, why);
      await this.pause(Math.min(wait, MAX_WAIT_MS));
    }
  }

  /**
   * One attempt to start something that costs money. It is repeated only when it certainly was not accepted: the vendor
   * was never reached, or it answered "too busy".
   */
  async submit(path: string, call: PaidCall & { waiting?(message: string): void }): Promise<Reply> {
    const { stoppable, replays, waiting, ...rest } = call;
    const out = { ...this.outgoing(path, { method: 'POST', ...rest }), signal: stoppable ? this.options.signal : undefined };
    for (let attempt = 1; ; attempt++) {
      let wait = 1000 * 3 ** (attempt - 1);
      try {
        const reply = await exchange(out);
        if (reply.ok) {
          this.options.judged?.(true);
          return reply;
        }
        if (reply.status >= 500) throw outcomeUnknown(this.site, `${this.site.name} broke off with an error (${reply.status}) while taking the request`, replays);
        if (reply.status === 409 && replays) throw outcomeUnknown(this.site, `${this.site.name} is still busy with the first attempt`, replays);
        const problem = this.problem(reply);
        wait = retryAfter(reply) ?? wait * 2;
        if (reply.status !== 429 || problem.trouble !== 'busy' || attempt === TRIES || wait > MAX_WAIT_MS) throw problem;
        waiting?.(`${this.site.name} is busy, trying again in ${Math.ceil(wait / 1000)} s`);
      } catch (error) {
        if (error instanceof NoAnswer) throw outcomeUnknown(this.site, `The connection to ${this.site.name} broke after the request was sent (${this.options.redact(error.message)})`, replays);
        if (!(error instanceof NotSent)) throw error;
        if (attempt === TRIES) throw new Unreachable(this.site, `${error.message}. Nothing was sent, so nothing was charged`);
        waiting?.(`Could not reach ${this.site.name}, trying again`);
      }
      // Cancelled between two attempts: nothing is on its way.
      await this.pause(wait).catch(() => Promise.reject(new Unreachable(this.site, 'this was stopped before the next try')));
    }
  }

  /** Downloads a file that needs the key. The key stays behind when the vendor sends us on to another address. */
  async save(link: string, path: string): Promise<void> {
    let out = this.outgoing(link, { headers: { accept: '*/*' }, saveTo: path, timeoutMs: 900_000 });
    for (let hop = 0; hop < 5; hop++) {
      const reply = await this.repeat(out);
      if (reply.ok) return;
      const url = new URL(reply.headers.get('location')!, out.url);
      out = { method: 'GET', url: url.href, saveTo: path, timeoutMs: 900_000, signal: out.signal, headers: url.origin === new URL(out.url).origin ? out.headers : {} };
    }
    throw new Unreachable(this.site, 'it kept sending us to another address');
  }

  /** The error to show for something the vendor reported in its answer rather than through the HTTP status. */
  failure(body: unknown, fallback: Trouble = 'other'): VendorError {
    const { code, text } = readProblem(body);
    const found = troubleOf(0, code, text);
    return this.refusal(found === 'other' ? fallback : found, text || code);
  }

  /** For an answer that looks fine and has nothing in it, which is how some vendors turn a request down. */
  nothing(what: string, why = 'Usually that means its content rules stopped it.'): VendorError {
    return new VendorError('refused', 'vendor', `${this.site.name} finished, but there was no ${what} in its answer. ${why}`, 'Change the wording or the pictures and try again, or pick another model.', 422);
  }

  pause(ms: number): Promise<void> {
    const { bases, signal } = this.options;
    return sleep(isStandIn(bases[0]!) ? ms * STAND_IN_PACE : ms, undefined, { signal }).catch(() => signal?.throwIfAborted());
  }

  private astray(): ServerError {
    return new ServerError('vendor', `${this.site.name} pointed to an address that is not its own, so nothing was sent there.`, 'Try again later, or pick another model.', 502);
  }

  private problem(reply: Reply): VendorError {
    const raw = reply.body.toString('utf8');
    let body: unknown = raw;
    try {
      body = JSON.parse(raw);
    } catch {
      // Some answer in plain text, and a proxy in between answers with a web page.
    }
    const { code, text } = readProblem(body);
    return this.refusal(troubleOf(reply.status, code, text), text, reply.status);
  }

  private refusal(trouble: Trouble, said: string, status?: number): VendorError {
    if (trouble === 'key') this.options.judged?.(false);
    return vendorError(this.site, trouble, this.options.redact(said), status);
  }

  private outgoing(path: string, { query, headers, method = 'GET', ...rest }: Call): Outgoing {
    const { bases } = this.options;
    const absolute = /^https?:\/\//.test(path);
    if (absolute && !bases.some((base) => new URL(base).origin === new URL(path).origin)) throw this.astray();
    const url = new URL(absolute ? path : `${bases[0]}${path}`);
    for (const [name, value] of Object.entries({ ...this.options.query, ...query })) if (value !== undefined) url.searchParams.set(name, String(value));
    return { method, url: url.href, headers: { accept: 'application/json', ...this.options.headers, ...headers }, signal: this.options.signal, ...rest };
  }
}
