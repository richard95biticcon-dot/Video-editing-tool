import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Converter, type Source } from './convert';
import { toSdr } from './hdr';
import { probe } from './probe';
import { samples } from './sound';
import { sniff } from './sniff';
import { beep, inspect, levels, make, numbered, oriented, passthrough, pixel, readsDrawings, tempDir, testFfmpeg, times, turned } from './testing';

const dir = tempDir('convert');
mkdirSync(join(dir, 'tables'));
const at = (name: string) => join(dir, name);
const convert = new Converter(testFfmpeg, join(dir, 'tables'));

async function open(path: string): Promise<Source> {
  const found = await sniff(path);
  return { path, facts: await probe(testFfmpeg, path, found.type === 'still' ? found : undefined) };
}

/** The two lists are equal except for a constant, which is where the clock starts. */
function expectSameTimes(copy: number[], source: number[], start = 0): void {
  expect(copy).toHaveLength(source.length);
  copy.forEach((t, i) => expect(Math.abs(t - (source[i]! - start)), `time of frame ${i}`).toBeLessThan(0.0002));
}
function expectSameFrames(copy: number[], source: number[], within = 2): void {
  expect(copy).toHaveLength(source.length);
  copy.forEach((level, i) => expect(Math.abs(level - source[i]!), `brightness of frame ${i}`).toBeLessThanOrEqual(within));
}

/** Seconds until the first sound. */
async function firstSound(wav: string): Promise<number> {
  let frames = 0;
  for await (const chunk of samples(wav)) {
    const i = chunk.findIndex((v) => Math.abs(v) > 1500);
    if (i >= 0) return (frames + (i >> 1)) / 48_000;
    frames += chunk.length / 2;
  }
  return Infinity;
}

describe('copies have the frames and the times of the original', () => {
  const uneven = ['-vf', "select='not(mod(n\\,7))+lt(mod(n\\,11)\\,5)'", ...passthrough()];
  it.each<[name: string, args: string[]]>([
    ['plain.mp4', ['-c:v', 'libx264', '-bf', '3']],
    ['uneven.mp4', [...uneven, '-c:v', 'libx264']],
    ['late.mp4', ['-vf', 'setpts=PTS+0.3/TB', ...passthrough(), '-c:v', 'libx264']],
    ['hevc.mp4', ['-c:v', 'libx265', '-x265-params', 'log-level=none', '-pix_fmt', 'yuv420p10le']],
    ['prores.mov', ['-c:v', 'prores_ks', '-profile:v', '2']],
    ['webm.webm', ['-c:v', 'libvpx', '-deadline', 'realtime']],
    ['fields.ts', ['-c:v', 'mpeg2video', '-q:v', '3']],
    ['small.gif', []],
  ])('%s', async (name, args) => {
    const source = await open(make(at(name), ...numbered(50, name.endsWith('gif') ? 10 : 30), ...args));
    const [shown, bright] = [await times(source.path), levels(source.path)];
    const start = source.facts.ownClock ? 0 : shown[0]!;
    for (const kind of ['proxy', 'mezzanine'] as const) {
      const out = at(`${name}.${kind}.mp4`);
      await convert[kind](source, false, out);
      expectSameTimes(await times(out), shown, start);
      expectSameFrames(levels(out), bright);
    }
  });

  it('also of a video that phones store on its side', async () => {
    const source = await open(turned(make(at('flat.mp4'), ...numbered(20), '-c:v', 'libx264'), at('turned.mp4')));
    await convert.proxy(source, false, at('turned.proxy.mp4'));
    expectSameFrames(levels(at('turned.proxy.mp4')), levels(source.path));
    expect(await probe(testFfmpeg, at('turned.proxy.mp4'))).toMatchObject({ video: { width: 120, height: 160 }, playable: true });
  });

  it('has a key frame every 15 frames and none that depends on a later one', async () => {
    const { packets } = await inspect<{ packets: { pts_time: string; dts_time: string; flags: string }[] }>(['-select_streams', 'v:0', '-show_entries', 'packet=pts_time,dts_time,flags', '-i', at('plain.mp4.proxy.mp4')]);
    expect(packets.flatMap((p, i) => (p.flags.startsWith('K') ? [i] : []))).toEqual([0, 15, 30, 45]);
    expect(packets.every((p) => p.pts_time === p.dts_time)).toBe(true);
  });

  it('makes the small copy 540 on its short side, and never larger than the original', async () => {
    const source = await open(make(at('large.mp4'), ...numbered(3, 30, '720x1280'), '-c:v', 'libx264'));
    await convert.proxy(source, false, at('large.proxy.mp4'));
    expect(await probe(testFfmpeg, at('large.proxy.mp4'))).toMatchObject({ video: { width: 540, height: 960 } });
    expect(await probe(testFfmpeg, at('plain.mp4.proxy.mp4'))).toMatchObject({ video: { width: 160, height: 120 } });
  });
});

