import { expect, it, vi } from 'vitest';

vi.mock('../state/project', () => ({}));
vi.mock('../lib/router', () => ({}));
const { apart } = await import('./entries');

it('gives rows of the same name an id of their own', () => {
  const rows = ['Put in: Cut', 'Close gaps', 'Put in: Cut', 'Put in: Cut'].map((id) => ({ id, label: id }));
  expect(apart(rows).map((r) => r.id)).toEqual(['Put in: Cut', 'Close gaps', 'Put in: Cut 2', 'Put in: Cut 3']);
  expect(apart(rows)[1]).toBe(rows[1]);
});
