/** What the library shows: which files, in which order, in which folder, and where each one is used. */
import { LABEL_COLORS, byFilming, cardPictures, isMadeByAi, type Asset, type AssetKind, type AssetRole, type Bin, type Clip, type LabelColor, type MediaFilter, type Project, type SavedSearch } from '@cutroom/core';
import { inRuns } from '../../../lib/batches';
import { matches } from '../match';

export const KINDS: Record<AssetKind, string> = { video: 'Video', image: 'Picture', audio: 'Sound', lut: 'Colour table', font: 'Font', document: 'Document' };
export const ROLES: Record<AssetRole, string> = {
  'talking-head': 'Talking to camera', broll: 'B-roll', product: 'Product', testimonial: 'Testimonial', 'screen-recording': 'Screen recording', voiceover: 'Voiceover',
  music: 'Music', sfx: 'Sound effect', logo: 'Logo', cutout: 'Cutout', reference: 'Reference', export: 'Export',
};

export const LABELS: Record<LabelColor, string> = { red: 'Red', orange: 'Orange', yellow: 'Yellow', green: 'Green', teal: 'Teal', blue: 'Blue', pink: 'Pink' };

export interface Filters {
  kind: AssetKind | null;
  role: AssetRole | null;
  label: LabelColor | null;
  use: 'used' | 'unused' | null;
  ai: boolean;
  favorite: boolean;
  /** Failed, missing, or no longer allowed to be used. */
  trouble: boolean;
}
export const NO_FILTERS: Filters = { kind: null, role: null, label: null, use: null, ai: false, favorite: false, trouble: false };
export const filtered = (f: Filters): boolean => Object.values(f).some(Boolean);

/** The filters that are on, in words, and what each one belongs to. */
export function filterNames(f: Filters): [keyof Filters, string][] {
  const names: [keyof Filters, string | null | false][] = [
    ['kind', f.kind && KINDS[f.kind]], ['role', f.role && ROLES[f.role]], ['label', f.label && LABELS[f.label]], ['use', f.use && (f.use === 'used' ? 'Used' : 'Not used yet')],
    ['favorite', f.favorite && 'Favourites'], ['ai', f.ai && 'Made with AI'], ['trouble', f.trouble && 'Needs attention'],
  ];
  return names.filter((entry): entry is [keyof Filters, string] => Boolean(entry[1]));
}

export type SortKey = 'newest' | 'oldest' | 'filmed' | 'name' | 'length' | 'size' | 'kind' | 'label';
export const SORTS: Record<SortKey, string> = { newest: 'Newest first', oldest: 'Oldest first', filmed: 'When it was filmed', name: 'Name', length: 'Longest first', size: 'Largest first', kind: 'Kind', label: 'Colour' };

