/** What the steps of the studio share: where the person is, what the facts are, and what is being written at the moment. */
import type { AdAngle, AdHook, AdScript, AdWorkspace, Product } from '@cutroom/core';
import type { Awareness } from '@cutroom/core/marketing';
import { create } from 'zustand';
import { hasKey, showError, useApp } from '../../state/app';
import { getProject, run, useProject, useProjectStore, type RunOptions } from '../../state/project';
import { factsOf, type Facts } from './craft/facts';
import type { ProductField } from './craft/fields';
import { scoreOf, type HookScore, type ScoreContext } from './craft/score';
import { openTimeline } from '../visit';

export type Step = AdWorkspace['step'];
export const goTo = (step: Step): void => {
  if (getProject().ad.step !== step) run('set_ad_settings', { step });
};

export const useAd = (): AdWorkspace => useProject((p) => p.ad);
export const getAd = (): AdWorkspace => getProject().ad;

/** Who writes. Everything can be written from the library of this app; Claude does it better. */
export type By = 'claude' | 'library';
export const useClaude = (): boolean => useApp((s) => s.settings?.providers.find((p) => p.id === 'anthropic')?.hasKey ?? false);
export const bestWriter = (): By => (hasKey('anthropic') ? 'claude' : 'library');

let steps = 0;
/** Everything one press makes is one undo step, also when it comes in bit by bit. */
export const oneStep = (groupTitle: string, by: By = 'library'): RunOptions => ({ group: `ads-${++steps}`, groupTitle, actor: by === 'claude' ? 'ai' : 'human' });

// ---------------------------------------------------------------------------------------------------------------------
// Facts and scores. Both are worked out from the project and kept as long as what they came from stays the same.

const contexts = new WeakMap<Product, Map<string, ScoreContext>>();

/** Who an angle talks to and what is known for them. Without an angle: the first audience. */
export function contextFor(ad: AdWorkspace, angle: Pick<AdAngle, 'awareness' | 'audienceId'> | null): ScoreContext {
  const audience = ad.product.audiences.find((a) => a.id === angle?.audienceId) ?? ad.product.audiences[0];
  const awareness: Awareness = angle?.awareness ?? audience?.awareness ?? 'problem';
  const key = `${audience?.id ?? ''} ${awareness} ${ad.platforms.join(' ')}`;
  const known = contexts.get(ad.product) ?? new Map<string, ScoreContext>();
  contexts.set(ad.product, known);
  const context = known.get(key) ?? { facts: factsOf(ad.product, audience?.id ?? null), awareness, platforms: ad.platforms };
  known.set(key, context);
  return context;
}

export const factsFor = (ad: AdWorkspace, angle: Pick<AdAngle, 'awareness' | 'audienceId'> | null = null): Facts => contextFor(ad, angle).facts;
export const angleOf = (ad: AdWorkspace, id: string | null): AdAngle | null => ad.angles.find((a) => a.id === id) ?? null;

const scores = new WeakMap<AdHook, { context: ScoreContext; score: HookScore }>();
export function scoreIn(ad: AdWorkspace, hook: AdHook): HookScore {
  const context = contextFor(ad, angleOf(ad, hook.angleId));
  const known = scores.get(hook);
  if (known?.context === context) return known.score;
  const score = scoreOf(hook, context);
  scores.set(hook, { context, score });
  return score;
}

/** The angles that count: the picked ones, best first as they stand. */
export const pickedAngles = (ad: AdWorkspace): AdAngle[] => ad.angles.filter((a) => a.picked);
export const pickedHooks = (ad: AdWorkspace): AdHook[] => ad.hooks.filter((h) => h.picked);
/** "H3", counted the way ad names count. */
export const hookNumber = (ad: AdWorkspace, hookId: string): string => `H${ad.hooks.findIndex((h) => h.id === hookId) + 1}`;

// ---------------------------------------------------------------------------------------------------------------------
// What is open. Not part of the project: two windows may look at different things.

