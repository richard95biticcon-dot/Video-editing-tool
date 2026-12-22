/** Camera, microphone and screen while the recording window is open. */
import { getRecord, setRecord, useChoices, type Feed, type FeedKind, type Trouble } from './store';
import { ended, troubleOf } from './trouble';

/** Later answers of the browser count, earlier ones are closed again. */
const turns: Record<FeedKind, number> = { camera: 0, microphone: 0, screen: 0 };
const put = (kind: FeedKind, feed: Feed): void => setRecord((s) => ({ feeds: { ...s.feeds, [kind]: feed } }));
const halt = (stream: MediaStream | null): void => stream?.getTracks().forEach((track) => track.stop());

/** Somebody who has to know when a device goes away: the running recording. */
let onLost: (why: Trouble) => void = () => {};
export const whenLost = (tell: (why: Trouble) => void): void => void (onLost = tell);

export function closeFeed(kind: FeedKind): void {
  turns[kind]++;
  halt(getRecord().feeds[kind].stream);
  if (kind === 'microphone') closeMeter();
  put(kind, { state: 'off', stream: null, trouble: null });
}

async function open(kind: FeedKind, ask: () => Promise<MediaStream>): Promise<void> {
  // Somebody is there and has pressed something.
  setRecord({ waiting: false });
  // A camera can refuse to be opened twice, so the old picture goes first.
  closeFeed(kind);
  const turn = turns[kind];
  put(kind, { state: 'asking', stream: null, trouble: null });
  try {
    const stream = await ask();
    if (turn !== turns[kind]) {
      halt(stream);
      return;
    }
    for (const track of stream.getTracks()) {
      track.addEventListener('ended', () => {
        // The sound of a shared tab may stop while its picture goes on.
        if (turn !== turns[kind] || (kind === 'screen' && track.kind === 'audio')) return;
        const why = ended(kind);
        closeFeed(kind);
        put(kind, { state: 'trouble', stream: null, trouble: why });
        onLost(why);
      });
    }
    if (kind === 'microphone') openMeter(stream);
    put(kind, { state: 'on', stream, trouble: null });
  } catch (error) {
    if (turn === turns[kind]) put(kind, { state: 'trouble', stream: null, trouble: troubleOf(kind, error) });
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Camera and microphone

/** Everything a browser does to a voice makes it worse. */
const RAW = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
const the = (deviceId: string): MediaTrackConstraints => (deviceId ? { deviceId: { exact: deviceId } } : {});

const picture = (deviceId: string): MediaTrackConstraints => {
  const { size } = useChoices.getState();
  return { ...the(deviceId), width: { ideal: Math.round((size * 16) / 9) }, height: { ideal: size }, frameRate: { ideal: 30 } };
};
const sound = (deviceId: string): MediaTrackConstraints => ({ ...the(deviceId), ...RAW });

const devices = (): MediaDevices => {
  if (!navigator.mediaDevices) throw new DOMException('', 'SecurityError');
  return navigator.mediaDevices;
};
const named = (error: unknown): string => (error instanceof Error ? error.name : '');

/** The device of last time may be at home. Then the one the computer uses by itself is better than none. */
async function withDevices(of: (camera: string, microphone: string) => MediaStreamConstraints): Promise<MediaStream> {
  const { camera, microphone } = useChoices.getState();
  try {
    return await devices().getUserMedia(of(camera, microphone));
  } catch (error) {
    if (named(error) !== 'OverconstrainedError' || !(camera || microphone)) throw error;
    return devices().getUserMedia(of('', ''));
  }
}

const muted = (): boolean => useChoices.getState().microphone === 'none';

export const openCamera = (): Promise<void> => open('camera', () => withDevices((camera) => ({ video: picture(camera) })));

export async function openMicrophone(): Promise<void> {
  if (muted()) closeFeed('microphone');
  else await open('microphone', () => withDevices((_, microphone) => ({ audio: sound(microphone) })));
}

/** Asks for both in one question, and one by one when that fails for another reason than a no: a computer without a microphone still has a camera. */
export async function openPerson(): Promise<void> {
  if (muted()) {
    closeFeed('microphone');
    return openCamera();
  }
  const both = withDevices((camera, microphone) => ({ video: picture(camera), audio: sound(microphone) }));
  const part = (pick: (stream: MediaStream) => MediaStreamTrack[], alone: () => Promise<MediaStream>) => () => both.then((stream) => new MediaStream(pick(stream)), (error: unknown) => {
    if (named(error) === 'NotAllowedError' || named(error) === 'SecurityError') throw error;
    return alone();
  });
  await Promise.all([
    open('camera', part((s) => s.getVideoTracks(), () => withDevices((camera) => ({ video: picture(camera) })))),
    open('microphone', part((s) => s.getAudioTracks(), () => withDevices((_, microphone) => ({ audio: sound(microphone) })))),
  ]);
}

// ---------------------------------------------------------------------------------------------------------------------
// Screen

/** Not in every browser, and not yet in the types. */
declare const CaptureController: (new () => { setFocusBehavior?: (behaviour: 'no-focus-change') => void }) | undefined;

/** The browser shows its own window to choose a tab, a window or the whole screen. */
export const openScreen = (): Promise<void> => open('screen', () => {
  const controller = typeof CaptureController === 'undefined' ? null : new CaptureController();
  // Otherwise the chosen tab comes to the front at once, before anybody has pressed Record.
  controller?.setFocusBehavior?.('no-focus-change');
  const wish = { video: { frameRate: { ideal: 30, max: 60 } }, audio: { ...RAW, channelCount: 2 }, systemAudio: 'include', surfaceSwitching: 'include', ...(controller ? { controller } : {}) };
  if (!navigator.mediaDevices?.getDisplayMedia) throw new DOMException('', 'NotSupportedError');
  return navigator.mediaDevices.getDisplayMedia(wish as DisplayMediaStreamOptions);
});

// ---------------------------------------------------------------------------------------------------------------------
// How loud it is

let meter: { context: AudioContext; analyser: AnalyserNode } | null = null;
const samples = new Float32Array(2048);

function openMeter(stream: MediaStream): void {
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  analyser.fftSize = samples.length;
  context.createMediaStreamSource(stream).connect(analyser);
  meter = { context, analyser };
}

function closeMeter(): void {
  void meter?.context.close();
  meter = null;
}

/** Loudest point the microphone heard in the last moment, 0 to 1. */
export function heard(): number {
  if (!meter) return 0;
  // The click may be a while ago by the time the browser has asked, and then it may start asleep.
  if (meter.context.state === 'suspended') void meter.context.resume();
  meter.analyser.getFloatTimeDomainData(samples);
  return samples.reduce((peak, x) => Math.max(peak, Math.abs(x)), 0);
}

export function closeFeeds(): void {
  closeFeed('camera');
  closeFeed('microphone');
  closeFeed('screen');
}
