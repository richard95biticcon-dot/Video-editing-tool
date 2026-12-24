/** Which voice can belong to somebody who is made up, and which lines still have an earlier voice. */
import type { Asset, Project, Voice } from '@cutroom/core';
import { looksIn } from '../../../casting/request';

export interface Who {
  gender: 'female' | 'male' | null;
  /** About how old. */
  age: number | null;
}

const WOMAN = /\b(?:woman|women|female|girl|lady|mother|mum|mom|grandmother|she|her)\b/i;
const MAN = /\b(?:man|men|male|guy|boy|gentleman|father|dad|grandfather|he|his|him)\b/i;
const YEARS = [/\b(?:of|aged?|about|around)\s+(\d\d)\b/i, /\b(\d\d)[- ]years?\b/i, /\b(\d0)s\b/i];
/** The first that fits counts: voices are called "middle aged" and "mature" at once. */
const AGES: [RegExp, number][] = [[/\bmiddle[- ]aged?\b/i, 45], [/\byoung\b/i, 26], [/\b(?:old|elderly|senior|mature)\b/i, 65]];

const first = (text: string, words: RegExp): number => (text.search(words) + 1 || Infinity);

/** What is said about somebody: "A woman of 28 with dark curly hair", "middle aged british male". */
export function whoIn(text: string): Who {
  const [woman, man] = [first(text, WOMAN), first(text, MAN)];
  const years = YEARS.map((pattern) => Number(pattern.exec(text)?.[1])).find((n) => n > 0);
  return { gender: woman === man ? null : woman < man ? 'female' : 'male', age: years ?? AGES.find(([words]) => words.test(text))?.[1] ?? null };
}

export const soundOf = ({ labels, about }: Pick<Voice, 'labels' | 'about'>): Who => whoIn([labels.age, labels.gender, about].filter(Boolean).join(' ').replace(/_/g, ' '));

/** What nobody knows is no reason against a voice. */
export function canBelong(who: Who, sound: Who): boolean {
  if (who.gender && sound.gender && who.gender !== sound.gender) return false;
  return who.age === null || sound.age === null || Math.abs(who.age - sound.age) <= 25;
}

/** Somebody's own voice is never given to a person who does not exist. */
const isSomebodys = ({ labels, about }: Voice): boolean => labels.category === 'cloned' || /^your (?:own|cloned) voice/.test(about);

/** The voice nearest to somebody, and among those, one that speaks like the voice of the ad. */
export function voiceNear(who: Who, voices: readonly Voice[], like?: Voice): Voice | null {
  const far = (voice: Voice): number =>
    Math.abs((soundOf(voice).age ?? 40) - (who.age ?? 40)) / 10
    + (like?.labels.accent && voice.labels.accent !== like.labels.accent ? 1 : 0)
    + (like?.languages?.length && !voice.languages?.some((l) => like.languages!.includes(l)) ? 3 : 0);
  return voices.filter((v) => !isSomebodys(v) && soundOf(v).gender === who.gender).sort((a, b) => far(a) - far(b))[0] ?? null;
}

/** What is known about whoever is in a picture, from what it was made with. Pictures that were made from it show the same person. */
export function whoIsIn(picture: Asset, assets: Project['assets'], seen: readonly string[] = []): Who {
  const { prompt = '', sourceAssetIds = [] } = picture.ai ?? {};
  const who = whoIn(looksIn(prompt) ?? `${picture.name}. ${picture.description ?? ''}`);
  if (who.gender) return who;
  for (const id of sourceAssetIds) {
    const from = assets[id];
    if (from?.role === 'talking-head' && !seen.includes(id)) return whoIsIn(from, assets, [...seen, picture.id]);
  }
  return who;
}

/** What a line would be spoken with now. */
export interface Speaking {
  provider: string;
  voiceId: string | null;
  speed: number;
}

/** Whether a line was made with another voice than this. What a person said, and what somebody says on camera, is nobody's earlier voice. The computer's own is only for trying out and never takes the place of a real one. */
export const isEarlierVoice = ({ ai }: Pick<Asset, 'ai'>, now: Speaking): boolean =>
  ai?.capability === 'voiceover' && (now.provider !== 'local' || ai.provider === 'local') && (ai.provider !== now.provider || String(ai.params?.voiceId ?? '') !== (now.voiceId ?? '') || Math.abs(Number(ai.params?.speed ?? 1) - now.speed) > 0.01);
