import { type Page, ROLES, TIERS, planFor, tierRank } from '@guild/shared';
import {
  type AdminMember,
  type AdminMemberDetail,
  type AdminSession,
  ChangeCreditsSchema,
  ChangeRoleSchema,
  ChangeTierSchema,
  MEMBER_SORTS,
  MEMBER_STATUSES,
  SuspendSchema,
} from '@guild/shared/admin';
import { z } from 'zod';
import {
  type App,
  type Ctx,
  type User,
  AppError,
  PageQuerySchema,
  authUser,
  decodeCursor,
  nowIso,
  ok,
  parseBody,
  parseQuery,
  requireRole,
  toPage,
} from '../../core/index.ts';
import { type AdminTools, type AuditRow, AUDIT_COLUMNS } from './tools.ts';

const MemberListSchema = PageQuerySchema.extend({
  q: z.string().trim().toLowerCase().max(100).default(''),
  tier: z.enum(TIERS).optional(),
  role: z.enum(ROLES).optional(),
  status: z.enum(MEMBER_STATUSES).optional(),
  sort: z.enum(MEMBER_SORTS).default('newest'),
});

const IdCursorSchema = z.object({ id: z.string() });
const ActivityCursorSchema = z.object({ seen: z.string(), id: z.string() });

interface ListRow {
  id: string;
  seen: string;
}

const FILTERS = `(:q = '' OR instr(lower(name), :q) > 0 OR instr(lower(handle), :q) > 0 OR instr(lower(email), :q) > 0)
  AND (:tier IS NULL OR tier = :tier)
  AND (:role IS NULL OR role = :role)
  AND (:status IS NULL OR status = :status)`;

export function toAdminMember(user: User): AdminMember {
  return {
    id: user.id,
    email: user.email,
    handle: user.handle,
    name: user.name,
    avatarUrl: user.avatarUrl,
    role: user.role,
    tier: user.tier,
    status: user.status,
    xp: user.xp,
    level: user.level,
    aiCredits: user.aiCredits,
    onboarded: user.onboarded,
    createdAt: user.createdAt,
    lastSeenAt: user.lastSeenAt,
  };
}

