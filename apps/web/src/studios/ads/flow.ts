/** What the main button of each step does, with the library of this app or with Claude. */
import { ASPECTS, type AdAngle, type AdHook, type AdScript, type AdWorkspace, type BeatSource, type ModelInfo, type Range, type ScriptBeat } from '@cutroom/core';
import { getAngle, type AdStructure, type HookFamily } from '@cutroom/core/marketing';
import { create } from 'zustand';
import { awaitTranscripts, ensureFaces } from '../../ai/actions';
import { makeMany, type MakeRequest } from '../../ai/generate';
import { plural } from '../../lib/format';
import { showError, toast } from '../../state/app';
import { perProject } from '../../state/perProject';
import { fetchTranscript, getProject, run, useProjectStore, type RunOptions } from '../../state/project';
import { fitAngles, premiseFor, proofFor, type AngleFit } from './craft/angles';
import { suggestTest, varyFromLibrary, writeHooks, type Direction, type HookDraft } from './craft/hooks';
import { fillPictures, type Wanted } from './craft/match';
import { emptyScript, fitStructures, lengthFor, otherLines, paceOf, secondsFor, timeBeats, writeScript } from './craft/script';
import { beatTimes } from './craft/timing';
import { cardOfBeat, cardOfHook, follow, isMaking, type Card as StoryCard } from './media/card';
import { pictureRequest, voiceRequest } from './media/requests';
import { angleOf, bestWriter, contextFor, doing, factsFor, getAd, oneStep, openScript, pickedAngles, pickedHooks, scoreIn, setOpen, useOpen, type By } from './state';
import { askForAngles } from './writer/angles';
import { askForHooks, askForVariations, askForVerdicts, DIRECTIONS } from './writer/hooks';
import { askForScript, askForVersions, type Version } from './writer/script';
import { askForShots } from './writer/storyboard';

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
    const best = fitAngles(factsFor(ad), ad.product)[0];
    if (first) run('set_angle', { angleId: first.id, picked: true }, options);
    else if (best?.ready) pickFit(best, options);
  }
  return pickedAngles(getAd());
}

