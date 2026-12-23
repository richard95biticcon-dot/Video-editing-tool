import { ChangePasswordSchema, HANDLE_RE, type PublicConfig, UpdateMeSchema } from '@guild/shared';
import { authUser, requireAuth } from './auth.ts';
import type { Ctx } from './ctx.ts';
import { AppError } from './errors.ts';
import { type App, ok, parseBody, readJson, validate } from './http.ts';
import type { RealtimeHub } from './realtime.ts';

const isHttpUrl = (value: string): boolean => {
  try {
    const { protocol } = new URL(value);
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
};

/** Keeps the keys of a validated nested object that were present in the raw request body. */
function sentKeysOnly<T extends object>(parsed: T | undefined, rawBody: unknown, field: string): Partial<T> | undefined {
  if (parsed === undefined) return undefined;
  const sent = (rawBody as Record<string, unknown> | null)?.[field];
  const keys = sent !== null && typeof sent === 'object' ? new Set(Object.keys(sent)) : new Set<string>();
  return Object.fromEntries(Object.entries(parsed).filter(([key]) => keys.has(key))) as Partial<T>;
}

/** The core's own endpoints: profile, public configuration, catalog, health and the realtime stream. */
export function registerCoreRoutes(app: App, ctx: Ctx, hub: RealtimeHub): void {
  const { users, auth, content, features, registration, config } = ctx;

  app.get('/api/health', (c) => ok(c, { status: 'ok' as const, version: config.version, lessons: content.totals.lessons }));

  app.get('/api/config', (c) => {
    const mode = registration.mode();
    const body: PublicConfig = {
      // Until someone has registered, the first account (the admin) can always be created.
      registrationOpen: mode !== 'closed' || users.count() === 0,
      inviteOnly: mode === 'invite' && users.count() > 0,
      features: features.all(),
      library: { tracks: content.totals.tracks, lessons: content.totals.lessons },
    };
    return ok(c, body);
  });

  app.get('/api/catalog', (c) => {
    c.header('Cache-Control', 'public, max-age=60');
    return ok(c, content.catalog());
  });

  app.patch('/api/me', requireAuth, async (c) => {
    const me = authUser(c);
    const raw = await readJson(c);
    const input = validate(UpdateMeSchema, raw);
    // The schema fills defaults into partial objects; keep only what the client actually sent,
    // so changing one field of the business profile or the settings never resets the others.
    input.business = sentKeysOnly(input.business, raw, 'business');
    input.settings = sentKeysOnly(input.settings, raw, 'settings');
    if (input.avatarUrl && !isHttpUrl(input.avatarUrl)) {
      throw AppError.badRequest('avatarUrl: Use a link that starts with https://', [
        { path: ['avatarUrl'], message: 'Use a link that starts with https://', code: 'invalid_format' },
      ]);
    }
    return ok(c, users.toMe(users.update(me.id, input)));
  });

  const passwordChanges = ctx.rateLimit({
    name: 'core.password',
    limit: 10,
    windowMs: 60 * 60_000,
    message: 'Too many password attempts. Please try again later.',
  });
  app.post('/api/me/password', requireAuth, passwordChanges, async (c) => {
    const me = authUser(c);
    const input = await parseBody(c, ChangePasswordSchema);
    if (!(await auth.verifyPassword(me.id, input.currentPassword))) {
      throw AppError.badRequest('currentPassword: That is not your current password', [
        { path: ['currentPassword'], message: 'That is not your current password', code: 'custom' },
      ]);
    }
    await auth.setPassword(me.id, input.newPassword, c.get('session')?.id);
    return ok(c, {});
  });

  app.get('/api/users/:handle', requireAuth, (c) => {
    const handle = c.req.param('handle').toLowerCase();
    const user = HANDLE_RE.test(handle) ? users.getByHandle(handle) : null;
    if (!user || user.status !== 'active') throw AppError.notFound('Member not found');
    return ok(c, users.toPublic(user));
  });

  app.get('/api/stream', requireAuth, (c) => hub.open(authUser(c).id, c.req.raw.signal));
}
