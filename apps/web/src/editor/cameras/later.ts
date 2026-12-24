/** What is left to do once a shot shows another camera. */
import { aimOf, findClip, pictureSize } from '@cutroom/core';
import { ensureSubjects } from '../../ai/framing';
import { toast } from '../../state/app';
import { getProject, getSequence, run, type RunOptions } from '../../state/project';
import { startWork } from '../inspector/work';

export type Step = Pick<RunOptions, 'group' | 'groupTitle'>;

/** Where nobody has looked for faces yet, a new picture shows its middle. This looks for them, and moves it to whoever speaks. */
export function frameLater(clipIds: string[], how: Step, seq = getSequence()): void {
  const shows = new Map(clipIds.map((id) => [id, findClip(seq, id)!.clip.assetId!]));
  toast(`Looking for whoever is in ${[...new Set(shows.values())].map((id) => `"${getProject().assets[id]!.name}"`).join(' and ')}`, { detail: `${shows.size > 1 ? 'They show the middle of their pictures until then. After that they go' : 'The shot shows the middle of its picture until then. After that it goes'} with whoever speaks.` });
  startWork(`camera ${clipIds[0]!}`, async (signal) => {
    await ensureSubjects(seq, clipIds, signal);
    for (const [id, assetId] of shows) {
      const project = getProject();
      const place = project.sequences[seq.id];
      const clip = place && findClip(place, id)?.clip;
      // It may be gone by then, or show somebody else.
      if (clip?.assetId === assetId) run('auto_reframe', { clipIds: [id], zoom: Math.min(3, aimOf(clip, pictureSize(project, clip)!, place!).zoom) }, { ...how, on: seq.id });
    }
  });
}
