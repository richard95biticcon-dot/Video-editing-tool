import { z } from 'zod';

// ---------------------------------------------------------------------------
// Roles and membership tiers
// ---------------------------------------------------------------------------

export const TIERS = ['free', 'pro', 'elite'] as const;
export type Tier = (typeof TIERS)[number];

export const ROLES = ['member', 'moderator', 'admin'] as const;
export type Role = (typeof ROLES)[number];

export const tierRank = (tier: Tier): number => TIERS.indexOf(tier);
export const tierAtLeast = (have: Tier, need: Tier): boolean => tierRank(have) >= tierRank(need);
export const roleRank = (role: Role): number => ROLES.indexOf(role);
export const roleAtLeast = (have: Role, need: Role): boolean => roleRank(have) >= roleRank(need);

// ---------------------------------------------------------------------------
// API envelope — every JSON endpoint under /api responds with ApiResponse<T>
// ---------------------------------------------------------------------------

export const ERROR_CODES = [
  'bad_request',
  'unauthorized',
  'forbidden',
  'not_found',
  'conflict',
  'rate_limited',
  'upgrade_required',
  'insufficient_credits',
  'ai_not_configured',
  'ai_error',
  'billing_not_configured',
  'internal',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export interface ApiSuccess<T> {
  ok: true;
  data: T;
}
export interface ApiFailure {
  ok: false;
  error: {
    code: ErrorCode;
    message: string;
    /** e.g. zod issues for bad_request, or { requiredTier } for upgrade_required */
    details?: unknown;
  };
}
export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

/** Cursor pagination used by every list endpoint. `nextCursor` is null on the last page. */
export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

/** One result row for the global search UI, whatever produced it. */
export interface SearchHit {
  kind: 'lesson' | 'track' | 'post' | 'member' | 'space';
  id: string;
  title: string;
  subtitle: string;
  /** client-side route to open */
  url: string;
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

export const HANDLE_RE = /^[a-z0-9_]{3,24}$/;
export const HandleSchema = z.string().regex(HANDLE_RE, 'Use 3-24 lowercase letters, numbers or underscores');

export interface PublicUser {
  id: string;
  handle: string;
  name: string;
  headline: string;
  bio: string;
  avatarUrl: string | null;
  role: Role;
  tier: Tier;
  xp: number;
  level: number;
  /** current daily streak, in days */
  streak: number;
  joinedAt: string;
}

/** What the member tells us about their business; used to personalize recommendations and AI coaching. */
export const BusinessProfileSchema = z.object({
  businessName: z.string().max(120).default(''),
  industry: z.string().max(120).default(''),
  audience: z.string().max(400).default(''),
  offer: z.string().max(600).default(''),
  stage: z.enum(['', 'idea', 'pre-revenue', 'first-customers', 'growing', 'scaling']).default(''),
  goals: z.string().max(600).default(''),
});
export type BusinessProfile = z.infer<typeof BusinessProfileSchema>;

export const UserSettingsSchema = z.object({
  theme: z.enum(['system', 'light', 'dark']).default('system'),
  emailNotifications: z.boolean().default(true),
  /** lessons per week the member commits to */
  weeklyGoal: z.number().int().min(1).max(50).default(5),
  /** track ids the member picked during onboarding */
  interests: z.array(z.string().max(60)).max(48).default([]),
  experience: z.enum(['', 'beginner', 'intermediate', 'advanced']).default(''),
});
export type UserSettings = z.infer<typeof UserSettingsSchema>;

/** The signed-in member, as returned by GET /api/auth/me. */
export interface Me extends PublicUser {
  email: string;
  onboarded: boolean;
  business: BusinessProfile;
  settings: UserSettings;
  /** AI credits available right now */
  aiCredits: number;
}

// ---------------------------------------------------------------------------
// Auth — implemented by the server core
//   POST /api/auth/register  RegisterInput -> AuthResult
//   POST /api/auth/login     LoginInput    -> AuthResult
//   POST /api/auth/logout                  -> { }
//   GET  /api/auth/me                      -> Me            (401 unauthorized when signed out)
//   PATCH /api/me            UpdateMeInput -> Me
//   POST /api/me/password    ChangePasswordInput -> { }
//   GET  /api/users/:handle                -> PublicUser
//   GET  /api/config                       -> PublicConfig  (no auth)
//   GET  /api/health                       -> { status: 'ok', version, lessons }  (no auth)
//   GET  /api/stream                       -> text/event-stream of RealtimeMessage (auth)
// Browsers authenticate with an httpOnly session cookie. Native shells (desktop / mobile)
// send `Authorization: Bearer <token>` using AuthResult.token.
// ---------------------------------------------------------------------------

export const PasswordSchema = z.string().min(8, 'Use at least 8 characters').max(200);

export const RegisterSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(254),
  password: PasswordSchema,
  name: z.string().trim().min(1, 'Enter your name').max(80, 'Use 80 characters or fewer'),
  handle: HandleSchema.optional(),
  inviteCode: z.string().trim().max(64).optional(),
});
export type RegisterInput = z.infer<typeof RegisterSchema>;

