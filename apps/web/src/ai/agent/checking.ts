/** Lets the copilot run the same check people see before an export, and use its ready-made repairs. */
import type { Sequence } from '@cutroom/core';
import { z } from 'zod';
import { lessonsNow } from '../../brandkit/lessons';
import { plural } from '../../lib/format';
import { reviewSequence, ruleOf, worstFirst, type Finding } from '../../review';
import { getProject, getSequence, useProjectStore } from '../../state/project';
import { ensureLevels, heardOn } from '../levels';
import { id, sequenceCalled, tool } from './tool';

const SEVERITY: Record<Finding['severity'], string> = { blocker: 'MUST FIX', problem: 'Problem', tip: 'Tip' };

const when = ({ at }: Finding): string => (at === undefined ? '' : ` at ${at.toFixed(1)} s`);
const wording = (names: string[], where: string, { severity, title, detail, fix }: Finding, clips = ''): string =>
  `[${names.join(', ')}] ${SEVERITY[severity]}${where}: ${title}. ${detail}${clips}${fix ? ` Repair ready: ${fix.label}.` : ''}`.replaceAll('?.', '?').replaceAll('..', '.');

export const line = (finding: Finding): string => wording([finding.id], when(finding), finding, finding.clipIds?.length ? ` (${finding.clipIds.slice(0, 6).join(', ')})` : '');

export const check = (sequenceId: string): Finding[] => reviewSequence(getProject(), sequenceId, useProjectStore.getState().transcripts, undefined, lessonsNow());

/** What is found on several timelines. The same fault in every version of an ad is read once, with the names it has in each of them, also when each has a voice take of its own. */
function together(checked: readonly { seq: Sequence; findings: Finding[] }[]): string {
  const files = Object.values(getProject().assets).map((a) => a.name);
  const unnamed = (detail: string) => detail.replace(/"([^"]+?)…?"/g, (quoted, name: string) => (files.some((file) => file.startsWith(name)) ? '""' : quoted));
  const on = new Map(checked.flatMap(({ seq, findings }) => findings.map((finding) => [finding, seq.id] as const)));
  const groups = new Map<string, Finding[]>();
  for (const finding of worstFirst([...on.keys()])) {
    const key = JSON.stringify([ruleOf(finding), finding.severity, finding.title, unnamed(finding.detail)]);
    groups.set(key, [...(groups.get(key) ?? []), finding]);
  }
  const lines = [...groups.values()].map((found) => {
    const [first] = found as [Finding];
    const all = new Set(found.map((f) => on.get(f))).size === checked.length;
    const others = found.some((f) => f.detail !== first.detail) ? ' In the others it is about other files.' : '';
    return wording([...new Set(found.map((f) => f.id))], all ? ` in all ${checked.length}` : ` in ${found.map((f) => `${on.get(f)}${when(f)}`).join(', ')}`, { ...first, detail: first.detail + others });
  });
  const clean = checked.filter(({ findings }) => !findings.length).map(({ seq }) => seq.id);
  return [...lines, ...(clean.length ? [`Nothing to complain about in ${clean.join(', ')}.`] : [])].join('\n');
}

export const checkingTools = [
  tool({
    name: 'check_video',
    description:
      'Checks finished videos the way a careful editor would before they go out: missing media, gaps and flashes of black, text too small, too fast or hidden behind the buttons of the apps, speech drowned by music, loudness, a slow first two seconds, platform rules, risky advertising claims, missing notices about AI people, and rights. It reads the project, not the pictures, so also use look. Run it after building or changing a whole video, and before an export. Some findings come with a ready repair: name them in `repair` to have it done.',
    input: z.object({
      sequenceIds: z.array(id).min(1).max(60).optional().describe('Left out: the open one.'),
      repair: z.array(z.string()).max(40).optional().describe('Findings to repair, by the names in [brackets], wherever they are on these sequences. The check then runs again.'),
    }),
    title: ({ sequenceIds, repair }) => (repair?.length ? `Repairing ${plural(repair.length, 'finding')}` : sequenceIds && sequenceIds.length > 1 ? `Checking ${plural(sequenceIds.length, 'video')}` : 'Checking the video'),
    async run({ sequenceIds = [getSequence().id], repair = [] }, { edit, signal }) {
      const seqs = [...new Set(sequenceIds)].map(sequenceCalled);
      await ensureLevels(heardOn(getProject(), seqs.map((seq) => seq.id)), signal);
      const { activeSequenceId } = getProject();
      const done = repair.map((name) => {
        const labels: string[] = [];
        let unready = false;
        for (const { id: sequenceId } of seqs) {
          // Looked up afresh each time, because one repair can settle or move another.
          const finding = check(sequenceId).find((f) => f.id === name);
          unready ||= !!finding && !finding.fix;
          if (!finding?.fix) continue;
          // For people a repair opens its timeline first. Here it is made there without that.
          for (const { name: command, input } of finding.fix.edits) if (command !== 'activate_sequence') edit(command, input, sequenceId === activeSequenceId ? undefined : sequenceId);
          labels.push(finding.fix.label);
        }
        if (labels.length) return `[${name}] repaired${seqs.length > 1 ? ` on ${labels.length}` : ''}: ${labels[0]}.`;
        return unready ? `[${name}] has no ready repair. Do it with the other tools.` : `[${name}] is not there (any more).`;
      });
      const checked = seqs.map(({ id: sequenceId }) => ({ seq: sequenceCalled(sequenceId), findings: check(sequenceId) }));
      const [only] = checked.length === 1 ? checked : [];
      const left = (only ? only.findings.map(line).join('\n') : together(checked)) || 'Nothing to complain about.';
      return {
        text: [...done, done.length ? `\nStill there:\n${left}` : left].join('\n'),
        ...(only ? { clipIds: only.findings.flatMap((f) => f.clipIds ?? []).slice(0, 40), ...(only.findings[0]?.at === undefined ? {} : { at: only.findings[0].at }), ...(only.seq.id === activeSequenceId ? {} : { sequenceId: only.seq.id }) } : {}),
      };
    },
  }),
];
