/** What the buttons beside a finding do. */
import { audibleClips, versionsOf } from '@cutroom/core';
import { ensureTranscripts } from '../ai/actions';
import { frameLater } from '../editor/cameras/later';
import { openCover } from '../editor/cover/CoverDialog';
import { go, projectPath } from '../lib/router';
import { getProject, run, runTogether, select, useProjectStore } from '../state/project';
import { seekSeconds } from '../state/transport';
import { ruleOf, type Finding } from './finding';
import { NO_CAPTIONS } from './rules/captions';
import { review } from './useReview';

function findings(sequenceId: string, runsOn?: string): Finding[] {
  const { transcripts, client } = useProjectStore.getState();
  return review(getProject(), sequenceId, transcripts, client, runsOn);
}

export const alike = (a: Finding, b: Finding): boolean => ruleOf(a) === ruleOf(b) && a.title === b.title && a.severity === b.severity;

const canFix = (sequenceId: string, finding: Finding, runsOn?: string): boolean => findings(sequenceId, runsOn).some((f) => f.fix && alike(f, finding));

/** Runs the fixes that are wanted on each of these sequences as one undo step. The sequence that was open stays open. */
function fixOn(sequenceIds: readonly string[], finding: Finding, wanted: (found: Finding) => boolean, runsOn?: string): boolean {
  const open = getProject().activeSequenceId;
  const done = new Set<string>();
  // Looked up again each time: after a fix that cured two at once, the edits that were worked out before would hit something else.
  const next = (id: string) => findings(id, runsOn).find((f) => f.fix && !done.has(`${id}/${f.id}`) && wanted(f));
  if (!sequenceIds.some(next)) return false;
  const later: (() => void)[] = [];
  const worked = runTogether(finding.fix?.label ?? finding.title, (options) => {
    const { group, groupTitle } = options;
    for (const id of sequenceIds) for (let found = next(id); found; found = next(id)) {
      done.add(`${id}/${found.id}`);
      for (const { name, input } of found.fix!.edits) {
        const { inTheMiddle: middle } = run(name, input as never, options).output as { inTheMiddle?: string[] };
        if (middle) later.push(() => frameLater(middle, { group, groupTitle }, getProject().sequences[id]!));
      }
    }
    if (getProject().activeSequenceId !== open) run('activate_sequence', { sequenceId: open }, options);
  });
  // Another camera shows the middle of its picture until somebody has looked for faces in it.
  if (worked) for (const frame of later) frame();
  return worked;
}

/** Runs the fix of a finding, or of everything like it on this sequence. `runsOn` is the platform that was checked for, if it was only one. */
export const applyFix = (sequenceId: string, finding: Finding, everywhere = false, runsOn?: string): boolean =>
  fixOn([sequenceId], finding, (f) => f.id === finding.id || (everywhere && alike(f, finding)), runsOn);

/** The other versions of a video that have the same fault, with a way to fix it. */
export function othersWith(sequenceId: string, finding: Finding, runsOn?: string): string[] {
  const project = getProject();
  const seq = project.sequences[sequenceId];
  return seq ? versionsOf(project, seq).filter(({ related, seq: { id } }) => related && canFix(id, finding, runsOn)).map((v) => v.seq.id) : [];
}

export const applyToOthers = (sequenceIds: readonly string[], finding: Finding, runsOn?: string): boolean => fixOn(sequenceIds, finding, (f) => alike(f, finding), runsOn);

/** Captions can only be written once the words are known. False when the person did not want to pay for that. */
export async function writeCaptions(sequenceId: string): Promise<boolean> {
  const project = getProject();
  const spoken = audibleClips(project, project.sequences[sequenceId]!).map((c) => c.asset.id);
  if (!(await ensureTranscripts(spoken))) return false;
  const missing = findings(sequenceId).find((f) => ruleOf(f) === NO_CAPTIONS && f.fix);
  return !!missing && applyFix(sequenceId, missing);
}

export function chooseCover(sequenceId: string): void {
  if (getProject().activeSequenceId !== sequenceId) run('activate_sequence', { sequenceId });
  openCover();
}

export function showFinding(sequenceId: string, { at = 0, clipIds = [] }: Finding): void {
  const { id, activeSequenceId } = getProject();
  if (activeSequenceId !== sequenceId) run('activate_sequence', { sequenceId });
  go(projectPath(id, 'edit'));
  seekSeconds(at);
  select(clipIds);
}
