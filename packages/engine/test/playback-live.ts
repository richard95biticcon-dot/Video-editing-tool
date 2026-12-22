import type { Clip, Project } from '@cutroom/core';
import type { PlayerState } from '../src/contract';
import { createPlayer } from '../src/player';
import { assert, near, test } from './harness';
import { audioTrack, clip, crackle, edit, expected, inDb, mediaUrl, network, numberIn, pause, pitch, RATE, rms, soundAsset, videoAsset, videoTrack, WatchedDecoder } from './playback-kit';

// ---------------------------------------------------------------------------------------------------------------------
// Listening in on the speakers

const native = AudioNode.prototype.connect as (this: AudioNode, to: AudioNode) => AudioNode;

/** Everything that goes to the sound card, with its place on the audio clock. */
class Tap {
  static last: Tap;
  private readonly blocks: { at: number; samples: Float32Array }[] = [];

  constructor(readonly context: AudioContext) {
    Tap.last = this;
  }

  async listen(node: AudioNode): Promise<void> {
    const code = `registerProcessor('tap', class extends AudioWorkletProcessor {
      process([[left]]) {
        if (left) this.port.postMessage({ at: currentFrame, samples: left.slice() });
        return true;
      }
    });`;
    await this.context.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
    const tap = new AudioWorkletNode(this.context, 'tap', { numberOfOutputs: 1 });
    tap.port.onmessage = ({ data }) => this.blocks.push(data);
    native.call(node, tap);
    native.call(tap, this.context.destination);
  }

  /** What the listener heard between two moments of `performance.now()`. */
  heard(from: number, to: number): Float32Array {
    const { contextTime = 0, performanceTime = 0 } = this.context.getOutputTimestamp();
    const sample = (time: number) => Math.round((contextTime + (time - performanceTime) / 1000) * RATE);
    const [a, b] = [sample(from), sample(to)];
    const out = new Float32Array(b - a);
    for (const { at, samples } of this.blocks) {
      for (let i = Math.max(0, a - at); i < samples.length && at + i < b; i++) out[at + i - a] = samples[i]!;
    }
    return out;
  }
}

AudioNode.prototype.connect = function (this: AudioNode, to: AudioNode) {
  if (to instanceof AudioDestinationNode && this.context instanceof AudioContext) void new Tap(this.context).listen(this);
  return native.call(this, to);
} as typeof AudioNode.prototype.connect;

// ---------------------------------------------------------------------------------------------------------------------

interface Drawn {
  frame: number;
  /** The number that was on the canvas. */
  number: number | null;
  time: number;
}

function open(project: Project, sequenceId: string) {
  const canvas = document.createElement('canvas');
  document.body.replaceChildren(canvas);
  // The browser empties a canvas after showing it, unless it is told that somebody wants to read it later.
  const context = canvas.getContext.bind(canvas) as (type: string, options: object) => RenderingContext | null;
  canvas.getContext = ((type: string, options: object) => context(type, { ...options, preserveDrawingBuffer: true })) as typeof canvas.getContext;
  const player = createPlayer({ canvas, mediaUrl });
  player.resize(320, 180);
  const drawn: Drawn[] = [];
  const problems: string[] = [];
  const states: PlayerState[] = [];
  player.on('state', (state) => states.push(state));
  player.on('frame', (frame) => drawn.push({ frame, number: numberIn(canvas, 320, 180), time: performance.now() }));
  player.on('problem', ({ message }) => problems.push(message));
  player.load(project, sequenceId);
  const until = async (done: () => boolean, ms: number, what: string): Promise<void> => {
    const started = performance.now();
    while (!done()) {
      assert(performance.now() - started < ms, `${what}: not within ${ms} ms`);
      await pause(5);
    }
  };
  /** Waits until a paused player shows a frame, and returns the number in it. */
  const shows = async (number: number | null, ms = 1500): Promise<void> => {
    const started = performance.now();
    let seen: number | null = null;
    while (performance.now() - started < ms) {
      await new Promise(requestAnimationFrame);
      seen = numberIn(canvas, 320, 180);
      if (seen === number) return;
    }
    throw new Error(`expected ${number} on the canvas, but it shows ${seen}`);
  };
  return { canvas, player, drawn, problems, states, until, shows };
}

