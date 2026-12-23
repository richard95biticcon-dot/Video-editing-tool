/** Tools for what the person keeps for every project, and for the named versions of this one. */
import { effectDef, findClip, look, sameName, type Clip, type CommandInput, type CommandName, type ShelfItem, type ShelfKind } from '@cutroom/core';
import { z } from 'zod';
import { captionTrack } from '../../editor/panels/captions/lines';
import type { Act } from '../../editor/panels/elements/build';
import { api, ApiFailure } from '../../lib/api';
import { clock, plural } from '../../lib/format';
import { stepsInLine } from '../../macros';
import { chosenClips, draftOf, drawDraft, fetchContent, mayBeOld, putOnShelf, saveFirst, templateDraft } from '../../shelf/actions';
import { readShelf } from '../../shelf/store';
import { dayAndTime } from '../../shelf/versions';
import { putPiece, putTitle, wearBrand, wearCaptions, wearEffects, wearLook, wearProduct, wearTitle } from '../../shelf/use';
import { placeNow } from '../../state/perProject';
import { getProject, getSequence, useProjectStore } from '../../state/project';
import { currentSeconds } from '../../state/transport';
import { material } from '../claude';
import { doSteps } from './macros';
import { id, tool, type Answer, type Hands } from './tool';

/** What can be saved as it is in the project. A macro is made of earlier edits, with save_macro. */
const SAVED = ['caption', 'title', 'look', 'effects', 'piece', 'brand', 'product', 'template'] as const satisfies ShelfKind[];
const kindOf = z.enum([...SAVED, 'macro']);
const WHAT: Record<ShelfKind, string> = { caption: 'caption style', title: 'title style', look: 'look', effects: 'set of effects', piece: 'piece', brand: 'brand kit', product: 'product', macro: 'macro', template: 'project template' };

/** What is in it, in a few words. */
function about(item: ShelfItem): string {
  const { content } = item;
  switch (item.kind) {
    case 'caption': return `${item.content!.preset}, ${item.content!.font} ${item.content!.weight}, ${item.content!.maxWords} words at once`;
    case 'title': return `says "${item.content!.text.replace(/\s+/g, ' ')}", ${item.content!.style.font}${item.content!.in ? `, comes in with ${item.content!.in.id}` : ''}`;
    case 'look': return [look(item.content!.lut)?.name ?? (item.content!.lut ? 'a look from a file' : ''), 'colour settings'].filter(Boolean).join(', ');
    case 'effects': return item.content!.map((e) => effectDef(e.type)?.name ?? e.type).join(', ');
    case 'brand': return [item.content!.name, item.content!.colors.join(' '), item.content!.headingFont, item.standard && 'new projects start with it'].filter(Boolean).join(', ');
    case 'product': {
      const { name, price, offer, benefits, proof, audiences } = item.content!;
      return [!sameName(name, item.name) && name, price, offer && `offer "${offer}"`, benefits.length && plural(benefits.length, 'benefit'), proof.length && `${plural(proof.length, 'piece')} of proof`, audiences.length && `for ${audiences.map((a) => a.name).join(' and ')}`, item.files && plural(item.files, 'picture')].filter(Boolean).join(', ');
    }
    case 'macro': return stepsInLine(item.content!.steps, item.assets);
    default: return [`${clock(item.facts!.seconds)} at ${item.facts!.width}x${item.facts!.height}`, plural(item.facts!.clips, 'clip'), item.facts!.places ? `${plural(item.facts!.places, 'shot')} still to be put in` : '', content === null && item.files ? `${plural(item.files, 'file')} with it` : ''].filter(Boolean).join(', ');
  }
}
const line = (item: ShelfItem): string => `${WHAT[item.kind]} "${item.name}"${item.clientId ? ' (kept for this client)' : ''}: ${about(item)}${item.note ? `. Note: ${item.note.replace(/\s+/g, ' ')}` : ''}`;

/** Only what may be used in the open project. Whatever is kept for another client is not among it, not even by name. */
async function shelfHere(): Promise<ShelfItem[]> {
  // Without an open project it would be everything there is.
  getProject();
  const place = placeNow();
  const items = await readShelf();
  if (placeNow() !== place) throw new ApiFailure('invalid', 'Another project was opened in the meantime.', undefined, 409);
  return items;
}

