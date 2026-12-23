import { describe, expect, it } from 'vitest';
import type { CardContent, CardValue } from '../types';
import { barsAt, cardFields, cardTemplate, cardTroubles, chartAt, startValues } from './index';
import { counted, linesOf, partsOf, readChart, readFigure, readFigures, ringParts } from './figures';

/** Rows as "name=number", with a star at the one that is picked out. */
const rows = (text: string): string[] => readChart(text).rows.map((r) => `${r.picked ? '*' : ''}${r.label}=${r.figures.map((f) => f?.text ?? '-').join('/')}`);

describe('a number as somebody wrote it', () => {
  it('knows what it is worth beside others', () => {
    const worth = (text: string) => readFigure(text)!.value;
    expect(['62%', '€1.2K', '1,234.50', '1.234,50 €', '12 500 €', '3 out of 4', '4.8/5 stars', '-12%', '−3.5', '1.2 million people', '3 hours', '20 min'].map(worth))
      .toEqual([62, 1200, 1234.5, 1234.5, 12_500, 75, 96, -12, -3.5, 1_200_000, 10_800, 1200]);
  });

  it('knows what it counts, so that bars of different things are not drawn beside each other', () => {
    const unit = (text: string) => readFigure(text)!.unit;
    expect(['62%', '3 out of 4', '€29', '29 €', '3 hours', '20 min', '12 stars', '1.2M users', '5/month', '214'].map(unit)).toEqual(['%', '%', '€', '€', 'time', 'time', 'stars', 'users', '/month', '']);
  });

  it('knows how much of a whole it is, when it says so', () => {
    expect(['62%', '3 out of 4', '1 in 5', '4.5/5'].map((t) => readFigure(t)!.share)).toEqual([0.62, 0.75, 0.2, 0.9]);
    expect(readFigure('214')!.share).toBe(null);
  });

  it('leaves alone what is no amount', () => {
    for (const text of ['24/7', '12:30', '10–15%', 'Q1', 'Week 1', 'iPhone 15', 'sold out', '']) expect(readFigure(text), text).toBe(null);
  });

  it('lets one number of a column say what the comma means in all of them', () => {
    expect(readFigures(['1,234', '12,5']).map((f) => f!.value)).toEqual([1.234, 12.5]);
    expect(readFigures(['1,234', '12.5']).map((f) => f!.value)).toEqual([1234, 12.5]);
  });

  it('counts up in the way it is written, and ends as exactly what was written', () => {
    const way = (text: string) => [0, 0.5, 1].map((share) => counted(readFigure(text)!, share));
    expect(way('€1,234.50')).toEqual(['€0.00', '€617.25', '€1,234.50']);
    expect(way('12 500 €')).toEqual(['0 €', '6 250 €', '12 500 €']);
    expect(way('3 out of 4')).toEqual(['0 out of 4', '2 out of 4', '3 out of 4']);
    expect(way('+38 %')).toEqual(['+0 %', '+19 %', '+38 %']);
    expect(way('1 in 5')).toEqual(['1 in 5', '1 in 5', '1 in 5']);
  });
});

describe('rows for a chart', () => {
  it('are typed line by line, with the number at the end or in front', () => {
    expect(rows('Ours: 62%\nOthers – 38%\n\n- Nobody 0%')).toEqual(['Ours=62%', 'Others=38%', 'Nobody=0%']);
    expect(rows('62% said yes\n3 days delivery\n2x faster\n3 in 4 would buy it again')).toEqual(['said yes=62%', 'delivery=3 days', 'faster=2x', 'would buy it again=3 in 4']);
    expect(rows('Ours: 62% (survey of 214)\nOthers (38%)')).toEqual(['Ours (survey of 214)=62%', 'Others=38%']);
  });

  it('may have numbers in their names', () => {
    expect(rows('Week 1 120\nWeek 2 180')).toEqual(['Week 1=120', 'Week 2=180']);
    expect(rows('2024 120\nQ1 2025: 1.2M\nModel 3 45 units')).toEqual(['2024=120', 'Q1 2025=1.2M', 'Model 3=45 units']);
  });

  it('take a dash for a minus only when it touches the number', () => {
    expect(readChart('Returns -12%\nReturns - 12%').rows.map((r) => r.figures[0]!.value)).toEqual([-12, 12]);
  });

  it('pick out the one with a star, wherever it stands', () => {
    expect(rows('* Ours 62%\nOthers 38%')).toEqual(['*Ours=62%', 'Others=38%']);
    expect(rows('*Ours* 62%\nOthers 38%')).toEqual(['*Ours=62%', 'Others=38%']);
    expect(rows('*Ours\t62%\nOthers\t38%')).toEqual(['*Ours=62%', 'Others=38%']);
  });

  it('come out of a spreadsheet or a CSV file, with or without a row of names', () => {
    expect(rows('Month,Sales\nJan,12\nFeb,14')).toEqual(['Jan=12', 'Feb=14']);
    expect(rows('Pfanne, klein;12,50\nPfanne;17,50')).toEqual(['Pfanne, klein=12,50', 'Pfanne=17,50']);
    expect(rows('2024,120\n2025,180')).toEqual(['2024=120', '2025=180']);
    expect(rows('1\tGermany\t62%\n2\tFrance\t30%')).toEqual(['Germany=62%', 'France=30%']);
    // A comma inside of a number, and one inside of a name.
    expect(rows('Revenue 1,234\nCosts 1,900')).toEqual(['Revenue=1,234', 'Costs=1,900']);
    expect(rows('Coffee, black 12\nTea, green 8')).toEqual(['Coffee, black=12', 'Tea, green=8']);
  });

  it('have a number for every column, and a gap where nothing was measured', () => {
    const { columns, rows: found } = readChart('Month\t*Ours\tOthers\n2024\t12\t10\n2025\t18\t');
    expect(columns).toEqual([{ name: 'Ours', picked: true }, { name: 'Others', picked: false }]);
    expect(found.map((r) => [r.label, ...r.figures.map((f) => f?.value ?? null)])).toEqual([['2024', 12, 10], ['2025', 18, null]]);
    expect(readChart('Product\t2024\t2025\nOurs\t12\t15\nOthers\t10\t9').columns.map((c) => c.name)).toEqual(['2024', '2025']);
  });

  it('are turned when the table lies on its side', () => {
    expect(rows('Jan\tFeb\tMar\n12\t14\t18')).toEqual(['Jan=12', 'Feb=14', 'Mar=18']);
    expect(rows('\t2023\t2024\nSales\t1,2\t1,4')).toEqual(['2023=1,2', '2024=1,4']);
  });

  it('say which lines have no number', () => {
    expect(readChart('Share of people\nOurs 62%\nOthers')).toMatchObject({ rows: [{ label: 'Ours' }], left: ['Share of people', 'Others'] });
    expect(readChart('')).toMatchObject({ rows: [], left: [] });
  });
});

