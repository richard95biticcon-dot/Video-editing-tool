/** Finds footage in the library for a beat or a hook, from everything known about a file: its name, tags, description, what was asked of the AI, and what is said in it. */
import type { Asset, AssetRole, BeatSource, Project, TranscriptWord, Transcripts } from '@cutroom/core';
import { getShot, type BeatRole } from '@cutroom/core/marketing';
import { keywords } from './wording';

/** What a picture has to show. */
export interface Wanted {
  role: BeatRole;
  visual: string;
  vo: string;
  shotId: string | null;
  seconds: number;
}

export interface Match {
  asset: Asset;
  /** Seconds into the file where to start. */
  sourceIn: number;
  score: number;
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

const text = (asset: Asset): string => [asset.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '), ...asset.tags, asset.description, asset.ai?.prompt ?? ''].join(' ');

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

export function matchFootage(wanted: Wanted, project: Pick<Project, 'assets'>, transcripts: Transcripts, avoid: ReadonlySet<string> = new Set()): Match[] {
  const shot = getShot(wanted.shotId ?? '');
  const asked = keywords(`${wanted.visual} ${wanted.vo}`);
  const shotWords = keywords(`${SHOT_WORDS[wanted.shotId ?? ''] ?? ''} ${shot?.name ?? ''}`);
  return Object.values(project.assets).flatMap((asset): Match[] => {
    if ((asset.kind !== 'video' && asset.kind !== 'image') || asset.status === 'error' || asset.role === 'export' || asset.role === 'reference' || asset.role === 'logo') return [];
    const known = new Set(keywords(text(asset)));
    const same = asked.filter((k) => known.has(k));
    const kind = shotWords.filter((k) => known.has(k));
    const speech = asset.hasTranscript ? heard(transcripts[asset.id]?.words ?? [], asked, wanted.seconds) : null;
    const said = speech && speech.hits.length >= 2 ? speech : null;
    const fits = asset.role ? (FITTING[asset.role] ?? []).indexOf(wanted.role) : -1;
    // A still in a video ad is fine for the product, and weak everywhere else.
    const still = asset.kind === 'image' && asset.role !== 'product' && asset.role !== 'cutout' ? 4 : 0;
    const short = asset.kind === 'video' && asset.duration < wanted.seconds * 0.7 ? 6 : 0;
    const score = same.length * 9 + kind.length * 6 + (said ? said.hits.length * 6 : 0) + (fits >= 0 ? 12 - fits * 2 : 0) + (asset.kind === 'video' ? 3 : 0) - still - short - (avoid.has(asset.id) ? 9 : 0);
    if (score < 10) return [];
    const reason = same.length ? `Shows: ${same.slice(0, 3).join(', ')}` : said ? `Says: ${said.hits.slice(0, 3).join(', ')}` : kind.length ? `Looks like: ${shot?.name.toLowerCase() ?? kind[0]}` : { product: 'Your product', cutout: 'Your product, cut out', 'talking-head': 'Someone talking to camera', testimonial: 'A customer talking', broll: 'B-roll', 'screen-recording': 'Screen recording' }[asset.role as string] ?? 'From your library';
    return [{ asset, sourceIn: said ? Math.round(Math.min(said.at, Math.max(0, asset.duration - wanted.seconds)) * 100) / 100 : 0, score, reason }];
  }).sort((a, b) => b.score - a.score);
}

const PICTURED: ReadonlySet<BeatRole> = new Set(['offer', 'cta', 'turn', 'mechanism']);

export interface Filled {
  id: string;
  match: Match;
  source: BeatSource;
}

/**
 * One picture for each of these, best matches first over all of them together, so the only close-up goes to the beat that
 * needs it most. A video may be used twice at different moments, a still only where it is the product.
 */
/** What a card says about a picture from the library. */
export function sourceOf({ ai, kind, rights, role }: Pick<Asset, 'ai' | 'kind' | 'rights' | 'role'>): BeatSource {
  if (role === 'product' || role === 'cutout') return 'product';
  if (ai) return ai.capability === 'avatar' ? 'avatar' : kind === 'image' ? 'ai-image' : 'ai-video';
  return /^(?:pexels|pixabay)\b/i.test(rights?.source ?? '') ? 'stock' : 'footage';
}

export function fillPictures(wanted: (Wanted & { id: string })[], project: Pick<Project, 'assets'>, transcripts: Transcripts): Filled[] {
  const open = new Map(wanted.map((w) => [w.id, w]));
  const used = new Map<string, number>();
  const chosen: Filled[] = [];
  const all = wanted.flatMap((w) => matchFootage(w, project, transcripts).map((match) => ({ w, match })));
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
