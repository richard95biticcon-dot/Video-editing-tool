import { z } from 'zod';
import { type BusinessProfile, type PublicConfig, type Role, type Tier, ROLES, TIERS } from './core.ts';

/**
 * Admin console and moderation contract.
 *
 * Any member
 *   POST  /api/reports                         CreateReportInput      -> ReportReceipt   (201, or 200 for a repeat)
 *
 * Moderators and admins
 *   GET   /api/admin/reports                   ReportListQuery        -> Page<Report>
 *   GET   /api/admin/reports/counts                                   -> ReportCounts
 *   POST  /api/admin/reports/:id/resolve       CloseReportInput       -> Report
 *   POST  /api/admin/reports/:id/dismiss       CloseReportInput       -> Report
 *   POST  /api/admin/reports/:id/reopen                               -> Report
 *   PATCH /api/admin/reports/:id               ReportNoteInput        -> Report
 *
 * Admins only
 *   GET   /api/admin/overview                  OverviewQuery          -> AdminOverview
 *   GET   /api/admin/members                   MemberListQuery        -> Page<AdminMember>
 *   GET   /api/admin/members/:id                                      -> AdminMemberDetail
 *   PATCH /api/admin/members/:id/role          ChangeRoleInput        -> AdminMember
 *   PATCH /api/admin/members/:id/tier          ChangeTierInput        -> AdminMember
 *   PATCH /api/admin/members/:id/credits       ChangeCreditsInput     -> AdminMember
 *   POST  /api/admin/members/:id/suspend       SuspendInput           -> AdminMember
 *   POST  /api/admin/members/:id/reinstate                            -> AdminMember
 *   POST  /api/admin/members/:id/revoke-sessions                      -> { revoked: number }
 *   GET   /api/admin/settings                                         -> PlatformSettings
 *   PUT   /api/admin/settings/registration     RegistrationInput      -> PlatformSettings
 *   GET   /api/admin/announcements             page query             -> Page<Announcement>
 *   POST  /api/admin/announcements             CreateAnnouncementInput -> Announcement  (emits announcement.created)
 *   GET   /api/admin/content                                          -> ContentHealth
 *   POST  /api/admin/content/reload                                   -> ContentReloadResult
 *   GET   /api/admin/audit                     AuditListQuery         -> Page<AuditEntry>
 *
 * Invite codes and manual plan grants are managed through the billing contract (`@guild/shared/billing`).
 * Reported posts and comments are read and removed through the community API (`GET /api/posts/:id`,
 * `DELETE /api/posts/:id`, `GET /api/comments/:id`, `DELETE /api/comments/:id`). When one is deleted, by
 * anyone, the open reports about it are resolved automatically with the action `content_removed`.
 *
 * Password reset links, a member's email address and the site settings (support address, Terms, Privacy
 * policy) belong to the core contract (`@guild/shared`): `POST /api/users/:userId/password-reset`,
 * `PATCH /api/users/:userId/email`, `GET` and `PUT /api/site`.
 */

export interface MemberRef {
  id: string;
  name: string;
  handle: string;
  avatarUrl: string | null;
}

// ---------------------------------------------------------------------------
// Reports and the moderation queue
// ---------------------------------------------------------------------------

export const REPORT_TARGET_TYPES = ['post', 'comment', 'user'] as const;
export type ReportTargetType = (typeof REPORT_TARGET_TYPES)[number];

