import { exactFps, sequenceDuration, sourceTimeAt, type Clip, type Project, type Sequence } from '@cutroom/core';
import { renderMix } from '../src/audio/render';
import { assetSheet, contactSheet, exportFrames, renderStills, type FrameOptions } from '../src/exporter';
import { assert, near, shot, test } from './harness';
import { clip, edit, expected, imageAsset, mediaUrl, network, numberIn, pause, readBlocks, videoAsset, videoTrack, WatchedDecoder } from './playback-kit';

const n30 = videoAsset('n30.mp4');
const n24 = videoAsset('n24.mp4');
const n60 = videoAsset('n60.mp4');
const n2997 = videoAsset('n2997.mp4');
const longGop = videoAsset('long-gop.mp4');
const vfr = videoAsset('vfr.mp4');
const phone = videoAsset('phone.mp4');
const all = [n30, n24, n60, n2997, longGop, vfr, phone];

type Extra = Partial<FrameOptions>;

/** Runs an export and hands every chunk to `each`. */
async function write(project: Project, seq: Sequence, extra: Extra, each: (chunk: Uint8Array<ArrayBuffer>, index: number) => Promise<void> | void): Promise<number> {
  let count = 0;
  let busy = false;
  const { frames } = await exportFrames({ project, sequenceId: seq.id, mediaUrl, width: 320, height: 180, from: 0, to: sequenceDuration(seq), transport: 'nv12', ...extra }, {
    write: async (chunk) => {
      assert(!busy, 'one chunk at a time');
      busy = true;
      await each(chunk as Uint8Array<ArrayBuffer>, count++);
      busy = false;
    },
  });
  near(count, frames, 0, 'chunks');
  return frames;
}

const numberInLuma = (pixels: Uint8Array, width: number, height: number): number | null => readBlocks((x, y) => pixels[y * width + x]!, width, height);

/** The numbers that may be on screen at a frame of the timeline: two of them when it lands on the border between two source frames. */
function wanted(seq: Sequence, clips: Clip[], frame: number): number[] {
  const on = clips.find((c) => frame >= c.start && frame < c.start + c.duration)!;
  const { name } = all.find((a) => a.id === on.assetId)!;
  const time = sourceTimeAt(on, frame - on.start, seq.fps);
  return [expected(name, time), expected(name, time + 0.0008)];
}

async function check(clips: Clip[], fields: Partial<Sequence>, extra: Extra = {}): Promise<number[]> {
  const { project, seq } = edit(all, [videoTrack(clips)], fields);
  const wrong: string[] = [];
  const numbers: number[] = [];
  await write(project, seq, extra, (chunk, i) => {
    const n = numberInLuma(chunk, extra.width ?? 320, extra.height ?? 180);
    numbers.push(n ?? -1);
    if (!wanted(seq, clips, i).includes(n ?? -1)) wrong.push(`${i} shows ${n}, not ${wanted(seq, clips, i)[0]}`);
  });
  assert(!wrong.length, `${wrong.length} wrong frames: ${wrong.slice(0, 6).join('; ')}`);
  return numbers;
}

test('cuts between files of every rate, each frame exactly once and in order', async () => {
  const files = [n30, n24, n60, n2997, longGop, vfr];
  const clips = Array.from({ length: 18 }, (_, i) => clip(files[i % 6]!, i * 10, 10, { sourceIn: ((i * 53) % 60) / 10 + 0.02 }));
  const started = performance.now();
  await check(clips, { fps: 30 });
  console.log(`::       180 frames in ${(performance.now() - started).toFixed(0)} ms, most decoders ${WatchedDecoder.most}`);
});

for (const fps of [23.976, 24, 25, 29.97, 30, 50, 59.94, 60]) {
  test(`a clip of the same rate or another, at ${fps} fps`, async () => {
    const own = { 24: n24, 29.97: n2997, 30: n30, 60: n60 }[fps];
    const numbers = await check([clip(own ?? n30, 0, 60, { sourceIn: own ? 10 / exactFps(fps) : 0.01 })], { fps });
    // Nothing may be shown twice or left out when the rates agree.
    if (own) assert(numbers.every((n, i) => n === 10 + i), `not one by one: ${numbers.slice(0, 20)}`);
  });
}

