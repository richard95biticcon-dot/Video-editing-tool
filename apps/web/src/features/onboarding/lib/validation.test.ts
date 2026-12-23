import { describe, expect, it } from 'vitest';
import { ONBOARDING_GOALS, formatGoal, parseGoal } from '@guild/shared/onboarding';
import { ApiError } from '@/lib/api.ts';
import { makeUser } from '@/test/utils.tsx';
import {
  normalizeHandle,
  parseWeeklyGoal,
  profilePatch,
  profileValuesOf,
  serverFieldErrors,
  trimBusiness,
  validateAvatarUrl,
  validateBusiness,
  validateHandle,
  validateName,
  validatePasswordChange,
  validateProfile,
} from './validation.ts';

describe('handle', () => {
  it('tidies what a member types', () => {
    expect(normalizeHandle('  @Ada Lovelace')).toBe('ada_lovelace');
    expect(normalizeHandle('ada ')).toBe('ada_');
    expect(normalizeHandle('@@GRACE')).toBe('grace');
  });

  it('explains each format problem in its own words', () => {
    expect(validateHandle('')).toBe('Choose a handle');
    expect(validateHandle('ab')).toBe('Use at least 3 characters');
    expect(validateHandle('a'.repeat(25))).toBe('Use 24 characters or fewer');
    expect(validateHandle('ada-lovelace')).toBe('Use only lowercase letters, numbers and underscores');
    expect(validateHandle('ada.l')).toBe('Use only lowercase letters, numbers and underscores');
    expect(validateHandle('ada_lovelace_1815')).toBeNull();
  });
});

describe('profile', () => {
  it('requires a name of a sensible length', () => {
    expect(validateName('   ')).toBe('Enter your name');
    expect(validateName('x'.repeat(81))).toBe('Use 80 characters or fewer');
    expect(validateName('Ada Lovelace')).toBeNull();
  });

  it('accepts only https picture links, or none', () => {
    expect(validateAvatarUrl('')).toBeNull();
    expect(validateAvatarUrl('https://example.com/ada.png')).toBeNull();
    expect(validateAvatarUrl('http://example.com/ada.png')).toBe('Use a link that starts with https://');
    expect(validateAvatarUrl('example.com/ada.png')).toBe('Enter a full link, starting with https://');
    expect(validateAvatarUrl('javascript:alert(1)')).toBe('Use a link that starts with https://');
    expect(validateAvatarUrl('https://localhost')).toBe('Enter a full link, starting with https://');
    expect(validateAvatarUrl(`https://example.com/${'a'.repeat(500)}`)).toBe('Use a link of 500 characters or fewer');
  });

  it('reports every invalid field at once', () => {
    const errors = validateProfile({ name: '', handle: 'A', headline: 'h'.repeat(121), bio: 'b'.repeat(1001), avatarUrl: 'nope' });
    expect(Object.keys(errors).sort()).toEqual(['avatarUrl', 'bio', 'handle', 'headline', 'name']);
    expect(validateProfile(profileValuesOf(makeUser()))).toEqual({});
  });

  it('sends only what changed', () => {
    const user = makeUser({ name: 'Ada Lovelace', handle: 'ada', headline: 'Analyst', bio: '', avatarUrl: 'https://example.com/a.png' });
    const same = profileValuesOf(user);
    expect(profilePatch(same, user)).toEqual({});
    expect(profilePatch({ ...same, name: '  Ada Lovelace  ' }, user)).toEqual({});
    expect(profilePatch({ ...same, handle: 'ada_l', headline: ' Engine programmer ', avatarUrl: '  ' }, user)).toEqual({
      handle: 'ada_l',
      headline: 'Engine programmer',
      avatarUrl: null,
    });
  });
});

describe('password change', () => {
  it('asks for all three fields', () => {
    expect(validatePasswordChange({ currentPassword: '', newPassword: '', confirmPassword: '' })).toEqual({
      currentPassword: 'Enter your current password',
      newPassword: 'Choose a new password',
      confirmPassword: 'Type the new password again',
    });
  });

  it('checks length, novelty and the repeat', () => {
    expect(validatePasswordChange({ currentPassword: 'old-secret', newPassword: 'short', confirmPassword: 'short' }).newPassword).toBe('Use at least 8 characters');
    expect(validatePasswordChange({ currentPassword: 'same-secret', newPassword: 'same-secret', confirmPassword: 'same-secret' }).newPassword).toBe(
      'Choose a password you are not using now',
    );
    expect(validatePasswordChange({ currentPassword: 'old-secret', newPassword: 'new-secret-1', confirmPassword: 'new-secret-2' })).toEqual({
      confirmPassword: 'The two passwords do not match',
    });
    expect(validatePasswordChange({ currentPassword: 'old-secret', newPassword: 'new-secret-1', confirmPassword: 'new-secret-1' })).toEqual({});
  });
});

