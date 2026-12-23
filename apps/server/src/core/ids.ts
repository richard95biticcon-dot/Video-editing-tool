import { createHash, randomBytes } from 'node:crypto';

const CROCKFORD = '0123456789abcdefghjkmnpqrstvwxyz';

const TIME_CHARS = 10;
const RANDOM_CHARS = 16;

function encodeTime(at: number): string {
  let time = '';
  let ms = Math.max(0, Math.floor(at));
  for (let i = 0; i < TIME_CHARS; i++) {
    time = CROCKFORD[ms % 32] + time;
    ms = Math.floor(ms / 32);
  }
  return time;
}

function randomDigits(): number[] {
  const bytes = randomBytes(RANDOM_CHARS);
  const digits: number[] = [];
  for (let i = 0; i < RANDOM_CHARS; i++) digits.push((bytes[i] ?? 0) % 32);
  return digits;
}

const encodeDigits = (digits: number[]): string => digits.map((digit) => CROCKFORD[digit]).join('');

// State of the last id generated "now", so ids made within one millisecond still increase.
let lastTime = 0;
let lastDigits: number[] = [];

/**
 * A 26-character, lowercase, time-sortable id (ULID layout: 48 bits of milliseconds + 80 random bits).
 * Sorting ids as strings sorts rows by creation time, which keeps cursor pagination simple. Ids from one
 * process are strictly increasing: two rows created in the same millisecond still sort in creation order.
 *
 * Pass `at` only to backdate an id (seeding demo history); such ids are random within their millisecond.
 */
export function newId(at?: number): string {
  if (at !== undefined) return encodeTime(at) + encodeDigits(randomDigits());

  const now = Date.now();
  if (now > lastTime) {
    lastTime = now;
    lastDigits = randomDigits();
    // Leave headroom so increments within this millisecond cannot overflow the random part.
    lastDigits[0] = (lastDigits[0] ?? 0) % 16;
    return encodeTime(lastTime) + encodeDigits(lastDigits);
  }
  // Same millisecond (or the clock stepped back): add one to the previous random part.
  for (let i = RANDOM_CHARS - 1; i >= 0; i--) {
    const digit = lastDigits[i] ?? 0;
    if (digit < 31) {
      lastDigits[i] = digit + 1;
      return encodeTime(lastTime) + encodeDigits(lastDigits);
    }
    lastDigits[i] = 0;
  }
  // Every digit wrapped (practically impossible): move to the next millisecond.
  lastTime += 1;
  lastDigits = randomDigits();
  lastDigits[0] = (lastDigits[0] ?? 0) % 16;
  return encodeTime(lastTime) + encodeDigits(lastDigits);
}

/** The current time as an ISO-8601 UTC string — the only timestamp format stored in the database. */
export const nowIso = (): string => new Date().toISOString();

/** An ISO timestamp `ms` milliseconds from now (negative for the past). */
export const isoFromNow = (ms: number): string => new Date(Date.now() + ms).toISOString();

/** An opaque, URL-safe random token with `bytes` bytes of entropy. */
export const randomToken = (bytes = 32): string => randomBytes(bytes).toString('base64url');

export const sha256Hex = (value: string): string => createHash('sha256').update(value).digest('hex');
