import {
  ChangeEmailSchema,
  ChangePasswordSchema,
  HANDLE_RE,
  LEGAL_DOCS,
  type LegalDoc,
  type PasswordResetLink,
  type PublicConfig,
  UpdateMeSchema,
  UpdateSiteSchema,
} from '@guild/shared';
import { type Bootstrap, authUser, requireAuth, requireRole } from './auth.ts';
import type { Ctx } from './ctx.ts';
import { AppError } from './errors.ts';
import { type App, ok, parseBody, readJson, validate } from './http.ts';
import type { RealtimeHub } from './realtime.ts';
import { createSite } from './site.ts';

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

/**
 * The core's own endpoints: profile, public configuration, site settings and legal documents, account
 * recovery by an admin, catalog, health and the realtime stream.
 */
export function registerCoreRoutes(app: App, ctx: Ctx, hub: RealtimeHub, bootstrap: Bootstrap): void {
  const { users, auth, bus, content, features, registration, config } = ctx;
  const site = createSite(config, ctx.settings);

  app.get('/api/health', (c) => ok(c, { status: 'ok' as const, version: config.version, lessons: content.totals.lessons }));

  app.get('/api/config', (c) => {
    const mode = registration.mode();
    // Until the platform has its founder, the account that founds it (the admin) can always be created.
    const founding = bootstrap.pending();
    const body: PublicConfig = {
      registrationOpen: mode !== 'closed' || founding,
      inviteOnly: mode === 'invite' && !founding,
      features: features.all(),
      library: { tracks: content.totals.tracks, lessons: content.totals.lessons },
      publicUrl: config.publicUrlConfigured ? config.publicUrl : null,
      supportEmail: site.supportEmail(),
      legal: site.published(),
    };
    if (bootstrap.setupRequired()) body.setupRequired = true;
    return ok(c, body);
  });

  // --- Site settings and legal documents ---------------------------------------------------------------

  app.get('/api/site', requireRole('admin'), (c) => ok(c, site.settings()));

  app.put('/api/site', requireRole('admin'), async (c) => {
    const me = authUser(c);
    const changed = site.update(await parseBody(c, UpdateSiteSchema));
    if (changed.length > 0) {
      const names: Record<string, string> = { supportEmail: 'the support address', terms: 'the Terms', privacy: 'the Privacy policy' };
      bus.emit('admin.action', {
        actorId: me.id,
        action: 'core.site_updated',
        targetType: 'site',
        targetId: null,
        summary: `Updated ${changed.map((name) => names[name] ?? name).join(', ')}`,
      });
    }
    return ok(c, site.settings());
  });

  app.get('/api/legal/:doc', (c) => {
    const doc = c.req.param('doc');
    const published = (LEGAL_DOCS as readonly string[]).includes(doc) ? site.legal(doc as LegalDoc) : null;
    if (!published) throw AppError.notFound('This document has not been published yet');
    return ok(c, published);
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

  // --- What only an admin can do for a member ------------------------------------------------------------

  const resetLinks = ctx.rateLimit({ name: 'core.password_reset', limit: 60, windowMs: 60 * 60_000 });
  app.post('/api/users/:userId/password-reset', requireRole('admin'), resetLinks, (c) => {
    const me = authUser(c);
    const member = users.getById(c.req.param('userId'));
    if (!member || member.status === 'deleted') throw AppError.notFound('Member not found');
    const { token, expiresAt } = auth.createPasswordReset(member.id, me.id);
    // Without PUBLIC_URL the address the admin is using right now is the best one to hand out.
    const origin = config.publicUrlConfigured ? config.publicUrl : new URL(c.req.url).origin;
    const body: PasswordResetLink = { url: `${origin}/reset/${token}`, expiresAt };
    bus.emit('admin.action', {
      actorId: me.id,
      action: 'core.password_reset_issued',
      targetType: 'user',
      targetId: member.id,
      summary: `Issued a password reset link for @${member.handle}`,
    });
    return ok(c, body);
  });

  app.patch('/api/users/:userId/email', requireRole('admin'), async (c) => {
    const me = authUser(c);
    const member = users.getById(c.req.param('userId'));
    if (!member || member.status === 'deleted') throw AppError.notFound('Member not found');
    const { email } = await parseBody(c, ChangeEmailSchema);
    const updated = users.setEmail(member.id, email);
    if (updated.email !== member.email) {
      bus.emit('admin.action', {
        actorId: me.id,
        action: 'core.email_changed',
        targetType: 'user',
        targetId: member.id,
        summary: `Changed the email address of @${member.handle}`,
      });
    }
    return ok(c, users.toPublic(updated));
  });

  app.get('/api/stream', requireAuth, (c) => hub.open(authUser(c).id, c.req.raw.signal, c.get('session')?.id));
}