describe('weekly goal', () => {
  it('accepts whole numbers from 1 to 50', () => {
    expect(parseWeeklyGoal(' 5 ')).toEqual({ ok: true, value: 5 });
    expect(parseWeeklyGoal('50')).toEqual({ ok: true, value: 50 });
    expect(parseWeeklyGoal('')).toMatchObject({ ok: false });
    expect(parseWeeklyGoal('0')).toEqual({ ok: false, error: 'Choose at least 1 lesson a week' });
    expect(parseWeeklyGoal('51')).toEqual({ ok: false, error: 'Choose 50 lessons a week or fewer' });
    expect(parseWeeklyGoal('2.5')).toEqual({ ok: false, error: 'Enter a whole number' });
    expect(parseWeeklyGoal('lots')).toEqual({ ok: false, error: 'Enter a whole number' });
  });
});

describe('business profile', () => {
  it('enforces the same limits as the server', () => {
    expect(validateBusiness({ businessName: 'x'.repeat(121), audience: 'ok', offer: 'y'.repeat(601) })).toEqual({
      businessName: 'Use 120 characters or fewer',
      offer: 'Use 600 characters or fewer',
    });
    expect(validateBusiness({ businessName: 'Northside Physio', stage: 'growing' })).toEqual({});
  });

  it('trims text and leaves the stage alone', () => {
    expect(trimBusiness({ businessName: '  Northside Physio ', stage: 'growing' as const })).toEqual({ businessName: 'Northside Physio', stage: 'growing' });
  });
});

describe('goals', () => {
  it('stores a chosen goal, the member\'s own words, or both, and reads them back', () => {
    const goal = ONBOARDING_GOALS[0];
    if (!goal) throw new Error('no goals defined');
    expect(formatGoal(goal.id, '')).toBe(goal.label);
    expect(formatGoal(goal.id, '  ten clients by March ')).toBe(`${goal.label}: ten clients by March`);
    expect(formatGoal(null, 'Sell the agency')).toBe('Sell the agency');
    expect(formatGoal('not-a-goal', '')).toBe('');

    expect(parseGoal(goal.label)).toEqual({ goalId: goal.id, note: '' });
    expect(parseGoal(`${goal.label}: ten clients by March`)).toEqual({ goalId: goal.id, note: 'ten clients by March' });
    expect(parseGoal('Sell the agency')).toEqual({ goalId: null, note: 'Sell the agency' });
    expect(parseGoal('')).toEqual({ goalId: null, note: '' });
  });

  it('never exceeds what the server accepts', () => {
    for (const goal of ONBOARDING_GOALS) expect(formatGoal(goal.id, 'x'.repeat(480)).length).toBeLessThanOrEqual(600);
  });
});

describe('server answers', () => {
  it('maps validation issues and conflicts onto the form\'s field names', () => {
    const invalid = new ApiError('bad_request', 'Invalid', {
      status: 400,
      details: [
        { path: ['business', 'audience'], message: 'Too long', code: 'too_big' },
        { path: ['settings', 'weeklyGoal'], message: 'Too many', code: 'too_big' },
      ],
    });
    expect(serverFieldErrors(invalid, ['audience', 'offer'], 'business.')).toEqual({ audience: 'Too long' });
    expect(serverFieldErrors(invalid, ['weeklyGoal'], 'settings.')).toEqual({ weeklyGoal: 'Too many' });

    const conflict = new ApiError('conflict', 'That handle is already taken', { status: 409, details: { field: 'handle', fields: { handle: 'That handle is already taken' } } });
    expect(serverFieldErrors(conflict, ['name', 'handle'])).toEqual({ handle: 'That handle is already taken' });
    expect(serverFieldErrors(new Error('boom'), ['name'])).toEqual({});
  });
});
