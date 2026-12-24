/** The cover of the show in the last seconds of a clip, which sends people to the whole episode. */
import { allClips, showArt, type Clip, type Project, type Sequence } from '@cutroom/core';
import { partsFor } from '../../ai/signoff';
import { showError } from '../../state/app';
import { getSequence, run } from '../../state/project';

const LINE = 'Listen to the whole episode';

/** All pieces of it, from the lowest. Null when the clip has none. */
export function closingOf(project: Project, seq: Sequence): Clip[] | null {
  const art = showArt(project);
  const clips = allClips(seq).map(({ clip }) => clip);
  const cover = art && clips.find((c) => c.assetId === art.id && c.groupId);
  return cover ? clips.filter((c) => c.groupId === cover.groupId) : null;
}

export async function addClosing(): Promise<void> {
  const { id } = getSequence();
  try {
    const parts = await partsFor('calm', { arrives: 'cover' });
    // Its sound is made the first time, and meanwhile somebody may have gone on to the next clip.
    if (getSequence().id === id) run('add_sign_off', { way: 'calm', arrives: 'cover', line: LINE, ...parts });
  } catch (error) {
    showError(error);
  }
}
