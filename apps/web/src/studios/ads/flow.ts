/** What the main button of each step does, with the library of this app or with Claude. */
import { ASPECTS, beatTimes, isSilent, type AdAngle, type AdHook, type AdScript, type AdWorkspace, type Asset, type BeatSource, type ModelInfo, type Project, type Range, type ScriptBeat } from '@cutroom/core';
import { getAngle, nobodySpeaks, type AdStructure, type HookFamily } from '@cutroom/core/marketing';
import { create } from 'zustand';
import { awaitTranscripts, comingTranscripts, ensureFaces } from '../../ai/actions';
import { spokenBefore } from '../../ai/dub';
import { makeMany, modelsFor, type MakeOptions, type MakeRequest } from '../../ai/generate';
import { plural } from '../../lib/format';
import { currentRoute } from '../../lib/router';
import { showError, toast } from '../../state/app';
import { perProject } from '../../state/perProject';
import { fetchTranscript, getProject, run, runTogether, useProjectStore, type RunOptions } from '../../state/project';
import { waitsFor } from '../../state/tasks';
import { fitAngles, premiseFor, proofFor, type AngleFit } from './craft/angles';
import type { Combination } from './craft/due';
import type { Facts } from './craft/facts';
import { suggestTest, varyFromLibrary, writeHooks, type Direction, type HookDraft } from './craft/hooks';
import { EFFORT, framesFrom, needOf, type Frame, type Need } from './craft/makeable';
import { fillPictures, onlyStills } from './craft/match';
import { angleOfMost, leadingShape } from './craft/plan';
import { emptyScript, fitStructures, lengthFor, otherLines, paceOf, reviewShown, sourceForShot, timeFor, writeScript, type BeatDraft, type StructureFit } from './craft/script';
import type { fitTo } from './craft/timing';
import { isEarlierVoice } from './craft/voices';
import { cardOfBeat, cardOfHook, follow, isBeingSpoken, isMaking, setCard, type Card as StoryCard } from './media/card';
import { pictureRequest, voiceNow, voiceRequest } from './media/requests';
import { asChosen } from './media/shotModels';
import { angleOf, bestWriter, contextFor, doing, factsFor, getAd, oneStep, openScript, pickedAngles, pickedHooks, scoreIn, setOpen, useOpen, type By, type Tools } from './state';
import { anglesCost, askForAngles, type AngleWish } from './writer/angles';
import { askForHooks, askForVariations, askForVerdicts, DIRECTIONS, hooksCost, variationsCost, verdictsCost, type HookWish } from './writer/hooks';
import { askForScript, askForVersions, scriptCost, versionsCost, type ScriptWish, type Version, type VersionWish } from './writer/script';
import { askForShots, footageList, shotsCost, type WantedShot } from './writer/storyboard';

// ---------------------------------------------------------------------------------------------------------------------
// Angles

/** Takes an angle of the library into the project, or picks it again when it is there already. */
export function pickFit(fit: AngleFit, options?: RunOptions): string | null {
  const ad = getAd();
  const known = ad.angles.find((a) => a.patternId === fit.pattern.id);
  if (known) {
    run('set_angle', { angleId: known.id, picked: true }, options);
    return known.id;
  }
  const facts = factsFor(ad);
  const made = run('add_angles', { angles: [{ patternId: fit.pattern.id, title: fit.pattern.name, premise: premiseFor(fit.pattern.id, facts), audienceId: ad.product.audiences[0]?.id ?? null, awareness: fit.stage, proof: proofFor(fit), picked: true }] }, options);
  return made?.output.angles[0]?.id ?? null;
}

/** The angles to work with. When none is picked, the one that fits best is, so that nobody has to stop here. */
function settleAngles(options: RunOptions): AdAngle[] {
  const ad = getAd();
  if (!pickedAngles(ad).length) {
    const [first] = ad.angles;
    const best = fitAngles(factsFor(ad))[0];
    if (first) run('set_angle', { angleId: first.id, picked: true }, options);
    else if (best?.ready) pickFit(best, options);
  }
  return pickedAngles(getAd());
}

const angleWish = (wish: string): AngleWish => {
  const project = getProject();
  return { project, stage: factsFor(project.ad).awareness, count: 5, ...(wish ? { wish } : {}) };
};
/** Prices in this file are what Claude costs for the job of the same name, roughly, in dollars. They stand on the button that starts it. */
export const anglesPrice = (): number => anglesCost(angleWish(''));

