/** Lines of an ad that somebody made with AI says on camera: who it is, what to order for it, and in which order. */
import { bringsVoice, isSpokenInShot, speakingSeconds, voicePart, type Asset, type ModelInfo, type Project } from '@cutroom/core';
import { checkCompliance, type ComplianceFinding } from '@cutroom/core/marketing';
import { create } from 'zustand';
import { spokenBefore } from '../../../ai/dub';
import { agree, asAgreed, makeMany, type Made, type MakeOptions, type MakeRequest } from '../../../ai/generate';
import { peopleIn } from '../../../casting/request';
import { plural } from '../../../lib/format';
import { showError } from '../../../state/app';
import { perProject } from '../../../state/perProject';
import { getProject, type RunOptions } from '../../../state/project';
import { whenUsable } from '../../../state/uploads';
import { findCard, follow, type Card } from './card';
import { voiceRequest } from './requests';

/** Somebody in a picture, or somebody a service has ready. */
export type Speaker = { kind: 'picture' | 'ready'; id: string };

export const filmsPictures = ({ inputs }: Pick<ModelInfo, 'inputs'>): boolean => inputs.required.includes('image');
export const hasPeople = ({ params }: Pick<ModelInfo, 'params'>): boolean => params.some((p) => p.key === 'avatarId');

/** Without a word about it, many of these films are stiff or gesture all the time. */
export const ACTING = 'Talks to the camera like to a friend: relaxed, with small natural movements of the head, pauses to breathe, and eyes on the lens. Whatever is in the hands stays there and keeps its shape.';

/** What was chosen for one card counts for the next. */
export const useSpeaking = create<{ speaker: Speaker | null; modelId: string | null; ownVoice: boolean | null; acting: string }>(() => ({ speaker: null, modelId: null, ownVoice: null, acting: ACTING }));
perProject(useSpeaking);

/** The free voice is for hearing a line, not for a film that is paid for. */
export const soundsReal = ({ free }: Pick<ModelInfo, 'free'>): boolean => !free;

const UNTRUE = new Set(['first-person-use', 'real-customers', 'no-ai-claim', 'real-footage-claim', 'professional-recommends']);

/** What nobody may say who does not exist. */
export const untrueIn = (cards: readonly Pick<Card, 'name' | 'vo'>[], platforms: readonly string[]): ComplianceFinding | null =>
  checkCompliance(cards.map(({ name, vo }) => ({ text: vo, where: name })), platforms).find((f) => UNTRUE.has(f.ruleId)) ?? null;

/** Pictures of people, and pictures that have spoken before, whatever they are filed as. */
export function speakersIn(assets: Project['assets']): Asset[] {
  const known = peopleIn(assets);
  const others = Object.values(assets).filter((a) => a.ai?.capability === 'avatar').flatMap((a) => a.ai?.sourceAssetIds ?? []).flatMap((id) => (assets[id]?.kind === 'image' ? [assets[id]] : []));
  return [...new Set([...known, ...others])];
}

/** Whoever spoke last, so that one ad has one face. Before that, the newest person in the library. */
export function lastSpeaker(assets: Project['assets']): Speaker | null {
  const films = Object.values(assets).filter((a) => a.ai?.capability === 'avatar' && a.status !== 'error').sort((a, b) => b.createdAt - a.createdAt);
  for (const { ai } of films) {
    if (ai!.params?.avatarId) return { kind: 'ready', id: String(ai!.params.avatarId) };
    const picture = ai!.sourceAssetIds?.find((id) => assets[id]?.kind === 'image');
    if (picture) return { kind: 'picture', id: picture };
  }
  const [newest] = peopleIn(assets);
  return newest ? { kind: 'picture', id: newest.id } : null;
}

export interface Saying {
  speaker: Speaker;
  film: ModelInfo;
  /** For lines without a recording. Null when nothing here can speak. */
  voice: ModelInfo | null;
  /** Somebody ready-made speaks with the voice that belongs to them. */
  ownVoice: boolean;
  acting: string;
  aspect: string;
}

export interface Order {
  card: Card;
  /** Has to be spoken first. */
  voice: MakeRequest | null;
  film: MakeRequest;
}

interface Recording {
  id: string;
  part?: { from: number; to: number };
}

/** What there is of this line to speak with. */
export function recordingOf(card: Card, assets: Project['assets']): Recording | null {
  const asset = assets[card.voAssetId ?? ''];
  if (asset?.status !== 'ready' || !asset.hasAudio) return null;
  if (bringsVoice(asset)) {
    // Somebody made says it now. The next one gets the recording that person was given, and not the sound of the film.
    const { sourceAssetIds = [], params = {} } = asset.ai!;
    const first = sourceAssetIds.map((id) => assets[id]).find((a) => a?.kind === 'audio' && a.status === 'ready');
    return first ? { id: first.id, ...(params.to ? { part: { from: Number(params.from) || 0, to: Number(params.to) } } : {}) } : null;
  }
  const { start, end } = isSpokenInShot(card) ? { start: card.sourceIn, end: card.sourceOut ?? asset.duration } : voicePart(card, asset);
  return { id: asset.id, ...(start > 0 || end < asset.duration ? { part: { from: start, to: end } } : {}) };
}

