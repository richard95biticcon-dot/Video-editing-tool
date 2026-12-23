/** The layouts of the person at this computer, and moving between them. They are kept in this browser, as the panels are, and never belong to a project. */
import { makeId } from '@cutroom/core';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { toast } from '../../state/app';
import { setView, useView, type LeftTab } from '../../state/view';
import { openSection } from '../inspector/section';
import { setAudio, useAudio } from '../panels/audio/store';
import { setEffects, useEffects } from '../panels/effects/store';
import { setMedia, useMedia } from '../panels/media/store';
import { setText, useText } from '../panels/text/store';
import { looksLike, partsOf, READY, type Arrangement } from './ready';

export interface OwnLayout {
  id: string;
  name: string;
  /** Counted from 1. It decides about the key, and stays when others are deleted. */
  slot: number;
  view: Arrangement;
}

interface Layouts {
  own: OwnLayout[];
  /** The one chosen last, with what it gave. */
  current: { id: string; view: Arrangement } | null;
  /** How somebody had arranged the panels by hand before a layout was chosen. */
  before: Arrangement | null;
}

/** So many of a person's own have a key. */
export const OWN_KEYS = 4;

export const useLayouts = create<Layouts>()(persist((): Layouts => ({ own: [], current: null, before: null }), { name: 'cutroom.layouts', version: 1 }));
const [get, set] = [useLayouts.getState, useLayouts.setState];

/** The pages of the panels that have some. */
const PAGES: Partial<Record<LeftTab, { all: readonly string[]; now: () => string; turn: (page: string) => void }>> = {
  media: { all: ['library', 'stock'], now: () => useMedia.getState().tab, turn: (tab) => setMedia({ tab: tab as 'library' }) },
  audio: { all: ['mixer', 'record', 'music', 'sounds'], now: () => useAudio.getState().tab, turn: (tab) => setAudio({ tab: tab as 'mixer' }) },
  effects: { all: ['looks', 'effects', 'motion'], now: () => useEffects.getState().tab, turn: (tab) => setEffects({ tab: tab as 'looks' }) },
  text: { all: ['styles', 'ideas'], now: () => useText.getState().tab, turn: (tab) => setText({ tab: tab as 'styles' }) },
};

/** How the panels stand now. */
export function arrangement(): Arrangement {
  const view = partsOf(useView.getState());
  const page = PAGES[view.leftTab]?.now();
  return { ...view, ...(page ? { page } : {}) };
}

function put({ page, ...view }: Arrangement): void {
  setView(view);
  const pages = PAGES[view.leftTab];
  if (page && pages?.all.includes(page)) pages.turn(page);
}

export const nameOf = (id: string | undefined): string | undefined => READY.find((l) => l.id === id)?.name ?? get().own.find((l) => l.id === id)?.name;

/** Whether somebody has moved things since a layout was chosen, or never chose one. */
export const isMoved = (): boolean => {
  const { current } = get();
  return !current || !looksLike(arrangement(), current.view);
};

/** What was arranged by hand is kept, so that trying a layout costs nothing. */
function move(view: Arrangement, id: string | null): void {
  const by = isMoved() ? arrangement() : null;
  put(view);
  set({ current: id ? { id, view: arrangement() } : null, ...(by ? { before: by } : {}) });
}

export function chooseLayout(id: string): void {
  const ready = READY.find((l) => l.id === id);
  const view = ready?.arrange({ width: window.innerWidth, height: window.innerHeight }) ?? get().own.find((l) => l.id === id)?.view;
  if (!view) return;
  move(view, id);
  ready?.parts?.forEach((part, i) => openSection(part, i === 0));
}

/** For the key of one of a person's own. */
export function chooseOwn(slot: number): void {
  const own = get().own.find((l) => l.slot === slot);
  if (own) chooseLayout(own.id);
  else toast(`You have no layout ${slot} of your own yet.`, { detail: 'Arrange the panels the way you like them, then choose "Save this layout" in the layout menu at the top.' });
}

/** Back to how it was arranged by hand, and with a second click to the layout again. */
export function goBack(): void {
  const { before, current } = get();
  if (!before) return;
  const now = arrangement();
  put(before);
  set({ before: now, current: current && looksLike(before, current.view) ? current : null });
}

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();
/** Why a layout cannot have this name, or null. `except` is the one that is being renamed. */
export function wrongName(name: string, except?: string): string | null {
  if (!name.trim()) return 'Give it a name first';
  if (READY.some((l) => same(l.name, name))) return 'One that comes with the app has this name';
  return except && get().own.some((l) => l.id !== except && same(l.name, name)) ? 'Another one has this name' : null;
}
export const ownCalled = (name: string): OwnLayout | undefined => get().own.find((l) => same(l.name, name));
/** The id of the one that is meant. */
export const layoutCalled = (name: string): string | undefined => (READY.find((l) => l.id === name || same(l.name, name)) ?? ownCalled(name))?.id;

const freeSlot = (own: readonly OwnLayout[]): number => {
  let slot = 1;
  while (own.some((l) => l.slot === slot)) slot++;
  return slot;
};

/** Keeps the panels as they stand. One of the same name is replaced and keeps its key. */
export function saveLayout(name: string): OwnLayout {
  const old = ownCalled(name);
  const layout: OwnLayout = { id: old?.id ?? makeId('lay'), name: name.trim(), slot: old?.slot ?? freeSlot(get().own), view: arrangement() };
  set(({ own }) => ({ own: [...own.filter((l) => l.id !== layout.id), layout].sort((a, b) => a.slot - b.slot), current: { id: layout.id, view: layout.view } }));
  return layout;
}

export const renameLayout = (id: string, name: string): void => void set(({ own }) => ({ own: own.map((l) => (l.id === id ? { ...l, name: name.trim() } : l)) }));

export function deleteLayout(id: string): void {
  const { own, current } = get();
  const gone = own.find((l) => l.id === id);
  if (!gone) return;
  set({ own: own.filter((l) => l !== gone), current: current?.id === id ? null : current });
  toast(`The layout "${gone.name}" is deleted.`, { action: { label: 'Undo', run: () => void set((now) => ({ own: [...now.own.filter((l) => l.id !== id), { ...gone, slot: now.own.some((l) => l.slot === gone.slot) ? freeSlot(now.own) : gone.slot }].sort((a, b) => a.slot - b.slot) })) } });
}