export const thinkOfAngles = (wish = ''): Promise<boolean> => doing('angles', 'Claude is looking for angles', async ({ signal, count }) => {
  const step = oneStep('Think of angles', 'claude');
  let n = 0;
  await askForAngles(angleWish(wish), {
    signal,
    onAngle: (angle) => {
      run('add_angles', { angles: [angle] }, step);
      count(++n);
    },
  });
  if (!n) toast('No new angles came back.', { detail: 'Add more about the product, or say what you are looking for.' });
});

// ---------------------------------------------------------------------------------------------------------------------
// Hooks

const familiesOf = (angle: AdAngle | null): HookFamily[] => getAngle(angle?.patternId ?? '')?.hookFamilies ?? [];
const asInput = ({ patternId, verbal, onScreen, visual, shotId }: HookDraft, angleId: string | null) => ({ angleId, patternId, verbal, onScreen, visual, shotId });

export function addHooks(drafts: HookDraft[], angleId: string | null, options?: RunOptions): string[] {
  return drafts.length ? (run('add_hooks', { hooks: drafts.map((d) => asInput(d, angleId)) }, options)?.output.hooks.map((h) => h.id) ?? []) : [];
}

/** What each hook still needs before it can be made, going by the files there are. */
export function needsNow({ ad, assets }: Pick<Project, 'ad' | 'assets'> = getProject(), transcripts = useProjectStore.getState().transcripts): Map<string, Need> {
  return new Map(ad.hooks.map((h) => [h.id, needOf(h, factsFor(ad, angleOf(ad, h.angleId)), { ad, assets }, transcripts)]));
}

/** Marks a first test when nobody has chosen one: the strongest, each from a different family, and those without a film crew before the others. */
export function suggestHooks(options: RunOptions, again = false): void {
  const ad = getAd();
  if (!ad.hooks.length || (pickedHooks(ad).length && !again)) return;
  const needs = needsNow();
  const chosen = new Set(suggestTest(ad.hooks, (h) => scoreIn(ad, h).total, (h) => EFFORT[needs.get(h.id)!]));
  for (const hook of ad.hooks) if (hook.picked !== chosen.has(hook.id)) run('set_hook', { hookId: hook.id, picked: chosen.has(hook.id) }, options);
}

/** First frames out of the files, for hooks whose line anybody can say, over any picture. Without ids: for all of them. */
export function framesNow(hookIds?: readonly string[]): Frame[] {
  const { ad, assets } = getProject();
  const needs = needsNow();
  return framesFrom(ad.hooks.filter((h) => (!hookIds || hookIds.includes(h.id)) && needs.get(h.id) === 'frame'), ad.hooks, { ad, assets }, useProjectStore.getState().transcripts);
}

/** Puts them where a first frame would have to be filmed. */
export function openWithFiles(hookIds?: readonly string[], options: RunOptions = oneStep('Open hooks with your files')): void {
  for (const { hookId, ...frame } of framesNow(hookIds)) run('set_hook', { hookId, ...frame, jobId: null }, options);
}

export interface HookOrder {
  by?: By;
  /** Per angle. */
  count?: number;
  /** Only for this one. Left out: for every picked angle. */
  angleId?: string | null;
  wish?: string;
  /** Only what can be made from the files there are. */
  fromFiles?: boolean;
}

const marks = (): string => pickedHooks(getAd()).map((h) => h.id).join();

const FOR_EACH = 8;
function anglesFor(angleId: string | null | undefined): (AdAngle | null)[] {
  const ad = getAd();
  const chosen = angleId === undefined ? pickedAngles(ad) : ad.angles.filter((a) => a.id === angleId);
  return chosen.length ? chosen : [null];
}
function hookWish(angle: AdAngle | null, count: number, { wish, fromFiles }: Pick<HookOrder, 'wish' | 'fromFiles'> = {}): HookWish {
  const project = getProject();
  return {
    project, angle, awareness: contextFor(project.ad, angle).awareness, count, existing: project.ad.hooks.map((h) => h.verbal), ...(wish ? { wish } : {}),
    ...(fromFiles ? { files: footageList(project, useProjectStore.getState().transcripts) } : {}),
  };
}

/** With the judging, which follows by itself. */
export function hooksPrice({ count = FOR_EACH, angleId, fromFiles = false }: HookOrder = {}): number {
  const wishes = anglesFor(angleId).map((angle) => hookWish(angle, count, { fromFiles }));
  return hooksCost(wishes) + verdictsCost(wishes);
}

