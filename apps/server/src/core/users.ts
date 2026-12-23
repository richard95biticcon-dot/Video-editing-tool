import {
  type BusinessProfile,
  BusinessProfileSchema,
  HANDLE_RE,
  type Me,
  type PublicUser,
  type Role,
  type Tier,
  type UserSettings,
  UserSettingsSchema,
} from '@guild/shared';
import type { EventBus } from './bus.ts';
import type { Db } from './db.ts';
import { AppError } from './errors.ts';
import { newId, nowIso } from './ids.ts';
import type { Logger } from './logger.ts';

/**
 * "deleted" is a closed account: the row stays so that what the member wrote keeps an author, but it holds no
 * personal data any more and nobody can sign in to it.
 */
export const USER_STATUSES = ['active', 'suspended', 'deleted'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

/** A member as the server sees them. It never carries the password hash. */
export interface User {
  id: string;
  email: string;
  handle: string;
  name: string;
  headline: string;
  bio: string;
  avatarUrl: string | null;
  role: Role;
  tier: Tier;
  xp: number;
  level: number;
  streak: number;
  onboarded: boolean;
  business: BusinessProfile;
  settings: UserSettings;
  aiCredits: number;
  status: UserStatus;
  createdAt: string;
  updatedAt: string;
  lastSeenAt: string | null;
}

interface UserRow {
  id: string;
  email: string;
  handle: string;
  name: string;
  headline: string;
  bio: string;
  avatar_url: string | null;
  role: Role;
  tier: Tier;
  xp: number;
  level: number;
  streak: number;
  onboarded: number;
  onboarded_at: string | null;
  business: string;
  settings: string;
  ai_credits: number;
  status: UserStatus;
  created_at: string;
  updated_at: string;
  last_seen_at: string | null;
}

/** Columns of `users` that are safe to read — everything except the password hash. */
export const USER_COLUMNS =
  'id, email, handle, name, headline, bio, avatar_url, role, tier, xp, level, streak, onboarded, onboarded_at, ' +
  'business, settings, ai_credits, status, created_at, updated_at, last_seen_at';

export interface CreateUserInput {
  email: string;
  passwordHash: string;
  name: string;
  /** derived from the name when omitted */
  handle?: string;
  role?: Role;
  tier?: Tier;
  aiCredits?: number;
  headline?: string;
  bio?: string;
  avatarUrl?: string | null;
  onboarded?: boolean;
  business?: Partial<BusinessProfile>;
  settings?: Partial<UserSettings>;
}

/** Fields a caller may change through `users.update`. Tier and credits have their own atomic methods. */
export interface UserPatch {
  name?: string;
  handle?: string;
  headline?: string;
  bio?: string;
  avatarUrl?: string | null;
  onboarded?: boolean;
  /** merged into the stored profile */
  business?: Partial<BusinessProfile>;
  /** merged into the stored settings */
  settings?: Partial<UserSettings>;
  role?: Role;
  status?: UserStatus;
  xp?: number;
  level?: number;
  streak?: number;
}

export interface Users {
  getById(id: string): User | null;
  getByHandle(handle: string): User | null;
  getByEmail(email: string): User | null;
  /** Loads many members at once (missing ids are simply absent) — use it to attach authors to lists. */
  getMany(ids: Iterable<string>): Map<string, User>;
  /** `getMany` already converted for API responses. */
  publicByIds(ids: Iterable<string>): Map<string, PublicUser>;
  /** What other members may see. */
  toPublic(user: User): PublicUser;
  /** What the member sees about themself. */
  toMe(user: User): Me;
  count(): number;
  /** Inserts a member. Throws `conflict` when the email or handle is taken. Does not emit events. */
  create(input: CreateUserInput): User;
  /**
   * Applies a patch and returns the updated member. Emits `user.onboarded` the first time onboarded becomes true.
   * A closed account cannot be changed: it throws `conflict`.
   */
  update(id: string, patch: UserPatch): User;
  /** Changes the address a member signs in with. Throws `conflict` (field `email`) when another account has it. */
  setEmail(id: string, email: string): User;
  /**
   * Closes an account for good: the row is anonymised (name, handle, email, bio, headline, avatar, business
   * profile and settings cleared), the status becomes "deleted", the password is made unusable and every
   * session ends. Emits `user.deleted` after the change is committed. Closing a closed account does nothing.
   */
  close(id: string): User;
  /**
   * Adds (or, with a negative amount, spends) AI credits atomically and returns the new balance.
   * Spending more than the balance throws `insufficient_credits` and changes nothing.
   */
  adjustCredits(id: string, delta: number): number;
  /** Sets the AI credit balance to an exact amount (monthly renewal, admin correction). */
  setCredits(id: string, amount: number): number;
  /**
   * Changes the membership tier and, optionally, the credit balance in one transaction.
   * Emits `tier.changed` when the tier actually changes. `source` says who did it: "billing", "admin", ...
   */
  setTier(id: string, tier: Tier, options: { source: string; aiCredits?: number }): User;
  /** A unique, valid handle derived from a name or email address. */
  suggestHandle(seed: string): string;
  isHandleAvailable(handle: string, exceptUserId?: string): boolean;
  /** Records activity at most once every few minutes. */
  touch(id: string): void;
}

/** Handles that would be confused with routes or with the platform itself. */
const RESERVED_HANDLES = new Set([
  'admin',
  'administrator',
  'api',
  'guild',
  'help',
  'me',
  'mod',
  'moderator',
  'null',
  'official',
  'root',
  'settings',
  'staff',
  'support',
  'system',
  'undefined',
]);

function parseJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return {};
  }
}

