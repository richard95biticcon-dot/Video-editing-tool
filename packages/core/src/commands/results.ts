/** Keeps what the ad account said about the ads, so that the next test starts from it. */
import { z } from 'zod';
import { adNamed } from '../results';
import { closest, command, CommandError } from './define';

const count = (what: string) => z.number().min(0).nullable().default(null).describe(what);

export const resultCommands = [
  command({
    name: 'set_ad_results', title: 'Ad results', group: 'ads',
    description: 'Keeps the numbers of an ad account for the ads of this project, in place of the ones before. One row for every row of the table. The Ads studio then says which ad won and how sure that is. An empty list removes them.',
    input: z.object({
      source: z.string().max(300).default('').describe('Where they come from, e.g. "Meta, 1 to 14 December".'),
      rows: z.array(z.object({
        name: z.string().max(500).describe('The ad as the account calls it.'),
        sequenceId: z.string().nullable().optional().describe('The ad it belongs to, or null for none of them. Left out: found by its name.'),
        spend: count('In the currency of the account.'),
        impressions: count('How often it was shown.'),
        stopped: count('3-second video plays on Meta, 2-second views on TikTok.'),
        stayed: count('ThruPlays on Meta, 6-second views on TikTok.'),
        clicks: count('Link clicks, not likes.'),
        sales: count('Purchases, or whatever else the campaign is for. Not clicks.'),
      })).max(1000),
    }),
    run(ctx, { source, rows }) {
      if (!rows.length) delete ctx.project.ad.results;
      else ctx.project.ad.results = { source, readAt: ctx.now, rows: rows.map((row) => ({ ...row, sequenceId: row.sequenceId === undefined ? adNamed(ctx.project, row.name) : row.sequenceId === null ? null : ctx.sequence(row.sequenceId).id })) };
      return { rows: ctx.project.ad.results?.rows.map(({ name, sequenceId }) => ({ name, sequenceId })) ?? [] };
    },
  }),
  command({
    name: 'match_ad_result', title: 'Match a result', group: 'ads',
    description: 'Says which ad a row of the results belongs to, when its name did not tell or told wrong.',
    input: z.object({ name: z.string().describe('The name of the row, exactly as it stands in the results.'), sequenceId: z.string().nullable().describe('The ad, or null for none of this project.') }),
    run(ctx, { name, sequenceId }) {
      const all = ctx.project.ad.results?.rows ?? [];
      const rows = all.filter((row) => row.name === name);
      if (!rows.length) throw new CommandError(`No row of the results is called "${name}".`, all.length ? `Closest: ${closest(name, [...new Set(all.map((row) => row.name))]).join(', ')}.` : 'There are no results yet.');
      const id = sequenceId && ctx.sequence(sequenceId).id;
      for (const row of rows) row.sequenceId = id;
      return { rows: rows.length };
    },
  }),
];
