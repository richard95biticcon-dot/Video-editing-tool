/** Reads what the ad accounts export, and says in plain words what it means and what to make next. */
import { LESSONS, familyOf } from './plan';
import { sameLine } from './wording';

export interface Numbers {
  spend: number | null;
  impressions: number | null;
  /** 3-second plays on Meta, 2-second views on TikTok. */
  hooked: number | null;
  /** ThruPlays on Meta, 6-second views on TikTok. */
  held: number | null;
  clicks: number | null;
  sales: number | null;
}
export type Metric = keyof Numbers;
export const NO_NUMBERS: Numbers = { spend: null, impressions: null, hooked: null, held: null, clicks: null, sales: null };

export const METRICS: { id: Metric; label: string; about: string }[] = [
  { id: 'spend', label: 'Spend', about: 'What this ad has cost so far.' },
  { id: 'impressions', label: 'Impressions', about: 'How often it was shown.' },
  { id: 'hooked', label: 'Stopped', about: '3-second video plays on Meta, 2-second views on TikTok. The hook did its job.' },
  { id: 'held', label: 'Stayed', about: 'ThruPlays on Meta, 6-second views on TikTok. The rest of the ad did its job.' },
  { id: 'clicks', label: 'Clicks', about: 'Link clicks, not likes or taps on "more".' },
  { id: 'sales', label: 'Sales', about: 'Purchases, sign-ups or whatever the campaign counts.' },
];

/** Which column a header belongs to. Reports change their wording, so this goes by what the words mean. */
const HEADERS: [Metric | 'name', RegExp][] = [
  ['name', /^(?:ad name|ad|creative(?: name)?|name|video(?: name)?|asset|werbeanzeigenname|nom de la publicité)$/i],
  ['spend', /^(?:amount spent|spend|spent|cost|total cost|ausgegebener betrag|kosten)(?:\s*\(.*\))?$/i],
  ['impressions', /^(?:impressions?|impr\.?|impressionen)$/i],
  ['hooked', /^(?:3[- ]second (?:video )?(?:plays|views)|2[- ]second (?:video )?views|video plays at 3s|3s (?:plays|views)|thumb ?stops?|hooked)$/i],
  ['held', /^(?:thru ?plays?|6[- ]second (?:video )?views|(?:focused )?6s views|15[- ]second (?:video )?(?:plays|views)|held)$/i],
  ['clicks', /^(?:link clicks|clicks? \((?:destination|link)\)|outbound clicks|destination clicks|clicks|link-klicks)$/i],
  ['sales', /^(?:purchases|website purchases|results?|conversions?|leads?|sign-?ups?|orders|sales|käufe|ergebnisse|installs|app installs)$/i],
];

/** "1,234.50", "1.234,50", "$1 234" and "12%" as numbers. Null when there is nothing to read. */
export function readNumber(text: string): number | null {
  const digits = text.replace(/[^\d.,-]/g, '');
  if (!/\d/.test(digits)) return null;
  const [dot, comma] = [digits.lastIndexOf('.'), digits.lastIndexOf(',')];
  // The last of the two is the decimal point, unless it is the only one and is followed by exactly three digits.
  const last = Math.max(dot, comma);
  const both = dot >= 0 && comma >= 0;
  const isPoint = last >= 0 && (both || digits.length - last - 1 !== 3 || /^-?0[.,]/.test(digits)) && digits.split(digits[last]!).length === 2;
  const plain = isPoint ? `${digits.slice(0, last).replace(/[.,]/g, '')}.${digits.slice(last + 1)}` : digits.replace(/[.,]/g, '');
  const value = Number(plain);
  return Number.isFinite(value) ? value : null;
}

/** Splits pasted cells or a CSV file into rows. Quotes may hold separators and line breaks. */
export function readCells(text: string): string[][] {
  const head = text.slice(0, text.indexOf('\n') < 0 ? text.length : text.indexOf('\n'));
  const between = ['\t', ';', ','].map((mark) => [mark, head.split(mark).length] as const).sort((a, b) => b[1] - a[1])[0]![0];
  const rows: string[][] = [[]];
  let cell = '';
  let quoted = false;
  const end = () => {
    rows.at(-1)!.push(cell.trim());
    cell = '';
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (c === '"' && !cell.trim()) quoted = true;
    else if (c === between) end();
    else if (c === '\n') {
      end();
      rows.push([]);
    } else if (c !== '\r') cell += c;
  }
  end();
  return rows.filter((r) => r.some(Boolean));
}

export interface ReadRow {
  name: string;
  numbers: Numbers;
}

export interface ReadTable {
  rows: ReadRow[];
  /** Headers that were understood, for telling the person what was read. */
  found: Metric[];
  problem: string | null;
}

