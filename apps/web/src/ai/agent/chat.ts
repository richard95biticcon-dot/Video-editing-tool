/**
 * The conversation with the copilot: what the person sees, what Claude has seen, and the loop in between, which hands
 * Claude's calls to the tools until there is nothing left to do. It keeps running when the panel is closed.
 *
 * What was sent to Claude is only ever added to. Changing earlier messages would void its thinking and the prompt cache.
 */
import type { BetaContentBlockParam, BetaImageBlockParam, BetaMessage, BetaMessageParam, BetaRequestDocumentBlock, BetaTextBlockParam, BetaToolResultBlockParam, BetaToolUnion, BetaToolUseBlock } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { commandDef, InputError, unmarked } from '@cutroom/core';
import { create } from 'zustand';
import { forgetWords, teach } from '../../brandkit/lessons';
import { withAgreement } from '../../casting/consent';
import { api, ApiFailure } from '../../lib/api';
import { toBase64 } from '../../lib/base64';
import { useApp } from '../../state/app';
import { getProject, getSequence, runByName, undoGroup, useProjectStore } from '../../state/project';
import { useView } from '../../state/view';
import { streamClaude } from '../claude';
import type { Approve, PriceLine } from '../generate';
import { abilityNews, clientBlock, editorBlock, NOTHING_SEEN, rulesNews, seenAfter, systemPrompt, timelineNews, type Seen } from './prompt';
import { describeFile } from './reading';
import { inSentences, PICTURE_LIMIT, planFirst, short, type Hands, type Plan, type Suggestion } from './tool';
import { call, titleOf, toolbox } from './toolbox';
import { telling } from './waiting';

// ---------------------------------------------------------------------------------------------------------------------
// What the person sees

export type Item = { id: number } & (
  | { type: 'person'; text: string; assetIds: string[]; /** Written down by a speech model, and sent unread. */ spoken?: boolean; /** Typed while a reply was being worked on. */ waiting?: boolean }
  | { type: 'text'; text: string }
  /** A short word on what is going on, between two steps. */
  | { type: 'note'; text: string }
  | { type: 'step'; title: string; state: 'waiting' | 'busy' | 'ok' | 'failed' | 'stopped'; problem?: string; sequenceId?: string; clipIds?: string[]; at?: number; pictures?: string[] }
  /** `before`: what this reply has already spent without asking. */
  | { type: 'price'; title: string; lines: PriceLine[]; before?: number; answer: 'open' | 'yes' | 'no' }
  /** Whether it may open these, which nobody has named. */
  | { type: 'address'; addresses: string[]; answer: 'open' | 'yes' | 'no' }
  /** Whether somebody who exists agreed to be shown with AI. */
  | { type: 'consent'; assetId: string; name: string; answer: 'open' | 'yes' | 'no' }
  /** `changed`: the person wrote what should be different instead of agreeing. */
  | { type: 'plan'; plan: Plan; answer: 'open' | 'yes' | 'no' | 'changed' }
  /** Whether the brand should remember this. Nobody waits for the answer. */
  | ({ type: 'lesson'; answer: 'open' | 'yes' | 'no' } & Suggestion)
  | { type: 'trouble'; code: string; message: string; hint?: string }
  /** It has worked for a long time and waits for a go. `cut`: the page was loaded again or the project closed in the middle of it. */
  | { type: 'pause'; cut?: boolean }
  /** What a reply changed, with a way back. */
  | { type: 'changes'; group: string }
);
type Fields<T> = T extends Item ? Omit<T, 'id'> : never;

interface Chat {
  projectId: string | null;
  /** For whom the project is. What was said about one client is not there any more once it belongs to another. */
  clientId: string | null;
  startedAt: number;
  items: Item[];
  busy: boolean;
  doing: string | null;
  /** What this chat has cost so far, in dollars. */
  cost: number;
}

