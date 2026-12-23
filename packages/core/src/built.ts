/**
 * Timelines that the app has put together by itself: whether somebody has worked on one since, and what it was made from that is different by now.
 * Building one again keeps it up to date, and must never cost a person their own work without a word.
 */
import { produceWithPatches, type Patch } from 'immer';
import { unstarred } from './accents';
import { closingWords } from './ask';
import { cardTexts } from './cards/table';
import { workOn } from './clipWork';
import { ASPECTS, aspectOf } from './defaults';
import { voicePart } from './filmed';
import { reviewCard, reviewOf } from './reviews';
import { clipEnd } from './timeline';
import type { AdHook, AdScript, Asset, Built, BuiltFrom, BuiltPart, Clip, Product, Project, ProofPoint, ScriptBeat, Sequence, VariantTag } from './types';
import { clone, digest } from './util';
import { openingEnd, sameShape } from './versions';

const PARTS = ['opening', 'body'] as const;
type Part = (typeof PARTS)[number];

// ---------------------------------------------------------------------------------------------------------------------
// Somebody's work

/** Without what only copies that are filled from a table get. */
const asShown = ({ column: _, ...clip }: Clip): Omit<Clip, 'column'> => (clip.text?.pattern === undefined ? clip : { ...clip, text: { ...clip.text, pattern: undefined } });

/** What is seen and heard of one part. Places in the body count from where the opening ends, so that a longer opening changes nothing after it. */
function contentOf({ tracks: all, ...seq }: Sequence, part: Part): string {
  const cut = openingEnd({ tracks: all });
  const shown = all.map((t) => ({ ...t, clips: t.clips.map(asShown) }));
  if (part === 'opening') {
    const told = ({ duration, ...clip }: Omit<Clip, 'column'>) => (clip.start + duration > cut ? clip : { ...clip, duration });
    return JSON.stringify([shown.map((t) => t.clips.filter((c) => c.start < cut).map(told)), seq.markers.filter((m) => m.at < cut && !m.feedback)]);
  }
  const told = ({ start, duration, sourceIn, ...clip }: Omit<Clip, 'column'>) => ({ ...clip, ...(start < cut ? {} : { start: start - cut, sourceIn }), end: start + duration - cut });
  const { width, height, fps, background, loudness, masterVolume, buses, markers } = seq;
  // How tall a track is drawn, or that it is locked, is no work on the video.
  const tracks = shown.map(({ id, kind, role, muted, hidden, volume, pan, duck, bus, captionStyle, clips }) => [id, kind, role, muted, hidden, volume, pan, duck, bus, captionStyle, clips.filter((c) => clipEnd(c) > cut).map(told)]);
  return JSON.stringify([tracks, width, height, fps, background, loudness, masterVolume, buses, markers.filter((m) => m.at >= cut && !m.feedback).map((m) => ({ ...m, at: m.at - cut }))]);
}

/** After an edit: notes where it was work on something the app had put together. What an edit has just put together says so itself. */
export function markWork(before: Project, after: Project): readonly [project: Project, patches: Patch[], inverse: Patch[]] {
  const marks = Object.values(after.sequences).flatMap((seq) => {
    const { built } = seq;
    const old = before.sequences[seq.id];
    if (!built || !old || old === seq || old.built !== built) return [];
    const parts = PARTS.filter((part) => !built.worked?.[part] && contentOf(old, part) !== contentOf(seq, part));
    const work = built.clip ? workOn(before, after, seq.id).filter((kind) => !built.clip!.work.includes(kind)) : [];
    return parts.length || work.length ? [{ id: seq.id, parts, work }] : [];
  });
  if (!marks.length) return [after, [], []];
  return produceWithPatches(after, (draft) => {
    for (const { id, parts, work } of marks) {
      const built = draft.sequences[id]!.built!;
      if (parts.length) built.worked = { ...built.worked, ...Object.fromEntries(parts.map((part) => [part, true as const])) };
      built.clip?.work.push(...work);
    }
  });
}

