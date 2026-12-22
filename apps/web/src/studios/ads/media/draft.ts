/** What an ad would look like if it were built now. It is made on a copy, with the same command that builds the real one, so what is shown is what comes out. */
import { captionPreset, runCommand, type AdHook, type AdScript, type Project, type Transcripts } from '@cutroom/core';
import { paceOf, secondsFor } from '../craft/script';

export interface Draft {
  project: Project;
  sequenceId: string;
}

interface Line {
  text: string;
  start: number;
  end: number;
}

/** Splits a line into captions of a few words each, timed evenly. */
export function pages(text: string, start: number, seconds: number, most: number): Line[] {
  const words = text.split(/\s+/).filter(Boolean);
  const each = seconds / Math.max(1, words.length);
  return Array.from({ length: Math.ceil(words.length / most) }, (_, i) => ({ text: words.slice(i * most, (i + 1) * most).join(' '), start: start + i * most * each, end: start + Math.min(words.length, (i + 1) * most) * each }));
}

/** Runs commands on a copy. Null when one of them refuses. */
function onCopy(project: Project, transcripts: Transcripts, work: (step: (name: string, input: unknown) => Record<string, unknown>) => string): Draft | null {
  let copy = project;
  try {
    const sequenceId = work((name, input) => {
      const result = runCommand(copy, name, input, { transcripts });
      copy = result.project;
      return result.output as Record<string, unknown>;
    });
    return { project: copy, sequenceId };
  } catch {
    return null;
  }
}

/**
 * The whole ad with one hook in front. Lines without a voice get their captions from the text at speaking pace, so that
 * it can be read and timed before a cent has been spent on voices.
 */
export function adDraft(project: Project, transcripts: Transcripts, script: AdScript, hook: AdHook | null, aspect = '9:16'): Draft | null {
  const { ad, assets } = project;
  const pace = paceOf(ad.voice.speed);
  const most = captionPreset(ad.captionPreset).maxWords;
  return onCopy(project, transcripts, (step) => {
    const built = step('build_ads', { scriptIds: [script.id], hookIds: hook ? [hook.id] : [], aspects: [aspect] }) as { sequences: { sequenceId: string }[] };
    const lines: Line[] = [];
    let at = 0;
    script.beats.forEach((beat, i) => {
      const { vo, voAssetId } = i === 0 && hook ? { vo: hook.verbal, voAssetId: hook.voAssetId } : beat;
      const voice = voAssetId ? assets[voAssetId] : undefined;
      const last = i === script.beats.length - 1;
      const heard = voice && voice.duration > 0 ? voice.duration : null;
      // The builder's own rule for how long a beat lasts.
      const seconds = Math.max(heard !== null ? heard + (last ? 0.6 : 0.1) : beat.seconds, beat.role === 'cta' ? 1.8 : 0.5);
      if (vo.trim() && heard === null) lines.push(...pages(vo, at, Math.min(seconds, secondsFor(vo, pace)), most));
      at += seconds;
    });
    if (lines.length) step('write_captions', { lines, preset: ad.captionPreset, replace: lines.length > 0 && !script.beats.some((b) => b.voAssetId) && !hook?.voAssetId });
    return built.sequences[0]!.sequenceId;
  });
}

/** Only the opening. `stand` is shown while the hook has no picture of its own. */
export function hookDraft(project: Project, transcripts: Transcripts, hook: AdHook, stand: { assetId: string; sourceIn: number } | null, aspect = '9:16'): Draft | null {
  const seconds = Math.max(2.5, secondsFor(hook.verbal, paceOf(project.ad.voice.speed)) + 0.4);
  const only: AdScript = {
    id: 'scr_opening', title: 'Opening', structureId: 'custom', angleId: hook.angleId, seconds, origin: 'human',
    beats: [{ id: 'bea_opening', role: 'hook', name: 'Hook', vo: '', overlay: '', visual: '', shotId: null, seconds, source: stand ? 'footage' : 'text', assetId: stand?.assetId ?? null, sourceIn: stand?.sourceIn ?? 0, voAssetId: null, jobId: null }],
  };
  const copy: Project = { ...project, ad: { ...project.ad, musicAssetId: null, scripts: [only], hooks: [{ ...hook, visual: '' }] } };
  return adDraft(copy, transcripts, only, copy.ad.hooks[0]!, aspect);
}
