/** Reads the table an ad account exports, and says which ad did best, how sure that is, and what to test next. */
import type { AdHook, AdNumbers, AdResults, Project, Sequence } from '@cutroom/core';
import { getAngle, type HookFamily } from '@cutroom/core/marketing';
import { shortNames } from '../../../lib/names';
import { readCells } from '../../../lib/table';
import { FAMILY_NAMES } from './patterns';
import { familyOf, LESSONS } from './plan';

// ---------------------------------------------------------------------------------------------------------------------
// The table

type Metric = keyof AdNumbers;
export type ReportRow = AdNumbers & { name: string };

export const METRICS: { id: Metric; label: string }[] = [
  { id: 'spend', label: 'spend' }, { id: 'impressions', label: 'views' }, { id: 'stopped', label: 'stops' }, { id: 'stayed', label: 'stays' }, { id: 'clicks', label: 'clicks' }, { id: 'sales', label: 'sales' },
];

/** What Meta, TikTok and Google call their columns. The first line that fits any column counts: "Results" can be anything, "Purchases" cannot. */
const COLUMNS: Record<Metric | 'name', RegExp[]> = {
  name: [/^(?:ad name|name der anzeige|anzeigenname|werbeanzeigenname)$/, /^(?:ad|creative(?: name)?|video(?: name| title)?|asset(?: name)?|name)$/, /^(?:ad ?set|ad ?group|campaign)(?: name)?$/],
  spend: [/^(?:amount spent|spend|spent|cost|total cost|ausgegebener betrag|kosten)$/],
  impressions: [/^(?:impressions?|impr\.?|impressionen)$/],
  stopped: [/^(?:3[- ]second (?:video )?(?:plays|views)|video plays at 3s?|3s (?:plays|views)|3-sekunden-videowiedergaben)$/, /^(?:2[- ]second (?:video )?views|video views at 2s?|2s (?:plays|views))$/, /^(?:thumb ?stops?|stops|stopped)$/],
  stayed: [/^thru ?plays?$/, /^(?:(?:focused )?6[- ]second (?:video )?views|(?:focused )?6s (?:plays|views))$/, /^(?:15[- ]second (?:video )?(?:plays|views)|(?:trueview )?views|stayed)$/],
  clicks: [/^(?:link clicks|clicks? \((?:destination|link)\)|outbound clicks|destination clicks|link-klicks)$/, /^(?:clicks|klicks)$/],
  sales: [/^(?:website |total |meta )?purchases(?: \(website\))?$|^(?:complete payment|käufe|orders|sales)$/, /^(?:conversions?|conv\.?|leads?|sign-?ups?|app installs|installs)$/, /^(?:results?|ergebnisse)$/],
};
const plainHeader = (cell: string): string => cell.toLowerCase().replace(/\s*\((?:[a-z]{3}|[$€£¥])\)$/, '').trim();

/** The mark in front of the decimals. One that is followed by anything but three digits gives it away. Null when none does. */
function decimalMark(cells: readonly string[]): '.' | ',' | null {
  let votes = 0;
  for (const cell of cells) {
    const [, mark, after] = /([.,])(\d+)\D*$/.exec(cell) ?? [];
    if (!mark || !after || cell.split(mark).length > 2) continue;
    const both = cell.includes(mark === '.' ? ',' : '.');
    if (both || after.length !== 3 || /^\D*0[.,]/.test(cell)) votes += mark === '.' ? 1 : -1;
  }
  return votes > 0 ? '.' : votes < 0 ? ',' : null;
}

/** "1,234.50", "1.234,50", "$1 234", "12.3K" and "12%" as numbers. Null when there is nothing to read. */
export function readNumber(text: string, mark = decimalMark([text])): number | null {
  const digits = text.replace(/[^\d.,]/g, '');
  if (!/\d/.test(digits)) return null;
  const value = Number(mark ? digits.replaceAll(mark === '.' ? ',' : '.', '').replace(',', '.') : digits.replace(/[.,]/g, ''));
  const times = /\d\s*k$/i.test(text.trim()) ? 1000 : /\d\s*m$/i.test(text.trim()) ? 1e6 : 1;
  return Number.isFinite(value) ? value * times : null;
}

