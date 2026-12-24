import { describe, expect, it } from 'vitest';
import { makeAsset } from './defaults';
import { isBacking } from './sounds';

describe('music and effects', () => {
  const sound = (fields: Parameters<typeof makeAsset>[0]) => isBacking(makeAsset({ ...fields, kind: 'audio', duration: 21 }));

  it('are no recordings to find something in, unless somebody speaks in them', () => {
    expect(sound({ id: 'a', kind: 'audio', name: 'Upbeat music', role: 'music' })).toBe(true);
    expect(sound({ id: 'b', kind: 'audio', name: 'Whoosh', role: 'sfx' })).toBe(true);
    // Marked by mistake, or a show about music.
    expect(sound({ id: 'c', kind: 'audio', name: 'Music talk 12', role: 'music', hasTranscript: true })).toBe(false);
    // A name alone says too little.
    expect(sound({ id: 'd', kind: 'audio', name: 'Music talk 13' })).toBe(false);
  });
});
