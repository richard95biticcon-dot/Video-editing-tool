import { expect, it } from 'vitest';
import { moment } from './format';

it('writes when something was filmed, with the year only when it is another one', () => {
  const now = new Date(2026, 11, 23);
  const day = (year: number, fields: Intl.DateTimeFormatOptions = {}) => new Date(year, 11, 12).toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...fields });
  expect(moment('2026-12-12T10:15:40', now)).toBe(`${day(2026)}, 10:15`);
  expect(moment('2026-12-12', now)).toBe(day(2026));
  expect(moment('2025-12-12', now)).toBe(day(2025, { year: 'numeric' }));
});