export const REPORT_STATUSES = ['open', 'resolved', 'dismissed'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const REPORT_REASON_MAX = 1000;

export const CreateReportSchema = z.object({
  targetType: z.enum(REPORT_TARGET_TYPES, 'Choose what you are reporting'),
  targetId: z.string().trim().min(1, 'Choose what you are reporting').max(64),
  reason: z
    .string()
    .trim()
    .min(1, 'Tell the moderators what is wrong')
    .max(REPORT_REASON_MAX, `Keep the reason to ${REPORT_REASON_MAX} characters or fewer`),
});
export type CreateReportInput = z.input<typeof CreateReportSchema>;

export interface ReportReceipt {
  id: string;
  status: ReportStatus;
  /** false when the member had already reported this and the report is still open */
  created: boolean;
}

/** What the moderator did about a report they resolved. */
export const REPORT_ACTIONS = ['none', 'content_removed', 'member_warned', 'member_suspended'] as const;
export type ReportAction = (typeof REPORT_ACTIONS)[number];

export interface Report {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  /** the reported member when `targetType` is `user` and the account still exists */
  targetUser: (MemberRef & { status: MemberStatus; role: Role }) | null;
  reason: string;
  status: ReportStatus;
  /** null when the reporting account no longer exists */
  reporter: MemberRef | null;
  /** how many reports (any status) exist for the same target, this one included */
  reportsOnTarget: number;
  /** how many of them are still open */
  openOnTarget: number;
  note: string;
  action: ReportAction | null;
  closedBy: MemberRef | null;
  closedAt: string | null;
  createdAt: string;
}

export const REPORT_LIST_STATUSES = ['open', 'resolved', 'dismissed', 'all'] as const;
export interface ReportListQuery {
  /** defaults to `open` */
  status?: (typeof REPORT_LIST_STATUSES)[number];
  targetType?: ReportTargetType;
  cursor?: string;
  limit?: number;
}

export type ReportCounts = Record<ReportStatus, number>;

const NoteSchema = z.string().trim().max(1000, 'Keep the note to 1,000 characters or fewer');

export const CloseReportSchema = z.object({
  note: NoteSchema.default(''),
  /** only meaningful when resolving */
  action: z.enum(REPORT_ACTIONS).default('none'),
  /** also close every other open report about the same post, comment or member */
  applyToTarget: z.boolean().default(true),
});
export type CloseReportInput = z.input<typeof CloseReportSchema>;

export const ReportNoteSchema = z.object({ note: NoteSchema });
export type ReportNoteInput = z.input<typeof ReportNoteSchema>;

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------

export const OVERVIEW_RANGES = [7, 30, 90] as const;
export type OverviewRange = (typeof OVERVIEW_RANGES)[number];

export interface SignupDay {
  /** UTC calendar day, `YYYY-MM-DD` */
  date: string;
  count: number;
}

export interface AdminOverview {
  generatedAt: string;
  members: {
    total: number;
    byTier: Record<Tier, number>;
    byRole: Record<Role, number>;
    suspended: number;
    /** accounts their owners closed; they are not counted in `total`, `byTier` or `byRole` */
    closed: number;
    onboarded: number;
    activeLast7Days: number;
    online: number;
  };
  /** one entry per day of the requested range, oldest first, days without sign-ups included */
  signups: SignupDay[];
  /** sign-ups in the range, and in the range of the same length just before it */
  signupTotals: { current: number; previous: number };
  /** every module's counters, exactly as `ctx.stats.collect()` returns them */
  stats: Record<string, Record<string, number>>;
  reports: ReportCounts;
  platform: {
    version: string;
    registration: RegistrationModeName;
    features: PublicConfig['features'];
    /** files that failed validation in the latest load of the library */
    contentProblems: number;
  };
}

// ---------------------------------------------------------------------------
// Members
// ---------------------------------------------------------------------------

/** `deleted` is an account its owner closed: anonymised, signed out for good, kept only so its posts keep an author. */
export const MEMBER_STATUSES = ['active', 'suspended', 'deleted'] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number];

export const MEMBER_SORTS = ['newest', 'oldest', 'recently_active'] as const;
export type MemberSort = (typeof MEMBER_SORTS)[number];

export interface MemberListQuery {
  /** matches name, handle or email */
  q?: string;
  tier?: Tier;
  role?: Role;
  status?: MemberStatus;
  sort?: MemberSort;
  cursor?: string;
  limit?: number;
}

export interface AdminMember {
  id: string;
  email: string;
  handle: string;
  name: string;
  avatarUrl: string | null;
  role: Role;
  tier: Tier;
  status: MemberStatus;
  xp: number;
  level: number;
  aiCredits: number;
  onboarded: boolean;
  createdAt: string;
  lastSeenAt: string | null;
}

export interface AdminSession {
  id: string;
  /** the browser or app that opened the session, as it described itself */
  userAgent: string;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  /** true for the session making this request */
  current: boolean;
}

export interface AdminMemberDetail extends AdminMember {
  headline: string;
  bio: string;
  streak: number;
  business: BusinessProfile;
  sessions: AdminSession[];
  reports: {
    /** reports other members filed about this member */
    against: number;
    openAgainst: number;
    /** reports this member filed */
    filed: number;
  };
  /** the latest audit entries about this member, newest first */
  history: AuditEntry[];
}

export const ChangeRoleSchema = z.object({ role: z.enum(ROLES, 'Choose a role') });
export type ChangeRoleInput = z.input<typeof ChangeRoleSchema>;

export const ChangeTierSchema = z.object({ tier: z.enum(TIERS, 'Choose a plan') });
export type ChangeTierInput = z.input<typeof ChangeTierSchema>;

export const ChangeCreditsSchema = z.object({
  aiCredits: z.number('Enter a number').int('Use a whole number').min(0, 'Credits cannot be negative').max(10_000_000, 'That is more than the limit'),
});
export type ChangeCreditsInput = z.input<typeof ChangeCreditsSchema>;

export const SuspendSchema = z.object({
  reason: z.string().trim().max(500, 'Keep the reason to 500 characters or fewer').default(''),
});
export type SuspendInput = z.input<typeof SuspendSchema>;