/**
 * Whether somebody's work would be lost when another timeline replaces the body or all of this one, or when it is built from the plan again. Null when
 * nobody knows, because it was built before this was noted or was made by hand.
 */
export function holdsWork({ built }: Pick<Sequence, 'built'>, against: 'body' | 'all' | 'plan'): boolean | null {
  if (!built) return null;
  const { worked, handed } = built;
  return Boolean(worked?.body || (against !== 'body' && worked?.opening) || (against === 'plan' && handed));
}

/** What to note on a copy of `source`, or on `own` when it has taken over the body of `source` and kept its opening. */
export function handedOn({ built: source }: Pick<Sequence, 'built'>, own?: Pick<Sequence, 'built'>): Built {
  const handed = !source || source.handed || (own ? source.worked?.body : source.worked) || own?.built?.handed;
  // Whether anybody has worked on an opening that nothing is known about cannot be told, so it counts as work.
  const opening = own && (!own.built || own.built.worked?.opening);
  const from = source?.from && (!own || own.built?.from) ? { ...source.from, ...(own ? { opening: own.built!.from!.opening } : {}) } : null;
  return clone({ ...(opening ? { worked: { opening: true as const } } : {}), ...(handed ? { handed: true as const } : {}), ...(from ? { from } : {}) });
}

// ---------------------------------------------------------------------------------------------------------------------
// What an ad is made from

export const usable = (asset: Asset | undefined): asset is Asset => Boolean(asset && (asset.status === 'ready' || asset.status === 'processing') && (asset.kind === 'image' || asset.duration > 0));

/** The picture that shows the product where a beat has none of its own: a cut-out when there is one. */
export function packshotOf({ ad, assets }: Pick<Project, 'ad' | 'assets'>): Asset | undefined {
  const pictures = ad.product.imageAssetIds.map((id) => assets[id]).filter(usable);
  return pictures.find((a) => a.hasAlpha || a.role === 'cutout') ?? pictures[0];
}

const SHOWS_PRODUCT: ReadonlySet<string> = new Set(['offer', 'cta', 'mechanism', 'demo']);
export const takesPackshot = ({ source, role }: Pick<ScriptBeat, 'source' | 'role'>): boolean => source !== 'text' && (source === 'product' || SHOWS_PRODUCT.has(role));

/** The first beat with a hook in its place. A hook without a shot of its own borrows the one of the script. */
export function withHook(beat: ScriptBeat, hook: AdHook): ScriptBeat {
  const { assetId, sourceIn, sourceOut = null, sourceNext = null } = hook.assetId ? hook : beat;
  return { ...beat, vo: hook.verbal, overlay: hook.onScreen, visual: hook.visual || beat.visual, assetId, sourceIn, sourceOut, sourceNext, voAssetId: hook.voAssetId, voPart: hook.voPart ?? null, review: null };
}

/** The review that a beat shows on a card. The opening and the closing card have words of their own. */
export const shownReview = ({ review, role }: Pick<ScriptBeat, 'review' | 'role'>, product: Pick<Product, 'proof'>): ProofPoint | undefined =>
  (role === 'hook' || role === 'cta' ? undefined : reviewOf(product, review));

/** The beats of an ad with its hook in front, and the script they are from. Null when one of the two is gone. */
export function plannedFor({ ad }: Pick<Project, 'ad'>, { scriptId, hookId }: Pick<VariantTag, 'scriptId' | 'hookId'>): { script: AdScript; beats: ScriptBeat[] } | null {
  const script = ad.scripts.find((s) => s.id === scriptId);
  const hook = hookId ? ad.hooks.find((h) => h.id === hookId) : null;
  return script && hook !== undefined ? { script, beats: script.beats.map((beat, i) => (hook && !i ? withHook(beat, hook) : beat)) } : null;
}

