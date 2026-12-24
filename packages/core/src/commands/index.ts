import { produce } from 'immer';
import { z } from 'zod';
import { behindNews, keepBehind } from '../behind';
import { markWork } from '../built';
import { carryMarkers } from '../carry';
import { carryCovers } from '../covers';
import { makeId, type IdPrefix } from '../ids';
import { carryRemarks } from '../notes';
import { patchesBetween, type Patch } from '../patch';
import { checkSequence, findClip } from '../timeline';
import type { Project } from '../types';
import { buildCommands } from './build';
import { captionByHandCommands } from './captionByHand';
import { lateWordCommands } from './lateWords';
import { cardCommands } from './cards';
import { clipLookCommands } from './clipLook';
import { closest, CommandContext, CommandError, editableBy, InputError, LockedError, type Actor, type CommandDef, type CommandGroup, type Transcripts } from './define';
import { editCommands } from './edit';
import { graphicsCommands } from './graphics';
import { replaceCommands } from './replaceWords';
import { findingCommands } from './finding';
import { takeFirstShot } from './firstShot';
import { headlineCommands } from './headline';
import { libraryCommands } from './library';
import { lookCommands } from './look';
import { recordCommands } from './record';
import { repairCommands } from './repair';
import { watchLinked } from './keepSplit';
import { keepOnWords } from './onWords';
import { onwardCommands } from './onward';
import { outlineCommands } from './outline';
import { ambienceCommands } from './ambience';
import { paceCommands } from './pace';
import { montageCommands } from './montage';
import { swapCommands } from './swap';
import { swapLineCommands } from './swapLine';
import { borrowedCommands } from './borrowed';
import { dubCommands } from './dub';
import { shelfCommands } from './shelf';
import { framingCommands } from './framing';
import { smartCommands } from './smart';
import { structureCommands } from './structure';
import { studioCommands } from './studio';
import { toolCommands } from './tools';
import { fillCommands } from './fill';
import { resultCommands } from './results';
import { versionCommands } from './versions';
import { seeingCommands } from './seeing';
import { paperCommands } from './paper';
import { passageCommands } from './passage';
import { wordCommands } from './words';
import { soundCommands } from './sound';
import { busCommands } from './buses';
import { cameraCommands } from './cameras';
import { pieceCommands } from './pieces';
import { nestingCommands } from './nesting';
import { noteCommands } from './notes';
import { settleMain } from './settle';
import { compareCommands } from './compare';
import { alternateCommands } from './alternates';
import { partCommands } from './parts';
import { styleCommands } from './styles';
import { behindCommands } from './behind';
import { layerCommands } from './layers';
import { maskCommands } from './masks';
import { surfaceCommands } from './surface';
import { musicCommands } from './music';
import { studioVoiceCommands } from './studioVoice';
import { coverCommands } from './cover';
import { markCommands } from './marks';
import { routeCommands } from './route';
import { stickerCommands } from './stickers';
import { signOffCommands } from './signoffs';
import { endCardCommands } from './endCard';
import { sceneCommands } from './scenes';
import { readySceneCommands } from './readyScenes';
import { lessonCommands } from './lessons';
import { recordedCommands } from './recorded';
import { renewCommands } from './renew';
import { renewClipCommands } from './renewClips';
import { speedCommands } from './speed';
import { splitScreenCommands } from './splitScreen';
import { keepSeated, stageCommands } from './stage';
import { timelineCommands } from './timelines';
import { whoCommands } from './who';
import { voiceFirstCommands } from './voiceFirst';
import { joinCommands } from './join';
import { wholeCommands } from './whole';

const ALL = [...editCommands, ...speedCommands, ...lookCommands, ...graphicsCommands, ...replaceCommands, ...stageCommands, ...structureCommands, ...nestingCommands, ...smartCommands, ...framingCommands, ...libraryCommands, ...findingCommands, ...studioCommands, ...buildCommands, ...renewCommands, ...shelfCommands, ...cardCommands, ...fillCommands, ...resultCommands, ...versionCommands, ...toolCommands, ...joinCommands, ...seeingCommands, ...recordCommands, ...wordCommands, ...paperCommands, ...passageCommands, ...soundCommands, ...busCommands, ...cameraCommands, ...voiceFirstCommands, ...pieceCommands, ...splitScreenCommands, ...noteCommands, ...compareCommands, ...alternateCommands, ...partCommands, ...styleCommands, ...behindCommands, ...layerCommands, ...maskCommands, ...surfaceCommands, ...musicCommands, ...studioVoiceCommands, ...coverCommands, ...markCommands, ...routeCommands, ...stickerCommands, ...signOffCommands, ...endCardCommands, ...repairCommands, ...onwardCommands, ...ambienceCommands, ...paceCommands, ...montageCommands, ...swapCommands, ...swapLineCommands, ...wholeCommands, ...outlineCommands, ...borrowedCommands, ...dubCommands, ...recordedCommands, ...lessonCommands, ...sceneCommands, ...readySceneCommands, ...timelineCommands, ...whoCommands, ...headlineCommands, ...clipLookCommands, ...renewClipCommands, ...captionByHandCommands, ...lateWordCommands] as const;

