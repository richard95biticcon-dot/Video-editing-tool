/** Free music and sounds from Openverse. The last search stays while other panels are open. */
import type { Asset, FreeSound } from '@cutroom/core';
import { create } from 'zustand';
import { api, type ApiFailure } from '../lib/api';
import { onOtherPlace } from '../state/perProject';
import { getProject, importAssets, useProjectStore } from '../state/project';
import { whenUsable } from '../state/uploads';

export type SoundUse = 'music' | 'sfx';

interface Search {
  text: string;
  /** "none": only what may be used without naming its maker. */
  credit: 'any' | 'none';
  /** The words `items` were found with. */
  asked: string;
  items: FreeSound[];
  page: number;
  more: boolean;
  busy: boolean;
  error: ApiFailure | null;
}

/** An ad has no good place for the name of a composer. */
const fresh = (): Search => ({ text: '', credit: useProjectStore.getState().project?.kind === 'ad' ? 'none' : 'any', asked: '', items: [], page: 1, more: false, busy: false, error: null });

export const useFree = create<Record<SoundUse, Search> & { /** On their way into the project. */ coming: string[] }>(() => ({ music: fresh(), sfx: fresh(), coming: [] }));
const set = (use: SoundUse, fields: Partial<Search>) => useFree.setState((s) => ({ [use]: { ...s[use], ...fields } }));

/** Answers can overtake each other; only the last question counts. */
const latest: Record<SoundUse, number> = { music: 0, sfx: 0 };
onOtherPlace(() => {
  latest.music++;
  latest.sfx++;
  useFree.setState({ music: fresh(), sfx: fresh(), coming: [] });
});

export async function search(use: SoundUse, page = 1): Promise<void> {
  const mine = ++latest[use];
  const { text, credit, items } = useFree.getState()[use];
  const words = text.trim();
  if (!words) return set(use, { items: [], asked: '', more: false, busy: false, error: null });
  set(use, { busy: true, error: null });
  try {
    const found = await api.freeSounds(words, use, credit, page);
    if (mine !== latest[use]) return;
    const before = page > 1 ? items : [];
    const known = new Set(before.map((i) => i.id));
    set(use, { items: [...before, ...found.items.filter((i) => !known.has(i.id))], asked: words, page, more: found.more, busy: false });
  } catch (error) {
    if (mine === latest[use]) set(use, { busy: false, error: error as ApiFailure, ...(page === 1 ? { items: [], asked: words, more: false } : {}) });
  }
}

/** Changes the question and asks it. */
export function look(use: SoundUse, fields: Partial<Pick<Search, 'text' | 'credit'>>): void {
  set(use, fields);
  void search(use);
}
export const typed = (use: SoundUse, text: string): void => set(use, { text });

const arriving = new Map<string, Promise<Asset>>();

/** Brings a sound into the project, once, however often it is asked for. Resolves when it can be used. */
export function bring({ id, pageUrl }: Pick<FreeSound, 'id' | 'pageUrl'>, use: SoundUse): Promise<Asset> {
  const project = getProject();
  const here = Object.values(project.assets).find((a) => a.rights?.url === pageUrl && a.status !== 'error');
  if (here) return whenUsable(here.id);
  const key = `${project.id} ${id}`;
  const running = arriving.get(key);
  if (running) return running;
  const work = (async () => {
    const { assets, bins } = await api.importSound(project.id, id, use);
    if (useProjectStore.getState().project?.id === project.id) importAssets(assets, bins);
    return whenUsable(assets[0]!.id);
  })().finally(() => {
    arriving.delete(key);
    useFree.setState((s) => ({ coming: s.coming.filter((other) => other !== id) }));
  });
  arriving.set(key, work);
  useFree.setState((s) => ({ coming: [...s.coming, id] }));
  return work;
}