/** The one that is called this, or the only one that comes close. What is kept for the client goes before what is kept for everybody. */
function pick(all: ShelfItem[], name: string, kind: ShelfKind | undefined): ShelfItem {
  const items = kind ? all.filter((item) => item.kind === kind) : all;
  const exact = items.filter((item) => sameName(item.name, name));
  const wanted = name.toLowerCase().trim();
  const found = exact.length ? exact : items.filter((item) => item.name.toLowerCase().includes(wanted) || wanted.includes(item.name.toLowerCase()));
  const own = found.filter((item) => item.clientId);
  if (found.length === 1 || own.length === 1) return own[0] ?? found[0]!;
  const names = (found.length ? found : items).slice(0, 20).map((item) => `${WHAT[item.kind]} "${item.name}"`).join(', ');
  if (found.length) throw new ApiFailure('ambiguous', `Several things are called something like "${name}": ${names}.`, 'Give the whole name, and the kind.', 409);
  throw new ApiFailure('not_found', `Nothing${kind ? ` of the kind ${kind}` : ''} on the shelf is called "${name}".`, names ? `There is: ${names}.` : 'There is nothing of that kind yet.', 404);
}

const clipsOf = (clipIds: string[]): Clip[] => clipIds.map((clipId) => {
  const found = findClip(getSequence(), clipId);
  if (!found) throw new ApiFailure('not_found', `There is no clip "${clipId}" on the open sequence.`, 'get_timeline lists them.', 404);
  return found.clip;
});

const actWith = ({ edit }: Hands): Act => <N extends CommandName>(name: N, input: CommandInput<N>) => edit(name, input).output as never;

interface Use {
  clipIds?: string[] | undefined;
  at?: number | undefined;
  text?: string | undefined;
  mode?: 'place' | 'insert' | 'overwrite' | undefined;
}
async function use(item: ShelfItem, { clipIds = [], at = currentSeconds(), text, mode = 'place' }: Use, hands: Hands): Promise<Answer> {
  const act = actWith(hands);
  const onto = () => {
    if (!clipIds.length) throw new ApiFailure('invalid', `Say which clips get this ${WHAT[item.kind]}: clipIds is missing.`, undefined, 422);
    return clipsOf(clipIds).map((c) => c.id);
  };
  const done = (what: string, ids: string[] = []): Answer => ({ text: what, ...(ids.length ? { clipIds: ids } : {}) });
  // Its files come first, so that everything that can go wrong with them does before anything changes.
  switch (item.kind) {
    case 'caption': {
      const style = await content(item, hands);
      wearCaptions(act, style);
      return done(captionTrack(getSequence())?.clips.length ? 'All captions of this sequence look like that now.' : 'There are no captions yet. The next ones will look like that: call add_captions without a preset.');
    }
    case 'title': {
      const title = await content(item, hands);
      if (clipIds.length) {
        const ids = onto();
        wearTitle(act, ids, title);
        return done(`${plural(ids.length, 'title')} restyled. The words stayed.`, ids);
      }
      const clipId = putTitle(act, title, { at }, text);
      return { ...done(`Added as ${clipId}.`, [clipId]), at };
    }
    case 'look': {
      const ids = onto();
      wearLook(act, ids, await content(item, hands));
      return done('Done. It replaced the colour settings those clips had.', ids);
    }
    case 'effects': {
      const ids = onto();
      wearEffects(act, ids, await content(item, hands));
      return done('Done. They were added after the effects those clips had already.', ids);
    }
    case 'piece': {
      const ids = putPiece(act, await content(item, hands), { at, mode });
      return { ...done(`Added ${plural(ids.length, 'clip')}: ${ids.join(', ')}. The words in it are those it was saved with.`, ids), at };
    }
    case 'brand':
      wearBrand(act, await content(item, hands));
      return done('This project uses that brand kit now. Titles that are there already keep their look.');
    case 'product': {
      const product = await content(item, hands);
      wearProduct(act, product);
      const old = mayBeOld(product);
      return done(`This project sells it now, with everything that was known about it when it was kept. That replaced what was entered here before.${old ? ` The ${old} may have changed since: ask the person before an ad says so.` : ''}`);
    }
    case 'macro': {
      const { steps } = await content(item, hands);
      return doSteps(`Macro "${item.name}"`, steps, clipIds, hands, clipIds.length ? undefined : at);
    }
    case 'template': throw new ApiFailure('invalid', 'A template is for a new project, not for one that is open.', 'Tell the person that the home page offers it.', 422);
  }
}

async function content<I extends ShelfItem>(item: I, { signal }: Hands): Promise<NonNullable<I['content']>> {
  const found = await fetchContent(item as never);
  signal.throwIfAborted();
  if (!found) throw new ApiFailure('invalid', 'Another project was opened in the meantime.', undefined, 409);
  return found as NonNullable<I['content']>;
}