function toUser(row: UserRow): User {
  // Stored JSON is re-parsed through the schemas so new fields get their defaults and bad data cannot leak out.
  const business = BusinessProfileSchema.safeParse(parseJson(row.business));
  const settings = UserSettingsSchema.safeParse(parseJson(row.settings));
  return {
    id: row.id,
    // A closed account keeps a unique placeholder in the column; to everyone else it has no address.
    email: row.status === 'deleted' ? '' : row.email,
    handle: row.handle,
    name: row.name,
    headline: row.headline,
    bio: row.bio,
    avatarUrl: row.avatar_url,
    role: row.role,
    tier: row.tier,
    xp: row.xp,
    level: row.level,
    streak: row.streak,
    onboarded: row.onboarded === 1,
    business: business.success ? business.data : BusinessProfileSchema.parse({}),
    settings: settings.success ? settings.data : UserSettingsSchema.parse({}),
    aiCredits: row.ai_credits,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastSeenAt: row.last_seen_at,
  };
}

const isUniqueViolation = (err: unknown, column: string): boolean =>
  err instanceof Error && err.message.includes('UNIQUE constraint failed') && err.message.includes(`users.${column}`);

const TOUCH_INTERVAL_MS = 5 * 60_000;

/** The name every closed account carries. */
export const DELETED_MEMBER_NAME = 'Deleted member';
/** What the password column holds for a closed account: not a hash, so no password can ever match it. */
const NO_PASSWORD = 'closed';

export interface UsersHooks {
  /** called after a member's status changes to "suspended" or their account is closed (their sessions are already gone) */
  onSuspended?: (userId: string) => void;
  /** called after anything the member sees about themself changed (profile, settings, tier, credits, XP...) */
  onChanged?: (userId: string) => void;
}