export interface Report {
  rows: ReportRow[];
  /** What was understood, for telling the person. */
  found: Metric[];
  problem: string | null;
}

const NEEDED = 'Impressions, 3-second video plays, Link clicks, Purchases and Amount spent';

export function readReport(text: string): Report {
  const cells = readCells(text);
  const nothing = (problem: string): Report => ({ rows: [], found: [], problem });
  if (!cells.length) return nothing('There is nothing in it.');
  const placesIn = (row: string[]) => {
    const headers = row.map(plainHeader);
    return Object.fromEntries(Object.entries(COLUMNS).map(([key, tests]) => [key, tests.map((test) => headers.findIndex((h) => test.test(h))).find((i) => i >= 0) ?? -1])) as Record<Metric | 'name', number>;
  };
  // Reports often begin with a title and a date.
  const tops = cells.slice(0, 12).map(placesIn);
  const at = tops.findIndex((p) => p.name >= 0 && METRICS.some(({ id }) => p[id] >= 0));
  if (at < 0) return nothing(tops.some((p) => p.name >= 0) ? `There is nothing to compare in it. Add these columns in the ad account: ${NEEDED}.` : 'No column has the names of the ads. Export the table by ad, with the first row, and make sure one column is called "Ad name".');
  const places = tops[at]!;
  const found = METRICS.map((m) => m.id).filter((id) => places[id] >= 0);
  const body = cells.slice(at + 1).filter((row) => row[places.name] && !/^(?:total|gesamt)(?:$|\s*:|\s+(?:ads?|account|campaigns?|results)\b)|^(?:results from|ergebnisse von) \d/i.test(row[places.name]!));
  if (!body.length) return nothing('It has headers, but no ads below them.');
  const cellsOf = (ids: Metric[]) => cells.slice(at + 1).flatMap((row) => ids.map((id) => row[places[id]] ?? ''));
  // Nobody sees an ad half a time, so a mark in those numbers stands for thousands, and the other one is for the decimals.
  const thousands = cellsOf(found.filter((id) => id !== 'spend' && id !== 'sales')).map((cell) => /([.,])\d{3}\D*$/.exec(cell)?.[1]).find(Boolean);
  const mark = decimalMark(cellsOf(found)) ?? (thousands ? (thousands === ',' ? '.' : ',') : null);
  // Accounts leave the cell empty when nobody clicked or bought. That is a zero, and the worst thing to overlook.
  const read = (row: string[], id: Metric) => (places[id] < 0 ? null : (readNumber(row[places[id]] ?? '', mark) ?? (id === 'clicks' || id === 'sales' ? 0 : null)));
  const rows = body.map((row) => ({ name: row[places.name]!, ...Object.fromEntries(METRICS.map(({ id }) => [id, read(row, id)])) }) as ReportRow);
  return { rows: together(rows), found, problem: null };
}

/** Adds up what an account splits by day or place. Rows that say less than others stay apart, because their views would water down the rest. */
function together(rows: ReportRow[]): ReportRow[] {
  const byName = new Map<string, ReportRow>();
  for (const row of rows) {
    const key = JSON.stringify([row.name, METRICS.map(({ id }) => row[id] === null)]);
    const sum = byName.get(key);
    if (!sum) byName.set(key, { ...row });
    else for (const { id } of METRICS) if (row[id] !== null) sum[id]! += row[id];
  }
  return [...byName.values()];
}

// ---------------------------------------------------------------------------------------------------------------------
// What is compared

export type By = 'hook' | 'angle' | 'script' | 'ad';

export interface Tested {
  id: string;
  label: string;
  /** The line it opens with, or whatever else says more than its name. */
  about: string;
  sequenceIds: string[];
  /** `beside` is everything about the ad that is not being compared, such as its shape. Rows with the same one are alike. */
  rows: (AdNumbers & { beside: string })[];
}

