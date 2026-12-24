/** What was recorded for the lines of an ad: which takes there are of each line, and putting them on the cards. Free, and without any key. */
import { findTakes, isSilent, mayHoldTakes, type AdScript, type AdWorkspace, type Asset, type LineTake, type Project, type ScriptLine, type Transcripts } from '@cutroom/core';
import { create } from 'zustand';
import { mayTalk } from '../../../editor/paper/lines';
import { plural } from '../../../lib/format';
import { onlyQuiet } from '../../../record';
import { toast } from '../../../state/app';
import { getProject, run, useProject, useProjectStore } from '../../../state/project';
import { sourceOf } from '../craft/match';
import { oneStep, openScript, pickedHooks, useOpen } from '../state';
import { cardOfBeat, cardOfHook, setCard, type Card } from './card';
import { isFilmed } from './film';

/** The lines that are heard in the test. With hooks in it, the script's own opening never runs. */
function cardsOf(ad: AdWorkspace, script: AdScript | null): Card[] {
  const hooks = pickedHooks(ad);
  const silent = script !== null && isSilent(script);
  return [...hooks.map((h) => cardOfHook(ad, h, silent)), ...(script?.beats ?? []).slice(hooks.length ? 1 : 0).map((b) => cardOfBeat(script!, b))].filter((c) => c.vo.trim());
}

let known: { from: unknown[]; found: ReadonlyMap<string, LineTake[]> }[] = [];

/**
 * Kept until a word of the script or a recording changes, because hours of talk take a moment to go through. Two at once: a card that is not in the test
 * looks for its own line as well.
 */
function takesIn(project: Project, transcripts: Transcripts, lines: ScriptLine[]): ReadonlyMap<string, LineTake[]> {
  const from = [lines.map((l) => `${l.id} ${l.text}`).join('\n'), project.assets, transcripts, project.fixes, project.brand, project.people, project.voices];
  const now = known.find((k) => k.from.every((part, i) => part === from[i])) ?? { from, found: findTakes(project, transcripts, lines) };
  known = [now, ...known.filter((k) => k !== now)].slice(0, 2);
  return now.found;
}

const asLines = (cards: readonly Card[]): ScriptLine[] => cards.map(({ id, vo }) => ({ id, text: vo }));

/** The takes of every line in the test, and of `card` when it is not part of it. The best one comes first. */
export function useRecorded(card?: Card): ReadonlyMap<string, LineTake[]> {
  const project = useProject((p) => p);
  const transcripts = useProjectStore((s) => s.transcripts);
  const script = openScript(project.ad, useOpen((s) => s.scriptId));
  const cards = cardsOf(project.ad, script);
  return takesIn(project, transcripts, asLines(card && !cards.some((c) => c.id === card.id) ? [...cards, card] : cards));
}

const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.4;
export const isUsed = (card: Card, { assetId, start }: LineTake): boolean =>
  (isFilmed(card) && card.assetId === assetId && near(card.sourceIn, start)) || (card.voAssetId === assetId && card.voPart?.assetId === assetId && near(card.voPart.start, start));

/** Puts a take on its card: the shot with its own sound, or only its voice over the picture that is there. */
export function chooseRecorded(card: Card, { assetId, start, end, next }: LineTake, as: 'shot' | 'voice'): void {
  const step = oneStep('Choose a take');
  if (as === 'voice') setCard(card, { voAssetId: assetId, voPart: { assetId, start, end } }, step);
  else setCard(card, { assetId, sourceIn: start, sourceOut: end, sourceNext: next ?? null, voAssetId: assetId, source: sourceOf(getProject().assets[assetId]!), jobId: null }, step);
}

/** Recordings in which somebody may say a line, with and without their words. */
export function recordings(assets: Readonly<Record<string, Asset>>, transcripts: Transcripts): { heard: Asset[]; unheard: Asset[] } {
  const all = Object.values(assets).filter((a) => mayHoldTakes(a) && mayTalk(a));
  return { heard: all.filter((a) => transcripts[a.id]?.words.length), unheard: all.filter((a) => !transcripts[a.id] && a.status === 'ready' && !onlyQuiet(a.duration, a.silences)) };
}

/** What is missing before takes can be looked for. */
export function lacksTakes({ ad, assets }: Project, transcripts: Transcripts, scriptId: string | null): string | null {
  const script = openScript(ad, scriptId);
  if (!cardsOf(ad, script).length) return script && isSilent(script) ? 'Nobody speaks in this script, so there are no takes to look for.' : 'No line of the script is spoken. Write the script first.';
  const { heard, unheard } = recordings(assets, transcripts);
  return heard.length || unheard.length ? null : 'Nobody says anything in your library yet. Film the script, or import your recordings.';
}

/** Whether the storyboard asks to listen to recordings that nobody has written down yet. */
export const useListening = create<{ open: boolean }>(() => ({ open: false }));
export const askToListen = (open: boolean): void => useListening.setState({ open });

const named = (cards: readonly Card[]): string => (cards.length > 3 ? `${cards.slice(0, 3).map((c) => c.name).join(', ')} and ${cards.length - 3} more` : cards.map((c) => c.name).join(' and '));

/**
 * Gives every line in the test its best take, or asks to listen first when no recording has its words. A line that has a voice keeps it;
 * `instead` names those that get their take all the same.
 */
export function putTakes(instead?: readonly string[]): void {
  const project = getProject();
  const { transcripts } = useProjectStore.getState();
  const cards = cardsOf(project.ad, openScript(project.ad, useOpen.getState().scriptId)).filter((c) => !instead || instead.includes(c.id));
  const { heard, unheard } = recordings(project.assets, transcripts);
  if (!heard.length) return askToListen(true);
  const takes = takesIn(project, transcripts, asLines(cards));
  const more = unheard.length ? { action: { label: `Listen to ${plural(unheard.length, 'more recording')}`, run: () => askToListen(true) } } : {};
  if (!takes.size) {
    toast('None of these lines is said in your recordings.', { detail: 'They are found by their words. Check that this script is the one that was recorded, and that its lines are written the way they were said.', ...more });
    return;
  }
  const lines = run('find_takes', { ids: cards.map((c) => c.id), replace: instead !== undefined }, oneStep('Find the takes'))?.output.lines;
  if (!lines) return;
  const put = lines.filter((l) => l.used);
  const missing = cards.filter((c) => !takes.has(c.id));
  // A take that somebody chose is kept as well, and there is nothing to say about that.
  const kept = cards.filter((c) => lines.some((l) => l.id === c.id && l.kept) && !takes.get(c.id)!.some((t) => isUsed(c, t)));
  const [one, few] = [put.length === 1, kept.length === 1];
  toast(put.length ? `${plural(put.length, 'line')} ${one ? 'has its' : 'have their'} take.` : kept.length ? 'Every line that was recorded has a voice already.' : 'Every line that was recorded has its take already.', {
    tone: put.length ? 'ok' : 'info',
    detail: [
      missing.length && `Not found: ${named(missing)}.`, put.length && kept.length && `${named(kept)} ${few ? 'keeps the voice it has' : 'keep the voices they have'}.`,
      put.some((l) => l.others.length) && 'Other takes of a line are listed when you open its card.',
    ].filter(Boolean).join(' '),
    ...(kept.length ? { action: { label: `Use the ${few ? 'take' : 'takes'} ${put.length ? 'there too' : 'instead'}`, run: () => putTakes(kept.map((c) => c.id)) } } : missing.length ? more : {}),
  });
}