export const byName = (a: { name: string }, b: { name: string }): number => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
const KIND_ORDER = Object.keys(KINDS);
/** Files without a colour come last. */
const labelOrder = ({ label }: Asset): number => (label ? LABEL_COLORS.indexOf(label) : LABEL_COLORS.length);
const ORDER: Record<Exclude<SortKey, 'newest' | 'oldest'>, (a: Asset, b: Asset) => number> = {
  filmed: (a, b) => byFilming(a, b) || byName(a, b),
  name: byName,
  length: (a, b) => b.duration - a.duration || byName(a, b),
  size: (a, b) => b.sizeBytes - a.sizeBytes || byName(a, b),
  kind: (a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || byName(a, b),
  label: (a, b) => labelOrder(a) - labelOrder(b) || byName(a, b),
};

/** The longest pause in milliseconds between two files that came in together. */
const TOGETHER = 20_000;
/** Many files that are added at once are ready in any order, so among themselves they go by name. What was made one after the other keeps its place. */
const byArrival = (files: Asset[], way: 1 | -1): Asset[] =>
  inRuns(files.sort((a, b) => way * (a.createdAt - b.createdAt)), (a, b) => !isMadeByAi(a) && !isMadeByAi(b) && Math.abs(a.createdAt - b.createdAt) <= TOGETHER).flatMap((run) => run.sort(byName));
const inOrder = (files: Asset[], sort: SortKey): Asset[] => (sort === 'newest' ? byArrival(files, -1) : sort === 'oldest' ? byArrival(files, 1) : files.sort(ORDER[sort]));

type Bins = Record<string, Bin>;

/** From the top folder down to this one. Stops at a loop, which only a damaged project can have. */
export function binPath(bins: Bins, binId: string | null): Bin[] {
  const path: Bin[] = [];
  for (let bin = binId ? bins[binId] : undefined; bin && !path.includes(bin); bin = bin.parentId ? bins[bin.parentId] : undefined) path.unshift(bin);
  return path;
}

/** Folders whose parent is gone would otherwise be impossible to reach. */
export const childBins = (bins: Bins, parentId: string | null): Bin[] => Object.values(bins).filter((b) => (b.parentId && bins[b.parentId] ? b.parentId : null) === parentId).sort(byName);

/** This folder and everything below it. */
export function binsInside(bins: Bins, binId: string): Set<string> {
  const inside = new Set([binId]);
  for (const id of inside) for (const bin of Object.values(bins)) if (bin.parentId === id) inside.add(bin.id);
  return inside;
}

const homeOf = (bins: Bins, asset: Asset): string | null => (asset.binId && bins[asset.binId] ? asset.binId : null);

/** By name, unless the library is in the order of filming: then a folder goes onto the timeline in that order too. */
export const filesInside = (project: Project, binIds: readonly string[], sort?: SortKey): string[] => {
  const inside = new Set(binIds.flatMap((id) => [...binsInside(project.bins, id)]));
  return Object.values(project.assets).filter((a) => a.binId && inside.has(a.binId)).sort(sort === 'filmed' ? ORDER.filmed : byName).map((a) => a.id);
};

/** Whether media may still be used. Rights end at the end of the given day. */
export function rightsState(asset: Asset, now = Date.now()): 'over' | 'soon' | null {
  if (!asset.rights?.expires) return null;
  const end = new Date(`${asset.rights.expires}T23:59:59`).getTime();
  return end < now ? 'over' : end - now < 14 * 86_400_000 ? 'soon' : null;
}

export const inTrouble = (asset: Asset): boolean => asset.status === 'error' || asset.status === 'offline' || rightsState(asset) === 'over';

export interface Look {
  binId: string | null;
  query: string;
  filters: Filters;
  sort: SortKey;
}

/** Searching and filtering look through this folder and all folders below it; otherwise only what lies directly here is shown. */
export function listLibrary({ assets, bins }: Pick<Project, 'assets' | 'bins'>, used: ReadonlySet<string>, { binId, query, filters, sort }: Look): { bins: Bin[]; assets: Asset[]; deep: boolean } {
  const deep = Boolean(query.trim()) || filtered(filters);
  const inside = deep && binId ? binsInside(bins, binId) : null;
  const files = Object.values(assets).filter((a) => {
    if (!deep) return homeOf(bins, a) === binId;
    if (inside && !(a.binId && inside.has(a.binId))) return false;
    if (filters.kind && a.kind !== filters.kind) return false;
    if (filters.role && a.role !== filters.role) return false;
    if (filters.label && a.label !== filters.label) return false;
    if (filters.use && used.has(a.id) !== (filters.use === 'used')) return false;
    if ((filters.ai && !isMadeByAi(a)) || (filters.favorite && !a.favorite) || (filters.trouble && !inTrouble(a))) return false;
    return matches(query.trim(), a.name, a.tags.join(' '), a.description, a.role && ROLES[a.role], a.ai?.prompt, a.subclips?.map((part) => part.name).join(' '));
  });
  const folders = !deep ? childBins(bins, binId) : filtered(filters) ? [] : Object.values(bins).filter((b) => b.id !== binId && (!inside || inside.has(b.id)) && matches(query.trim(), b.name)).sort(byName);
  return { bins: folders, assets: inOrder(files, sort), deep };
}

// ---------------------------------------------------------------------------------------------------------------------
// Searches with a name

type Question = Pick<Look, 'query' | 'filters'> & { binId: string | null };

/** What a saved search asks for, as the panel shows it. A folder that is gone no longer narrows it. */
export const questionOf = ({ query, filter, binId }: SavedSearch, bins: Bins): Question => ({ query, filters: { ...NO_FILTERS, ...filter }, binId: binId && bins[binId] ? binId : null });

/** Only the filters that are on. */
export const askedFor = (filters: Filters): MediaFilter => Object.fromEntries(Object.entries(filters).filter(([, value]) => value)) as MediaFilter;

export const sameQuestion = (a: Question, b: Question): boolean => a.query.trim() === b.query.trim() && a.binId === b.binId && (Object.keys(NO_FILTERS) as (keyof Filters)[]).every((key) => a.filters[key] === b.filters[key]);

/** A name to begin with: Bottle, b-roll, not used yet. */
export function searchName(query: string, filters: Filters): string {
  const name = [...(query.trim() ? [query.trim()] : []), ...filterNames(filters).map(([, name]) => `${name[0]!.toLowerCase()}${name.slice(1)}`)].join(', ');
  return `${name[0]!.toUpperCase()}${name.slice(1)}`.slice(0, 120);
}

/** Saved searches stand beside the folders at the top. While searching, those with a fitting name do. */
export function listSearches({ searches = {} }: Pick<Project, 'searches'>, { binId, query, filters }: Pick<Look, 'binId' | 'query' | 'filters'>, open: string | null): SavedSearch[] {
  if (filtered(filters) || binId) return [];
  return Object.values(searches).filter((s) => s.id !== open && matches(query.trim(), s.name)).sort(byName);
}

// ---------------------------------------------------------------------------------------------------------------------
// Where media is used

export interface Use {
  /** "Sequence 1", "Brand kit". */
  where: string;
  what: string;
  /** For uses on a timeline: takes a person there. */
  place?: { sequenceId: string; clipId: string; frame: number };
  /** The clip itself stays: a graphic that only loses the picture on it. */
  stays?: boolean;
}

const onGraphic = ({ card }: Clip): string[] => (card ? cardPictures(card) : []);

/** Everything that would lose something if these files were deleted. */
export function usesOf(project: Project, ids: ReadonlySet<string>): Use[] {
  const has = (id: string | null | undefined): boolean => Boolean(id && ids.has(id));
  const uses: Use[] = [];
  for (const seq of Object.values(project.sequences)) {
    for (const track of seq.tracks) for (const clip of track.clips) {
      const stays = onGraphic(clip).some(has);
      if (stays || has(clip.assetId)) uses.push({ where: seq.name, what: clip.name, place: { sequenceId: seq.id, clipId: clip.id, frame: clip.start }, ...(stays ? { stays } : {}) });
      else if (clip.takes?.some((take) => has(take.assetId))) uses.push({ where: `"${seq.name}"`, what: `Another take of "${clip.name}"` });
    }
  }
  const { brand, ad, clip } = project;
  if (has(brand.logoAssetId)) uses.push({ where: 'Brand kit', what: 'Logo' });
  if (has(brand.show?.artAssetId)) uses.push({ where: 'Brand kit', what: 'Cover of the podcast' });
  if (ad.product.imageAssetIds.some(has)) uses.push({ where: 'Ads', what: 'Product picture' });
  if (has(ad.musicAssetId)) uses.push({ where: 'Ads', what: 'Music' });
  for (const hook of ad.hooks) if (has(hook.assetId) || has(hook.voAssetId)) uses.push({ where: 'Ads', what: 'Hook' });
  for (const script of ad.scripts) if (script.beats.some((b) => has(b.assetId) || has(b.voAssetId))) uses.push({ where: 'Ads', what: 'Script' });
  if (has(clip.sourceAssetId) || clip.candidates.some((c) => has(c.assetId))) uses.push({ where: 'Clips', what: 'Source video' });
  if (has(clip.recipe.backdropAssetId)) uses.push({ where: 'Clips', what: 'Background' });
  if (has(clip.recipe.musicAssetId)) uses.push({ where: 'Clips', what: 'Music' });
  return uses;
}

/** Ids of media on any timeline, as one text that only changes when the set does. */
export function usedKey(project: Project): string {
  const used = new Set<string>();
  for (const seq of Object.values(project.sequences)) for (const track of seq.tracks) for (const clip of track.clips) for (const id of [clip.assetId, ...onGraphic(clip), ...(clip.takes ?? []).map((take) => take.assetId)]) if (id) used.add(id);
  return [...used].sort().join(' ');
}

/** The uses on timelines counted per sequence, the rest named: "4 clips in Sequence 1", "Logo in Brand kit". */
export function summariseUses(uses: readonly Use[]): string[] {
  const [clips, graphics] = [new Map<string, number>(), new Map<string, number>()];
  const others = new Set<string>();
  for (const use of uses) {
    const counts = use.stays ? graphics : clips;
    if (use.place) counts.set(use.where, (counts.get(use.where) ?? 0) + 1);
    else others.add(`${use.what} in ${use.where}`);
  }
  return [
    ...[...clips].map(([where, n]) => `${n} ${n === 1 ? 'clip' : 'clips'} in "${where}"`),
    ...[...graphics].map(([where, n]) => `The picture on ${n} ${n === 1 ? 'graphic' : 'graphics'} in "${where}"`), ...others,
  ];
}