// ---------------------------------------------------------------------------
// Platform settings and announcements
// ---------------------------------------------------------------------------

export const REGISTRATION_MODE_NAMES = ['open', 'invite', 'closed'] as const;
export type RegistrationModeName = (typeof REGISTRATION_MODE_NAMES)[number];

export const RegistrationSchema = z.object({
  /** null returns to the default from the server configuration */
  mode: z.enum(REGISTRATION_MODE_NAMES, 'Choose who can join').nullable(),
});
export type RegistrationInput = z.input<typeof RegistrationSchema>;

export interface PlatformSettings {
  registration: {
    /** the mode in force */
    mode: RegistrationModeName;
    /** the default from the server configuration (the REGISTRATION variable) */
    configured: RegistrationModeName;
    /** true when an admin's choice replaces the configured default */
    overridden: boolean;
  };
  features: PublicConfig['features'];
  server: {
    version: string;
    environment: 'development' | 'test' | 'production';
    publicUrl: string;
    /** false when PUBLIC_URL is not set and the address is only the localhost default */
    publicUrlConfigured: boolean;
    /** a single-user install, such as the desktop app running its own server */
    standalone: boolean;
    /** the account that registers with this email becomes an admin */
    adminEmail: string | null;
  };
}

export const ANNOUNCEMENT_TITLE_MAX = 120;
export const ANNOUNCEMENT_BODY_MAX = 2000;

export const CreateAnnouncementSchema = z.object({
  title: z.string().trim().min(3, 'Give the announcement a title').max(ANNOUNCEMENT_TITLE_MAX, `Keep the title to ${ANNOUNCEMENT_TITLE_MAX} characters or fewer`),
  body: z.string().trim().min(1, 'Write the announcement').max(ANNOUNCEMENT_BODY_MAX, `Keep the announcement to ${ANNOUNCEMENT_BODY_MAX.toLocaleString('en-US')} characters or fewer`),
  /** a path inside the app ("/events") or a full https:// address */
  link: z
    .string()
    .trim()
    .max(500, 'Use a shorter link')
    .refine((value) => value === '' || /^\/(?!\/)/.test(value) || /^https:\/\/\S+$/i.test(value), 'Use a path such as /events or a link that starts with https://')
    .nullable()
    .default(null),
  /** the lowest plan that receives it */
  minTier: z.enum(TIERS, 'Choose who receives it').default('free'),
});
export type CreateAnnouncementInput = z.input<typeof CreateAnnouncementSchema>;

export interface Announcement {
  id: string;
  title: string;
  body: string;
  link: string | null;
  minTier: Tier;
  /** how many members were at or above `minTier` when it was sent */
  audience: number;
  createdBy: MemberRef | null;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Content health
// ---------------------------------------------------------------------------

export interface ContentTrackHealth {
  id: string;
  title: string;
  category: string;
  /** false when the track has no valid curriculum file */
  hasCurriculum: boolean;
  /** lessons the curriculum plans */
  planned: number;
  /** lessons that are written, valid and served to members */
  published: number;
  /** planned lessons that are not published yet */
  missing: number;
  /** published lessons open to every member (the free modules) */
  freeLessons: number;
  minutes: number;
}

export interface ContentProblemReport {
  /** path relative to the content directory when possible */
  file: string;
  errors: string[];
}

export interface ContentHealth {
  loadedAt: string;
  revision: number;
  totals: { tracks: number; lessons: number; minutes: number; planned: number };
  tracks: ContentTrackHealth[];
  /** at most `CONTENT_PROBLEM_LIMIT` entries; `problemCount` is the real number */
  problems: ContentProblemReport[];
  problemCount: number;
}

export const CONTENT_PROBLEM_LIMIT = 500;

export interface ContentReloadResult {
  ok: boolean;
  tracks: number;
  lessons: number;
  problems: number;
  /** why the reload failed; the previous library stays in place then */
  error: string | null;
}

// ---------------------------------------------------------------------------
// Audit log
// ---------------------------------------------------------------------------

export interface AuditEntry {
  id: string;
  /** null for something the system did itself, or when the account no longer exists */
  actor: MemberRef | null;
  /** the actor's name when the entry was written, kept even if the account is deleted later */
  actorName: string;
  /** namespaced by the module that did it: "admin.member_suspended", "billing.code_created" */
  action: string;
  targetType: string | null;
  targetId: string | null;
  summary: string;
  createdAt: string;
}

export interface AuditListQuery {
  /** an exact action, or a namespace prefix such as "billing." */
  action?: string;
  /** member id of the actor */
  actor?: string;
  targetType?: string;
  targetId?: string;
  /** matches the summary */
  q?: string;
  cursor?: string;
  limit?: number;
}
