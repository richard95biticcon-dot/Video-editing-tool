/** A place in an ad that needs a picture and a voice: a beat of the script, or a hook that goes in front of it. */
import { bringsVoice, isSilent, isSpokenInShot, lineTime, wordsOfHook, type AdHook, type AdScript, type AdWorkspace, type BeatSource, type Job, type Project, type ScriptBeat, type VoicePart } from '@cutroom/core';
import type { BeatRole } from '@cutroom/core/marketing';
import { create } from 'zustand';
import type { Made } from '../../../ai/generate';
import { toast, useApp } from '../../../state/app';
import { getProject, run, type RunOptions } from '../../../state/project';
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
  /** Nobody speaks in this ad: what stands in the picture is read. */
  quiet: boolean;
  /** How long it is in the ad: as long as its recording, or else as planned. */
  seconds: number;
  source: BeatSource | null;
  assetId: string | null;
  sourceIn: number;
  /** Where the line ends, when it is spoken in the shot. */
  sourceOut: number | null;
  voAssetId: string | null;
  /** The part of the voice recording that says the line, when the recording holds more. */
  voPart: VoicePart | null;
  jobId: string | null;
}

/** What a hook is planned to last, before anybody says it. */
const OPENING = { role: 'hook', seconds: 3, vo: '', overlay: '', voAssetId: null, assetId: null, sourceIn: 0 } as const;

/** `silent`: nobody speaks in the ad behind it, so its line is there to be read. */
export const cardOfHook = (ad: AdWorkspace, h: AdHook, silent = false): Card => ({
  id: h.id, scriptId: null, role: 'hook', name: hookNumber(ad, h.id), ...wordsOfHook(h, silent), quiet: silent && !isSpokenInShot(h), visual: h.visual, shotId: h.shotId, seconds: lineTime(ad, getProject().assets, OPENING, h, { silent }).seconds, source: null, assetId: h.assetId, sourceIn: h.sourceIn, sourceOut: h.sourceOut ?? null, jobId: h.jobId,
});
export const cardOfBeat = (script: AdScript, b: ScriptBeat): Card => ({
  id: b.id, scriptId: script.id, role: b.role, name: b.name || ROLE_NAMES[b.role], vo: b.vo, overlay: b.overlay, quiet: isSilent(script), visual: b.visual, shotId: b.shotId, seconds: lineTime(getAd(), getProject().assets, b, null, { last: b === script.beats.at(-1) }).seconds, source: b.source, assetId: b.assetId, sourceIn: b.sourceIn, sourceOut: b.sourceOut ?? null, voAssetId: b.voAssetId, voPart: b.voPart ?? null, jobId: b.jobId,
});

/** Whether no script of this ad lets a hook be heard. */
export const onlyRead = ({ scripts }: Pick<AdWorkspace, 'scripts'>): boolean => scripts.length > 0 && scripts.every(isSilent);

/** The card as it is now. Null once it has been deleted. `silent`: a hook that stands in front of a script in which nobody speaks. */
export function findCard(id: string, silent = false): Card | null {
  const ad = getAd();
  const hook = ad.hooks.find((h) => h.id === id);
  if (hook) return cardOfHook(ad, hook, silent);
  for (const script of ad.scripts) {
    const beat = script.beats.find((b) => b.id === id);
    if (beat) return cardOfBeat(script, beat);
  }
  return null;
}

export type CardPatch = Partial<Pick<Card, 'visual' | 'shotId' | 'source' | 'assetId' | 'sourceIn' | 'sourceOut' | 'voAssetId' | 'voPart' | 'jobId'>> & { sourceNext?: number | null };

export function setCard({ id, scriptId }: Pick<Card, 'id' | 'scriptId'>, { source, ...patch }: CardPatch, options?: RunOptions): void {
  if (scriptId) run('set_beat', { scriptId, beatId: id, ...patch, ...(source ? { source } : {}) }, options);
  else run('set_hook', { hookId: id, ...patch }, options);
}

/** Puts a picture on the card and forgets an earlier try. */
export const givePicture = (card: Card, assetId: string, sourceIn: number, source: BeatSource, options?: RunOptions): void => setCard(card, { assetId, sourceIn, source, jobId: null }, options);

/** Jobs of cards that keep the picture or voice they have until the new one is there. */
const useMaking = create<Record<string, string | null>>(() => ({}));

const runs = (job: Job | undefined): boolean => job?.status === 'queued' || job?.status === 'running';
const jobFor = ({ id, jobId }: Pick<Card, 'id' | 'jobId'>): Job | undefined => useApp.getState().jobs[useMaking.getState()[id] ?? jobId ?? ''];
/** Whether something is being made for it right now. */
export const isMaking = (card: Pick<Card, 'id' | 'jobId'>): boolean => runs(jobFor(card));
export const isBeingSpoken = (card: Pick<Card, 'id' | 'jobId'>): boolean => isMaking(card) && jobFor(card)?.request?.capability === 'voiceover';

/**
 * Puts what is being made on the card once it is there. An empty card remembers the job in the project, so it is served even after a restart. A card
 * that has something keeps it until then, and undo brings it back. `ordered` is the card as it was when this was asked for: its words are the ones
 * that will be heard.
 */
export function follow({ id: cardId, vo, quiet }: Pick<Card, 'id' | 'vo' | 'quiet'>, made: Made, source: BeatSource | 'voice', how: RunOptions = { actor: 'ai' }): void {
  const card = findCard(cardId, quiet);
  if (!card) return;
  const isVoice = source === 'voice';
  const stored = !(isVoice ? card.voAssetId : card.assetId) && !isMaking(card) && card.vo === vo;
  if (stored) setCard(card, { jobId: made.jobId, ...(isVoice ? {} : { source }) }, how);
  useMaking.setState({ [cardId]: stored ? null : made.jobId });
  const { id } = getProject();
  made.done.then((asset) => {
    if (useMaking.getState()[cardId] === made.jobId) useMaking.setState({ [cardId]: null });
    const now = getProject().id === id ? findCard(cardId, quiet) : null;
    if (!now) return;
    const speaks = bringsVoice(asset);
    if ((isVoice || speaks) && now.vo !== vo) {
      toast(`The words of "${now.name}" were changed in the meantime.`, { detail: 'What was made for the old ones is in your library.' });
      return;
    }
    // Already put there by the project itself, or taken back by the person in the meantime.
    if (stored && now.jobId !== made.jobId) return;
    const settled = stored || !isMaking(now) ? { jobId: null } : {};
    setCard(now, isVoice ? { voAssetId: asset.id, ...settled } : { assetId: asset.id, sourceIn: 0, source, ...(speaks ? { voAssetId: asset.id, sourceOut: null } : {}), ...settled }, { actor: 'ai' });
  }).catch(() => {
    // The card shows why, with a way to try again.
  });
}

/** What the card is waiting for, or what went wrong with it. */
export function useWaiting(card: Card): { job: Job; failed: boolean } | null {
  const making = useMaking((s) => s[card.id]);
  const job = useApp((s) => s.jobs[making ?? card.jobId ?? '']);
  return job && job.status !== 'done' ? { job, failed: !runs(job) } : null;
}

export function dismissFailure(card: Card): void {
  useMaking.setState({ [card.id]: null });
  if (card.jobId) setCard(card, { jobId: null });
}

export const usableAsset = (assets: Project['assets'], id: string | null) => {
  const asset = id ? assets[id] : undefined;
  return asset && asset.status !== 'error' && asset.status !== 'offline' ? asset : null;
};