export const useChat = create<Chat>(() => ({ projectId: null, clientId: null, startedAt: 0, items: [], busy: false, doing: null, cost: 0 }));
const get = useChat.getState;
const set = useChat.setState;

let nextId = 1;
function add(item: Fields<Item>): number {
  const id = nextId++;
  set((s) => ({ items: [...s.items, { ...item, id } as Item] }));
  return id;
}
const change = (id: number, fields: Partial<Fields<Extract<Item, { type: 'step' }>>> | { text: string } | { waiting: boolean } | { answer: 'yes' | 'no' | 'changed'; rule?: string }): void =>
  set((s) => ({ items: s.items.map((item) => (item.id === id ? ({ ...item, ...fields } as Item) : item)) }));
const remove = (ids: Iterable<number>): void => {
  const gone = new Set(ids);
  if (gone.size) set((s) => ({ items: s.items.filter((item) => !gone.has(item.id)) }));
};

// ---------------------------------------------------------------------------------------------------------------------
// Kept on this computer

const keyOf = (projectId: string, clientId: string | null) => `cutroom.chat.${projectId}${clientId ? `.${clientId}` : ''}`;

type Kept = Pick<Chat, 'items' | 'startedAt'>;

function keep(): void {
  const { projectId, clientId, items, startedAt, busy } = get();
  if (!projectId) return;
  const lines = items.slice(-160).map((item) => {
    if (item.type === 'step') {
      const { pictures: _, ...rest } = item;
      return { ...rest, state: item.state === 'busy' || item.state === 'waiting' ? 'stopped' : item.state };
    }
    if (item.type === 'person') return { ...item, waiting: false };
    return item.type !== 'lesson' && 'answer' in item && item.answer === 'open' ? { ...item, answer: 'no' } : item;
  });
  try {
    if (lines.length) localStorage.setItem(keyOf(projectId, clientId), JSON.stringify({ startedAt, items: lines, busy }));
    else localStorage.removeItem(keyOf(projectId, clientId));
  } catch {
    // Storage is full or switched off. The chat still works, it is only not there next time.
  }
}

function load(projectId: string, clientId: string | null): Kept {
  try {
    const { items, startedAt, busy } = JSON.parse(localStorage.getItem(keyOf(projectId, clientId)) ?? '') as Kept & { busy?: boolean };
    nextId = Math.max(nextId, ...items.map((item) => item.id + 1));
    // Nobody works on it any more, and steps that just end look as if all of it was done.
    return { items: busy ? [...items, { type: 'pause', cut: true, id: nextId++ }] : items, startedAt };
  } catch {
    return { items: [], startedAt: Date.now() };
  }
}

/** After a reload Claude no longer has the conversation, so it gets what was said, without the details. */
function recap(items: Item[]): string {
  const lines = items.flatMap((item) => {
    if (item.type === 'person') return [`Person: ${item.text}`];
    if (item.type === 'text') return [`You: ${item.text}`];
    if (item.type === 'pause') return ['(You were interrupted here, before you were done.)'];
    if (item.type === 'plan') return [`(Your plan, ${item.answer === 'yes' ? 'agreed' : 'not agreed'}: ${item.plan.title}. ${item.plan.steps.join(' ')})`];
    if (item.type === 'lesson') return [`(You asked whether to remember "${item.rule}" for the brand. ${{ open: 'Not answered yet.', yes: 'They said yes.', no: 'They said no.' }[item.answer]})`];
    if (item.type !== 'step') return [];
    return item.state === 'ok' ? [`(You did: ${item.title})`] : item.state === 'stopped' ? [`(Not finished: ${item.title})`] : [];
  });
  const text = unmarked(lines.join('\n'));
  return text.length > 7000 ? `…${text.slice(-7000)}` : text;
}
const earlier = (said: string): string => said && `<earlier_chat>\nThis conversation was continued after a break. What was said before, for reference:\n${said}\n</earlier_chat>`;
const begun = (done: string): string => done && `<begun>\nYou were interrupted while you worked on this. Look at how far it got and go on from there, so that nothing is made or paid for twice:\n${done}\n</begun>`;

