/**
 * Timelines that the app has put together by itself: whether somebody has worked on one since, and what it was made from that is different by now.
 * Building one again keeps it up to date, and must never cost a person their own work without a word.
 */
import { produce } from 'immer';
import { unstarred } from './accents';
import { closingWords, overlayWords } from './ask';
import { cardTexts } from './cards/table';
import { workOn } from './clipWork';
import { ASPECTS, aspectOf } from './defaults';
import { endCardClips, endCardOf, type EndCard } from './endCard';
import { isSamePicture, standingFree } from './fill';
import { voicePart } from './filmed';
import { GIVE, musicRun } from './musicFit';
import { clipEnd } from './timeline';
import { apartFromLayout, captionLayouts, captionsByTheApp, layoutsChanged, layoutsChosen } from './putByHand';
import { reviewCard, reviewOf } from './reviews';
import { isSilent, wordsOfHook } from './silent';
import type { AdHook, AdScript, Asset, Built, BuiltFrom, BuiltPart, Clip, Edition, Layout, Product, Project, ProofPoint, Put, ScriptBeat, Sequence, Track, VariantTag } from './types';
import { clone, digest } from './util';
import { hasVersions, openingEnd, originalShape, sameShape } from './versions';

type Part = keyof Edition;
/** What there is in a plan. The end card is the last of the story there. */
const PLANNED = ['opening', 'body'] as const;
type Planned = (typeof PLANNED)[number];

// ---------------------------------------------------------------------------------------------------------------------
// Somebody's work

/** A timeline in its three parts: the opening until `cut`, the story after it, and what is on the end card. Without a card the story goes on until the end. */
interface Parted {
  seq: Sequence;
  cut: number;
  seam: number;
  card: ReadonlySet<Clip>;
}

const inParts = (seq: Sequence, card: EndCard | null): Parted => ({ seq, cut: openingEnd(seq), seam: card?.seam ?? Infinity, card: new Set(card ? endCardClips(card) : []) });

/** Runs across the end of the opening, or begins after it. */
const reachesInto = (part: Planned, clip: Clip, cut: number): boolean => (part === 'opening' ? clip.start < cut : clipEnd(clip) > cut);

/**
 * When a clip is on in each part it reaches into, as a text to compare. Places count from where the part begins, so that a longer opening changes nothing in
 * the story, and a longer story nothing on the card.
 */
function timesOf(clip: Clip, { cut, seam, card }: Parted): Partial<Record<Part, string>> {
  const [start, end, own] = [clip.start, clipEnd(clip), card.has(clip)];
  return {
    ...(start < cut ? { opening: `${start} ${clip.sourceIn} ${end > cut ? 'on' : clip.duration}` } : {}),
    ...(end > cut && start < seam && !own ? { body: `${start < cut ? 'on' : `${start - cut} ${clip.sourceIn}`} ${end > seam ? 'on' : end - cut}` } : {}),
    ...(end > seam || own ? { card: `${start < seam && !own ? 'on' : `${start - seam} ${clip.sourceIn}`} ${end - seam}` } : {}),
  };
}

const TIMES: ReadonlySet<string> = new Set(['start', 'duration', 'sourceIn']);
const heard = ({ background, loudness, masterVolume, buses, width, height, fps }: Sequence): string => JSON.stringify([background, loudness, masterVolume, buses, width, height, fps]);
/** How tall a track is drawn, or that it is locked, is no work on the video. */
const played = ({ id, kind, role, muted, hidden, volume, pan, duck, bus, captionStyle }: Track): unknown => [
  id, kind, role, muted, hidden, volume, pan, duck, bus, captionStyle && { ...captionStyle, y: 0, size: 0, width: 0 },
];