test('half speed, double speed, a ramp, backwards and frozen', async () => {
  const clips = [
    clip(n30, 0, 40, { sourceIn: 1, speed: 0.5 }),
    clip(n30, 40, 40, { sourceIn: 2, speed: 2 }),
    clip(n30, 80, 45, { sourceIn: 0, ramp: [{ t: 0, speed: 0.5 }, { t: 1, speed: 4 }] }),
    clip(n30, 125, 40, { sourceIn: 3, reversed: true }),
    clip(n30, 165, 10, { sourceIn: 5, speed: 0 }),
    clip(longGop, 175, 40, { sourceIn: 4, reversed: true, speed: 2 }),
  ];
  const numbers = await check(clips, { fps: 30 });
  assert(numbers.slice(0, 40).every((n, i) => n === 30 + Math.floor(i / 2)), `half speed: ${numbers.slice(0, 12)}`);
  assert(numbers.slice(40, 80).every((n, i) => Math.abs(n - (60 + i * 2)) <= 1), `double speed: ${numbers.slice(40, 52)}`);
  assert(numbers.slice(125, 165).every((n, i) => n === 90 + 39 - i), `backwards: ${numbers.slice(125, 137)}`);
  assert(new Set(numbers.slice(165, 175)).size === 1, 'frozen');
});

test('a clip that reaches past its media holds the last frame', async () => {
  const numbers = await check([clip(n30, 0, 30, { sourceIn: 9.5 })], { fps: 30 });
  assert(numbers.slice(15).every((n) => n === 299), `holds: ${numbers.slice(12)}`);
});

test('picture and sound of an export belong together, at every speed', async () => {
  const sync = videoAsset('sync.mp4', { hasAudio: true, files: { original: '/media/sync.mp4', audio: '/media/sync.wav' } });
  for (const [speed, sourceIn] of [[1, 0.5], [1.5, 0.2], [0.5, 1.7]] as const) {
    const { project, seq } = edit([sync], [videoTrack([clip(sync, 7, 113, { sourceIn, speed })], { role: 'main' })]);
    const flashes: number[] = [];
    let white = false;
    await write(project, seq, {}, (chunk, i) => {
      const now = chunk.subarray(320 * 100, 320 * 170).reduce((sum, y) => sum + y, 0) / (320 * 70) > 200;
      if (now && !white) flashes.push((i * 1000) / 30);
      white = now;
    });
    const sound = (await renderMix({ project, sequenceId: seq.id, mediaUrl, from: 0, to: 120, master: false })).getChannelData(0);
    const late = flashes.map((at) => {
      const from = Math.max(0, Math.round((at - 200) * 48));
      const beep = sound.subarray(from, from + 400 * 48).findIndex((x) => Math.abs(x) > 0.05);
      assert(beep >= 0, `a beep near the flash at ${at} ms`);
      return at - (from + beep) / 48;
    });
    console.log(`::       ${speed}x: picture minus sound ${late.map((ms) => ms.toFixed(1)).join(', ')} ms`);
    assert(flashes.length >= 2, 'flashes');
    // A frame lasts 33 ms, so the flash can come up to that much after the beep.
    for (const ms of late) near(ms, 12, 25, 'picture against sound in ms');
  }
});

test('stopping half way stops at once', async () => {
  const { project, seq } = edit(all, [videoTrack([clip(n30, 0, 300)])]);
  const stop = new AbortController();
  let chunks = 0;
  let after = 0;
  const started = performance.now();
  const error = await write(project, seq, { signal: stop.signal }, async (_, i) => {
    chunks++;
    if (stop.signal.aborted) after++;
    if (i === 20) stop.abort();
    // A sink that never answers must not keep it from stopping.
    if (i === 20) await new Promise(() => {});
  }).then(() => null, (e: DOMException) => e);
  console.log(`::       stopped after ${chunks} frames and ${(performance.now() - started).toFixed(0)} ms: ${error?.name}`);
  assert(error?.name === 'AbortError', `ends with an AbortError, not ${error}`);
  near(after, 0, 0, 'frames written after the stop');
  await pause(100);
  near(WatchedDecoder.live(), 0, 0, 'live decoders');
  near(WatchedDecoder.open(), 0, 0, 'open frames');
});