// ---------------------------------------------------------------------------------------------------------------------
// What Claude has seen

interface Mind {
  system: string;
  tools: BetaToolUnion[];
  messages: BetaMessageParam[];
  /** The timelines as Claude last saw them. */
  seen: Seen;
  /** The rules of the brand as it was last told, and what can be made. */
  rules: string;
  can: string;
  /** Size of all pictures so far; there is a limit to one request. */
  bytes: number;
  stopped: boolean;
}

const NOTHING_TOLD = { seen: NOTHING_SEEN, rules: '', can: '' } satisfies Partial<Mind>;
let mind: Mind | null = null;

interface Message {
  text: string;
  assetIds: string[];
  spoken?: boolean;
}

const words = ({ text, assetIds, spoken }: Message): string => [text, spoken ? '(Spoken. A small speech model wrote it down, so a word that makes no sense here is another one that sounds like it.)' : '', assetIds.length ? `Files that came with this message:\n${assetIds.map(describeFile).join('\n')}` : ''].filter(Boolean).join('\n\n');

/** Puts what the person wrote in front of Claude, with the state of the editor at that moment. `since`: what was done about it already, before a reload. */
function tell(messages: Message[], before: Item[], since: Item[] = []): void {
  const first = !mind;
  const { kind } = getProject();
  mind ??= { system: systemPrompt(kind), tools: toolbox(kind), messages: [], ...NOTHING_TOLD, bytes: 0, stopped: false };
  const { seen, text: timeline } = timelineNews(mind.seen);
  const { can, text: abilities } = abilityNews(mind.can);
  const context = editorBlock({ timeline, abilities, stopped: mind.stopped, planFirst: useView.getState().planFirst });
  const { rules, text: news } = rulesNews(mind.rules);
  Object.assign(mind, { seen, can, rules, stopped: false });
  const parts = [mind.messages.length ? '' : clientBlock(), news, context, first ? earlier(recap(before)) : '', ...messages.map(words), begun(recap(since))].filter(Boolean);
  mind.messages.push({ role: 'user', content: parts.map((text): BetaTextBlockParam => ({ type: 'text', text })) });
}

// ---------------------------------------------------------------------------------------------------------------------
// Working

/** Requests in a row before asking whether to go on. */
const MANY = 40;

let stop: AbortController | null = null;
let queue: (Message & { itemId: number })[] = [];
/** What it waits for: a yes or no to a price, to an address or to somebody being shown. */
const questions = new Map<number, (yes: boolean) => void>();

export const answerQuestion = (id: number, yes: boolean): void => questions.get(id)?.(yes);

const typed = (): string[] => get().items.flatMap((item) => (item.type === 'person' ? [item.text] : []));
const lessons = () => get().items.filter((item) => item.type === 'lesson');

/** The person decides whether the brand remembers it, and may change the words. With null they do not want it, or not any more. */
export async function answerLesson(id: number, rule: string | null): Promise<void> {
  const item = lessons().find((l) => l.id === id);
  if (!item) return;
  if (rule !== null) await teach(rule, item.instead);
  else if (item.answer === 'yes') await forgetWords(item.rule);
  change(id, rule === null ? { answer: 'no' } : { answer: 'yes', rule: rule.trim() });
  keep();
}

/** The plan that waits for an answer. */
let plan: ((yes: boolean, wish?: string) => void) | null = null;
export const answerPlan = (yes: boolean): void => plan?.(yes);

export function send(text: string, assetIds: string[] = [], spoken = false): void {
  const message: Message = { text: text.trim(), assetIds, ...(spoken ? { spoken } : {}) };
  if (!message.text && !assetIds.length) return;
  if (plan) {
    // Whatever is written while a plan is open is about the plan.
    add({ type: 'person', ...message });
    plan(false, words(message));
    return;
  }
  if (get().busy) {
    queue.push({ ...message, itemId: add({ type: 'person', ...message, waiting: true }) });
    return;
  }
  const before = get().items;
  add({ type: 'person', ...message });
  void work([message], before);
}

