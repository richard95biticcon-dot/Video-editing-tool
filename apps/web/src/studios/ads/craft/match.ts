/** Finds footage in the library for a beat or a hook, from everything known about a file: its name, tags, description, what was asked of the AI, and what is said in it. */
import { bringsVoice, samePicture, type Asset, type AssetRole, type BeatSource, type Product, type Project, type TranscriptWord, type Transcripts } from '@cutroom/core';
import { getShot, type BeatRole } from '@cutroom/core/marketing';
import { keywords, sameLine } from './wording';

/** Where pictures are looked for. Those of the product are the ones on its list: what somebody took off it keeps its role. */
export type Library = Pick<Project, 'assets'> & { ad: { product: Pick<Product, 'name' | 'imageAssetIds'> } };

/** What a picture has to show. */
export interface Wanted {
  role: BeatRole;
  visual: string;
  /** What is said meanwhile, or read where nobody speaks. */
  vo: string;
  shotId: string | null;
  seconds: number;
  /** The script has words on a plain card here. Only a picture its description speaks of takes their place. */
  card?: boolean;
}

export interface Match {
  asset: Asset;
  /** Seconds into the file where to start. */
  sourceIn: number;
  score: number;
  /** More than its role speaks for it: it looks like this kind of shot, or shows two of the things that are asked for. */
  strong: boolean;
  /** The words are said in it. */
  said: boolean;
  /** Why it was suggested, to show under the picture. */
  reason: string;
}

/** Kinds of footage that fill a role without knowing anything else about it. */
const FITTING: Partial<Record<AssetRole, BeatRole[]>> = {
  product: ['offer', 'cta', 'turn', 'mechanism'], cutout: ['offer', 'cta', 'turn'], 'talking-head': ['hook', 'story', 'problem', 'agitate', 'objection', 'turn'], testimonial: ['proof', 'story', 'hook'],
  broll: ['demo', 'problem', 'benefit', 'agitate', 'hook'], 'screen-recording': ['demo', 'mechanism', 'proof', 'comparison'],
};
/** What the shots of the library look like in the names people give their files. */
export const SHOT_WORDS: Record<string, string> = {
  'product-hero': 'product packshot hero studio', 'macro-texture': 'macro closeup close texture detail', 'packaging-spin': 'packaging spin box turntable', 'flat-lay': 'flatlay flat lay top overhead', 'object-drop': 'drop fall', 'mechanism-xray': 'xray cutaway inside animation',
  'hands-on-demo': 'demo hands using use how', pov: 'pov', 'lifestyle-in-use': 'lifestyle using home', 'pour-and-mix': 'pour mix', 'ingredient-drop': 'ingredient', 'try-on': 'try on wear outfit fitting', asmr: 'asmr sound', unboxing: 'unboxing unbox box open parcel',
  'problem-scenario': 'problem mess before stuck dirty broken', 'before-state': 'before', 'after-state': 'after result', 'split-screen': 'comparison versus vs side both split', 'graveyard-shelf': 'old drawer shelf unused', 'stress-test': 'test drop stress torture', 'timer-test': 'timer time', 'time-lapse': 'timelapse lapse',
  'talking-head': 'talking head interview speaking camera', 'car-talk': 'car', 'mirror-selfie': 'mirror selfie', 'walk-and-talk': 'walk walking', reaction: 'reaction react', 'street-interview': 'street interview', 'customer-testimonial': 'customer testimonial review', 'expert-at-work': 'expert professional work',
  'two-character-skit': 'skit scene', 'screen-recording': 'screen recording app cursor', 'review-scroll': 'review reviews scroll screenshot', 'comment-reply': 'comment comments', 'receipt-closeup': 'receipt price', 'results-graph': 'graph chart results', 'archive-photo': 'archive old photo childhood', 'founder-workspace': 'founder workshop office garage',
  'factory-line': 'factory production machine', 'order-packing': 'packing pack orders warehouse shipping', 'place-wide': 'wide establishing outside place',
};