export function createUsers(db: Db, bus: EventBus, log: Logger, hooks: UsersHooks = {}): Users {
  const requireUser = (id: string): User => {
    const user = users.getById(id);
    if (!user) throw AppError.notFound('Member not found');
    return user;
  };

  const assertHandle = (handle: string, exceptUserId?: string): void => {
    if (!HANDLE_RE.test(handle)) throw AppError.badRequest('Use 3-24 lowercase letters, numbers or underscores for the handle');
    if (RESERVED_HANDLES.has(handle)) throw AppError.fieldConflict('handle', 'That handle is reserved');
    if (!users.isHandleAvailable(handle, exceptUserId)) throw AppError.fieldConflict('handle', 'That handle is already taken');
  };

  const writeCredits = (id: string, amount: number): number => {
    if (!Number.isInteger(amount) || amount < 0) throw new Error('A credit balance must be a whole number that is not negative');
    const row = db.get<{ ai_credits: number }>('UPDATE users SET ai_credits = ?, updated_at = ? WHERE id = ? RETURNING ai_credits', amount, nowIso(), id);
    if (!row) throw AppError.notFound('Member not found');
    return row.ai_credits;
  };

  const users: Users = {
    getById(id) {
      const row = db.get<UserRow>(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?`, id);
      return row ? toUser(row) : null;
    },
    getByHandle(handle) {
      const row = db.get<UserRow>(`SELECT ${USER_COLUMNS} FROM users WHERE handle = ?`, handle.toLowerCase());
      return row ? toUser(row) : null;
    },
    getByEmail(email) {
      const row = db.get<UserRow>(`SELECT ${USER_COLUMNS} FROM users WHERE email = ?`, email.trim().toLowerCase());
      return row ? toUser(row) : null;
    },
    getMany(ids) {
      const unique = [...new Set(ids)];
      const found = new Map<string, User>();
      // Stay well under SQLite's bound-parameter limit.
      for (let i = 0; i < unique.length; i += 500) {
        const chunk = unique.slice(i, i + 500);
        const rows = db.all<UserRow>(`SELECT ${USER_COLUMNS} FROM users WHERE id IN (${chunk.map(() => '?').join(', ')})`, ...chunk);
        for (const row of rows) found.set(row.id, toUser(row));
      }
      return found;
    },
    publicByIds(ids) {
      const out = new Map<string, PublicUser>();
      for (const [id, user] of users.getMany(ids)) out.set(id, users.toPublic(user));
      return out;
    },
    toPublic(user) {
      return {
        id: user.id,
        handle: user.handle,
        name: user.name,
        headline: user.headline,
        bio: user.bio,
        avatarUrl: user.avatarUrl,
        role: user.role,
        tier: user.tier,
        xp: user.xp,
        level: user.level,
        streak: user.streak,
        joinedAt: user.createdAt,
      };
    },
    toMe(user) {
      return {
        ...users.toPublic(user),
        email: user.email,
        onboarded: user.onboarded,
        business: user.business,
        settings: user.settings,
        aiCredits: user.aiCredits,
      };
    },
    count() {
      return db.get<{ n: number }>('SELECT COUNT(*) AS n FROM users')?.n ?? 0;
    },
    create(input) {
      const email = input.email.trim().toLowerCase();
      const handle = input.handle ?? users.suggestHandle(input.name || email.split('@')[0] || 'member');
      if (input.handle !== undefined) assertHandle(handle);
      const id = newId();
      const now = nowIso();
      const onboarded = input.onboarded === true;
      try {
        db.run(
          `INSERT INTO users (id, email, handle, password_hash, name, headline, bio, avatar_url, role, tier, onboarded, onboarded_at,
                              business, settings, ai_credits, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
          id,
          email,
          handle,
          input.passwordHash,
          input.name.trim(),
          input.headline ?? '',
          input.bio ?? '',
          input.avatarUrl ?? null,
          input.role ?? 'member',
          input.tier ?? 'free',
          onboarded,
          onboarded ? now : null,
          JSON.stringify(BusinessProfileSchema.parse(input.business ?? {})),
          JSON.stringify(UserSettingsSchema.parse(input.settings ?? {})),
          Math.max(0, Math.trunc(input.aiCredits ?? 0)),
          now,
          now,
        );
      } catch (err) {
        if (isUniqueViolation(err, 'email')) throw AppError.fieldConflict('email', 'An account with this email already exists');
        if (isUniqueViolation(err, 'handle')) throw AppError.fieldConflict('handle', 'That handle is already taken');
        throw err;
      }
      return requireUser(id);
    },
    update(id, patch) {
      let becameOnboarded = false;
      let becameSuspended = false;
      let changed = false;
      const updated = db.transaction(() => {
        const current = db.get<UserRow>(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?`, id);
        if (!current) throw AppError.notFound('Member not found');
        if (current.status === 'deleted') throw AppError.conflict('This account has been closed and cannot be changed');
        const before = toUser(current);
        const sets: string[] = [];
        const values: (string | number | boolean | null)[] = [];
        const set = (column: string, value: string | number | boolean | null): void => {
          sets.push(`${column} = ?`);
          values.push(value);
        };

        if (patch.name !== undefined) set('name', patch.name.trim());
        if (patch.handle !== undefined && patch.handle !== before.handle) {
          assertHandle(patch.handle, id);
          set('handle', patch.handle);
        }
        if (patch.headline !== undefined) set('headline', patch.headline);
        if (patch.bio !== undefined) set('bio', patch.bio);
        if (patch.avatarUrl !== undefined) set('avatar_url', patch.avatarUrl);
        if (patch.role !== undefined) set('role', patch.role);
        if (patch.status !== undefined && patch.status !== before.status) {
          set('status', patch.status);
          becameSuspended = patch.status === 'suspended';
        }
        if (patch.xp !== undefined) set('xp', Math.max(0, Math.trunc(patch.xp)));
        if (patch.level !== undefined) set('level', Math.max(1, Math.trunc(patch.level)));
        if (patch.streak !== undefined) set('streak', Math.max(0, Math.trunc(patch.streak)));
        if (patch.business !== undefined) {
          set('business', JSON.stringify(BusinessProfileSchema.parse({ ...before.business, ...patch.business })));
        }
        if (patch.settings !== undefined) {
          set('settings', JSON.stringify(UserSettingsSchema.parse({ ...before.settings, ...patch.settings })));
        }
        if (patch.onboarded !== undefined) {
          set('onboarded', patch.onboarded);
          if (patch.onboarded && current.onboarded_at === null) {
            set('onboarded_at', nowIso());
            becameOnboarded = true;
          }
        }
        if (sets.length === 0) return before;

        changed = true;
        set('updated_at', nowIso());
        try {
          db.run(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, ...values, id);
        } catch (err) {
          if (isUniqueViolation(err, 'handle')) throw AppError.fieldConflict('handle', 'That handle is already taken');
          throw err;
        }
        if (becameSuspended) db.run('DELETE FROM sessions WHERE user_id = ?', id);
        return requireUser(id);
      });
      if (becameSuspended) {
        log.info('member suspended', { userId: id });
        hooks.onSuspended?.(id);
      } else if (changed) {
        hooks.onChanged?.(id);
      }
      // Emit only after the change is committed, so subscribers always read the new state.
      if (becameOnboarded) bus.emit('user.onboarded', { userId: id });
      return updated;
    },
    setEmail(id, rawEmail) {
      const email = rawEmail.trim().toLowerCase();
      const current = requireUser(id);
      if (current.status === 'deleted') throw AppError.conflict('This account has been closed and cannot be changed');
      if (current.email === email) return current;
      try {
        db.run('UPDATE users SET email = ?, updated_at = ? WHERE id = ?', email, nowIso(), id);
      } catch (err) {
        if (isUniqueViolation(err, 'email')) throw AppError.fieldConflict('email', 'An account with this email already exists');
        throw err;
      }
      hooks.onChanged?.(id);
      return requireUser(id);
    },
    close(id) {
      const closed = db.transaction(() => {
        const current = requireUser(id);
        if (current.status === 'deleted') return false;
        // The random half of the id keeps the handle unique and within the 24 characters a handle may have.
        const tag = id.slice(-16);
        db.run(
          `UPDATE users
              SET name = ?, handle = ?, email = ?, password_hash = ?, headline = '', bio = '', avatar_url = NULL,
                  business = '{}', settings = '{}', role = 'member', status = 'deleted', updated_at = ?
            WHERE id = ?`,
          DELETED_MEMBER_NAME,
          `deleted_${tag}`,
          `deleted_${id}@deleted.invalid`,
          NO_PASSWORD,
          nowIso(),
          id,
        );
        db.run('DELETE FROM sessions WHERE user_id = ?', id);
        return true;
      });
      if (closed) {
        log.info('account closed', { userId: id });
        hooks.onSuspended?.(id);
        // Emit only after the change is committed, so subscribers read the anonymised row.
        bus.emit('user.deleted', { userId: id });
      }
      return requireUser(id);
    },
    adjustCredits(id, delta) {
      if (!Number.isInteger(delta)) throw new Error('Credit adjustments must be whole numbers');
      const row = db.get<{ ai_credits: number }>(
        'UPDATE users SET ai_credits = ai_credits + ?, updated_at = ? WHERE id = ? AND ai_credits + ? >= 0 RETURNING ai_credits',
        delta,
        nowIso(),
        id,
        delta,
      );
      if (row) {
        hooks.onChanged?.(id);
        return row.ai_credits;
      }
      const user = requireUser(id);
      throw AppError.insufficientCredits(undefined, { balance: user.aiCredits, required: -delta });
    },
    setCredits(id, amount) {
      const balance = writeCredits(id, amount);
      hooks.onChanged?.(id);
      return balance;
    },
    setTier(id, tier, options) {
      const { before, after } = db.transaction(() => {
        const current = requireUser(id);
        db.run('UPDATE users SET tier = ?, updated_at = ? WHERE id = ?', tier, nowIso(), id);
        if (options.aiCredits !== undefined) writeCredits(id, options.aiCredits);
        return { before: current, after: requireUser(id) };
      });
      hooks.onChanged?.(id);
      if (before.tier !== after.tier) {
        log.info('tier changed', { userId: id, from: before.tier, to: after.tier, source: options.source });
        bus.emit('tier.changed', { userId: id, from: before.tier, to: after.tier, source: options.source });
      }
      return after;
    },
    suggestHandle(seed) {
      const base =
        seed
          .normalize('NFKD')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 18) || 'member';
      const padded = base.length < 3 ? `${base}_member`.slice(0, 18) : base;
      if (!RESERVED_HANDLES.has(padded) && users.isHandleAvailable(padded)) return padded;
      for (let attempt = 0; attempt < 50; attempt++) {
        const suffix = attempt < 9 ? String(attempt + 2) : String(Math.floor(1000 + Math.random() * 9000));
        const candidate = `${padded.slice(0, 24 - suffix.length - 1)}_${suffix}`;
        if (users.isHandleAvailable(candidate)) return candidate;
      }
      return `member_${newId().slice(-12)}`;
    },
    isHandleAvailable(handle, exceptUserId) {
      const row = db.get<{ id: string }>('SELECT id FROM users WHERE handle = ?', handle);
      return !row || row.id === exceptUserId;
    },
    touch(id) {
      const cutoff = new Date(Date.now() - TOUCH_INTERVAL_MS).toISOString();
      db.run('UPDATE users SET last_seen_at = ? WHERE id = ? AND (last_seen_at IS NULL OR last_seen_at < ?)', nowIso(), id, cutoff);
    },
  };
  return users;
}
