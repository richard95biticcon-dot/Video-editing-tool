import type { Page } from '@guild/shared';
import {
  type Report,
  type ReportAction,
  type ReportCounts,
  type ReportReceipt,
  type ReportStatus,
  type ReportTargetType,
  CloseReportSchema,
  CreateReportSchema,
  REPORT_LIST_STATUSES,
  REPORT_TARGET_TYPES,
  ReportNoteSchema,
} from '@guild/shared/admin';
import { z } from 'zod';
import {
  type App,
  type AppContext,
  type Ctx,
  type User,
  AppError,
  PageQuerySchema,
  authUser,
  decodeCursor,
  newId,
  nowIso,
  ok,
  parseBody,
  parseQuery,
  requireAuth,
  requireRole,
  toPage,
} from '../../core/index.ts';
import type { AdminTools } from './tools.ts';

interface ReportRow {
  id: string;
  reporter_id: string | null;
  target_type: ReportTargetType;
  target_id: string;
  reason: string;
  status: ReportStatus;
  note: string;
  action: ReportAction | null;
  closed_by: string | null;
  closed_at: string | null;
  created_at: string;
}

const REPORT_COLUMNS = 'id, reporter_id, target_type, target_id, reason, status, note, action, closed_by, closed_at, created_at';

const ReportListSchema = PageQuerySchema.extend({
  status: z.enum(REPORT_LIST_STATUSES).default('open'),
  targetType: z.enum(REPORT_TARGET_TYPES).optional(),
});

const TARGET_NAMES: Record<ReportTargetType, string> = { post: 'post', comment: 'comment', user: 'member' };

