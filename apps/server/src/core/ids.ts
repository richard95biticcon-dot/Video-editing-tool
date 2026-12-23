import { createHash, randomBytes } from 'node:crypto';

const CROCKFORD = '0123456789abcdefghjkmnpqrstvwxyz';

/**
 * A 26-character, lowercase, time-sortable id (ULID layout: 48 bits of milliseconds + 80 random bits).
 * Sorting ids as strings sorts rows by creation time, which keeps cursor pagination simple.
 */
export function newId(at: number = Date.now()): string {
  let time = '';
  let ms = at;
  for (let i = 0; i < 10; i++) {
    time = CROCKFORD[ms % 32] + time;
    ms = Math.floor(ms / 32);
  }
  const bytes = randomBytes(16);
  let random = '';
  for (let i = 0; i < 16; i++) random += CROCKFORD[bytes[i] % 32];
  return time + random;
}

/** The current time as an ISO-8601 UTC string — the only timestamp format stored in the database. */
export const nowIso = (): string => new Date().toISOString();

/** An ISO timestamp `ms` milliseconds from now (negative for the past). */
export const isoFromNow = (ms: number): string => new Date(Date.now() + ms).toISOString();

/** An opaque, URL-safe random token with `bytes` bytes of entropy. */
export const randomToken = (bytes = 32): string => randomBytes(bytes).toString('base64url');

export const sha256Hex = (value: string): string => createHash('sha256').update(value).digest('hex');
