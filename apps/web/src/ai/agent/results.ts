/** Lets the copilot read how the ads did. The app judges, so that Claude and the person see the same verdict. */
import { z } from 'zod';
import { bytesOf } from '../../documents/store';
import { ApiFailure } from '../../lib/api';
import { readTextFile } from '../../lib/table';
import { getProject } from '../../state/project';
import { CAUTION, explain, MEASURES, nextTests, readResults, testedBy, waysToCompare, type By, type Measure } from '../../studios/ads/craft/results';
import { matchReport } from '../../studios/ads/report';
import { material } from '../claude';
import { paper } from './documents';
import { id, short, tool } from './tool';

const STATE = { won: 'WON', level: '', behind: 'CLEARLY BEHIND', early: 'TOO EARLY' };

function verdict(compare: By | undefined, wanted: Measure | undefined): string {
  const project = getProject();
  const { results } = project.ad;
  if (!results) return 'There are no results yet. Ask for the table of the ad account: the list of ads as CSV, or its cells copied, with the names of the columns.';
  const ways = waysToCompare(project, results);
  const by = compare && ways.includes(compare) ? compare : (ways[0] ?? 'ad');
  const tested = testedBy(project, results, by);
  const reading = readResults(tested, wanted);
  const lost = [...new Set(results.rows.filter((row) => !project.sequences[row.sequenceId ?? '']).map((row) => row.name))];
  return [
    tested.length > 1 ? `${reading.title}. ${reading.text} ${reading.sure}`.trim() : 'Nothing to compare: fewer than two ads of this project have numbers.',
    ...(tested.length > 1 ? [`Compared: ${by}, by ${reading.measure}. ${reading.by}`] : []),
    ...reading.ads.map((a) => {
      const t = tested.find((x) => x.id === a.id)!;
      return `- ${[t.label, t.about && `"${t.about}"`, `(${t.id}, ads ${t.sequenceIds.join(', ')})`, STATE[a.state]].filter(Boolean).join(' ')}: ${explain(reading.measure, a)}${a.text ? ` ${a.text}` : ''}`;
    }),
    ...(tested.length > 1 ? ['Next:', ...nextTests(project, by, tested, reading).map((n) => `- ${n.title}. ${n.why}`), CAUTION] : []),
    ...(ways.length > 1 ? [`Can be compared by ${ways.join(', ')}.`] : []),
    ...(reading.measures.length > 1 ? [`Can be judged by ${reading.measures.join(', ')}.`] : []),
    ...(lost.length ? [`Rows that belong to no ad here (match_ad_result): ${lost.map((name) => `"${name}"`).join(', ')}.`] : []),
  ].join('\n');
}

export const resultTools = [
  tool({
    name: 'read_ad_results',
    description:
      'How the ads of this project did: which hook, angle, script or ad won, how sure that is, where the others lose people, and what to test next. The app compares them with a statistical test, so go by its verdict and never name a winner that it does not name. Use it when the person asks what worked, or gives you numbers from Meta, TikTok or Google: pass their spreadsheet or table in `table` as it stands, with its header row, and it replaces the numbers from before.',
    input: z.object({
      table: z.string().max(200_000).optional().describe('CSV, or cells separated by tabs. Copy it, do not tidy it up. Leave it out to read the results that are there.'),
      assetId: id.optional().describe('Instead of table: a CSV or Excel file in the library. It is read as it is.'),
      source: z.string().max(200).default('').describe('Where the table comes from, e.g. "Meta, 1 to 14 December".'),
      compare: z.enum(['hook', 'angle', 'script', 'ad']).optional().describe('Leave out for the comparison that says most.'),
      by: z.enum(Object.keys(MEASURES) as [Measure, ...Measure[]]).optional().describe('Leave out for the measure closest to money that has enough numbers.'),
    }),
    title: ({ table, assetId, source }) => (table || assetId ? `Reading the results${source ? ` from ${short(source, 30)}` : ''}` : 'Reading how the ads did'),
    async run({ table: typed, assetId, source, compare, by }, { edit, signal }) {
      const table = assetId ? await readTextFile(new Blob([await bytesOf(paper(assetId), signal)])) : typed;
      if (table === undefined) return material('ad results', verdict(compare, by));
      const { rows, about, problem } = matchReport(table);
      if (problem) throw new ApiFailure('invalid', 'That table cannot be read.', problem, 422);
      edit('set_ad_results', { source, rows });
      return `${about}\n${material('ad results', verdict(compare, by))}`;
    },
  }),
];
