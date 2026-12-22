/**
 * Fetches addresses that came from a person or a web page. This server runs on somebody's own computer, so such an
 * address must never reach their router, another program on this machine, or a cloud metadata service. The name is
 * looked up first, every answer has to be a public address, and the connection goes to exactly the address that was
 * checked, so a DNS server that changes its mind in between gains nothing.
 */
import { lookup } from 'node:dns/promises';
import { request as httpRequest, type IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { BlockList, isIP } from 'node:net';
import { pipeline, type Readable } from 'node:stream';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';
import { ServerError, type SafeFetch } from './contracts';

type Address = { address: string; family: number };

const MAX_REDIRECTS = 8;
const IDLE_MS = 30_000;
const DEFAULT_TIMEOUT_MS = 60_000;
const DEFAULT_MAX_BYTES = 2 * 1024 ** 3;
const USER_AGENT = 'Mozilla/5.0 (compatible; Cutroom/0.1)';

const blocked = new BlockList();
for (const [net, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24],
  ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3],
] as const) blocked.addSubnet(net, bits, 'ipv4');
// Inside the public IPv6 range 2000::/3: protocol use and Teredo, documentation, 6to4 (which hides an IPv4 address).
for (const [net, bits] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]] as const) blocked.addSubnet(net, bits, 'ipv6');
const publicV6 = new BlockList();
publicV6.addSubnet('2000::', 3, 'ipv6');

/** The eight 16-bit groups of an IPv6 address, including ones written with a dotted IPv4 tail. */
function groups(address: string): number[] {
  const text = address.replace(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/, (_, a, b, c, d) => `${((+a << 8) | +b).toString(16)}:${((+c << 8) | +d).toString(16)}`);
  const [head = '', tail] = text.split('::');
  const parse = (part: string) => (part ? part.split(':').map((g) => parseInt(g, 16)) : []);
  const left = parse(head);
  const right = tail === undefined ? [] : parse(tail);
  return [...left, ...Array<number>(Math.max(0, 8 - left.length - right.length)).fill(0), ...right];
}

/** True only for addresses on the public internet. Exported for tests. */
export function isPublicAddress(address: string): boolean {
  const plain = address.replace(/%.*$/, '');
  const family = isIP(plain);
  if (family === 4) return !blocked.check(plain, 'ipv4');
  if (family !== 6) return false;
  const g = groups(plain);
  const mapped = g.slice(0, 5).every((n) => n === 0) && g[5] === 0xffff;
  const nat64 = g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((n) => n === 0);
  if (mapped || nat64) return isPublicAddress(`${g[6]! >> 8}.${g[6]! & 255}.${g[7]! >> 8}.${g[7]! & 255}`);
  return publicV6.check(plain, 'ipv6') && !blocked.check(plain, 'ipv6');
}

const refuse = (url: URL): ServerError =>
  new ServerError('invalid', `${url.host} is on your own computer or network, so it cannot be used here.`, 'Use an address on the public internet, or upload the file instead.', 403);