/** Puts rows together that belong to the same hook, angle, script or ad. */
export function testedBy({ ad, sequences }: Pick<Project, 'ad' | 'sequences'>, { rows }: AdResults, by: By): Tested[] {
  const used = rows.flatMap((row) => (row.sequenceId && sequences[row.sequenceId] ? [{ row, seq: sequences[row.sequenceId]! }] : []));
  const names = new Map<string, string>();
  const seqs = [...new Set(used.map((u) => u.seq))];
  shortNames(seqs.map((s) => s.name)).forEach((name, i) => names.set(seqs[i]!.id, name));
  const what = (seq: Sequence): { id: string; label: string; about: string } | null => {
    const hook = ad.hooks.findIndex((h) => h.id === seq.variant?.hookId);
    const line = ad.hooks[hook]?.verbal ?? '';
    if (by === 'ad') return { id: seq.id, label: names.get(seq.id)!, about: line };
    if (by === 'hook') return hook < 0 ? null : { id: ad.hooks[hook]!.id, label: `H${hook + 1}`, about: line };
    const found = by === 'angle' ? ad.angles.find((a) => a.id === ad.hooks[hook]?.angleId) : ad.scripts.find((s) => s.id === seq.variant?.scriptId);
    return found ? { id: found.id, label: found.title, about: '' } : null;
  };
  const groups = new Map<string, Tested>();
  for (const { row, seq } of used) {
    const key = what(seq);
    if (!key) continue;
    const group = groups.get(key.id) ?? { ...key, sequenceIds: [], rows: [] };
    if (!group.sequenceIds.includes(seq.id)) group.sequenceIds.push(seq.id);
    group.rows.push({ ...row, beside: by === 'ad' ? '' : JSON.stringify([seq.variant?.aspect, by === 'script' ? seq.variant?.hookId : seq.variant?.scriptId, seq.row]) });
    groups.set(key.id, group);
  }
  return [...groups.values()];
}

/** The comparisons that make sense, the most telling first. A test of hooks is read by hook, not by hook and shape. */
export const waysToCompare = (project: Pick<Project, 'ad' | 'sequences'>, results: AdResults): By[] => {
  const size = (by: By) => testedBy(project, results, by).length;
  const ads = size('ad');
  // When every ad has a hook of its own, comparing ads is the same thing twice.
  return (['hook', 'angle', 'script'] as const).filter((by) => size(by) > 1).concat(ads > 1 && size('hook') !== ads ? (['ad'] as never[]) : []) as By[];
};

// ---------------------------------------------------------------------------------------------------------------------
// Luck

export interface Count {
  part: number;
  whole: number;
}

/** How often two equally good ads would show a gap this large, by luck alone: 0 to 1. For shares of many views (two-proportion z-test). */
export function luckOfShares(a: Count, b: Count): number {
  if (!a.whole || !b.whole) return 1;
  const pooled = (a.part + b.part) / (a.whole + b.whole);
  const error = Math.sqrt(pooled * (1 - pooled) * (1 / a.whole + 1 / b.whole));
  return error ? bothTails(Math.abs(a.part / a.whole - b.part / b.whole) / error) : 1;
}

/** The same for what is rare: clicks among views, sales for money. Counted out exactly (binomial test), so that few of them do no harm. */
export function luckOfFew(a: Count, b: Count): number {
  const n = a.part + b.part;
  const share = a.whole / (a.whole + b.whole);
  if (!n || !(share > 0 && share < 1)) return 1;
  if (n > 4000) return bothTails(Math.abs(a.part - n * share) / Math.sqrt(n * share * (1 - share)));
  // Every way they could have fallen on the two, as logarithms because each alone is tiny.
  const ways = [n * Math.log(1 - share)];
  for (let k = 1; k <= n; k++) ways.push(ways[k - 1]! + Math.log((n - k + 1) / k) + Math.log(share / (1 - share)));
  const seen = ways[Math.round(a.part)]! + 1e-9;
  return Math.min(1, ways.reduce((sum, way) => (way <= seen ? sum + Math.exp(way) : sum), 0));
}

/** Both ends of the normal curve, after Abramowitz and Stegun 26.2.17. */
function bothTails(z: number): number {
  const t = 1 / (1 + 0.2316419 * z);
  return Math.min(1, 2 * (Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI)) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))));
}

