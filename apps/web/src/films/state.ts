/** What is known about the sections of the open sequence: which ones have a film, and which ones would stutter without. */
import { sectionsOf, type Project, type Section } from '@cutroom/core';
import type { SectionFilm } from '@cutroom/engine';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { api } from '../lib/api';
import { HAND } from '../lib/hand';
import { useProjectStore } from '../state/project';
import type { Known, Tried } from './pace';

interface FilmsState extends Omit<Known, 'tried'> {
  /** The project whose films `ready` lists. */
  projectId: string;
  /** What `sections` belong to. Behind the open project by a moment while somebody works on it. */
  project: Project | null;
  sections: Section[];
  /** The film that is being made, and how much of it is there, 0..1. */
  drawing: { key: string; share: number } | null;
}
const none = (projectId = ''): FilmsState => ({ projectId, project: null, sections: [], ready: new Set(), stuck: new Set(), drawing: null });
export const useFilms = create<FilmsState>(() => none());

/** How sections did, kept between visits for this many of them. */
const REMEMBERED = 2000;
export const useTried = create<{ tried: Tried }>()(persist(() => ({ tried: {} }), { name: 'cutroom.tried', version: 1 }));

export function learn(key: string, light: boolean, pixels: number): void {
  const before = useTried.getState().tried[key];
  if (before?.light === light && before.pixels === pixels) return;
  useTried.setState(({ tried: { [key]: _before, ...tried } }) => ({ tried: Object.fromEntries([...Object.entries(tried), [key, { light, pixels }]].slice(-REMEMBERED)) as Tried }));
}
export const knownNow = (): Known => ({ ...useFilms.getState(), ...useTried.getState() });

/** While the app itself is being built, a film from before the last reload may not look like the timeline any more. */
const BY = import.meta.env.DEV ? `${HAND} ${performance.timeOrigin}` : HAND;
const cut = (project: Project): Section[] => sectionsOf(project, project.sequences[project.activeSequenceId]!, BY);

export const filmUrl = (projectId: string, key: string): string => `/api/projects/${projectId}/films/${key}`;

let played: Section[] = [];
/** The section of what is being played, which is not the open timeline while a cut is looked at more closely. */
export const playedAt = (frame: number): Section | undefined => played.find((s) => frame >= s.from && frame < s.to);

/** The player asks for the films of what it is about to play. */
export function filmsOf(project: Project): SectionFilm[] {
  played = cut(project);
  const { projectId, ready } = useFilms.getState();
  return projectId === project.id ? played.filter(({ key }) => ready.has(key)).map(({ from, to, key }) => ({ from, to, url: filmUrl(projectId, key) })) : [];
}

/** Keys that the server was asked about. */
const asked = new Set<string>();

/** Cuts the open sequence into sections as it is now, and asks for the films of those that are new. */
export async function lookAgain(): Promise<void> {
  const { project } = useProjectStore.getState();
  if (!project) return;
  if (project.id !== useFilms.getState().projectId) {
    asked.clear();
    useFilms.setState(none(project.id));
  }
  const sections = cut(project);
  useFilms.setState({ project, sections });
  const keys = [...new Set(sections.map((s) => s.key))].filter((key) => !asked.has(key));
  if (!keys.length) return;
  for (const key of keys) asked.add(key);
  try {
    add('ready', project.id, (await api.films(project.id, keys)).ready);
  } catch {
    // The timeline is drawn as if there were none, and the next look asks again.
    for (const key of keys) asked.delete(key);
  }
}

/** Another window may have drawn some meanwhile. */
export function askAnew(): Promise<void> {
  asked.clear();
  return lookAgain();
}
export async function isThere(projectId: string, key: string): Promise<boolean> {
  const { ready } = await api.films(projectId, [key]);
  add('ready', projectId, ready);
  return ready.length > 0;
}

function add(to: 'ready' | 'stuck', projectId: string, keys: string[]): void {
  if (keys.length && useFilms.getState().projectId === projectId) useFilms.setState((now) => ({ [to]: new Set([...now[to], ...keys]) }));
}

/** Films that this window has made, by their address. */
const made = new Set<string>();
export function addFilm(projectId: string, key: string): void {
  made.add(filmUrl(projectId, key));
  add('ready', projectId, [key]);
}
/** There will be no film of this section until it is changed. */
export const giveUp = (projectId: string, key: string): void => add('stuck', projectId, [key]);

/** A film that cannot be played. It may have been cleared away, so it is drawn again, but not by the same window a second time. */
export function loseFilm(url: string): void {
  const [projectId, , key] = url.split('/').slice(-3) as [string, string, string];
  useFilms.setState(({ ready }) => ({ ready: new Set([...ready].filter((k) => k !== key)) }));
  if (made.has(url)) giveUp(projectId, key);
}
