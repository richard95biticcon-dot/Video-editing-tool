import { enablePatches, produceWithPatches, type Patch } from 'immer';
import { z } from 'zod';
import { behindNews, keepBehind } from '../behind';
import { closeUp } from '../closed';
import { carryCovers } from '../covers';
import { makeId, type IdPrefix } from '../ids';
import { carryRemarks } from '../notes';
import { checkSequence, findClip } from '../timeline';
import type { Project } from '../types';
import { buildCommands } from './build';
import { cardCommands } from './cards';
import { closest, CommandContext, CommandError, type Actor, type CommandDef, type CommandGroup, type Transcripts } from './define';
import { editCommands } from './edit';
import { graphicsCommands } from './graphics';
import { findingCommands } from './finding';
import { libraryCommands } from './library';
import { lookCommands } from './look';
import { recordCommands } from './record';
import { repairCommands } from './repair';
import { onwardCommands } from './onward';
import { ambienceCommands } from './ambience';
import { paceCommands } from './pace';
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
import { wordCommands } from './words';
import { soundCommands } from './sound';
import { busCommands } from './buses';
import { cameraCommands } from './cameras';
import { pieceCommands } from './pieces';
import { nestingCommands } from './nesting';
import { noteCommands } from './notes';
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
import { stickerCommands } from './stickers';
import { signOffCommands } from './signoffs';
import { sceneCommands } from './scenes';
import { readySceneCommands } from './readyScenes';
import { lessonCommands } from './lessons';
import { recordedCommands } from './recorded';
import { timelineCommands } from './timelines';

enablePatches();

const ALL = [...editCommands, ...lookCommands, ...graphicsCommands, ...structureCommands, ...nestingCommands, ...smartCommands, ...framingCommands, ...libraryCommands, ...findingCommands, ...studioCommands, ...buildCommands, ...shelfCommands, ...cardCommands, ...fillCommands, ...resultCommands, ...versionCommands, ...toolCommands, ...seeingCommands, ...recordCommands, ...wordCommands, ...paperCommands, ...soundCommands, ...busCommands, ...cameraCommands, ...pieceCommands, ...noteCommands, ...compareCommands, ...alternateCommands, ...partCommands, ...styleCommands, ...behindCommands, ...layerCommands, ...maskCommands, ...surfaceCommands, ...musicCommands, ...studioVoiceCommands, ...coverCommands, ...markCommands, ...stickerCommands, ...signOffCommands, ...repairCommands, ...onwardCommands, ...ambienceCommands, ...paceCommands, ...borrowedCommands, ...dubCommands, ...recordedCommands, ...lessonCommands, ...sceneCommands, ...readySceneCommands, ...timelineCommands] as const;

type Def = (typeof ALL)[number];
export type CommandName = Def['name'];
export type CommandInput<N extends CommandName> = z.input<Extract<Def, { name: N }>['input']>;
export type CommandOutput<N extends CommandName> = ReturnType<Extract<Def, { name: N }>['run']>;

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

/** Turns zod's error tree into one line a model or a person can act on. */
function explain(error: z.ZodError): string {
  return error.issues
    .slice(0, 6)
    .map((issue) => `${issue.path.length ? `${issue.path.join('.')}: ` : ''}${issue.message}`)
    .join('; ');
}

/** Rejects misspelt field names instead of silently ignoring them, which would look like success. */
const strictInputs = new Map<string, z.ZodType>();
function schemaOf(def: CommandDef): z.ZodType {
  let schema = strictInputs.get(def.name);
  if (!schema) strictInputs.set(def.name, (schema = def.input instanceof z.ZodObject ? def.input.strict() : def.input));
  return schema;
}

/**
 * Runs one edit. The project passed in is never modified; on any error nothing changes at all.
 * Throws CommandError for anything the caller can fix.
 */
export function runCommand(project: Project, name: string, input: unknown, options: RunOptions = {}): CommandResult {
  const def = COMMANDS.get(name);
  if (!def) throw new CommandError(`There is no command "${name}".`, `Closest: ${closest(name, [...COMMANDS.keys()]).join(', ')}.`);
  const parsed = schemaOf(def).safeParse(input ?? {});
  if (!parsed.success) throw new CommandError(`${name} was called with wrong values. ${explain(parsed.error)}`, 'Fix those fields and call it again.');

  const { actor = 'human', transcripts = {}, newId = makeId, now = Date.now() } = options;
  let output: unknown;
  let notes: string[] = [];
  const [edited, patches, inverse] = produceWithPatches(project, (draft) => {
    const ctx = new CommandContext(draft as Project, actor, newId, now, transcripts);
    output = def.run(ctx, parsed.data);
    for (const seq of Object.values(ctx.project.sequences)) if (seq.closedUp) closeUp(seq, project.sequences[seq.id], (track) => ctx.canEdit(track), ctx.places);
    // Closing up can move the clip that was just described.
    if (ctx.seq.closedUp && isPlace(output) && findClip(ctx.seq, output.clipId)) Object.assign(output, ctx.describe(output.clipId));
    notes = [...new Set(ctx.notes)];
    draft.updatedAt = now;
  });
  const [stepped, steps, unstep] = keepBehind(project, edited, { newId, canEdit: (track) => !track.locked && !(actor === 'ai' && track.aiLocked) });
  const [carried, more, back] = carryRemarks(project, stepped);
  const [next, covers, uncover] = carryCovers(project, carried);
  for (const [id, seq] of Object.entries(next.sequences)) {
    if (seq === project.sequences[id]) continue;
    const problems = checkSequence(seq, next);
    if (problems.length) throw new CommandError(`${name} would have damaged the timeline (${problems[0]}), so nothing was changed.`, 'This is a bug in the editor. Try a different way of making the same edit.');
  }
  const aside = behindNews(project, next);
  return { project: next, patches: [...patches, ...steps, ...more, ...covers], inverse: [...uncover, ...back, ...unstep, ...inverse], output, notes: [...notes, ...aside], aside, title: def.title, undoable: def.undoable };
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

export { CommandError, CommandContext, invoke, closest } from './define';
export type { Actor, CommandDef, CommandGroup, Transcripts } from './define';
