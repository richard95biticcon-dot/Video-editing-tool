/** What the menus, buttons and keys of the library do. Ids can be files and folders mixed. */
import { exactFps, findClip, type AnalysisKind, type Asset, type AssetRole, type Episode, type Feed, type ImportResult, type LabelColor, type MediaRights, type SavedSearch } from '@cutroom/core';
import { create } from 'zustand';
import { ensureTranscripts, measure, removeBackground } from '../../../ai/actions';
import { makeAndWait } from '../../../ai/generate';
import { api, ApiFailure } from '../../../lib/api';
import { plural } from '../../../lib/format';
import { showError, toast } from '../../../state/app';
import { getProject, getSequence, importAssets, mergeAsset, run, runTogether, select, undo, useProjectStore } from '../../../state/project';
import { currentFrame, seek } from '../../../state/transport';
import { importFiles, pickFiles, whenUsable } from '../../../state/uploads';
import { openGenerate, openLeft, showInLibrary } from '../../../state/view';
import { addToTimeline, targets } from '../../actions';
import { linkOf } from './links';
import { askedFor, filesInside, searchName, usesOf, type Use } from './listing';
import { setMedia, useMedia } from './store';

/** For work that goes on by itself: a failure is told, never lost. */
const attempt = (work: Promise<unknown>): void => void work.catch((error) => showError(error));

const filesOf = (ids: readonly string[]): Asset[] => ids.flatMap((id) => getProject().assets[id] ?? []);
const foldersOf = (ids: readonly string[]): string[] => ids.filter((id) => getProject().bins[id]);
const searchesOf = (ids: readonly string[]): string[] => ids.filter((id) => getProject().searches?.[id]);
/** The files among these, with everything that lies inside the folders among them. */
export const allFiles = (ids: readonly string[]): string[] => [...new Set([...filesOf(ids).map((a) => a.id), ...filesInside(getProject(), foldersOf(ids))])];

/** Opens a window for tidying up. It is about the files that are picked, when there are several, else about all of these. */
export function tidyUp(type: 'doubles' | 'roles', all: readonly string[] = Object.keys(getProject().assets)): void {
  const picked = allFiles(useMedia.getState().picked);
  setMedia({ dialog: { type, ids: picked.length > 1 ? picked : [...all] } });
}

/** The open folder, or the top one when it has been deleted since. */
export function currentFolder(): string | null {
  const { binId } = useMedia.getState();
  return binId && getProject().bins[binId] ? binId : null;
}

export const canPlace = (asset: Asset): boolean => asset.kind !== 'lut' && asset.kind !== 'font' && asset.status !== 'error' && asset.status !== 'offline';

/** Adds files to the timeline. A colour table goes onto the selected clips instead. */
export function add(ids: readonly string[], mode: 'place' | 'insert' | 'overwrite' | 'append' = 'place'): void {
  const files = filesOf(allFiles(ids));
  const footage = files.filter(canPlace);
  const lut = files.find((a) => a.kind === 'lut');
  if (footage.length) addToTimeline(footage.map((a) => a.id), mode);
  else if (lut) {
    const clipIds = targets().filter((id) => findClip(getSequence(), id)?.clip.kind !== 'audio');
    if (clipIds.length) run('set_color', { clipIds, lut: lut.id });
    else toast('Select a clip first.', { detail: `"${lut.name}" is a colour table: it changes the look of clips.` });
  } else if (files[0]?.kind === 'font') toast(`"${files[0].name}" is a font.`, { detail: 'It cannot go on the timeline by itself.' });
  else if (files.length) toast(files.length === 1 ? `"${files[0]!.name}" cannot be used yet.` : 'None of these files can be used.', { detail: files[0]!.error ?? 'Try importing again.' });
  else toast('This folder is empty.');
}