export async function writeMoreHooks({ by = bestWriter(), count = FOR_EACH, angleId, wish = '', fromFiles = false }: HookOrder = {}): Promise<void> {
  const step = oneStep('Write hooks', by);
  settleAngles(step);
  const angles = anglesFor(angleId);
  if (by === 'library') {
    // Somebody who has photos and no film gets lines that a photo can carry, each with its picture.
    const stills = fromFiles || onlyStills(getProject());
    const added = angles.flatMap((angle) => {
      const ad = getAd();
      return addHooks(writeHooks(contextFor(ad, angle), angle, { count, families: familiesOf(angle), existing: ad.hooks.map((h) => h.verbal), free: stills }), angle?.id ?? null, step);
    });
    if (stills) openWithFiles(added, step);
    suggestHooks(step);
    if (!added.length) toast('The library has no more hooks for this.', { detail: 'Add facts to the product, pick another angle, or let Claude write new ones.' });
    return;
  }
  const fresh: string[] = [];
  const untouched = !pickedHooks(getAd()).length;
  const wrote = await doing('hooks', 'Claude is writing hooks', async ({ signal, count: tell }) => {
    let warm = () => {};
    const started = new Promise<void>((resolve) => { warm = resolve; });
    const write = (angle: AdAngle | null) => askForHooks(hookWish(angle, count, { wish, fromFiles }), {
      signal,
      onHook: (hook) => {
        warm();
        fresh.push(...addHooks([hook], angle?.id ?? null, step));
        tell(fresh.length);
      },
    });
    // The craft in front of every request is billed at a tenth of the price once the first reply has begun.
    const first = write(angles[0]!);
    await Promise.race([started, first]);
    await Promise.all([first, ...angles.slice(1).map(write)]);
  });
  if (fromFiles) openWithFiles(fresh, step);
  suggestHooks(step);
  if (wrote && !fresh.length) toast('Claude only wrote hooks that are there already.', { detail: 'Say in a few words what the new ones should be about, or pick another angle.' });
  if (!wrote || !fresh.length) return;
  const suggested = marks();
  await judgeHooks(fresh, step);
  // The first suggestion went by rules alone. A choice the person has made since then stands.
  if (untouched && marks() === suggested) suggestHooks(step, true);
}

/** Hooks by angle, because they are compared with their own kind. */
function groupsOf(hookIds: readonly string[]): { angle: AdAngle | null; hooks: AdHook[] }[] {
  const ad = getAd();
  const hooks = ad.hooks.filter((h) => hookIds.includes(h.id) && h.verbal.trim());
  return [...new Set(hooks.map((h) => h.angleId))].map((angleId) => ({ angle: angleOf(ad, angleId), hooks: hooks.filter((h) => h.angleId === angleId) }));
}

export const judgePrice = (hookIds: readonly string[]): number => verdictsCost(groupsOf(hookIds).map(({ angle, hooks }) => hookWish(angle, hooks.length)));

/** Lets Claude score hooks. */
export async function judgeHooks(hookIds: readonly string[], options?: RunOptions): Promise<void> {
  const step = options ?? oneStep('Judge hooks', 'claude');
  await doing('judge', 'Claude is judging the hooks', async ({ signal, count }) => {
    let n = 0;
    for (const { angle, hooks } of groupsOf(hookIds)) {
      await askForVerdicts(hookWish(angle, hooks.length), hooks, {
        signal,
        onVerdict: ({ hookId, score, note }) => {
          const now = getAd().hooks.find((h) => h.id === hookId);
          // Rewritten in the meantime: the verdict is about other words.
          if (!now || now.verbal !== hooks.find((h) => h.id === hookId)?.verbal) return;
          run('set_hook', { hookId, score, scoreNote: note }, step);
          count(++n);
        },
      });
    }
  });
}

export interface Proposals {
  /** What was asked for, to show above them. */
  title: string;
  drafts: HookDraft[];
}
/** Variations wait here until somebody takes them. They are not part of the project. */
export const useProposals = create<Record<string, Proposals>>(() => ({}));
perProject(useProposals);
const propose = (hookId: string, change: (now: Proposals) => Proposals) => useProposals.setState((s) => ({ [hookId]: change(s[hookId] ?? { title: '', drafts: [] }) }));

const VARIATIONS = 5;
export const varyPrice = (hook: AdHook): number => variationsCost(hookWish(angleOf(getAd(), hook.angleId), VARIATIONS), hook);

