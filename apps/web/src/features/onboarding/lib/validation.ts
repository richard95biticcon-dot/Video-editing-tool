import { HANDLE_RE, type BusinessProfile, type Me, type UpdateMeInput } from '@guild/shared';
import { BUSINESS_LIMITS, PROFILE_LIMITS, WEEKLY_GOAL_MAX, WEEKLY_GOAL_MIN } from '@guild/shared/onboarding';
import { PASSWORD_MIN_LENGTH } from '@/app/auth/validation.ts';
import { fieldErrors } from '@/lib/api.ts';

/**
 * Client-side validation for the settings forms and the wizard. It mirrors UpdateMeSchema and
 * ChangePasswordSchema so a member hears about a problem next to the field, before a request is made;
 * the server still has the final word and its answers are mapped back onto the same fields.
 */

export type FieldErrors<K extends string> = Partial<Record<K, string>>;

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------

export interface ProfileValues {
  name: string;
  handle: string;
  headline: string;
  bio: string;
  avatarUrl: string;
}

export const PROFILE_FIELDS = ['name', 'handle', 'headline', 'bio', 'avatarUrl'] as const satisfies ReadonlyArray<keyof ProfileValues>;

export function profileValuesOf(user: Pick<Me, 'name' | 'handle' | 'headline' | 'bio' | 'avatarUrl'>): ProfileValues {
  return { name: user.name, handle: user.handle, headline: user.headline, bio: user.bio, avatarUrl: user.avatarUrl ?? '' };
}

/**
 * What a member types into the handle field, tidied as they type: no leading "@", lowercase, and a
 * space becomes the underscore they most likely meant.
 */
export function normalizeHandle(raw: string): string {
  return raw.replace(/^[@\s]+/, '').replace(/\s+/g, '_').toLowerCase();
}

export function validateName(name: string): string | null {
  const value = name.trim();
  if (!value) return 'Enter your name';
  if (value.length > PROFILE_LIMITS.name) return `Use ${PROFILE_LIMITS.name} characters or fewer`;
  return null;
}

/** The format rules of a handle, one readable message at a time. Availability is checked separately. */
export function validateHandle(handle: string): string | null {
  if (!handle) return 'Choose a handle';
  if (/[^a-z0-9_]/.test(handle)) return 'Use only lowercase letters, numbers and underscores';
  if (handle.length < PROFILE_LIMITS.handleMin) return `Use at least ${PROFILE_LIMITS.handleMin} characters`;
  if (handle.length > PROFILE_LIMITS.handleMax) return `Use ${PROFILE_LIMITS.handleMax} characters or fewer`;
  if (!HANDLE_RE.test(handle)) return 'Use 3-24 lowercase letters, numbers or underscores';
  return null;
}

/**
 * A picture link must be an https:// address: the app's content security policy does not load
 * images over plain http, so anything else would save and then never show.
 */
export function validateAvatarUrl(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (value.length > PROFILE_LIMITS.avatarUrl) return `Use a link of ${PROFILE_LIMITS.avatarUrl} characters or fewer`;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return 'Enter a full link, starting with https://';
  }
  if (url.protocol !== 'https:') return 'Use a link that starts with https://';
  if (!url.hostname.includes('.')) return 'Enter a full link, starting with https://';
  return null;
}

export function validateProfile(values: ProfileValues): FieldErrors<keyof ProfileValues> {
  const errors: FieldErrors<keyof ProfileValues> = {};
  const name = validateName(values.name);
  if (name) errors.name = name;
  const handle = validateHandle(values.handle);
  if (handle) errors.handle = handle;
  if (values.headline.trim().length > PROFILE_LIMITS.headline) errors.headline = `Use ${PROFILE_LIMITS.headline} characters or fewer`;
  if (values.bio.trim().length > PROFILE_LIMITS.bio) errors.bio = `Use ${PROFILE_LIMITS.bio} characters or fewer`;
  const avatarUrl = validateAvatarUrl(values.avatarUrl);
  if (avatarUrl) errors.avatarUrl = avatarUrl;
  return errors;
}

