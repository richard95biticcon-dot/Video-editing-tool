/** Who says what in a recording, by how the voices sound: free, on this computer, for transcripts that do not say it. */
import type { Asset, ToldApart, Transcript } from '@cutroom/core';
import { api, ApiFailure } from '../lib/api';
import { tellVoices } from '../local';
import { showError, toast } from '../state/app';
import { fetchTranscript, getProject, run, undoGroup, useProjectStore, type RunOptions } from '../state/project';
import { isLong, ownFailures, quietJobs, runTask, type Work } from '../state/tasks';

/** With the names that services give to voices. One that is alone needs none. */
export const withVoices = (transcript: Transcript, { who, voices }: ToldApart): Transcript => ({
  ...transcript,
  words: transcript.words.map(({ speaker: _, ...word }, i) => (voices > 1 ? { ...word, speaker: `Speaker ${who[i]! + 1}` } : word)),
});

async function keep(transcript: Transcript): Promise<void> {
  await api.saveTranscript(getProject().id, transcript.assetId, transcript);
  await fetchTranscript(transcript.assetId);
}

/** Listens for the voices behind the words that were just written down. `people` is how many speak, if somebody knows. Null when too little is said to tell. */
export async function addVoices(asset: Asset, transcript: Transcript, people: number | undefined, work: Work): Promise<ToldApart | null> {
  const told = await tellVoices(asset, transcript.words, people, work);
  if (told && told.voices > 1) await keep(withVoices(transcript, told));
  return told;
}

export const voicesTitle = ({ name }: Pick<Asset, 'name'>): string => `Telling the voices apart in ${name}`;

export interface TellOptions {
  /** How many speak, if somebody knows. */
  people?: number;
  signal?: AbortSignal;
  how?: RunOptions;
}

/** Does it for a transcript that is there. Names that were given to voices of this recording go: they belong to the way it was told before. */
export async function tellVoicesIn(assetId: string, { people, signal, how }: TellOptions = {}): Promise<ToldApart & { undo: () => void }> {
  const { id, assets } = getProject();
  const asset = assets[assetId];
  const before = useProjectStore.getState().transcripts[assetId];
  if (!asset || !before?.words.length) throw new ApiFailure('no_words', `"${asset?.name ?? assetId}" has no transcript yet.`, 'Get its words first. Then the voices can be told apart.', 0);
  const { jobId, done } = runTask({ title: voicesTitle(asset), kind: 'analyze', long: isLong(asset.duration), ...(signal ? { signal } : {}) }, async (work) => {
    const told = await tellVoices(asset, before.words, people, work);
    if (!told) throw new ApiFailure('too_little', `Too little is said in "${asset.name}" to tell ${people ?? 'the'} voices apart.`, 'Say it by hand: select what somebody says in the script and choose "Who says this".', 0);
    if (getProject().voices?.[assetId]?.length) run('set_speaker', { words: [{ assetId }], name: '' }, { group: jobId, ...how });
    await keep(withVoices(before, told));
    return told;
  });
  quietJobs.add(jobId);
  ownFailures.add(jobId);
  const undo = () => {
    if (getProject().id !== id) return;
    undoGroup(jobId);
    void keep(before).catch(showError);
  };
  return { ...(await done), undo };
}

/** Says what came of it. */
export function sayVoices(asset: Asset, { voices, alike, undo }: Awaited<ReturnType<typeof tellVoicesIn>>): void {
  toast(voices > 1 ? `${voices} voices were told apart in "${asset.name}".` : `Only one voice was heard in "${asset.name}".`, {
    tone: 'ok', life: 14_000, action: { label: 'Undo', run: undo },
    detail: voices < 2 ? 'If several people speak, say how many and try again.'
      : alike ? 'Two of them sound much alike, so some lines may be with the wrong one. Hear a few and put them right with "Who says this" in the script.'
        : 'Give them names, and captions, name labels and cameras go by them.',
  });
}