export function readTable(text: string): ReadTable {
  const cells = readCells(text.trim());
  const columnsOf = (row: string[]) => row.map((h) => HEADERS.find(([, test]) => test.test(h.replace(/^\ufeff/, '').trim()))?.[0] ?? null);
  // Some reports put a title or a date range above the headers.
  const at = cells.slice(0, 10).findIndex((row) => columnsOf(row).includes('name') && columnsOf(row).some((c) => c && c !== 'name'));
  if (at < 0) return { rows: [], found: [], problem: 'No headers were found. Copy the table with its first row, and make sure one column is called "Ad name".' };
  const columns = columnsOf(cells[at]!);
  const found = METRICS.map((m) => m.id).filter((id) => columns.includes(id));
  const nameAt = columns.indexOf('name');
  const rows = cells.slice(at + 1).filter((r) => r[nameAt] && !/^(?:total|results from|gesamt)\b/i.test(r[nameAt]!)).map((r) => ({
    name: r[nameAt]!,
    numbers: Object.fromEntries(METRICS.map(({ id }) => [id, columns.includes(id) ? readNumber(r[columns.indexOf(id)] ?? '') : null])) as unknown as Numbers,
  }));
  return { rows, found, problem: rows.length ? null : 'There are headers but no rows below them.' };
}

/** Finds the ad a row belongs to. Ad accounts add dates and copies to names, so the longest name inside wins. */
export function matchAd<T extends { id: string; name: string }>(rowName: string, ads: readonly T[]): T | null {
  const row = sameLine(rowName);
  return ads.find((a) => sameLine(a.name) === row) ?? [...ads].sort((a, b) => b.name.length - a.name.length).find((a) => sameLine(a.name) && ` ${row} `.includes(` ${sameLine(a.name)} `)) ?? null;
}

// ---------------------------------------------------------------------------------------------------------------------
// What the numbers say

export interface Rates {
  /** Stopped of all who were shown it. */
  hook: number | null;
  /** Stayed of those who stopped. */
  hold: number | null;
  ctr: number | null;
  /** Spend for each sale. */
  cpa: number | null;
}

const share = (part: number | null, whole: number | null): number | null => (part === null || !whole ? null : part / whole);

export const ratesOf = (n: Numbers): Rates => ({ hook: share(n.hooked, n.impressions), hold: share(n.held, n.hooked), ctr: share(n.clicks, n.impressions), cpa: share(n.spend, n.sales) });

/** How likely a difference this large is by chance alone, comparing two shares. 1 means no difference at all. */
export function chance(a: { part: number; whole: number }, b: { part: number; whole: number }): number {
  if (!a.whole || !b.whole) return 1;
  const pooled = (a.part + b.part) / (a.whole + b.whole);
  const error = Math.sqrt(pooled * (1 - pooled) * (1 / a.whole + 1 / b.whole));
  if (!error) return 1;
  const z = Math.abs(a.part / a.whole - b.part / b.whole) / error;
  // Two-sided tail of the normal curve, after Abramowitz and Stegun 26.2.17.
  const t = 1 / (1 + 0.2316419 * z);
  const tail = (Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI)) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return Math.min(1, 2 * tail);
}

/** Below this many views, a hook rate still moves by several points from one day to the next. */
export const ENOUGH_VIEWS = 1000;

export interface TestedAd {
  id: string;
  /** "H2 · Question" */
  label: string;
  patternId: string | null;
  numbers: Numbers;
}

export type Verdict = 'winner' | 'leading' | 'fine' | 'weak' | 'early';

export interface AdReading {
  id: string;
  verdict: Verdict;
  text: string;
}

export interface Reading {
  /** "clear": hardly chance any more. "likely": worth betting on. "early": do not decide yet. */
  sure: 'clear' | 'likely' | 'early';
  title: string;
  text: string;
  winnerId: string | null;
  ads: AdReading[];
  next: string[];
}

const percent = (n: number): string => `${(n * 100).toFixed(n < 0.1 ? 1 : 0)}%`;

/** Where this ad loses people, which is what to change next time. */
function diagnose({ hook, hold, ctr, cpa }: Rates, average: Rates): string {
  const low = (value: number | null, mean: number | null, floor: number) => value !== null && (value < floor || (mean !== null && value < mean * 0.8));
  if (hook === null) return ctr === null ? 'Nothing to read yet.' : low(ctr, average.ctr, 0.005) ? 'Seen, but hardly anybody clicks.' : 'Clicks are fine. Add the 3-second plays to see how the hook does.';
  if (low(hook, average.hook, 0.15)) return low(hold, average.hold, 0.15) ? 'Few stop and few stay. Drop it.' : hold !== null && !low(hold, average.hold, 0.15) ? 'Few stop, but those who do stay. The script is good: give it another hook.' : 'Too few people stop. It needs another hook.';
  if (low(hold, average.hold, 0.15)) return 'The hook works, then they leave. Keep the hook and tighten what comes right after it.';
  if (low(ctr, average.ctr, 0.005)) return 'They watch, but do not click. Try another ending or a clearer offer.';
  if (cpa !== null && average.cpa !== null && cpa > average.cpa * 1.4) return 'They click, but do not buy. Look at the page and the price, not at the ad.';
  return 'Does its job at every step.';
}

