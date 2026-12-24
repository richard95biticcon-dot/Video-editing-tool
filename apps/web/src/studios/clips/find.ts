/** Looks for moments, with Claude or with the finder on this computer, and puts them on the list as they turn up. */
import { CLAUDE_MODELS, type ClipCandidate } from '@cutroom/core';
import { create } from 'zustand';
import { ask } from '../../ai/claude';
import { ApiFailure } from '../../lib/api';
import { plural } from '../../lib/format';
import { showError, toast, useApp } from '../../state/app';
import { gestureActive, getProject, run, useProjectStore, type RunOptions } from '../../state/project';
import { cutNow, secondsToRead } from './cuts';
import { findLocally, usualCount } from './finder';
import { fromPicked, partsOf, replaces, stretchOf, type Found, type Line } from './moments';
import { FIND_SYSTEM, findPrompt, findSchema, readPicked, type Search } from './prompts';
import { readLines, setClips, useClips } from './state';

export type Finder = 'claude' | 'local';

/** Roughly what a search with Claude costs, in dollars: every word is read once, and a few lines are written about each moment. */
export function searchCost(lines: Line[], count: number): number {
  const id = useApp.getState().settings?.claudeModel;
  const { input, output } = CLAUDE_MODELS.find((m) => m.id === id) ?? CLAUDE_MODELS[0];
  const parts = partsOf(lines).length;
  const words = lines.reduce((n, l) => n + l.words, 0);
  return ((words * 1.7 + parts * 3500) * input + (count * 300 + parts * 2500) * output) / 1e6;
}

export interface Look {
  by: Finder;
  /** Only this subject. */
  subject?: string;
  /** Others that work like this one. */
  like?: ClipCandidate;
  /** Drops what was suggested before and not kept. */
  fresh?: boolean;
  count?: number;
}

interface Searching {
  assetId: string;
  by: Finder;
  /** Parts of a long recording that have been read. */
  done: number;
  parts: number;
  found: number;
  stop: () => void;
}
export const useSearch = create<{ now: Searching | null }>(() => ({ now: null }));

/** How many are looked for when nobody said a number. */
const usual = (assetId: string): number => {
  const project = getProject();
  return usualCount(secondsToRead(project.assets[assetId]!, cutNow(project)));
};
const mine = (assetId: string): ClipCandidate[] => getProject().clip.candidates.filter((c) => c.assetId === assetId);

let turn = 0;

/** Adds what is found, one at a time, all in one undo step. Waits while something is being dragged, or it would end the drag. */
function collector(assetId: string, by: Finder) {
  const options: RunOptions = { actor: by === 'claude' ? 'ai' : 'human', group: `find ${++turn}`, groupTitle: 'Find moments' };
  const projectId = getProject().id;
  const waiting: Found[] = [];
  let added = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let settled = () => {};
  const flush = () => {
    clearTimeout(timer);
    if (useProjectStore.getState().project?.id !== projectId) waiting.length = 0;
    else if (gestureActive()) timer = setTimeout(flush, 150);
    else {
      for (const found of waiting.splice(0)) {
        const gone = replaces(found, mine(assetId));
        if (!gone) continue;
        if (gone.length) run('remove_ideas', { ids: gone }, options);
        const made = run('add_candidates', { assetId, candidates: [found] }, options)?.output.candidates[0];
        if (!made) continue;
        added += 1 - gone.length;
        useSearch.setState(({ now }) => ({ now: now && { ...now, found: added } }));
        const { chosen } = useClips.getState();
        if (!chosen || gone.includes(chosen)) setClips({ chosen: made.id });
      }
    }
    if (!waiting.length) settled();
  };
  return {
    options,
    add: (found: Found[]) => {
      waiting.push(...found);
      flush();
    },
    /** Resolves with the number of moments that were added. */
    done: () => new Promise<number>((resolve) => {
      settled = () => resolve(added);
      flush();
    }),
  };
}