/** One clip per shot, for footage whose scene changes are known. */
export function addShots(asset: Asset): void {
  const cuts = [0, ...(asset.scenes ?? []).filter((t) => t > 0.1 && t < asset.duration - 0.1), asset.duration];
  const made: string[] = [];
  runTogether(`Add ${cuts.length - 1} shots`, (o) => {
    let at = currentFrame() / exactFps(getSequence().fps);
    let track = {};
    for (let i = 1; i < cuts.length; i++) {
      const { output } = run('add_clip', { assetId: asset.id, at, from: cuts[i - 1]!, to: cuts[i]!, name: `${asset.name}, shot ${i}`, ...track }, o);
      made.push(output.clipId);
      at = output.end;
      // The rest follow the first, wherever there was room for it.
      track = { trackId: output.trackId };
    }
  });
  if (made.length) select(made);
}

/** Puts the first of these into the selected clips, keeping their timing, effects and position. */
export function replaceSelected(assetId: string): void {
  const clipIds = useProjectStore.getState().selection;
  const asset = getProject().assets[assetId];
  if (!asset || !clipIds.length) return;
  const sound = asset.kind === 'audio';
  const fitting = clipIds.filter((id) => (findClip(getSequence(), id)!.track.kind === 'audio') === sound);
  if (fitting.length) run('replace_media', { clipIds: fitting, assetId });
  else toast(sound ? 'Select a sound clip to replace its sound.' : 'Select a picture clip to replace what it shows.');
}

export function moveTo(ids: readonly string[], binId: string | null): void {
  const { assets, bins } = getProject();
  const files = ids.filter((id) => assets[id] && (assets[id].binId ?? null) !== binId);
  const folders = ids.filter((id) => bins[id] && id !== binId && bins[id].parentId !== binId);
  if (!files.length && !folders.length) return;
  runTogether(`Move to "${binId ? bins[binId]!.name : 'All media'}"`, (o) => {
    if (files.length) run('set_asset', { assetIds: files, binId }, o);
    for (const id of folders) run('set_bin', { binId: id, parentId: binId }, o);
  });
}

/** Makes a folder and lets the person type its name straight away. With ids, they go inside. */
export function newFolder(parentId: string | null, ids: readonly string[] = []): void {
  let made = '';
  runTogether('New folder', (o) => {
    made = run('create_bin', { name: 'New folder', parentId }, o).output.binId;
    const files = filesOf(ids).map((a) => a.id);
    if (files.length) run('set_asset', { assetIds: files, binId: made }, o);
    for (const id of foldersOf(ids)) run('set_bin', { binId: id, parentId: made }, o);
  });
  if (made) setMedia({ renaming: made, picked: [made], lead: made, anchor: made });
}

export function rename(id: string, name: string): void {
  const text = name.trim();
  const { assets, bins, searches } = getProject();
  if (!text || text === (assets[id] ?? bins[id] ?? searches?.[id])?.name) return;
  if (bins[id]) run('set_bin', { binId: id, name: text.slice(0, 120) });
  else if (searches?.[id]) run('save_search', { searchId: id, name: text.slice(0, 120) });
  else if (assets[id]) run('set_asset', { assetIds: [id], name: text.slice(0, 300) });
}

export const setRole = (ids: readonly string[], role: AssetRole | null): void => void run('set_asset', { assetIds: allFiles(ids), role });

export const setLabel = (ids: readonly string[], label: LabelColor | null): void => void run('set_asset', { assetIds: allFiles(ids), label });

/** Gives the search that is open in the panel a name of its own, or keeps what was changed about it. */
export function keepSearch(open?: SavedSearch): void {
  const { query, filters } = useMedia.getState();
  const question = { query, filter: askedFor(filters), binId: currentFolder() };
  const kept = run('save_search', open ? { searchId: open.id, ...question } : { name: searchName(query, filters), ...question });
  if (kept) setMedia({ search: kept.output.searchId, ...(open ? {} : { renaming: kept.output.searchId }) });
}

export function toggleFavorite(ids: readonly string[]): void {
  const files = filesOf(ids);
  if (files.length) run('set_asset', { assetIds: files.map((a) => a.id), favorite: !files.every((a) => a.favorite) });
}