/** Words that stand in every description and are seen in no picture. */
const UNSEEN: ReadonlySet<string> = new Set(['next', 'same', 'real', 'really', 'thing', 'something', 'someone', 'somebody', 'nobody', 'way', 'into', 'because']);
/** What is wrapped up is a gift, whatever a line or a file calls it. */
const GIFT = /^(?:present|wrapped|wrapping|ribbon|giftbox|giftwrap\w*)$/;
/** People write "close-up", files are called close_up. */
const apart = (text: string): string[] => [...new Set(keywords(text.replace(/[_-]+/g, ' ')).filter((word) => !UNSEEN.has(word)).map((word) => (GIFT.test(word) ? 'gift' : word)))];
const read = new WeakMap<Asset, readonly string[]>();
/** The words that are known about a file, taken apart once for as long as nothing about it changes. */
function wordsOf(asset: Asset): readonly string[] {
  // What the AI was asked for begins with what is seen. Light, lens and rules follow, and would make it fit everything.
  const wish = bringsVoice(asset) ? '' : (asset.ai?.prompt ?? '');
  // The description of a file that was just made is the whole wish once more. Somebody who looked at it writes another one.
  const about = wish.startsWith((asset.description ?? '').replace(/…$/, '')) ? '' : asset.description;
  const known = read.get(asset) ?? apart([asset.name.replace(/\.[^.]+$/, ''), ...asset.tags, about, wish.split(/[.\n]/)[0]].join(' '));
  read.set(asset, known);
  return known;
}

/** Somebody made up says a line in it, and not this one. */
const saysAnother = (asset: Asset, vo: string, assets: Project['assets']): boolean => bringsVoice(asset) && !asset.ai?.sourceAssetIds?.some((id) => sameLine(assets[id]?.ai?.prompt ?? '') === sameLine(vo));

/** The product has not turned up yet in these, so it is not seen in them either. */
const BEFORE: ReadonlySet<BeatRole> = new Set(['problem', 'agitate']);
/** Shots that a plain picture of the product already is. */
const PACKSHOTS: ReadonlySet<string> = new Set(['product-hero', 'offer-end-card']);
/** Here the product stands on the brand colour, so a picture without a background goes first. */
const CLOSING: ReadonlySet<BeatRole> = new Set(['offer', 'cta']);
/** Cards at the end of a script that show the product together with what stood behind it. */
export const backdropsAtTheEnd = ({ ad, assets }: Pick<Project, 'ad' | 'assets'>): { scriptId: string; beatId: string }[] => ad.scripts.flatMap(({ id: scriptId, beats }) => beats.flatMap(({ id: beatId, role, assetId }) => {
  const asset = assets[assetId ?? ''];
  return CLOSING.has(role) && asset?.kind === 'image' && !asset.hasAlpha && (asset.role === 'product' || ad.product.imageAssetIds.includes(asset.id)) ? [{ scriptId, beatId }] : [];
}));

