import type { Lesson, Project, Transcripts } from '@cutroom/core';
import { readContext, type Rule } from './context';
import { worstFirst, type Finding } from './finding';
import { captionRules } from './rules/captions';
import { claimRules } from './rules/claims';
import { hookRules } from './rules/hook';
import { mediaRules } from './rules/media';
import { pictureRules } from './rules/picture';
import { placeRules } from './rules/place';
import { platformRules } from './rules/platform';
import { rightsRules } from './rules/rights';
import { insideRules, sceneRules } from './rules/scenes';
import { soundRules } from './rules/sound';
import { titleRules } from './rules/titles';
import { wordingRules } from './rules/wording';

const RULES: Rule[] = [...mediaRules, ...pictureRules, ...placeRules, ...titleRules, ...sceneRules, ...captionRules, ...wordingRules, ...soundRules, ...hookRules, ...platformRules, ...claimRules, ...rightsRules];

/**
 * What a careful editor would point out before a video goes out, worst first. Reads only the document, so it is quick,
 * free and works offline. It cannot see the pictures themselves. `lessons` are those that hold, when some are kept with the client. With `runsOn`
 * it goes by one platform, whatever others the project is for.
 */
export function reviewSequence(project: Project, sequenceId: string, transcripts: Transcripts, now = Date.now(), lessons?: readonly Lesson[], runsOn?: string): Finding[] {
  const seq = project.sequences[sequenceId];
  if (!seq) return [];
  const context = readContext(project, seq, transcripts, now, lessons, runsOn);
  if (!context.end) return [{ id: 'empty', severity: 'blocker', area: 'media', title: 'This sequence is empty', detail: 'Put a clip on the timeline first.' }];
  // The timeline inside a scene is no film: it has no sound, no captions and no opening of its own.
  return worstFirst((seq.scene ? [...titleRules, ...insideRules] : RULES).flatMap((rule) => rule(context)));
}
