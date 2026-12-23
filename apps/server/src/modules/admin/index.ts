import { defineModule, isoFromNow, newId, nowIso } from '../../core/index.ts';
import { registerMemberRoutes } from './members.ts';
import { registerPlatformRoutes } from './platform.ts';
import { registerReportRoutes } from './reports.ts';
import { createAdminTools } from './tools.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

export default defineModule({
  name: 'admin',

  migrations: [
    {
      id: 'admin-001-init',
      sql: `
        CREATE TABLE admin_reports (
          id          TEXT PRIMARY KEY,
          reporter_id TEXT REFERENCES users (id) ON DELETE SET NULL,
          target_type TEXT NOT NULL CHECK (target_type IN ('post', 'comment', 'user')),
          target_id   TEXT NOT NULL,
          reason      TEXT NOT NULL,
          status      TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
          note        TEXT NOT NULL DEFAULT '',
          action      TEXT,
          closed_by   TEXT REFERENCES users (id) ON DELETE SET NULL,
          closed_at   TEXT,
          created_at  TEXT NOT NULL
        );
        CREATE INDEX admin_reports_by_status ON admin_reports (status, id);
        CREATE INDEX admin_reports_by_target ON admin_reports (target_type, target_id);
        CREATE INDEX admin_reports_by_reporter ON admin_reports (reporter_id, target_type, target_id);

        -- The audit log outlives accounts: the actor is kept by id and by the name they had at the time.
        CREATE TABLE admin_audit (
          id          TEXT PRIMARY KEY,
          actor_id    TEXT,
          actor_name  TEXT NOT NULL DEFAULT '',
          action      TEXT NOT NULL,
          target_type TEXT,
          target_id   TEXT,
          summary     TEXT NOT NULL,
          created_at  TEXT NOT NULL
        );
        CREATE INDEX admin_audit_by_action ON admin_audit (action, id);
        CREATE INDEX admin_audit_by_target ON admin_audit (target_type, target_id, id);
        CREATE INDEX admin_audit_by_actor ON admin_audit (actor_id, id);

        CREATE TABLE admin_announcements (
          id         TEXT PRIMARY KEY,
          title      TEXT NOT NULL,
          body       TEXT NOT NULL,
          link       TEXT,
          min_tier   TEXT NOT NULL CHECK (min_tier IN ('free', 'pro', 'elite')),
          audience   INTEGER NOT NULL DEFAULT 0,
          created_by TEXT REFERENCES users (id) ON DELETE SET NULL,
          created_at TEXT NOT NULL
        );
      `,
    },
  ],

  register(app, ctx) {
    const { db, bus } = ctx;
    const tools = createAdminTools(ctx);

    // The one way into the audit log: this module's own actions and those other modules announce.
    bus.on('admin.action', (entry) => tools.writeAudit(entry));

    registerReportRoutes(app, ctx, tools);
    registerMemberRoutes(app, ctx, tools);
    registerPlatformRoutes(app, ctx, tools);

    ctx.stats.register('admin', () => {
      const weekAgo = isoFromNow(-7 * DAY_MS);
      const count = (sql: string, ...params: string[]): number => db.get<{ n: number }>(sql, ...params)?.n ?? 0;
      return {
        openReports: count("SELECT COUNT(*) AS n FROM admin_reports WHERE status = 'open'"),
        reportsLast7Days: count('SELECT COUNT(*) AS n FROM admin_reports WHERE created_at >= ?', weekAgo),
        actionsLast7Days: count('SELECT COUNT(*) AS n FROM admin_audit WHERE created_at >= ?', weekAgo),
        announcements: count('SELECT COUNT(*) AS n FROM admin_announcements'),
      };
    });
  },

  /** A welcome announcement and two reports to practise on, all clearly marked as demo content. */
  seed(ctx) {
    const { db, bus, users } = ctx;
    const tools = createAdminTools(ctx);
    const admin = users.getByEmail('admin@demo.example.com');

    const title = 'Demo announcement: welcome to the demo community';
    if (!db.get('SELECT 1 AS found FROM admin_announcements WHERE title = ?', title)) {
      const body =
        'This announcement was created by the seed command so you can see how broadcasts look. ' +
        'Admins write real ones under Admin, Settings. Demo members, posts and codes are sample data and can be removed at any time.';
      const audience = db.get<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE status = 'active'")?.n ?? 0;
      const id = newId();
      db.run(
        `INSERT INTO admin_announcements (id, title, body, link, min_tier, audience, created_by, created_at) VALUES (?, ?, ?, ?, 'free', ?, ?, ?)`,
        id,
        title,
        body,
        '/learn',
        audience,
        admin?.id ?? null,
        nowIso(),
      );
      bus.emit('announcement.created', { title, body, link: '/learn', minTier: 'free' });
      tools.audit(admin, 'announcement_sent', 'announcement', id, `Sent the announcement "${title}" to every member (seed command)`);
    }

    // Two members flagged the demo account that never finished setting up, so the moderation queue is not empty.
    const reported = users.getByEmail('jo@demo.example.com');
    const reports = [
      { reporter: users.getByEmail('sam@demo.example.com'), reason: 'Demo report from the seed command: this profile looks unfinished. Use it to try resolving a report.' },
      { reporter: users.getByEmail('priya@demo.example.com'), reason: 'Demo report from the seed command: a second report about the same member, to show how they are grouped.' },
    ];
    for (const { reporter, reason } of reports) {
      if (!reported || !reporter) continue;
      if (db.get(`SELECT 1 AS found FROM admin_reports WHERE reporter_id = ? AND target_type = 'user' AND target_id = ?`, reporter.id, reported.id)) continue;
      db.run(
        `INSERT INTO admin_reports (id, reporter_id, target_type, target_id, reason, created_at) VALUES (?, ?, 'user', ?, ?, ?)`,
        newId(),
        reporter.id,
        reported.id,
        reason,
        nowIso(),
      );
    }
  },
});
