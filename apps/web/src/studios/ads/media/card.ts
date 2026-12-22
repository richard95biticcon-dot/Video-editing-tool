/** A place in an ad that needs a picture and a voice: a beat of the script, or a hook that goes in front of it. */
import type { AdHook, AdScript, AdWorkspace, BeatSource, Job, Project, ScriptBeat } from '@cutroom/core';
import type { BeatRole } from '@cutroom/core/marketing';
import type { Made } from '../../../ai/generate';
import { useApp } from '../../../state/app';
import { getProject, run, runTogether, type RunOptions } from '../../../state/project';
import { ROLE_NAMES } from '../craft/script';
import { getAd, hookNumber } from '../state';

export interface Card {
  id: string;
  /** Null for a hook. */
  scriptId: string | null;
  role: BeatRole;
  /** "H3", or the name of the beat. */
  name: string;
  vo: string;
  overlay: string;
  visual: string;
  shotId: string | null;
  seconds: number;
  source: BeatSource | null;
  assetId: string | null;
  sourceIn: number;
  voAssetId: string | null;
  jobId: string | null;
}

export const cardOfHook = (ad: AdWorkspace, h: AdHook): Card => ({
  id: h.id, scriptId: null, role: 'hook', name: hookNumber(ad, h.id), vo: h.verbal, overlay: h.onScreen, visual: h.visual, shotId: h.shotId, seconds: 3, source: null, assetId: h.assetId, sourceIn: h.sourceIn, voAssetId: h.voAssetId, jobId: h.jobId,
});
export const cardOfBeat = (script: AdScript, b: ScriptBeat): Card => ({
  id: b.id, scriptId: script.id, role: b.role, name: b.name || ROLE_NAMES[b.role], vo: b.vo, overlay: b.overlay, visual: b.visual, shotId: b.shotId, seconds: b.seconds, source: b.source, assetId: b.assetId, sourceIn: b.sourceIn, voAssetId: b.voAssetId, jobId: b.jobId,
});

/** The card as it is now. Null once it has been deleted. */
export function findCard(id: string): Card | null {
  const ad = getAd();
  const hook = ad.hooks.find((h) => h.id === id);
  if (hook) return cardOfHook(ad, hook);
  for (const script of ad.scripts) {
    const beat = script.beats.find((b) => b.id === id);
    if (beat) return cardOfBeat(script, beat);
  }
  return null;
}

export type CardPatch = Partial<Pick<Card, 'visual' | 'shotId' | 'source' | 'assetId' | 'sourceIn' | 'voAssetId' | 'jobId'>>;

export function setCard({ id, scriptId }: Pick<Card, 'id' | 'scriptId'>, { source, ...patch }: CardPatch, options?: RunOptions): void {
  if (scriptId) run('set_beat', { scriptId, beatId: id, ...patch, ...(source ? { source } : {}) }, options);
  else run('set_hook', { hookId: id, ...patch }, options);
}

/** Puts a picture on the card and forgets an earlier try. */
export const givePicture = (card: Card, assetId: string, sourceIn: number, source: BeatSource, options?: RunOptions): void => setCard(card, { assetId, sourceIn, source, jobId: null }, options);

/**
 * Ties a generation to its card. The project then puts the result in place by itself, even after closing the window.
 * A card remembers one job, so when it is waiting for something else already, this window waits instead.
 */
export function follow(cardId: string, made: Made, source: BeatSource | 'voice'): void {
  const card = findCard(cardId);
  if (!card) return;
  const isVoice = source === 'voice';
  const busy = card.jobId && ['queued', 'running'].includes(useApp.getState().jobs[card.jobId]?.status ?? '');
  if (!busy) setCard(card, { jobId: made.jobId, ...(isVoice ? {} : { source }) }, { actor: 'ai' });
  const { id } = getProject();
  made.done.then((asset) => {
    const now = getProject().id === id ? findCard(cardId) : null;
    // The words may have changed while the voice was being made.
    if (!now || (isVoice ? now.voAssetId === asset.id || now.vo !== card.vo : now.assetId === asset.id)) return;
    setCard(now, isVoice ? { voAssetId: asset.id, ...(now.jobId === made.jobId ? { jobId: null } : {}) } : { assetId: asset.id, sourceIn: 0, jobId: null, source }, { actor: 'ai' });
  }).catch(() => {
    // The card shows why, with a way to try again.
  });
}

export interface Waiting {
  job: Job;
  failed: boolean;
}
/** What the card is waiting for, or what went wrong with it. */
export function waitingFor(card: Card, jobs: Record<string, Job>): Waiting | null {
  const job = card.jobId ? jobs[card.jobId] : undefined;
  if (!job || job.status === 'done') return null;
  return { job, failed: job.status === 'failed' || job.status === 'cancelled' || job.status === 'unknown' };
}

/** Several cards at once, as one undo step. */
export const setCards = (title: string, cards: { card: Card; patch: CardPatch }[]): boolean => runTogether(title, (o) => cards.forEach(({ card, patch }) => setCard(card, patch, o)));

export const usableAsset = (assets: Project['assets'], id: string | null) => {
  const asset = id ? assets[id] : undefined;
  return asset && asset.status !== 'error' && asset.status !== 'offline' ? asset : null;
};