describe('transparency', () => {
  /** The left half is see-through at first and solid at the end; the right half is always solid. */
  const fading = ['-f', 'lavfi', '-i', "color=c=0x3264c8:s=160x120:r=30:d=1,format=yuva420p,geq=lum='lum(X,Y)':cb='cb(X,Y)':cr='cr(X,Y)':a='if(lt(X,80),min(255,N*9),255)'"];

  it.each<[name: string, args: string[]]>([
    ['clear.mov', ['-c:v', 'prores_ks', '-profile:v', '4', '-pix_fmt', 'yuva444p10le']],
    ['clear9.webm', ['-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-deadline', 'realtime', '-cpu-used', '8']],
    ['clear8.webm', ['-c:v', 'libvpx', '-pix_fmt', 'yuva420p', '-auto-alt-ref', '0', '-deadline', 'realtime']],
  ])('%s becomes a picture and a matte with the same frames', async (name, args) => {
    const source = await open(make(at(name), ...fading, ...args));
    expect(await convert.isClear(source)).toBe(true);
    const [picture, matte] = [at(`${name}.mezzanine.mp4`), at(`${name}.matte.mp4`)];
    await convert.mezzanine(source, true, picture);
    await convert.matte(source, matte);
    const shown = await times(source.path);
    expectSameTimes(await times(picture), shown);
    expectSameTimes(await times(matte), shown);
    for (const frame of [2, 12, 25]) {
      expect(Math.abs(pixel(matte, 30, 60, frame)[0] - Math.min(255, frame * 9)), `matte of frame ${frame}`).toBeLessThanOrEqual(6);
      expect(pixel(matte, 130, 60, frame)[0]).toBeGreaterThan(250);
      const [r, g, b] = pixel(picture, 130, 60, frame);
      expect([Math.abs(r - 0x32), Math.abs(g - 0x64), Math.abs(b - 0xc8)].every((off) => off <= 5), `colour of frame ${frame}: ${r} ${g} ${b}`).toBe(true);
    }
    await convert.poster(source, true, at(`${name}.png`));
    expect(pixel(at(`${name}.png`), 130, 60)[3]).toBe(255);
  });

  it('is not claimed for a file that only has room for it', async () => {
    expect(await convert.isClear(await open(make(at('solid.mov'), ...numbered(5), '-c:v', 'prores_ks', '-profile:v', '4', '-pix_fmt', 'yuva444p10le')))).toBe(false);
    expect(await convert.isClear(await open(make(at('solid.png'), ...numbered(1), '-vf', 'format=rgba', '-frames:v', '1')))).toBe(false);
    expect(await convert.isClear(await open(make(at('hole.png'), ...numbered(1), '-vf', "format=rgba,geq=r=9:g=9:b=9:a='if(eq(X+Y,0),0,255)'", '-frames:v', '1')))).toBe(true);
  });
});

