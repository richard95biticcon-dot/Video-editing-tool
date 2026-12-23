import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { hear, prepareToHear, stopHearing, submit, addSaid } = vi.hoisted(() => ({ hear: vi.fn(), prepareToHear: vi.fn(), stopHearing: vi.fn(), submit: vi.fn(), addSaid: vi.fn() }));
vi.mock('../../local/hear', () => ({ hear, prepareToHear, stopHearing }));
vi.mock('./text', () => ({ submit, addSaid, focus: () => {} }));
vi.mock('../../state/transport', () => ({ pause: () => {} }));
vi.mock('../../state/view', () => ({ setView: () => {} }));
const { dropSpeaking, finishSpeaking, startSpeaking, useVoice } = await import('./voice');

/** How many microphones are open. */
let microphones = 0;
class Recorder extends EventTarget {
  mimeType = 'audio/webm';
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  constructor(readonly stream: MediaStream) {
    super();
  }
  start(): void {}
  stop(): void {
    this.ondataavailable?.({ data: new Blob(['x']) });
    queueMicrotask(() => this.dispatchEvent(new Event('stop')));
  }
}
class Context {
  createAnalyser = () => ({ fftSize: 0, getFloatTimeDomainData: () => {} });
  createMediaStreamSource = () => ({ connect: () => {} });
  close = async () => {};
}
const microphone = (): MediaStream => {
  microphones++;
  const track = { stop: () => void microphones--, addEventListener: () => {} };
  return { getTracks: () => [track], getAudioTracks: () => [track] } as unknown as MediaStream;
};
const getUserMedia = vi.fn(async () => microphone());

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('MediaRecorder', Recorder);
  vi.stubGlobal('AudioContext', Context);
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  prepareToHear.mockResolvedValue(undefined);
  hear.mockResolvedValue('Cut the pause.');
});
afterEach(() => {
  dropSpeaking();
  expect(microphones).toBe(0);
  vi.clearAllMocks();
  vi.useRealTimers();
});
const speak = async (milliseconds = 1000) => {
  await startSpeaking();
  expect(useVoice.getState().phase).toBe('listening');
  vi.advanceTimersByTime(milliseconds);
};

describe('speaking to the copilot', () => {
  it('sends what was said, or leaves it in the field to be read first', async () => {
    await speak();
    await finishSpeaking(true);
    expect(submit).toHaveBeenCalledWith('Cut the pause.');
    await speak();
    await finishSpeaking(false);
    expect(addSaid).toHaveBeenCalledWith('Cut the pause.');
    expect(useVoice.getState()).toMatchObject({ phase: 'off', trouble: null });
  });

  it('forgets what was thrown away, also when it is written down later', async () => {
    let tell = (_: string) => {};
    hear.mockReturnValue(new Promise((resolve) => (tell = resolve)));
    await speak();
    const written = finishSpeaking(true);
    await vi.waitFor(() => expect(hear).toHaveBeenCalled());
    dropSpeaking();
    expect(stopHearing).toHaveBeenCalled();
    await speak();
    tell('Delete everything.');
    await written;
    expect(submit).not.toHaveBeenCalled();
    expect(useVoice.getState().phase).toBe('listening');
  });

  it('closes a microphone that was allowed after the person had given up', async () => {
    let allow = () => {};
    getUserMedia.mockReturnValueOnce(new Promise((resolve) => (allow = () => resolve(microphone()))));
    const starting = startSpeaking();
    expect(useVoice.getState().phase).toBe('asking');
    dropSpeaking();
    allow();
    await starting;
    expect(useVoice.getState().phase).toBe('off');
  });

  it('says why nothing came of it', async () => {
    hear.mockResolvedValue('');
    await speak();
    await finishSpeaking(true);
    expect(useVoice.getState().trouble?.message).toBe('Nothing was heard.');
    await speak(50);
    await finishSpeaking(true);
    expect(useVoice.getState().trouble?.message).toBe('Nothing was heard.');
    expect(hear).toHaveBeenCalledTimes(1);
    getUserMedia.mockRejectedValueOnce(new DOMException('', 'NotAllowedError'));
    await startSpeaking();
    expect(useVoice.getState()).toMatchObject({ phase: 'off', trouble: { message: expect.stringMatching(/microphone/) } });
    expect(submit).not.toHaveBeenCalled();
  });

  it('writes down what there is when the microphone was forgotten', async () => {
    await speak(3 * 60_000);
    await vi.waitFor(() => expect(addSaid).toHaveBeenCalledWith('Cut the pause.'));
  });
});