// ---------------------------------------------------------------------------------------------------------------------
// The verdict

export type Measure = 'sales' | 'clicks' | 'stops';

export const MEASURES: Record<Measure, { label: string; part: Metric; whole: Metric; about: string }> = {
  sales: { label: 'Sales', part: 'sales', whole: 'spend', about: 'Sales for the same money, which is what counts in the end.' },
  clicks: { label: 'Clicks', part: 'clicks', whole: 'impressions', about: 'Clicks for every view. They are closer to a sale than stops, but they are not sales.' },
  stops: { label: 'Stops', part: 'stopped', whole: 'impressions', about: 'Stops for every view. They say whether the opening works, not whether the ad sells.' },
};

/** Under this many views, a rate still jumps from one day to the next. */
export const ENOUGH_VIEWS = 1000;
/**
 * A winner is one whose lead comes up by luck less often than this. Stricter than the usual 5 in 100, because people look at their
 * numbers more than once, and because the same person sees an ad several times.
 */
const SURE = 0.02;
/** A smaller gap than this is not worth a decision, however sure it is. */
export const WORTH = 0.1;
/** Sales an ad has to have been given the money for before it is compared. */
const ENOUGH_SALES = 3;

const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0);
/** Only rows that say both: views of a table without video plays must not water down the ones that have them. */
export function countOf(rows: readonly AdNumbers[], part: Metric, whole: Metric): Count | null {
  const known = rows.filter((r) => r[part] !== null && r[whole] !== null);
  return known.length ? { part: sum(known.map((r) => r[part]!)), whole: sum(known.map((r) => r[whole]!)) } : null;
}

export interface AdReading {
  id: string;
  count: Count | null;
  /** Sales for one unit of money, or the share of views. */
  rate: number | null;
  /** Where the true rate most likely lies. */
  range: [number, number] | null;
  state: 'won' | 'level' | 'behind' | 'early';
  text: string;
}

export interface Reading {
  measure: Measure;
  /** Every measure there are numbers for. */
  measures: Measure[];
  /** Why it is judged by this one. */
  by: string;
  /** "ahead" may still be luck, "same" is too close to matter, "uneven" compares things that did not run alike, "open" says nothing yet. */
  state: 'won' | 'ahead' | 'same' | 'uneven' | 'open' | 'early';
  title: string;
  text: string;
  /** How sure that is, for somebody who does not know statistics. */
  sure: string;
  winnerId: string | null;
  ads: AdReading[];
}

/** "H2" needs no quotes inside a sentence. The title of a script does. */
const called = ({ label }: Tested): string => (/^H\d/.test(label) ? label : `"${label}"`);
const listed = (names: string[]): string => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
const views = (n: number): string => Math.round(n).toLocaleString('en');

/** One rate, or two with enough digits to tell them apart. */
export function printRates(measure: Measure, ...rates: number[]): string[] {
  const print = (n: number, digits: number) => (measure === 'sales' ? (n ? (1 / n).toFixed(digits) : 'no sales') : `${(n * 100).toFixed(digits)}%`);
  const usual = measure === 'sales' ? 2 : Math.min(...rates) < 0.1 ? 1 : 0;
  const digits = [usual, usual + 1, usual + 2].find((d) => new Set(rates.map((r) => print(r, d))).size === new Set(rates).size) ?? usual;
  return rates.map((r) => print(r, digits));
}

/** 95 of 100 ranges made this way hold the true value. Wilson for shares, and a Poisson range for sales. */
function rangeOf({ part, whole }: Count, measure: Measure): [number, number] {
  if (measure === 'sales') return part ? [(part / whole) * Math.exp(-1.96 / Math.sqrt(part)), (part / whole) * Math.exp(1.96 / Math.sqrt(part))] : [0, 3 / whole];
  const [p, z] = [part / whole, 1.96];
  const middle = p + (z * z) / (2 * whole);
  const reach = z * Math.sqrt((p * (1 - p)) / whole + (z * z) / (4 * whole * whole));
  return [Math.max(0, (middle - reach) / (1 + (z * z) / whole)), (middle + reach) / (1 + (z * z) / whole)];
}

