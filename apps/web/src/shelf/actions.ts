/** Between the shelf and the open project: saving what was made there, and putting saved things to use, each as one undo step. */
import { findClip, type CaptionStyle, type Client, type Clip, type CommandInput, type CommandName, type Product, type Project, type SavedMacro, type ShelfContents, type ShelfItem, type ShelfItemOf, type ShelfKind } from '@cutroom/core';
import type { Act } from '../editor/panels/elements/build';
import { staysFrom } from '../editor/panels/stay';
import { nothingChosen } from '../editor/panels/subject';
import { secondsFor } from '../editor/panels/text/words';
import { api, ApiFailure } from '../lib/api';
import { showError, toast } from '../state/app';
import { getProject, getSequence, importAssets, run, runTogether, saveNow, select, undo, unsaved, useProjectStore, type RunOptions } from '../state/project';
import { clipUnderPlayhead, currentSeconds } from '../state/transport';
import { pictureOf } from './picture';
import { savedAs } from './store';
import { lacks, take, type Takeable, type Taken } from './take';
import { putPiece, putTitle, takeOffEffects, wearBrand, wearCaptions, wearEffects, wearHeadline, wearLook, wearProduct, wearsEffects, wearTitle, wearUsual, type CaptionPlace, type HeadlinePlace, type Place } from './use';

// ---------------------------------------------------------------------------------------------------------------------
// Saving

export interface TemplateDraft {
  kind: 'template';
  name: string;
  project: Project;
}
export interface MacroDraft {
  kind: 'macro';
  name: string;
  content: SavedMacro;
}
/** On its way to the shelf, waiting for a name. `client` is for whom the project is that it comes from. */
export type Draft = (Taken | TemplateDraft | MacroDraft) & { projectId: string; client: Client | null };
const fromHere = () => ({ projectId: getProject().id, client: useProjectStore.getState().client ?? null });

/** The clips a person means: the selected ones, else the one under the playhead. A piece is only made of what was chosen on purpose. */
export function chosenClips(kind: Takeable): Clip[] {
  const seq = getSequence();
  const { selection } = useProjectStore.getState();
  const under = selection.length || kind === 'piece' ? null : clipUnderPlayhead(kind === 'title' ? (c) => !!c.text : undefined);
  return under ? [under] : selection.flatMap((id) => findClip(seq, id)?.clip ?? []);
}

/** Throws with what is missing. */
export function draftOf(kind: Takeable, clips = chosenClips(kind)): Draft {
  const missing = lacks(kind, getProject(), getSequence(), clips);
  if (missing) throw new ApiFailure('nothing_to_save', `${missing}.`, undefined, 422);
  return draftIn(take(kind, getProject(), getSequence(), clips));
}
export const draftIn = (taken: Taken): Draft => ({ ...taken, ...fromHere() });
export const macroDraft = (name: string, content: SavedMacro): Draft => ({ kind: 'macro', name, content, ...fromHere() });

export const isOpen = (projectId: string): boolean => useProjectStore.getState().project?.id === projectId;

/** Also for a project that is not open. */
export async function templateDraft(projectId: string): Promise<Draft> {
  const { project, client = null } = isOpen(projectId) ? { project: getProject(), client: useProjectStore.getState().client } : await api.openProject(projectId);
  return { kind: 'template', name: project.name, project, projectId, client };
}

export const drawDraft = (draft: Draft): Promise<string | undefined> =>
  draft.kind === 'template' ? pictureOf(draft.project, draft.project.sequences[draft.project.activeSequenceId]!)
    : draft.kind === 'piece' ? pictureOf({ ...getProject(), sequences: { ...getProject().sequences, ...draft.content.sequences } }, draft.content.from) : Promise.resolve(undefined);

/** The server copies from what it has been given, so everything has to be there first. */
export async function saveFirst(projectId: string): Promise<void> {
  if (!isOpen(projectId)) return;
  await saveNow();
  if (unsaved()) throw new ApiFailure('unsaved', 'Your latest changes are not saved yet.', 'Wait until it says "Saved" at the top, then try again.', 409);
}

interface Naming {
  name: string;
  note?: string;
  /** Of a template. */
  withMedia?: boolean;
  /** Takes the place of the one that has this name already. */
  replace?: boolean;
  picture?: string | undefined;
  /** For every project, although the one it comes from is for a client. */
  shared?: boolean;
}

export async function putOnShelf(draft: Draft, { name, note, withMedia = false, replace = false, picture, shared = false }: Naming): Promise<ShelfItem> {
  await saveFirst(draft.projectId);
  const clientId = shared ? null : (draft.client?.id ?? null);
  const old = replace ? savedAs(draft.kind, name, clientId) : undefined;
  const what = draft.kind === 'template' ? { kind: draft.kind, withMedia } : { kind: draft.kind, content: draft.content };
  return api.saveToShelf({ ...what, projectId: draft.projectId, clientId, name: name.trim(), ...(note?.trim() ? { note: note.trim() } : {}), ...(picture ? { picture } : {}), ...(old ? { replaces: old.id } : {}) } as Parameters<typeof api.saveToShelf>[0]);
}

