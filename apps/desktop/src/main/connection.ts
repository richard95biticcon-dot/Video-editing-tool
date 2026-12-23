/**
 * "Connect to a hosted community": turning what a person typed into a server address, and checking that
 * a server of this product really answers there. No Electron imports, so it is unit-tested directly.
 */

export type NormalizedUrl = { ok: true; url: string } | { ok: false; message: string };

/** Hosts where plain http is acceptable: this computer and private networks (a server on the office LAN). */
export function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host === '::1') return true;
  if (/\.(local|lan|internal|home\.arpa)$/.test(host)) return true;
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 169 && b === 254);
  }
  // IPv6 unique local (fc00::/7) and link-local (fe80::/10) addresses.
  return /^f[cd][0-9a-f]{2}:/.test(host) || /^fe[89ab][0-9a-f]:/.test(host);
}

/**
 * Accepts "guild.example.com", "https://guild.example.com/login", "192.168.1.20:8787" ... and returns the
 * server's origin. https is assumed; http is only accepted for this computer and private networks, because
 * passwords and session tokens travel over the connection.
 */
export function normalizeServerUrl(input: string): NormalizedUrl {
  const text = input.trim();
  if (!text) return { ok: false, message: 'Enter the address of the community, for example guild.example.com.' };
  if (/\s/.test(text)) return { ok: false, message: 'An address cannot contain spaces.' };

  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text);
  let url: URL;
  try {
    url = new URL(hasScheme ? text : `https://${text}`);
  } catch {
    return { ok: false, message: 'That does not look like a web address. Try something like guild.example.com.' };
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return { ok: false, message: 'The address must start with https://.' };
  }
  if (url.username || url.password) {
    return { ok: false, message: 'Leave your user name and password out of the address. You sign in after connecting.' };
  }
  if (!url.hostname) return { ok: false, message: 'That does not look like a web address. Try something like guild.example.com.' };

  // No scheme typed and a private host: people mean http there ("localhost:8787", "192.168.1.20:8787").
  if (!hasScheme && isPrivateHost(url.hostname)) url.protocol = 'http:';
  if (url.protocol === 'http:' && !isPrivateHost(url.hostname)) {
    return { ok: false, message: 'Use an https:// address. Plain http is only accepted for servers on your own network.' };
  }
  return { ok: true, url: `${url.protocol}//${url.host}` };
}

export type ServerCheck =
  | { ok: true; url: string; version: string; lessons: number }
  | { ok: false; message: string };

type FetchLike = (url: string, init: { signal: AbortSignal; headers: Record<string, string>; redirect: 'follow' }) => Promise<Response>;

/** Asks `<url>/api/health` and recognises this product's answer. */
export async function checkServer(url: string, fetchImpl: FetchLike, timeoutMs = 8000): Promise<ServerCheck> {
  let response: Response;
  try {
    response = await fetchImpl(`${url}/api/health`, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: { accept: 'application/json' },
      redirect: 'follow',
    });
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
    return {
      ok: false,
      message: timedOut
        ? 'The server did not answer in time. Check the address and your connection.'
        : 'Could not reach that address. Check the spelling and your internet connection.',
    };
  }
  if (!response.ok) {
    return { ok: false, message: `That address answered, but not like a community server (HTTP ${response.status}).` };
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  const data = (body as { ok?: unknown; data?: { status?: unknown; version?: unknown; lessons?: unknown } } | null)?.data;
  if ((body as { ok?: unknown } | null)?.ok !== true || data?.status !== 'ok' || typeof data.version !== 'string') {
    return { ok: false, message: 'There is a website at that address, but it is not a community server.' };
  }
  return { ok: true, url, version: data.version, lessons: typeof data.lessons === 'number' ? data.lessons : 0 };
}
