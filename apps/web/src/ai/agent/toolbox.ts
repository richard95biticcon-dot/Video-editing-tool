/** Everything the copilot can call: the app's own edits, exactly as the buttons run them, and the tools in this folder. */
import type { BetaToolUnion } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { closest, commandDef, commandTools, wrongInput, type CommandGroup, type OfferedTool, type ProjectKind } from '@cutroom/core';
import { z } from 'zod';
import { ApiFailure } from '../../lib/api';
import { online } from '../../lib/place';
import { getProject } from '../../state/project';
import { plainly } from '../claude';
import { ambienceTools } from './ambience';
import { aroundTools } from './around';
import { castingTools } from './casting';
import { checkingTools } from './checking';
import { cleaningTools } from './cleaning';
import { comparingTools } from './comparing';
import { documentTools } from './documents';
import { dubTools } from './dub';
import { edit, editCalled, meant } from './edits';
import { everywhereTools } from './everywhere';
import { fileTools } from './files';
import { finishingTools } from './finishing';
import { foreignTools } from './foreign';
import { graphicTools } from './graphics';
import { helpingTools } from './helping';
import { layerTools } from './layers';
import { learningTools } from './learning';
import { likeTools } from './like';
import { lookingTools } from './looking';
import { macroTools } from './macros';
import { makingTools } from './making';
import { onwardTools } from './onward';
import { readingTools } from './reading';
import { recordingTools } from './recording';
import { repairTools } from './repair';
import { resultTools } from './results';
import { seeingTools } from './seeing';
import { shelfTools } from './shelf';
import { showingTools, staysInside } from './showing';
import { soundTools } from './sound';
import { stillTools } from './stills';
import { tidyingTools } from './tidying';
import { planFirst, short, type Answer, type CopilotTool, type Hands } from './tool';

// On the web there are no paths to open: files come in by hand.
const OWN: ReadonlyMap<string, CopilotTool> = new Map([...readingTools, ...helpingTools, ...documentTools, ...lookingTools, ...checkingTools, ...makingTools, ...castingTools, ...soundTools, ...shelfTools, ...(online ? fileTools.filter((t) => t.name !== 'import_files') : fileTools), ...resultTools, ...recordingTools, ...repairTools, ...cleaningTools, ...onwardTools, ...ambienceTools, ...likeTools, ...dubTools, ...aroundTools, ...seeingTools, ...tidyingTools, ...layerTools, ...showingTools, ...comparingTools, ...finishingTools, ...learningTools, ...macroTools, ...graphicTools, ...stillTools, ...(online ? [] : foreignTools), ...everywhereTools].map((t) => [t.name, t]));
const EDITS = commandTools();

interface Fields {
  properties?: Record<string, Fields | undefined>;
}
const settings = EDITS.find((t) => t.name === 'set_clip_settings')?.input_schema as Fields | undefined;
// Letters that a person styled by hand. Claude names a look or passes such letters on with hand_on_look, and would pay for a thousand more words in every request.
delete settings?.properties?.recipe?.properties?.headlineLook?.properties?.own;

/**
 * In front of Claude from the start. The rest is found by searching, which keeps every request small. The set depends only
 * on the kind of project, so it stays the same for a whole conversation.
 */
const ALWAYS = [
  'get_timeline', 'get_clip', 'get_library', 'get_transcript', 'look', 'check_video', 'get_craft', 'generate', 'wait_for_media', 'get_models', 'transcribe', 'remove_background', 'propose_plan', 'show',
  'add_clip', 'trim_clip', 'split_clip', 'move_clips', 'delete_clips', 'delete_ranges', 'cut_words', 'tighten_speech', 'set_clip', 'set_audio', 'add_text', 'set_text', 'add_captions', 'create_sequence', 'duplicate_sequence',
];
const STUDIO: Record<ProjectKind, string[]> = {
  ad: ['get_studio', 'read_web_page', 'set_product', 'add_angles', 'add_hooks', 'add_script', 'edit_beats', 'build_ads'],
  clip: ['get_studio', 'add_candidates', 'set_clip_settings', 'build_clips', 'auto_reframe', 'set_face', 'punch_ins'],
  edit: ['set_motion', 'set_color', 'auto_reframe'],
};

const isAlways = (name: string, kind: ProjectKind): boolean => ALWAYS.includes(name) || STUDIO[kind].includes(name);

const ownDefinition = ({ name, description, input }: CopilotTool) => {
  const { $schema: _, ...input_schema } = z.toJSONSchema(input, { io: 'input', unrepresentable: 'any' }) as Record<string, unknown>;
  return { name, description, input_schema };
};