const n30 = videoAsset('n30.mp4');
const sync = videoAsset('sync.mp4', { hasAudio: true, files: { original: '/media/sync.mp4', audio: '/media/sync.wav' } });

test('three seconds play in three seconds, with the right pictures', async () => {
  const { project, seq } = edit([n30], [videoTrack([clip(n30, 0, 150)])]);
  const { player, drawn, until } = open(project, seq.id);
  await pause(300);
  player.play({ from: 0 });
  await until(() => drawn.length > 0, 1000, 'the first frame');
  await pause(3000);
  player.pause();
  const wrong = drawn.filter((d) => d.number !== d.frame);
  assert(!wrong.length, `${wrong.length} of ${drawn.length} wrong: ${wrong.slice(0, 5).map((d) => `${d.frame} shows ${d.number}`).join(', ')}`);
  assert(drawn.every((d, i) => !i || d.frame > drawn[i - 1]!.frame), 'frames only go forward');
  const [a, b] = [drawn[5]!, drawn.at(-1)!];
  console.log(`::       ${drawn.length} drawn of ${b.frame - drawn[0]!.frame + 1}, ${(((b.frame - a.frame) * 1000) / (b.time - a.time)).toFixed(2)} fps`);
  near(((b.frame - a.frame) * 1000) / (b.time - a.time), 30, 0.7, 'frames per second');
  assert(drawn.length > 60, `only ${drawn.length} pictures in three seconds`);
  player.dispose();
});

test('the flash is seen when the beep is heard', async () => {
  const { project, seq } = edit([sync], [videoTrack([clip(sync, 0, 300)], { role: 'main' })]);
  const { player, drawn, canvas, until } = open(project, seq.id);
  const flashes: number[] = [];
  let white = false;
  const eye = new OffscreenCanvas(320, 180).getContext('2d', { willReadFrequently: true })!;
  player.on('frame', () => {
    eye.drawImage(canvas, 0, 0);
    const { data } = eye.getImageData(0, 100, 320, 70);
    let light = 0;
    for (let i = 1; i < data.length; i += 4) light += data[i]!;
    const now = light / (data.length / 4) > 200;
    if (now && !white) flashes.push(performance.now());
    white = now;
  });
  await pause(300);
  player.play({ from: 15 });
  await until(() => drawn.length > 0, 1000, 'the first frame');
  await pause(3600);
  const late: number[] = [];
  for (const seen of flashes) {
    const sound = Tap.last.heard(seen - 300, seen + 300);
    const beep = sound.findIndex((x) => Math.abs(x) > 0.05);
    assert(beep >= 0, 'no beep near a flash');
    // A picture is on the screen about one refresh after it was drawn.
    late.push(seen + 16 - (seen - 300 + (beep / RATE) * 1000));
  }
  player.dispose();
  console.log(`::       picture minus sound: ${late.map((ms) => ms.toFixed(0)).join(', ')} ms`);
  assert(flashes.length >= 3, `only ${flashes.length} flashes`);
  for (const ms of late) near(ms, 0, 40, 'picture against sound in ms');
});


const tone = soundAsset('tone.wav', 12);
const loud = (c: Clip, audio: Partial<Clip['audio']>): Clip => ({ ...c, audio: { ...c.audio, ...audio } });