test('a file that is missing or broken stops the export with its name', async () => {
  const message = async (asset: typeof n30): Promise<string> => {
    const { project, seq } = edit([n30, asset], [videoTrack([clip(n30, 0, 20), clip(asset, 20, 20)])]);
    let count = 0;
    const text = await write(project, seq, {}, () => void count++).then(() => 'no error', (e: Error) => e.message);
    assert(count <= 20, 'no frame of the broken clip was written');
    return text;
  };
  const missing = await message(videoAsset('gone.mp4'));
  const text = await message(videoAsset('not-a-video.mp4'));
  network.broken = { text: 'phone.mp4', status: 500 };
  const server = await message(phone);
  network.broken = null;
  console.log(`::       ${missing}\n::       ${text}\n::       ${server}`);
  assert(missing.includes('"gone.mp4"') && text.includes('"not-a-video.mp4"') && server.includes('"phone.mp4"'), 'names the file');
});

test('decoders that die and a graphics card that is reset do not cost a frame', async () => {
  const contexts: WebGL2RenderingContext[] = [];
  const getContext = OffscreenCanvas.prototype.getContext;
  OffscreenCanvas.prototype.getContext = function (this: OffscreenCanvas, ...args: Parameters<typeof getContext>) {
    const context = getContext.apply(this, args);
    if (args[0] as string === 'webgl2') contexts.push(context as WebGL2RenderingContext);
    return context;
  } as typeof getContext;
  try {
    const { project, seq } = edit(all, [videoTrack([clip(n30, 0, 120)])]);
    const numbers: (number | null)[] = [];
    await write(project, seq, {}, async (chunk, i) => {
      numbers.push(numberInLuma(chunk, 320, 180));
      if (i === 20 || i === 70) assert(WatchedDecoder.breakAll() > 0, 'a decoder to break');
      if (i !== 45) return;
      const lose = contexts.at(-1)!.getExtension('WEBGL_lose_context')!;
      lose.loseContext();
      setTimeout(() => lose.restoreContext(), 120);
    });
    assert(numbers.every((n, i) => n === i), `wrong frames: ${numbers.map((n, i) => (n === i ? '' : `${i} shows ${n}`)).filter(Boolean).slice(0, 8)}`);
  } finally {
    OffscreenCanvas.prototype.getContext = getContext;
  }
});

test('an export does not need a visible tab', async () => {
  const [frame, timeout] = [globalThis.requestAnimationFrame, globalThis.setTimeout];
  const { project, seq } = edit(all, [videoTrack([clip(n30, 0, 60), clip(n24, 60, 60)])]);
  // What a browser does to a page nobody looks at: no animation frames, and timers once a second.
  globalThis.requestAnimationFrame = () => 1;
  globalThis.setTimeout = ((run: () => void, ms = 0) => timeout(run, Math.max(1000, ms))) as typeof setTimeout;
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
  const started = performance.now();
  try {
    await write(project, seq, { transport: 'h264' }, () => {});
  } finally {
    globalThis.requestAnimationFrame = frame;
    globalThis.setTimeout = timeout;
    Reflect.deleteProperty(document, 'hidden');
  }
  console.log(`::       120 frames in ${(performance.now() - started).toFixed(0)} ms`);
  assert(performance.now() - started < 6000, 'as fast as in a visible tab');
});

test('RGBA frames and progress', async () => {
  const { project, seq } = edit(all, [videoTrack([clip(n30, 0, 30)])]);
  const progress: number[] = [];
  await write(project, seq, { transport: 'rgba', width: 322, height: 181, onProgress: (done, total) => (near(total, 30, 0, 'total'), progress.push(done)) }, async (chunk, i) => {
    near(chunk.length, 322 * 181 * 4, 0, 'bytes');
    const image = await createImageBitmap(new ImageData(new Uint8ClampedArray(chunk), 322, 181));
    near(numberIn(image, 322, 181) ?? -1, i, 0, 'number');
    image.close();
  });
  assert(progress.join() === Array.from({ length: 30 }, (_, i) => i + 1).join(), `progress ${progress}`);
  const empty = edit(all, [videoTrack([])], { background: '#ff0000' });
  for (const [transparent, alpha] of [[undefined, 0], [false, 255]] as const) {
    await write(empty.project, empty.seq, { transport: 'rgba', to: 1, ...(transparent === undefined ? {} : { transparent }) }, (chunk) => near(chunk[3]!, alpha, 0, `alpha of the background when transparent is ${transparent}`));
  }
});