/** Takes one hook further, in one of five directions or the way the person asks. */
export async function varyHook(hook: AdHook, direction: Direction | null, wish = '', by: By = bestWriter()): Promise<void> {
  const ad = getAd();
  const angle = angleOf(ad, hook.angleId);
  const context = contextFor(ad, angle);
  const title = direction ? DIRECTIONS[direction].name : wish.trim();
  const existing = ad.hooks.map((h) => h.verbal);
  if (by === 'library') {
    if (!direction) return;
    propose(hook.id, () => ({ title, drafts: varyFromLibrary(hook, direction, context, angle, existing) }));
    return;
  }
  propose(hook.id, () => ({ title, drafts: [] }));
  await doing('vary', 'Claude is writing variations', ({ signal, count }) => {
    let n = 0;
    return askForVariations(hookWish(angle, VARIATIONS, { wish }), hook, direction, {
      signal,
      onHook: (draft) => {
        propose(hook.id, (p) => ({ ...p, drafts: [...p.drafts, draft] }));
        count(++n);
      },
    });
  }, hook.id);
}

export const dropProposal = (hookId: string, draft: HookDraft): void => propose(hookId, (p) => ({ ...p, drafts: p.drafts.filter((d) => d !== draft) }));

/** Adds proposals beside the hook they came from. */
export function addProposals(hook: AdHook, drafts: HookDraft[]): void {
  if (addHooks(drafts, hook.angleId, oneStep(drafts.length > 1 ? 'Add variations' : 'Add a variation')).length) for (const draft of drafts) dropProposal(hook.id, draft);
}

/** Puts a proposal in the hook's place. It keeps its number, its angle and its place in the test. */
export function takeProposal(hook: AdHook, draft: HookDraft): void {
  const { patternId, verbal, onScreen, visual, shotId } = draft;
  // The picture was chosen for the scene there was before.
  const scene = visual && visual !== hook.visual ? { assetId: null, sourceIn: 0, jobId: null } : {};
  run('set_hook', { hookId: hook.id, patternId, verbal, onScreen, visual: visual || hook.visual, shotId, score: null, scoreNote: '', ...scene }, oneStep('Use a variation'));
  dropProposal(hook.id, draft);
}

// ---------------------------------------------------------------------------------------------------------------------
// Script

export interface ScriptOrder {
  by?: By;
  structure?: AdStructure;
  seconds?: number;
  wish?: string;
  /** What it argues. Without one: what the script argued before, or else what most hooks of the test do. */
  angleId?: string;
  /** Replace the beats of this script instead of adding one. */
  scriptId?: string;
  /** Only the beats: the person writes the words. */
  empty?: boolean;
}

const letter = (n: number): string => String.fromCharCode(65 + (n % 26));

/** What the next script argues: the same as most hooks of the test, because it has to work behind all of them. */
export const scriptAngle = (ad: AdWorkspace): AdAngle | null => angleOf(ad, angleOfMost(pickedHooks(ad), (h) => scoreIn(ad, h).total) ?? pickedAngles(ad)[0]?.id ?? null);

/** The hooks of the test. The first one is what a script for this angle opens with itself. */
const openingsOf = (ad: AdWorkspace, angle: AdAngle | null): AdHook[] =>
  pickedHooks(ad).sort((a, b) => Number(b.angleId === angle?.id) - Number(a.angleId === angle?.id) || scoreIn(ad, b).total - scoreIn(ad, a).total);

/** The structures for a script, the best one first, going by what is known and which files there are. */
export const structuresFor = ({ ad, assets }: Pick<Project, 'ad' | 'assets'>, angle: AdAngle | null): StructureFit[] =>
  fitStructures(contextFor(ad, angle).facts, angle, { others: ad.structures, stills: onlyStills({ ad, assets }), opening: openingsOf(ad, angle)[0]?.verbal });

/** What a script is written from, the way things are now. */
function scriptWish({ structure, seconds, wish, angleId, scriptId }: ScriptOrder): ScriptWish & { angle: AdAngle | null; facts: Facts; hooks: AdHook[] } {
  const project = getProject();
  const { ad } = project;
  const angle = angleOf(ad, angleId ?? ad.scripts.find((s) => s.id === scriptId)?.angleId ?? null) ?? scriptAngle(ad);
  const { facts, awareness } = contextFor(ad, angle);
  const shape = structure ?? structuresFor(project, angle)[0]!.structure;
  return { project, angle, facts, awareness, structure: shape, seconds: seconds ?? lengthFor(shape, awareness), pace: paceOf(ad.voice.speed), hooks: openingsOf(ad, angle), ...(wish ? { wish } : {}) };
}

