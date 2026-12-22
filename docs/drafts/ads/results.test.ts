import { describe, expect, it } from 'vitest';
import { chance, matchAd, NO_NUMBERS, ratesOf, readNumber, readResults, readTable, type Numbers, type TestedAd } from './results';

it('reads numbers the way different countries write them', () => {
  expect(['1,234.50', '1.234,50', '$1,234', '12.5%', '0,125', '1 234', '$12.30', '3.000', '-'].map(readNumber)).toEqual([1234.5, 1234.5, 1234, 12.5, 0.125, 1234, 12.3, 3000, null]);
});

describe('pasting a report', () => {
  it('reads an export from Meta', () => {
    const table = readTable('Ad name,Amount spent (USD),Impressions,3-second video plays,ThruPlays,Link clicks,Results\n"Halden, H1",120.50,"12,300",3100,900,140,12\nHalden H2,98,9800,1800,300,60,4\nTotal,218.50,22100,4900,1200,200,16\n');
    expect(table).toMatchObject({ problem: null, found: ['spend', 'impressions', 'hooked', 'held', 'clicks', 'sales'] });
    expect(table.rows).toEqual([
      { name: 'Halden, H1', numbers: { spend: 120.5, impressions: 12300, hooked: 3100, held: 900, clicks: 140, sales: 12 } },
      { name: 'Halden H2', numbers: { spend: 98, impressions: 9800, hooked: 1800, held: 300, clicks: 60, sales: 4 } },
    ]);
  });
  it('reads cells copied from TikTok, below a title', () => {
    const table = readTable('Report 1 to 7 March\nAd name\tCost\tImpressions\t2-second video views\t6-second video views\tClicks (destination)\tConversions\nH3\t50\t8000\t2600\t700\t90\t3');
    expect(table.rows[0]!.numbers).toEqual({ spend: 50, impressions: 8000, hooked: 2600, held: 700, clicks: 90, sales: 3 });
  });
  it('says what is missing', () => {
    expect(readTable('1,2,3').problem).toMatch(/No headers/);
    expect(readTable('Ad name,Impressions').problem).toMatch(/no rows/);
  });
  it('finds the ad behind a name the ad account has changed', () => {
    const ads = [{ id: 'a', name: 'Pan · H1 · 9:16' }, { id: 'b', name: 'Pan · H1 · 9:16 v2' }];
    expect(matchAd('pan h1 9 16 v2 – Copy', ads)?.id).toBe('b');
    expect(matchAd('Pan · H1 · 9:16', ads)?.id).toBe('a');
    expect(matchAd('Something else', ads)).toBeNull();
  });
});

const ad = (id: string, numbers: Partial<Numbers>, patternId: string | null = null): TestedAd => ({ id, label: id, patternId, numbers: { ...NO_NUMBERS, ...numbers } });

describe('reading the numbers', () => {
  it('works out the rates', () => {
    expect(ratesOf({ spend: 100, impressions: 1000, hooked: 300, held: 90, clicks: 10, sales: 4 })).toEqual({ hook: 0.3, hold: 0.3, ctr: 0.01, cpa: 25 });
    expect(ratesOf(NO_NUMBERS)).toEqual({ hook: null, hold: null, ctr: null, cpa: null });
  });
  it('knows how likely a gap is by chance', () => {
    expect(chance({ part: 300, whole: 1000 }, { part: 300, whole: 1000 })).toBeCloseTo(1, 2);
    expect(chance({ part: 340, whole: 1000 }, { part: 300, whole: 1000 })).toBeCloseTo(0.055, 2);
    expect(chance({ part: 3400, whole: 10000 }, { part: 3000, whole: 10000 })).toBeLessThan(0.001);
  });
  it('does not name a winner from a few views', () => {
    const reading = readResults([ad('H1', { impressions: 200, hooked: 90 }), ad('H2', { impressions: 210, hooked: 40 })]);
    expect(reading).toMatchObject({ sure: 'early', winnerId: null });
    expect(reading.ads[0]!.text).toContain('200 times');
  });
  it('does not name a winner when the gap may be chance', () => {
    expect(readResults([ad('H1', { impressions: 1500, hooked: 450 }), ad('H2', { impressions: 1500, hooked: 440 })])).toMatchObject({ sure: 'early', winnerId: null, title: 'No winner yet' });
  });
  it('names a clear winner and says what to make next', () => {
    const reading = readResults([ad('H1', { impressions: 9000, hooked: 3300, held: 1100 }, 'which-one'), ad('H2', { impressions: 9000, hooked: 2100, held: 800 }), ad('H3', { impressions: 9000, hooked: 1200, held: 500 })]);
    expect(reading).toMatchObject({ sure: 'clear', winnerId: 'H1', title: 'H1 won' });
    expect(reading.next[0]).toMatch(/answer in their head/);
    expect(reading.ads.find((a) => a.id === 'H3')).toMatchObject({ verdict: 'weak', text: expect.stringContaining('another hook') });
  });
  it('points out that the best hook is not always the best seller', () => {
    const reading = readResults([ad('H1', { impressions: 9000, hooked: 3300, spend: 400, sales: 10 }), ad('H2', { impressions: 9000, hooked: 2100, spend: 400, sales: 20 })]);
    expect(reading.next.at(-1)).toContain('H2 sells for less (20 a sale)');
  });
  it('goes by clicks when the report has no video plays', () => {
    expect(readResults([ad('H1', { impressions: 20000, clicks: 400 }), ad('H2', { impressions: 20000, clicks: 200 })]).text).toContain('clicked');
  });
});
