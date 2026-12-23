/** What the export window and the copilot both need to know about a file. */
import { clipEnd, hasCuts, type Project, type Sequence } from '@cutroom/core';
import { bytes } from '../lib/format';
import { ruleOf, type Finding } from '../review';
import { hasCaptions, hasSound, stretchOf, type ExportSettings, type Format } from './settings';

/** Whether a finding is about what goes into the file. */
function isInside(seq: Sequence, { clipIds }: Finding, range: ExportSettings['range']): boolean {
  if (range === 'all' || !clipIds?.length) return true;
  const { from, to } = stretchOf(seq, range);
  return seq.tracks.some((t) => t.clips.some((c) => clipIds.includes(c.id) && c.start < to && clipEnd(c) > from));
}

/** Only what really makes a file impossible. Everything else is up to the person. */
export function whyNot(project: Project, seq: Sequence, { part, timeline }: Format, range: ExportSettings['range'], found: Finding[]): string | null {
  const stops = found.filter((f) => f.severity === 'blocker');
  if (stops.some((f) => ruleOf(f) === 'empty')) return 'It is empty.';
  if (part === 'captions') return hasCaptions(seq) ? null : 'It has no captions yet.';
  if (timeline === 'edl' && !hasCuts(seq)) return 'An EDL only knows cuts between files, and there are none in it.';
  // A still shows by itself whether the one moment can be drawn.
  if (part === 'edit' || part === 'still') return null;
  if (part === 'sound' && !hasSound(project, seq)) return 'Nothing in it makes a sound.';
  // A picture that is missing does not keep the sound from being exported.
  const [stop] = stops.filter((f) => isInside(seq, f, range) && (part !== 'sound' || project.assets[f.id.split(':')[1] ?? '']?.hasAudio !== false));
  return stop ? `${stop.title}.` : null;
}

/** Where the server puts finished files, ending with a slash of the kind this computer uses. */
export function exportFolder(dataDir: string, projectId: string): string {
  const slash = dataDir.includes('\\') ? '\\' : '/';
  return [dataDir, 'projects', projectId, 'exports', ''].join(slash);
}

export const sizeInWords = (size: number | undefined): string => (size ? bytes(size) : '');
