/** Free footage and pictures from Pexels and Pixabay. The last search stays while other panels are open. */
import { aspectOf, describeProduct, describeSpoken, type Asset, type StockItem } from '@cutroom/core';
import { z } from 'zod';
import { create } from 'zustand';
import { ask, material } from '../../../ai/claude';
import { api, type ApiFailure } from '../../../lib/api';
import { showError, toast } from '../../../state/app';
import { onOtherPlace, placeNow } from '../../../state/perProject';
import { getProject, getSequence, run, select, useProjectStore } from '../../../state/project';
import { currentSeconds } from '../../../state/transport';
import { whenUsable } from '../../../state/uploads';
import { currentFolder, takeIn } from './actions';

interface StockState {
  text: string;
  kind: StockItem['kind'];
  /** Only what has the shape of the open sequence. */
  fitting: boolean;
  /** The words `items` were found with. */
  asked: string;
  items: StockItem[];
  page: number;
  more: boolean;
  busy: boolean;
  error: ApiFailure | null;
  /** Items on their way into the project. */
  coming: string[];
  ideas: string[];
  thinking: boolean;
}

export const useStock = create<StockState>(() => ({ text: '', kind: 'video', fitting: true, asked: '', items: [], page: 1, more: false, busy: false, error: null, coming: [], ideas: [], thinking: false }));
export const setStock = useStock.setState;

/** Answers can overtake each other; only the last question counts. */
let latest = 0;
onOtherPlace(() => {
  latest++;
  const { kind, fitting } = useStock.getState();
  setStock({ ...useStock.getInitialState(), kind, fitting });
});

export async function search(page = 1): Promise<void> {
  const mine = ++latest;
  const { text, kind, fitting, items } = useStock.getState();
  const words = text.trim();
  if (!words) {
    setStock({ items: [], asked: '', more: false, busy: false, error: null });
    return;
  }
  setStock({ busy: true, error: null });
  try {
    const { width, height } = getSequence();
    const found = await api.stock(words, kind, fitting ? aspectOf(width, height) : '', page);
    if (mine !== latest) return;
    const before = page > 1 ? items : [];
    const known = new Set(before.map((i) => i.id));
    setStock({ items: [...before, ...found.items.filter((i) => !known.has(i.id))], asked: words, page, more: found.more, busy: false });
  } catch (error) {
    if (mine === latest) setStock({ busy: false, error: error as ApiFailure, ...(page === 1 ? { items: [], asked: words, more: false } : {}) });
  }
}

export function look(fields: Partial<Pick<StockState, 'text' | 'kind' | 'fitting'>>): void {
  setStock({ ...fields, ...('kind' in fields || 'fitting' in fields ? { items: [] } : {}) });
  void search();
}

const coming = new Map<string, Promise<Asset>>();

/** Brings an item into the project, once, however often it is asked for. */
export function bring(item: StockItem): Promise<Asset> {
  const projectId = getProject().id;
  const key = `${projectId} ${item.id}`;
  const here = Object.values(getProject().assets).find((a) => a.rights?.url === item.pageUrl && a.status !== 'error');
  if (here) return Promise.resolve(here);
  const running = coming.get(key);
  if (running) return running;
  const work = (async () => {
    const found = await api.importStock(projectId, item);
    if (useProjectStore.getState().project?.id === projectId) takeIn(found, currentFolder());
    return found.assets[0]!;
  })().finally(() => {
    coming.delete(key);
    setStock((s) => ({ coming: s.coming.filter((id) => id !== item.id) }));
  });
  coming.set(key, work);
  setStock((s) => ({ coming: [...s.coming, item.id] }));
  return work;
}

export const take = (item: StockItem): void => void bring(item).then((asset) => toast('Added to your library.', { tone: 'ok', detail: `"${asset.name}" by ${item.author}. Where it is from and its licence are kept with it.` })).catch((error) => showError(error));

/** Fetches an item and puts it on the timeline once its length is known. */
export async function placeItem(item: StockItem, place: { at: number; trackId?: string; mode: 'place' | 'insert' | 'overwrite' } = { at: currentSeconds(), mode: 'place' }): Promise<void> {
  const sequenceId = getSequence().id;
  setStock((s) => ({ coming: [...s.coming, item.id] }));
  try {
    const { id } = await bring(item);
    if (getProject().assets[id]?.status !== 'ready') toast(`Fetching "${item.title}".`, { detail: 'It goes on the timeline as soon as it is here.' });
    const asset = await whenUsable(id);
    if (useProjectStore.getState().project?.activeSequenceId !== sequenceId) return void toast(`"${asset.name}" is in your library.`, { tone: 'ok', detail: 'Another timeline is open now, so it was not put on it.' });
    const made = run('add_clip', { assetId: asset.id, ...place });
    if (made) select([made.output.clipId]);
  } catch (error) {
    showError(error);
  } finally {
    setStock((s) => ({ coming: s.coming.filter((c) => c !== item.id) }));
  }
}

// ---------------------------------------------------------------------------------------------------------------------

/** What ads and clips are most often illustrated with. */
export const COMMON_SEARCHES = ['hands using phone', 'typing on laptop', 'morning kitchen', 'busy street', 'opening a package', 'friends laughing', 'gym workout', 'cooking close up', 'tired at desk', 'counting money', 'walking in nature', 'driving at night'];

const Ideas = z.object({ searches: z.array(z.string()) });
const SYSTEM = `You pick stock footage for the editor of a short video. From what is said and what is sold, suggest 8 searches for a stock library such as Pexels.

- Two to four plain English words each, whatever the language of the video. Name something a camera can film: a person doing something, an object, a place. "woman rubbing eyes", never "tiredness".
- Cover different moments: the problem, the turning point, using the thing, the result.
- No brand names, no text on screen, no camera jargon.
- Skip pictures everybody has seen a hundred times, such as handshakes and people pointing at charts.`;

/** Searches that suit this video, from the AI. */
export async function thinkOfSearches(): Promise<void> {
  const project = getProject();
  const place = placeNow();
  setStock({ thinking: true });
  try {
    const { searches } = await ask({
      purpose: 'stock-ideas', system: SYSTEM, effort: 'low', schema: Ideas,
      prompt: `${material('product and script', describeProduct(project))}\n\n${material('what is said in the video', describeSpoken(project, getSequence(), useProjectStore.getState().transcripts))}`,
    });
    if (placeNow() === place) setStock({ ideas: searches.map((s) => s.trim()).filter(Boolean).slice(0, 10) });
  } catch (error) {
    showError(error);
  } finally {
    setStock({ thinking: false });
  }
}
