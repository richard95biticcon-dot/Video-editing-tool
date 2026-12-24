import { expect, it } from 'vitest';
import { weightName, weightOptions } from './weights';

it('offers the weights a typeface has, by name', () => {
  expect(weightOptions('Playfair Display')).toEqual([{ value: '600', label: 'Semibold' }, { value: '800', label: 'Extra bold' }]);
  expect(weightOptions('Anton')).toHaveLength(1);
  expect(weightOptions('A font of their own')).toHaveLength(9);
  expect(weightOptions(null)).toHaveLength(9);
  expect(weightName(350)).toBe('350');
});
