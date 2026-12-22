import { makeAsset, mediaNeeds, type Asset, type MediaNeed } from '@cutroom/core';
import type { Picture } from '../src/contract';
import { cubeLut } from '../src/gl/index';
import { Pictures } from '../src/media/pictures';
import { assert, near, test } from './harness';
import { clip, edit, expected, facts, imageAsset, media, mediaUrl, network, numberIn, numberOf, pause, videoAsset, videoTrack, WatchedDecoder } from './playback-kit';

const open = (extra = {}) => new Pictures({ mediaUrl, quality: 'full', parseLut: cubeLut, ...extra });

/** Repeatable "random" numbers in 0..1. */
function dice(seed: number): () => number {
  let state = seed;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

/** Reads one picture of an asset at a time in its file, waiting until it is exact. */
async function numberAt(pictures: Pictures, asset: Asset, time: number, next: number[] = []): Promise<number | null> {
  const { project } = edit([asset], []);
  const need = (t: number): MediaNeed[] => [{ assetId: asset.id, clipId: 'c', time: t, kind: 'video' }];
  await pictures.load(project, need(time), next.map(need));
  return numberOf(pictures.picture(asset, clip(asset, 0, 1, { id: 'c' }), time)!);
}

const wrongOnes = (wrong: string[]): void => assert(!wrong.length, `${wrong.length} wrong pictures: ${wrong.slice(0, 8).join('; ')}`);

/** Reads every frame in order, then jumps around. Next to a border between two frames both are right, `slack` seconds wide. */
async function checkFile(name: string, seeks: number, slack = 0.001): Promise<void> {
  const pictures = open();
  const asset = videoAsset(name);
  const { times, duration } = facts(name);
  const wrong: string[] = [];
  const inside = (i: number) => (times[i + 1] ? (times[i]! + times[i + 1]!) / 2 : times[i]! + 0.005);
  for (let i = 0; i < times.length; i++) {
    const got = await numberAt(pictures, asset, inside(i), [1, 2, 3].filter((k) => i + k < times.length).map((k) => inside(i + k)));
    if (got !== facts(name).first + i) wrong.push(`frame ${i}: ${got}`);
  }
  const random = dice(7);
  for (let i = 0; i < seeks; i++) {
    const time = slack + random() * (duration - slack);
    const got = await numberAt(pictures, asset, time);
    if (![0, slack, -slack].some((by) => got === expected(name, time + by))) wrong.push(`${time.toFixed(4)} s: ${got}, not ${expected(name, time)}`);
  }
  pictures.dispose();
  wrongOnes(wrong);
}

for (const [name, seeks] of [['n30.mp4', 60], ['n2997.mp4', 40], ['n24.mp4', 40], ['n60.mp4', 40], ['vfr.mp4', 60], ['long-gop.mp4', 25], ['open-gop.mp4', 40], ['no-vui.mp4', 30], ['vp9.webm', 20], ['late-start.mp4', 20], ['phone.mp4', 20]] as const) {
  test(`${name}: every frame in order, then ${seeks} random seeks`, () => checkFile(name, seeks));
}

// ffprobe and the demuxer disagree by a few milliseconds about where a file starts that begins between two key frames.
test('cut-inside.mp4: every frame in order, then 30 random seeks', () => checkFile('cut-inside.mp4', 30, 0.0036));

/** Colour at a place given in fractions, after turning the picture upright. */
function colourOf(picture: Picture, x: number, y: number): number[] {
  const [w, h] = [320, Math.round((320 * picture.height) / picture.width)];
  const ctx = new OffscreenCanvas(w, h).getContext('2d')!;
  ctx.translate(w / 2, h / 2);
  ctx.rotate((picture.rotation * Math.PI) / 180);
  const [a, b] = picture.rotation % 180 ? [h, w] : [w, h];
  ctx.drawImage(picture.source as CanvasImageSource, -a / 2, -b / 2, a, b);
  return [...ctx.getImageData(Math.floor(x * w), Math.floor(y * h), 1, 1).data];
}

const alike = (actual: number[], wanted: number[], tolerance: number, label: string): void => wanted.forEach((v, i) => near(actual[i]!, v, tolerance, `${label}, channel ${i}`));

/** Loads one picture, whatever kind of asset it is from. */
async function pictureOf(pictures: Pictures, asset: Asset, time = 0): Promise<Picture> {
  const { project } = edit([asset], []);
  await pictures.load(project, [{ assetId: asset.id, clipId: 'c', time, kind: asset.kind === 'image' ? 'image' : 'video' }]);
  return pictures.picture(asset, clip(asset, 0, 1, { id: 'c' }), time)!;
}

test('a matte always comes from the same moment as its picture', async () => {
  const pictures = open();
  const asset = videoAsset('alpha.mp4', { hasAlpha: true, files: { original: media('alpha.mp4'), matte: media('alpha-matte.mp4') } });
  const wrong: string[] = [];
  const random = dice(3);
  const times = [...Array.from({ length: 150 }, (_, i) => (i + 0.5) / 30), ...Array.from({ length: 40 }, () => random() * 5)];
  for (const [i, time] of times.entries()) {
    const picture = await pictureOf(pictures, asset, time);
    const [colour, matte] = [numberOf(picture), numberIn(picture.matte as CanvasImageSource, 640, 360, { row: 1 })];
    const right = expected('alpha.mp4', time);
    if (colour !== matte || (colour !== right && colour !== expected('alpha.mp4', time + 0.001))) wrong.push(`${i}: picture ${colour}, matte ${matte}, not ${right}`);
  }
  pictures.dispose();
  wrongOnes(wrong);
});

test('turned and mirrored video looks the way it was filmed', async () => {
  const pictures = open();
  const phone = await pictureOf(pictures, videoAsset('phone.mp4'), 1);
  near(phone.width, 360, 0, 'width of the phone clip');
  near(phone.height, 640, 0, 'height of the phone clip');
  const mirrored = await pictureOf(pictures, videoAsset('mirrored.mp4', { width: 360, height: 640 }), 0.01);
  const reference = await pictureOf(pictures, imageAsset('mirrored.png', 360, 640));
  for (const [x, y] of [[0.05, 0.03], [0.05, 0.5], [0.5, 0.97], [0.95, 0.2], [0.93, 0.72], [0.4, 0.4]] as const) alike(colourOf(mirrored, x, y), colourOf(reference, x, y), 8, `at ${x}, ${y}`);
  pictures.dispose();
});

test('stills: orientation, size limit, transparency and drawings', async () => {
  const pictures = open();
  const [RED, BLUE] = [[254, 0, 0], [0, 0, 254]];
  const upright = await pictureOf(pictures, imageAsset('upright.jpg', 320, 200));
  alike(colourOf(upright, 0.5, 0.1), BLUE, 6, 'top of the upright photo');
  const turned = await pictureOf(pictures, imageAsset('turned.jpg', 200, 320));
  near((turned.source as ImageBitmap).width, 200, 0, 'width of the turned photo');
  alike(colourOf(turned, 0.9, 0.5), BLUE, 6, 'right side of the turned photo');
  alike(colourOf(turned, 0.1, 0.5), RED, 6, 'left side of the turned photo');
  const huge = await pictureOf(pictures, imageAsset('huge.jpg', 6000, 4000));
  near((huge.source as ImageBitmap).width, 4096, 0, 'width of a huge photo');
  near(huge.width, 6000, 0, 'size it is shown at');
  const clear = await pictureOf(pictures, imageAsset('half-clear.png', 400, 300));
  assert(clear.premultiplied, 'says that its colours are multiplied');
  near(colourOf(clear, 0.75, 0.5)[3]!, 128, 2, 'alpha');
  const badge = await pictureOf(pictures, imageAsset('badge.svg', 200, 100));
  assert((badge.source as ImageBitmap).width >= 1024, 'a drawing is large enough to stay sharp');
  alike(colourOf(badge, 0.5, 0.5), [0, 255, 0, 255], 0, 'colour of the drawing');
  pictures.dispose();
});

test('colour tables load, and a bad one is explained', async () => {
  const pictures = open();
  const table = (name: string): Asset => makeAsset({ kind: 'lut', name, files: { original: media(name) } });
  const half = table('half.cube');
  await pictures.loadLuts([half]);
  near(pictures.lut(half)!.data.at(-1)!, 0.5, 1e-6, 'last entry');
  const text = await pictures.loadLuts([table('badge.svg')]).catch((e: Error) => e.message);
  assert(String(text).startsWith('"badge.svg" cannot be used'), String(text));
  pictures.dispose();
});

test('damaged and cut-off files give what they can and never hang', async () => {
  for (const name of ['damaged.mp4', 'cut-off.mp4']) {
    const pictures = open();
    const asset = videoAsset(name, { duration: 10 });
    let right = 0;
    let other = 0;
    let slowest = 0;
    for (let i = 0; i < 60; i++) {
      const time = (i + 0.03) / 6;
      const started = performance.now();
      const got = await numberAt(pictures, asset, time).catch(() => null);
      slowest = Math.max(slowest, performance.now() - started);
      if (got === expected('n30.mp4', time)) right++;
      else other++;
    }
    pictures.dispose();
    console.log(`::       ${name}: ${right} right, ${other} replaced, slowest ${slowest.toFixed(0)} ms`);
    assert(right >= 28, `only ${right} of 60 pictures are right`);
    assert(slowest < 4000, `one picture took ${slowest.toFixed(0)} ms`);
  }
});

test('files that cannot be used say why, once', async () => {
  const problems: string[] = [];
  const pictures = open({ onProblem: (_: string, message: string) => problems.push(message) });
  const why = (asset: Asset) => pictureOf(pictures, asset, 1).then(() => 'no error', (e: Error) => e.message);
  const missing = videoAsset('gone.mp4');
  const seen = [await why(missing), await why(missing), await why(videoAsset('not-a-video.mp4')), await why(imageAsset('not-a-video.mp4', 10, 10))];
  seen.push(await why(videoAsset('tone.wav')), await why(videoAsset('later.mp4', { files: {}, status: 'processing' })));
  for (const text of new Set(seen)) console.log(`::       ${text}`);
  assert(seen.every((text) => /^".+" cannot be used: .+\.$/.test(text)), 'every message names the file');
  near(problems.length, 4, 0, 'problems reported');
  pictures.dispose();
});

test('a server that was away for a moment is asked again', async () => {
  const pictures = open();
  network.broken = { text: 'n24.mp4', status: 503 };
  const asset = videoAsset('n24.mp4');
  const text = await numberAt(pictures, asset, 1).then(() => 'no error', (e: Error) => e.message);
  assert(text.includes('503'), text);
  network.broken = null;
  await pause(2200);
  near((await numberAt(pictures, asset, 1.01)) ?? -1, 24, 0, 'frame after the server came back');
  pictures.dispose();
});

test('a decoder that dies or falls silent is replaced', async () => {
  const pictures = open();
  const asset = videoAsset('n30.mp4');
  near((await numberAt(pictures, asset, 1.01)) ?? -1, 30, 0, 'before');
  const waiting = numberAt(pictures, asset, 4.51);
  await pause(0);
  WatchedDecoder.breakAll();
  near((await waiting) ?? -1, 135, 0, 'after the decoder died');
  for (let i = 0; i < 12; i++) {
    WatchedDecoder.breakAll();
    near((await numberAt(pictures, asset, 5.01 + i / 10)) ?? -1, 150 + i * 3, 0, `after it died ${i + 2} times`);
  }
  WatchedDecoder.breakAll();
  WatchedDecoder.mute = 1;
  const started = performance.now();
  near((await numberAt(pictures, asset, 8.01)) ?? -1, 240, 0, 'after a decoder without an answer');
  console.log(`::       a silent decoder cost ${((performance.now() - started) / 1000).toFixed(1)} s`);
  pictures.dispose();
});

test('two dozen clips share eight decoders, and a crowded frame gets what it needs', async () => {
  const pictures = open();
  const files = ['n30.mp4', 'n24.mp4', 'n60.mp4', 'long-gop.mp4', 'n2997.mp4'].map((name) => videoAsset(name));
  const clips = Array.from({ length: 24 }, (_, i) => clip(files[i % 5]!, i * 5, 5, { sourceIn: (i * 1.7) % 7 }));
  const { project, seq } = edit(files, [videoTrack(clips)]);
  WatchedDecoder.most = 0;
  const wrong: string[] = [];
  for (let frame = 0; frame < 120; frame++) {
    const needs = mediaNeeds(project, seq, frame);
    const next = [1, 2, 3, 5, 10, 15, 20, 25].map((by) => mediaNeeds(project, seq, frame + by));
    await pictures.load(project, needs, next);
    const on = clips[Math.floor(frame / 5)]!;
    const asset = files.find((f) => f.id === on.assetId)!;
    const got = numberOf(pictures.picture(asset, on, needs[0]!.time)!);
    if (got !== expected(asset.name, needs[0]!.time) && got !== expected(asset.name, needs[0]!.time + 0.001)) wrong.push(`${frame}: ${got}`);
  }
  wrongOnes(wrong);
  console.log(`::       most decoders with one clip at a time: ${WatchedDecoder.most}`);
  assert(WatchedDecoder.most <= 8, `${WatchedDecoder.most} decoders`);

  const wall = edit(files, Array.from({ length: 12 }, (_, i) => videoTrack([clip(files[i % 5]!, 0, 60, { sourceIn: i / 2 })])));
  const shown = mediaNeeds(wall.project, wall.seq, 10);
  await pictures.load(wall.project, shown);
  near(shown.length, 12, 0, 'videos in one frame');
  assert(pictures.ready(wall.project, shown), 'all twelve at once');
  await pictures.load(project, mediaNeeds(project, seq, 0));
  near(WatchedDecoder.live(), 8, 8, 'decoders after the crowd');
  assert(WatchedDecoder.live() <= 8, `${WatchedDecoder.live()} decoders are left after the crowd`);
  pictures.dispose();
});

test('a clip gets its new time without a new decoder, and unchanged clips keep theirs', async () => {
  const pictures = open();
  const asset = videoAsset('n30.mp4');
  for (let i = 0; i < 40; i++) await numberAt(pictures, asset, 1 + i / 30);
  const made = WatchedDecoder.made;
  // Every edit makes a new project; the clip and its asset stay the same.
  for (let i = 0; i < 40; i++) await numberAt(pictures, { ...asset }, 2.4 + i / 30);
  await numberAt(pictures, asset, 0.5);
  near(WatchedDecoder.made, made, 0, 'decoders built');
  pictures.dispose();
});

test('no frame is left open and no decoder alive after dispose()', async () => {
  await pause(50);
  near(WatchedDecoder.open(), 0, 0, 'open frames');
  near(WatchedDecoder.live(), 0, 0, 'live decoders');
});