/** Music that plays into the end card: what it is, apart from where it was cut and how much faster it runs so that it ends with the video. */
function songOn({ clips, role }: Track, { seam }: Parted): string | null {
  const [first, last] = [clips[0], clips.at(-1)];
  if (role !== 'music' || !first || clipEnd(last!) <= seam || musicRun({ clips }, first).length < clips.length || clips.some((c) => Math.abs(c.speed / first.speed - 1) > GIVE)) return null;
  return JSON.stringify([first.start, first.assetId, ...new Set(clips.map((c) => JSON.stringify([{ ...c.audio, fadeIn: 0, fadeOut: 0 }, c.enabled])))]);
}

/** The tracks on which the music is the same and was only cut to another length. */
function cutToLength(a: Parted, b: Parted): Set<string> {
  return new Set(b.seq.tracks.flatMap((track) => {
    const old = a.seq.tracks.find((t) => t.id === track.id);
    if (!old || old === track) return [];
    const [was, is] = [songOn(old, a), songOn(track, b)];
    if (was === null || was !== is || Math.abs(track.clips[0]!.speed / old.clips[0]!.speed - 1) > 2 * GIVE + 1e-6) return [];
    const cuts = ({ clips }: Track) => clips.map((c) => `${c.sourceIn} ${c.speed}`).join();
    return cuts(old) !== cuts(track) ? [track.id] : [];
  }));
}

interface Changed {
  /** The parts in which something is seen or heard that was not there before, or is somewhere else. */
  parts: Set<Part>;
  /** Those of them in which more has changed than where things stand and how large they are. */
  beyond: Set<Part>;
  /** What was put somewhere else, but for what the app has found a place for by itself. */
  put: Record<string, Layout[]>;
}

/** What an edit has changed in a timeline. `scenes` are the small moving graphics that have changed inside. */
function whatChanged(before: Project, project: Project, old: Sequence, seq: Sequence, scenes: ReadonlySet<string>): Changed {
  const cards = [endCardOf(before, old), endCardOf(project, seq)] as const;
  // One that has only just come, or is gone, is a change of the story.
  const both = cards[0] !== null && cards[1] !== null;
  const [was, is] = [inParts(old, both ? cards[0] : null), inParts(seq, both ? cards[1] : null)];
  const changed: Changed = { parts: new Set(), beyond: new Set(), put: {} };
  const note = (part: Part, beyond: boolean) => {
    changed.parts.add(part);
    if (beyond) changed.beyond.add(part);
  };
  const songs = cutToLength(was, is);
  if (songs.size) note('card', true);
  const clipsOf = ({ tracks }: Sequence) => new Map(tracks.flatMap((t) => (songs.has(t.id) ? [] : t.clips.map((clip) => [clip.id, { clip, on: t.id }] as const))));
  const [then, now] = [clipsOf(old), clipsOf(seq)];
  for (const id of new Set([...then.keys(), ...now.keys()])) {
    const [a, b] = [then.get(id), now.get(id)];
    if (!a || !b) {
      for (const part of Object.keys(a ? timesOf(a.clip, was) : timesOf(b!.clip, is)) as Part[]) note(part, true);
      continue;
    }
    const inside = scenes.has(b.clip.sequenceId ?? '');
    if (a.clip === b.clip && was.cut === is.cut && was.seam === is.seam && was.card.has(a.clip) === is.card.has(b.clip) && a.on === b.on && !inside) continue;
    const names = Object.keys({ ...a.clip, ...b.clip }) as (keyof Clip)[];
    const same = names.every((name) => TIMES.has(name) || a.clip[name] === b.clip[name]);
    const layouts = same ? [] : layoutsChanged(a.clip, b.clip);
    const beyond = inside || a.on !== b.on || (!same && apartFromLayout(a.clip) !== apartFromLayout(b.clip));
    const chosen = layouts.length ? layoutsChosen(a.clip, b.clip) : [];
    if (chosen.length) changed.put[id] = chosen;
    const [from, to] = [timesOf(a.clip, was), timesOf(b.clip, is)];
    for (const part of Object.keys({ ...from, ...to }) as Part[]) {
      const moved = from[part] !== to[part];
      if (moved || beyond || layouts.length) note(part, moved || beyond);
    }
  }
  const used = ({ seq: { tracks }, card }: Parted, onlyCard: boolean) => JSON.stringify(tracks.filter((t) => t.clips.length && t.clips.every((c) => card.has(c)) === onlyCard).map(played));
  if (heard(old) !== heard(seq) || used(was, false) !== used(is, false)) note('body', true);
  if (used(was, true) !== used(is, true)) note('card', true);
  for (const track of seq.tracks) {
    const layouts = captionLayouts(old.tracks.find((t) => t.id === track.id) ?? track, track);
    if (!layouts.length) continue;
    const chosen = layouts.filter((layout) => layout !== 'place' || !captionsByTheApp(project, seq, track));
    if (chosen.length) changed.put[track.id] = chosen;
    note('body', false);
  }
  return changed;
}

