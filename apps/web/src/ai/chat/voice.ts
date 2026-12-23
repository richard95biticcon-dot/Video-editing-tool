/** Speaking to the copilot instead of typing: the microphone while it is open, and what becomes of the recording. */
import { create } from 'zustand';
import { hear, prepareToHear, stopHearing } from '../../local/hear';
import { useChoices, type Trouble } from '../../record/store';
import { ended, NO_RECORDER, troubleOf } from '../../record/trouble';
import { ApiFailure } from '../../lib/api';
import { useApp } from '../../state/app';
import { pause } from '../../state/transport';
import { setView } from '../../state/view';
import { addSaid, focus, submit } from './text';

interface Voice {
  phase: 'off' | 'asking' | 'listening' | 'writing';
  /** When it began to listen, in milliseconds of the clock. */
  since: number;
  /** What the model is doing, such as being downloaded for the first time. */
  message: string;
  share: number | null;
  trouble: Trouble | null;
}

const OFF: Voice = { phase: 'off', since: 0, message: '', share: null, trouble: null };
export const useVoice = create<Voice>(() => OFF);
const set = useVoice.setState;

/** Milliseconds. Nobody says this much to an assistant: the microphone was forgotten. */
const LONGEST = 3 * 60_000;
/** No word is shorter, and the browser cannot read a recording without any sound in it. */
const SHORTEST = 250;
const NOTHING_HEARD: Trouble = { message: 'Nothing was heard.', hint: 'Speak a little louder or closer to the microphone, and see that the bar moves while you talk.' };

interface Open {
  recorder: MediaRecorder;
  parts: Blob[];
  context: AudioContext;
  analyser: AnalyserNode;
  timer: ReturnType<typeof setTimeout>;
}
let open: Open | null = null;
/** Answers that belong to an earlier try do not count any more. */
let turn = 0;

const halt = (stream: MediaStream): void => stream.getTracks().forEach((track) => track.stop());

function close(): void {
  if (!open) return;
  clearTimeout(open.timer);
  halt(open.recorder.stream);
  void open.context.close();
  open = null;
}

function fail(trouble: Trouble): void {
  turn++;
  close();
  set({ ...OFF, trouble });
}

const whatWentWrong = (error: unknown): Trouble =>
  error instanceof ApiFailure ? { message: error.message, hint: error.hint ?? '' } : { message: 'What you said could not be written down.', hint: error instanceof Error ? `The browser says: ${error.message}` : 'Try again.' };

/** Loudest point the microphone heard in the last moment, 0 to 1. */
const samples = new Float32Array(1024);
export function loudness(): number {
  if (!open) return 0;
  open.analyser.getFloatTimeDomainData(samples);
  return samples.reduce((peak, x) => Math.max(peak, Math.abs(x)), 0);
}

export async function startSpeaking(): Promise<void> {
  if (useVoice.getState().phase !== 'off') return;
  const mine = ++turn;
  set({ ...OFF, phase: 'asking' });
  // The film would be heard as well.
  pause();
  try {
    if (typeof MediaRecorder === 'undefined') return fail(NO_RECORDER);
    if (!navigator.mediaDevices) throw new DOMException('', 'SecurityError');
    const { microphone } = useChoices.getState();
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { ...(microphone && microphone !== 'none' ? { deviceId: { ideal: microphone } } : {}), echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (mine !== turn) return halt(stream);
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = samples.length;
    context.createMediaStreamSource(stream).connect(analyser);
    const recorder = new MediaRecorder(stream);
    const parts: Blob[] = [];
    recorder.ondataavailable = ({ data }) => parts.push(data);
    stream.getAudioTracks()[0]?.addEventListener('ended', () => mine === turn && open && fail(ended('microphone')));
    recorder.start();
    open = { recorder, parts, context, analyser, timer: setTimeout(() => void finishSpeaking(false), LONGEST) };
    set({ phase: 'listening', since: Date.now() });
  } catch (error) {
    if (mine === turn) fail(troubleOf('microphone', error));
    return;
  }
  // Fetched while the person speaks. If that fails, it is told when the words are needed.
  void prepareToHear((share, message = '') => mine === turn && set({ share, message })).then(() => mine === turn && set({ share: null, message: '' }), () => {});
}

/** Writes down what was said, and sends it at once when the person does not want to read it first. */
export async function finishSpeaking(sendIt: boolean): Promise<void> {
  const { phase, since } = useVoice.getState();
  if (!open || phase !== 'listening') return;
  if (Date.now() - since < SHORTEST) return fail(NOTHING_HEARD);
  const mine = turn;
  const { recorder, parts } = open;
  set({ phase: 'writing' });
  try {
    const stopped = new Promise((resolve) => recorder.addEventListener('stop', resolve, { once: true }));
    recorder.stop();
    await stopped;
    close();
    const said = await hear(new Blob(parts, { type: recorder.mimeType }), (share, message = '') => mine === turn && set({ share, message }));
    if (mine !== turn) return;
    if (!said) return fail(NOTHING_HEARD);
    set(OFF);
    if (sendIt) submit(said);
    else addSaid(said);
    focus();
  } catch (error) {
    if (mine === turn) fail(whatWentWrong(error));
  }
}

/** Throws away what was said, and any trouble with it. */
export function dropSpeaking(): void {
  const { phase } = useVoice.getState();
  turn++;
  close();
  if (phase === 'writing') stopHearing();
  set(OFF);
}

/** From a key or the search: opens the copilot and listens, or sends what was said. */
export function speakToCopilot(): void {
  setView({ rightTab: 'copilot', copilotOpen: true });
  const { phase } = useVoice.getState();
  if (phase === 'listening') return void finishSpeaking(true);
  // Without Claude there is nobody to talk to, and the panel says how to connect it.
  if (useApp.getState().settings?.providers.some((p) => p.id === 'anthropic' && p.hasKey)) void startSpeaking();
}