export const scriptPrice = (order: ScriptOrder = {}): number => scriptCost(scriptWish(order));

export async function writeNewScript({ empty = false, by = empty ? 'library' : bestWriter(), ...order }: ScriptOrder = {}): Promise<void> {
  const { scriptId } = order;
  const step = oneStep(scriptId ? 'Write the script again' : 'Write a script', by);
  if (!getAd().hooks.length) settleAngles(step);
  suggestHooks(step);
  const wish = scriptWish(order);
  const { angle, facts, awareness, structure: shape, seconds, pace, hooks, project: { ad } } = wish;
  const keep = (title: string, drafts: readonly BeatDraft[]) => {
    const beats = drafts.map((b) => ({ ...b, ...reviewShown(ad.product, b) }));
    if (scriptId) run('set_script', { scriptId, title, structureId: shape.id, angleId: angle?.id ?? null, beats }, step);
    else setOpen({ scriptId: run('add_script', { title, structureId: shape.id, angleId: angle?.id ?? null, beats }, step)?.output.scriptId ?? null });
    // Somebody who has photos and no film gets a script that they can carry, so each line has its picture right away.
    if (onlyStills(getProject())) choosePictures(openScript(getAd(), scriptId ?? useOpen.getState().scriptId), step);
  };
  const naming = (name: string) => (ad.scripts.length && !scriptId ? `${name} ${letter(ad.scripts.length)}` : name);
  if (by === 'library') {
    const [hook = null, ...others] = hooks;
    // Each script asks in another way than those before it that are heard, or read, like it.
    const ending = ad.scripts.filter((s) => isSilent(s) === nobodySpeaks(shape)).length;
    const options = { awareness, seconds, pace, hook, openings: others.map((h) => h.verbal), patternId: angle?.patternId ?? null, ending };
    keep(naming(shape.name), empty ? emptyScript(shape, options) : writeScript(shape, facts, options));
    return;
  }
  await doing('script', 'Claude is writing the script', async ({ signal, count }) => {
    const { title, beats } = await askForScript(wish, { signal, count });
    if (beats.length) keep(title, beats);
  });
}

export interface Versions {
  title: string;
  list: Version[];
}
/** Other versions of a beat wait here until one is taken. */
export const useVersions = create<Record<string, Versions>>(() => ({}));
perProject(useVersions);

function versionWish(script: AdScript, at: ScriptBeat, wish: string): VersionWish {
  const project = getProject();
  const angle = angleOf(project.ad, script.angleId);
  return { project, script, at, wish, angle, awareness: contextFor(project.ad, angle).awareness, pace: paceOf(project.ad.voice.speed) };
}

export const versionsPrice = (script: AdScript, beat: ScriptBeat): number => versionsCost(versionWish(script, beat, ''));

export async function rewriteBeat(script: AdScript, beat: ScriptBeat, title: string, wish: string, by: By = bestWriter()): Promise<void> {
  const add = (list: Version[]) => useVersions.setState((s) => ({ [beat.id]: { title, list: [...(s[beat.id]?.list ?? []), ...list] } }));
  useVersions.setState({ [beat.id]: { title, list: [] } });
  if (by === 'library') {
    const angle = angleOf(getAd(), script.angleId);
    return add(otherLines(beat, script.beats.indexOf(beat), script.structureId, contextFor(getAd(), angle).facts, angle?.patternId, isSilent(script)).slice(0, 6).map((line) => ({ ...line, visual: '', shotId: null })));
  }
  await doing('beat', 'Claude is writing other versions', ({ signal, count }) => {
    let n = 0;
    return askForVersions(versionWish(script, beat, wish), {
      signal,
      onVersion: (version) => {
        add([version]);
        count(++n);
      },
    });
  }, beat.id);
}

/** Puts another version into a beat, with the time it takes to say or read it. */
export function takeVersion(script: AdScript, beat: ScriptBeat, { vo, overlay, visual, shotId }: Version): void {
  const needs = timeFor({ vo, overlay }, paceOf(getAd().voice.speed));
  run('set_beat', { scriptId: script.id, beatId: beat.id, vo, overlay, ...reviewShown(getAd().product, { ...beat, vo }, beat.vo), ...(visual ? { visual, ...(shotId ? { shotId } : {}) } : {}), ...(needs > beat.seconds ? { seconds: needs } : {}) }, oneStep('Use another version'));
}

