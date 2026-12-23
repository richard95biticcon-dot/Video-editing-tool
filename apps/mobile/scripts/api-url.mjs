/**
 * The address of the community a mobile build talks to. It is baked into the web build (VITE_API_URL), so it
 * is checked strictly: a typo here ships to every phone.
 */

const PRIVATE_HOST = /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|[^.]+\.(local|lan))$/i;

/**
 * @param {string | undefined} input  what VITE_API_URL (or GUILD_API_URL) holds
 * @returns {{ ok: true, url: string, cleartext: boolean } | { ok: false, message: string }}
 */
export function resolveApiUrl(input) {
  const text = (input ?? '').trim();
  if (!text) {
    return {
      ok: false,
      message:
        'Set VITE_API_URL to the address of your community, for example:\n  VITE_API_URL=https://guild.example.com npm run build:web -w @guild/mobile',
    };
  }
  let url;
  try {
    url = new URL(text);
  } catch {
    return { ok: false, message: `VITE_API_URL must be a full address such as https://guild.example.com (got "${text}").` };
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return { ok: false, message: `VITE_API_URL must start with https:// (got "${text}").` };
  }
  if (url.username || url.password) return { ok: false, message: 'VITE_API_URL must not contain a user name or password.' };
  if ((url.pathname !== '/' && url.pathname !== '') || url.search || url.hash) {
    return { ok: false, message: `VITE_API_URL is the server's address only, without a path: ${url.protocol}//${url.host}` };
  }
  const cleartext = url.protocol === 'http:';
  if (cleartext && !PRIVATE_HOST.test(url.hostname)) {
    return { ok: false, message: 'VITE_API_URL must use https://. Plain http is accepted only for a development server on your own network.' };
  }
  return { ok: true, url: `${url.protocol}//${url.host}`, cleartext };
}