/** What a bar stands for, and how far off it can still be. */
export function explain(measure: Measure, { count, range }: AdReading): string {
  if (!count || !range) return 'The table has no numbers for this one.';
  if (measure !== 'sales') {
    const [from, to] = printRates(measure, ...range);
    return `${views(count.part)} ${measure} in ${views(count.whole)} views. In the long run it most likely lies between ${from} and ${to}.`;
  }
  const cost = (rate: number) => (1 / rate).toFixed(2);
  return `${views(count.part)} sales for ${count.whole.toFixed(2)}. In the long run a sale most likely costs ${range[0] ? `between ${cost(range[1])} and ${cost(range[0])}` : `more than ${cost(range[1])}`}.`;
}

/**
 * How many times better the first one does when only ads are compared that share everything else, such as shape and script
 * (Mantel and Haenszel). A hook that ran mostly in the better place looks better than it is. Null when they share nothing.
 */
function likeForLike(a: Tested, b: Tested, { part, whole }: { part: Metric; whole: Metric }): number | null {
  let [up, down] = [0, 0];
  for (const beside of new Set(a.rows.map((r) => r.beside))) {
    const [x, y] = [a, b].map((t) => countOf(t.rows.filter((r) => r.beside === beside), part, whole));
    if (!x?.whole || !y?.whole) continue;
    up += (x.part * y.whole) / (x.whole + y.whole);
    down += (y.part * x.whole) / (x.whole + y.whole);
  }
  return down ? up / down : up ? Infinity : null;
}

/** Where this one loses people more than the others do. Only what is hardly luck is said, and only if it holds like for like. */
function weakSpot(own: Tested, others: Tested[]): string {
  const rest: Tested = { ...own, rows: others.flatMap((o) => o.rows) };
  const low = (part: Metric, whole: Metric, luck = luckOfShares): boolean => {
    const [a, b] = [countOf(own.rows, part, whole), countOf(rest.rows, part, whole)];
    // Stricter than for the winner, because so many places are looked at.
    return !!a?.whole && !!b?.whole && a.part / a.whole < (b.part / b.whole) * 0.8 && luck(a, b) < 0.01 && (likeForLike(rest, own, { part, whole }) ?? 0) > 1.25;
  };
  if (low('stopped', 'impressions')) return 'Fewer people stop. It needs another opening.';
  if (low('stayed', 'stopped')) return 'They stop, and then they leave. Tighten what comes right after the opening.';
  if (low('clicks', 'impressions', luckOfFew)) return 'They watch, but fewer click. Try a clearer offer or another ending.';
  if (low('sales', 'clicks', luckOfFew)) return 'They click, but fewer buy. Look at the page and the price, not at the ad.';
  return '';
}

const howOften = (luck: number): string => (luck < 0.001 ? 'less than once in 1,000 times' : luck < 0.01 ? 'less than once in 100 times' : luck > 0.99 ? 'nearly every time' : `about ${Math.round(luck * 100)} times in 100`);