describe('colours', () => {
  const colour = (rgb: string, ...filters: string[]) => ['-f', 'lavfi', '-i', [`color=c=${rgb}:s=160x120:r=30:d=0.2`, ...filters].join(',')];

  it.each<[name: string, args: string[]]>([
    ['small-untagged.mp4', ['-vf', 'scale=out_color_matrix=bt601,format=yuv420p', '-c:v', 'libx264']],
    ['tagged709.mp4', ['-vf', 'scale=out_color_matrix=bt709,format=yuv420p', '-c:v', 'libx264', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709']],
    ['rgb.mov', ['-c:v', 'png', '-pix_fmt', 'rgb24']],
  ])('of %s stay the same', async (name, args) => {
    const source = await open(make(at(name), ...colour('0xc83c28'), ...args));
    await convert.proxy(source, false, at(`${name}.proxy.mp4`));
    await convert.poster(source, false, at(`${name}.jpg`));
    for (const copy of [at(`${name}.proxy.mp4`), at(`${name}.jpg`)]) {
      const [r, g, b] = pixel(copy, 80, 60);
      expect([Math.abs(r - 0xc8), Math.abs(g - 0x3c), Math.abs(b - 0x28)].every((off) => off <= 6), `${copy}: ${r} ${g} ${b}`).toBe(true);
    }
  });

  it.each([['pq', 'smpte2084', 0.58], ['hlg', 'arib-std-b67', 0.75], ['hlg', 'arib-std-b67', 0.38]] as const)('of %s footage are brought into the usual range (%s, %f)', async (hdr, transfer, signal) => {
    const code = Math.round(64 + 876 * signal);
    const source = await open(make(at(`${hdr}${code}.mp4`), '-f', 'lavfi', '-i', `nullsrc=s=160x120:r=30:d=0.1,format=yuv420p10le,geq=lum=${code}:cb=512:cr=512`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p10le', '-color_primaries', 'bt2020', '-color_trc', transfer, '-colorspace', 'bt2020nc'));
    expect(source.facts.video!.hdr).toBe(hdr);
    await convert.mezzanine(source, false, at(`${hdr}${code}.copy.mp4`));
    const [r, g, b] = pixel(at(`${hdr}${code}.copy.mp4`), 80, 60);
    const [wanted] = toSdr([signal, signal, signal], hdr);
    for (const value of [r, g, b]) expect(Math.abs(value - wanted! * 255), `${r} ${g} ${b}`).toBeLessThanOrEqual(3);
    expect(await probe(testFfmpeg, at(`${hdr}${code}.copy.mp4`))).toMatchObject({ playable: true, video: { hdr: null, colour: { matrix: 'bt709', primaries: 'bt709', transfer: 'bt709' } } });
  });

  it('keeps white paper white and skin where it belongs', () => {
    const grey = (v: number, kind: 'pq' | 'hlg') => toSdr([v, v, v], kind)[0]!;
    // Reference levels of ITU-R BT.2408.
    expect(grey(0.58, 'pq')).toBeCloseTo(0.84, 1);
    expect(grey(0.75, 'hlg')).toBeCloseTo(0.84, 1);
    expect(grey(0.38, 'hlg')).toBeCloseTo(0.42, 1);
    expect(grey(1, 'pq')).toBeLessThanOrEqual(1);
    expect(grey(0, 'pq')).toBe(0);
  });
});

describe('sound lines up with the picture', () => {
  /** The picture turns white in the moment of the beep. */
  const flash = (when: number) => ['-f', 'lavfi', '-i', `nullsrc=s=160x120:r=30:d=2,geq=lum='16+200*gte(T,${when}-0.001)':cb=128:cr=128,format=yuv420p`];
  const flashAt = async (path: string) => (await times(path))[levels(path).findIndex((v) => v > 100)]!;

  it.each<[name: string, args: string[]]>([
    ['together.mp4', [...flash(1), ...beep(1), '-c:v', 'libx264', '-c:a', 'aac']],
    ['sound-later.mp4', [...flash(1), '-itsoffset', '0.4', ...beep(0.6), '-c:v', 'libx264', '-c:a', 'aac']],
    ['picture-later.mkv', ['-itsoffset', '0.4', ...flash(0.6), ...beep(1), '-c:v', 'libx264', '-c:a', 'libopus', ...passthrough()]],
    ['broadcast.ts', [...flash(1), '-itsoffset', '0.2', ...beep(0.8), '-c:v', 'mpeg2video', '-c:a', 'mp2']],
    ['low-rate.mov', [...flash(1), ...beep(1), '-c:v', 'libx264', '-c:a', 'pcm_s16le', '-ar', '22050', '-ac', '1']],
  ])('%s', async (name, args) => {
    const source = await open(make(at(name), ...args));
    await convert.proxy(source, false, at(`${name}.proxy.mp4`));
    await convert.wav(source, at(`${name}.wav`));
    const [seen, heard] = [await flashAt(at(`${name}.proxy.mp4`)), await firstSound(at(`${name}.wav`))];
    expect(Math.abs(seen - heard), `picture at ${seen}, sound at ${heard}`).toBeLessThan(0.02);
  });

  it('fills gaps with silence instead of closing them', async () => {
    // Half a second is missing from 0.5 on; the beep after it has to stay where it is.
    const source = await open(make(at('gap.mkv'), ...numbered(60), ...beep(1.5), '-af', "aselect='not(between(t,0.5,1))'", '-c:v', 'libx264', '-c:a', 'pcm_s16le'));
    await convert.wav(source, at('gap.wav'));
    expect(await firstSound(at('gap.wav'))).toBeCloseTo(1.5, 2);
  });

  it('mixes surround sound down to two ears, and puts two microphones left and right', async () => {
    const surround = await open(make(at('surround.mkv'), ...beep(0.5, 1), '-af', 'pan=5.1|FC=c0', '-c:a', 'ac3'));
    await convert.wav(surround, at('surround.wav'));
    const two = await open(make(at('two.mov'), ...numbered(30), ...beep(0.2, 1), ...beep(0.7, 1), '-map', '0', '-map', '1', '-map', '2', '-ac', '1', '-c:v', 'libx264', '-c:a', 'pcm_s16le'));
    await convert.wav(two, at('two.wav'));
    const sides = async (wav: string, from: number, to: number) => {
      const [left, right] = [[], []] as [number[], number[]];
      for await (const chunk of samples(wav)) chunk.forEach((v, i) => (i % 2 ? right : left).push(Math.abs(v)));
      return [left, right].map((side) => Math.max(...side.slice(from * 48_000, to * 48_000)));
    };
    const [l, r] = await sides(at('surround.wav'), 0.6, 0.9);
    // Quieter than in the file, because six channels at full level still have to fit into two.
    expect(l).toBeGreaterThan(4000);
    expect(l).toBe(r);
    const early = await sides(at('two.wav'), 0.3, 0.6);
    expect(early[0]).toBeGreaterThan(10_000);
    expect(early[1]).toBeLessThan(100);
  });
});

describe('recordings made by a browser', () => {
  /** Written to the end without a length and an index. */
  const live = (name: string, ...args: string[]) => open(make(at(name), ...args, '-f', name.endsWith('webm') ? 'webm' : 'matroska', '-live', '1'));

  it.each<[name: string, args: string[]]>([
    ['live264.mkv', ['-c:v', 'libx264', '-bf', '0']],
    ['live9.webm', ['-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-cpu-used', '8']],
    ['live8.webm', ['-c:v', 'libvpx', '-deadline', 'realtime']],
  ])('%s get a copy with an index, and the same frames and times', async (name, args) => {
    const source = await live(name, ...numbered(50), ...args);
    const out = at(`${name}.mp4`);
    await convert.mezzanine(source, false, out);
    expectSameTimes(await times(out), await times(source.path));
    expectSameFrames(levels(out), levels(source.path));
    expect(await probe(testFfmpeg, out)).toMatchObject({ playable: true, video: { codec: name.includes('8') ? 'h264' : source.facts.video!.codec } });
  });

  it('keep the shape of a window that was made larger', async () => {
    const part = (size: string) => readFileSync(make(at(`${size}.h264`), ...numbered(30, 30, size), '-vf', 'lutyuv=y=200', '-c:v', 'libx264', '-g', '10', '-bf', '0'));
    writeFileSync(at('window.h264'), Buffer.concat([part('200x100'), part('200x100'), part('100x100')]));
    const source = await live('window.mkv', '-i', at('window.h264'), '-c', 'copy');
    for (const kind of ['proxy', 'mezzanine'] as const) {
      const out = at(`window.${kind}.mp4`);
      await convert[kind](source, false, out);
      expect((await times(out)).length).toBe(90);
      expect(pixel(out, 10, 50, 5)[0], 'the first size fills the picture').toBeGreaterThan(180);
      expect(pixel(out, 10, 50, 80)[0], 'the second has bars at its sides').toBeLessThan(20);
      expect(pixel(out, 100, 50, 80)[0]).toBeGreaterThan(180);
    }
  });

  it('keep their sound on the picture although the two clocks differ', async () => {
    // The sound was recorded by a clock that runs 0.4 % fast: after 28 seconds it is a tenth of a second ahead.
    const source = await live('drift.mkv', '-f', 'lavfi', '-i', 'color=c=black:s=64x48:r=10:d=30', '-f', 'lavfi', '-i', "aevalsrc='0.5*sin(2*PI*1000*t)*gte(t,28.112)':s=48000:d=30.12", '-c:v', 'libx264', '-c:a', 'pcm_s16le', '-bsf:a', 'setts=pts=PTS/1.004:dts=DTS/1.004');
    await convert.wav(source, at('drift.wav'));
    expect(Math.abs((await firstSound(at('drift.wav'))) - 28)).toBeLessThan(0.02);
  });
});

describe('small pictures', () => {
  /** Brightness in the middle of a tile. */
  const tile = (path: string, sheet: { cols: number; width: number; height: number }, n: number) => pixel(path, ((n % sheet.cols) + 0.5) * sheet.width, (Math.floor(n / sheet.cols) + 0.5) * sheet.height)[0];
  /** As a JPEG shows it. */
  const shown = (level: number) => ((level - 16) * 255) / 219;

  it('puts the frame at n x interval into tile n', async () => {
    const source = await open(at('plain.mp4'));
    const sheet = await convert.thumbs(at('plain.mp4.proxy.mp4'), source.facts, at('thumbs.jpg'));
    expect(sheet).toMatchObject({ count: 4, cols: 4, rows: 1, width: 160, height: 120 });
    expect(sheet.interval).toBeCloseTo(50 / 30 / 4, 4);
    for (let n = 0; n < sheet.count; n++) expect(Math.abs(tile(at('thumbs.jpg'), sheet, n) - shown(20 + 3 * Math.floor(n * sheet.interval * 30 + 1e-6))), `tile ${n}`).toBeLessThanOrEqual(6);
  });

  it.each([[12, 300], [2, 400]])('stays exact enough for long videos at %i frames per second', async (fps, seconds) => {
    const path = make(at(`long${fps}.mp4`), '-f', 'lavfi', '-i', `nullsrc=s=64x48:r=${fps}:d=${seconds},geq=lum='20+200*T/${seconds}':cb=128:cr=128,format=yuv420p`, '-c:v', 'libx264', '-preset', 'ultrafast');
    const source = await open(path);
    await convert.proxy(source, false, at(`long${fps}.proxy.mp4`));
    const sheet = await convert.thumbs(at(`long${fps}.proxy.mp4`), source.facts, at(`long${fps}.jpg`));
    expect(sheet).toMatchObject({ count: 240, cols: 10, rows: 24, interval: seconds / 240 });
    for (const n of [0, 1, 37, 80, 239]) {
      const seen = ((tile(at(`long${fps}.jpg`), sheet, n) * 219) / 255 + 16 - 20) * (seconds / 200);
      expect(Math.abs(seen - n * sheet.interval), `tile ${n} shows ${seen.toFixed(1)}`).toBeLessThan(3.5);
    }
  });

  it('come from a long original at once, never late and early by two groups of pictures at most', async () => {
    const path = make(at('hour.mp4'), '-f', 'lavfi', '-i', "nullsrc=s=64x48:r=10:d=200,geq=lum='20+T':cb=128:cr=128,format=yuv420p", '-c:v', 'libx264', '-preset', 'ultrafast', '-g', '40');
    const sheet = (await convert.roughThumbs(await open(path), at('rough.jpg')))!;
    expect(sheet).toMatchObject({ count: 240, cols: 10, rows: 24 });
    for (const n of [0, 5, 100, 239]) {
      const seen = (tile(at('rough.jpg'), sheet, n) * 219) / 255 + 16 - 20;
      expect(n * sheet.interval - seen, `tile ${n} shows ${seen.toFixed(1)}`).toBeGreaterThan(-1.5);
      expect(n * sheet.interval - seen, `tile ${n} shows ${seen.toFixed(1)}`).toBeLessThan(9.5);
    }
    expect(await convert.roughThumbs(await open(at('plain.mp4')), at('short.jpg'))).toBeNull();
  });

  it('turns photos upright', async () => {
    const flat = make(at('flat.png'), '-f', 'lavfi', '-i', 'color=c=black:s=160x120,format=rgb24,drawbox=x=0:y=0:w=40:h=40:c=red:t=fill', '-frames:v', '1');
    const jpeg = make(at('flat.jpg'), '-i', flat, '-q:v', '2');
    // 6 means the camera was held upright: the top left corner of the stored picture belongs to the top right.
    const source = await open(oriented(jpeg, at('photo.jpg'), 6));
    await convert.poster(source, false, at('photo.poster.jpg'));
    expect(pixel(at('photo.poster.jpg'), 110, 10)[0]).toBeGreaterThan(200);
    expect(pixel(at('photo.poster.jpg'), 10, 10)[0]).toBeLessThan(60);
    expect(await open(at('photo.poster.jpg'))).toMatchObject({ facts: { video: { width: 120, height: 160 } } });
  });

  it.runIf(readsDrawings)('draws drawings large', async () => {
    const svg = at('logo.svg');
    writeFileSync(svg, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 100" width="300" height="100"><rect width="150" height="100" fill="#ff0000"/></svg>');
    const source = await open(svg);
    expect(await convert.isClear(source)).toBe(true);
    await convert.stillCopy(source, { width: 1500, height: 500 }, true, at('logo.png'));
    expect(pixel(at('logo.png'), 700, 250)).toEqual([255, 0, 0, 255]);
    expect(pixel(at('logo.png'), 800, 250)[3]).toBe(0);
  });

  it.runIf(readsDrawings)('draws a logo that names no size in its own shape, without a square of nothing around it', async () => {
    const svg = at('bare.svg');
    writeFileSync(svg, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 120"><rect width="420" height="120" fill="#ff0000"/></svg>');
    const source = await open(svg);
    expect(source).toMatchObject({ facts: { video: { width: 1000, height: 286 } } });
    await convert.poster(source, true, at('bare.poster.png'));
    const poster = await open(at('bare.poster.png'));
    const { width, height } = poster.facts.video!;
    expect(width / height).toBeCloseTo(3.5, 1);
    expect(pixel(at('bare.poster.png'), Math.round(width / 2), 3)).toEqual([255, 0, 0, 255]);
  });

  it('finds the cover of a song', async () => {
    const cover = make(at('cover.jpg'), '-f', 'lavfi', '-i', 'color=c=0x20c040:s=900x900', '-frames:v', '1', '-q:v', '2');
    const source = await open(make(at('song.mp3'), ...beep(0, 1), '-i', cover, '-map', '0', '-map', '1', '-c:v', 'copy', '-disposition:v', 'attached_pic', '-id3v2_version', '3'));
    await convert.cover(source, at('song.jpg'));
    const [r, g, b] = pixel(at('song.jpg'), 320, 320);
    expect([Math.abs(r - 0x20), Math.abs(g - 0xc0), Math.abs(b - 0x40)].every((off) => off <= 6), `${r} ${g} ${b}`).toBe(true);
    expect(readFileSync(at('song.jpg')).length).toBeGreaterThan(500);
  });
});