test('volume and mute are heard at once, without a gap or a click', async () => {
  const { project, seq } = edit([tone], [audioTrack([clip(tone, 0, 300)])]);
  const { player } = open(project, seq.id);
  const change = (audio: Partial<Clip['audio']>): void => {
    const track = seq.tracks[0]!;
    player.load({ ...project, sequences: { [seq.id]: { ...seq, tracks: [{ ...track, clips: [loud(track.clips[0]!, audio)] }] } } }, seq.id);
  };
  await pause(200);
  player.play({ from: 0 });
  await pause(900);
  const delays: number[] = [];
  for (const [audio, level] of [[{ volume: -20 }, 0.025], [{ volume: 0 }, 0.25], [{ muted: true }, 0], [{ muted: false }, 0.25]] as const) {
    const before = performance.now();
    change(audio);
    await pause(450);
    const sound = Tap.last.heard(before - 60, before + 300);
    // The first moment from which on the level is the new one.
    let from = 0;
    for (let at = 0; at + 240 < sound.length; at += 48) {
      const peak = sound.subarray(at, at + 240).reduce((most, x) => Math.max(most, Math.abs(x)), 0);
      if (Math.abs(peak - level) > 0.02 + level * 0.05) from = at + 48;
    }
    delays.push((from / RATE) * 1000 - 60);
    near(crackle(sound, 0.01, 0.35), 0, 2e-3, `crackle when it becomes ${JSON.stringify(audio)}`);
  }
  player.dispose();
  console.log(`::       heard after ${delays.map((ms) => ms.toFixed(0)).join(', ')} ms`);
  for (const ms of delays) near(ms, 50, 60, 'delay in ms');
});

test('a loop goes round without a pause', async () => {
  const { project, seq } = edit([n30, tone], [videoTrack([clip(n30, 0, 150)]), audioTrack([clip(tone, 0, 150)])]);
  const { player, drawn, states } = open(project, seq.id);
  await pause(300);
  player.setLoop(true);
  player.play({ from: 40, to: 60 });
  await pause(2600);
  const sound = Tap.last.heard(performance.now() - 1500, performance.now() - 300);
  player.pause();
  player.dispose();
  const wrong = drawn.filter((d) => d.number !== d.frame);
  assert(!wrong.length, `${wrong.length} of ${drawn.length} wrong: ${wrong.slice(0, 5).map((d) => `${d.frame} shows ${d.number}`).join(', ')}`);
  assert(drawn.every((d) => d.frame >= 40 && d.frame < 60), 'stays between 40 and 60');
  const laps = drawn.filter((d, i) => i && d.frame < drawn[i - 1]!.frame).length;
  near(laps, 3, 1, 'laps');
  near(((drawn.length - 1) * 1000) / (drawn.at(-1)!.time - drawn[0]!.time), 30, 3, 'pictures per second');
  assert(!states.slice(1).some((s) => s.waiting), 'never waits');
  let quiet = 0;
  for (let at = 0; at + 240 < sound.length; at += 240) if (sound.subarray(at, at + 240).every((x) => Math.abs(x) < 0.1)) quiet++;
  assert(quiet <= 3, `${quiet * 5} ms of silence in the loop`);
});

test('fast, slow and backwards', async () => {
  const { project, seq } = edit([n30, tone], [videoTrack([clip(n30, 0, 300)]), audioTrack([clip(tone, 0, 300)])]);
  const { player, drawn, until } = open(project, seq.id);
  await pause(300);
  for (const [rate, from] of [[2, 0], [-1, 150], [-4, 280], [8, 0], [0.5, 20]] as const) {
    player.setRate(rate);
    drawn.length = 0;
    player.play({ from });
    await until(() => drawn.length > 1, 1500, `${rate}x starts`);
    await pause(900);
    const sound = Tap.last.heard(performance.now() - 500, performance.now() - 200);
    player.pause();
    const [a, b] = [drawn[1]!, drawn.at(-1)!];
    const pace = ((b.frame - a.frame) * 1000) / (b.time - a.time) / 30;
    const exact = drawn.filter((d) => d.number === d.frame).length / drawn.length;
    console.log(`::       ${rate}x: ${drawn.length} pictures, ${(exact * 100).toFixed(0)} % exact, pace ${pace.toFixed(2)}`);
    near(pace, rate, Math.abs(rate) * 0.08, `pace at ${rate}x`);
    assert(drawn.length > (Math.abs(rate) >= 4 ? 8 : 12), `${drawn.length} pictures at ${rate}x`);
    if (rate > 0 && rate <= 2) {
      near(pitch(sound, 0.02, 0.28), 440, 3, `pitch at ${rate}x`);
      near(inDb(rms(sound, 0.02, 0.28)), inDb(0.25 / Math.SQRT2), 1, `level at ${rate}x`);
    }
  }
  player.dispose();
});