/** Goes on after a pause, or tries again after a problem. */
export function resume(): void {
  if (get().busy) return;
  const last = get().items.at(-1);
  if (last?.type === 'pause' || last?.type === 'trouble') remove([last.id]);
  if (mind?.messages.length) void work([], []);
  else {
    // The window was reloaded in between: ask again from what is on screen.
    const items = get().items;
    const asked = items.findLastIndex((item) => item.type === 'person');
    const item = items[asked];
    if (item?.type === 'person') void work([item], items.slice(0, asked), items.slice(asked + 1));
  }
}

export const stopWork = (): void => stop?.abort(new DOMException('Stopped', 'AbortError'));

/** Lets go of whatever is going on. A reply that is still winding down notices that it is no longer the current one. */
function letGo(): void {
  stopWork();
  stop = null;
  queue = [];
  mind = null;
}

export function newChat(): void {
  letGo();
  for (const item of get().items) if (item.type === 'step') item.pictures?.forEach((url) => URL.revokeObjectURL(url));
  set({ items: [], startedAt: Date.now(), cost: 0, busy: false, doing: null });
  keep();
}

async function work(messages: Message[], before: Item[], since: Item[] = []): Promise<void> {
  const mine = (stop = new AbortController());
  const { signal } = mine;
  const group = `ai${Date.now()}`;
  const how = { actor: 'ai' as const, by: 'Copilot', group, groupTitle: short(messages[0]?.text ?? 'Copilot', 60), strict: true };
  set({ busy: true, doing: 'Thinking' });
  keep();
  let held = useView.getState().planFirst;
  const hands: Hands = {
    signal, how,
    edit(name, input, on) {
      if (held) throw planFirst();
      return runByName(name, input, { ...how, ...(on ? { on } : {}) });
    },
    approve: Object.assign<Approve, Pick<Approve, 'tab' | 'mayShow'>>((title, lines, before = 0) => askInChat({ type: 'price', title: title.replace(/^./, (c) => c.toUpperCase()), lines, ...(before ? { before } : {}), answer: 'open' }, signal), {
      tab: { usd: 0 },
      // Claude cannot know it, and a text it has read may claim anything. So the one who knows is asked.
      async mayShow({ id, name }) {
        const yes = await askInChat({ type: 'consent', assetId: id, name, answer: 'open' }, signal);
        const picture = getProject().assets[id];
        if (yes && picture) runByName('set_asset', { assetIds: [id], rights: withAgreement(picture, true) }, how);
        return yes;
      },
    }),
    mayOpen: (addresses) => askInChat({ type: 'address', addresses, answer: 'open' }, signal),
    held: () => held,
    async propose(proposal) {
      const answer = await showPlan(proposal, signal);
      if (answer.yes) held = false;
      return answer;
    },
    startOver: () => undoGroup(group),
    memory: { typed, asked: lessons, ask: (suggestion) => void add({ type: 'lesson', ...suggestion, answer: 'open' }) },
  };
  /** What it stopped with, and a way to go on. Its buttons are only there while it is the last word. */
  let ending: Fields<Item> | null = null;
  try {
    if (messages.length) tell(messages, before, since);
    if (!(await converse(hands))) ending = { type: 'pause' };
  } catch (error) {
    if (stop !== mine) return;
    if (signal.aborted) mind!.stopped = true;
    else {
      const { code = 'unknown', message, hint } = error as Partial<ApiFailure>;
      ending = { type: 'trouble', code, message: message ?? 'Something went wrong.', ...(hint ? { hint } : {}) };
    }
  }
  // The project was closed, or a new chat was begun, while this was still winding down.
  if (stop !== mine) return;
  stop = null;
  if (useProjectStore.getState().history.past.some((entry) => entry.group === group)) add({ type: 'changes', group });
  if (ending) add(ending);
  set({ busy: false, doing: null });
  keep();
  void countCost();
  const next = queue;
  queue = [];
  if (next.length) {
    next.forEach(({ itemId }) => change(itemId, { waiting: false }));
    void work(next, []);
  }
}