/** Deletes what nothing depends on at once. Anything else is asked about first, in a window that says where it is used. */
export function remove(ids: readonly string[]): void {
  const files = allFiles(ids);
  if (!files.length && !foldersOf(ids).length && !searchesOf(ids).length) return;
  if (usesOf(getProject(), new Set(files)).length || (foldersOf(ids).length && files.length)) setMedia({ dialog: { type: 'delete', ids: [...ids] } });
  else removeNow(ids, true);
}

export function removeNow(ids: readonly string[], withContents: boolean): void {
  const folders = foldersOf(ids);
  const files = withContents ? allFiles(ids) : filesOf(ids).map((a) => a.id);
  const { bins } = getProject();
  // Folders inside a deleted folder go too, or they would turn up one level higher.
  const doomed = withContents ? Object.keys(bins).filter((id) => { for (let b: string | null = id; b; b = bins[b]?.parentId ?? null) if (folders.includes(b)) return true; return false; }) : folders;
  const searches = searchesOf(ids);
  const what = [files.length && plural(files.length, 'file'), folders.length && plural(folders.length, 'folder'), searches.length && plural(searches.length, 'search', 'searches')].filter(Boolean).join(' and ');
  const done = runTogether(`Delete ${what}`, (o) => {
    if (files.length) run('remove_assets', { assetIds: files, removeClips: true }, o);
    for (const binId of doomed) run('remove_bin', { binId }, o);
    for (const searchId of searches) run('remove_search', { searchId }, o);
  });
  if (!done) return;
  setMedia((s) => ({ picked: s.picked.filter((id) => !ids.includes(id)), lead: null, anchor: null, dialog: null, ...(s.source && files.includes(s.source) ? { source: null, large: false } : {}) }));
  toast(`${what[0]!.toUpperCase()}${what.slice(1)} deleted.`, { action: { label: 'Undo', run: undo } });
}

/** Opens the sequence a file is used on, at the clip that uses it. */
export function goToUse({ place }: Use): void {
  if (!place) return;
  if (getProject().activeSequenceId !== place.sequenceId) run('activate_sequence', { sequenceId: place.sequenceId });
  select([place.clipId]);
  seek(place.frame);
  setMedia({ dialog: null });
}

// ---------------------------------------------------------------------------------------------------------------------
// Files that did not make it

export const retry = (ids: readonly string[]): void => attempt(Promise.all(ids.map(async (id) => mergeAsset((await api.retryAsset(getProject().id, id)).asset))));

/** Lets the person pick another file and puts it everywhere the lost one was used. */
export function relink(asset: Asset): void {
  attempt((async () => {
    const [picked] = await pickFiles({ multiple: false });
    if (!picked) return;
    const [fresh] = await importFiles([picked], { binId: asset.binId, ...(asset.role ? { role: asset.role } : {}) });
    if (!fresh) return;
    await whenUsable(fresh.id);
    swapEverywhere(asset, fresh.id);
  })());
}

function swapEverywhere(lost: Asset, freshId: string): void {
  const project = getProject();
  const places = usesOf(project, new Set([lost.id])).flatMap((use) => use.place ?? []);
  const { activeSequenceId } = project;
  const done = runTogether(`Replace "${lost.name}"`, (o) => {
    for (const sequenceId of new Set(places.map((p) => p.sequenceId))) {
      if (getProject().activeSequenceId !== sequenceId) run('activate_sequence', { sequenceId }, o);
      for (const { clipId } of places.filter((p) => p.sequenceId === sequenceId)) {
        const { card, sourceIn } = findClip(getSequence(), clipId)!.clip;
        if (card) run('set_card', { clipIds: [clipId], fields: Object.fromEntries(Object.keys(card.fields).filter((key) => card.fields[key] === lost.id).map((key) => [key, freshId])) }, o);
        else run('replace_media', { clipIds: [clipId], assetId: freshId, from: sourceIn }, o);
      }
    }
    if (getProject().activeSequenceId !== activeSequenceId) run('activate_sequence', { sequenceId: activeSequenceId }, o);
    if (project.brand.logoAssetId === lost.id) run('set_brand', { logoAssetId: freshId }, o);
    if (project.clip.recipe.backdropAssetId === lost.id) run('set_clip_settings', { recipe: { backdropAssetId: freshId } }, o);
    run('remove_assets', { assetIds: [lost.id] }, o);
  });
  if (done) toast(`"${lost.name}" was replaced.`, { tone: 'ok', detail: places.length ? `${plural(places.length, 'clip')} now ${places.length === 1 ? 'uses' : 'use'} the new file.` : 'It was not used on a timeline.' });
}