test('paused: any frame on demand, and the newest one wins while dragging', async () => {
  const { project, seq } = edit([n30, tone], [videoTrack([clip(n30, 0, 300)]), audioTrack([clip(tone, 0, 300)])]);
  const { player, shows, canvas } = open(project, seq.id);
  await shows(0);
  const took: number[] = [];
  for (const frame of [100, 7, 299, 150, 151, 149, 0]) {
    const asked = performance.now();
    player.seek(frame);
    await shows(frame);
    took.push(performance.now() - asked);
    await pause(20);
  }
  console.log(`::       seeks took ${took.map((ms) => ms.toFixed(0)).join(', ')} ms`);
  assert(Math.max(...took) < 400, 'a seek took too long');

  await pause(400);
  const seen = new Set<number | null>();
  const started = performance.now();
  for (let i = 0; i <= 60; i++) {
    player.seek(20 + i * 4);
    await new Promise(requestAnimationFrame);
    seen.add(numberIn(canvas, 320, 180));
  }
  const ended = performance.now();
  await shows(260);
  console.log(`::       ${seen.size} different pictures in a drag over 60 places, ${(ended - started).toFixed(0)} ms`);
  assert(seen.size >= 8, `only ${seen.size} pictures while dragging`);
  await pause(250);
  const scrub = Tap.last.heard(started, ended + 60);
  let heard = 0;
  for (let at = 0; at + 480 < scrub.length; at += 480) if (scrub.subarray(at, at + 480).some((x) => Math.abs(x) > 0.1)) heard++;
  console.log(`::       sound during ${((heard * 480) / scrub.length * 100).toFixed(0)} % of the drag`);
  assert((heard * 480) / scrub.length > 0.4, 'scraps of sound while dragging');
  const after = Tap.last.heard(performance.now() - 100, performance.now() - 40);
  near(rms(after, 0, 0.05), 0, 1e-4, 'silence after the drag');
  player.dispose();
});

test('dragging during playback goes on from the new place', async () => {
  const { project, seq } = edit([n30], [videoTrack([clip(n30, 0, 300)])]);
  const { player, drawn, until } = open(project, seq.id);
  await pause(200);
  player.play({ from: 0 });
  await until(() => drawn.length > 5, 1500, 'playback');
  for (let i = 0; i < 20; i++) {
    player.seek(100 + i * 2);
    await pause(16);
  }
  assert(player.state.playing, 'still counts as playing');
  drawn.length = 0;
  await until(() => drawn.length > 8, 1500, 'playback after the drag');
  near(drawn[0]!.frame, 139, 2, 'first frame after the drag');
  player.pause();
  player.dispose();
});

test('many short cuts between three files play without a wrong picture', async () => {
  const files = ['n30.mp4', 'long-gop.mp4', 'n24.mp4'].map((name) => videoAsset(name));
  const clips = Array.from({ length: 24 }, (_, i) => clip(files[i % 3]!, i * 12, 12, { sourceIn: ((i * 37) % 70) / 10 }));
  const { project, seq } = edit(files, [videoTrack(clips)]);
  const { player, drawn, states } = open(project, seq.id);
  await pause(500);
  player.play({ from: 0 });
  await pause(6000);
  player.pause();
  player.dispose();
  const right = (d: Drawn): boolean => {
    const at = clips[Math.floor(d.frame / 12)]!;
    const name = files.find((f) => f.id === at.assetId)!.name;
    const time = at.sourceIn + (d.frame - at.start + 0.5) / 30;
    return d.number === expected(name, time) || d.number === expected(name, time - 0.001) || d.number === expected(name, time + 0.001);
  };
  const wrong = drawn.filter((d) => !right(d));
  const span = drawn.at(-1)!.frame - drawn[0]!.frame + 1;
  const holes = drawn.filter((d, i) => i && d.frame - drawn[i - 1]!.frame > 2);
  console.log(`::       ${drawn.length} drawn of ${span}, ${wrong.length} from a neighbouring moment, ${holes.length} holes of more than one frame, most decoders ${WatchedDecoder.most}`);
  assert(wrong.length <= drawn.length * 0.03, `${wrong.length} wrong: ${wrong.slice(0, 6).map((d) => `${d.frame} shows ${d.number}`).join(', ')}`);
  assert(drawn.length > span * 0.85, `only ${drawn.length} of ${span} drawn`);
  assert(!states.slice(1).some((s) => s.waiting), 'never waits');
});

