/** Where the videos of a project are posted, and the window with their texts. */
import { runsAsAd, type Project, type Sequence } from '@cutroom/core';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { PostPlace } from '../kit';
import { getProject, run, runTogether, useProjectStore } from '../state/project';
import { perProject } from '../state/perProject';
import { AD_PLACES } from '../studios/ads/craft/post';
import { PLACES } from './drafts';

/** Which video the window shows, and for which place it was opened. Closed when there is no video. */
export const usePosting = create<{ sequenceId: string | null; place: string | null }>(() => ({ sequenceId: null, place: null }));
perProject(usePosting, 'sequenceId', 'place');

/** The texts beside this video, or beside the open one. */
export const openPosting = (sequenceId = useProjectStore.getState().project?.activeSequenceId ?? null): void => usePosting.setState({ sequenceId });
/** From where videos are made ready for one place: they run as what has a text there, and get one. */
export function openPostingFor(runsAs: 'ad' | 'post', sequenceIds: readonly string[], placeId: string): void {
  const project = getProject();
  const others = sequenceIds.filter((id) => runsAsAd(project, project.sequences[id]!) !== (runsAs === 'ad'));
  if (others.length) runTogether(runsAs === 'ad' ? 'Run as ads' : 'Run as posts', (how) => { for (const sequenceId of others) run('set_sequence', { sequenceId, runsAs }, how); });
  const { posts, ads = usualAds(project) } = useChosen.getState();
  const [key, chosen] = runsAs === 'ad' ? ['ads', ads] as const : ['posts', posts] as const;
  if (!chosen.includes(placeId)) useChosen.setState({ [key]: [...chosen, placeId] });
  usePosting.setState({ sequenceId: sequenceIds[0]!, place: placeId });
}
export const closePosting = (): void => usePosting.setState({ sequenceId: null, place: null });

interface Chosen {
  posts: string[];
  /** Left out until somebody chooses: then it is where the ads of the project run. */
  ads?: string[];
}

/** Where this person posts. The same for every project on this computer. */
const useChosen = create<Chosen>()(persist((): Chosen => ({ posts: ['tiktok', 'instagram', 'youtube'] }), {
  name: 'cutroom.places', version: 2, migrate: (old, version) => (version < 2 ? { posts: (old as { ids?: string[] }).ids ?? ['tiktok', 'instagram', 'youtube'] } : (old as Chosen)),
}));

const usualAds = ({ ad: { platforms } }: Pick<Project, 'ad'>): string[] => {
  const own = AD_PLACES.filter((p) => platforms.includes(p.runsOn)).map((p) => p.id);
  return own.length ? own : ['facebook', 'instagram', 'tiktok'];
};
const chosenOf = (project: Project, seq: Sequence, { posts, ads }: Chosen): { all: PostPlace[]; ids: string[] } => (runsAsAd(project, seq) ? { all: AD_PLACES, ids: ads ?? usualAds(project) } : { all: PLACES, ids: posts });

/** The places this video gets a text for, those it could get one for as well, and how to change that. */
export function usePlaces(project: Project, seq: Sequence): { places: PostPlace[]; others: PostPlace[]; choose: (ids: string[]) => void } {
  const { all, ids } = chosenOf(project, seq, useChosen());
  const key = runsAsAd(project, seq) ? 'ads' : 'posts';
  return { places: all.filter((p) => ids.includes(p.id)), others: all.filter((p) => !ids.includes(p.id)), choose: (next) => useChosen.setState({ [key]: next }) };
}

export function placesFor(seq: Sequence): PostPlace[] {
  const { all, ids } = chosenOf(getProject(), seq, useChosen.getState());
  return all.filter((p) => ids.includes(p.id));
}
