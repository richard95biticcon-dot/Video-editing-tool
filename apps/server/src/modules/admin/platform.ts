import { isAbsolute, relative } from 'node:path';
import { type Page, type Role, type Tier, FREE_MODULES, TIERS, planFor, tierRank } from '@guild/shared';
import {
  type AdminOverview,
  type Announcement,
  type AuditEntry,
  type ContentHealth,
  type ContentReloadResult,
  type ContentTrackHealth,
  type PlatformSettings,
  type SignupDay,
  CONTENT_PROBLEM_LIMIT,
  CreateAnnouncementSchema,
  OVERVIEW_RANGES,
  RegistrationSchema,
} from '@guild/shared/admin';
import { z } from 'zod';
import {
  type App,
  type Ctx,
  PageQuerySchema,
  authUser,
  decodeCursor,
  newId,
  nowIso,
  ok,
  parseBody,
  parseQuery,
  requireRole,
  toPage,
} from '../../core/index.ts';
import { reportCounts } from './reports.ts';
import { type AdminTools, type AuditRow, AUDIT_COLUMNS } from './tools.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

const OverviewQuerySchema = z.object({
  days: z.coerce
    .number()
    .refine((value): value is (typeof OVERVIEW_RANGES)[number] => (OVERVIEW_RANGES as readonly number[]).includes(value), 'Choose 7, 30 or 90 days')
    .default(30),
});

const AuditListSchema = PageQuerySchema.extend({
  action: z.string().trim().max(80).default(''),
  actor: z.string().trim().max(64).default(''),
  targetType: z.string().trim().max(40).default(''),
  targetId: z.string().trim().max(80).default(''),
  q: z.string().trim().toLowerCase().max(100).default(''),
});

interface AnnouncementRow {
  id: string;
  title: string;
  body: string;
  link: string | null;
  min_tier: Tier;
  audience: number;
  created_by: string | null;
  created_at: string;
}

const ANNOUNCEMENT_COLUMNS = 'id, title, body, link, min_tier, audience, created_by, created_at';

const REGISTRATION_NAMES = { open: 'open to everyone', invite: 'invite only', closed: 'closed' } as const;