export function readResults(tested: TestedAd[]): Reading {
  const rated = tested.map((ad) => ({ ad, rates: ratesOf(ad.numbers) }));
  const mean = (key: keyof Rates): number | null => {
    const values = rated.map((r) => r.rates[key]).filter((v): v is number => v !== null);
    return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  };
  const average: Rates = { hook: mean('hook'), hold: mean('hold'), ctr: mean('ctr'), cpa: mean('cpa') };
  // Judged by how many stop, or by clicks when the report does not say.
  const by = average.hook !== null ? ('hooked' as const) : ('clicks' as const);
  const rate = by === 'hooked' ? 'hook' : 'ctr';
  const ranked = rated.filter((r) => r.rates[rate] !== null).sort((a, b) => b.rates[rate]! - a.rates[rate]!);
  const enough = ranked.filter((r) => (r.ad.numbers.impressions ?? 0) >= ENOUGH_VIEWS);
  const [first, second] = enough;
  const early = (text: string, title: string): Reading => ({
    sure: 'early', title, text, winnerId: null, next: [],
    ads: rated.map(({ ad, rates }) => ({ id: ad.id, verdict: 'early' as const, text: (ad.numbers.impressions ?? 0) >= ENOUGH_VIEWS ? diagnose(rates, average) : ad.numbers.impressions === null ? 'No numbers yet.' : `Seen ${ad.numbers.impressions} times. Wait for ${ENOUGH_VIEWS}.` })),
  });
  if (!ranked.length) return early('Paste the report of your ad account, or type the numbers in.', 'No numbers yet');
  if (!first || !second) return early(`Let every ad be seen at least ${ENOUGH_VIEWS.toLocaleString('en')} times before you read anything into the numbers. Under that, they still jump from day to day.`, 'Too early to tell');

  const of = (r: (typeof enough)[number]) => ({ part: r.ad.numbers[by]!, whole: r.ad.numbers.impressions! });
  const p = chance(of(first), of(second));
  const rest = enough.slice(1).reduce((sum, r) => ({ part: sum.part + of(r).part, whole: sum.whole + of(r).whole }), { part: 0, whole: 0 });
  const againstAll = chance(of(first), rest);
  const sure = p < 0.05 ? 'clear' : againstAll < 0.05 || p < 0.2 ? 'likely' : 'early';
  const what = by === 'hooked' ? 'stopped' : 'clicked';
  const lead = `${percent(first.rates[rate]!)} of people ${what}, against ${percent(second.rates[rate]!)} for ${second.ad.label}.`;
  const family = familyOf(first.ad);
  const cheapest = enough.filter((r) => r.rates.cpa !== null && (r.ad.numbers.sales ?? 0) >= 10).sort((a, b) => a.rates.cpa! - b.rates.cpa!)[0];
  const ads = rated.map(({ ad, rates }): AdReading => {
    if ((ad.numbers.impressions ?? 0) < ENOUGH_VIEWS) return { id: ad.id, verdict: 'early', text: ad.numbers.impressions === null ? 'No numbers yet.' : `Seen ${ad.numbers.impressions} times. Wait for ${ENOUGH_VIEWS}.` };
    const verdict: Verdict = ad.id === first.ad.id && sure !== 'early' ? (sure === 'clear' ? 'winner' : 'leading') : (rates[rate] ?? 0) < (average[rate] ?? 0) * 0.8 ? 'weak' : 'fine';
    return { id: ad.id, verdict, text: diagnose(rates, average) };
  });
  if (sure === 'early') {
    return { sure, title: 'No winner yet', text: `${first.ad.label} is ahead: ${lead} That can still be chance. Let them run on, or stop the weakest and give its budget to the others.`, winnerId: null, ads, next: ['Wait until every ad has been seen about twice as often, then look again.'] };
  }
  const next = [
    ...(family ? [`${LESSONS[family].wins} ${LESSONS[family].next}`] : ['Write three more wordings of this one.']),
    'Then keep the winner, and test three new first frames in front of the same words.',
    ...(cheapest && cheapest.ad.id !== first.ad.id ? [`${cheapest.ad.label} sells for less (${Math.round(cheapest.rates.cpa!)} a sale). Give it more budget: sales count for more than stops.`] : []),
  ];
  return { sure, title: sure === 'clear' ? `${first.ad.label} won` : `${first.ad.label} is probably the winner`, text: `${lead} ${sure === 'clear' ? 'A gap like that is hardly ever chance.' : 'More views would settle it, but it is worth betting on.'}`, winnerId: first.ad.id, ads, next };
}