/** Gives the beats the times that bring the script to a length, see `fitTo`. */
export function fitTimes({ id }: AdScript, times: ReturnType<typeof fitTo>): void {
  runTogether('Fit the timing', (options) => times.forEach((b) => run('set_beat', { scriptId: id, beatId: b.id, seconds: b.seconds }, options)));
}

// ---------------------------------------------------------------------------------------------------------------------
// Pictures

/** A script asks for words on a plain card by the shot it names. Where somebody chose the card, the shot is still the one from before. */
const isScriptCard = ({ source, shotId }: Pick<StoryCard, 'source' | 'shotId'>): boolean => source === 'text' && sourceForShot(shotId) === 'text';

/** The cards of a test: its hooks, and the beats of the script that follow behind each of them. */
function cardsOf(ad: AdWorkspace, script: AdScript | null): { hooks: StoryCard[]; beats: StoryCard[] } {
  const silent = script !== null && isSilent(script);
  const hooks = pickedHooks(ad).map((h) => cardOfHook(ad, h, silent));
  return { hooks, beats: script ? script.beats.slice(hooks.length ? 1 : 0).map((b) => cardOfBeat(script, b)) : [] };
}

/** Those that have no picture yet. `withWords`: also where the script has words on a plain card. */
export function openCards(ad: AdWorkspace, script: AdScript | null, withWords = false): StoryCard[] {
  const { hooks, beats } = cardsOf(ad, script);
  return [...hooks, ...beats.filter((c) => c.source !== 'text' || (withWords && isScriptCard(c)))].filter((c) => !c.assetId && !isMaking(c));
}

/** Puts pictures out of the library on the open cards of a test. Returns how many got one. */
export function choosePictures(script: AdScript | null, options: RunOptions): number {
  const { ad } = getProject();
  const { hooks, beats } = cardsOf(ad, script);
  const [first] = beats;
  const beside = (card: StoryCard, i: number) => (card.scriptId ? [...(i ? [beats[i - 1]!] : hooks), ...beats.slice(i + 1, i + 2)] : first ? [first] : []).map((c) => c.id);
  const open = new Set(openCards(ad, script, true).map((c) => c.id));
  const places = [...hooks, ...beats].map((c) => ({ ...c, vo: c.vo || c.overlay, card: isScriptCard(c), settled: !open.has(c.id), beside: beside(c, beats.indexOf(c)) }));
  const found = fillPictures(places, getProject(), useProjectStore.getState().transcripts);
  for (const { id, match: { asset, sourceIn }, source } of found) {
    if (hooks.some((h) => h.id === id)) run('set_hook', { hookId: id, assetId: asset.id, sourceIn }, options);
    else run('set_beat', { scriptId: script!.id, beatId: id, assetId: asset.id, sourceIn, source }, options);
  }
  return found.length;
}

/** Words said in the footage are half of what is known about it. */
async function loadWords(): Promise<void> {
  const { transcripts } = useProjectStore.getState();
  const missing = Object.values(getProject().assets).filter((a) => a.hasTranscript && !transcripts[a.id]);
  await Promise.allSettled(missing.map((a) => fetchTranscript(a.id)));
}

const shotFor = ({ id, vo, overlay, visual, seconds }: StoryCard): WantedShot => ({ id, line: vo || overlay, read: !vo, visual, seconds });
export function shotsPrice(): number {
  const project = getProject();
  return shotsCost(project, useProjectStore.getState().transcripts, openCards(project.ad, openScript(project.ad, useOpen.getState().scriptId), true).map(shotFor));
}

/** Gives every open card the footage or product picture that suits it. Returns how many found one. */
export async function findPictures({ by = 'library' }: { by?: By } = {}): Promise<number> {
  await loadWords();
  const ad = getAd();
  const script = openScript(ad, useOpen.getState().scriptId);
  const cards = openCards(ad, script, true);
  if (!cards.length) return 0;
  const step = oneStep('Choose pictures', by);
  if (by === 'library') return choosePictures(script, step);
  const isHook = (id: string) => ad.hooks.some((h) => h.id === id);
  let n = 0;
  await doing('storyboard', 'Claude is going through your footage', async ({ signal, count }) => {
    const shots = await askForShots(getProject(), useProjectStore.getState().transcripts, cards.map(shotFor), { signal, count });
    for (const { id, assetId, start, source, visual } of shots) {
      // Words on a card are something to show already. Only a picture takes their place.
      if (!assetId && isScriptCard(cards.find((c) => c.id === id)!)) continue;
      if (isHook(id)) run('set_hook', { hookId: id, ...(assetId ? { assetId, sourceIn: start } : {}), ...(visual ? { visual } : {}) }, step);
      else if (script) run('set_beat', { scriptId: script.id, beatId: id, source, ...(assetId ? { assetId, sourceIn: start } : {}), ...(visual ? { visual } : {}) }, step);
      if (assetId) n++;
    }
  });
  return n;
}

