/** Everything that is written or said in a project, so that it can be found by something a person remembers of it. */
import { allClips, timelinesOf } from './timeline';
import { correctedWords, sentences } from './transcripts';
import type { Project, Transcript } from './types';
import { plain } from './util';

/** Where the words stand. */
export type Where = 'video' | 'file' | 'title' | 'said' | 'product' | 'idea' | 'moment' | 'post' | 'note';

export interface Passage {
  where: Where;
  text: string;
  /** The same text the way it is compared. */
  plain: string;
}

export interface Found {
  where: Where;
  /** Cut to the words around the first one that was looked for. */
  text: string;
}

const passage = (where: Where, text: string): Passage[] => {
  const tidy = text.replace(/\s+/g, ' ').trim();
  return tidy ? [{ where, text: tidy, plain: plain(tidy) }] : [];
};

export function passagesOf(project: Project): Passage[] {
  const { ad: { product, angles, hooks, scripts }, brand, clip } = project;
  const sequences = Object.values(project.sequences);
  const clips = sequences.flatMap((seq) => allClips(seq).map((at) => at.clip));
  const each = (where: Where, texts: Iterable<string | undefined>): Passage[] => [...new Set(texts)].flatMap((text) => (text ? passage(where, text) : []));
  return [
    ...each('video', timelinesOf(project).map((s) => s.name)),
    ...each('file', [...Object.values(project.bins).map((b) => b.name), ...Object.values(project.assets).map((a) => [a.name, ...a.tags].join(', '))]),
    ...each('product', [brand.name, product.name, product.callIt, product.category, product.description, product.price, product.offer, ...product.benefits, ...product.features, ...product.proof.map((p) => p.text), ...product.audiences.map((a) => a.name)]),
    ...each('title', clips.flatMap(({ text, card, caption }) => [
      text?.text.replaceAll('*', ''), card && Object.values(card.fields).filter((v) => typeof v === 'string').join(' · '),
      // Captions of what is said are found with what is said.
      caption && !caption.words.some((w) => w.ref) ? caption.words.map((w) => w.text).join(' ') : undefined,
    ])),
    ...each('idea', [...angles.flatMap((a) => [a.title, a.premise]), ...hooks.flatMap((h) => [h.verbal, h.onScreen]), ...scripts.flatMap((s) => [s.title, ...s.beats.map((b) => b.vo)])]),
    ...each('moment', [clip.topic, ...clip.candidates.flatMap((c) => [c.title, c.headline])]),
    ...each('post', sequences.flatMap((s) => Object.values(s.posts ?? {}).flatMap((p) => [p.title, p.text]))),
    ...each('note', sequences.flatMap((s) => s.markers.flatMap(({ name, feedback }) => [name, feedback?.text, ...(feedback?.answers ?? []).map((a) => a.text)]))),
  ];
}

/** What is said in one of its recordings, sentence by sentence. */
export const passagesSaid = (project: Pick<Project, 'fixes' | 'brand' | 'people' | 'voices'>, { assetId, words }: Transcript): Passage[] => sentences(correctedWords(project, assetId, words)).flatMap((s) => passage('said', s.text));

const LETTER = /[\p{L}\p{N}]/u;
const wordsIn = (query: string): string[] => [...new Set(plain(query).split(/[^\p{L}\p{N}]+/u).filter(Boolean))];

/** Two letters of a Latin word are in almost every text, so they only count at the beginning of one. */
function has(text: string, word: string): boolean {
  if (word.length > 2 || !/^[a-z0-9]+$/.test(word)) return text.includes(word);
  for (let at = text.indexOf(word); at >= 0; at = text.indexOf(word, at + 1)) if (!LETTER.test(text[at - 1] ?? '')) return true;
  return false;
}

const AROUND = 84;
function excerpt(text: string, words: string[]): string {
  if (text.length <= AROUND) return text;
  const parts = text.split(' ');
  const hit = Math.max(0, parts.findIndex((part) => words.some((word) => has(plain(part), word))));
  let [from, to, size] = [hit, hit + 1, parts[hit]!.length];
  while (size < AROUND && (from > 0 || to < parts.length)) {
    if (to < parts.length) size += parts[to++]!.length + 1;
    if (from > 0 && size < AROUND) size += parts[--from]!.length + 1;
  }
  return `${from ? '… ' : ''}${parts.slice(from, to).join(' ')}${to < parts.length ? ' …' : ''}`;
}

/**
 * Where a project holds what somebody typed, best places first. Null when it does not. `known` is what is looked at elsewhere, such as its
 * name: words that are in it need no other place. All words in one place come first; words spread over several count too, except in what
 * is said, because an hour of talk holds almost every word there is.
 */
export function findIn(passages: Iterable<Passage>, query: string, { known = '', most = 2 } = {}): Found[] | null {
  const around = plain(known);
  const typed = wordsIn(query);
  const wanted = typed.filter((word) => !has(around, word));
  if (!wanted.length) return typed.length ? [] : null;
  const missing = new Set(wanted);
  const whole: Passage[] = [];
  const parts: Passage[] = [];
  for (const place of passages) {
    const here = wanted.filter((word) => has(place.plain, word));
    if (here.length === wanted.length) whole.push(place);
    else if (here.length && place.where !== 'said') {
      parts.push(place);
      for (const word of here) missing.delete(word);
    }
  }
  if (!whole.length && missing.size) return null;
  // The same recording may be in a project twice.
  const said = new Set<string>();
  const places = (whole.length ? whole : parts).filter(({ where, plain: words }) => !said.has(`${where} ${words}`) && said.add(`${where} ${words}`));
  return places.slice(0, most).map(({ where, text }) => ({ where, text: excerpt(text, wanted) }));
}
