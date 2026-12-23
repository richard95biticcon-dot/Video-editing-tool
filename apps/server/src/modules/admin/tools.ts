import type { RealtimeMessage } from '@guild/shared';
import type { AuditEntry, MemberRef } from '@guild/shared/admin';
import { type Ctx, type User, newId, nowIso } from '../../core/index.ts';

export interface AuditRow {
  id: string;
  actor_id: string | null;
  actor_name: string;
  action: string;
  target_type: string | null;
  target_id: string | null;
  summary: string;
  created_at: string;
}

export const AUDIT_COLUMNS = 'id, actor_id, actor_name, action, target_type, target_id, summary, created_at';

/** What the route groups of this module share: member references, the audit log and staff notifications. */
export type AdminTools = ReturnType<typeof createAdminTools>;

export function createAdminTools(ctx: Ctx) {
  const { db, users, bus, realtime } = ctx;

  const toRef = (user: User): MemberRef => ({ id: user.id, name: user.name, handle: user.handle, avatarUrl: user.avatarUrl });

  /** One query for every member a list refers to; ids that no longer exist are simply absent. */
  const refs = (ids: Iterable<string | null>): Map<string, MemberRef> => {
    const out = new Map<string, MemberRef>();
    for (const [id, user] of users.getMany([...ids].filter((id): id is string => id !== null))) out.set(id, toRef(user));
    return out;
  };

  /** "Ada Lovelace (@ada)" for audit summaries. */
  const label = (user: Pick<User, 'name' | 'handle'>): string => `${user.name} (@${user.handle})`;

  /**
   * Announces a staff action. This module's own listener writes it to the audit log, the same way it records
   * the actions other modules announce, so there is exactly one path into the log.
   */
  const audit = (actor: User | null, action: string, targetType: string | null, targetId: string | null, summary: string): void => {
    bus.emit('admin.action', { actorId: actor?.id ?? null, action: `admin.${action}`, targetType, targetId, summary });
  };

  const writeAudit = (entry: { actorId: string | null; action: string; targetType: string | null; targetId: string | null; summary: string }): void => {
    const actor = entry.actorId ? users.getById(entry.actorId) : null;
    db.run(
      `INSERT INTO admin_audit (id, actor_id, actor_name, action, target_type, target_id, summary, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      newId(),
      actor?.id ?? null,
      actor ? actor.name : 'System',
      entry.action.slice(0, 80),
      entry.targetType?.slice(0, 40) ?? null,
      entry.targetId?.slice(0, 80) ?? null,
      entry.summary.slice(0, 1000),
      nowIso(),
    );
  };

  const toAuditEntries = (rows: AuditRow[]): AuditEntry[] => {
    const actors = refs(rows.map((row) => row.actor_id));
    return rows.map((row) => ({
      id: row.id,
      actor: row.actor_id ? (actors.get(row.actor_id) ?? null) : null,
      actorName: row.actor_name,
      action: row.action,
      targetType: row.target_type,
      targetId: row.target_id,
      summary: row.summary,
      createdAt: row.created_at,
    }));
  };

  /** A hint for every connected moderator and admin to refetch (the moderation queue, its badge). */
  const notifyStaff = (message: RealtimeMessage): void => {
    const online = realtime.onlineUserIds();
    if (online.length === 0) return;
    const staff = new Set<string>();
    for (const [id, user] of users.getMany(online)) if (user.role !== 'member') staff.add(id);
    if (staff.size > 0) realtime.publishMany(staff, message);
  };

  return { toRef, refs, label, audit, writeAudit, toAuditEntries, notifyStaff };
}