function parse(url: string, base?: URL): URL {
  let parsed: URL;
  try {
    parsed = new URL(url, base);
  } catch {
    throw new ServerError('invalid', `"${url.slice(0, 200)}" is not a web address.`, 'It should start with https://');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw new ServerError('invalid', `Addresses starting with ${parsed.protocol} are not supported.`, 'Use an address that starts with https://');
  if (parsed.username || parsed.password) throw new ServerError('invalid', 'Addresses that contain a user name or password are not supported.', 'Use a direct link to the file.');
  return parsed;
}

const NETWORK_ERRORS: Record<string, string> = {
  ENOTFOUND: 'does not exist', EAI_AGAIN: 'could not be looked up', ECONNREFUSED: 'refused the connection', ECONNRESET: 'closed the connection', ETIMEDOUT: 'did not answer in time',
  ENETUNREACH: 'cannot be reached', EHOSTUNREACH: 'cannot be reached', CERT_HAS_EXPIRED: 'has an expired security certificate', DEPTH_ZERO_SELF_SIGNED_CERT: 'has a security certificate that cannot be trusted',
};

function explain(error: unknown, url: URL): Error {
  if (error instanceof ServerError || (error as Error)?.name === 'AbortError') return error as Error;
  if ((error as Error)?.name === 'TimeoutError') return new ServerError('timeout', `${url.host} took too long.`, 'Check your connection and try again.', 502);
  const { code } = error as NodeJS.ErrnoException;
  if (!code) return error as Error;
  return new ServerError('unreachable', `${url.host} ${NETWORK_ERRORS[code] ?? `could not be read (${code})`}.`, 'Check the address and your internet connection, then try again.', 502);
}

const aborted = (signal: AbortSignal): Promise<never> => new Promise((_, fail) => signal.addEventListener('abort', () => fail(signal.reason), { once: true }));

export interface SafeFetchOptions {
  /** Hosts on the user's own network that may be used all the same, e.g. "nas.local" or "127.0.0.1:9000". */
  allow?: () => readonly string[];
  resolve?: (host: string) => Promise<Address[]>;
}

export function createSafeFetch({ allow = () => [], resolve = (host) => lookup(host, { all: true }) }: SafeFetchOptions = {}): SafeFetch {
  async function checkedAddresses(url: URL, signal: AbortSignal): Promise<Address[]> {
    const host = url.hostname.replace(/^\[|\]$/g, '');
    const family = isIP(host);
    const found = family ? [{ address: host, family }] : await Promise.race([resolve(host), aborted(signal)]);
    if (!found.length) throw Object.assign(new Error('no address'), { code: 'ENOTFOUND' });
    const allowed = allow();
    if (!allowed.includes(host) && !allowed.includes(url.host) && !found.every((a) => isPublicAddress(a.address))) throw refuse(url);
    return found;
  }

  async function open(url: URL, headers: Record<string, string>, signal: AbortSignal): Promise<IncomingMessage> {
    const addresses = await checkedAddresses(url, signal);
    signal.throwIfAborted();
    return new Promise((done, fail) => {
      const request = (url.protocol === 'https:' ? httpsRequest : httpRequest)(url, {
        headers: { 'user-agent': USER_AGENT, accept: '*/*', 'accept-encoding': 'gzip, deflate, br', ...headers },
        signal,
        // A pooled connection could belong to an address that was never checked for this request.
        agent: false,
        lookup: (_host, options, callback) => (options.all ? callback(null, addresses) : callback(null, addresses[0]!.address, addresses[0]!.family)),
      });
      request.setTimeout(IDLE_MS, () => request.destroy(Object.assign(new Error('idle'), { code: 'ETIMEDOUT' })));
      request.on('response', done).on('error', fail).end();
    });
  }

  return async (input, { headers = {}, maxBytes = DEFAULT_MAX_BYTES, timeoutMs = DEFAULT_TIMEOUT_MS, signal } = {}) => {
    const limit = signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs);
    let url = parse(input);
    let sent = headers;
    try {
      for (let hop = 0; ; hop++) {
        const response = await open(url, sent, limit);
        const { statusCode: status = 0, headers: raw } = response;
        if ([301, 302, 303, 307, 308].includes(status) && raw.location) {
          response.destroy();
          if (hop === MAX_REDIRECTS) throw new ServerError('unreachable', `${url.host} keeps redirecting.`, 'Open the address in a browser and copy the final link.', 502);
          const next = parse(raw.location, url);
          // Credentials meant for one site must not travel to another.
          if (next.origin !== url.origin) sent = {};
          url = next;
          continue;
        }
        const tooBig = () => new ServerError('too_large', `The file at ${url.host} is larger than ${Math.round(maxBytes / 1e6) || 1} MB.`, 'Download it yourself and import it from your computer.', 413);
        if (Number(raw['content-length'] ?? 0) > maxBytes) {
          response.destroy();
          throw tooBig();
        }
        const flat = new Headers();
        for (const [name, value] of Object.entries(raw)) if (value !== undefined) flat.set(name, Array.isArray(value) ? value.join(', ') : value);
        const body = limited(decoded(response), maxBytes, tooBig, (error) => explain(limit.aborted ? limit.reason : error, url));
        return { url: url.href, status, headers: flat, body, bytes: () => collect(body) };
      }
    } catch (error) {
      throw explain(limit.aborted ? limit.reason : error, url);
    }
  };
}

function decoded(response: IncomingMessage): Readable {
  const unzip = { gzip: createGunzip, 'x-gzip': createGunzip, deflate: createInflate, br: createBrotliDecompress }[response.headers['content-encoding']?.toLowerCase() ?? ''];
  // The callback only stops an unhandled error; the reader sees the failure on the returned stream.
  return unzip ? pipeline(response, unzip(), () => {}) : response;
}

/** Counts what is really received, after unpacking, because a header can lie and a small archive can hold gigabytes. */
async function* limited(stream: Readable, maxBytes: number, tooBig: () => Error, explained: (error: unknown) => Error): AsyncGenerator<Uint8Array> {
  let total = 0;
  try {
    for await (const chunk of stream as AsyncIterable<Uint8Array>) {
      total += chunk.length;
      if (total > maxBytes) throw tooBig();
      yield chunk;
    }
  } catch (error) {
    throw explained(error);
  } finally {
    stream.destroy();
  }
}

async function collect(body: AsyncIterable<Uint8Array>): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  for await (const chunk of body) chunks.push(chunk);
  return Buffer.concat(chunks);
}

const hostsFromEnvironment = () => (process.env.CUTROOM_ALLOW_HOSTS ?? '').split(',').map((h) => h.trim()).filter(Boolean);

/** CUTROOM_ALLOW_HOSTS lists hosts on the user's own network that imports may reach, e.g. "nas.local,192.168.1.20:8080". */
export const safeFetch: SafeFetch = createSafeFetch({ allow: hostsFromEnvironment });