/** The notes of each part of a timeline. What people have said about it belongs to them. */
const notesIn = ({ tracks, markers }: Sequence, part: Planned): string => {
  const cut = openingEnd({ tracks });
  return JSON.stringify(markers.filter((m) => !m.feedback && m.at < cut === (part === 'opening')).map((m) => (part === 'opening' ? m : { ...m, at: m.at - cut })));
};

/** What is known of where somebody has put things, with what they have put somewhere now. */
function putSince({ put = {}, tracks }: Sequence, more: Record<string, Layout[]>, now: number): Record<string, Put> {
  const there = new Set(tracks.flatMap((t) => [t.id, ...t.clips.map((c) => c.id)]));
  return Object.fromEntries(Object.keys({ ...put, ...more }).filter((id) => there.has(id)).map((id) => {
    if (!more[id]) return [id, put[id]!];
    const { taken: _elsewhere, ...known } = put[id] ?? {};
    return [id, { ...known, ...Object.fromEntries(more[id].map((layout) => [layout, now])) }];
  }));
}

/**
 * After an edit: notes where it was work on something the app had put together, and which versions of a video have something new. What an edit has just
 * put together, those in `copied` too, says so itself. `work` is false for what goes into all timelines at once.
 */
export function markWork(before: Project, after: Project, { now, copied, work }: { now: number; copied: ReadonlySet<string>; work: boolean }): Project {
  const all = Object.values(after.sequences);
  const scenes = new Set(all.flatMap((s) => (s.scene && before.sequences[s.id] && before.sequences[s.id] !== s ? [s.id] : [])));
  const holdsOne = (seq: Sequence) => scenes.size > 0 && seq.tracks.some((t) => t.clips.some((c) => scenes.has(c.sequenceId ?? '')));
  const marks = all.flatMap((seq) => {
    const old = before.sequences[seq.id];
    if (!old || seq.scene || (old === seq && !holdsOne(seq))) return [];
    const [own, watched] = [work && seq.built && old.built === seq.built ? seq.built : null, !copied.has(seq.id) && hasVersions(all, seq)];
    if (!own && !watched) return [];
    const { parts, beyond, put } = whatChanged(before, after, old, seq, scenes);
    const news = watched ? [...parts] : [];
    const noted = PLANNED.filter((part) => old.markers !== seq.markers && notesIn(old, part) !== notesIn(seq, part));
    const worked = own ? [...new Set<Part>([...beyond, ...noted])].filter((part) => !own.worked?.[part]) : [];
    const kinds = own?.clip ? workOn(before, after, seq.id).filter((kind) => !own.clip!.work.includes(kind)) : [];
    const moved = work && Object.keys(put).length > 0 ? put : null;
    return news.length || worked.length || kinds.length || moved ? [{ seq, old, news, worked, kinds, moved }] : [];
  });
  if (!marks.length) return after;
  // One edit can change a video and another shape of it alike. Then that one has the change already.
  const gotToo = (seq: Sequence, part: Part): boolean => {
    if (!seq.built?.took) return false;
    const original = marks.find((m) => m.seq.id === (seq.madeFrom ?? originalShape(after, seq)?.id));
    return Boolean(original?.news.includes(part)) && original!.old.edition?.[part] === seq.built.took[part];
  };
  return produce(after, (draft) => {
    for (const { seq, news, worked, kinds, moved } of marks) {
      const target = draft.sequences[seq.id]!;
      const { built } = target;
      for (const part of news) {
        if (gotToo(seq, part)) built!.took![part] = now;
        target.edition = { ...target.edition, [part]: now };
      }
      if (worked.length) built!.worked = { ...built!.worked, ...Object.fromEntries(worked.map((part) => [part, true as const])) };
      if (moved) target.put = putSince(seq, moved, now);
      built?.clip?.work.push(...kinds);
    }
  });
}