/** The definitions, always in the same order. */
export function toolbox(kind: ProjectKind): BetaToolUnion[] {
  const all = [...[...OWN.values()].map(ownDefinition), ...EDITS];
  const ready = (always: boolean) => all.filter((t) => isAlways(t.name, kind) === always).map((t) => ({ ...t, eager_input_streaming: true, ...(always ? {} : { defer_loading: true }) }) as BetaToolUnion);
  return [{ type: 'tool_search_tool_bm25_20251119', name: 'tool_search_tool_bm25' }, ...ready(true), ...ready(false)];
}

/** They have their own way of showing plans, and write files themselves. What the person typed to them is not known here, so they cannot ask whether to remember it. */
const NOT_OUTSIDE = ['propose_plan', 'open_export', 'remember_for_brand'];
/** Of the tools in this folder, those that leave no trace. */
const reads = ({ name, changes }: CopilotTool): boolean => !changes && !['check_video', 'transcribe', 'analyze_media', 'read_video_style', 'export_video', 'make_page', 'save_to_shelf', 'save_macro', 'save_version', 'read_ad_results', 'start_over'].includes(name);

/** The same tools for assistants outside of the app. */
export function outsideTools(): OfferedTool[] {
  const own = [...OWN.values()].filter((t) => !NOT_OUTSIDE.includes(t.name)).map((t) => ({ ...ownDefinition(t), title: titleFor(t.name), reads: reads(t) }));
  return [...own, ...EDITS.map((t) => ({ ...t, title: commandDef(t.name)!.title }))];
}

const titleFor = (name: string): string => name.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase());

const GROUPS: Record<CommandGroup, string> = {
  edit: 'Cutting and timing', clip: 'Look and movement of clips', text: 'Titles, shapes, ready-made graphics and captions', track: 'Tracks', sequence: 'Sequences, markers and settings', library: 'Library and brand', ads: 'Ads studio', clips: 'Clips studio',
};

/** The tools Claude has to search for, by name, for the prompt. */
export function searchable(kind: ProjectKind): string {
  const groups = Object.entries(GROUPS).map(([group, title]) => [title, EDITS.filter((t) => commandDef(t.name)!.group === group).map((t) => t.name)] as const);
  return [...groups, ['Media, voices, stock, the web, export', [...OWN.keys()]] as const]
    .map(([title, names]) => [title, names.filter((name) => !isAlways(name, kind))] as const)
    .filter(([, names]) => names.length)
    .map(([title, names]) => `- ${title}: ${names.join(', ')}`)
    .join('\n');
}

/** What an edit is about, in a few words: the title's text, the file, how many clips. */
function subject(input: Record<string, unknown>): string {
  const { text, name, title, assetId, clipIds } = input;
  const words = [text, name, title].find((v): v is string => typeof v === 'string' && v.trim() !== '') ?? (typeof assetId === 'string' ? getProject().assets[assetId]?.name : undefined);
  if (words) return ` "${short(words, 36)}"`;
  return Array.isArray(clipIds) && clipIds.length > 1 ? `, ${clipIds.length} clips` : '';
}

/** What the chat shows for a call. The input is checked later, so it may still be nonsense. */
export function titleOf(name: string, input: unknown): string {
  const def = commandDef(name);
  const given = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  if (def) return `${def.title}${subject(given)}`;
  const own = OWN.get(name);
  const checked = own?.input.safeParse(meant(own.input, given));
  return own && checked?.success ? own.title(checked.data) : titleFor(name);
}

/** Runs a call. Throws with a reason Claude can act on. */
export async function call(name: string, input: unknown, hands: Hands): Promise<Answer> {
  const own = OWN.get(name);
  if (own) {
    staysInside(name, hands);
    if (own.changes && hands.held()) throw planFirst();
    const checked = own.input.safeParse(meant(own.input, input));
    if (!checked.success) throw wrongInput(name, own.input, checked.error);
    const answer = await own.run(checked.data, hands);
    return typeof answer === 'string' ? { text: plainly(answer) } : { ...answer, text: plainly(answer.text) };
  }
  const def = editCalled(name);
  if (def) return edit(def, input, hands);
  throw new ApiFailure('not_found', `There is no tool "${name}".`, `Closest: ${closest(name, [...OWN.keys(), ...EDITS.map((t) => t.name)]).join(', ')}. Search for the one you need.`, 404);
}
