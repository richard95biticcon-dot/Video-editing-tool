/** Lets the copilot run the same check people see before an export, and use its ready-made repairs. */
import { z } from 'zod';
import { ApiFailure } from '../../lib/api';
import { plural } from '../../lib/format';
import { reviewSequence, type Finding } from '../../review';
import { getProject, useProjectStore } from '../../state/project';
import { id, tool } from './tool';

const SEVERITY: Record<Finding['severity'], string> = { blocker: 'MUST FIX', problem: 'Problem', tip: 'Tip' };

export const line = ({ id: name, severity, title, detail, at, clipIds, fix }: Finding): string =>
  `[${name}] ${SEVERITY[severity]}${at === undefined ? '' : ` at ${at.toFixed(1)} s`}: ${title}. ${detail}${clipIds?.length ? ` (${clipIds.slice(0, 6).join(', ')})` : ''}${fix ? ` Repair ready: ${fix.label}.` : ''}`.replaceAll('?.', '?').replaceAll('..', '.');

export const check = (sequenceId: string): Finding[] => reviewSequence(getProject(), sequenceId, useProjectStore.getState().transcripts);

export const checkingTools = [
  tool({
    name: 'check_video',
    description:
      'Checks the finished video the way a careful editor would before it goes out: missing media, gaps and flashes of black, text too small, too fast or hidden behind the buttons of the apps, speech drowned by music, loudness, a slow first two seconds, platform rules, risky advertising claims, missing notices about AI people, and rights. It reads the project, not the pictures, so also use look. Run it after building or changing a whole video, and before an export. Some findings come with a ready repair: name them in `repair` to have it done.',
    input: z.object({
      sequenceId: id.optional().describe('Left out: the open one.'),
      repair: z.array(z.string()).max(40).optional().describe('Findings to repair, by the names in [brackets]. The check then runs again.'),
    }),
    title: ({ repair }) => (repair?.length ? `Repairing ${plural(repair.length, 'finding')}` : 'Checking the video'),
    run({ sequenceId = getProject().activeSequenceId, repair = [] }, { edit }) {
      if (!getProject().sequences[sequenceId]) throw new ApiFailure('not_found', `There is no sequence "${sequenceId}".`, undefined, 404);
      const done: string[] = [];
      for (const name of repair) {
        // Looked up afresh each time, because one repair can settle or move another.
        const finding = check(sequenceId).find((f) => f.id === name);
        if (!finding?.fix) {
          done.push(finding ? `[${name}] has no ready repair. Do it with the other tools.` : `[${name}] is not there (any more).`);
          continue;
        }
        for (const { name: command, input } of finding.fix.edits) edit(command, input);
        done.push(`[${name}] repaired: ${finding.fix.label}.`);
      }
      const findings = check(sequenceId);
      const left = findings.length ? findings.map(line).join('\n') : 'Nothing to complain about.';
      return { text: [...done, done.length ? `\nStill there:\n${left}` : left].join('\n'), clipIds: findings.flatMap((f) => f.clipIds ?? []).slice(0, 40), ...(findings[0]?.at === undefined ? {} : { at: findings[0].at }) };
    },
  }),
];
