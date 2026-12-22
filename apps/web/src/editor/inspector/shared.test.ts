import { makeClip, type Clip } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { sharedEffects } from './shared';

const clip = (id: string, ...types: string[]): Clip => makeClip('video', { id, start: 0, duration: 30, effects: types.map((type, i) => ({ id: `${id}${i}`, type, enabled: true, params: {} })) });

describe('sharedEffects', () => {
  it('pairs effects by type, whatever their order', () => {
    const shared = sharedEffects([clip('a', 'blur', 'grain', 'blur'), clip('b', 'grain', 'blur', 'vhs')]);
    expect(shared.map((s) => [s.type, s.nth, s.on.map((o) => o.effect.id)])).toEqual([['blur', 0, ['a0', 'b1']], ['grain', 0, ['a1', 'b0']]]);
  });

  it('lists all effects of a single clip', () => {
    expect(sharedEffects([clip('a', 'blur', 'blur')]).map((s) => s.nth)).toEqual([0, 1]);
    expect(sharedEffects([])).toEqual([]);
  });
});
