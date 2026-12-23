/** Recording a voice while the video plays. It lives outside the panel, so that opening another one does not lose a take. */
import { encodeWav } from '@cutroom/engine';
import { exactFps, sequenceDuration } from '@cutroom/core';
import { create } from 'zustand';
import { showError, toast } from '../../../state/app';
import { stopAudition } from '../../../state/audition';
import { getProject, getSequence, run, select, undo } from '../../../state/project';
import { currentFrame, getPlayer, pause, seek, useTransport } from '../../../state/transport';
import { importFiles, whenUsable } from '../../../state/uploads';
import { useAudio } from './store';

interface TakeState {
  phase: 'idle' | 'asking' | 'counting' | 'recording' | 'saving';
  /** 3, 2, 1 */
  count: number;
  /** When recording began, by the clock of the page. */
  since: number;
}
export const useTake = create<TakeState>(() => ({ phase: 'idle', count: 0, since: 0 }));
const set = useTake.setState;

interface Microphone {
  stream: MediaStream;
  context: AudioContext;
  meter: AnalyserNode;
}
let microphone: Microphone | null = null;
let recorder: MediaRecorder | null = null;
/** Ends the count-in. */
let giveUp: (() => void) | null = null;
let keep = true;

/** Loudest point of the last moment, 0 to 1. */
export function heard(): number {
  if (!microphone) return 0;
  const samples = new Float32Array(microphone.meter.fftSize);
  microphone.meter.getFloatTimeDomainData(samples);
  return samples.reduce((peak, x) => Math.max(peak, Math.abs(x)), 0);
}

const REASONS: Record<string, [message: string, hint: string]> = {
  NotAllowedError: ['The browser does not let this page use the microphone.', 'Allow it with the icon beside the address, then press Record again. On a Mac, the browser also needs it in System Settings, Privacy, Microphone.'],
  NotFoundError: ['No microphone was found.', 'Plug one in, or bring a finished recording in through Media.'],
  OverconstrainedError: ['That microphone is not there any more.', 'Choose another one.'],
  NotReadableError: ['The microphone is busy.', 'Another program is using it. Close that one, then press Record again.'],
};

async function open(deviceId: string): Promise<Microphone> {
  // Speakers next to a microphone would be recorded too; everything else a browser does to a voice makes it worse.
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { ...(deviceId === 'default' ? {} : { deviceId: { exact: deviceId } }), echoCancellation: useAudio.getState().hear, noiseSuppression: false, autoGainControl: false } });
  const context = new AudioContext();
  const meter = context.createAnalyser();
  meter.fftSize = 2048;
  context.createMediaStreamSource(stream).connect(meter);
  return { stream, context, meter };
}

function close(): void {
  microphone?.stream.getTracks().forEach((track) => track.stop());
  void microphone?.context.close();
  microphone = null;
  recorder = null;
  giveUp = null;
  getPlayer()?.setVolume(useTransport.getState().volume);
  set({ phase: 'idle', count: 0 });
}

const second = () => new Promise<void>((resolve, reject) => {
  const timer = setTimeout(resolve, 1000);
  giveUp = () => {
    clearTimeout(timer);
    reject(new DOMException('Stopped', 'AbortError'));
  };
});

/** Starts the timeline and says how long after `began` its first frame was there. */
function playAlong(from: number, began: number): Promise<number> {
  const rate = exactFps(getSequence().fps);
  if (from >= sequenceDuration(getSequence()) - 1) return Promise.resolve(0);
  return new Promise((resolve) => {
    const done = (lead: number) => {
      off();
      clearTimeout(timer);
      resolve(lead);
    };
    const off = useTransport.subscribe(({ playing, waiting, frame }) => {
      if (playing && !waiting && frame > from) done(Math.max(0, (performance.now() - began) / 1000 - (frame - from) / rate));
    });
    const timer = setTimeout(() => done(0), 4000);
    getPlayer()?.setVolume(useAudio.getState().hear ? useTransport.getState().volume : 0);
    getPlayer()?.play({ from });
  });
}

