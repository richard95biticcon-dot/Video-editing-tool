/**
 * Timelines that the app has put together by itself: whether somebody has worked on one since, and what it was made from that is different by now.
 * Building one again keeps it up to date, and must never cost a person their own work without a word.
 */
import { produceWithPatches, type Patch } from 'immer';
import { closingWords } from './ask';
import { workOn } from './clipWork';
import { ASPECTS, aspectOf } from './defaults';
import { clipEnd } from './timeline';
import type { AdHook, Asset, Built, BuiltFrom, BuiltPart, Clip, Project, ScriptBeat, Sequence, VariantTag } from './types';
import { clone, digest } from './util';
import { openingEnd, sameShape } from './versions';

const PARTS = ['opening', 'body'] as const;
type Part = (typeof PARTS)[number];

// ---------------------------------------------------------------------------------------------------------------------
// Somebody's work

/** What is seen and heard of one part. Places in the body count from where the opening ends, so that a longer opening changes nothing after it. */
function contentOf(seq: Sequence, part: Part): string {
  const cut = openingEnd(seq);
  if (part === 'opening') {
    const told = ({ duration, ...clip }: Clip) => (clip.start + duration > cut ? clip : { ...clip, duration });
    return JSON.stringify([seq.tracks.map((t) => t.clips.filter((c) => c.start < cut).map(told)), seq.markers.filter((m) => m.at < cut && !m.feedback)]);
  }
  const told = ({ start, duration, sourceIn, ...clip }: Clip) => ({ ...clip, ...(start < cut ? {} : { start: start - cut, sourceIn }), end: start + duration - cut });
  const { width, height, fps, background, loudness, masterVolume, buses, markers } = seq;
  // How tall a track is drawn, or that it is locked, is no work on the video.
  const tracks = seq.tracks.map(({ id, kind, role, muted, hidden, volume, pan, duck, bus, captionStyle, clips }) => [id, kind, role, muted, hidden, volume, pan, duck, bus, captionStyle, clips.filter((c) => clipEnd(c) > cut).map(told)]);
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
  return { ...beat, vo: hook.verbal, overlay: hook.onScreen, visual: hook.visual || beat.visual, assetId, sourceIn, sourceOut, sourceNext, voAssetId: hook.voAssetId, voPart: hook.voPart ?? null };
}

/** The order in which fields were filled in says nothing. */
const inOrder = (_: string, value: unknown): unknown =>
  value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value;
const sign = (value: unknown): string => digest(JSON.stringify(value, inOrder));

/** What an ad of this script and hook would be made from now, or null when one of them is gone. Only what can be seen or heard in it counts. */
export function ingredients(project: Project, { scriptId, hookId }: Pick<VariantTag, 'scriptId' | 'hookId'>, { captions, music }: { captions: boolean; music: boolean }): BuiltFrom | null {
  const { ad, assets, brand } = project;
  const script = ad.scripts.find((s) => s.id === scriptId);
  const hook = hookId ? ad.hooks.find((h) => h.id === hookId) : null;
  if (!script || hook === undefined) return null;
  const packshot = packshotOf(project);
  const partOf = (beats: readonly ScriptBeat[]): BuiltPart => {
    const all = beats.map((beat) => {
      const voice = assets[beat.voAssetId ?? ''];
      const spoken = usable(voice) && voice.kind !== 'image';
      const own = usable(assets[beat.assetId ?? '']);
      const stand = packshot && takesPackshot(beat) ? packshot.id : beat.source === 'text' ? '' : null;
      return {
        words: [beat.role, beat.role === 'cta' ? closingWords(beat, script, { product: ad.product, brand }) : beat.overlay.trim(), spoken ? null : [beat.vo.trim(), beat.seconds, ad.voice.speed], own || stand !== null ? null : beat.visual],
        voices: spoken ? [voice.id, beat.voPart] : null,
        pictures: own ? [beat.assetId, beat.sourceIn, beat.sourceOut, beat.sourceNext] : stand,
      };
    });
    const { colors, headingFont, bodyFont, logoAssetId } = brand;
    return { words: sign(all.map((b) => b.words)), voices: sign(all.map((b) => b.voices)), pictures: sign(all.map((b) => b.pictures)), brand: sign([colors, headingFont, bodyFont, beats.some((b) => b.role === 'cta') ? logoAssetId : null]) };
  };
  const [first, ...rest] = script.beats;
  return {
    opening: partOf(first ? [hook ? withHook(first, hook) : first] : []), body: partOf(rest),
    music: music ? (ad.musicAssetId ?? '') : null, captions: captions ? sign([ad.captionPreset, ad.captionStyle]) : null,
  };
}

export type Change = 'hook' | 'script' | 'voices' | 'pictures' | 'brand' | 'music' | 'captions';

/** What is different by now from what an ad was built from. Nothing as well when nobody knows what that was. */
export function changesIn(project: Project, { built, variant }: Pick<Sequence, 'built' | 'variant'>): Change[] {
  const from = built?.from;
  const now = from && variant ? ingredients(project, variant, { captions: from.captions !== null, music: from.music !== null }) : null;
  if (!from || !now) return [];
  const differs = (what: keyof BuiltPart) => PARTS.some((part) => from[part][what] !== now[part][what]);
  const changed: Record<Change, boolean> = {
    hook: from.opening.words !== now.opening.words && Boolean(variant!.hookId),
    script: from.body.words !== now.body.words || (from.opening.words !== now.opening.words && !variant!.hookId),
    voices: differs('voices'), pictures: differs('pictures'), brand: differs('brand'), music: from.music !== now.music, captions: from.captions !== now.captions,
  };
  return (Object.keys(changed) as Change[]).filter((what) => changed[what]);
}

/** Why an ad cannot be built from the plan again, or null when it can. */
export function whyNotBuilt({ ad }: Pick<Project, 'ad'>, { variant, language, row, width, height }: Sequence): string | null {
  if (language !== undefined) return 'It is a translation. Translate the original again instead.';
  if (row) return 'It was filled from a table. Update it from its original instead.';
  if (!variant || !ad.scripts.some((s) => s.id === variant.scriptId)) return 'The script it was built from is gone.';
  if (variant.hookId && !ad.hooks.some((h) => h.id === variant.hookId)) return 'The hook it was built with is gone.';
  return sameShape(ASPECTS[aspectOf(width, height)]!, { width, height }) ? null : 'It has a shape that ads are not built in.';
}

/** Whether an ad account has numbers for this one. Then it stays the film that people saw. */
export const hasResults = ({ ad }: Pick<Project, 'ad'>, sequenceId: string): boolean => Boolean(ad.results?.rows.some((row) => row.sequenceId === sequenceId));