/** What is written in the picture while a beat is shown. */
function writtenIn(beat: ScriptBeat, script: AdScript, { ad: { product }, brand }: Pick<Project, 'ad' | 'brand'>) {
  if (beat.role === 'cta') return closingWords(beat, script, { product, brand });
  const review = shownReview(beat, product);
  if (!review) return beat.overlay.trim();
  const { text, name, about } = reviewCard(review, beat.overlay);
  return { text, name, about };
}

/** The order in which fields were filled in says nothing. */
const inOrder = (_: string, value: unknown): unknown =>
  value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value;
const sign = (value: unknown): string => digest(JSON.stringify(value, inOrder));

/** What an ad of this script and hook would be made from now, or null when one of them is gone. Only what can be seen or heard in it counts. */
export function ingredients(project: Project, variant: Pick<VariantTag, 'scriptId' | 'hookId'>, { captions, music }: { captions: boolean; music: boolean }): BuiltFrom | null {
  const { ad, assets, brand } = project;
  const planned = plannedFor(project, variant);
  if (!planned) return null;
  const { script, beats: all } = planned;
  const packshot = packshotOf(project);
  const partOf = (beats: readonly ScriptBeat[]): BuiltPart => {
    const signed = beats.map((beat) => {
      const voice = assets[beat.voAssetId ?? ''];
      const spoken = usable(voice) && voice.kind !== 'image';
      const own = usable(assets[beat.assetId ?? '']);
      const stand = packshot && takesPackshot(beat) ? packshot.id : beat.source === 'text' ? '' : null;
      return {
        words: [beat.role, writtenIn(beat, script, project), spoken ? null : [beat.vo.trim(), beat.seconds, ad.voice.speed], own || stand !== null ? null : beat.visual],
        voices: spoken ? [voice.id, beat.voPart] : null,
        pictures: own ? [beat.assetId, beat.sourceIn, beat.sourceOut, beat.sourceNext] : stand,
      };
    });
    const { colors, headingFont, bodyFont, logoAssetId } = brand;
    return { words: sign(signed.map((b) => b.words)), voices: sign(signed.map((b) => b.voices)), pictures: sign(signed.map((b) => b.pictures)), brand: sign([colors, headingFont, bodyFont, beats.some((b) => b.role === 'cta') ? logoAssetId : null]) };
  };
  return {
    opening: partOf(all.slice(0, 1)), body: partOf(all.slice(1)),
    music: music ? (ad.musicAssetId ?? '') : null, captions: captions ? sign([ad.captionPreset, ad.captionStyle]) : null,
  };
}

export type Change = 'hook' | 'script' | 'voices' | 'pictures' | 'brand' | 'music' | 'captions';

/** What an ad was made from when that is not the plan. What is new reaches it from there: a translation is translated again, a copy of one and an ad from a table are updated. */
export function derivedFrom({ sequences }: Pick<Project, 'sequences'>, { language, row, madeFrom }: Pick<Sequence, 'language' | 'row' | 'madeFrom'>): { original: Sequence | undefined; way: 'translate' | 'update' } | null {
  if (language === undefined && !row) return null;
  const original = sequences[madeFrom ?? ''];
  return { original, way: language !== undefined && original?.language !== language ? 'translate' : 'update' };
}

