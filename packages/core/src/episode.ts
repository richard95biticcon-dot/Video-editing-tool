/** What players and podcast apps show for an episode: its texts for the post and its number, and what the brand kit says about the show. */
import type { SoundNotes } from './api';
import type { Asset, Project, Sequence } from './types';

export function episodeNotes({ brand }: Pick<Project, 'brand'>, { name, episode, posts }: Pick<Sequence, 'name' | 'episode' | 'posts'>): SoundNotes {
  const [title, about] = [posts?.podcast?.title.trim(), posts?.podcast?.text.trim()];
  const show = brand.show?.name.trim() || brand.name.trim();
  // A show that nobody has signed is by the brand.
  const by = brand.show?.by.trim() || brand.name.trim();
  return { title: title || name, ...(show ? { show } : {}), ...(by ? { by } : {}), ...episode, ...(about ? { about } : {}) };
}

/** The cover of the show, once its picture can be read. */
export function showArt({ assets, brand }: Pick<Project, 'assets' | 'brand'>): Asset | null {
  const art = assets[brand.show?.artAssetId ?? ''];
  return art?.kind === 'image' && art.status === 'ready' ? art : null;
}
