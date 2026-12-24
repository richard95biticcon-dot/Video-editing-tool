/** Writes down what somebody says to the app, with the free speech model. It stays ready for a while, so that the next sentence is written at once. */
import { wordsText } from '@cutroom/core';
import type { Tell } from './calls';
import { fastest, speech } from './run';
import { RATE } from './speech';

/** Milliseconds without a word after which the memory of the model is free again. */
const IDLE = 5 * 60_000;

let open: ReturnType<typeof speech> | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Stops at once, also in the middle of a download. */
export function stopHearing(): void {
  clearTimeout(timer);
  open?.end();
  open = null;
}

async function using<T>(work: (remote: ReturnType<typeof speech>) => Promise<T>): Promise<T> {
  clearTimeout(timer);
  const remote = (open ??= speech());
  try {
    return await work(remote);
  } catch (error) {
    // The worker may be gone. The next try begins with a new one.
    if (open === remote) stopHearing();
    throw error;
  } finally {
    clearTimeout(timer);
    timer = setTimeout(stopHearing, IDLE);
  }
}

/** Gets the model while the person is still speaking. */
export const prepareToHear = (progress: Tell['progress']): Promise<void> => fastest('speech', { progress }, (onCard) => using((remote) => remote.call('prepare', [onCard], progress)));

/** Languages that the model has another name for than the browser. */
const NAMES: Record<string, string> = { nb: 'no', fil: 'tl' };
const reads = (): string[] => navigator.languages.map((tag) => tag.toLowerCase().split('-')[0]!).map((code) => NAMES[code] ?? code);

/** One channel, as many samples a second as the model expects. */
async function samplesOf(recording: Blob): Promise<Float32Array> {
  const sound = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await recording.arrayBuffer());
  const out = new Float32Array(sound.length);
  for (let channel = 0; channel < sound.numberOfChannels; channel++) sound.getChannelData(channel).forEach((v, i) => (out[i]! += v / sound.numberOfChannels));
  return out;
}

/** What was said in a recording of the microphone. Empty when there was nothing to hear. */
export async function hear(recording: Blob, progress: Tell['progress']): Promise<string> {
  const samples = await samplesOf(recording);
  return wordsText(await fastest('speech', { progress }, (onCard) => using((remote) => remote.call('hear', [onCard, samples, reads()], progress))));
}