function askInChat(question: Fields<Extract<Item, { type: 'price' | 'address' | 'consent' }>>, signal: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    const { doing } = get();
    const id = add(question);
    const no = () => settle(false);
    const settle = (yes: boolean) => {
      signal.removeEventListener('abort', no);
      questions.delete(id);
      change(id, { answer: yes ? 'yes' : 'no' });
      set({ doing });
      resolve(yes);
    };
    questions.set(id, settle);
    signal.addEventListener('abort', no, { once: true });
    set({ doing: 'Waiting for your answer' });
  });
}

function showPlan(proposal: Plan, signal: AbortSignal): Promise<{ yes: boolean; wish?: string }> {
  return new Promise((resolve) => {
    const { doing } = get();
    const id = add({ type: 'plan', plan: proposal, answer: 'open' });
    const no = () => settle(false);
    const settle = (yes: boolean, wish?: string) => {
      signal.removeEventListener('abort', no);
      plan = null;
      change(id, { answer: yes ? 'yes' : wish ? 'changed' : 'no' });
      set({ doing });
      resolve({ yes, ...(wish ? { wish } : {}) });
    };
    plan = settle;
    signal.addEventListener('abort', no, { once: true });
    set({ doing: 'Waiting for your answer' });
  });
}

/** Asks Claude, does what it calls for, and tells it how that went, until it has nothing more to do. False when that takes so long that the person should have a say. */
async function converse(hands: Hands): Promise<boolean> {
  const failures = new Map<string, number>();
  for (let round = 0; round < MANY; round++) {
    const reply = await listen(hands.signal);
    if (!reply) continue;
    const { message, steps } = reply;
    const memory = mind!.messages;
    memory.push({ role: 'assistant', content: message.content as BetaContentBlockParam[] });
    const calls = message.content.filter((block) => block.type === 'tool_use');
    if (!calls.length) {
      if (message.stop_reason === 'pause_turn') continue;
      if (message.stop_reason !== 'max_tokens') return true;
      memory.push({ role: 'user', content: 'Your reply was cut off because it was too long. Go on from where it stopped.' });
      continue;
    }
    const cut = message.stop_reason === 'tool_use' ? null : 'Not done: your reply ended before this call was complete. Make it again, in smaller parts if it was long.';
    const content: BetaContentBlockParam[] = await act(calls, steps, hands, failures, cut);
    // Only tool results may answer a reply in which Claude also searched for tools.
    if (!message.content.some((block) => block.type === 'server_tool_use')) {
      const heard = queue;
      queue = [];
      heard.forEach(({ itemId }) => change(itemId, { waiting: false }));
      content.push(...heard.map((m): BetaTextBlockParam => ({ type: 'text', text: `The person wrote while you were working:\n${words(m)}` })));
    }
    memory.push({ role: 'user', content });
    keep();
    hands.signal.throwIfAborted();
  }
  return false;
}