/** Only the fields that differ from the saved profile, shaped for PATCH /api/me. Empty when nothing changed. */
export function profilePatch(values: ProfileValues, user: Pick<Me, 'name' | 'handle' | 'headline' | 'bio' | 'avatarUrl'>): UpdateMeInput {
  const patch: UpdateMeInput = {};
  const name = values.name.trim();
  if (name !== user.name) patch.name = name;
  if (values.handle !== user.handle) patch.handle = values.handle;
  const headline = values.headline.trim();
  if (headline !== user.headline) patch.headline = headline;
  const bio = values.bio.trim();
  if (bio !== user.bio) patch.bio = bio;
  const avatarUrl = values.avatarUrl.trim() || null;
  if (avatarUrl !== user.avatarUrl) patch.avatarUrl = avatarUrl;
  return patch;
}

// ---------------------------------------------------------------------------
// Password
// ---------------------------------------------------------------------------

export interface PasswordValues {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export function validatePasswordChange(values: PasswordValues): FieldErrors<keyof PasswordValues> {
  const errors: FieldErrors<keyof PasswordValues> = {};
  if (!values.currentPassword) errors.currentPassword = 'Enter your current password';
  if (!values.newPassword) errors.newPassword = 'Choose a new password';
  else if (values.newPassword.length < PASSWORD_MIN_LENGTH) errors.newPassword = `Use at least ${PASSWORD_MIN_LENGTH} characters`;
  else if (values.newPassword.length > 200) errors.newPassword = 'Use 200 characters or fewer';
  else if (values.newPassword === values.currentPassword) errors.newPassword = 'Choose a password you are not using now';
  if (!values.confirmPassword) errors.confirmPassword = 'Type the new password again';
  else if (values.newPassword && values.confirmPassword !== values.newPassword) errors.confirmPassword = 'The two passwords do not match';
  return errors;
}

// ---------------------------------------------------------------------------
// Weekly goal
// ---------------------------------------------------------------------------

export type WeeklyGoalResult = { ok: true; value: number } | { ok: false; error: string };

/** Reads what was typed into the "lessons per week" field. */
export function parseWeeklyGoal(raw: string): WeeklyGoalResult {
  const text = raw.trim();
  if (!text) return { ok: false, error: 'Enter how many lessons a week you want to finish' };
  if (!/^\d+$/.test(text)) return { ok: false, error: 'Enter a whole number' };
  const value = Number(text);
  if (value < WEEKLY_GOAL_MIN) return { ok: false, error: `Choose at least ${WEEKLY_GOAL_MIN} lesson a week` };
  if (value > WEEKLY_GOAL_MAX) return { ok: false, error: `Choose ${WEEKLY_GOAL_MAX} lessons a week or fewer` };
  return { ok: true, value };
}

// ---------------------------------------------------------------------------
// Business profile
// ---------------------------------------------------------------------------

export const EMPTY_BUSINESS: BusinessProfile = { businessName: '', industry: '', audience: '', offer: '', stage: '', goals: '' };

const BUSINESS_TEXT_FIELDS = Object.keys(BUSINESS_LIMITS) as Array<keyof typeof BUSINESS_LIMITS>;

export function validateBusiness(values: Partial<BusinessProfile>): FieldErrors<keyof BusinessProfile> {
  const errors: FieldErrors<keyof BusinessProfile> = {};
  for (const field of BUSINESS_TEXT_FIELDS) {
    const value = values[field];
    if (value !== undefined && value.trim().length > BUSINESS_LIMITS[field]) errors[field] = `Use ${BUSINESS_LIMITS[field]} characters or fewer`;
  }
  return errors;
}

/** The business profile with surrounding white space removed, as it is sent to the server. */
export function trimBusiness<T extends Partial<BusinessProfile>>(values: T): T {
  const trimmed = { ...values };
  for (const field of BUSINESS_TEXT_FIELDS) {
    const value = trimmed[field];
    if (typeof value === 'string') trimmed[field] = value.trim();
  }
  return trimmed;
}

// ---------------------------------------------------------------------------
// Server answers
// ---------------------------------------------------------------------------

/**
 * Maps the server's field errors onto a form's own field names. Nested fields arrive as
 * "business.audience" or "settings.weeklyGoal": pass the prefix to read them.
 */
export function serverFieldErrors<K extends string>(error: unknown, names: ReadonlyArray<K>, prefix = ''): FieldErrors<K> {
  const reported = fieldErrors(error);
  const found: FieldErrors<K> = {};
  for (const name of names) {
    const message = reported[prefix + name];
    if (message) found[name] = message;
  }
  return found;
}
