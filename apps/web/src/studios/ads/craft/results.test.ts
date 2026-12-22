import { makeProject, runCommand, type AdNumbers, type Project } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { countOf, explain, luckOfFew, luckOfShares, nextTests, printRates, readNumber, readReport, readResults, testedBy, waysToCompare, type Tested } from './results';

describe('numbers', () => {
  it('are read the way different countries write them', () => {
    expect(['1,234.50', '1.234,50', '$1,234', '12.5%', '0,125', '1 234', '$12.30', '3.000', '1.234.567', '12.3K', '1,5 M', '500 KRW', '-', ''].map((n) => readNumber(n))).toEqual([1234.5, 1234.5, 1234, 12.5, 0.125, 1234, 12.3, 3000, 1234567, 12300, 1500000, 500, null, null]);
  });
});

describe('a report', () => {
  it('of Meta', () => {
    const report = readReport('\ufeffReporting starts,Ad name,Results,Reach,Impressions,Amount spent (USD),Link clicks,3-second video plays,ThruPlays,Website purchases\n2026-12-01,"Halden, H1",140,9000,"12,300",120.505,140,3100,900,12\n2026-12-01,Halden H2,60,8000,"9,800",98,60,1800,300,4\n,Results from 2 ads,200,,22100,218.5,200,4900,1200,16');
    expect(report).toMatchObject({ problem: null, found: ['spend', 'impressions', 'stopped', 'stayed', 'clicks', 'sales'] });
    // The results of this campaign are clicks. Purchases are what counts. 120.505 is not a hundred thousand.
    expect(report.rows).toEqual([
      { name: 'Halden, H1', spend: 120.505, impressions: 12300, stopped: 3100, stayed: 900, clicks: 140, sales: 12 },
      { name: 'Halden H2', spend: 98, impressions: 9800, stopped: 1800, stayed: 300, clicks: 60, sales: 4 },
    ]);
  });
  it('of TikTok, copied with a title above it', () => {
    const { rows } = readReport('Report 1 to 7 March\n\nAd name\tCost\tImpressions\t2-second video views\t6-second video views\tClicks (destination)\tConversions\nH3\t50\t8000\t2600\t700\t90\t3');
    expect(rows).toEqual([{ name: 'H3', spend: 50, impressions: 8000, stopped: 2600, stayed: 700, clicks: 90, sales: 3 }]);
  });
  it('of Google, which has no video plays', () => {
    const { rows, found } = readReport('Ad report\nDecember 1, 2026 - December 14, 2026\nAd name\tCurrency code\tClicks\tImpr.\tCost\tConversions\nH1\tUSD\t88\t10,400\t70.10\t2.00\nTotal: Ads\t\t88\t10,400\t70.10\t2.00');
    expect(found).toEqual(['spend', 'impressions', 'clicks', 'sales']);
    expect(rows).toEqual([{ name: 'H1', spend: 70.1, impressions: 10400, stopped: null, stayed: null, clicks: 88, sales: 2 }]);
  });
  it('with German numbers', () => {
    const { rows } = readReport('Name der Anzeige;Ausgegebener Betrag (EUR);Impressionen;Käufe\nTotal gut · H1;1.120,50;12.300;1');
    expect(rows).toEqual([{ name: 'Total gut · H1', spend: 1120.5, impressions: 12300, stopped: null, stayed: null, clicks: null, sales: 1 }]);
  });
  it('with a row for every day is added up, and an empty cell means that nobody bought', () => {
    const { rows } = readReport('Day,Ad name,Impressions,3-second video plays,Purchases\n1,H1,1000,300,2\n2,H1,2000,500,\n1,H2,900,200,\n2,H1,4000,,');
    // The last row has no video plays: that is not the same as nobody stopping.
    expect(rows).toMatchObject([{ name: 'H1', impressions: 3000, stopped: 800, sales: 2 }, { name: 'H2', impressions: 900, stopped: 200, sales: 0 }, { name: 'H1', impressions: 4000, stopped: null, sales: 0 }]);
  });
  it('says what is missing', () => {
    expect(readReport('').problem).toBe('There is nothing in it.');
    expect(readReport('1,2,3').problem).toMatch(/^No column has the names/);
    expect(readReport('Ad name,Status\nH1,Active').problem).toMatch(/^There is nothing to compare/);
    expect(readReport('Ad name,Impressions').problem).toBe('It has headers, but no ads below them.');
  });
});