/** Says who did best by one measure, or by the one closest to money that has enough numbers. */
export function readResults(tested: readonly Tested[], wanted?: Measure): Reading {
  const counts = (measure: Measure) => tested.map((t) => countOf(t.rows, MEASURES[measure].part, MEASURES[measure].whole));
  const enoughFor = (measure: Measure): number => {
    if (measure !== 'sales') return ENOUGH_VIEWS;
    const all = counts('sales').filter((c) => c !== null);
    return ENOUGH_SALES * (sum(all.map((c) => c.whole)) / Math.max(1, sum(all.map((c) => c.part))));
  };
  const measures = (['sales', 'clicks', 'stops'] as const).filter((m) => counts(m).some((c) => c && c.whole > 0));
  const readable = (m: Measure, each: number): boolean => {
    const fit = counts(m).filter((c) => c !== null && c.whole >= enoughFor(m));
    return fit.length > 1 && sum(fit.map((c) => c!.part)) >= each * fit.length;
  };
  const own = measures.find((m) => readable(m, m === 'sales' ? 10 : 30)) ?? measures.at(-1) ?? 'stops';
  const measure = wanted && measures.includes(wanted) ? wanted : own;
  const thin = measures.slice(0, measures.indexOf(measure)).map((m) => MEASURES[m].label.toLowerCase());
  const by = measure !== own || measure === 'sales' ? MEASURES[measure].about : thin.length ? `There are too few ${listed(thin)} to compare yet. ${MEASURES[measure].about}` : `The table says nothing about ${measure === 'clicks' ? 'sales' : 'clicks and sales'}. ${MEASURES[measure].about}`;
  const luck = measure === 'stops' ? luckOfShares : luckOfFew;
  const enough = enoughFor(measure);

  const all = tested.map((t, i) => ({ t, count: counts(measure)[i] ?? null }));
  const ranked = all.filter((a): a is { t: Tested; count: Count } => a.count !== null && a.count.whole > 0 && a.count.whole >= enough).map((a) => ({ ...a, rate: a.count.part / a.count.whole })).sort((a, b) => b.rate - a.rate);
  const [first, second] = ranked;
  // Whoever is furthest apart was picked out of all pairs, so every pair counts as one more chance to be fooled.
  const pairs = (ranked.length * (ranked.length - 1)) / 2;
  const alike = (r: { t: Tested }): number | null => likeForLike(first!.t, r.t, MEASURES[measure]);
  const behind = ranked.filter((r) => first && r !== first && r.rate <= first.rate / (1 + WORTH) && luck(first.count, r.count) * pairs < 0.05 && (alike(r) ?? 0) >= 1 + WORTH);
  const early = (count: Count | null): string => {
    if (!count || !count.whole) return 'No numbers yet.';
    if (measure !== 'sales') return `Seen ${views(count.whole)} times. Wait for ${views(ENOUGH_VIEWS)}.`;
    return `Only ${count.whole.toFixed(0)} spent, and a sale costs about ${(enough / ENOUGH_SALES).toFixed(0)}. That is too little to judge.`;
  };
  const read = (winnerId: string | null): AdReading[] => all.map(({ t, count }): AdReading => {
    const r = ranked.find((x) => x.t === t);
    const rate = count?.whole ? count.part / count.whole : null;
    const range = count?.whole ? rangeOf(count, measure) : null;
    if (!r) return { id: t.id, count, rate, range, state: 'early', text: early(count) };
    const state = t.id === winnerId ? 'won' : behind.includes(r) ? 'behind' : 'level';
    return { id: t.id, count, rate, range, state, text: weakSpot(t, tested.filter((o) => o !== t)) };
  }).sort((a, b) => Number(a.state === 'early') - Number(b.state === 'early') || (b.rate ?? -1) - (a.rate ?? -1));

  const base = { measure, measures, by, winnerId: null };
  if (!first || !second) {
    const what = measure === 'sales' ? 'had enough money for a few sales' : `been seen ${views(ENOUGH_VIEWS)} times`;
    return { ...base, state: 'early', title: 'Too early to tell', text: `At least two have to have ${what} before the numbers mean anything. Until then they jump from day to day.`, sure: '', ads: read(null) };
  }
  const [best, next] = printRates(measure, first.rate, second.rate) as [string, string];
  const against = `${measure === 'sales' ? `A sale costs ${best}` : `${best} ${measure === 'clicks' ? 'clicked' : 'stopped'}`} with ${called(first.t)}, against ${next} with ${called(second.t)}.`;
  const p = luck(first.count, second.count);
  const gap = second.rate ? first.rate / second.rate - 1 : Infinity;
  const sure = `If ${ranked.length > 2 ? 'the best two' : 'both'} were equally good, a gap this large would still come up by luck ${howOften(p)}.`;
  const slow = behind.filter((r) => r !== second).map((r) => called(r.t));
  const losers = slow.length ? ` ${listed(slow)} ${slow.length > 1 ? 'are' : 'is'} clearly behind.` : '';

  if (p < SURE && gap >= WORTH) {
    const fair = alike(second);
    if (fair === null || fair < 1 + WORTH) {
      const why = fair === null ? 'But they never ran in the same shape and with the same script, so nobody can say what made the difference.' : 'But that comes from where they ran. Between ads of the same shape and script, the gap is gone.';
      return { ...base, state: 'uneven', title: 'Not a fair comparison', text: `${against} ${why}`, sure: '', ads: read(null) };
    }
    const cheap = measure === 'sales' ? undefined : cheaper(tested, first.t);
    return { ...base, state: 'won', winnerId: first.t.id, title: `${called(first.t)} won`, text: `${against}${cheap ? ` ${cheap}` : ''}`, sure, ads: read(first.t.id) };
  }
  // How far apart luck alone puts them, as a ratio, and how many times the numbers it takes until a gap like this is hardly ever missed.
  const error = Math.sqrt(sum([first, second].map(({ count: { part, whole } }) => 1 / Math.max(1, part) - (measure === 'stops' ? 1 / whole : 0))));
  const more = gap > 0 && gap < Infinity ? ((3.2 * error) / Math.log(1 + gap)) ** 2 : Infinity;
  const settled = Math.log(1 + Math.min(gap, 10)) + 1.96 * error < Math.log(1 + 2 * WORTH);
  if (settled || (p < SURE && gap < WORTH)) {
    return { ...base, state: 'same', title: `${called(first.t)} and ${called(second.t)} do about the same`, text: `${against} That is too close to matter.${losers}`, sure: 'More views will not turn this into a large difference. Keep either of them, and test something bolder.', ads: read(null) };
  }
  const what = measure === 'sales' ? 'sales' : 'views';
  const wait = more > 10 ? `It would take more than ten times as many ${what} to tell them apart, so test something bolder instead.` : `If the gap stays like this, about ${Math.round(more)} times as many ${what} will settle it.`;
  if (p < 0.2 && gap >= WORTH) return { ...base, state: 'ahead', title: `${called(first.t)} is ahead, but that is not sure yet`, text: `${against}${losers}`, sure: `${sure} ${wait}`, ads: read(null) };
  return { ...base, state: 'open', title: 'No winner yet', text: `${against}${losers}`, sure: `${sure} ${wait}`, ads: read(null) };
}

