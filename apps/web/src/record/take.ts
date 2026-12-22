/** One take: counts down, starts every recorder in the same moment, writes each second to disk, and stops them together. */
import { getProject } from '../state/project';
import { heard, whenLost } from './feeds';
import { bitsFor, pickType, type Picture } from './format';
import { elapsed, getRecord, lineOf, notYet, setRecord, stemOf, useChoices, wanted, type Part, type Take, type Trouble } from './store';
import { lookAfter, openTape, type Tape } from './tape';
import { BROKE, NO_RECORDER, NO_ROOM, NOT_STARTED, NOT_WRITTEN, NOTHING } from './trouble';

interface Machine {
  what: Part;
  recorder: MediaRecorder;
  tape: Tape;
  /** Resolves once the last piece is written, or could not be. */
  done: Promise<void>;
}
interface Running {
  takeId: string;
  machines: Machine[];
  /** Loudest point so far. */
  peak: number | null;
  listening: ReturnType<typeof setInterval>;
}
let running: Running | null = null;
/** Lets go of the takes this window looks after. */
const release = new Map<string, () => void>();
/** Ends the countdown. */
let giveUp: (() => void) | null = null;
/** Makes one sound of two. */
let mixer: AudioContext | null = null;

/** Milliseconds between two pieces. This much is lost when the browser crashes. */
const PIECE = 1000;
const SOUND_BITS = 192_000;
/** Below this the microphone heard nothing. */
export const QUIET = 0.004;

/** A recorder takes only one sound. */
function mixed(tracks: MediaStreamTrack[]): MediaStreamTrack[] {
  if (tracks.length < 2) return tracks;
  mixer = new AudioContext();
  // After the countdown the click is a while ago, and a browser may start this asleep. The file would be silent.
  void mixer.resume();
  const out = mixer.createMediaStreamDestination();
  for (const track of tracks) mixer.createMediaStreamSource(new MediaStream([track])).connect(out);
  return out.stream.getAudioTracks();
}
function closeMixer(): void {
  void mixer?.close();
  mixer = null;
}

const kinds = (): Part[] => wanted(getRecord().order, useChoices.getState().source);

/** What goes into the file. The voice belongs to the picture of the person, and to the screen when that is all there is. */
function tracksOf(what: Part, all: Part[]): MediaStreamTrack[] {
  const { feeds } = getRecord();
  const [picture] = feeds[what].stream?.getVideoTracks() ?? [];
  if (!picture) throw new DOMException('', 'InvalidStateError');
  const voice = feeds.microphone.stream?.getAudioTracks() ?? [];
  const shared = feeds.screen.stream?.getAudioTracks() ?? [];
  return [picture, ...(what === 'camera' ? voice : all.length > 1 ? shared : mixed([...voice, ...shared]))];
}

function build([picture, ...sound]: MediaStreamTrack[]): MediaRecorder {
  const { width = 1920, height = 1080, frameRate = 30 } = picture!.getSettings();
  const shape: Picture = { width, height, fps: Math.min(60, Math.max(24, frameRate)) };
  const mimeType = pickType((type) => MediaRecorder.isTypeSupported(type), shape, sound.length > 0);
  return new MediaRecorder(new MediaStream([picture!, ...sound]), {
    ...(mimeType ? { mimeType } : {}), videoBitsPerSecond: bitsFor(shape), audioBitsPerSecond: SOUND_BITS,
    // Not in the types yet. Without it only the very first picture may be a whole one, and jumping to any other place is slow.
    videoKeyFrameIntervalDuration: PIECE,
  } as MediaRecorderOptions);
}

/** Every piece goes to disk in its turn. The first one that cannot be written ends the take, with everything before it safe. */
function machine(what: Part, recorder: MediaRecorder, tape: Tape): Machine {
  let writing: Promise<void> = Promise.resolve();
  let broken = false;
  recorder.ondataavailable = ({ data }) => {
    if (!data.size || broken) return;
    const seconds = elapsed(getRecord());
    writing = writing.then(() => tape.write(data, seconds, recorder.mimeType || data.type)).catch((error: unknown) => {
      if (!broken) void finish(error instanceof Error && error.name === 'QuotaExceededError' ? NO_ROOM : NOT_WRITTEN);
      broken = true;
    });
  };
  recorder.onerror = () => void finish(BROKE);
  const stopped = new Promise<void>((resolve) => { recorder.onstop = () => resolve(); });
  return { what, recorder, tape, done: stopped.then(() => writing) };
}
const stop = (machines: Machine[]): void => {
  for (const { recorder } of machines) if (recorder.state !== 'inactive') recorder.stop();
};

const second = (): Promise<boolean> => new Promise((resolve) => {
  const timer = setTimeout(() => resolve(true), 1000);
  giveUp = () => {
    clearTimeout(timer);
    resolve(false);
  };
});