test('stills, and sheets of frames to look at', async () => {
  const badge = imageAsset('half-clear.png', 400, 300);
  const { project, seq } = edit([n30, n24, phone, badge], [videoTrack([clip(n30, 0, 60), clip(phone, 60, 60), clip(n24, 120, 60)]), videoTrack([clip(badge, 0, 30, { transform: { ...clip(badge, 0, 1).transform, scale: 0.4 } })])]);
  const [png, jpeg] = await renderStills({ project, sequenceId: seq.id, mediaUrl, frames: [130, 5], width: 640 });
  const image = await createImageBitmap(png!);
  near(image.width, 640, 0, 'width');
  near(image.height, 360, 0, 'height');
  near(numberIn(image, 640, 360) ?? -1, 8, 0, 'frame 130 shows frame 8 of the 24 fps file');
  assert(png!.type === 'image/png' && jpeg!.type === 'image/png', 'PNG unless something else is asked for');
  await shot('still.png', jpeg!);
  const small = await renderStills({ project, sequenceId: seq.id, mediaUrl, frames: [0], width: 100, height: 100, type: 'image/jpeg' });
  assert(small[0]!.type === 'image/jpeg', 'JPEG when asked for');

  const clear = edit([badge], [videoTrack([clip(badge, 0, 30)])]);
  const [through] = await renderStills({ project: clear.project, sequenceId: clear.seq.id, mediaUrl, frames: [0], width: 640, transparent: true });
  const probe = new OffscreenCanvas(640, 360).getContext('2d')!;
  probe.drawImage(await createImageBitmap(through!), 0, 0);
  const at = (x: number, y: number) => [...probe.getImageData(x, y, 1, 1).data];
  near(at(5, 5)[3]!, 255, 255, 'corner');
  console.log(`::       see-through still: left ${at(200, 180)}, right ${at(440, 180)}, corner ${at(5, 5)}`);

  await shot('contact.jpg', await contactSheet({ project, sequenceId: seq.id, mediaUrl, frames: [0, 15, 29, 30, 59, 60, 90, 119, 120, 150, 179], columns: 4, cellWidth: 240 }));
  await shot('asset.jpg', await assetSheet({ asset: phone, mediaUrl, times: [0, 0.5, 1, 2, 3, 3.9], columns: 6, cellWidth: 150 }));
  const nothing = await contactSheet({ project, sequenceId: seq.id, mediaUrl, frames: [], columns: 4, cellWidth: 240 }).catch((e: Error) => e.message);
  assert(String(nothing).startsWith('There is nothing to show'), `an empty sheet explains itself: ${String(nothing)}`);
});

/** Writes a file that playback-files.mjs checks with ffmpeg. */
async function save(name: string, clips: Clip[], fields: Partial<Sequence>, extra: Extra & { width: number; height: number }): Promise<void> {
  const { project, seq } = edit(all, [videoTrack(clips)], { width: extra.width, height: extra.height, ...fields });
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  const started = performance.now();
  const frames = await write(project, seq, extra, (chunk) => void chunks.push(chunk));
  const took = performance.now() - started;
  const size = chunks.reduce((sum, c) => sum + c.length, 0);
  console.log(`::       ${name}: ${frames} frames in ${(took / 1000).toFixed(1)} s (${((frames * 1000) / took).toFixed(0)} per second), ${(size / 1e6).toFixed(1)} MB`);
  const numbers = Array.from({ length: frames }, (_, i) => wanted(seq, clips, i));
  await shot(name, new Blob(chunks));
  await shot(`${name}.json`, new Blob([JSON.stringify({ width: extra.width, height: extra.height, fps: seq.fps, numbers })]));
}

test('files for ffmpeg: NV12 and H.264 in several sizes and rates', async () => {
  const small = [clip(n30, 0, 40), clip(n24, 40, 40, { sourceIn: 2 })];
  await save('small.nv12', small, {}, { transport: 'nv12', width: 320, height: 180 });
  await save('small.h264', small, {}, { transport: 'h264', width: 320, height: 180, bitrate: 6e6 });
  await save('wide.h264', [clip(n30, 0, 50), clip(longGop, 50, 50, { sourceIn: 5 })], { fps: 29.97 }, { transport: 'h264', width: 640, height: 360 });
  await save('vertical30.h264', [clip(phone, 0, 90)], { fps: 30 }, { transport: 'h264', width: 1080, height: 1920 });
  await save('vertical60.h264', [clip(phone, 0, 90)], { fps: 60 }, { transport: 'h264', width: 1080, height: 1920 });
});
