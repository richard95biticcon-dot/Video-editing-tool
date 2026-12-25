/** The door of a copy that runs on the web: one password, and a cookie for every browser that knew it. A copy on the own computer has no door. */
import type { Context, MiddlewareHandler } from 'hono';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { join } from 'node:path';
import { JsonFile } from './ai/store';
import { ServerError, type Hosted } from './contracts';

const DAY_MS = 86_400_000;
const LIFE_MS = 30 * DAY_MS;
/** Wrong passwords that are heard in one stretch, from everybody together: an address can be made up, so counting by address would stop nobody. */
const MOST_WRONG = 30;
const STRETCH_MS = 15 * 60_000;

const digest = (text: string): Buffer => createHash('sha256').update(text).digest();
const same = (a: string, b: string): boolean => timingSafeEqual(digest(a), digest(b));

export class SignIn {
  /** Called when every browser has to sign in again. */
  onLock: () => void = () => {};
  private wrong: number[] = [];

  private constructor(private readonly hosted: Hosted, private readonly file: JsonFile<{ secret: string }>, private readonly now: () => number) {}

  static async open(dataDir: string, hosted: Hosted, now = Date.now): Promise<SignIn> {
    const read = (saved: unknown) => {
      const { secret } = saved as { secret?: unknown };
      if (typeof secret !== 'string' || secret.length < 40) throw new Error('No secret in it.');
      return { secret };
    };
    const file = await JsonFile.open(join(dataDir, 'sign-in.json'), { secret: '' }, read, 0o600);
    const door = new SignIn(hosted, file, now);
    if (!file.value.secret) await door.renew();
    return door;
  }

  private async renew(): Promise<void> {
    await this.file.update(() => ({ secret: randomBytes(32).toString('hex') }));
  }

  /** The password is part of it, so a new one signs everybody out. */
  private sign(until: string): string {
    return createHmac('sha256', this.file.value.secret).update(`${until}\n${this.hosted.password}`).digest('base64url');
  }

  // Under this name browsers only take it over https, for this very host.
  private get secure(): boolean {
    return this.hosted.origins[0]!.startsWith('https:');
  }
  private get name(): string {
    return this.secure ? '__Host-cutroom' : 'cutroom';
  }
  private cookie(value: string, seconds: number): string {
    return `${this.name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${this.secure ? '; Secure' : ''}`;
  }

  fresh(): string {
    const until = String(this.now() + LIFE_MS);
    return this.cookie(`${until}.${this.sign(until)}`, LIFE_MS / 1000);
  }

  readonly gone = (): string => this.cookie('', 0);

  /** Milliseconds this browser may still come in, or 0. */
  left({ headers }: Pick<IncomingMessage, 'headers'>): number {
    for (const part of (headers.cookie ?? '').split(';')) {
      const [name, value = ''] = part.trim().split('=', 2);
      const [until = '', signature = ''] = value.split('.', 2);
      if (name === this.name && /^\d{1,16}$/.test(until) && same(signature, this.sign(until))) return Math.max(0, Number(until) - this.now());
    }
    return 0;
  }

  /** Throws unless this is the password. */
  check(password: string): void {
    this.wrong = this.wrong.filter((at) => at > this.now() - STRETCH_MS);
    if (this.wrong.length >= MOST_WRONG) throw new ServerError('busy', 'There were too many wrong passwords.', 'Wait 15 minutes, then try again. Browsers that are signed in go on working.', 429);
    if (same(password, this.hosted.password)) return;
    this.wrong.push(this.now());
    throw new ServerError('signed_out', 'That is not the password.', 'It is the one that was set as CUTROOM_PASSWORD where this copy runs.', 401);
  }

  async lock(): Promise<void> {
    await this.renew();
    this.onLock();
  }

  /** Lets nobody past who has not signed in. Someone who wants to see a page gets the door instead. */
  guard(): MiddlewareHandler<{ Bindings: { incoming: IncomingMessage } }> {
    return async (c, next) => {
      const left = this.left(c.env.incoming);
      if (!left) {
        if (c.req.method === 'GET' && !/^\/(api|media)(\/|$)/.test(c.req.path) && c.req.header('accept')?.includes('text/html')) return door(c, whereTo(new URL(c.req.url).pathname));
        throw new ServerError('signed_out', 'You are signed out.', 'Open Cutroom in another tab and sign in there. Then try this again here: nothing in this window is lost.', 401);
      }
      await next();
      // Whoever comes back within a month never sees the door again.
      if (left < LIFE_MS - DAY_MS && c.res.headers.get('content-type')?.startsWith('text/html') && !/^\/(api|media)\//.test(c.req.path)) c.res.headers.append('set-cookie', this.fresh());
    };
  }
}

/** Only places inside the app: a link must not be able to send anybody elsewhere after the password. */
export const whereTo = (wanted: string): string => (/^\/(?![/\\])[^\\\s]*$/.test(wanted) ? wanted : '/');

const escaped = (text: string): string => text.replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`);
const DOOR_POLICY = "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";

export function door(c: Context, next: string, trouble?: ServerError): Response {
  const said = trouble ? `<p id="said" role="alert">${escaped([trouble.message, trouble.hint].filter(Boolean).join(' '))}</p>` : '';
  return c.html(`<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Sign in to Cutroom</title>
<style>
  :root { color-scheme: dark; font: 15px/1.5 system-ui, sans-serif; background: #0d0e10; color: #ececef }
  body { min-height: 100vh; margin: 0; display: grid; place-items: center }
  form { box-sizing: border-box; width: min(360px, 100vw - 32px); padding: 28px; display: grid; gap: 14px; background: #141518; border: 1px solid #26282d; border-radius: 10px }
  h1 { margin: 0; font-size: 20px } label { display: grid; gap: 6px; color: #a3a5ad } p { margin: 0; color: #ff6d6d }
  input, button { box-sizing: border-box; width: 100%; height: 40px; border-radius: 6px; font: inherit }
  input { padding: 0 12px; background: #0d0e10; color: inherit; border: 1px solid #383b42 }
  button { border: 0; background: #d7f64a; color: #171c05; font-weight: 600; cursor: pointer } button:hover { background: #e3fb71 }
  :focus-visible { outline: 2px solid #d7f64a; outline-offset: 2px }
</style>
<form method="post" action="/signin">
  <h1>Cutroom</h1>
  <input type="hidden" name="next" value="${escaped(whereTo(next))}">
  <input type="text" name="username" value="cutroom" autocomplete="username" hidden>
  <label>Password<input type="password" name="password" autocomplete="current-password" required autofocus${trouble ? ' aria-describedby="said"' : ''}></label>
  ${said}
  <button>Sign in</button>
</form>
</html>`, trouble?.status === 429 ? 429 : 401, { 'content-security-policy': DOOR_POLICY });
}