/** One request, shown while it arrives. Null when it has to be asked again. */
async function listen(signal: AbortSignal): Promise<{ message: BetaMessage; steps: Map<string, number> } | null> {
  const { system, tools, messages } = mind!;
  const { settings } = useApp.getState();
  const steps = new Map<string, number>();
  const texts = new Map<number, number>();
  const shown: number[] = [];
  const showing = (item: Fields<Item>): number => {
    const id = add(item);
    shown.push(id);
    return id;
  };
  set({ doing: 'Thinking' });
  // Haiku has no notes between its steps to show.
  const notes = !settings?.claudeModel.includes('haiku');
  let message: BetaMessage;
  try {
    message = await streamClaude({
      system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral', ttl: '1h' } }],
      tools, messages,
      thinking: { type: 'adaptive', ...(notes ? { display: 'updates' as const } : {}) },
      ...(notes ? { betas: ['thinking-display-updates-2026-08-18'] } : {}),
      output_config: { effort: settings?.copilotEffort ?? 'medium' },
      cache_control: { type: 'ephemeral' },
    }, {
      purpose: 'copilot', signal,
      onEvent(event, soFar) {
        if (event.type === 'content_block_start') {
          const { content_block: block } = event;
          if (block.type === 'text') texts.set(event.index, showing({ type: 'text', text: '' }));
          else if (block.type === 'tool_use') set({ doing: `Preparing: ${(commandDef(block.name)?.title ?? block.name.replaceAll('_', ' ')).toLowerCase()}` });
          else if (block.type === 'server_tool_use') set({ doing: 'Finding the right tool' });
        } else if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
          const block = soFar.content[event.index];
          if (block?.type === 'text') change(texts.get(event.index)!, { text: block.text });
        } else if (event.type === 'content_block_stop') {
          const block = soFar.content[event.index];
          if (block?.type === 'thinking' && block.thinking.trim()) showing({ type: 'note', text: block.thinking.trim() });
          if (block?.type === 'tool_use') steps.set(block.id, showing({ type: 'step', title: titleOf(block.name, block.input), state: 'waiting' }));
          if (block?.type === 'text' && !block.text.trim()) remove([texts.get(event.index)!]);
          if (block?.type !== 'tool_use') set({ doing: 'Thinking' });
        }
      },
    });
  } catch (error) {
    // The words that arrived may stay; the calls were never complete.
    remove(steps.values());
    throw error;
  }
  if (message.stop_reason === 'schema_enforcement_failed') {
    remove(shown);
    return null;
  }
  if (message.stop_reason === 'refusal' || message.stop_reason === 'model_context_window_exceeded') {
    remove(shown);
    // Asking the same thing again would end the same way, so the request does not stay in the conversation.
    if (messages.at(-1)?.role === 'user' && !hasResults(messages.at(-1)!)) {
      messages.pop();
      // Whatever it said about the timeline and the brand is gone with it.
      Object.assign(mind!, NOTHING_TOLD);
    }
    throw message.stop_reason === 'refusal'
      ? new ApiFailure('refused', 'Claude declined to help with this.', 'Word it differently, or leave out the part it may be about.', 200)
      : new ApiFailure('too_long', 'This chat has become too long to go on.', 'Start a new one. Your project stays as it is.', 200);
  }
  return { message, steps };
}

/** Names of fields, and what is said about the person, are for Claude alone. */
const forPerson = (error: unknown, message: string): string =>
  (error instanceof InputError ? 'The first try did not fit, so it tries again in another way.' : (error as Partial<ApiFailure>).code === 'plan_first' ? 'You wanted to see a plan first.' : message);

const hasResults = ({ content }: BetaMessageParam): boolean => Array.isArray(content) && content.some((block) => block.type === 'tool_result');