describe('luck', () => {
  it('for shares, with values anybody can look up', () => {
    expect(luckOfShares({ part: 300, whole: 1000 }, { part: 300, whole: 1000 })).toBeCloseTo(1, 6);
    expect(luckOfShares({ part: 340, whole: 1000 }, { part: 300, whole: 1000 })).toBeCloseTo(0.0552, 3);
    expect(luckOfShares({ part: 200, whole: 1000 }, { part: 250, whole: 1000 })).toBeCloseTo(0.0074, 3);
    expect(luckOfShares({ part: 3400, whole: 10000 }, { part: 3000, whole: 10000 })).toBeLessThan(1e-8);
    expect(luckOfShares({ part: 0, whole: 0 }, { part: 3, whole: 10 })).toBe(1);
  });
  it('for few, which is throwing a coin when both had the same money', () => {
    // 8 heads or more in 10, or 8 tails or more: 2 * (45 + 10 + 1) / 1024.
    expect(luckOfFew({ part: 8, whole: 100 }, { part: 2, whole: 100 })).toBeCloseTo(112 / 1024, 6);
    expect(luckOfFew({ part: 10, whole: 100 }, { part: 0, whole: 100 })).toBeCloseTo(2 / 1024, 6);
    expect(luckOfFew({ part: 5, whole: 100 }, { part: 5, whole: 100 })).toBeCloseTo(1, 6);
    // Twice the money, twice the sales: nothing to see.
    expect(luckOfFew({ part: 20, whole: 200 }, { part: 10, whole: 100 })).toBeCloseTo(1, 6);
    // With very many it goes over into the other test.
    expect(luckOfFew({ part: 2100, whole: 100 }, { part: 1901, whole: 100 })).toBeCloseTo(luckOfFew({ part: 2100, whole: 100 }, { part: 1900, whole: 100 }), 2);
    expect(luckOfFew({ part: 0, whole: 100 }, { part: 0, whole: 100 })).toBe(1);
  });
});

const NONE: AdNumbers = { spend: null, impressions: null, stopped: null, stayed: null, clicks: null, sales: null };
const ad = (id: string, ...rows: Partial<Tested['rows'][number]>[]): Tested => ({ id, label: id, about: '', sequenceIds: [id], rows: rows.map((r) => ({ ...NONE, beside: '', ...r })) });