/** Stops and clicks are not sales. Says so when another one sells for less so far. */
function cheaper(tested: readonly Tested[], winner: Tested): string | undefined {
  const sales = (t: Tested) => countOf(t.rows, 'sales', 'spend');
  const own = sales(winner);
  const [best] = tested.flatMap((t) => {
    const count = sales(t);
    return t !== winner && own && own.whole && count && count.part >= 5 && count.part / count.whole > (own.part / own.whole) * (1 + WORTH) ? [{ t, rate: count.part / count.whole }] : [];
  }).sort((a, b) => b.rate - a.rate);
  if (!best || !own) return undefined;
  return `But ${called(best.t)} sells for less so far: ${(1 / best.rate).toFixed(2)} a sale${own.part ? ` against ${(own.whole / own.part).toFixed(2)}` : ''}. Sales count for more, so look again when there are more of them.`;
}

/** What luck does not explain. Shown where the verdict is explained. */
export const CAUTION = 'This only rules out luck. Another audience, another day or another budget makes a gap too, so let ads that you compare run side by side in one campaign. And decide beforehand when to look: whoever looks every day finds a winner sooner or later, even between two equal ads.';

// ---------------------------------------------------------------------------------------------------------------------
// The next test

export interface NextTest {
  /** What its button does. Null when it is only advice. */
  does: 'vary' | 'picture' | 'ending' | 'scripts' | 'hooks' | 'drop' | null;
  title: string;
  why: string;
  /** The hooks, the script or the angle it is about. */
  ids: string[];
}

/** Kinds of openings that this test did without, the ones that suit its angles first. */
function untried(ad: Project['ad'], hooks: AdHook[]): string {
  const tried = new Set(hooks.map(familyOf));
  const fitting = hooks.flatMap((h) => getAngle(ad.angles.find((a) => a.id === h.angleId)?.patternId ?? '')?.hookFamilies ?? []);
  const names = [...new Set([...fitting, ...(Object.keys(FAMILY_NAMES) as HookFamily[])])].filter((f) => !tried.has(f)).slice(0, 3).map((f) => FAMILY_NAMES[f].toLowerCase());
  return names.length ? ` Not in this test: ${listed(names)}.` : '';
}