export const thinkOfAngles = (wish = ''): Promise<boolean> => doing('angles', 'Claude is looking for angles', async ({ signal, count }) => {
  const step = oneStep('Think of angles', 'claude');
  let n = 0;
  const project = getProject();
  await askForAngles({ project, stage: factsFor(project.ad).awareness, count: 5, ...(wish ? { wish } : {}) }, {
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

/** Marks a first test when nobody has chosen one: the strongest, each from a different family. */
export function suggestHooks(options: RunOptions, again = false): void {
  const ad = getAd();
  if (!ad.hooks.length || (pickedHooks(ad).length && !again)) return;
  const chosen = new Set(suggestTest(ad.hooks, (h) => scoreIn(ad, h).total));
  for (const hook of ad.hooks) if (hook.picked !== chosen.has(hook.id)) run('set_hook', { hookId: hook.id, picked: chosen.has(hook.id) }, options);
}

export interface HookOrder {
  by?: By;
  /** Per angle. */
  count?: number;
  /** Only for this one. Left out: for every picked angle. */
  angleId?: string | null;
  wish?: string;
}

const marks = (): string => pickedHooks(getAd()).map((h) => h.id).join();

export async function writeMoreHooks({ by = bestWriter(), count = 8, angleId, wish }: HookOrder = {}): Promise<void> {
  const step = oneStep('Write hooks', by);
  const picked = settleAngles(step);
  const chosen = angleId === undefined ? picked : getAd().angles.filter((a) => a.id === angleId);
  const angles: (AdAngle | null)[] = chosen.length ? chosen : [null];
  if (by === 'library') {
    const added = angles.flatMap((angle) => {
      const ad = getAd();
      return addHooks(writeHooks(contextFor(ad, angle), angle, { count, families: familiesOf(angle), existing: ad.hooks.map((h) => h.verbal) }), angle?.id ?? null, step);
    });
    suggestHooks(step);
    if (!added.length) toast('The library has no more hooks for this.', { detail: 'Add facts to the product, pick another angle, or let Claude write new ones.' });
    return;
  }
  const fresh: string[] = [];
  const untouched = !pickedHooks(getAd()).length;
  const wrote = await doing('hooks', 'Claude is writing hooks', async ({ signal, count: tell }) => {
    let warm = () => {};
    const started = new Promise<void>((resolve) => { warm = resolve; });
    const write = (angle: AdAngle | null) => {
      const project = getProject();
      return askForHooks({ project, angle, awareness: contextFor(project.ad, angle).awareness, count, existing: project.ad.hooks.map((h) => h.verbal), ...(wish ? { wish } : {}) }, {
        signal,
        onHook: (hook) => {
          warm();
          fresh.push(...addHooks([hook], angle?.id ?? null, step));
          tell(fresh.length);
        },
      });
    };
    // The craft in front of every request is billed at a tenth of the price once the first reply has begun.
    const first = write(angles[0]!);
    await Promise.race([started, first]);
    await Promise.all([first, ...angles.slice(1).map(write)]);
  });
  suggestHooks(step);
  if (!wrote || !fresh.length) return;
  const suggested = marks();
  await judgeHooks(fresh, step);
  // The first suggestion went by rules alone. A choice the person has made since then stands.
  if (untouched && marks() === suggested) suggestHooks(step, true);
}

/** Lets Claude score hooks, one angle at a time so that they are compared with their own kind. */
export async function judgeHooks(hookIds: readonly string[], options?: RunOptions): Promise<void> {
  const step = options ?? oneStep('Judge hooks', 'claude');
  await doing('judge', 'Claude is judging the hooks', async ({ signal, count }) => {
    const { ad } = getProject();
    const hooks = ad.hooks.filter((h) => hookIds.includes(h.id) && h.verbal.trim());
    let n = 0;
    for (const angleId of new Set(hooks.map((h) => h.angleId))) {
      const angle = ad.angles.find((a) => a.id === angleId) ?? null;
      const group = hooks.filter((h) => h.angleId === angleId);
      await askForVerdicts({ project: getProject(), angle, awareness: contextFor(ad, angle).awareness }, group, {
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
    return askForVariations({ project: getProject(), angle, awareness: context.awareness, count: 5, existing, wish }, hook, direction, {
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
  /** Replace the beats of this script instead of adding one. */
  scriptId?: string;
  /** Only the beats: the person writes the words. */
  empty?: boolean;
}

const letter = (n: number): string => String.fromCharCode(65 + (n % 26));

export async function writeNewScript({ empty = false, by = empty ? 'library' : bestWriter(), structure, seconds, wish, scriptId }: ScriptOrder = {}): Promise<void> {
  const step = oneStep(scriptId ? 'Write the script again' : 'Write a script', by);
  if (!getAd().hooks.length) settleAngles(step);
  suggestHooks(step);
  const ad = getAd();
  const hooks = pickedHooks(ad);
  const angle = ad.angles.find((a) => a.id === (hooks[0]?.angleId ?? pickedAngles(ad)[0]?.id)) ?? null;
  const context = contextFor(ad, angle);
  const shape = structure ?? fitStructures(context.facts, angle, ad.structures)[0]!.structure;
  const length = seconds ?? lengthFor(shape, context.awareness);
  const pace = paceOf(ad.voice.speed);
  const strongest = [...hooks].sort((a, b) => scoreIn(ad, b).total - scoreIn(ad, a).total);
  const keep = (title: string, beats: Parameters<typeof run<'add_script'>>[1]['beats']) => {
    if (scriptId) run('set_script', { scriptId, title, structureId: shape.id, angleId: angle?.id ?? null, beats }, step);
    else setOpen({ scriptId: run('add_script', { title, structureId: shape.id, angleId: angle?.id ?? null, beats }, step)?.output.scriptId ?? null });
  };
  const naming = (name: string) => (ad.scripts.length && !scriptId ? `${name} ${letter(ad.scripts.length)}` : name);
  if (by === 'library') {
    const options = { awareness: context.awareness, seconds: length, pace, hook: strongest[0] ?? null, ending: ad.scripts.length };
    keep(naming(shape.name), empty ? emptyScript(shape, options) : writeScript(shape, context.facts, options));
    return;
  }
  await doing('script', 'Claude is writing the script', async ({ signal, count }) => {
    const { title, beats } = await askForScript({ project: getProject(), angle, awareness: context.awareness, structure: shape, seconds: length, pace, hooks: strongest, ...(wish ? { wish } : {}) }, { signal, count });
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

export async function rewriteBeat(script: AdScript, beat: ScriptBeat, title: string, wish: string, by: By = bestWriter()): Promise<void> {
  const ad = getAd();
  const angle = angleOf(ad, script.angleId);
  const { facts, awareness } = contextFor(ad, angle);
  const add = (list: Version[]) => useVersions.setState((s) => ({ [beat.id]: { title, list: [...(s[beat.id]?.list ?? []), ...list] } }));
  useVersions.setState({ [beat.id]: { title, list: [] } });
  if (by === 'library') return add(otherLines(beat, script.beats.indexOf(beat), script.structureId, facts).slice(0, 6).map((line) => ({ ...line, visual: '', shotId: null })));
  await doing('beat', 'Claude is writing other versions', ({ signal, count }) => {
    let n = 0;
    return askForVersions({ project: getProject(), script, at: beat, awareness, angle, wish, pace: paceOf(ad.voice.speed) }, {
      signal,
      onVersion: (version) => {
        add([version]);
        count(++n);
      },
    });
  }, beat.id);
}

/** Puts another version into a beat, with the time it takes to say it. */
export function takeVersion(script: AdScript, beat: ScriptBeat, { vo, overlay, visual, shotId }: Version): void {
  const needs = secondsFor(vo, paceOf(getAd().voice.speed));
  run('set_beat', { scriptId: script.id, beatId: beat.id, vo, overlay, ...(visual ? { visual, ...(shotId ? { shotId } : {}) } : {}), ...(needs > beat.seconds ? { seconds: needs } : {}) }, oneStep('Use another version'));
}

/** Gives every beat the time its words need, inside the length the script was written for. */
export function fitTimes(script: AdScript, total: number): void {
  const step = oneStep('Fit the timing');
  timeBeats(script.beats, total, paceOf(getAd().voice.speed)).forEach((b, i) => {
    if (Math.abs(b.seconds - script.beats[i]!.seconds) > 0.04) run('set_beat', { scriptId: script.id, beatId: b.id, seconds: b.seconds }, step);
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Pictures

interface OpenCard extends Wanted {
  id: string;
}

/** The cards that have no picture yet: the beats of a script and the hooks of the test. */
export function openCards(ad: AdWorkspace, script: AdScript | null): OpenCard[] {
  const beats = (script?.beats ?? []).filter((b, i) => !b.assetId && !isMaking(b) && b.source !== 'text' && !(i === 0 && pickedHooks(ad).length));
  const hooks = pickedHooks(ad).filter((h) => !h.assetId && !isMaking(h));
  return [
    ...hooks.map((h): OpenCard => ({ id: h.id, role: 'hook', visual: h.visual, vo: h.verbal, shotId: h.shotId, seconds: 3 })),
    ...beats.map((b): OpenCard => ({ id: b.id, role: b.role, visual: b.visual, vo: b.vo, shotId: b.shotId, seconds: b.seconds })),
  ];
}

/** Words said in the footage are half of what is known about it. */
async function loadWords(): Promise<void> {
  const { transcripts } = useProjectStore.getState();
  const missing = Object.values(getProject().assets).filter((a) => a.hasTranscript && !transcripts[a.id]);
  await Promise.allSettled(missing.map((a) => fetchTranscript(a.id)));
}

/** Gives every open card the footage or product picture that suits it. Returns how many found one. */
export async function findPictures({ by = 'library' }: { by?: By } = {}): Promise<number> {
  await loadWords();
  const ad = getAd();
  const script = openScript(ad, useOpen.getState().scriptId);
  const cards = openCards(ad, script);
  if (!cards.length) return 0;
  const step = oneStep('Choose pictures', by);
  const isHook = (id: string) => ad.hooks.some((h) => h.id === id);
  let n = 0;
  if (by === 'library') {
    for (const { id, match, source } of fillPictures(cards, getProject(), useProjectStore.getState().transcripts)) {
      if (isHook(id)) run('set_hook', { hookId: id, assetId: match.asset.id, sourceIn: match.sourceIn }, step);
      else if (script) run('set_beat', { scriptId: script.id, beatId: id, assetId: match.asset.id, sourceIn: match.sourceIn, source }, step);
      n++;
    }
    return n;
  }
  await doing('storyboard', 'Claude is going through your footage', async ({ signal, count }) => {
    const shots = await askForShots(getProject(), useProjectStore.getState().transcripts, cards.map((c) => ({ id: c.id, line: c.vo, visual: c.visual, seconds: c.seconds })), { signal, count });
    for (const { id, assetId, start, source, visual } of shots) {
      if (isHook(id)) run('set_hook', { hookId: id, ...(assetId ? { assetId, sourceIn: start } : {}), ...(visual ? { visual } : {}) }, step);
      else if (script) run('set_beat', { scriptId: script.id, beatId: id, source, ...(assetId ? { assetId, sourceIn: start } : {}), ...(visual ? { visual } : {}) }, step);
      if (assetId) n++;
    }
  });
  return n;
}

// ---------------------------------------------------------------------------------------------------------------------
// Voices and generated pictures, many at once

/** Every line that is spoken in the test and has no recording yet: the hooks, then the body once. */
export function silentCards(ad: AdWorkspace, script: AdScript | null): StoryCard[] {
  const hooks = pickedHooks(ad);
  const beats = (script?.beats ?? []).slice(hooks.length ? 1 : 0);
  return [...hooks.map((h) => cardOfHook(ad, h)), ...(script ? beats.map((b) => cardOfBeat(script, b)) : [])].filter((c) => c.vo.trim() && !c.voAssetId && !isMaking(c));
}

/** One price for all of them. A card that fails says so itself, and can be tried again on its own. */
async function makeForCards(title: string, cards: StoryCard[], request: (card: StoryCard) => MakeRequest, as: (card: StoryCard) => BeatSource | 'voice'): Promise<void> {
  if (!cards.length) return;
  try {
    const made = await makeMany(title, cards.map(request), { quiet: true });
    made?.forEach((result, i) => {
      if (result.status === 'fulfilled') follow(cards[i]!.id, result.value, as(cards[i]!));
    });
    const failed = made?.find((r) => r.status === 'rejected');
    if (failed) showError(failed.reason);
  } catch (error) {
    showError(error);
  }
}

export function makeVoices(model: ModelInfo): Promise<void> {
  const ad = getAd();
  return makeForCards('Voices', silentCards(ad, openScript(ad, useOpen.getState().scriptId)), (c) => voiceRequest(c.vo, `${c.name}: ${c.vo}`, model), () => 'voice');
}

/** AI pictures for whatever is still without one and says what should be seen. */
export function makePictures(): Promise<void> {
  const { ad, assets } = getProject();
  const script = openScript(ad, useOpen.getState().scriptId);
  const open = new Set(openCards(ad, script).filter((c) => c.visual.trim()).map((c) => c.id));
  const cards = [...pickedHooks(ad).map((h) => cardOfHook(ad, h)), ...(script?.beats ?? []).map((b) => cardOfBeat(script!, b))].filter((c) => open.has(c.id));
  return makeForCards('Pictures', cards, (c) => pictureRequest({ name: `${c.name}: ${c.visual}`, visual: c.visual, shotId: c.shotId, aspect: '9:16' }, ad, factsFor(ad), assets), () => 'ai-image');
}

// ---------------------------------------------------------------------------------------------------------------------
// Ads

export interface Plan {
  scriptIds: string[];
  hookIds: string[];
  aspects: string[];
}

/** Footage of another shape gets cropped, so it has to be known where people are in the parts that are used. The ads are built without it when that fails. */
async function locatePeople({ scriptIds, hookIds, aspects }: Plan): Promise<void> {
  const { ad, assets } = getProject();
  const used = new Map<string, Range[]>();
  const use = (assetId: string | null, start: number, seconds: number) => {
    const asset = assets[assetId ?? ''];
    const cropped = asset && aspects.some((a) => Math.abs(Math.log((asset.width / asset.height) / (ASPECTS[a]!.width / ASPECTS[a]!.height))) > 0.05);
    if (cropped && asset.kind === 'video' && asset.status === 'ready') used.set(asset.id, [...(used.get(asset.id) ?? []), { start, end: start + seconds }]);
  };
  const hooks = ad.hooks.filter((h) => hookIds.includes(h.id));
  for (const script of ad.scripts.filter((s) => scriptIds.includes(s.id))) {
    for (const hook of hooks.length ? hooks : [null]) {
      const times = beatTimes(ad, assets, script, hook);
      script.beats.forEach((beat, i) => {
        const { assetId, sourceIn } = i === 0 && hook?.assetId ? hook : beat;
        use(assetId, sourceIn, times[i]!.seconds);
      });
    }
  }
  await ensureFaces([...used.keys()], undefined, (id) => used.get(id)!).catch(() => {});
}

/** Captions come from the words in the recordings. Those that are just being written down are worth the wait. */
function awaitWords({ scriptIds, hookIds }: Plan): Promise<void> {
  const { ad } = getProject();
  const lines = [...ad.hooks.filter((h) => hookIds.includes(h.id)), ...ad.scripts.filter((s) => scriptIds.includes(s.id)).flatMap((s) => s.beats)];
  return awaitTranscripts(lines.flatMap((l) => l.voAssetId ?? []));
}

/** Builds one ad for every combination, in place of `replaced` when that is given. A sequence that was being worked on stays open. */
export async function buildAds(plan: Plan, replaced?: string): Promise<string[]> {
  const { id, activeSequenceId } = getProject();
  await Promise.all([locatePeople(plan), awaitWords(plan)]);
  if (getProject().id !== id) return [];
  const step = oneStep('Build ads');
  const made = run('build_ads', plan, step);
  if (!made) return [];
  const { sequences, ad } = getProject();
  const old = replaced ? sequences[replaced] : undefined;
  if (old) {
    const { sequenceId, name } = made.output.sequences[0]!;
    const plain = (text: string) => text.replace(/ v\d+$/, '');
    // It only became the next version because the old one was still there. Once that has results, the two are different films.
    const same = plain(name) === plain(old.name) && !ad.results?.rows.some((row) => row.sequenceId === old.id);
    run('delete_sequence', { sequenceId: old.id }, step);
    run('set_sequence', { sequenceId, ...(same ? { name: old.name } : {}), ...(old.posts ? { posts: old.posts } : {}) }, step);
  }
  // Whoever goes to the editor next should see an ad, not the empty sequence every project starts with.
  const inUse = getProject().sequences[activeSequenceId]?.tracks.some((t) => t.clips.length);
  run('activate_sequence', { sequenceId: inUse ? activeSequenceId : made.output.sequences[0]!.sequenceId }, step);
  const missing = made.output.sequences.reduce((n, s) => n + s.shotsNeeded, 0);
  toast(`${plural(made.output.sequences.length, 'ad')} built.`, { tone: 'ok', detail: missing ? 'Some shots are still missing. Those places say what to film.' : 'Look at each one before it goes out.' });
  return made.output.sequences.map((s) => s.sequenceId);
}
