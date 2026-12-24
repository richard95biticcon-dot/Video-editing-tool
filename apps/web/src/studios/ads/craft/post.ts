/** The text beside an ad, for each place it runs, put together from what is known about the product. */
import { fieldKey, fieldsOf, isColor, pictureNamed, readRow, unstarred, writeLines, type Project, type ScriptBeat, type Sequence } from '@cutroom/core';
import { checkCompliance } from '@cutroom/core/marketing';
import type { PostPlace } from '../../../kit';
import type { Facts } from './facts';
import { countWords, isPlural, lower, overlap, upper } from './wording';

export interface Post {
  title: string;
  text: string;
}

/** By platform. The lengths are the ones the ad managers give. */
const PLACES: Record<string, PostPlace> = {
  meta: { id: 'facebook', name: 'Meta ads', title: 40, most: 2200, shows: 125, fields: { title: 'Headline', text: 'Primary text' }, tip: 'The first line has to work alone, because the rest is folded away. The headline stands next to the button.' },
  instagram: { id: 'instagram', name: 'Instagram', most: 2200, shows: 125, tip: 'Only the first line shows. Say something the video does not.' },
  tiktok: { id: 'tiktok', name: 'TikTok', most: 100, tip: 'One short line. It lies over the bottom of the video.' },
  youtube: { id: 'youtube', name: 'YouTube', title: 90, most: 90, fields: { title: 'Long headline', text: 'Description' }, tip: 'Either of the two may be the only one that shows, so each has to work alone.' },
  snapchat: { id: 'snapchat', name: 'Snapchat', title: 25, most: 34, fields: { title: 'Brand name', text: 'Headline' }, tip: 'Very little room. Name the one thing it does.' },
  pinterest: { id: 'pinterest', name: 'Pinterest', title: 100, most: 500, fields: { title: 'Title', text: 'Description' }, tip: 'People search here, so use the words they would type.' },
  linkedin: { id: 'linkedin', name: 'LinkedIn', title: 70, most: 600, shows: 150, fields: { title: 'Headline', text: 'Intro text' }, tip: 'Start with the point. Nobody unfolds a warm-up.' },
};
export const placesFor = (platformIds: readonly string[]): PostPlace[] => platformIds.flatMap((id) => PLACES[id] ?? []);
/** All of them, with the platform the ads of a project have to run on to get a text there. */
export const AD_PLACES: (PostPlace & { runsOn: string })[] = Object.entries(PLACES).map(([runsOn, place]) => ({ ...place, runsOn }));