/** What to make next, the most useful first. Every one of them changes one thing only, so that its numbers can be read. */
export function nextTests({ ad, sequences }: Pick<Project, 'ad' | 'sequences'>, by: By, tested: readonly Tested[], { state, winnerId, ads }: Reading): NextTest[] {
  const behind = ads.filter((a) => a.state === 'behind').map((a) => tested.find((t) => t.id === a.id)!);
  const picked = by === 'hook' ? behind.filter((t) => ad.hooks.some((h) => h.id === t.id && h.picked)).map((t) => t.id) : [];
  const stop: NextTest[] = behind.length ? [{ does: picked.length ? 'drop' : null, ids: picked, title: `Stop ${listed(behind.map(called))}`, why: `${behind.length > 1 ? 'They are' : 'It is'} clearly behind. Give the budget to the others${picked.length ? ', and leave them out of the next test' : ''}.` }] : [];
  if (state === 'early') return [{ does: null, ids: [], title: 'Let them run', why: `Look again when every ad has been seen ${views(ENOUGH_VIEWS)} times. Do not stop one because of its first day.` }];
  if (state === 'uneven') return [{ does: null, ids: [], title: 'Run them side by side', why: 'The same shapes, the same audience, the same budget and the same days. Then a gap can only come from the ads.' }];
  if (state === 'ahead') return [{ does: null, ids: [], title: 'Let the best two run on', why: 'They need more numbers, not another edit. Changing an ad now starts the count again.' }, ...stop];
  const winner = tested.find((t) => t.id === winnerId);
  if (!winner) {
    const hooks = ad.hooks.filter((h) => tested.some((t) => t.sequenceIds.some((id) => sequences[id]?.variant?.hookId === h.id)));
    return [{ does: 'hooks', ids: [], title: 'Test something bolder', why: `Results this close mean the ads are too much alike. Try another kind of opening, not another wording.${untried(ad, hooks)}` }, ...stop];
  }
  const variant = sequences[winner.sequenceIds[0]!]?.variant;
  const hook = ad.hooks.find((h) => h.id === (by === 'hook' ? winner.id : by === 'ad' ? variant?.hookId : null));
  const number = hook ? `H${ad.hooks.indexOf(hook) + 1}` : '';
  const family = hook && familyOf(hook);
  const tried = new Set(winner.sequenceIds.map((id) => sequences[id]?.variant?.scriptId));
  const others = ad.scripts.filter((s) => !tried.has(s.id));
  const list: NextTest[] = [];
  if (hook) {
    list.push({ does: 'vary', ids: [hook.id], title: `Write more openings like ${number}`, why: family ? `${LESSONS[family].wins} ${LESSONS[family].next}` : 'Your own line beat the others. Say the same thing in three other ways, and keep the best.' });
    if (others.length) list.push({ does: 'scripts', ids: [hook.id, ...others.map((s) => s.id)], title: `Put ${number} in front of the other ${others.length > 1 ? `${others.length} scripts` : 'script'}`, why: 'The opening is settled. Now find out which story sells best behind it.' });
    list.push({ does: 'picture', ids: [hook.id], title: `Try another first picture for ${number}`, why: 'The same words over another first frame. The picture decides who looks up at all.' });
  } else if (by === 'angle') {
    list.push({ does: 'hooks', ids: [winner.id], title: `Write more openings for ${called(winner)}`, why: 'The argument works. Now find the line that says it best.' });
  }
  const scriptId = by === 'script' ? winner.id : variant?.scriptId;
  if (list.length < 3 && ad.scripts.some((s) => s.id === scriptId)) list.push({ does: 'ending', ids: [scriptId!], title: 'Try another ending', why: 'Keep everything else and change only the last lines: the offer, a guarantee, or what happens after the click.' });
  return [...list.slice(0, 3), ...stop];
}