async function askClaude(assetId: string, lines: Line[], look: Look, signal: AbortSignal, add: (found: Found[]) => void): Promise<void> {
  const { clip, assets, brand } = getProject();
  const parts = partsOf(lines);
  const words = lines.reduce((n, l) => n + l.words, 0);
  const count = look.count ?? usual(assetId);
  const { minSeconds, maxSeconds } = clip.recipe;
  const taken = mine(assetId).flatMap((c) => stretchOf(lines, c) ?? []);
  const inside = look.like && stretchOf(lines, look.like);
  const search: Search = {
    count, minSeconds, maxSeconds, taken, ...(look.subject ? { subject: look.subject } : {}),
    ...(look.like && inside ? { like: { title: look.like.title, why: look.like.why, text: lines.slice(inside.from, inside.to + 1).map((l) => l.text).join(' ') } } : {}),
  };
  useSearch.setState(({ now }) => ({ now: now && { ...now, parts: parts.length } }));

  const read = async (index: number) => {
    const part = parts[index]!;
    // Each part gets its share of the total, and one more: the good ones are rarely spread evenly.
    const share = parts.length === 1 ? count : Math.ceil((count * lines.slice(part.from, part.to + 1).reduce((n, l) => n + l.words, 0)) / words) + 1;
    let seen = 0;
    const take = (items: unknown[]) => {
      // A second attempt starts from its first item again.
      if (items.length < seen) seen = 0;
      add(items.slice(seen).flatMap((item) => {
        const picked = readPicked(item);
        return (picked && fromPicked(picked, lines, { minSeconds, maxSeconds })) ?? [];
      }));
      seen = items.length;
    };
    const { moments } = await ask({
      purpose: 'clip-moments', system: FIND_SYSTEM, schema: findSchema, signal, onItems: take,
      prompt: findPrompt({ name: assets[assetId]!.name, topic: clip.topic, brand }, lines, part, { number: index + 1, of: parts.length }, { ...search, count: share }),
    });
    take(moments);
    useSearch.setState(({ now }) => ({ now: now && { ...now, done: now.done + 1 } }));
  };
  // Two at a time: the list fills quickly, and a long recording does not run into the vendor's rate limit.
  let next = 0;
  const work = async (): Promise<void> => {
    while (next < parts.length) await read(next++);
  };
  await Promise.all([work(), work()]);
}

/** Needs a transcript. Says itself what went wrong. */
export async function findMoments(assetId: string, look: Look): Promise<void> {
  useSearch.getState().now?.stop();
  const control = new AbortController();
  const now: Searching = { assetId, by: look.by, done: 0, parts: 1, found: 0, stop: () => control.abort() };
  useSearch.setState({ now });
  const { options, add, done } = collector(assetId, look.by);
  const over = () => useSearch.setState((s) => (s.now?.stop === now.stop ? { now: null } : {}));
  const projectId = getProject().id;
  const leave = useProjectStore.subscribe((s) => s.project?.id !== projectId && now.stop());
  try {
    const lines = await readLines(assetId);
    if (!lines.length) throw new ApiFailure('invalid', 'Nobody speaks in this recording.', 'Clips are found by what is said. Pick another recording, or mark moments by hand.', 422);
    if (look.fresh) {
      const old = mine(assetId).filter((c) => c.status === 'suggested' || c.status === 'rejected').map((c) => c.id);
      if (old.length) run('remove_ideas', { ids: old }, options);
      setClips({ chosen: null, show: 'open' });
    }
    if (look.by === 'claude') await askClaude(assetId, lines, look, control.signal, add);
    else {
      const { minSeconds, maxSeconds } = getProject().clip.recipe;
      const subject = look.subject ?? (look.like ? textOfMoment(lines, look.like) : undefined);
      // Asks for more than are wanted, because those already on the list are found again.
      const count = look.count ?? usual(assetId);
      const found = findLocally(lines, { minSeconds, maxSeconds, count: count + mine(assetId).length, ...(subject ? { about: subject } : {}) });
      const fresh = found.filter((f) => replaces(f, mine(assetId)));
      add(fresh.slice(0, count));
    }
    const added = await done();
    over();
    if (!added) nothing(look);
  } catch (error) {
    over();
    if (control.signal.aborted) return;
    const { code, message, hint } = error as Partial<ApiFailure>;
    if (look.by === 'claude' && code !== 'no_key' && code !== 'invalid') {
      toast(message ?? 'Claude could not read the recording.', { tone: 'error', ...(hint ? { detail: hint } : {}), action: { label: 'Use the finder here', run: () => void findMoments(assetId, { ...look, by: 'local', fresh: false }) } });
    } else showError(error);
  } finally {
    leave();
  }
}

function textOfMoment(lines: Line[], moment: ClipCandidate): string {
  const inside = stretchOf(lines, moment);
  return inside ? lines.slice(inside.from, inside.to + 1).map((l) => l.text).join(' ') : moment.title;
}

function nothing({ by, subject, like }: Look): void {
  const { minSeconds, maxSeconds } = getProject().clip.recipe;
  if (subject) toast(`Nothing about "${subject}" was found.`, { detail: by === 'local' ? 'The finder here only matches words. Try another word for it.' : 'Try saying it in another way.' });
  else if (like) toast('No other moment like this one was found.');
  else toast('Nothing new was found.', { detail: `Clips run ${plural(minSeconds, 'second')} to ${maxSeconds}. Other lengths may turn up more, and you can mark a moment yourself in the transcript.` });
}
