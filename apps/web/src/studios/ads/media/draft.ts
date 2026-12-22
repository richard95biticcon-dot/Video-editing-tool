/** What an ad would look like if it were built now. It is made on a copy, with the same command that builds the real one, so what is shown is what comes out. */
import { captionPreset, runCommand, speakingSeconds, type AdHook, type AdScript, type CommandInput, type Project, type Transcripts } from '@cutroom/core';
import { beatTimes } from '../craft/timing';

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
 * Captions for the lines nobody has spoken yet, from the text at speaking pace, so that an ad can be read and timed before a cent has been spent on
 * voices. Null when every line has its voice.
 */
export function silentCaptions({ ad, assets }: Pick<Project, 'ad' | 'assets'>, script: AdScript, hook: AdHook | null): CommandInput<'write_captions'> | null {
  const most = captionPreset(ad.captionPreset).maxWords;
  const times = beatTimes(ad, assets, script, hook);
  const lines = times.filter((t) => t.vo.trim() && !t.voAssetId).flatMap((t) => pages(t.vo, t.start, Math.min(t.seconds, speakingSeconds(t.vo, ad.voice.speed)), most));
  return lines.length ? { lines, preset: ad.captionPreset, replace: times.every((t) => !t.voAssetId) } : null;
}

/** The whole ad with one hook in front. */
export function adDraft(project: Project, transcripts: Transcripts, script: AdScript, hook: AdHook | null, aspect = '9:16'): Draft | null {
  return onCopy(project, transcripts, (step) => {
    const built = step('build_ads', { scriptIds: [script.id], hookIds: hook ? [hook.id] : [], aspects: [aspect] }) as { sequences: { sequenceId: string }[] };
    const captions = silentCaptions(project, script, hook);
    if (captions) step('write_captions', captions);
    return built.sequences[0]!.sequenceId;
  });
}

/** Only the opening. `stand` is shown while the hook has no picture of its own. */
export function hookDraft(project: Project, transcripts: Transcripts, hook: AdHook, stand: { assetId: string; sourceIn: number } | null, aspect = '9:16'): Draft | null {
  const seconds = Math.max(2.5, speakingSeconds(hook.verbal, project.ad.voice.speed) + 0.4);
  const only: AdScript = {
    id: 'scr_opening', title: 'Opening', structureId: 'custom', angleId: hook.angleId, seconds, origin: 'human',
    beats: [{ id: 'bea_opening', role: 'hook', name: 'Hook', vo: '', overlay: '', visual: '', shotId: null, seconds, source: stand ? 'footage' : 'text', assetId: stand?.assetId ?? null, sourceIn: stand?.sourceIn ?? 0, voAssetId: null, jobId: null }],
  };
  const copy: Project = { ...project, ad: { ...project.ad, musicAssetId: null, scripts: [only], hooks: [{ ...hook, visual: '' }] } };
  return adDraft(copy, transcripts, only, copy.ad.hooks[0]!, aspect);
}