// ---------------------------------------------------------------------------------------------------------------------
// Using

/** The content, with its media in the open project. Null when another project was opened meanwhile. */
export async function fetchContent<K extends ShelfKind>(item: ShelfItemOf<K>): Promise<ShelfContents[K] | null> {
  // Most styles need no files, and then nothing has to be waited for.
  if (item.content && !item.files) return item.content;
  const { id } = getProject();
  const { item: full, assets } = await api.useFromShelf(item.id, id);
  if (!isOpen(id)) return null;
  importAssets(assets, []);
  return full.content as ShelfContents[K];
}

export const actWith = (options: RunOptions): Act => <N extends CommandName>(name: N, input: CommandInput<N>) => run(name, input, { ...options, strict: true }).output;

async function put<K extends ShelfKind>(item: ShelfItemOf<K>, title: string, work: (act: Act, content: ShelfContents[K], options: RunOptions) => void): Promise<boolean> {
  try {
    const content = await fetchContent(item);
    return content !== null && runTogether(title, (options) => work(actWith(options), content, options));
  } catch (error) {
    showError(error);
    return false;
  }
}

export const applyCaptionStyle = (item: ShelfItemOf<'caption'>): Promise<boolean> => put(item, `Caption style "${item.name}"`, (act, style) => wearCaptions(act, style));
export const setUsualCaptions = (item: ShelfItemOf<'caption'>, where: CaptionPlace): Promise<boolean> => put(item, `New captions in "${item.name}"`, (act, style) => wearUsual(act, style, where));
/** Captions that `write` makes, dressed in the same step. Those out of a file stay divided the way it has them. */
export const captionsIn = (item: ShelfItemOf<'caption'>, title: string, write: (options: RunOptions, style: CaptionStyle) => void): Promise<boolean> =>
  put(item, title, (act, style, options) => {
    write(options, style);
    wearCaptions(act, style, true);
  });

/** `words` is what the new title says, if not what the saved one said. */
export async function addSavedTitle(item: ShelfItemOf<'title'>, words = '', place: Place = { at: currentSeconds() }): Promise<void> {
  let clipId = '';
  const said = (saved: string) => words.trim() || saved;
  if (await put(item, `Title "${item.name}"`, (act, title) => { clipId = putTitle(act, title, place, said(title.text), staysFrom(getSequence(), place.at, secondsFor(said(title.text)))); })) select([clipId]);
}
export const restyleTitles = (item: ShelfItemOf<'title'>, clipIds: string[]): Promise<boolean> => put(item, `Title style "${item.name}"`, (act, title) => wearTitle(act, clipIds, title));
export const setHeadline = (item: ShelfItemOf<'title'>, where: HeadlinePlace): Promise<boolean> => put(item, `${where === 'clip' ? 'Headline' : 'New headlines'} in "${item.name}"`, (act, title) => wearHeadline(act, title, where));

const idsOf = (clips: Clip[]): string[] => clips.map((c) => c.id);
/** A click on one that is in use takes it off again. */
export async function toggleLook(item: ShelfItemOf<'look'>, clips: Clip[], on: boolean): Promise<void> {
  if (!clips.length) nothingChosen();
  else if (on) run('set_color', { clipIds: idsOf(clips), reset: true });
  else await put(item, `Look "${item.name}"`, (act, grade) => wearLook(act, idsOf(clips), grade));
}
export async function toggleEffects(item: ShelfItemOf<'effects'>, clips: Clip[], on: boolean): Promise<void> {
  if (!clips.length) nothingChosen();
  else if (on) await put(item, `Take off "${item.name}"`, (act, effects) => takeOffEffects(act, clips, effects));
  // Clips that carry them already are left as they are.
  else await put(item, `Effects "${item.name}"`, (act, effects) => wearEffects(act, idsOf(clips.filter((c) => !wearsEffects([c], effects))), effects));
}

export async function addPiece(item: ShelfItemOf<'piece'>, place: Place = { at: currentSeconds() }): Promise<void> {
  let ids: string[] = [];
  if (await put(item, `Add "${item.name}"`, (act, piece) => { ids = putPiece(act, piece, place); })) select(ids);
}

export const applyBrand = (item: ShelfItemOf<'brand'>): Promise<boolean> => put(item, `Brand kit "${item.name}"`, wearBrand);

/** What may have changed since a product was kept, to be looked at before an ad says it. Null when nothing can have. */
export const mayBeOld = ({ price, offer }: Pick<Product, 'price' | 'offer'>): string | null => (price && offer ? 'price and offer' : price ? 'price' : offer ? 'offer' : null);

export async function applyProduct(item: ShelfItemOf<'product'>): Promise<void> {
  if (!(await put(item, `Product "${item.name}"`, wearProduct))) return;
  const old = mayBeOld(item.content!);
  toast(`This project sells "${item.name}" now.`, { tone: 'ok', life: 9000, ...(old ? { detail: `Its ${old} may have changed since you kept it. Check before an ad says it.` } : {}), action: { label: 'Undo', run: undo } });
}