describe('the verdict', () => {
  it('waits for more when a gap is large but comes up by luck too often', () => {
    // The usual 5 in 100 would call this one a win. People look more than once, so it takes less than 2 in 100.
    const r = readResults([ad('H1', { impressions: 1000, stopped: 345 }), ad('H2', { impressions: 1000, stopped: 300 })]);
    expect(luckOfShares({ part: 345, whole: 1000 }, { part: 300, whole: 1000 })).toBeCloseTo(0.0313, 3);
    expect(r).toMatchObject({ state: 'ahead', winnerId: null });
  });
  it('names a winner when the gap is large and hardly luck', () => {
    const r = readResults([ad('H1', { impressions: 9000, stopped: 2100 }), ad('H2', { impressions: 9000, stopped: 3300 }), ad('H3', { impressions: 9000, stopped: 1200 })]);
    expect(r).toMatchObject({ state: 'won', winnerId: 'H2', title: 'H2 won', measure: 'stops', text: '37% stopped with H2, against 23% with H1.' });
    expect(r.sure).toBe('If the best two were equally good, a gap this large would still come up by luck less than once in 1,000 times.');
    expect(r.ads.map((a) => [a.id, a.state])).toEqual([['H2', 'won'], ['H1', 'behind'], ['H3', 'behind']]);
    expect(r.ads[2]!.text).toBe('Fewer people stop. It needs another opening.');
  });
  it('does not call a lead a win while it may be luck', () => {
    const r = readResults([ad('H1', { impressions: 1000, stopped: 340 }), ad('H2', { impressions: 1000, stopped: 300 })]);
    expect(r).toMatchObject({ state: 'ahead', winnerId: null, title: 'H1 is ahead, but that is not sure yet' });
    expect(r.sure).toBe('If both were equally good, a gap this large would still come up by luck about 6 times in 100. If the gap stays like this, about 3 times as many views will settle it.');
  });
  it('never calls a small difference a winner, however many views there are', () => {
    // 5% better, and certainly not luck.
    const r = readResults([ad('H1', { impressions: 400_000, stopped: 126_000 }), ad('H2', { impressions: 400_000, stopped: 120_000 })]);
    expect(r).toMatchObject({ state: 'same', winnerId: null, title: 'H1 and H2 do about the same', text: '32% stopped with H1, against 30% with H2. That is too close to matter.' });
  });
  it('says nothing from a few views', () => {
    const r = readResults([ad('H1', { impressions: 200, stopped: 90 }), ad('H2', { impressions: 210, stopped: 40 })]);
    expect(r).toMatchObject({ state: 'early', winnerId: null, sure: '' });
    expect(r.ads[0]!.text).toBe('Seen 200 times. Wait for 1,000.');
    expect(readResults([])).toMatchObject({ state: 'early', ads: [], measures: [] });
    expect(readResults([ad('H1', { impressions: 9000, stopped: 3300 })])).toMatchObject({ state: 'early' });
  });
  it('goes by sales as soon as there are enough of them, then by clicks, then by stops', () => {
    const rows = (sales: number, clicks: number) => ({ impressions: 20000, stopped: 6000, spend: 200, sales, clicks });
    expect(readResults([ad('A', rows(30, 300)), ad('B', rows(12, 300))])).toMatchObject({ measure: 'sales', state: 'won', winnerId: 'A', text: 'A sale costs 6.67 with "A", against 16.67 with "B".' });
    expect(readResults([ad('A', rows(3, 300)), ad('B', rows(1, 200))])).toMatchObject({ measure: 'clicks', winnerId: 'A', text: '1.5% clicked with "A", against 1.0% with "B".', measures: ['sales', 'clicks', 'stops'] });
    expect(readResults([ad('A', rows(3, 9)), ad('B', rows(1, 4))])).toMatchObject({ measure: 'stops', state: 'same' });
    expect(readResults([ad('A', rows(30, 300)), ad('B', rows(12, 300))], 'clicks')).toMatchObject({ measure: 'clicks', state: 'same' });
  });
  it('does not let one lucky sale for three dollars lead', () => {
    const r = readResults([ad('A', { spend: 3, sales: 1 }), ad('B', { spend: 200, sales: 16 }), ad('C', { spend: 200, sales: 14 })], 'sales');
    expect(r.title).toBe('No winner yet');
    expect(r.ads.at(-1)).toMatchObject({ id: 'A', state: 'early', text: 'Only 3 spent, and a sale costs about 13. That is too little to judge.' });
  });
  it('says when the winner by clicks is not the one that sells', () => {
    const r = readResults([ad('A', { impressions: 20000, clicks: 400, spend: 100, sales: 2 }), ad('B', { impressions: 20000, clicks: 250, spend: 100, sales: 9 })]);
    expect(r).toMatchObject({ measure: 'clicks', winnerId: 'A' });
    expect(r.text).toBe('2.0% clicked with "A", against 1.3% with "B". But "B" sells for less so far: 11.11 a sale against 50.00. Sales count for more, so look again when there are more of them.');
  });
  it('does not fall for a hook that only ran in the better place', () => {
    const [tall, square] = [(views: number) => ({ beside: '9:16', impressions: views, stopped: views * 0.4 }), (views: number) => ({ beside: '1:1', impressions: views, stopped: views * 0.1 })];
    // In each shape they do exactly the same. Added up, 37% stop against 13%.
    const uneven = readResults([ad('H1', tall(8000), square(1000)), ad('H2', tall(1000), square(8000))]);
    expect(uneven).toMatchObject({ state: 'uneven', winnerId: null, title: 'Not a fair comparison', text: expect.stringContaining('the gap is gone') });
    // Nor is the opening of the other one blamed for it.
    expect(uneven.ads.map((a) => [a.state, a.text])).toEqual([['level', ''], ['level', '']]);
    expect(readResults([ad('H1', tall(8000)), ad('H2', square(8000))])).toMatchObject({ state: 'uneven', text: expect.stringContaining('never ran in the same shape') });
    // The other way round, a real lead holds although the shapes got different budgets.
    expect(readResults([ad('H1', tall(8000), square(1000)), ad('H2', { beside: '9:16', impressions: 1000, stopped: 250 }, { beside: '1:1', impressions: 8000, stopped: 500 })])).toMatchObject({ state: 'won', winnerId: 'H1' });
  });
  it('says why it goes by what it goes by', () => {
    const rows = { impressions: 20000, stopped: 6000, spend: 200, sales: 3, clicks: 9 };
    expect(readResults([ad('A', rows), ad('B', rows)]).by).toMatch(/^There are too few sales and clicks to compare yet\. Stops for every view/);
    expect(readResults([ad('A', { ...rows, sales: null, clicks: null }), ad('B', rows)], 'stops').by).toMatch(/^There are too few/);
    expect(readResults([ad('A', { impressions: 9000, clicks: 400 }), ad('B', { impressions: 9000, clicks: 300 })]).by).toMatch(/^The table says nothing about sales\./);
    expect(readResults([ad('A', { ...rows, sales: 40 }), ad('B', { ...rows, sales: 30 })]).by).toBe('Sales for the same money, which is what counts in the end.');
  });
  it('adds up the rows of one ad, and leaves out views without video plays', () => {
    const t = ad('A', { impressions: 1000, stopped: 300 }, { impressions: 2000, stopped: 500 }, { impressions: 50000 });
    expect(countOf(t.rows, 'stopped', 'impressions')).toEqual({ part: 800, whole: 3000 });
    expect(countOf([], 'clicks', 'impressions')).toBeNull();
  });
  it('says how far off a number can still be', () => {
    const of = (measure: 'stops' | 'sales', row: Partial<AdNumbers>) => explain(measure, readResults([ad('A', row), ad('B', row)], measure).ads[0]!);
    // 300 of 1,000: 27.2% to 32.9% by Wilson's formula.
    expect(of('stops', { impressions: 1000, stopped: 300 })).toBe('300 stops in 1,000 views. In the long run it most likely lies between 27% and 33%.');
    expect(of('sales', { spend: 400, sales: 16 })).toBe('16 sales for 400.00. In the long run a sale most likely costs between 15.32 and 40.81.');
    expect(of('sales', { spend: 60, sales: 0 })).toBe('0 sales for 60.00. In the long run a sale most likely costs more than 20.00.');
  });
  it('prints two rates so that they can be told apart', () => {
    expect(printRates('stops', 0.314, 0.309)).toEqual(['31.4%', '30.9%']);
    expect(printRates('sales', 0.1, 0.05)).toEqual(['10.00', '20.00']);
    expect(printRates('sales', 0.1, 0)).toEqual(['10.00', 'no sales']);
  });
});

