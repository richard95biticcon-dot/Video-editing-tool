import { describe, expect, it } from 'vitest';
import { Editor } from './commands/testing';
import { neutralGrade } from './defaults';
import { describeSequence } from './describe';
import { KEPT, keptShare, labOf, lightOf, reachOf, rgbOf } from './kept';
import { isGraded } from './shelf';

const share = (kept: string, seen: string, fields: Partial<typeof KEPT> = {}) => keptShare(rgbOf(seen), reachOf({ color: kept, ...KEPT, ...fields }));

describe('kept colours', () => {
  it('turns colours into lightness, green to red and blue to yellow', () => {
    expect(labOf([1, 1, 1]).map((v) => +v.toFixed(4) + 0)).toEqual([1, 0, 0]);
    const [l, a, b] = labOf(rgbOf('#ff0000'));
    expect([l, a, b].map((v) => +v.toFixed(3))).toEqual([0.628, 0.225, 0.126]);
  });

  it('keeps a thing in the light and in its own shadow, and nothing else', () => {
    // An orange can: as picked, darker, much darker.
    expect(share('#e8622c', '#e8622c')).toBe(1);
    expect(share('#e8622c', '#b84c20')).toBeGreaterThan(0.9);
    expect(share('#e8622c', '#7a3215')).toBeGreaterThan(0.6);
    // Skin, wood, grass, sky and white stay with the look.
    for (const other of ['#d9a78a', '#8a6a4a', '#4a7a3a', '#6aa0d8', '#ffffff']) expect(share('#e8622c', other), other).toBeLessThan(0.05);
  });

  it('tells greys apart by how light they are', () => {
    expect(share('#202020', '#262626')).toBe(1);
    expect(share('#202020', '#e0e0e0')).toBe(0);
  });

  it('takes more with a wider range and ends more softly with a soft edge', () => {
    const near = '#d9a040';
    expect(share('#e8622c', near, { range: 0.8 })).toBeGreaterThan(share('#e8622c', near, { range: 0.35 }));
    const edge = (softness: number) => ['#e8622c', '#e27038', '#dc7e44', '#d68c50', '#d09a5c', '#caa868'].map((hex) => share('#e8622c', hex, { softness })).filter((v) => v > 0.02 && v < 0.98).length;
    expect(edge(1)).toBeGreaterThan(edge(0));
  });

  it('knows which part of a grade counts for them', () => {
    const grade = { ...neutralGrade(), exposure: 0.4, temperature: -0.2, saturation: -1, lut: 'noir', keep: [{ color: '#e8622c', ...KEPT }] };
    expect(lightOf(grade)).toEqual({ ...neutralGrade(), exposure: 0.4, temperature: -0.2 });
  });
});

describe('set_color with keep', () => {
  it('keeps colours, says so, and lets go of them again', () => {
    const e = new Editor();
    const { clipId } = e.run('add_clip', { assetId: 'ast_wide' }) as { clipId: string };
    e.run('set_color', { clipIds: [clipId], lut: 'noir', keep: [{ color: '#e8622c' }] });
    expect(e.clip(clipId).color.keep).toEqual([{ color: '#e8622c', ...KEPT }]);
    expect(describeSequence(e.project, e.seq)).toContain('keeps #e8622c');
    expect(isGraded({ ...neutralGrade(), keep: e.clip(clipId).color.keep! })).toBe(true);
    e.run('set_color', { clipIds: [clipId], keep: [] });
    expect(e.clip(clipId).color).not.toHaveProperty('keep');
    expect(e.clip(clipId).color.lut).toBe('noir');
  });

  it('takes four at most', () => {
    const e = new Editor();
    const { clipId } = e.run('add_clip', { assetId: 'ast_wide' }) as { clipId: string };
    expect(() => e.run('set_color', { clipIds: [clipId], keep: Array.from({ length: 5 }, () => ({ color: '#ffffff' })) })).toThrow();
  });
});