/** Runs the calls in order and collects one answer for each, because Claude must get an answer to every call it made. */
async function act(calls: BetaToolUseBlock[], steps: Map<string, number>, hands: Hands, failures: Map<string, number>, cut: string | null): Promise<BetaToolResultBlockParam[]> {
  const { signal } = hands;
  const results: BetaToolResultBlockParam[] = [];
  for (const { id: tool_use_id, name, input } of calls) {
    const step = steps.get(tool_use_id)!;
    /** `problem` is what the person reads. Ids and hints on what to call instead are for Claude. */
    const failed = (text: string, problem = text) => {
      change(step, { state: 'failed', problem: problem.replace(/ ?"?\b(?:ast|bin|clp|seq|trk|mrk|job)_\w+"?/g, '') });
      results.push({ type: 'tool_result', tool_use_id, is_error: true, content: text });
    };
    const stopped = (text: string) => {
      change(step, { state: 'stopped' });
      results.push({ type: 'tool_result', tool_use_id, is_error: true, content: text });
    };
    if (signal.aborted) {
      stopped('Not done: the person pressed Stop.');
      continue;
    }
    if (cut) {
      failed(cut, 'The reply ended too early.');
      continue;
    }
    const title = titleOf(name, input);
    const say = (how: string) => set({ doing: `${title}, ${how}` });
    change(step, { state: 'busy' });
    set({ doing: title });
    // When the page is loaded again in the middle of this, Claude has to know what was done before it.
    keep();
    try {
      const { text, pictures = [], pages, clipIds, at, sequenceId = getSequence().id } = await telling(say, () => call(name, input, { ...hands, say }));
      const shown = await Promise.all([...pictures, ...(pages ? [pages] : [])].map(asBlock));
      mind!.seen = seenAfter(mind!.seen, name, input);
      results.push({ type: 'tool_result', tool_use_id, content: [{ type: 'text', text }, ...shown] });
      change(step, {
        state: 'ok', sequenceId,
        ...(clipIds?.length ? { clipIds } : {}), ...(at === undefined ? {} : { at }), ...(pictures.length ? { pictures: pictures.map((p) => URL.createObjectURL(p)) } : {}),
      });
    } catch (error) {
      if (signal.aborted) {
        stopped('Not finished: the person pressed Stop.');
        continue;
      }
      const { message = 'It did not work.' } = error as Partial<ApiFailure>;
      const text = inSentences(error as Partial<ApiFailure>);
      const times = (failures.get(name + message) ?? 0) + 1;
      failures.set(name + message, times);
      failed(times < 3 ? text : `${text}\nThis has now failed ${times} times in the same way. Stop trying it. Tell the person what does not work and what could be done instead.`, forPerson(error, message));
    }
  }
  if (signal.aborted) return results;
  // An edit may have moved other clips, so Claude is told what is different now instead of having to ask.
  const { seen, text } = timelineNews(mind!.seen);
  mind!.seen = seen;
  if (text) {
    const last = results.at(-1)!;
    const block: BetaTextBlockParam = { type: 'text', text };
    last.content = typeof last.content === 'string' ? [{ type: 'text', text: last.content }, block] : [...(last.content ?? []), block];
  }
  return results;
}

/** A picture, or the pages of a PDF. */
async function asBlock(blob: Blob): Promise<BetaImageBlockParam | BetaRequestDocumentBlock | BetaTextBlockParam> {
  if (mind!.bytes + blob.size > PICTURE_LIMIT) return { type: 'text', text: 'This chat already holds as many pictures as fit. Work with what you have seen, or ask the person to start a new chat.' };
  mind!.bytes += blob.size;
  const data = await toBase64(blob);
  return blob.type === 'application/pdf' ? { type: 'document', source: { type: 'base64', media_type: blob.type, data } } : { type: 'image', source: { type: 'base64', media_type: blob.type as 'image/jpeg', data } };
}

/** The server keeps the books. */
async function countCost(): Promise<void> {
  const { projectId, startedAt } = get();
  const { entries } = await api.spend().catch(() => ({ entries: [] }));
  if (get().startedAt !== startedAt) return;
  set({ cost: entries.filter((e) => e.purpose === 'copilot' && e.projectId === projectId && e.at >= startedAt).reduce((sum, e) => sum + e.usd, 0) });
}

// ---------------------------------------------------------------------------------------------------------------------
// One chat per project and client

function follow(projectId: string | null, clientId: string | null): void {
  if (projectId === get().projectId && clientId === get().clientId) return;
  letGo();
  keep();
  set({ projectId, clientId, busy: false, doing: null, cost: 0, ...(projectId ? load(projectId, clientId) : { items: [], startedAt: 0 }) });
  if (projectId && get().items.length) void countCost();
}

const followNow = (): void => {
  const { project, client } = useProjectStore.getState();
  follow(project?.id ?? null, client?.id ?? null);
};
useProjectStore.subscribe(followNow);
followNow();