/**
 * Whether somebody's work would be lost when another timeline replaces the body or all of this one, or when it is built from the plan again. Null when
 * nobody knows, because it was built before this was noted or was made by hand. Where somebody has put things is `kept` as a rule, see putByHand.ts.
 */
export function holdsWork(seq: Pick<Sequence, 'built' | 'tracks' | 'put'>, against: 'body' | 'all' | 'plan', places: 'kept' | 'lost' = 'kept'): boolean | null {
  if (!seq.built) return null;
  const { built: { worked, handed }, put = {} } = seq;
  const cut = against === 'body' ? openingEnd(seq) : 0;
  const own = (id: string): boolean => put[id] !== undefined && !put[id].taken;
  const placed = places === 'lost' && seq.tracks.some((t) => own(t.id) || t.clips.some((c) => own(c.id) && reachesInto('body', c, cut)));
  return Boolean(worked?.body || worked?.card || (against !== 'body' && worked?.opening) || (against === 'plan' && handed) || placed);
}

type Holder = Pick<Sequence, 'built' | 'put' | 'width' | 'height'>;

/** What to note on `to` when it is a copy of `source`, or when it has taken over the body of `source` and `kept` its opening. */
export function handedOn(source: Holder, to: Holder, kept = false): Built {
  const { built } = source;
  const own = kept ? to.built : undefined;
  // In the same shape it is known in the copy as well where somebody has put things, so it is not lost when that is built again.
  const placed = source.put !== undefined && !sameShape(source, to);
  const handed = !built || built.handed === true || placed || built.worked?.body || (!kept && built.worked?.opening) || own?.handed === true;
  const card = built?.handed || built?.worked?.card;
  // Whether anybody has worked on an opening that nothing is known about cannot be told, so it counts as work.
  const opening = kept && (!own || own.worked?.opening);
  const from = built?.from && (!kept || own?.from) ? { ...built.from, ...(own?.from ? { opening: own.from.opening } : {}) } : null;
  return clone({ ...(opening ? { worked: { opening: true as const } } : {}), ...(handed ? { handed: true as const } : card ? { handed: 'card' as const } : {}), ...(from ? { from } : {}) });
}

// ---------------------------------------------------------------------------------------------------------------------
// What an ad is made from

export const usable = (asset: Asset | undefined): asset is Asset => Boolean(asset && (asset.status === 'ready' || asset.status === 'processing') && (asset.kind === 'image' || asset.duration > 0));

/** The picture that shows the product where a beat has none of its own: a cut-out when there is one. */
export function packshotOf({ ad, assets }: Pick<Project, 'ad' | 'assets'>): Asset | undefined {
  const pictures = ad.product.imageAssetIds.map((id) => assets[id]).filter(usable);
  return pictures.find((a) => a.hasAlpha || a.role === 'cutout') ?? pictures[0];
}

/**
 * What of it an ad shows. For a photo on a plain ground that is what was cut out of it, if the library has that: the card can have the colour of the brand
 * then, whatever the ground of the photo is. Not for one that somebody chose for a beat.
 */
export function shownPackshot(project: Pick<Project, 'ad' | 'assets'>): Asset | undefined {
  const photo = packshotOf(project);
  return (photo?.tones?.subject && standingFree(project.assets, photo)) || photo;
}