describe('what a chart shows of them', () => {
  const chart = (template: string, data: string, more: Record<string, CardValue> = {}): CardContent => ({ template, width: 0.8, fields: { ...startValues(cardTemplate(template)!.fields), data, ...more } });
  const trouble = (template: string, data: string) => cardTroubles(chart(template, data)).join(' ');

  it('leaves the place of a month without a number in a line, and nothing of it among bars', () => {
    const data = 'Month\tOrders\nJan\t120\nFeb\t\nMar\t160\nApr\t';
    expect(rows(data)).toEqual(['Jan=120', 'Feb=-', 'Mar=160']);
    expect(partsOf(cardFields(chart('bars', data))).map((p) => p.label)).toEqual(['Jan', 'Mar']);
    expect(trouble('bars', data)).toMatch(/no number in "Apr" and "Feb"/);
    expect(trouble('line', data)).toMatch(/no number in "Apr", so that line is left out/);
  });

  it('says what cannot be compared, and what a ring cannot show', () => {
    expect(trouble('bars', 'Ours 62%\nOthers 38%')).toBe('');
    expect(trouble('bars', 'What we found')).toMatch(/needs numbers/);
    expect(trouble('bars', 'Price €29\nWeight 3 kg')).toMatch(/"€29" and "3 kg" are different things/);
    expect(trouble('bars', 'By hand 3 hours\nWith us 20 min')).toBe('');
    expect(trouble('bars', 'Year\tOurs\tOthers\n2024\t12\t10\n2025\t18\t11')).toMatch(/Only "Ours" is shown/);
    expect(trouble('line', 'Year\tOurs\tOthers\n2024\t12\t10\n2025\t18\t11')).toBe('');
    expect(trouble('line', 'Now 12')).toMatch(/at least two/);
    expect(trouble('ring', 'would buy it again 3 out of 4')).toBe('');
    expect(trouble('ring', 'orders 1,240')).toMatch(/3 out of 4.*"1,240" is a counting number/);
    expect(trouble('ring', 'Taste 62%\nPrice 48%')).toMatch(/Together these are 110%.*bar chart/);
    expect(trouble('ring', 'Up 60\nDown -10')).toMatch(/less than nothing/);
    expect(trouble('ring', 'a 1\nb 1\nc 1\nd 1\ne 1\nf 1\ng 1')).toMatch(/More than six/);
  });

  it('gives a ring the shares as they are, and amounts as parts of their sum', () => {
    const parts = (data: string) => ringParts(cardFields(chart('ring', data)));
    expect(parts('Ours 60%\nOthers 20%')).toEqual([0.6, 0.2]);
    expect(parts('Morning 30\nEvening 10')).toEqual([0.75, 0.25]);
    expect(parts('Taste 60%\nPrice 60%')).toEqual([0.5, 0.5]);
    expect(parts('nothing')).toEqual([]);
  });

  it('picks out the column with a star, else the first', () => {
    const picked = (head: string) => linesOf(cardFields(chart('line', `${head}\n2024\t1\t2\t3\t4\n2025\t2\t3\t4\t5`))).map((l) => `${l.picked ? '*' : ''}${l.name}`);
    expect(picked('Year\tA\tB\tC\tD')).toEqual(['*A', 'B', 'C']);
    expect(picked('Year\tA\t*B\tC\tD')).toEqual(['A', '*B', 'C']);
  });

  it('builds itself up one after the other, stands still then, and is all there at once without a build', () => {
    const bars = cardFields(chart('bars', 'a 1\nb 2\nc 3', { build: 1 }));
    expect(barsAt(bars, 0).grown).toEqual([0, 0, 0]);
    const [a, b, c] = barsAt(bars, 0.35 + 0.5).grown as [number, number, number];
    expect(a > b && b > c && c > 0).toBe(true);
    expect(barsAt(bars, 1.35).grown).toEqual([1, 1, 1]);
    expect(barsAt(cardFields(chart('bars', 'a 1\nb 2', { build: 0 })), 0).grown).toEqual([1, 1]);
    const line = cardFields(chart('line', 'a 1\nb 2', { build: 1 }));
    expect([0, 0.85, 1.35].map((t) => chartAt(line, t).built)).toEqual([0, 0.5, 1]);
    expect(chartAt(line, 9)).toEqual(chartAt(line, 3));
    expect(chartAt(cardFields(chart('line', 'a 1\nb 2', { build: 0 })), 0)).toEqual({ built: 1, landed: 1 });
  });
});