// ---------------------------------------------------------------------------------------------------------------------
// Voices and generated pictures, many at once

/** Every line that is spoken in the test: the hooks, then the body once. */
function spokenCards(ad: AdWorkspace, script: AdScript | null): StoryCard[] {
  const { hooks, beats } = cardsOf(ad, script);
  return [...hooks, ...beats].filter((c) => c.vo.trim());
}

/** What is made for one card, and what it is there. */
export interface CardOrder {
  card: StoryCard;
  request: MakeRequest;
  as: BeatSource | 'voice';
}

/** One price for all of them. A card that fails says so itself, and can be tried again on its own. */
export async function makeForCards(title: string, orders: readonly CardOrder[], options: MakeOptions = {}): Promise<void> {
  if (!orders.length) return;
  const made = await makeMany(title, orders.map((o) => o.request), { ...options, quiet: true });
  made?.forEach((result, i) => {
    if (result.status === 'fulfilled') follow(orders[i]!.card, result.value, orders[i]!.as);
  });
  const failed = made?.find((r) => r.status === 'rejected');
  if (failed) showError(failed.reason);
}

/** What speaks the lines of the ads that are made now. Null when nothing can. */
export function speakerNow(): ModelInfo | null {
  const able = modelsFor('voiceover').filter((m) => m.available);
  return able.find((m) => m.id === getAd().voice.model) ?? able[0] ?? null;
}

/** `had`: the chosen voice has said the line before, and that recording is still in the library. */
export type Revoice = CardOrder & { had: Asset | undefined };

/** The lines without a voice, those that still have another one than the voice that is chosen now, and how many are being spoken. */
export function voiceOrders(ad: AdWorkspace, script: AdScript | null, model: ModelInfo, assets: Project['assets']): { missing: CardOrder[]; old: Revoice[]; coming: number } {
  const now = voiceNow(model);
  const order = (card: StoryCard): CardOrder => ({ card, request: voiceRequest(card.vo, `${card.name}: ${card.vo}`, model), as: 'voice' });
  const all = spokenCards(ad, script);
  const cards = all.filter((c) => !isMaking(c));
  return {
    coming: all.filter(isBeingSpoken).length,
    missing: cards.filter((c) => !c.voAssetId).map(order),
    old: cards.filter((c) => isEarlierVoice(assets[c.voAssetId ?? ''] ?? {}, now)).map(order).map((o) => ({ ...o, had: spokenBefore({ assets }, o.request) })),
  };
}

/** Gives the lines the chosen voice. Only what it has not said yet is made. */
export async function speakAgain(lines: readonly Revoice[], options: MakeOptions = {}): Promise<void> {
  const step = oneStep('Take the chosen voice');
  for (const { card, had } of lines) if (had) setCard(card, { voAssetId: had.id }, step);
  await makeForCards('Voices', lines.filter((l) => !l.had), options);
}

/** AI pictures for whatever is still without one and says what should be seen. */
export const pictureOrders = ({ ad, assets, sequences }: Project, script: AdScript | null): CardOrder[] =>
  openCards(ad, script).filter((c) => c.visual.trim())
    .map((card) => ({ card, request: asChosen(pictureRequest({ name: card.name, visual: card.visual, shotId: card.shotId, aspect: leadingShape({ ad, sequences }) }, ad, factsFor(ad), assets)), as: 'ai-image' }));

// ---------------------------------------------------------------------------------------------------------------------
// Ads

