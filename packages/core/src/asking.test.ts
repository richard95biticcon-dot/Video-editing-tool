import { describe, expect, it } from 'vitest';
import { clicksIn, clicksText, goingIn, offLength, picturesClicked, suitedFor, withoutOrder } from './asking';

describe('how long a recording may be', () => {
  it('counts a hair too much as exact', () => {
    const five = { limits: { length: [1, 5] as [number, number] } };
    expect([0.5, 0.96, 3, 5.04, 5.2].map((seconds) => offLength(five, seconds))).toEqual(['short', null, null, null, 'long']);
    expect(offLength({}, 9000)).toBeNull();
    expect(offLength({ limits: { prompt: 10 } }, 9000)).toBeNull();
  });

  it('decides which model runs', () => {
    const model = (id: string, length?: [number, number]) => ({ id, ...(length ? { limits: { length } } : {}) });
    const [short, long, middle] = [model('short', [0, 5]), model('long', [3, 30]), model('middle', [0, 10])];
    expect([0, 4, 8, 30, 90].map((seconds) => suitedFor([short, long, middle], seconds)?.id)).toEqual(['short', 'short', 'long', 'long', 'long']);
    expect(suitedFor([short, model('any'), long], 90)?.id).toBe('any');
    expect(suitedFor([], 5)).toBeUndefined();
  });

  it('is only the part that goes in', () => {
    expect(goingIn(undefined, 20)).toBe(20);
    expect(goingIn({ from: 5, to: 0 }, 20)).toBe(15);
    expect(goingIn({ from: '5', to: 12 }, 20)).toBe(7);
    expect(goingIn({ from: 5, to: 500 }, 20)).toBe(15);
  });
});

describe('places that were clicked on', () => {
  it('are read with their sign, and what is no place is left out', () => {
    expect(clicksIn('0.5,0.4; -0.1,0.9')).toEqual([{ x: 0.5, y: 0.4, meant: true }, { x: 0.1, y: 0.9, meant: false }]);
    expect(clicksIn('')).toEqual([]);
    expect(clicksIn('here; 0.2')).toEqual([]);
  });

  it('may lie in several pictures of a film, each with its second', () => {
    const text = '1.5: 0.5,0.4; -0.1,0.9 | 4: 0.6,0.5';
    expect(picturesClicked(text)).toEqual([{ at: 1.5, clicks: [{ x: 0.5, y: 0.4, meant: true }, { x: 0.1, y: 0.9, meant: false }] }, { at: 4, clicks: [{ x: 0.6, y: 0.5, meant: true }] }]);
    expect(clicksText(picturesClicked(text))).toBe(text);
    expect(clicksIn(text)).toHaveLength(3);
    expect(picturesClicked('0.5,0.4')).toEqual([{ at: null, clicks: [{ x: 0.5, y: 0.4, meant: true }] }]);
    expect(clicksText([{ at: 100 / 30, clicks: [{ x: 1 / 3, y: 0, meant: false }] }, { at: 5, clicks: [] }])).toBe('3.3333: -0.333,0');
    expect(picturesClicked('soon: 0.5,0.4 | 2: | |-3: 0.1,0.1')).toEqual([]);
  });
});

describe('what should go', () => {
  it('is the thing without the order around it', () => {
    expect(['cup', 'Remove the cup.', 'please erase a red logo on the wall!', ' Take out the man '].map(withoutOrder)).toEqual(['cup', 'the cup', 'a red logo on the wall', 'the man']);
    expect(withoutOrder('removed paint')).toBe('removed paint');
  });
});