export async function record(): Promise<void> {
  if (useTake.getState().phase !== 'idle') return;
  stopAudition();
  pause();
  set({ phase: 'asking' });
  const from = currentFrame();
  const projectId = getProject().id;
  try {
    if (!navigator.mediaDevices) throw new DOMException('', 'NotFoundError');
    microphone = await open(useAudio.getState().microphone);
    for (const count of [3, 2, 1]) {
      set({ phase: 'counting', count });
      await second();
    }
    const pieces: Blob[] = [];
    recorder = new MediaRecorder(microphone.stream, { audioBitsPerSecond: 256_000 });
    recorder.ondataavailable = ({ data }) => pieces.push(data);
    const finished = new Promise<void>((resolve) => { recorder!.onstop = () => resolve(); });
    const started = new Promise<void>((resolve) => { recorder!.onstart = () => resolve(); });
    keep = true;
    recorder.start(1000);
    await started;
    const began = performance.now();
    set({ phase: 'recording', since: began });
    const lead = playAlong(from, began);
    await finished;
    pause();
    seek(from);
    if (!keep) return;
    set({ phase: 'saving' });
    await save(new Blob(pieces, { type: recorder.mimeType }), { from, lead: await lead, projectId });
  } catch (error) {
    const reason = error instanceof DOMException && error.name !== 'AbortError' ? REASONS[error.name] : undefined;
    if (reason) toast(reason[0], { tone: 'error', detail: reason[1] });
    else if (!(error instanceof DOMException && error.name === 'AbortError')) showError(error, 'The take was not saved.');
  } finally {
    close();
  }
}

export function stop(): void {
  giveUp?.();
  if (recorder?.state === 'recording') recorder.stop();
}

export function throwAway(): void {
  keep = false;
  const from = useTake.getState().phase === 'recording';
  stop();
  if (from) toast('That take was thrown away.');
}

const QUIET = 0.004;

/** The louder side as a plain sound file. Files straight from the recorder do not know their own length, and a voice is one channel. */
async function toFile(blob: Blob, name: string): Promise<{ file: File; seconds: number; quiet: boolean }> {
  const sound = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await blob.arrayBuffer());
  const peak = (side: Float32Array) => side.reduce((most, x) => Math.max(most, Math.abs(x)), 0);
  const [best] = Array.from({ length: sound.numberOfChannels }, (_, i) => sound.getChannelData(i)).map((side) => ({ side, peak: peak(side) })).sort((a, b) => b.peak - a.peak);
  const voice = new AudioBuffer({ length: sound.length, numberOfChannels: 1, sampleRate: sound.sampleRate });
  voice.copyToChannel(best!.side as Float32Array<ArrayBuffer>, 0);
  return { file: new File([encodeWav(voice)], `${name}.wav`, { type: 'audio/wav' }), seconds: sound.duration, quiet: best!.peak < QUIET };
}

async function save(blob: Blob, { from, lead, projectId }: { from: number; lead: number; projectId: string }): Promise<void> {
  const takes = Object.values(getProject().assets).filter((a) => a.name.startsWith('Voice take ')).length;
  const name = `Voice take ${takes + 1}`;
  const { file, seconds, quiet } = await toFile(blob, name);
  const [asset] = await importFiles([{ file }], { role: 'voiceover' });
  if (!asset || getProject().id !== projectId) return;
  await whenUsable(asset.id);
  const at = from / exactFps(getSequence().fps);
  const done = run('add_clip', { assetId: asset.id, at, role: 'voice', name, ...(lead > 0 && lead < seconds - 0.1 ? { from: lead } : {}) });
  if (!done) return;
  select([done.output.clipId]);
  if (quiet) toast(`${name} is nearly silent.`, { tone: 'error', detail: 'Check that the right microphone is chosen and that it is not muted, then record again.', action: { label: 'Take it off', run: undo } });
  else toast(`${name} is on the timeline.`, { tone: 'ok', action: { label: 'Undo', run: undo } });
}