const sentence = (text: string): string => (/[.?!…]["”]?$/.test(text) ? text : `${text}.`);
const bare = (text: string): string => text.replace(/[.\s]+$/, '');
const present = <T>(list: (T | '' | null | undefined | false)[]): T[] => list.filter((v): v is T => !!v);
const from = <T>(list: T[], turn: number): T[] => list.map((_, i) => list[(i + turn) % list.length]!);

/** As many of the parts as fit, in this order. One that is too long is left out for a shorter one after it. */
export const upTo = (parts: string[], most: number, between = ' '): string => parts.reduce((text, part) => (text && text.length + between.length + part.length > most ? text : !text && part.length > most ? '' : [text, part].filter(Boolean).join(between)), '');

/** "It heats evenly." as a headline has it: "Heats evenly". */
const short = (benefit: string): string => upper(bare(benefit).replace(/^(?:It's|It|You get|You)\s+/, ''));

/** "The Calm gummies", but not "Atlas" or "the Atlas". */
const many = (product: string): boolean => isPlural(product) || /^the .*\b[a-z]+[^\Wsui]s$/.test(product);
const thisIs = (product: string): string => `${many(product) ? 'These are' : 'This is'} ${product}.`;

/** "It heats evenly." with the name in it, for a place where nothing has been said before. */
function named(benefit: string, { product, slots }: Facts): string {
  if (!slots.product.length) return benefit;
  const [, is, rest] = /^It('s)? (.+)$/.exec(benefit) ?? [];
  return rest && !many(product) ? `${upper(product)} ${is ? 'is ' : ''}${rest}` : `${thisIs(product)} ${benefit}`;
}

export interface Beside {
  /** What is said at the start of the ads that get this text. */
  hooks?: readonly string[];
  brand?: string;
  platforms?: readonly string[];
}

/** Every text the facts are enough for, best first. None says what the video has just said, and none claims what platforms reject. */
export function draftsFor(place: PostPlace, facts: Facts, { hooks = [], brand = '', platforms = [] }: Beside = {}): Post[] {
  const { product, slots, benefits, rating, reviews } = facts;
  const known = slots.product.length > 0;
  const allowed = (line: string) => !checkCompliance([{ text: line, where: '' }], platforms).some((f) => f.severity === 'block');
  const fresh = (line: string) => !hooks.some((hook) => Math.max(overlap(line, hook), overlap(hook, line)) > 0.75);
  const quote = facts.quotes.find((q) => countWords(q.text) <= 20)?.text;
  const numbers = rating && reviews && `${rating} out of 5 from ${reviews} reviews.`;
  const price = known && slots.price[0] && `${upper(product)} ${many(product) ? 'are' : 'is'} ${slots.price[0]}.`;
  const terms = present([facts.offer && sentence(facts.offer), facts.guarantee && sentence(facts.guarantee.text)]).filter(allowed);
  const reasons = [...new Set(present([...benefits.slice(0, 3), facts.mechanism]))].filter(allowed);

  const firsts = present([
    quote && `"${sentence(quote)}"`, known && slots.pain[0] && `Tired of ${slots.pain[0]}? ${thisIs(product)}`,
    ...benefits.slice(0, 2).map((b) => named(b, facts)), numbers,
  ]).filter((line) => allowed(line) && fresh(line));
  // A name alone is not a reason to tap.
  const openings = known && [...reasons, ...terms, ...firsts].length ? [...firsts, thisIs(product)] : firsts;
  const phrases = benefits.slice(0, 3).filter(allowed).map(short);
  const headlines = [...terms.map(bare), ...phrases, ...(known ? [upper(product)] : [])].filter(fresh);

  const drafts = openings.map((opening, turn): Post => {
    const more = reasons.filter((r) => overlap(r, opening) < 0.6);
    const proof = present([opening !== numbers && numbers, facts.badges[0] && sentence(facts.badges[0].text)]).filter(allowed);
    const close = [...present([!facts.offer && price]), ...terms];
    const headline = (most: number) => from(headlines, turn).find((h) => h.length <= most && overlap(h, opening) < 1) ?? '';
    switch (place.id) {
      case 'tiktok': return { title: '', text: upTo([opening, ...more, ...close], place.most) };
      case 'youtube': {
        const list = upTo(from(phrases, turn).map((p, i) => (i || known ? lower(p) : p)), place.title! - product.length - 2, ', ');
        return { title: known ? [upper(product), list].filter(Boolean).join(': ') : list, text: upTo([...from(close, turn), ...proof, ...more], place.most) };
      }
      case 'snapchat': return { title: [brand, facts.name].find((t) => t && known && t.length <= place.title!) ?? '', text: headline(place.most) };
      case 'pinterest': return { title: known ? facts.name.slice(0, place.title) : '', text: upTo([...new Set([...from(reasons, turn), ...facts.features.slice(0, 3), ...close])], place.most) };
      default: return { title: place.title ? headline(place.title) : '', text: upTo(present([opening, upTo(more, 200), upTo([...proof, ...close], 200)]), place.most, '\n\n') };
    }
  });
  return drafts.filter((d, i) => d.text && drafts.findIndex((other) => other.text === d.text && other.title === d.title) === i);
}

/** The draft after the one that is there. The best one when it was written some other way. */
export const nextDraft = (drafts: Post[], now?: Post, asShown = (draft: Post): Post => draft): Post | undefined => drafts[(drafts.findIndex((d) => samePost(asShown(d), now)) + 1) % drafts.length];

const samePost = (a: Post, b: Post | undefined): boolean => a.title === (b?.title ?? '') && a.text === (b?.text ?? '');

// ---------------------------------------------------------------------------------------------------------------------
// Which ads get the same text

/** Ads that get one text together. */
export interface Batch {
  scriptId: string;
  /** What they say first. */
  hooks: string[];
  /** The fields of the table they came from. The text keeps them open, and each ad fills in its own row. */
  columns: string[];
  ads: Sequence[];
}

/** What an ad without hooks opens with: said, or read where nobody speaks. */
const firstLine = (beat: Pick<ScriptBeat, 'vo' | 'overlay'> | undefined): string => beat?.vo.trim() || unstarred(beat?.overlay ?? '').trim();

/** One text for all hooks and shapes of a script, because a test of hooks says nothing when the text beside them differs too. */
export function batchesOf({ ad, assets, sequences }: Pick<Project, 'ad' | 'assets' | 'sequences'>, sequenceIds: readonly string[]): Batch[] {
  const batches = new Map<string, Batch>();
  for (const { hookId, scriptId, sequenceId } of ad.variants) {
    const seq = sequences[sequenceId];
    if (!seq || !sequenceIds.includes(sequenceId)) continue;
    const columns = seq.row ? Object.entries(seq.row).flatMap(([name, value]) => (pictureNamed(assets, value) || isColor(value) ? [] : [name])) : fieldsOf(seq, { sequences }).flatMap((f) => (f.kind === 'text' ? [f.name] : []));
    const key = `${scriptId} ${columns.length > 0}`;
    const batch = batches.get(key) ?? { scriptId, hooks: [], columns: [], ads: [] };
    batches.set(key, batch);
    const hook = ad.hooks.find((h) => h.id === hookId)?.verbal ?? firstLine(ad.scripts.find((s) => s.id === scriptId)?.beats[0]);
    if (hook && !batch.hooks.includes(hook)) batch.hooks.push(hook);
    batch.columns.push(...columns.filter((name) => !batch.columns.some((other) => fieldKey(other) === fieldKey(name))));
    batch.ads.push(seq);
  }
  return [...batches.values()];
}

const NAMES = ['product', 'productname', 'producttitle', 'name', 'title', 'model', 'item'];
const PRICES = ['price', 'productprice', 'cost'];
const OFFERS = ['offer', 'discount', 'deal'];
const fieldFor = (keys: string[], columns: readonly string[]): string[] => columns.filter((c) => keys.includes(fieldKey(c))).map((c) => `{${c}}`).slice(0, 1);

/** The facts for ads out of a table. The price, the offer and what customers say belong to one product, so they are left out for a list of several. */
export function factsForTable(facts: Facts, columns: readonly string[]): Facts {
  const [name, price, offer] = [NAMES, PRICES, OFFERS].map((keys) => fieldFor(keys, columns)) as [string[], string[], string[]];
  const one = name[0] ? { product: name[0], name: name[0], rating: null, reviews: null, quotes: [], stats: [], badges: [], offer: '' } : {};
  return { ...facts, ...one, ...(offer[0] ? { offer: offer[0] } : {}), slots: { ...facts.slots, ...(name[0] ? { product: name, price } : price[0] ? { price } : {}) } };
}

/** The price or the name of this one product, written out in a text for all rows, would be wrong in every ad but one. */
export function keepOpen(post: Post, { name, product, slots }: Facts, columns: readonly string[]): Post {
  const swaps = [[slots.price[0], fieldFor(PRICES, columns)[0]], [name, fieldFor(NAMES, columns)[0]], [product, fieldFor(NAMES, columns)[0]]] as const;
  const open = (text: string) => swaps.reduce((done, [value, field]) => (value && field ? done.replace(new RegExp(`(?<![\\p{L}\\p{N}])${value.replace(/[$()*+.?[\\\]^{|}]/g, '\\$&')}(?![\\p{L}\\p{N}]|[.,]\\d)`, 'giu'), () => field) : done), text);
  return { title: open(post.title), text: open(post.text) };
}

/** A text as one ad has it, with its row of the table in it. */
export function filledIn(post: Post, { row }: Pick<Sequence, 'row'>): Post {
  if (!row) return post;
  const values = readRow(row);
  return { title: writeLines(post.title, values).text, text: writeLines(post.text, values).text };
}

/** The ads that have no text yet for any place they run. */
export const withoutPosts = ({ ad, sequences }: Pick<Project, 'ad' | 'sequences'>): string[] =>
  ad.variants.map((v) => v.sequenceId).filter((id) => sequences[id] && !placesFor(ad.platforms).some((p) => sequences[id]!.posts?.[p.id]?.text.trim()));

/** The other ads of the same script that have other texts than this one, and what they would get. */
export function sharedWith({ ad, sequences }: Pick<Project, 'ad' | 'sequences'>, from: Sequence): { sequenceId: string; posts: Record<string, Post> }[] {
  const script = ad.variants.find((v) => v.sequenceId === from.id)?.scriptId;
  const posts = Object.entries(from.posts ?? {}).filter(([, p]) => p.title.trim() || p.text.trim());
  const open = posts.some(([, p]) => writeLines(`${p.title}\n${p.text}`, new Map()).missing.length);
  return ad.variants.flatMap(({ scriptId, sequenceId }) => {
    const seq = sequences[sequenceId];
    if (!seq || seq === from || scriptId !== script) return [];
    // A price that stands in the text as it is would be wrong in the ad for another product, and a field with nothing to fill it would be seen.
    const fits = seq.row ? JSON.stringify(seq.row) === JSON.stringify(from.row) || (!from.row && open) : !from.row && (!open || fieldsOf(seq, { sequences }).some((f) => f.kind === 'text'));
    const own = posts.map(([id, p]) => [id, filledIn(p, seq)] as const);
    return fits && own.some(([id, p]) => !samePost(p, seq.posts?.[id])) ? [{ sequenceId, posts: Object.fromEntries(own) }] : [];
  });
}