export function registerPlatformRoutes(app: App, ctx: Ctx, tools: AdminTools): void {
  const { db, bus, content, config, registration, features, realtime } = ctx;
  const adminOnly = requireRole('admin');

  // -------------------------------------------------------------------------
  // Overview
  // -------------------------------------------------------------------------

  app.get('/api/admin/overview', adminOnly, (c) => {
    const { days } = parseQuery(c, OverviewQuerySchema);
    const now = Date.now();
    const startOfToday = Date.parse(`${new Date(now).toISOString().slice(0, 10)}T00:00:00.000Z`);
    const from = startOfToday - (days - 1) * DAY_MS;
    const fromIso = new Date(from).toISOString();
    const previousIso = new Date(from - days * DAY_MS).toISOString();

    const perDay = new Map(
      db
        .all<{ day: string; n: number }>('SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS n FROM users WHERE created_at >= ? GROUP BY day', fromIso)
        .map((row) => [row.day, row.n]),
    );
    const signups: SignupDay[] = [];
    for (let i = 0; i < days; i++) {
      const date = new Date(from + i * DAY_MS).toISOString().slice(0, 10);
      signups.push({ date, count: perDay.get(date) ?? 0 });
    }
    const previous = db.get<{ n: number }>('SELECT COUNT(*) AS n FROM users WHERE created_at >= ? AND created_at < ?', previousIso, fromIso)?.n ?? 0;

    const byTier: Record<Tier, number> = { free: 0, pro: 0, elite: 0 };
    // An account its owner closed stays as an anonymised row; it is not a member any more and is counted apart.
    for (const row of db.all<{ tier: Tier; n: number }>("SELECT tier, COUNT(*) AS n FROM users WHERE status <> 'deleted' GROUP BY tier")) byTier[row.tier] = row.n;
    const byRole: Record<Role, number> = { member: 0, moderator: 0, admin: 0 };
    for (const row of db.all<{ role: Role; n: number }>("SELECT role, COUNT(*) AS n FROM users WHERE status <> 'deleted' GROUP BY role")) byRole[row.role] = row.n;
    const totals = db.get<{ total: number | null; suspended: number | null; closed: number | null; onboarded: number | null; active: number | null }>(
      `SELECT SUM(status <> 'deleted') AS total, SUM(status = 'suspended') AS suspended, SUM(status = 'deleted') AS closed,
              SUM(onboarded AND status <> 'deleted') AS onboarded, SUM(last_seen_at >= ? AND status <> 'deleted') AS active
         FROM users`,
      new Date(now - 7 * DAY_MS).toISOString(),
    );

    const body: AdminOverview = {
      generatedAt: new Date(now).toISOString(),
      members: {
        total: totals?.total ?? 0,
        byTier,
        byRole,
        suspended: totals?.suspended ?? 0,
        closed: totals?.closed ?? 0,
        onboarded: totals?.onboarded ?? 0,
        activeLast7Days: totals?.active ?? 0,
        online: realtime.onlineUserIds().length,
      },
      signups,
      signupTotals: { current: signups.reduce((sum, day) => sum + day.count, 0), previous },
      stats: ctx.stats.collect(),
      reports: reportCounts(ctx),
      platform: {
        version: config.version,
        registration: registration.mode(),
        features: features.all(),
        contentProblems: content.problems.length,
      },
    };
    return ok(c, body);
  });

  // -------------------------------------------------------------------------
  // Platform settings
  // -------------------------------------------------------------------------

  const settingsBody = (): PlatformSettings => {
    const mode = registration.mode();
    return {
      registration: { mode, configured: config.registration, overridden: mode !== config.registration },
      features: features.all(),
      server: {
        version: config.version,
        environment: config.env,
        publicUrl: config.publicUrl,
        publicUrlConfigured: config.publicUrlConfigured,
        standalone: config.standalone,
        adminEmail: config.adminEmail,
      },
    };
  };

  app.get('/api/admin/settings', adminOnly, (c) => ok(c, settingsBody()));

  app.put('/api/admin/settings/registration', adminOnly, async (c) => {
    const me = authUser(c);
    const { mode } = await parseBody(c, RegistrationSchema);
    const before = registration.mode();
    // Choosing the configured default clears the override, so a later change of the configuration takes effect.
    registration.setMode(mode === config.registration ? null : mode);
    const after = registration.mode();
    if (before !== after) {
      tools.audit(me, 'registration_changed', 'setting', 'registration', `Changed registration from ${REGISTRATION_NAMES[before]} to ${REGISTRATION_NAMES[after]}`);
    }
    return ok(c, settingsBody());
  });

  // -------------------------------------------------------------------------
  // Announcements
  // -------------------------------------------------------------------------

  const toAnnouncements = (rows: AnnouncementRow[]): Announcement[] => {
    const authors = tools.refs(rows.map((row) => row.created_by));
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      body: row.body,
      link: row.link,
      minTier: row.min_tier,
      audience: row.audience,
      createdBy: row.created_by ? (authors.get(row.created_by) ?? null) : null,
      createdAt: row.created_at,
    }));
  };

  app.get('/api/admin/announcements', adminOnly, (c) => {
    const query = parseQuery(c, PageQuerySchema);
    const before = decodeCursor(query.cursor, z.object({ id: z.string() }))?.id ?? null;
    const rows = db.all<AnnouncementRow>(
      `SELECT ${ANNOUNCEMENT_COLUMNS} FROM admin_announcements WHERE (? IS NULL OR id < ?) ORDER BY id DESC LIMIT ?`,
      before,
      before,
      query.limit + 1,
    );
    const page = toPage(rows, query.limit, (last) => ({ id: last.id }));
    const body: Page<Announcement> = { items: toAnnouncements(page.items), nextCursor: page.nextCursor };
    return ok(c, body);
  });

  app.post(
    '/api/admin/announcements',
    adminOnly,
    ctx.rateLimit({ name: 'admin.announcements', limit: 20, windowMs: 60 * 60_000, message: 'That is a lot of announcements for one hour. Please wait before sending another.' }),
    async (c) => {
      const me = authUser(c);
      const input = await parseBody(c, CreateAnnouncementSchema);
      const link = input.link ? input.link : null;
      const eligible = TIERS.filter((tier) => tierRank(tier) >= tierRank(input.minTier));
      const audience =
        db.get<{ n: number }>(
          `SELECT COUNT(*) AS n FROM users WHERE status = 'active' AND tier IN (${eligible.map(() => '?').join(', ')})`,
          ...eligible,
        )?.n ?? 0;

      const row: AnnouncementRow = {
        id: newId(),
        title: input.title,
        body: input.body,
        link,
        min_tier: input.minTier,
        audience,
        created_by: me.id,
        created_at: nowIso(),
      };
      db.run(
        `INSERT INTO admin_announcements (${ANNOUNCEMENT_COLUMNS}) VALUES (:id, :title, :body, :link, :min_tier, :audience, :created_by, :created_at)`,
        { ...row },
      );
      // After the write: whoever delivers it (notifications, email) reads a committed announcement.
      bus.emit('announcement.created', { title: row.title, body: row.body, link, minTier: row.min_tier });
      const to = input.minTier === 'free' ? 'every member' : `${planFor(input.minTier).name} members and above`;
      tools.audit(me, 'announcement_sent', 'announcement', row.id, `Sent the announcement "${row.title}" to ${to}`);
      const [announcement] = toAnnouncements([row]);
      return ok(c, announcement, 201);
    },
  );

  // -------------------------------------------------------------------------
  // Content health
  // -------------------------------------------------------------------------

  const relativeFile = (file: string): string => {
    if (!isAbsolute(file)) return file;
    const rel = relative(config.contentDir, file);
    return rel === '' || rel.startsWith('..') ? file : rel.split('\\').join('/');
  };

  app.get('/api/admin/content', adminOnly, (c) => {
    // Read from ctx.content on every request: the library changes whenever it is reloaded.
    const tracks: ContentTrackHealth[] = content.tracks.map((track) => {
      const published = new Set(track.lessons.map((lesson) => lesson.slug));
      return {
        id: track.id,
        title: track.title,
        category: track.category,
        hasCurriculum: track.curriculum !== null,
        planned: track.planned.length,
        published: track.lessons.length,
        missing: track.planned.filter((lesson) => !published.has(lesson.slug)).length,
        freeLessons: track.lessons.filter((lesson) => lesson.module <= FREE_MODULES).length,
        minutes: track.lessons.reduce((sum, lesson) => sum + lesson.minutes, 0),
      };
    });
    const body: ContentHealth = {
      loadedAt: content.loadedAt,
      revision: content.revision,
      totals: { ...content.totals, planned: tracks.reduce((sum, track) => sum + track.planned, 0) },
      tracks,
      problems: content.problems.slice(0, CONTENT_PROBLEM_LIMIT).map((problem) => ({ file: relativeFile(problem.file), errors: problem.errors.slice(0, 20) })),
      problemCount: content.problems.length,
    };
    return ok(c, body);
  });

  app.post('/api/admin/content/reload', adminOnly, ctx.rateLimit({ name: 'admin.content_reload', limit: 12, windowMs: 60_000 }), async (c) => {
    const me = authUser(c);
    // Track by track, yielding to other requests in between: a full library takes a while to parse.
    const result: ContentReloadResult = await content.reloadAsync();
    tools.audit(
      me,
      'content_reloaded',
      'content',
      null,
      result.ok
        ? `Reloaded the library: ${result.lessons} lessons in ${result.tracks} tracks, ${result.problems} files with problems`
        : `Tried to reload the library, which failed: ${result.error ?? 'unknown error'}`,
    );
    return ok(c, result);
  });

  // -------------------------------------------------------------------------
  // Audit log
  // -------------------------------------------------------------------------

  app.get('/api/admin/audit', adminOnly, (c) => {
    const query = parseQuery(c, AuditListSchema);
    const before = decodeCursor(query.cursor, z.object({ id: z.string() }))?.id ?? null;
    // "billing." matches every action of that module; anything else is an exact action name.
    const prefix = query.action.endsWith('.');
    const rows = db.all<AuditRow>(
      `SELECT ${AUDIT_COLUMNS} FROM admin_audit
        WHERE (:action = '' OR (:prefix = 1 AND substr(action, 1, length(:action)) = :action) OR (:prefix = 0 AND action = :action))
          AND (:actor = '' OR actor_id = :actor)
          AND (:targetType = '' OR target_type = :targetType)
          AND (:targetId = '' OR target_id = :targetId)
          AND (:q = '' OR instr(lower(summary), :q) > 0 OR instr(lower(actor_name), :q) > 0)
          AND (:before IS NULL OR id < :before)
        ORDER BY id DESC LIMIT :limit`,
      { action: query.action, prefix, actor: query.actor, targetType: query.targetType, targetId: query.targetId, q: query.q, before, limit: query.limit + 1 },
    );
    const page = toPage(rows, query.limit, (last) => ({ id: last.id }));
    const body: Page<AuditEntry> = { items: tools.toAuditEntries(page.items), nextCursor: page.nextCursor };
    return ok(c, body);
  });
}
