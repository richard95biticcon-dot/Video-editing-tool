/** What an ad would look like if it were built now. It is made on a copy, with the same command that builds the real one, so what is shown is what comes out. */
import { isSilent, readingSeconds, runCommand, speakingSeconds, type AdHook, type AdScript, type Project, type Transcripts } from '@cutroom/core';

export interface Draft {
  project: Project;
  sequenceId: string;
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

/** The whole ad with one hook in front. */
export function adDraft(project: Project, transcripts: Transcripts, script: AdScript, hook: AdHook | null, aspect = '9:16'): Draft | null {
  return onCopy(project, transcripts, (step) => {
    const built = step('build_ads', { scriptIds: [script.id], hookIds: hook ? [hook.id] : [], aspects: [aspect] }) as { sequences: { sequenceId: string }[] };
    return built.sequences[0]!.sequenceId;
  });
}

/** Only the beginning of that ad. Whether its line is heard or read depends on the lines that are left out here, so the first beat says it. */
export function openingDraft(project: Project, transcripts: Transcripts, script: AdScript, hook: AdHook, aspect?: string): Draft | null {
  const words = isSilent(script) ? { vo: '', overlay: hook.verbal } : { vo: hook.verbal, overlay: '' };
  const first: AdScript = { ...script, beats: script.beats.slice(0, 1).map((beat) => ({ ...beat, ...words })) };
  return adDraft({ ...project, ad: { ...project.ad, musicAssetId: null, scripts: [first] } }, transcripts, first, hook, aspect);
}

/** An opening without a script. `stand` is shown while the hook has no picture of its own. `silent`: nobody will say its line. */
export function hookDraft(project: Project, transcripts: Transcripts, hook: AdHook, stand: { assetId: string; sourceIn: number } | null, aspect = '9:16', silent = false): Draft | null {
  const seconds = Math.max(2.5, (silent ? readingSeconds(hook.verbal) : speakingSeconds(hook.verbal, project.ad.voice.speed)) + 0.4);
  const only: AdScript = {
    id: 'scr_opening', title: 'Opening', structureId: 'custom', angleId: hook.angleId, seconds, origin: 'human',
    beats: [{ id: 'bea_opening', role: 'hook', name: 'Hook', vo: '', overlay: silent ? hook.verbal : '', visual: '', shotId: null, seconds, source: stand ? 'footage' : 'text', assetId: stand?.assetId ?? null, sourceIn: stand?.sourceIn ?? 0, voAssetId: null, jobId: null }],
  };
  const copy: Project = { ...project, ad: { ...project.ad, musicAssetId: null, scripts: [only], hooks: [{ ...hook, visual: '' }] } };
  return adDraft(copy, transcripts, only, copy.ad.hooks[0]!, aspect);
}
