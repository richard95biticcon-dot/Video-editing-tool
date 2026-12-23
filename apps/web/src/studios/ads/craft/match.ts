/** Finds footage in the library for a beat or a hook, from everything known about a file: its name, tags, description, what was asked of the AI, and what is said in it. */
import { bringsVoice, type Asset, type AssetRole, type BeatSource, type Product, type Project, type TranscriptWord, type Transcripts } from '@cutroom/core';
import { getShot, type BeatRole } from '@cutroom/core/marketing';
import { keywords, sameLine } from './wording';

/** Where pictures are looked for. Those of the product are the ones on its list: what somebody took off it keeps its role. */
export type Library = Pick<Project, 'assets'> & { ad: { product: Pick<Product, 'name' | 'imageAssetIds'> } };

/** What a picture has to show. */
export interface Wanted {
  role: BeatRole;
  visual: string;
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
/** People write "close-up", files are called close_up. */
const apart = (text: string): string[] => keywords(text.replace(/[_-]+/g, ' ')).filter((word) => !UNSEEN.has(word));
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
  const found = words.flatMap((w, i) => keywords(w.text).filter((k) => targets.has(k)).map((k) => ({ k, i })));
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
    const short = asset.kind === 'video' && asset.duration < wanted.seconds * 0.7 ? 6 : 0;
    const score = same.length * 9 + kind.length * 6 + (said ? said.hits.length * 6 : 0) + fits + closing + (asset.kind === 'video' ? 3 : 0) - still - short - (passedOver ? 9 : 0);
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

/**
 * One picture for each of these, best matches first over all of them together, so the only close-up goes to the beat that
 * needs it most. A video may be used twice at different moments, a still only where it is the product.
 */
export function fillPictures(wanted: (Wanted & { id: string })[], project: Library, transcripts: Transcripts): Filled[] {
  const open = new Map(wanted.map((w) => [w.id, w]));
  const used = new Map<string, number>();
  const chosen: Filled[] = [];
  const all = wanted.flatMap((w) => matchFootage(w, project, transcripts).filter((match) => !w.card || match.strong).map((match) => ({ w, match })));
  const worth = ({ w, match }: { w: Wanted; match: Match }) => match.score - (used.get(match.asset.id) ?? 0) * (match.asset.kind === 'video' && match.asset.duration > w.seconds * 2 ? 6 : 14);
  while (open.size) {
    const next = all.filter(({ w }) => open.has(w.id)).sort((a, b) => worth(b) - worth(a))[0];
    if (!next || worth(next) < 10) break;
    const { w, match } = next;
    const source = sourceOf(match.asset);
    const times = used.get(match.asset.id) ?? 0;
    used.set(match.asset.id, times + 1);
    open.delete(w.id);
    // The second time, start somewhere else in the same recording.
    const sourceIn = times && !match.sourceIn && match.asset.kind === 'video' ? Math.round(Math.min(times * w.seconds * 1.2, Math.max(0, match.asset.duration - w.seconds)) * 100) / 100 : match.sourceIn;
    if (source === 'product' && !PICTURED.has(w.role) && times > 1) continue;
    chosen.push({ id: w.id, match: { ...match, sourceIn }, source });
  }
  return chosen;
}
