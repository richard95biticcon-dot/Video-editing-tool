/** Takes in what an ad account counted, and starts the test that follows from it. */
import { adNamed, aspectOf, type CommandInput } from '@cutroom/core';
import { plural } from '../../lib/format';
import { toast } from '../../state/app';
import { getProject, run, runTogether } from '../../state/project';
import { combinationsOf } from './craft/due';
import { readReport, readResults, testedBy, waysToCompare, type NextTest } from './craft/results';
import { buildAds } from './flow';
import { getAd, goTo, setOpen, showAd } from './state';

/** Accounts export everything that ever ran. Beyond this many rows, only the ones about ads of this project are kept. */
const MANY = 100;

/** The rows of a table with the ads they belong to, ready for `set_ad_results`, and a sentence about how that went. */
export function matchReport(text: string): { rows: CommandInput<'set_ad_results'>['rows']; found: number; about: string; problem: string | null } {
  const { rows, problem } = readReport(text);
  const project = getProject();
  // Somebody may have said last time which ad a row is about.
  const known = new Map(project.ad.results?.rows.map((row) => [row.name, row.sequenceId]));
  const matched = rows.map((row) => {
    const before = known.get(row.name);
    return { ...row, sequenceId: before && project.sequences[before] ? before : adNamed(project, row.name) };
  });
  const own = matched.filter((row) => row.sequenceId);
  const kept = matched.length > MANY && own.length ? own : matched.slice(0, 1000);
  const about = !own.length ? 'None of the names fits an ad here.' : own.length === rows.length ? 'Every one belongs to an ad here.' : kept === own ? `${own.length} are about ads of this project. The others were left out.` : `${own.length} belong to an ad here.`;
  return { rows: kept, found: own.length, about: `${plural(rows.length, 'row')} read. ${about}`, problem };
}

/** False when there is nothing in it that could be used, which the person has been told by then. */
export function takeReport(text: string, source: string): boolean {
  const { rows, found, about, problem } = matchReport(text);
  if (problem) {
    toast('That table cannot be read.', { tone: 'error', detail: problem, life: 9000 });
    return false;
  }
  if (!run('set_ad_results', { source, rows })) return false;
  setOpen({ view: 'results' });
  const best = bestAd();
  if (best) showAd(best);
  toast(about, { tone: found ? 'ok' : 'error', ...(rows.some((row) => !row.sequenceId) ? { detail: 'Say at the end of the page which row is which ad.' } : {}) });
  return true;
}

/** The ad to look at beside the numbers: the winner, or whoever leads. */
function bestAd(): string | null {
  const project = getProject();
  const results = project.ad.results!;
  const tested = testedBy(project, results, waysToCompare(project, results)[0] ?? 'ad');
  const [best] = readResults(tested).ads;
  return tested.find((t) => t.id === best?.id)?.sequenceIds[0] ?? null;
}

/** Everything but the script that a hook ran with stays as it was, so the shapes do too. */
export const shapesTested = (hookId: string): string[] => {
  const { ad, sequences } = getProject();
  const ran = new Set(ad.results?.rows.map((row) => row.sequenceId));
  return [...new Set(ad.variants.filter((v) => v.hookId === hookId && ran.has(v.sequenceId)).flatMap(({ sequenceId }) => sequences[sequenceId] ?? []).map((seq) => aspectOf(seq.width, seq.height)))];
};

export async function startTest({ does, ids }: NextTest): Promise<void> {
  const [id = null, ...rest] = ids;
  if (does === 'vary' || does === 'picture') setOpen({ hookId: id, tab: does });
  else if (does === 'hooks') setOpen({ angleId: id });
  else if (does === 'ending') setOpen({ scriptId: id, cardId: getAd().scripts.find((s) => s.id === id)?.beats.at(-1)?.id ?? null });
  else if (does === 'drop') runTogether('Leave hooks out of the test', (how) => ids.forEach((hookId) => run('set_hook', { hookId, picked: false }, how)));
  else if (does === 'scripts') {
    const [made] = await buildAds({ make: combinationsOf({ scriptIds: rest, hookIds: [id!], aspects: shapesTested(id!) }) });
    if (made) setOpen({ view: 'ads' });
  }
  if (does === 'vary' || does === 'picture' || does === 'hooks') goTo('hooks');
  if (does === 'ending') goTo('script');
}