// ---------------------------------------------------------------------------------------------------------------------
// Links and paths

export const isLink = (line: string): boolean => linkOf(line) !== null;

/** Media the server has just made, put into the open folder. */
export function takeIn({ assets, bins }: Pick<ImportResult, 'assets' | 'bins'>, binId: string | null): void {
  importAssets(assets.map((a) => ({ ...a, binId: a.binId ?? binId })), bins);
  // News of a file can overtake the answer to the request that made it. Then it is here already, outside the folder.
  const outside = assets.filter((a) => !a.binId && binId && getProject().assets[a.id]?.binId !== binId).map((a) => a.id);
  if (outside.length) run('set_asset', { assetIds: outside, binId });
}

export interface Added {
  assetIds: string[];
  /** What did not work, with the reason. Episodes also have their address here, because two of them can have the same name. */
  failed: { line: string; reason: string; url?: string | undefined }[];
  /** Podcasts among them. Somebody has to choose from their episodes first. */
  feeds: Feed[];
}

/** Says what could not be added when there is no window, or none any more, that would say it. */
export function tellFailed([first, ...more]: Added['failed']): void {
  if (!first) return;
  const name = first.line.length > 60 ? `${first.line.slice(0, 59)}…` : first.line;
  toast(more.length ? `${more.length + 1} files could not be added.` : 'One file could not be added.', { tone: 'error', detail: `${name}: ${first.reason}` });
}

async function addAll(wanted: { line: string; load: (projectId: string) => Promise<ImportResult>; rights?: MediaRights }[], binId: string | null): Promise<Added> {
  const projectId = getProject().id;
  const done: Added = { assetIds: [], failed: [], feeds: [] };
  for (const { line, load, rights } of wanted) {
    try {
      const { assets, bins, skipped, feed } = await load(projectId);
      if (getProject().id !== projectId) return done;
      if (feed) {
        done.feeds.push(feed);
        continue;
      }
      takeIn({ assets: rights ? assets.map((a) => ({ ...a, rights })) : assets, bins }, binId);
      done.assetIds.push(...assets.map((a) => a.id));
      if (!assets.length || skipped.length) done.failed.push(...(skipped.length ? skipped.map((s) => ({ line: s.name, reason: s.reason, url: rights?.url })) : [{ line, reason: 'Nothing usable was found there.', url: rights?.url }]));
    } catch (error) {
      if (!(error instanceof ApiFailure)) throw error;
      done.failed.push({ line, reason: [error.message, error.hint].filter(Boolean).join(' '), url: rights?.url });
    }
  }
  return done;
}

/** Adds files from web addresses and from places on this computer, one per line. */
export const addLines = (lines: readonly string[], binId: string | null): Promise<Added> =>
  addAll(lines.map((line) => {
    const url = linkOf(line);
    return { line, load: (projectId) => (url ? api.importUrl(projectId, { url, binId }) : api.linkPath(projectId, line)) };
  }), binId);

/** Downloads episodes of a podcast, with a note of where they are from. */
export const addEpisodes = ({ title: source }: Feed, episodes: readonly Episode[], binId: string | null): Promise<Added> =>
  addAll(episodes.map(({ title, url }) => ({ line: title, rights: { source, url }, load: (projectId) => api.importUrl(projectId, { url, binId, name: title.replace(/[\\/]+/g, ' ') }) })), binId);

// ---------------------------------------------------------------------------------------------------------------------
// Measuring and AI