type Def = (typeof ALL)[number];
export type CommandName = Def['name'];
export type CommandInput<N extends CommandName> = z.input<Extract<Def, { name: N }>['input']>;
export type CommandOutput<N extends CommandName> = ReturnType<Extract<Def, { name: N }>['run']>;

/** They write in all timelines what the project now says, as when a word was heard wrong, or only note something about a recording. That is no work on any one of them. */
const EVERYWHERE: ReadonlySet<string> = new Set<CommandName>(['fix_words', 'name_speaker', 'set_speaker', 'style_speaker', 'set_face', 'keep_pauses', 'remove_assets']);

/** Every edit the product can make. The editor and the AI both go through this table and nothing else. */
export const COMMANDS: ReadonlyMap<string, CommandDef> = new Map(ALL.map((c) => [c.name, c as unknown as CommandDef]));

export const commandDef = (name: string): CommandDef | undefined => COMMANDS.get(name);

export interface CommandResult {
  project: Project;
  patches: Patch[];
  inverse: Patch[];
  /** What the command returned: ids and times of what it made. */
  output: unknown;
  notes: string[];
  /** Those of the notes that are about other clips than the edit itself. */
  aside: string[];
  title: string;
  undoable: boolean;
}

export interface RunOptions {
  actor?: Actor;
  transcripts?: Transcripts;
  newId?: (prefix: IdPrefix) => string;
  now?: number;
}

const isPlace = (output: unknown): output is ReturnType<CommandContext['describe']> => typeof output === 'object' && output !== null && 'clipId' in output && 'start' in output && 'end' in output;
/** The clips that an edit has described, on their own or in a list. */
const placesIn = (output: unknown) => [output, ...Object.values(output ?? {}).flat()].filter(isPlace);

/** Says what does not fit in a call, and which fields there are when one was made up. */
export function wrongInput(name: string, schema: z.ZodType, { issues }: z.ZodError): InputError {
  const wrong = issues.slice(0, 6).map(({ path, message }) => `${path.length ? `${path.join('.')}: ` : ''}${message}`).join('; ');
  const fields = schema instanceof z.ZodObject && issues.some((i) => i.code === 'unrecognized_keys') ? Object.keys(schema.shape).join(', ') : '';
  return new InputError(`${name} was called with wrong values. ${wrong}`, `${fields && `Its fields: ${fields}. `}Fix that and call it again.`);
}

/** Rejects misspelt field names instead of silently ignoring them, which would look like success. */
const strictInputs = new Map<string, z.ZodType>();
function schemaOf(def: CommandDef): z.ZodType {
  let schema = strictInputs.get(def.name);
  if (!schema) strictInputs.set(def.name, (schema = def.input instanceof z.ZodObject ? def.input.strict() : def.input));
  return schema;
}

/** What an edit is called with, checked and with its defaults filled in. */
export function checkedInput(def: CommandDef, input: unknown): unknown {
  const parsed = schemaOf(def).safeParse(input ?? {});
  if (!parsed.success) throw wrongInput(def.name, def.input, parsed.error);
  return parsed.data;
}

/** For people an edit goes by the name that the undo list shows. */
const inPlainWords = (text: string): string => text.replace(/\b[a-z]+(?:_[a-z]+)+\b/g, (name) => (COMMANDS.has(name) ? `"${COMMANDS.get(name)!.title}"` : name));

/**
 * Runs one edit. The project passed in is never modified; on any error nothing changes at all.
 * Throws CommandError for anything the caller can fix.
 */
export function runCommand(project: Project, name: string, input: unknown, options: RunOptions = {}): CommandResult {
  const def = COMMANDS.get(name);
  if (!def) throw new CommandError(`There is no command "${name}".`, `Closest: ${closest(name, [...COMMANDS.keys()]).join(', ')}.`);
  if (options.actor === 'ai') return carryOut(project, def, input, options);
  try {
    const done = carryOut(project, def, input, options);
    return { ...done, notes: done.notes.map(inPlainWords), aside: done.aside.map(inPlainWords) };
  } catch (error) {
    if (!(error instanceof CommandError) || error instanceof InputError || error instanceof LockedError) throw error;
    throw new CommandError(inPlainWords(error.message), inPlainWords(error.hint));
  }
}