export const LoginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(254),
  password: z.string().min(1).max(200),
});
export type LoginInput = z.infer<typeof LoginSchema>;

export interface AuthResult {
  user: Me;
  /** session token for clients that cannot use cookies */
  token: string;
}

export const UpdateMeSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name').max(80, 'Use 80 characters or fewer').optional(),
  handle: HandleSchema.optional(),
  headline: z.string().trim().max(120).optional(),
  bio: z.string().trim().max(1000).optional(),
  avatarUrl: z.string().url().max(500).nullable().optional(),
  onboarded: z.boolean().optional(),
  business: BusinessProfileSchema.partial().optional(),
  settings: UserSettingsSchema.partial().optional(),
});
export type UpdateMeInput = z.infer<typeof UpdateMeSchema>;

export const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: PasswordSchema,
});
export type ChangePasswordInput = z.infer<typeof ChangePasswordSchema>;

/** Public, unauthenticated platform configuration used by the client at boot. */
export interface PublicConfig {
  registrationOpen: boolean;
  inviteOnly: boolean;
  features: {
    /** a platform-level AI connection is configured */
    ai: boolean;
    /** card payments are configured */
    billing: boolean;
  };
  library: {
    tracks: number;
    lessons: number;
  };
  /** the address members reach the community at (PUBLIC_URL); null when the operator has not set one */
  publicUrl?: string | null;
  /** where members write for help; set by the operator, falls back to BRAND.supportEmail */
  supportEmail?: string;
  /** which legal documents the operator has published (served by GET /api/legal/:doc) */
  legal?: { terms: boolean; privacy: boolean };
}

/** A legal document published by the operator: GET /api/legal/terms and GET /api/legal/privacy. */
export interface LegalDocument {
  markdown: string;
  updatedAt: string;
}

/** One message on the realtime stream (server-sent events). `type` is namespaced, e.g. "notification.new". */
export interface RealtimeMessage<T = unknown> {
  type: string;
  data: T;
}

// ---------------------------------------------------------------------------
// Catalog — GET /api/catalog (no auth), implemented by the server core.
// A light overview of the library for public pages, onboarding and navigation.
// ---------------------------------------------------------------------------

export interface CatalogCategory {
  id: string;
  title: string;
}

export interface CatalogTrack {
  id: string;
  title: string;
  category: string;
  tagline: string;
  /** people and works the track builds on */
  thinkers: string[];
  /** number of published (valid) lessons */
  lessons: number;
  /** total reading time of the published lessons, in minutes */
  minutes: number;
}

export interface Catalog {
  categories: CatalogCategory[];
  tracks: CatalogTrack[];
  totals: { tracks: number; lessons: number; minutes: number };
}