export function registerReportRoutes(app: App, ctx: Ctx, tools: AdminTools): void {
  const { db, users, bus } = ctx;
  const staffOnly = requireRole('moderator');

  const toReports = (rows: ReportRow[]): Report[] => {
    const people = users.getMany(
      rows.flatMap((row) => [row.reporter_id, row.closed_by, row.target_type === 'user' ? row.target_id : null]).filter((id): id is string => id !== null),
    );
    const ref = (id: string | null) => {
      const user = id ? people.get(id) : undefined;
      return user ? tools.toRef(user) : null;
    };
    const counts = new Map<string, { total: number; open: number }>();
    const countFor = (row: ReportRow) => {
      const key = `${row.target_type}:${row.target_id}`;
      let count = counts.get(key);
      if (!count) {
        const found = db.get<{ total: number; open: number | null }>(
          `SELECT COUNT(*) AS total, SUM(status = 'open') AS open FROM admin_reports WHERE target_type = ? AND target_id = ?`,
          row.target_type,
          row.target_id,
        );
        count = { total: found?.total ?? 0, open: found?.open ?? 0 };
        counts.set(key, count);
      }
      return count;
    };
    return rows.map((row) => {
      const target = row.target_type === 'user' ? people.get(row.target_id) : undefined;
      const count = countFor(row);
      return {
        id: row.id,
        targetType: row.target_type,
        targetId: row.target_id,
        targetUser: target ? { ...tools.toRef(target), status: target.status, role: target.role } : null,
        reason: row.reason,
        status: row.status,
        reporter: ref(row.reporter_id),
        reportsOnTarget: count.total,
        openOnTarget: count.open,
        note: row.note,
        action: row.action,
        closedBy: ref(row.closed_by),
        closedAt: row.closed_at,
        createdAt: row.created_at,
      };
    });
  };

  const requireReport = (id: string): ReportRow => {
    const row = db.get<ReportRow>(`SELECT ${REPORT_COLUMNS} FROM admin_reports WHERE id = ?`, id);
    if (!row) throw AppError.notFound('Report not found');
    return row;
  };

  const one = (id: string): Report => {
    const [report] = toReports([requireReport(id)]);
    if (!report) throw AppError.notFound('Report not found');
    return report;
  };

  // -------------------------------------------------------------------------
  // Any member: file a report
  // -------------------------------------------------------------------------

  app.post(
    '/api/reports',
    requireAuth,
    ctx.rateLimit({ name: 'admin.reports', limit: 20, windowMs: 60 * 60_000, message: 'You have sent a lot of reports. Please try again in a while.' }),
    async (c) => {
      const me = authUser(c);
      const input = await parseBody(c, CreateReportSchema);

      let targetId = input.targetId;
      if (input.targetType === 'user') {
        // Posts and comments belong to the community module; members are the one target this module can check.
        const target = users.getById(input.targetId) ?? users.getByHandle(input.targetId.replace(/^@/, ''));
        if (!target) throw AppError.notFound('Member not found');
        if (target.id === me.id) throw AppError.badRequest('You cannot report yourself');
        targetId = target.id;
      }

      // Reporting the same thing again while the first report is still open adds nothing for the moderators.
      const existing = db.get<{ id: string }>(
        `SELECT id FROM admin_reports WHERE reporter_id = ? AND target_type = ? AND target_id = ? AND status = 'open'`,
        me.id,
        input.targetType,
        targetId,
      );
      if (existing) {
        const repeat: ReportReceipt = { id: existing.id, status: 'open', created: false };
        return ok(c, repeat);
      }

      const id = newId();
      db.run(
        'INSERT INTO admin_reports (id, reporter_id, target_type, target_id, reason, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        id,
        me.id,
        input.targetType,
        targetId,
        input.reason,
        nowIso(),
      );
      tools.notifyStaff({ type: 'admin.report_created', data: { id, targetType: input.targetType } });
      const receipt: ReportReceipt = { id, status: 'open', created: true };
      return ok(c, receipt, 201);
    },
  );

  // -------------------------------------------------------------------------
  // Moderators and admins: the queue
  // -------------------------------------------------------------------------

  app.get('/api/admin/reports', staffOnly, (c) => {
    const query = parseQuery(c, ReportListSchema);
    const before = decodeCursor(query.cursor, z.object({ id: z.string() }))?.id ?? null;
    const rows = db.all<ReportRow>(
      `SELECT ${REPORT_COLUMNS} FROM admin_reports
        WHERE (:status = 'all' OR status = :status)
          AND (:targetType IS NULL OR target_type = :targetType)
          AND (:before IS NULL OR id < :before)
        ORDER BY id DESC LIMIT :limit`,
      { status: query.status, targetType: query.targetType ?? null, before, limit: query.limit + 1 },
    );
    const page = toPage(rows, query.limit, (last) => ({ id: last.id }));
    const body: Page<Report> = { items: toReports(page.items), nextCursor: page.nextCursor };
    return ok(c, body);
  });

  app.get('/api/admin/reports/counts', staffOnly, (c) => ok(c, reportCounts(ctx)));

  const close = async (c: AppContext, id: string, status: 'resolved' | 'dismissed'): Promise<Response> => {
    const me = authUser(c);
    const row = requireReport(id);
    const input = await parseBody(c, CloseReportSchema);
    if (row.status !== 'open') {
      // Deleting a reported post or comment resolves its reports by itself (see closeOpenReports). A moderator
      // who removed it and then records "content removed" is stating the outcome the report already has: that
      // is a success, not a conflict, and their note is kept. Any other second decision is refused.
      const sameOutcome = status === 'resolved' && row.status === 'resolved' && row.action === 'content_removed' && input.action === 'content_removed';
      if (!sameOutcome) throw AppError.conflict('This report is already closed');
      if (input.note !== '' && !row.note.includes(input.note)) {
        db.run(`UPDATE admin_reports SET note = CASE WHEN note = '' THEN :note ELSE note || char(10) || :note END WHERE id = :id`, { note: input.note, id: row.id });
      }
      return ok(c, one(row.id));
    }

    const action: ReportAction | null = status === 'resolved' ? input.action : null;
    const closed = db.run(
      `UPDATE admin_reports SET status = :status, note = :note, action = :action, closed_by = :by, closed_at = :now
        WHERE status = 'open' AND (id = :id OR (:all = 1 AND target_type = :targetType AND target_id = :targetId))`,
      {
        status,
        note: input.note,
        action,
        by: me.id,
        now: nowIso(),
        id: row.id,
        all: input.applyToTarget,
        targetType: row.target_type,
        targetId: row.target_id,
      },
    ).changes;

    const what = `${closed === 1 ? 'a report' : `${closed} reports`} about ${describeTarget(row, users.getById(row.target_id))}`;
    tools.audit(me, `report_${status}`, row.target_type, row.target_id, `${status === 'resolved' ? 'Resolved' : 'Dismissed'} ${what}${input.note ? `: ${input.note}` : ''}`);
    tools.notifyStaff({ type: 'admin.report_updated', data: { id: row.id, status } });
    return ok(c, one(row.id));
  };

  app.post('/api/admin/reports/:id/resolve', staffOnly, (c) => close(c, c.req.param('id'), 'resolved'));
  app.post('/api/admin/reports/:id/dismiss', staffOnly, (c) => close(c, c.req.param('id'), 'dismissed'));

  app.post('/api/admin/reports/:id/reopen', staffOnly, (c) => {
    const me = authUser(c);
    const row = requireReport(c.req.param('id'));
    if (row.status === 'open') throw AppError.conflict('This report is already open');
    db.run(`UPDATE admin_reports SET status = 'open', action = NULL, closed_by = NULL, closed_at = NULL WHERE id = ?`, row.id);
    tools.audit(me, 'report_reopened', row.target_type, row.target_id, `Reopened a report about ${describeTarget(row, users.getById(row.target_id))}`);
    tools.notifyStaff({ type: 'admin.report_updated', data: { id: row.id, status: 'open' } });
    return ok(c, one(row.id));
  });

  app.patch('/api/admin/reports/:id', staffOnly, async (c) => {
    const row = requireReport(c.req.param('id'));
    const { note } = await parseBody(c, ReportNoteSchema);
    db.run('UPDATE admin_reports SET note = ? WHERE id = ?', note, row.id);
    return ok(c, one(row.id));
  });

  // -------------------------------------------------------------------------
  // The reported thing went away: nothing is left to decide
  // -------------------------------------------------------------------------

  /**
   * Resolves every open report about something that no longer exists, so the queue never holds a report a
   * moderator could only dismiss without seeing what it was about. `closedBy` is the staff member whose
   * action removed it, or null when nobody on the team did (the author deleted it, a member left).
   */
  const closeOpenReports = (targetType: ReportTargetType, targetId: string, action: ReportAction, why: string, closedBy: User | null): void => {
    const note = `Closed automatically: ${why}.`;
    const closed = db.run(
      `UPDATE admin_reports
          SET status = 'resolved', action = :action, closed_by = :by, closed_at = :now,
              note = CASE WHEN note = '' THEN :note ELSE note || char(10) || :note END
        WHERE status = 'open' AND target_type = :targetType AND target_id = :targetId`,
      { action, by: closedBy?.id ?? null, now: nowIso(), note, targetType, targetId },
    ).changes;
    if (closed === 0) return;
    const what = `${closed === 1 ? 'a report' : `${closed} reports`} about ${describeTarget({ target_type: targetType, target_id: targetId }, null)}`;
    tools.audit(closedBy, 'report_resolved', targetType, targetId, `Resolved ${what}: ${why}`);
    tools.notifyStaff({ type: 'admin.report_updated', data: { targetType, targetId, status: 'resolved' } });
  };

  const contentDeleted = (targetType: 'post' | 'comment', targetId: string, authorId: string, deletedBy: string): void => {
    const thing = TARGET_NAMES[targetType];
    if (deletedBy === authorId) {
      closeOpenReports(targetType, targetId, 'content_removed', `the author deleted the ${thing}`, null);
      return;
    }
    // Only a member of the team is named as the one who closed the reports. Anyone else who caused the
    // deletion did so from their own side (a comment goes when the author of its post deletes the post).
    const remover = users.getById(deletedBy);
    if (remover && remover.role !== 'member') {
      closeOpenReports(targetType, targetId, 'content_removed', `${remover.name} removed the ${thing}`, remover);
      return;
    }
    closeOpenReports(targetType, targetId, 'content_removed', targetType === 'comment' ? 'the comment was deleted together with its post' : 'the post was deleted', null);
  };

  bus.on('post.deleted', ({ postId, authorId, deletedBy }) => contentDeleted('post', postId, authorId, deletedBy));
  bus.on('comment.deleted', ({ commentId, authorId, deletedBy }) => contentDeleted('comment', commentId, authorId, deletedBy));
  bus.on('user.deleted', ({ userId }) => closeOpenReports('user', userId, 'none', 'the member closed their account', null));
}

function describeTarget(row: Pick<ReportRow, 'target_type' | 'target_id'>, member: User | null): string {
  if (row.target_type === 'user' && member) return `the member ${member.name} (@${member.handle})`;
  return `the ${TARGET_NAMES[row.target_type]} ${row.target_id}`;
}

export function reportCounts(ctx: Ctx): ReportCounts {
  const counts: ReportCounts = { open: 0, resolved: 0, dismissed: 0 };
  for (const row of ctx.db.all<{ status: ReportStatus; n: number }>('SELECT status, COUNT(*) AS n FROM admin_reports GROUP BY status')) {
    counts[row.status] = row.n;
  }
  return counts;
}