function carryOut(project: Project, def: CommandDef, input: unknown, options: RunOptions): CommandResult {
  const wanted = checkedInput(def, input);
  // A cut that is rolled alone leaves its sound where it is. Shots that share the frame are still one picture.
  const alone = def.name !== 'roll_edit' && (wanted as { alone?: boolean } | undefined)?.alone === true;
  const how = { ...options, now: options.now ?? Date.now(), name: def.name, alone };
  const done: Edited = { project, notes: [], asides: [], copied: new Set() };
  const edit = <T>(by: (ctx: CommandContext) => T): T => {
    const { output, ...next } = oneEdit(done.project, by, how);
    done.project = next.project;
    done.notes.push(...next.notes);
    done.asides.push(...next.asides);
    done.copied = new Set([...done.copied, ...next.copied]);
    return output;
  };
  const read = <T>(by: (ctx: CommandContext) => T): T => by(new CommandContext(done.project, how.actor ?? 'human', how.newId ?? makeId, how.now, how.transcripts ?? {}));
  const output = def.steps ? def.steps({ get project() { return done.project; }, actor: options.actor ?? 'human', transcripts: options.transcripts ?? {}, now: how.now, notes: done.notes, edit, read }, wanted) : edit((ctx) => def.run(ctx, wanted));
  done.project = markWork(project, done.project, { now: how.now, copied: done.copied, work: def.undoable && !EVERYWHERE.has(def.name) });
  const behind = behindNews(project, done.project);
  const [patches, inverse] = patchesBetween(project, done.project);
  return { project: done.project, patches, inverse, output, notes: [...done.notes, ...behind], aside: [...done.asides, ...behind], title: def.title, undoable: def.undoable };
}

interface Edited {
  project: Project;
  notes: string[];
  asides: string[];
  /** Timelines whose clips were taken over from another one. */
  copied: ReadonlySet<string>;
}

/** One edit, and all that goes along with it. */
function oneEdit<T>(project: Project, by: (ctx: CommandContext) => T, { actor = 'human', transcripts = {}, newId = makeId, now, name, alone }: RunOptions & { name: string; alone: boolean; now: number }): Edited & { output: T } {
  let output!: T;
  let notes: string[] = [];
  let asides: string[] = [];
  let went: Pick<CommandContext, 'along' | 'places' | 'copied'> = { along: new Set(), places: new Map(), copied: new Set() };
  let became: CommandContext['became'] | undefined;
  const edited = produce(project, (draft) => {
    const ctx = new CommandContext(draft as Project, actor, newId, now, transcripts);
    output = by(ctx);
    const all = Object.values(ctx.project.sequences);
    for (const seq of all) takeFirstShot(ctx, seq, project.sequences[seq.id]);
    const together = all.map((seq) => watchLinked(ctx, seq, project, alone));
    for (const seq of all) settleMain(ctx, seq, project.sequences[seq.id]);
    for (const keep of together) keep();
    // Closing up can move the clips that were just described.
    if (ctx.seq.closedUp) for (const place of placesIn(output)) if (findClip(ctx.seq, place.clipId)) Object.assign(place, ctx.describe(place.clipId));
    notes = [...new Set(ctx.notes)];
    asides = [...new Set(ctx.asides)];
    went = { along: ctx.along, places: ctx.places, copied: ctx.copied };
    became = ctx.became;
    draft.updatedAt = now;
  });
  const canEdit = editableBy(actor);
  const stepped = keepBehind(project, edited, { newId, canEdit });
  const spoken = keepOnWords(project, stepped, { actor, newId, now, transcripts, canEdit, ...went });
  notes.push(...spoken.notes);
  const seated = keepSeated(project, spoken.project, { actor, newId, now });
  const next = carryCovers(project, carryMarkers(project, carryRemarks(project, seated, became), became), became);
  for (const [id, seq] of Object.entries(next.sequences)) {
    if (seq === project.sequences[id]) continue;
    const problems = checkSequence(seq, next);
    if (problems.length) throw new CommandError(`${name} would have damaged the timeline (${problems[0]}), so nothing was changed.`, 'This is a bug in the editor. Try a different way of making the same edit.');
  }
  return { project: next, output, notes, asides, copied: went.copied };
}

export interface ToolDefinition {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}

/** The commands as tool definitions for the model, in a fixed order so the prompt cache stays warm. */
export function commandTools(groups?: CommandGroup[]): ToolDefinition[] {
  return ALL.filter((c) => c.ai && (!groups || groups.includes(c.group))).map((c) => {
    const { $schema: _omit, ...schema } = z.toJSONSchema(schemaOf(c as unknown as CommandDef), { io: 'input', unrepresentable: 'any' }) as Record<string, unknown>;
    return { name: c.name, description: c.description, input_schema: schema };
  });
}

export { CommandError, CommandContext, InputError, LockedError, invoke, closest } from './define';
export type { Actor, CommandDef, CommandGroup, Transcripts } from './define';
