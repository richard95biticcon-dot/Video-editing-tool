/** What the buttons beside a finding do. */
import { audibleClips } from '@cutroom/core';
import { ensureTranscripts } from '../ai/actions';
import { openCover } from '../editor/cover/CoverDialog';
import { go, projectPath } from '../lib/router';
import { getProject, run, runTogether, select, useProjectStore } from '../state/project';
import { seekSeconds } from '../state/transport';
import { ruleOf, type Finding } from './finding';
import { NO_CAPTIONS } from './rules/captions';
import { review } from './useReview';

const findings = (sequenceId: string): Finding[] => review(getProject(), sequenceId, useProjectStore.getState().transcripts);

export const alike = (a: Finding, b: Finding): boolean => ruleOf(a) === ruleOf(b) && a.title === b.title && a.severity === b.severity;

/**
 * Runs the fix of a finding, or of everything like it, as one undo step. Every finding is looked up again first: after
 * a second press, or a fix that cured two at once, the edits that were worked out before would hit something else.
 * The sequence that was open stays open.
 */
export function applyFix(sequenceId: string, finding: Finding, everywhere = false): boolean {
  const open = getProject().activeSequenceId;
  const done = new Set<string>();
  const next = () => findings(sequenceId).find((f) => f.fix && !done.has(f.id) && (f.id === finding.id || (everywhere && alike(f, finding))));
  if (!next()) return false;
  return runTogether(finding.fix?.label ?? finding.title, (options) => {
    for (let found = next(); found; found = next()) {
      done.add(found.id);
      for (const { name, input } of found.fix!.edits) run(name, input as never, options);
    }
    if (getProject().activeSequenceId !== open) run('activate_sequence', { sequenceId: open }, options);
  });
}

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