/** The same dice every time. */
function dice(seed: number): () => number {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

describe('tried many times', () => {
  const random = dice(5);
  /** So many of `n` that each has the chance `p`, by the normal curve, which is close enough for these sizes. */
  const draw = (n: number, p: number) => {
    const normal = Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
    return Math.max(0, Math.round(n * p + normal * Math.sqrt(n * p * (1 - p))));
  };
  const won = (times: number, ads: (i: number) => Tested[]) => Array.from({ length: times }, (_, i) => readResults(ads(i))).filter((r) => r.state === 'won').length / times;

  it('equal ads hardly ever have a winner', () => {
    for (const many of [2, 3, 6]) {
      expect(won(1500, () => Array.from({ length: many }, (_, i) => ad(`H${i}`, { impressions: 1500, stopped: draw(1500, 0.3) })))).toBeLessThan(0.05);
      expect(won(1500, () => Array.from({ length: many }, (_, i) => ad(`H${i}`, { impressions: 5000, clicks: draw(5000, 0.012) })))).toBeLessThan(0.05);
      expect(won(1500, () => Array.from({ length: many }, (_, i) => ad(`H${i}`, { spend: 300, sales: draw(3000, 0.006) })))).toBeLessThan(0.05);
    }
  });
  it('one that is a good deal better is nearly always found', () => {
    const wins = won(500, () => [ad('A', { impressions: 5000, stopped: draw(5000, 0.38) }), ad('B', { impressions: 5000, stopped: draw(5000, 0.3) }), ad('C', { impressions: 5000, stopped: draw(5000, 0.3) })]);
    expect(wins).toBeGreaterThan(0.95);
  });
});

/** Two hooks in two shapes with one script, and the numbers of each. */
function tested(): { project: Project; ids: string[]; hooks: string[] } {
  let project = makeProject('Pan', 'ad');
  const run = <T>(name: string, input: unknown): T => {
    const result = runCommand(project, name, input);
    project = result.project;
    return result.output as T;
  };
  const { scriptId } = run<{ scriptId: string }>('add_script', { title: 'PAS', beats: [{ role: 'hook', vo: 'Stop.', seconds: 2 }, { role: 'cta', overlay: 'Shop now', seconds: 3 }] });
  const { hooks } = run<{ hooks: { id: string }[] }>('add_hooks', { hooks: [{ verbal: 'Which one?', patternId: 'which-one' }, { verbal: 'Four pans.' }] });
  const { sequences } = run<{ sequences: { sequenceId: string; name: string }[] }>('build_ads', { scriptIds: [scriptId], hookIds: hooks.map((h) => h.id), aspects: ['9:16', '1:1'] });
  run('set_ad_results', { source: 'Meta', rows: sequences.map((s, i) => ({ name: s.name, impressions: 3000, stopped: [1200, 1100, 800, 780][i] })) });
  return { project, ids: sequences.map((s) => s.sequenceId), hooks: hooks.map((h) => h.id) };
}

describe('what is compared', () => {
  const { project, ids, hooks } = tested();
  const results = project.ad.results!;
  it('is the hook, over all shapes of it', () => {
    expect(waysToCompare(project, results)).toEqual(['hook', 'ad']);
    expect(testedBy(project, results, 'hook')).toMatchObject([{ id: hooks[0], label: 'H1', about: 'Which one?', sequenceIds: [ids[0], ids[1]] }, { id: hooks[1], label: 'H2' }]);
    expect(testedBy(project, results, 'ad').map((t) => t.label)).toEqual(['H1 · 9:16', 'H1 · 1:1', 'H2 · 9:16', 'H2 · 1:1']);
  });
  it('leads to a test that changes one thing', () => {
    const by = testedBy(project, results, 'hook');
    const next = nextTests(project, 'hook', by, readResults(by));
    expect(next.map((n) => n.does)).toEqual(['vary', 'picture', 'ending', null]);
    expect(next[0]).toMatchObject({ ids: [hooks[0]], title: 'Write more openings like H1', why: expect.stringContaining('answer in their head') });
    expect(next[3]).toMatchObject({ title: 'Stop H2', ids: [] });
    // Once it is marked for a test, there is something to take out.
    const { project: marked } = runCommand(project, 'set_hook', { hookId: hooks[1], picked: true });
    expect(nextTests(marked, 'hook', by, readResults(by))[3]).toMatchObject({ does: 'drop', ids: [hooks[1]] });
  });
  it('is something else entirely when they are all alike', () => {
    const close = testedBy(project, { ...results, rows: results.rows.map((r) => ({ ...r, stopped: 900 })) }, 'hook');
    const reading = readResults(close);
    expect(reading.state).toBe('same');
    // One is a question, the other nobody's pattern.
    expect(nextTests(project, 'hook', close, reading)).toEqual([{ does: 'hooks', ids: [], title: 'Test something bolder', why: expect.stringContaining('Not in this test: warning, curiosity and against the grain.') }]);
  });
});