/** Footage of another shape gets cropped, so it has to be known where people are in the parts that are used. The ads are built without it when that fails. */
export async function locatePeople(wanted: readonly Combination[], signal: AbortSignal): Promise<void> {
  const { ad, assets } = getProject();
  const used = new Map<string, Map<string, Range>>();
  for (const { scriptId, hookId, aspect } of wanted) {
    const script = ad.scripts.find((s) => s.id === scriptId);
    const hook = ad.hooks.find((h) => h.id === hookId) ?? null;
    const frame = ASPECTS[aspect]!;
    const times = script ? beatTimes(ad, assets, script, hook) : [];
    times.forEach(({ seconds }, i) => {
      const { assetId, sourceIn } = i === 0 && hook?.assetId ? hook : script!.beats[i]!;
      const asset = assets[assetId ?? ''];
      if (asset?.kind !== 'video' || asset.status !== 'ready' || Math.abs(Math.log((asset.width / asset.height) / (frame.width / frame.height))) <= 0.05) return;
      used.set(asset.id, (used.get(asset.id) ?? new Map<string, Range>()).set(`${sourceIn} ${seconds}`, { start: sourceIn, end: sourceIn + seconds }));
    });
  }
  await ensureFaces([...used.keys()], signal, (id) => [...used.get(id)!.values()]).catch(() => {});
}

/** Captions come from the words in the recordings. Those that are just being written down are worth the wait. */
export async function awaitWords(wanted: readonly Combination[], { signal, say }: Pick<Tools, 'signal' | 'say'>): Promise<void> {
  const { ad } = getProject();
  const ids = new Set(wanted.flatMap((w) => [w.scriptId, w.hookId]));
  const voices = [...ad.hooks.filter((h) => ids.has(h.id)), ...ad.scripts.filter((s) => ids.has(s.id)).flatMap((s) => s.beats)].flatMap((l) => l.voAssetId ?? []);
  const coming = comingTranscripts(voices);
  if (coming.length) say(waitsFor(coming.map(({ job }) => job.title)));
  await awaitTranscripts(voices, signal);
}

export interface Work {
  /** New ads, beside whatever is there. */
  make?: readonly Combination[];
  /** Ads that are built again, each in its place. */
  renew?: readonly string[];
  /** The person knows that somebody has worked on them. */
  anyway?: boolean;
  /** Just the new recordings go into them, and everything else in them stays. */
  only?: 'voices';
}

/** Builds ads from the plan as it is now, as one undo step. Gives back the new ones first, then those that were brought up to date. */
export async function buildAds({ make = [], renew = [], anyway = false, only }: Work): Promise<string[]> {
  let done: string[] = [];
  await doing('build', 'Finding people in your footage', async (tools) => {
    const { signal } = tools;
    const { ad, activeSequenceId } = getProject();
    const wanted = [...make, ...ad.variants.filter((v) => renew.includes(v.sequenceId))];
    await locatePeople(wanted, signal);
    await awaitWords(wanted, tools);
    if (signal.aborted) return;
    const [made, notes]: [{ sequenceId: string; shotsNeeded: number }[], string[]] = [[], []];
    let left: { reason: string }[] = [];
    const built = runTogether(make.length ? 'Build ads' : 'Build ads again', (o) => {
      for (const { scriptId, hookId, aspect } of make) {
        const { output, notes: said } = run('build_ads', { scriptIds: [scriptId], hookIds: hookId ? [hookId] : [], aspects: [aspect] }, o);
        made.push(...output.sequences);
        notes.push(...said);
      }
      const again = renew.length ? run('renew_ads', { sequenceIds: [...renew], anyway, ...(only ? { only } : {}) }, o) : null;
      made.push(...(again?.output.renewed ?? []));
      notes.push(...(again?.notes ?? []));
      left = again?.output.left ?? [];
      const first = made[0]?.sequenceId;
      // Whoever went to the editor meanwhile goes on with what is open there. Everybody else is shown the first new ad, not the empty timeline of a new project.
      const route = currentRoute();
      const away = route.page !== 'project' || route.mode !== 'ads';
      const inUse = getProject().sequences[activeSequenceId]?.tracks.some((t) => t.clips.length);
      if (first) run('activate_sequence', { sequenceId: inUse && (away || !make.length) ? activeSequenceId : first }, o);
    });
    if (!built) return;
    done = made.map((s) => s.sequenceId);
    const renewed = made.length - make.length;
    toast(!made.length ? 'Nothing was built.' : `${[make.length && `${plural(make.length, 'ad')} built`, renewed && `${make.length ? renewed : plural(renewed, 'ad')} brought up to date`].filter(Boolean).join(', ')}.`, {
      tone: made.length ? 'ok' : 'error',
      detail: left.length ? `${plural(left.length, 'ad')} stayed as before. ${left[0]!.reason}` : made.some((s) => s.shotsNeeded) ? 'Some shots are still missing. Those places say what to film.' : notes[0] ?? 'Look at each one before it goes out.',
    });
  });
  return done;
}