export const shelfTools = [
  tool({
    name: 'get_shelf',
    description: 'Lists what the person keeps for every project on this computer: their own caption styles, title styles, looks, sets of effects, pieces (clips that belong together, such as an end card), brand kits, products (facts, offer, proof, audiences and pictures), macros (several edits under one name) and project templates. Call it when they speak of "my", "our" or "the usual" style, look, end card, brand or product, and before you ask for facts about a product they may have advertised before.',
    input: z.object({ kind: kindOf.optional() }),
    title: () => 'Looking at what you have saved',
    async run({ kind }) {
      const items = (await shelfHere()).filter((item) => !kind || item.kind === kind);
      return items.length ? material('shelf', items.map(line).join('\n')) : `Nothing ${kind ? 'of that kind ' : ''}is saved yet.`;
    },
  }),

  tool({
    name: 'use_from_shelf',
    description:
      'Puts to use what the person saved, in this or any other project, by its name. A caption style dresses all captions of the open sequence. A title style is added as a new title with your text, or given to the titles in clipIds. A look and a set of effects go on clipIds. A piece is added with all its clips and media. A brand kit replaces the one of this project. A product replaces everything that is known here about what is being sold. A macro does its edits on clipIds: all of them, or none and it says why. The files it needs come along.',
    input: z.object({
      name: z.string().min(1).max(200), kind: kindOf.optional().describe('Needed when two kinds of things have the same name.'), clipIds: z.array(id).max(500).optional(),
      at: z.number().min(0).optional().describe('Seconds on the timeline, for a new title or a piece. Left out: the playhead.'), text: z.string().min(1).max(2000).optional().describe('What a new title says.'),
      mode: z.enum(['place', 'insert', 'overwrite']).optional().describe('For a piece. place: on free tracks above what is there. insert: later clips make room. overwrite: replaces what is there.'),
    }),
    changes: true,
    title: ({ name }) => `Using your "${name}"`,
    run: async ({ name, kind, ...how }, hands) => use(pick(await shelfHere(), name, kind), how, hands),
  }),

  tool({
    name: 'save_to_shelf',
    description:
      'Saves something from this project for every other project: the caption style, the style of a title, the look or the effects of a clip, clips as a piece, the brand kit, the product with its facts, offer, proof, audiences and pictures, or the whole project as a template. Only when the person asks for it. It changes nothing in the video. In a project for a client it is kept for that client alone.',
    input: z.object({
      kind: z.enum(SAVED), name: z.string().min(1).max(120).describe('Short, the way the person would look for it.'), note: z.string().max(2000).optional().describe('What it is good for, in their words.'),
      clipIds: z.array(id).min(1).max(500).optional().describe('What to save: the clips of a piece, or the clip whose title style, look or effects it is. Left out: what is selected.'),
      withMedia: z.boolean().optional().describe('For a template: copies the videos, pictures and sounds into it too. Otherwise they become empty places.'),
      replace: z.boolean().optional().describe('Takes the place of the one with this name. Only if they said so.'),
    }),
    title: ({ kind, name }) => `Saving the ${WHAT[kind]} "${name}"`,
    async run({ kind, name: called, note = '', clipIds, withMedia = false, replace = false }) {
      const draft = kind === 'template' ? await templateDraft(getProject().id) : draftOf(kind, clipIds ? clipsOf(clipIds) : chosenClips(kind));
      const { client } = useProjectStore.getState();
      const mine = replace ? (await shelfHere()).filter((item) => item.clientId === client?.id) : [];
      const name = replace ? pick(mine, called, kind).name : called;
      const item = await putOnShelf(draft, { name, note, withMedia, replace, picture: await drawDraft(draft) });
      return `Saved as the ${WHAT[kind]} "${item.name}"${client ? ` for ${client.name}` : ''}${item.files ? `, with ${plural(item.files, 'file')}` : ''}.${sameName(item.name, name) ? '' : ` There was one called "${name}" already.`}`;
    },
  }),

  tool({
    name: 'get_versions',
    description: 'Lists the earlier versions of this project with their ids, times, names and notes. compare_versions says what is different since one. Only the person can restore a whole one: "Versions" in the menu beside the name of the project.',
    input: z.object({}),
    title: () => 'Looking at the earlier versions',
    async run() {
      const versions = await api.backups(getProject().id);
      return versions.length ? material('versions', versions.slice(0, 60).map((v) => `${v.id}: ${dayAndTime(v.savedAt)}${v.name ? ` "${v.name}"` : ''}${v.note ? `. Note: ${v.note.replace(/\s+/g, ' ')}` : ''}`).join('\n')) : 'There are no earlier versions yet.';
    },
  }),

  tool({
    name: 'save_version',
    description: 'Keeps the whole project as it is now under a name, so that the person can come back to it. Use it when they ask for that, or say that they want to keep this state before trying something else. It has nothing to do with ad variants or copies of a sequence.',
    input: z.object({ name: z.string().min(1).max(120), note: z.string().max(2000).optional() }),
    title: ({ name }) => `Saving the version "${name}"`,
    async run({ name, note }) {
      const { id: projectId } = getProject();
      await saveFirst(projectId);
      const version = await api.saveVersion(projectId, { name, ...(note ? { note } : {}) });
      return `Saved as "${version.name}". It is kept until the person deletes it.`;
    },
  }),
];