test('missing data holds the clock, and playback goes on by itself', async () => {
  const long = soundAsset('long.wav', 180);
  const { project, seq } = edit([n30, long], [videoTrack([clip(n30, 0, 300)]), audioTrack([clip(long, 0, 300, { sourceIn: 60 })])]);
  const { player, drawn, states, until } = open(project, seq.id);
  await pause(300);
  network.hold('long.wav');
  player.play({ from: 0 });
  await until(() => player.state.waiting, 8000, 'waiting');
  const held = player.frame;
  await pause(500);
  near(player.frame, held, 1, 'the frame while it waits');
  assert(player.state.playing && player.state.waiting, 'says that it waits');
  network.release();
  await until(() => !player.state.waiting && player.frame > held + 10, 3000, 'going on');
  const next = drawn.filter((d) => d.frame > held).slice(0, 5).map((d) => d.frame);
  near(next[0]!, held + 1, 2, 'goes on where it stopped');
  console.log(`::       held at ${held}, went on with ${next.join(', ')}; ${states.length} state changes`);
  player.dispose();
});

test('without a sound card it plays silently on time', async () => {
  const native = globalThis.AudioContext;
  globalThis.AudioContext = class {
    constructor() {
      throw new DOMException('No device', 'NotSupportedError');
    }
  } as unknown as typeof AudioContext;
  try {
    const { project, seq } = edit([n30, tone], [videoTrack([clip(n30, 0, 60)]), audioTrack([clip(tone, 0, 60)])]);
    const { player, drawn, until } = open(project, seq.id);
    await pause(200);
    player.play({ from: 0 });
    await until(() => !player.state.playing, 3500, 'the end');
    const [a, b] = [drawn[2]!, drawn.at(-2)!];
    near(((b.frame - a.frame) * 1000) / (b.time - a.time), 30, 1, 'frames per second');
    near(player.frame, 59, 0, 'rests on the last frame');
    player.dispose();
  } finally {
    globalThis.AudioContext = native;
  }
});

test('playback survives losing the sound card and the decoders', async () => {
  const { project, seq } = edit([n30, tone], [videoTrack([clip(n30, 0, 300)]), audioTrack([clip(tone, 0, 300)])]);
  const { player, drawn, until } = open(project, seq.id);
  await pause(200);
  player.play({ from: 0 });
  await until(() => drawn.length > 10, 2000, 'playback');
  assert(WatchedDecoder.breakAll() > 0, 'a decoder to break');
  await pause(700);
  const wrong = drawn.filter((d) => d.number !== d.frame);
  console.log(`::       broken decoder: ${wrong.length} late pictures of ${drawn.length}`);
  assert(drawn.at(-1)!.number === drawn.at(-1)!.frame, 'the picture is right again');
  assert(wrong.length < 8, `${wrong.length} late pictures`);
  await Tap.last.context.suspend();
  drawn.length = 0;
  await until(() => drawn.length > 10, 2500, 'going on after the sound card was gone');
  await Tap.last.context.close();
  drawn.length = 0;
  await until(() => drawn.length > 10, 4000, 'going on after the connection was closed');
  player.dispose();
});

test('nothing is left behind', async () => {
  await pause(100);
  near(WatchedDecoder.open(), 0, 0, 'open frames');
  near(WatchedDecoder.live(), 0, 0, 'live decoders');
  assert(Tap.last.context.state === 'closed', 'the sound card was let go');
});