export async function begin(): Promise<void> {
  const { phase, order } = getRecord();
  if (phase !== 'setup' || !order || notYet(getRecord(), useChoices.getState().source)) return;
  if (typeof MediaRecorder === 'undefined') {
    setRecord({ trouble: NO_RECORDER });
    return;
  }
  const { countdown } = useChoices.getState();
  setRecord({ trouble: null, phase: 'counting', count: countdown });
  const takeId = crypto.randomUUID();
  release.set(takeId, lookAfter(takeId));
  const name = stemOf(lineOf(getRecord()));
  const all = kinds();
  const machines: Machine[] = [];
  try {
    const tapes = await Promise.all(all.map((what) => openTape({ take: takeId, projectId: getProject().id, name, what })));
    for (let count = countdown; count > 0 && getRecord().phase === 'counting'; count--) {
      setRecord({ count });
      if (!(await second())) break;
    }
    if (getRecord().phase !== 'counting') return letGo(takeId);
    // Not before this point: whoever stops the countdown can still keep the take before.
    void throwAway();
    all.forEach((what, i) => machines.push(machine(what, build(tracksOf(what, all)), tapes[i]!)));
    // One right after the other, with nothing in between: this is what keeps camera and screen in step.
    for (const { recorder } of machines) recorder.start(PIECE);
    setRecord({ phase: 'recording', since: performance.now(), before: 0, safe: tapes.every((tape) => tape.safe) });
    const run: Running = {
      takeId, machines, peak: getRecord().feeds.microphone.state === 'on' ? 0 : null,
      listening: setInterval(() => { if (run.peak !== null && getRecord().phase === 'recording') run.peak = Math.max(run.peak, heard()); }, 60),
    };
    running = run;
  } catch {
    stop(machines);
    closeMixer();
    letGo(takeId);
    setRecord({ phase: 'setup', trouble: NOT_STARTED });
  }
}

/** Ends the countdown without recording. */
export function cancel(): void {
  if (getRecord().phase !== 'counting') return;
  setRecord({ phase: 'setup' });
  giveUp?.();
}

export function hold(): void {
  const now = getRecord();
  if (now.phase !== 'recording' || !running) return;
  for (const { recorder } of running.machines) if (recorder.state === 'recording') recorder.pause();
  setRecord({ phase: 'paused', before: elapsed(now) });
}

export function goOn(): void {
  if (getRecord().phase !== 'paused' || !running) return;
  for (const { recorder } of running.machines) if (recorder.state === 'paused') recorder.resume();
  setRecord({ phase: 'recording', since: performance.now() });
}

const named = (piece: Blob, { reel }: Tape): File => new File([piece], reel.name, { type: reel.type });

/** Stops and shows what was recorded. `why` when nobody pressed Stop. */
export async function finish(why: Trouble | null = null): Promise<void> {
  if (!running) return;
  const { takeId, machines, peak, listening } = running;
  running = null;
  clearInterval(listening);
  const seconds = elapsed(getRecord());
  setRecord({ phase: 'finishing', before: seconds });
  stop(machines);
  // A browser that never says that it has stopped must not keep the take from being seen.
  await Promise.race([Promise.all(machines.map((m) => m.done)), new Promise((resolve) => setTimeout(resolve, 8000))]);
  closeMixer();
  const parts = await Promise.all(machines.map(async ({ what, tape }) => ({ what, tape, file: named(await tape.file(), tape) }))).catch(() => []);
  if (parts.length && parts.every(({ file }) => file.size)) {
    setRecord({ phase: 'review', take: { id: takeId, seconds, parts, peak, why } });
    return;
  }
  letGo(takeId);
  setRecord({ phase: 'setup', trouble: why ?? NOTHING });
}

/** No longer looked after by this window. What is still on disk is offered when the project is opened the next time. */
export function letGo(takeId: string): void {
  release.get(takeId)?.();
  release.delete(takeId);
}

/** Deletes the take that was not kept. */
export async function throwAway(): Promise<void> {
  const { take } = getRecord();
  if (!take) return;
  setRecord({ take: null });
  await Promise.all(take.parts.map(({ tape }) => tape.erase())).catch(() => {});
  letGo(take.id);
}

/** The page of the project was left: stops at once. What was recorded stays on disk for the next time. */
export function abandon(): void {
  giveUp?.();
  const { take } = getRecord();
  if (take) letGo(take.id);
  if (!running) return;
  const { takeId, machines, listening } = running;
  running = null;
  clearInterval(listening);
  stop(machines);
  closeMixer();
  void Promise.all(machines.map((m) => m.done)).then(() => letGo(takeId));
}

/** A take from an earlier visit, as if it had just been recorded. */
export async function takeOf(tapes: Tape[]): Promise<Take> {
  const { take } = tapes[0]!.reel;
  release.set(take, lookAfter(take));
  const parts = await Promise.all(tapes.map(async (tape) => ({ what: tape.reel.what, tape, file: named(await tape.file(), tape) })));
  return { id: take, seconds: Math.max(...tapes.map(({ reel }) => reel.seconds)), parts, peak: null, why: null };
}

whenLost((why) => {
  cancel();
  void finish(why);
});