/** Where in a recording the words of a beat are said best, as the start of the sentence around it. */
function heard(words: TranscriptWord[], wanted: string[], seconds: number): { at: number; hits: string[] } | null {
  const targets = new Set(wanted);
  const found = words.flatMap((w, i) => apart(w.text).filter((k) => targets.has(k)).map((k) => ({ k, i })));
  let best: { at: number; hits: string[] } | null = null;
  for (const { i } of found) {
    const from = words[i]!.start;
    const hits = [...new Set(found.filter((f) => f.i >= i && words[f.i]!.start < from + seconds).map((f) => f.k))];
    if (hits.length <= (best?.hits.length ?? 0)) continue;
    let start = i;
    while (start > 0 && i - start < 12 && !/[.!?]["”]?$/.test(words[start - 1]!.text) && words[start]!.start - words[start - 1]!.end < 0.7) start--;
    best = { at: Math.max(0, words[start]!.start - 0.1), hits };
  }
  return best;
}

export function matchFootage(wanted: Wanted, { assets, ad: { product } }: Library, transcripts: Transcripts): Match[] {
  const shot = getShot(wanted.shotId ?? '');
  const asked = apart(wanted.card ? wanted.visual : `${wanted.visual} ${wanted.vo}`);
  const shotWords = wanted.shotId === 'text-card' ? [] : apart(`${SHOT_WORDS[wanted.shotId ?? ''] ?? ''} ${shot?.name ?? ''}`);
  const pictures = product.imageAssetIds.filter((id) => assets[id]);
  const called = apart(product.name);
  const named = (words: readonly string[]) => called.length > 0 && called.every((k) => words.includes(k));
  const without = BEFORE.has(wanted.role) && !named(asked);
  return Object.values(assets).flatMap((asset): Match[] => {
    if ((asset.kind !== 'video' && asset.kind !== 'image') || asset.status === 'error' || asset.role === 'export' || asset.role === 'reference' || asset.role === 'logo' || saysAnother(asset, wanted.vo, assets)) return [];
    const listed = pictures.includes(asset.id);
    const ofProduct = asset.kind === 'image' && (listed || asset.role === 'product' || asset.role === 'cutout');
    // Somebody took it off the list, or cut it out of something else.
    const passedOver = ofProduct && !listed && pictures.length > 0;
    const role = !ofProduct ? asset.role : asset.hasAlpha ? 'cutout' : 'product';
    // A picture of the product shows it, whatever its file is called.
    const known = new Set([...wordsOf(asset), ...(wanted.card && ofProduct && !passedOver ? apart(product.name) : [])]);
    const same = asked.filter((k) => known.has(k));
    const kind = shotWords.filter((k) => known.has(k));
    const speech = asset.hasTranscript ? heard(transcripts[asset.id]?.words ?? [], asked, wanted.seconds) : null;
    const said = speech && speech.hits.length >= 2 ? speech : null;
    if (without && !said && (named([...known]) || asset.ai?.sourceAssetIds?.some((id) => pictures.includes(id)))) return [];
    const place = passedOver || !role ? -1 : (FITTING[role] ?? []).indexOf(wanted.role);
    const fits = Math.max(place >= 0 ? 12 - place * 2 : 0, ofProduct && !passedOver && PACKSHOTS.has(wanted.shotId ?? '') ? 12 : 0);
    // After the cut-out comes the main picture.
    const closing = fits && ofProduct && CLOSING.has(wanted.role) ? (role === 'cutout' ? 4 : 0) + (asset.id === pictures[0] ? 1 : 0) : 0;
    // A still in a video ad is fine for the product, and weak everywhere else.
    const still = asset.kind === 'image' && !ofProduct ? 4 : 0;
    // One word is enough to tell one photo of it from the others, such as the one with the gift box. What it is called is no such word.
    const told = ofProduct && same.some((k) => !called.includes(k)) ? 1 : 0;
    const short = asset.kind === 'video' && asset.duration < wanted.seconds * 0.7 ? 6 : 0;
    const score = same.length * 9 + kind.length * 6 + (said ? said.hits.length * 6 : 0) + fits + closing + told + (asset.kind === 'video' ? 3 : 0) - still - short - (passedOver ? 9 : 0);
    if (score < 10) return [];
    const reason = same.length ? `Shows: ${same.slice(0, 3).join(', ')}` : said ? `Says: ${said.hits.slice(0, 3).join(', ')}` : kind.length ? `Looks like: ${shot?.name.toLowerCase() ?? kind[0]}` : { product: ofProduct ? 'Your product' : 'Your product, filmed', cutout: 'Your product, cut out', 'talking-head': 'Someone talking to camera', testimonial: 'A customer talking', broll: 'B-roll', 'screen-recording': 'Screen recording' }[role as string] ?? 'From your library';
    return [{ asset, sourceIn: said ? Math.round(Math.min(said.at, Math.max(0, asset.duration - wanted.seconds)) * 100) / 100 : 0, score, strong: kind.length > 0 || same.length > 1, said: !!said, reason }];
  }).sort((a, b) => b.score - a.score);
}

const PICTURED: ReadonlySet<BeatRole> = new Set(['offer', 'cta', 'turn', 'mechanism']);

export interface Filled {
  id: string;
  match: Match;
  source: BeatSource;
}

/** What a card says about a picture from the library. */
export function sourceOf({ ai, kind, rights, role }: Pick<Asset, 'ai' | 'kind' | 'rights' | 'role'>): BeatSource {
  if (kind === 'image' && (role === 'product' || role === 'cutout')) return 'product';
  if (ai) return ai.capability === 'avatar' ? 'avatar' : kind === 'image' ? 'ai-image' : 'ai-video';
  return /^(?:pexels|pixabay)\b/i.test(rights?.source ?? '') ? 'stock' : 'footage';
}

/** The pictures of the product, in the order of its list. */
export const picturesOf =({ assets, ad: { product } }: Library): Asset[] => product.imageAssetIds.flatMap((id) => (assets[id]?.kind === 'image' && assets[id].status !== 'error' ? [assets[id]] : []));

/** There are pictures of the product, and nothing that moves. */
export const onlyStills = (library: Library): boolean =>
  picturesOf(library).length > 0 && !Object.values(library.assets).some((a) => a.kind === 'video' && a.status !== 'error' && a.role !== 'export' && a.role !== 'reference');

/** What there is to choose from for one place: what fits it, then the other pictures of the product, because no shop should have to look for those. */
export function choicesFor(wanted: Wanted, library: Library, transcripts: Transcripts): Match[] {
  const found = matchFootage(wanted, library, transcripts);
  const known = new Set(found.map((m) => m.asset.id));
  return [...found, ...picturesOf(library).filter((asset) => !known.has(asset.id)).map((asset): Match => ({ asset, sourceIn: 0, score: 0, strong: false, said: false, reason: 'Your product' }))];
}

/** A place in an ad, with what is seen right before and after it. */
export interface Place extends Wanted {
  id: string;
  /** The picture it has. */
  assetId?: string | null;
  /** It has none and wants none, because one is on its way or it is a card with words. */
  settled?: boolean;
  beside?: readonly string[];
}

/** Twice in a row, the same photo looks like a mistake. */
const IN_A_ROW = 30;
/** The product itself, shown again and again, is better than something else out of the same shop. Only twice in a row is worse. */
const OTHERS_TOO = 40;
const SEVERAL = /(?:^|\P{L})(?:both|two|three|four|five|six|trio|duo|range|collection|bundle|scents|flavou?rs|colou?rs|sizes)(?!\p{L})/iu;
const RANGE = new RegExp(`${SEVERAL.source}|(?:^|\\P{L})(?:all|family|group|set)(?!\\p{L})`, 'iu');
/** "all three scents.jpg" shows the whole range. An upright ad shows only the middle of it, and that may be another product. */
const showsOthers = ({ name }: Asset, { ad: { product } }: Library, { vo }: Wanted): boolean => RANGE.test(name) && !RANGE.test(product.name) && !SEVERAL.test(vo);

/**
 * One picture for each place that has none, best matches first over all of them together, so the only close-up goes to the beat that needs it most. A
 * video may be used twice at different moments, a still only where it is the product. Where there are photos and no film, whatever is left gets
 * one of the photos, each as seldom as can be.
 */
export function fillPictures(places: readonly Place[], project: Library, transcripts: Transcripts): Filled[] {
  const open = new Map(places.flatMap((p) => (p.assetId || p.settled ? [] : [[p.id, p] as const])));
  const shown = new Map(places.flatMap((p) => (p.assetId ? [[p.id, p.assetId] as const] : [])));
  const chosen: Filled[] = [];
  // The page of a shop and the folder of its owner often hold the same photo, once small and once large.
  const alike = (id: string, other: string | undefined) => id === other || (!!project.assets[id] && !!project.assets[other ?? ''] && samePicture(project.assets[id], project.assets[other!]!));
  const timesOf = (id: string) => [...shown.values()].filter((other) => alike(id, other)).length;
  const worth = (w: Place, { score, asset }: Match) => {
    const { id, kind, duration, hasAlpha } = asset;
    const again = timesOf(id) * (kind === 'video' && duration > w.seconds * 2 ? 6 : 14);
    return score - again - (kind === 'image' && w.beside?.some((other) => alike(id, shown.get(other))) ? IN_A_ROW : 0) - (hasAlpha && !score ? 1 : 0) - (kind === 'image' && showsOthers(asset, project, w) ? OTHERS_TOO : 0);
  };
  const give = (w: Place, match: Match) => {
    const { asset } = match;
    const times = timesOf(asset.id);
    shown.set(w.id, asset.id);
    // The second time, start somewhere else in the same recording.
    const sourceIn = times && !match.sourceIn && asset.kind === 'video' ? Math.round(Math.min(times * w.seconds * 1.2, Math.max(0, asset.duration - w.seconds)) * 100) / 100 : match.sourceIn;
    chosen.push({ id: w.id, match: { ...match, sourceIn }, source: sourceOf(asset) });
  };
  const best = (all: readonly { w: Place; match: Match }[]) => all.reduce<{ w: Place; match: Match; worth: number } | null>((so, { w, match }) => {
    const now = worth(w, match);
    return so && now <= so.worth ? so : { w, match, worth: now };
  }, null);

  const stills = onlyStills(project);
  const all = [...open.values()].flatMap((w) => matchFootage(w, project, transcripts).filter((match) => !w.card || match.strong).map((match) => ({ w, match })));
  for (;;) {
    const next = best(all.filter(({ w }) => open.has(w.id)));
    if (!next || next.worth < 10) break;
    const { w, match } = next;
    open.delete(w.id);
    if (stills || sourceOf(match.asset) !== 'product' || PICTURED.has(w.role) || timesOf(match.asset.id) < 2) give(w, match);
  }
  if (stills) for (const w of places) if (open.has(w.id) && !w.card && !BEFORE.has(w.role)) give(w, best(choicesFor(w, project, transcripts).map((match) => ({ w, match })))!.match);
  return chosen;
}
