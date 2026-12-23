/** A script that was written elsewhere: into the window where it is looked through, and from there into the project. */
import { create } from 'zustand';
import { giveToCopilot, wordsOf } from '../../documents/store';
import { plural } from '../../lib/format';
import { go, projectPath } from '../../lib/router';
import { closeToast, showError, toast } from '../../state/app';
import { perProject } from '../../state/perProject';
import { getProject, run } from '../../state/project';
import { whenUsable } from '../../state/uploads';
import { draftsOf, type ReadyScript } from './craft/ready';
import { onlyStills } from './craft/match';
import { paceOf, reviewShown } from './craft/script';
import { sameLine } from './craft/wording';
import { choosePictures } from './flow';
import { factsFor, getAd, goTo, oneStep, openScript, setOpen } from './state';

interface Ready {
  open: boolean;
  text: string;
  /** The document it was taken from. */
  name: string;
}
/** The text stays until it is used, also when the window is closed by mistake. */
export const useReady = create<Ready>(() => ({ open: false, text: '', name: '' }));
perProject(useReady);

/** The message that a document took the place of what was typed. */
let replaced = 0;
export function closeReady(): void {
  closeToast(replaced);
  useReady.setState({ open: false });
}

/** To the window, from anywhere in the app. */
export function openReady(assetId?: string): void {
  go(projectPath(getProject().id, 'ads'));
  goTo('script');
  useReady.setState({ open: true });
  if (assetId) void readInto(assetId);
}

export async function readInto(assetId: string): Promise<void> {
  const { id } = getProject();
  try {
    const asset = await whenUsable(assetId);
    const { text } = await wordsOf(asset);
    if (getProject().id !== id) return;
    if (!text) return void toast(`"${asset.name}" has no words, only pictures.`, { detail: 'The copilot can look at its pages and write the script down.', life: 12_000, action: { label: 'Give it to the copilot', run: () => { closeReady(); giveToCopilot([assetId]); } } });
    const before = useReady.getState();
    useReady.setState({ text, name: asset.name.replace(/\.\w{2,8}$/, '') });
    if (before.text.trim()) replaced = toast(`"${asset.name}" took the place of your text.`, { action: { label: 'Undo', run: () => useReady.setState({ text: before.text, name: before.name }) } });
  } catch (error) {
    showError(error);
  }
}

/** The openings that come along. One script opens the test. Several keep each their own, so that none ends up in front of another one's story. */
function openingsOf(scripts: readonly ReadyScript[]) {
  const known = new Set(getAd().hooks.map((h) => sameLine(h.verbal)));
  const alone = scripts.length === 1;
  const own = alone ? scripts[0]!.beats.slice(0, 1).map((b) => ({ verbal: b.vo, onScreen: b.overlay.slice(0, 200), visual: b.visual.slice(0, 1000) })) : [];
  return [...own, ...scripts.flatMap((s) => s.hooks).map((verbal) => ({ verbal }))].filter(({ verbal }) => {
    const line = sameLine(verbal);
    if (!line || verbal.length > 600 || known.has(line)) return false;
    known.add(line);
    return true;
  }).slice(0, 60).map((hook) => ({ ...hook, picked: alone }));
}

/** One press, one step to undo. */
export function takeScripts(scripts: readonly ReadyScript[], name: string): void {
  const step = oneStep(scripts.length > 1 ? 'Use scripts you have' : 'Use a script you have');
  const base = name || 'Your script';
  const ids = scripts.flatMap((script, i) => {
    const ad = getAd();
    const beats = draftsOf(script, factsFor(ad), paceOf(ad.voice.speed)).map((b) => ({ ...b, ...reviewShown(ad.product, b) }));
    const made = run('add_script', { title: (script.title || (scripts.length > 1 ? `${base} ${i + 1}` : base)).slice(0, 200), beats }, step);
    return made ? [made.output.scriptId] : [];
  });
  if (!ids.length) return;
  const hooks = openingsOf(scripts);
  if (hooks.length) run('add_hooks', { hooks }, step);
  if (onlyStills(getProject())) for (const id of ids) choosePictures(openScript(getAd(), id), step);
  setOpen({ scriptId: ids[0]!, cardId: null });
  closeReady();
  useReady.setState({ text: '', name: '' });
  if (hooks.length < 2) return;
  const detail = scripts.length < 2 ? 'All of them are in the test, in front of this script.'
    : getAd().hooks.some((h) => h.picked) ? 'They are not in the test yet. The hooks that are stand in front of every script.'
      : 'They are not in the test yet: each script keeps its own opening.';
  toast(`${plural(hooks.length, 'opening')} went to your hooks.`, { detail, action: { label: 'Show them', run: () => goTo('hooks') } });
}