const FOUND: Record<Exclude<AnalysisKind, 'loudness' | 'repeats' | 'voice'>, { title: (a: Asset) => string; detail: string }> = {
  silence: { title: (a) => `${plural(a.silences?.length ?? 0, 'pause')} found in "${a.name}".`, detail: 'They are marked in the source viewer. "Tighten speech" cuts them out of the timeline.' },
  scenes: { title: (a) => `${plural((a.scenes?.length ?? 0) + 1, 'shot')} found in "${a.name}".`, detail: 'The cuts are marked in the source viewer, and the file can be added shot by shot.' },
  beats: { title: (a) => (a.beats?.length ? `${a.bpm ? `${Math.round(a.bpm)} beats a minute` : plural(a.beats.length, 'beat')} in "${a.name}".` : `No steady beat found in "${a.name}".`), detail: 'Cuts can snap to these beats in the Cuts panel.' },
};

export function measureFiles(ids: readonly string[], what: keyof typeof FOUND): void {
  attempt((async () => {
    const files = filesOf(ids);
    const done = await Promise.all(files.map((a) => measure(a.id, [what])));
    const [first] = done;
    if (done.length === 1) toast(FOUND[what].title(first!), { tone: 'ok', detail: FOUND[what].detail });
    else toast(`${plural(done.length, 'file')} measured.`, { tone: 'ok', detail: FOUND[what].detail });
  })());
}

export function transcribe(ids: readonly string[]): void {
  attempt(ensureTranscripts([...ids]).then((ready) => ready && toast(ids.length === 1 ? 'The transcript is ready.' : `${plural(ids.length, 'transcript')} ready.`, { tone: 'ok', action: { label: 'Open the script', run: () => openLeft('transcript') } })));
}

/** Says that something new is in the library, and offers to point it out. */
const ready = (asset: Asset | null, title: string): void => {
  if (asset) toast(title, { tone: 'ai', detail: `"${asset.name}" is in your library.`, action: { label: 'Show', run: () => showInLibrary(asset.id) } });
};

export const cutOut = (ids: readonly string[]): void => {
  for (const id of ids) attempt(removeBackground(id).then((made) => ready(made, 'The background is gone.')));
};

export function sharpen(asset: Asset): void {
  const image = asset.kind === 'image';
  attempt(makeAndWait({ capability: image ? 'upscale-image' : 'upscale-video', name: `${asset.name.replace(/\.[^.]+$/, '')} sharper`, binId: asset.binId, inputs: image ? { image: asset.id } : { video: asset.id }, ...(asset.role ? { role: asset.role } : {}) }).then((made) => ready(made, 'The sharper version is ready.')));
}

export function cleanVoice(asset: Asset): void {
  attempt(makeAndWait({ capability: 'clean-voice', name: `${asset.name.replace(/\.[^.]+$/, '')} clean voice`, role: 'voiceover', binId: asset.binId, inputs: { audio: asset.id } }).then((made) => ready(made, 'The cleaned-up voice is ready.')));
}

export const animate = (assetId: string): void => openGenerate({ capability: 'image-to-video', inputs: { image: assetId } });

export function useAsProduct(ids: readonly string[]): void {
  const { imageAssetIds } = getProject().ad.product;
  const fresh = ids.filter((id) => !imageAssetIds.includes(id));
  if (fresh.length && !run('set_product', { imageAssetIds: [...imageAssetIds, ...fresh].slice(0, 60) })) return;
  toast(ids.length === 1 ? 'This is a product picture now.' : `${ids.length} product pictures.`, { tone: 'ok', detail: 'Ads and AI pictures of the product work from it.' });
}

export function useAsLogo(assetId: string): void {
  if (run('set_brand', { logoAssetId: assetId })) toast('This is your logo now.', { tone: 'ok', detail: 'End cards and the brand kit use it.' });
}

// ---------------------------------------------------------------------------------------------------------------------

/** What is being dragged inside the library. The app-wide payload only knows files, but folders can be moved here too. */
export const useMoving = create<{ ids: string[] }>(() => ({ ids: [] }));