export function registerMemberRoutes(app: App, ctx: Ctx, tools: AdminTools): void {
  const { db, users, auth, realtime } = ctx;
  const log = ctx.log.child('admin');
  const adminOnly = requireRole('admin');

  const requireMember = (id: string): User => {
    const user = users.getById(id);
    if (!user) throw AppError.notFound('Member not found');
    return user;
  };

  /** A closed account is a record, not a member: nothing about it can be changed any more. */
  const requireOpenAccount = (id: string): User => {
    const user = requireMember(id);
    if (user.status === 'deleted') throw AppError.conflict('This account was closed by its owner. It cannot be changed or reopened.');
    return user;
  };

  app.get('/api/admin/members', adminOnly, (c) => {
    const query = parseQuery(c, MemberListSchema);
    const filters = { q: query.q, tier: query.tier ?? null, role: query.role ?? null, status: query.status ?? null, limit: query.limit + 1 };

    // Only ids are read here; the members themselves come from ctx.users, which never exposes the password hash.
    let rows: ListRow[];
    if (query.sort === 'recently_active') {
      const cursor = decodeCursor(query.cursor, ActivityCursorSchema);
      rows = db.all<ListRow>(
        `SELECT id, COALESCE(last_seen_at, '') AS seen FROM users
          WHERE ${FILTERS}
            AND (:seen IS NULL OR COALESCE(last_seen_at, '') < :seen OR (COALESCE(last_seen_at, '') = :seen AND id < :after))
          ORDER BY seen DESC, id DESC LIMIT :limit`,
        { ...filters, seen: cursor?.seen ?? null, after: cursor?.id ?? null },
      );
    } else {
      const after = decodeCursor(query.cursor, IdCursorSchema)?.id ?? null;
      const newest = query.sort === 'newest';
      rows = db.all<ListRow>(
        `SELECT id, '' AS seen FROM users
          WHERE ${FILTERS} AND (:after IS NULL OR id ${newest ? '<' : '>'} :after)
          ORDER BY id ${newest ? 'DESC' : 'ASC'} LIMIT :limit`,
        { ...filters, after },
      );
    }

    const page = toPage(rows, query.limit, (last) => (query.sort === 'recently_active' ? { seen: last.seen, id: last.id } : { id: last.id }));
    const found = users.getMany(page.items.map((row) => row.id));
    const items: AdminMember[] = [];
    for (const row of page.items) {
      const user = found.get(row.id);
      if (user) items.push(toAdminMember(user));
    }
    const body: Page<AdminMember> = { items, nextCursor: page.nextCursor };
    return ok(c, body);
  });

  app.get('/api/admin/members/:id', adminOnly, (c) => {
    const member = requireMember(c.req.param('id'));
    const currentSessionId = c.get('session')?.id ?? null;
    const sessions: AdminSession[] = db
      .all<{ id: string; user_agent: string; created_at: string; refreshed_at: string; expires_at: string }>(
        `SELECT id, user_agent, created_at, refreshed_at, expires_at FROM sessions
          WHERE user_id = ? AND expires_at > ? ORDER BY refreshed_at DESC, id DESC LIMIT 20`,
        member.id,
        nowIso(),
      )
      .map((row) => ({
        id: row.id,
        userAgent: row.user_agent,
        createdAt: row.created_at,
        lastUsedAt: row.refreshed_at,
        expiresAt: row.expires_at,
        current: row.id === currentSessionId,
      }));
    const against = db.get<{ total: number; open: number | null }>(
      `SELECT COUNT(*) AS total, SUM(status = 'open') AS open FROM admin_reports WHERE target_type = 'user' AND target_id = ?`,
      member.id,
    );
    const filed = db.get<{ n: number }>('SELECT COUNT(*) AS n FROM admin_reports WHERE reporter_id = ?', member.id)?.n ?? 0;
    const history = db.all<AuditRow>(
      `SELECT ${AUDIT_COLUMNS} FROM admin_audit WHERE target_type = 'user' AND target_id = ? ORDER BY id DESC LIMIT 20`,
      member.id,
    );

    const body: AdminMemberDetail = {
      ...toAdminMember(member),
      headline: member.headline,
      bio: member.bio,
      streak: member.streak,
      business: member.business,
      sessions,
      reports: { against: against?.total ?? 0, openAgainst: against?.open ?? 0, filed },
      history: tools.toAuditEntries(history),
    };
    return ok(c, body);
  });

  app.patch('/api/admin/members/:id/role', adminOnly, async (c) => {
    const me = authUser(c);
    const member = requireOpenAccount(c.req.param('id'));
    const { role } = await parseBody(c, ChangeRoleSchema);
    // An admin cannot demote themself, so the platform can never be left without one.
    if (member.id === me.id) throw AppError.conflict('You cannot change your own role. Ask another admin to do it.');
    if (member.role === role) return ok(c, toAdminMember(member));

    const updated = users.update(member.id, { role });
    tools.audit(me, 'member_role_changed', 'user', member.id, `Changed the role of ${tools.label(member)} from ${member.role} to ${role}`);
    log.info('role changed', { userId: member.id, from: member.role, to: role, by: me.id });
    return ok(c, toAdminMember(updated));
  });

  app.patch('/api/admin/members/:id/tier', adminOnly, async (c) => {
    const me = authUser(c);
    const member = requireOpenAccount(c.req.param('id'));
    const { tier } = await parseBody(c, ChangeTierSchema);
    if (member.tier === tier) return ok(c, toAdminMember(member));

    // Moving up tops the AI credits up to the new plan's allowance; moving down leaves the balance alone.
    const aiCredits = tierRank(tier) > tierRank(member.tier) ? Math.max(member.aiCredits, planFor(tier).monthlyAiCredits) : undefined;
    const updated = users.setTier(member.id, tier, { source: 'admin', aiCredits });
    if (updated.aiCredits !== member.aiCredits) {
      ctx.bus.emit('credits.adjusted', {
        userId: member.id,
        delta: updated.aiCredits - member.aiCredits,
        balance: updated.aiCredits,
        reason: 'plan_change',
        note: `Plan changed to ${planFor(tier).name}: topped up to ${planFor(tier).monthlyAiCredits.toLocaleString('en-US')}`,
      });
    }
    tools.audit(me, 'member_tier_changed', 'user', member.id, `Changed the plan of ${tools.label(member)} from ${planFor(member.tier).name} to ${planFor(tier).name}`);
    return ok(c, toAdminMember(updated));
  });

  app.patch('/api/admin/members/:id/credits', adminOnly, async (c) => {
    const me = authUser(c);
    const member = requireOpenAccount(c.req.param('id'));
    const { aiCredits } = await parseBody(c, ChangeCreditsSchema);
    if (member.aiCredits !== aiCredits) {
      const balance = users.setCredits(member.id, aiCredits);
      ctx.bus.emit('credits.adjusted', {
        userId: member.id,
        delta: balance - member.aiCredits,
        balance,
        reason: 'admin',
        note: `Balance set to ${balance.toLocaleString('en-US')} by an admin`,
      });
      tools.audit(me, 'member_credits_set', 'user', member.id, `Set the AI credits of ${tools.label(member)} from ${member.aiCredits} to ${aiCredits}`);
    }
    return ok(c, toAdminMember(requireMember(member.id)));
  });

  app.post('/api/admin/members/:id/suspend', adminOnly, async (c) => {
    const me = authUser(c);
    const member = requireOpenAccount(c.req.param('id'));
    const { reason } = await parseBody(c, SuspendSchema);
    if (member.id === me.id) throw AppError.conflict('You cannot suspend your own account');
    if (member.status === 'suspended') return ok(c, toAdminMember(member));

    // The core ends the member's sessions and closes their streams as part of the status change.
    const updated = users.update(member.id, { status: 'suspended' });
    tools.audit(me, 'member_suspended', 'user', member.id, `Suspended ${tools.label(member)}${reason ? `: ${reason}` : ''}`);
    return ok(c, toAdminMember(updated));
  });

  app.post('/api/admin/members/:id/reinstate', adminOnly, (c) => {
    const me = authUser(c);
    const member = requireOpenAccount(c.req.param('id'));
    if (member.status === 'active') return ok(c, toAdminMember(member));

    const updated = users.update(member.id, { status: 'active' });
    tools.audit(me, 'member_reinstated', 'user', member.id, `Reinstated ${tools.label(member)}`);
    return ok(c, toAdminMember(updated));
  });

  app.post('/api/admin/members/:id/revoke-sessions', adminOnly, (c) => {
    const me = authUser(c);
    const member = requireMember(c.req.param('id'));
    // Signing yourself out everywhere keeps the session you are using right now.
    const keep = member.id === me.id ? c.get('session')?.id : undefined;
    const revoked = auth.revokeSessions(member.id, keep);
    // Open streams belong to sessions that no longer exist; a device that is still signed in reconnects by itself.
    realtime.disconnect(member.id);
    tools.audit(me, 'member_sessions_revoked', 'user', member.id, `Signed ${tools.label(member)} out of ${revoked} ${revoked === 1 ? 'session' : 'sessions'}`);
    return ok(c, { revoked });
  });
}