/** Null when there are no words, or nothing to say them with. */
export function orderFor(card: Card, { speaker, film, voice, ownVoice, acting, aspect }: Saying, assets: Project['assets']): Order | null {
  const words = card.vo.trim();
  if (!words) return null;
  const own = ownVoice && speaker.kind === 'ready';
  const had = own ? null : recordingOf(card, assets);
  const wanted = own || had || !voice ? null : voiceRequest(words, `${card.name}: ${words}`, voice);
  const before = wanted && spokenBefore({ assets }, wanted);
  const sound: Recording | null = had ?? (before ? { id: before.id } : null);
  if (!own && !sound && !wanted) return null;
  const inputs = { ...(speaker.kind === 'picture' ? { image: speaker.id } : {}), ...(sound ? { audio: sound.id } : {}) };
  const said = own ? words : speaker.kind === 'picture' ? acting.trim() : '';
  return {
    card,
    voice: before ? null : wanted,
    film: {
      capability: 'avatar', modelId: film.id, name: `${card.name}, said on camera`, role: 'talking-head', tags: ['ad'],
      ...(said ? { prompt: said } : {}),
      ...(Object.keys(inputs).length ? { inputs } : {}),
      params: { ...(film.params.some((p) => p.key === 'aspect') ? { aspect } : {}), ...(speaker.kind === 'ready' ? { avatarId: speaker.id } : {}), ...sound?.part },
      // A little longer than it takes to say, so that the price does not turn out higher.
      ...(wanted && !before ? { later: { audio: Math.max(1, speakingSeconds(words, getProject().ad.voice.speed) * 1.15) } } : {}),
    },
  };
}

/** Everything that is paid for, the voices first. */
export const pricesOf = (orders: readonly Order[]): MakeRequest[] => [...orders.flatMap((o) => o.voice ?? []), ...orders.map((o) => o.film)];

/**
 * Has the missing voices spoken, then films whoever says them, all for one price. Each card shows what is being made for it, and a card that fails
 * can be tried again on its own. Resolves with the films once all of them have started, or with null when the person said no.
 */
export async function haveThemSay(orders: readonly Order[], options: MakeOptions = {}, how?: RunOptions): Promise<{ card: Card; made: Made }[] | null> {
  const { id } = getProject();
  const title = orders.length > 1 ? `Say ${plural(orders.length, 'line')} on camera` : 'Say it on camera';
  const quotes = await agree(title, pricesOf(orders), options);
  if (!quotes) return null;
  const quiet: MakeOptions = { ...options, quiet: true };
  const silent = orders.filter((o) => o.voice);
  const spoken = new Map<string, string>();
  if (silent.length) {
    const voices = await makeMany(title, silent.map((o) => o.voice!), asAgreed(quotes.slice(0, silent.length), quiet));
    if (!voices) return null;
    await Promise.all(voices.map(async (voice, i) => {
      const { card } = silent[i]!;
      if (voice.status === 'rejected') return showError(voice.reason);
      follow(card, voice.value, 'voice', how);
      // Its length is known a moment before the file may be sent on.
      const asset = await voice.value.done.then(({ id }) => whenUsable(id, options.signal, ({ status }) => status === 'ready')).catch((): Asset | null => null);
      if (asset) spoken.set(card.id, asset.id);
    }));
    // Whatever was opened meanwhile is not what they were meant for.
    if (getProject().id !== id) return [];
  }
  const ready = orders.flatMap(({ card, voice, film: { later: _, ...film } }) => {
    // Rewritten while the voice was being made: nobody would want to pay for a film with the old words.
    if (findCard(card.id)?.vo !== card.vo) return [];
    if (!voice) return [{ card, film }];
    return spoken.has(card.id) ? [{ card, film: { ...film, inputs: { ...film.inputs, audio: spoken.get(card.id)! } } }] : [];
  });
  if (!ready.length) return [];
  const films = await makeMany(title, ready.map((o) => o.film), asAgreed(quotes.slice(silent.length), quiet));
  if (!films) return null;
  const failed = films.find((f) => f.status === 'rejected');
  if (failed) showError(failed.reason);
  return films.flatMap((film, i) => {
    if (film.status === 'rejected') return [];
    const { card } = ready[i]!;
    follow(card, film.value, 'avatar', how);
    return [{ card, made: film.value }];
  });
}