/** Whether a timeline has what these beats write, play or show already, because somebody has changed both. What cannot be found there, such as a line that nobody has spoken yet, counts as new. */
function holdsAlready(project: Project, { tracks }: Pick<Sequence, 'tracks'>, script: AdScript, beats: readonly ScriptBeat[], what: 'words' | 'voices' | 'pictures'): boolean {
  const { assets } = project;
  const clips = tracks.flatMap((t) => t.clips);
  const lane = tracks.filter((t) => t.role === (what === 'voices' ? 'voice' : 'main')).flatMap((t) => t.clips);
  if (what === 'words') {
    const plain = (text: string) => unstarred(text).replace(/\s+/g, ' ').trim().toLowerCase();
    const written = new Set(clips.flatMap((c) => [c.text?.text ?? '', ...(c.card ? cardTexts(c.card) : [])]).map(plain));
    return beats.every((beat) => {
      const said = writtenIn(beat, script, project);
      const [silent, unseen] = [!usable(assets[beat.voAssetId ?? '']) && beat.vo.trim(), !usable(assets[beat.assetId ?? '']) && beat.visual.trim()];
      return !silent && !unseen && (typeof said === 'string' ? [said] : Object.values(said)).every((text) => !text || written.has(plain(text)));
    });
  }
  return beats.every((beat) => {
    const own = assets[(what === 'voices' ? beat.voAssetId : beat.assetId) ?? ''];
    const asset = usable(own) ? own : what === 'pictures' && takesPackshot(beat) ? packshotOf(project) : undefined;
    if (!asset) return !lane.some((c) => c.assetId && c.beat === beat.role);
    const { start, end } = what === 'voices' ? voicePart(beat, asset) : { start: beat.sourceIn - 0.5, end: beat.sourceIn + 0.5 };
    return clips.some((c) => c.assetId === asset.id && (asset.kind === 'image' || (c.sourceIn >= start - 0.05 && c.sourceIn < end)));
  });
}

/**
 * What is different by now from what an ad was built from, and is not in it yet. One that was made from another ad is compared with that as it is now, and a
 * translation has voices of its own. Nothing as well when nobody knows what it was built from.
 */
export function changesIn(project: Project, seq: Pick<Sequence, 'built' | 'variant' | 'language' | 'row' | 'madeFrom' | 'tracks'>): Change[] {
  const { built, variant } = seq;
  const from = built?.from;
  if (!from || !variant) return [];
  const derived = derivedFrom(project, seq);
  const now = derived ? derived.original?.built?.from : ingredients(project, variant, { captions: from.captions !== null, music: from.music !== null });
  if (!now) return [];
  const planned = derived ? null : plannedFor(project, variant);
  const beatsOf = { opening: planned?.beats.slice(0, 1), body: planned?.beats.slice(1) };
  const isNew = (part: Part, what: 'words' | 'voices' | 'pictures') => from[part][what] !== now[part][what] && !(planned && holdsAlready(project, seq, planned.script, beatsOf[part]!, what));
  const [opening, body] = [isNew('opening', 'words'), isNew('body', 'words')];
  const changed: Record<Change, boolean> = {
    hook: opening && Boolean(variant.hookId), script: body || (opening && !variant.hookId),
    voices: derived?.way !== 'translate' && PARTS.some((part) => isNew(part, 'voices')), pictures: PARTS.some((part) => isNew(part, 'pictures')),
    brand: PARTS.some((part) => from[part].brand !== now[part].brand), music: from.music !== now.music, captions: from.captions !== now.captions,
  };
  return (Object.keys(changed) as Change[]).filter((what) => changed[what]);
}

/** Why an ad cannot be built from the plan again, or null when it can. */
export function whyNotBuilt({ ad, sequences }: Pick<Project, 'ad' | 'sequences'>, seq: Sequence): string | null {
  const { variant, row, width, height } = seq;
  const derived = derivedFrom({ sequences }, seq);
  if (derived) {
    const what = derived.way === 'translate' ? 'It is a translation' : row ? 'It was filled from a table' : 'It is a copy of a translation';
    return `${what}${!derived.original ? ', and its original is gone.' : derived.way === 'translate' ? '. Translate the original again instead.' : '. Update it from its original instead.'}`;
  }
  if (!variant || !ad.scripts.some((s) => s.id === variant.scriptId)) return 'The script it was built from is gone.';
  if (variant.hookId && !ad.hooks.some((h) => h.id === variant.hookId)) return 'The hook it was built with is gone.';
  return sameShape(ASPECTS[aspectOf(width, height)]!, { width, height }) ? null : 'It has a shape that ads are not built in.';
}

/** Whether an ad account has numbers for this one. Then it stays the film that people saw. */
export const hasResults = ({ ad }: Pick<Project, 'ad'>, sequenceId: string): boolean => Boolean(ad.results?.rows.some((row) => row.sequenceId === sequenceId));