const SHOWS_PRODUCT: ReadonlySet<string> = new Set(['offer', 'cta', 'mechanism', 'demo']);
export const takesPackshot = ({ source, role }: Pick<ScriptBeat, 'source' | 'role'>): boolean => source !== 'text' && (source === 'product' || SHOWS_PRODUCT.has(role));

/** The first beat with a hook in its place. A hook without a shot of its own borrows the one of the script. `silent`: nobody speaks in that script. */
export function withHook(beat: ScriptBeat, hook: AdHook, silent: boolean): ScriptBeat {
  const { assetId, sourceIn, sourceOut = null, sourceNext = null } = hook.assetId ? hook : beat;
  return { ...beat, ...wordsOfHook(hook, silent), visual: hook.visual || beat.visual, assetId, sourceIn, sourceOut, sourceNext, review: null };
}

/** The review that a beat shows on a card. The opening and the closing card have words of their own. */
export const shownReview = ({ review, role }: Pick<ScriptBeat, 'review' | 'role'>, product: Pick<Product, 'proof'>): ProofPoint | undefined =>
  (role === 'hook' || role === 'cta' ? undefined : reviewOf(product, review));

/** The beats of an ad with its hook in front, and the script they are from. Null when one of the two is gone. */
export function plannedFor({ ad }: Pick<Project, 'ad'>, { scriptId, hookId }: Pick<VariantTag, 'scriptId' | 'hookId'>): { script: AdScript; beats: ScriptBeat[] } | null {
  const script = ad.scripts.find((s) => s.id === scriptId);
  const hook = hookId ? ad.hooks.find((h) => h.id === hookId) : null;
  return script && hook !== undefined ? { script, beats: script.beats.map((beat, i) => (hook && !i ? withHook(beat, hook, isSilent(script)) : beat)) } : null;
}

/** What is written in the picture while a beat is shown. */
function writtenIn(beat: ScriptBeat, script: AdScript, { ad: { product }, brand }: Pick<Project, 'ad' | 'brand'>) {
  if (beat.role === 'cta') return closingWords(beat, script, { product, brand });
  const review = shownReview(beat, product);
  if (!review) return overlayWords(beat, product);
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
    const { colors, headingFont, headingWeight, bodyFont, logoAssetId } = brand;
    return { words: sign(signed.map((b) => b.words)), voices: sign(signed.map((b) => b.voices)), pictures: sign(signed.map((b) => b.pictures)), brand: sign([colors, headingFont, ...(headingWeight ? [headingWeight] : []), bodyFont, beats.some((b) => b.role === 'cta') ? logoAssetId : null]) };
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
    const packshot = !usable(own) && what === 'pictures' && takesPackshot(beat) ? packshotOf(project) : undefined;
    const asset = usable(own) ? own : packshot;
    if (!asset) return !lane.some((c) => c.assetId && c.beat === beat.role);
    const { start, end } = what === 'voices' ? voicePart(beat, asset) : { start: beat.sourceIn - 0.5, end: beat.sourceIn + 0.5 };
    const shows = ({ assetId }: Clip): boolean => assetId === asset.id || Boolean(packshot && assets[assetId ?? ''] && isSamePicture(assets, assets[assetId!]!, packshot));
    return clips.some((c) => shows(c) && (asset.kind === 'image' || (c.sourceIn >= start - 0.05 && c.sourceIn < end)));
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
  const isNew = (part: Planned, what: 'words' | 'voices' | 'pictures') => from[part][what] !== now[part][what] && !(planned && holdsAlready(project, seq, planned.script, beatsOf[part]!, what));
  const [opening, body] = [isNew('opening', 'words'), isNew('body', 'words')];
  const changed: Record<Change, boolean> = {
    hook: opening && Boolean(variant.hookId), script: body || (opening && !variant.hookId),
    voices: derived?.way !== 'translate' && PLANNED.some((part) => isNew(part, 'voices')), pictures: PLANNED.some((part) => isNew(part, 'pictures')),
    brand: PLANNED.some((part) => from[part].brand !== now[part].brand), music: from.music !== now.music, captions: from.captions !== now.captions,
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