interface Open {
  hookId: string | null;
  scriptId: string | null;
  /** A beat, or a hook in the storyboard. */
  cardId: string | null;
  /** Hook step: only this angle, "none" for hooks without one. */
  angleId: string | null;
  /** The product field to put the cursor in. */
  field: ProductField | null;
  /** Script step: the window with the structures, for another script or for this one again. `choose`: an ad is chosen there first. */
  maker: { again: string | null; choose: boolean } | null;
  /** The structure that is open in it. */
  structureId: string | null;
  /** What the panel beside a hook shows. */
  tab: 'score' | 'vary' | 'picture' | 'voice';
  /** Last step: what was built, or how it did. */
  view: 'ads' | 'results';
}
export const useOpen = create<Open>(() => ({ hookId: null, scriptId: null, cardId: null, angleId: null, field: null, maker: null, structureId: null, tab: 'score', view: 'ads' }));
export const setOpen = useOpen.setState;

/** The ad that is looked at here is the one that the editor opens and that the copilot works on. */
export const showAd = openTimeline;

export interface MakerOptions {
  /** The script that is written again. */
  again?: AdScript;
  structureId?: string;
  choose?: boolean;
}
export const openMaker = ({ again, structureId = again?.structureId, choose = false }: MakerOptions = {}): void => setOpen({ maker: { again: again?.id ?? null, choose }, structureId: structureId ?? null });

export const openScript = (ad: AdWorkspace, scriptId: string | null): AdScript | null => ad.scripts.find((s) => s.id === scriptId) ?? ad.scripts[0] ?? null;

/** From anywhere in the app: to a script that is built like this ad, or like one that is chosen there. The studio is loaded for it. */
export const writeLike = (assetId?: string): void => void import('./borrow').then((m) => m.borrowFrom(assetId), showError);

/** From anywhere in the app: to the window for a script that is written already, with a document in it or empty. */
export const bringScript = (assetId?: string): void => void import('./ready').then((m) => m.openReady(assetId), showError);

/** To a field of the product page, with the cursor in it. */
export function goToField(field: ProductField): void {
  setOpen({ field });
  goTo('product');
}

// ---------------------------------------------------------------------------------------------------------------------
// Work that takes a while. It belongs to the project, not to a screen, so changing steps does not stop it.

export type Task = 'page' | 'product' | 'angles' | 'hooks' | 'vary' | 'judge' | 'structure' | 'script' | 'beat' | 'storyboard' | 'pictures' | 'posts' | 'build';

export interface Doing {
  label: string;
  /** How many have come in so far. */
  count: number;
  /** What it is about, when only one of several is being worked on. */
  about: string | null;
  /** What it starts in this window is stopped by this as well. */
  signal: AbortSignal;
  stop: () => void;
}
export const useDoing = create<Partial<Record<Task, Doing>>>(() => ({}));

export interface Tools {
  signal: AbortSignal;
  count: (n: number) => void;
  /** What it is doing now, when that changes on the way. */
  say: (label: string) => void;
}

/** Runs one kind of work at a time, shows failures, and stops when the project is closed. False when it failed or was stopped. */
export async function doing(task: Task, label: string, work: (tools: Tools) => Promise<unknown>, about: string | null = null): Promise<boolean> {
  if (useDoing.getState()[task]) return false;
  const control = new AbortController();
  const { id } = getProject();
  const unwatch = useProjectStore.subscribe((s) => s.project?.id !== id && control.abort());
  const { signal } = control;
  const change = (fields: Partial<Doing>) => useDoing.setState((s) => (s[task] ? { [task]: { ...s[task], ...fields } } : s));
  useDoing.setState({ [task]: { label, count: 0, about, signal, stop: () => control.abort() } });
  try {
    await work({ signal, count: (count) => change({ count }), say: (now) => change({ label: now }) });
    return !signal.aborted;
  } catch (error) {
    if (!signal.aborted) showError(error);
    return false;
  } finally {
    unwatch();
    useDoing.setState((s) => ({ ...s, [task]: undefined }));
  }
}
