/**
 * Makes the clips and sounds the playback suites run on: node packages/engine/test/make-media.mjs [--force]
 * Every video frame carries its own number as a row of black and white blocks, so a test can prove which frame it is
 * looking at. manifest.json lists the time of every frame as ffprobe sees it, which is what the tests check against.
 */
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 'media');
const manifestFile = join(out, 'manifest.json');
const version = createHash('sha1').update(readFileSync(fileURLToPath(import.meta.url))).digest('hex');
if (!process.argv.includes('--force') && existsSync(manifestFile) && JSON.parse(readFileSync(manifestFile, 'utf8')).version === version) {
  console.log('Test media is up to date.');
  process.exit(0);
}
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const ffmpeg = (...args) => execFileSync('ffmpeg', ['-y', '-v', 'error', ...args.map(String)], { stdio: ['ignore', 'inherit', 'inherit'] });

// ---------------------------------------------------------------------------------------------------------------------
// Pictures

/** White, black, then 12 bits of the frame number, then its bit count modulo 4: 16 blocks across the picture. */
export function blocks(n) {
  const bits = Array.from({ length: 12 }, (_, i) => (n >> (11 - i)) & 1);
  const ones = bits.reduce((a, b) => a + b, 0) % 4;
  return [1, 0, ...bits, ones >> 1, ones & 1];
}

function painter(width, height, { row = 0, flash = () => false, plain = false } = {}) {
  const luma = Buffer.alloc(width * height);
  const chroma = Buffer.alloc((width * height) / 2);
  const cell = width / 16;
  const rowHeight = Math.round(height / 9);
  return (n) => {
    const bar = (n * 6) % width;
    for (let y = 0; y < height; y++) {
      const base = plain ? 128 : 50 + Math.round((y / height) * 90);
      luma.fill(flash(n) ? 235 : base, y * width, (y + 1) * width);
      if (!plain) luma.fill(200, y * width + bar, y * width + Math.min(width, bar + 24));
    }
    const code = blocks(n);
    for (let y = row * rowHeight; y < (row + 1) * rowHeight; y++) {
      for (let c = 0; c < 16; c++) luma.fill(code[c] ? 235 : 16, y * width + Math.round(c * cell), y * width + Math.round((c + 1) * cell));
    }
    const angle = n / 20;
    chroma.fill(plain ? 128 : 128 + Math.round(30 * Math.cos(angle)), 0, chroma.length / 2);
    chroma.fill(plain ? 128 : 128 + Math.round(30 * Math.sin(angle)), chroma.length / 2);
    return [luma, chroma];
  };
}

async function encode(name, { width = 640, height = 360, rate = '30', frames, paint, args }) {
  const child = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-s', `${width}x${height}`, '-r', rate, '-i', '-', ...args.map(String), join(out, name)], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((resolve, reject) => child.on('exit', (code) => (code ? reject(new Error(`${name}: ffmpeg exited with ${code}`)) : resolve())));
  for (let n = 0; n < frames; n++) {
    for (const plane of paint(n)) if (!child.stdin.write(Buffer.from(plane))) await new Promise((drained) => child.stdin.once('drain', drained));
  }
  child.stdin.end();
  await done;
}

const x264 = (gop, bframes, ...more) => ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-g', gop, '-keyint_min', Math.min(gop, 15), '-sc_threshold', 0, '-bf', bframes, '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv', ...more];
const proxy = x264(15, 0);

/** Drops the VUI block from the parameter sets, as some hardware encoders do, so the reorder depth is not announced. */
function withoutVui(file) {
  const bytes = readFileSync(join(out, file));
  const at = bytes.indexOf('avcC');
  const start = at + 4 + 8;
  const length = bytes.readUInt16BE(at + 4 + 6);
  const nal = bytes.subarray(start, start + length);
  const rbsp = [];
  for (let i = 1; i < nal.length; i++) if (!(nal[i] === 3 && nal[i - 1] === 0 && nal[i - 2] === 0)) rbsp.push(nal[i]);
  let pos = 0;
  const bit = () => (rbsp[pos >> 3] >> (7 - (pos++ & 7))) & 1;
  const bits = (n) => Array.from({ length: n }, bit).reduce((a, b) => a * 2 + b, 0);
  const ue = () => {
    let zeros = 0;
    while (!bit()) zeros++;
    return 2 ** zeros - 1 + bits(zeros);
  };
  const profile = bits(8);
  bits(16);
  ue();
  if (profile >= 100) {
    if (ue() === 3) bit();
    ue(); ue(); bit();
    if (bit()) throw new Error('scaling lists are not expected here');
  }
  ue();
  const pocType = ue();
  if (pocType === 0) ue();
  ue(); bit(); ue(); ue();
  if (!bit()) bit();
  bit();
  if (bit()) { ue(); ue(); ue(); ue(); }
  const flag = pos;
  if (!bit()) throw new Error('there is no VUI to remove');
  const kept = rbsp.slice(0, (flag >> 3) + 1);
  // vui_parameters_present_flag = 0, then the stop bit and zero padding.
  kept[flag >> 3] &= 0xff << (8 - (flag & 7));
  if ((flag & 7) === 7) kept.push(0x80);
  else kept[flag >> 3] |= 1 << (6 - (flag & 7));
  if (kept.some((b, i) => i > 1 && b <= 3 && !kept[i - 1] && !kept[i - 2])) throw new Error('needs escaping, which this helper does not do');
  // Same length as before: the rest becomes trailing zeros, which a parser ignores.
  nal.fill(0, 1);
  nal.set(kept, 1);
  writeFileSync(join(out, file), bytes);
}

const videos = {};
function describe(name, extra = {}) {
  const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'frame=pts_time:stream=width,height,r_frame_rate:stream_side_data=rotation:format=duration', '-of', 'json', join(out, name)], { maxBuffer: 1 << 28 }).toString());
  const times = probe.frames.filter((f) => f.pts_time !== undefined).map((f) => Number(f.pts_time)).filter((t) => t >= 0);
  const { width, height } = probe.streams[0];
  videos[name] = { width, height, fps: 0, first: 0, times, duration: Number(probe.format.duration), ...extra };
}

async function makeVideos() {
  const paint = painter(640, 360);
  const rates = [['n30.mp4', '30', 30, 300], ['n2997.mp4', '30000/1001', 29.97, 300], ['n24.mp4', '24', 24, 240], ['n60.mp4', '60', 60, 480]];
  for (const [name, rate, fps, frames] of rates) {
    await encode(name, { rate, frames, paint, args: [...proxy, '-movflags', '+faststart'] });
    describe(name, { fps });
  }

  // The index sits at the end of the file, as cameras write it, and one key frame has to last for ten seconds.
  await encode('long-gop.mp4', { frames: 600, paint, args: x264(300, 3, '-b_strategy', 0, '-x264-params', 'b-pyramid=normal:ref=4:keyint=300:min-keyint=300') });
  describe('long-gop.mp4', { fps: 30 });
  await encode('no-vui.mp4', { frames: 150, paint, args: x264(60, 3, '-b_strategy', 0, '-x264-params', 'b-pyramid=normal:ref=4') });
  withoutVui('no-vui.mp4');
  describe('no-vui.mp4', { fps: 30 });
  await encode('open-gop.mp4', { frames: 240, paint, args: x264(48, 3, '-b_strategy', 0, '-x264-params', 'open-gop=1:keyint=48:min-keyint=48') });
  describe('open-gop.mp4', { fps: 30 });

  // 30 fps, then 15, then 60, every third frame a little late, then a two-second hole.
  const pts = "if(lt(N,60),N/30,if(lt(N,120),2+(N-60)/15,if(lt(N,200),6+(N-120)/60,if(lt(N,240),7.3333+(N-200)/24+if(eq(mod(N,3),0),0.012,0),11+(N-240)/30))))";
  await encode('vfr.mp4', { frames: 300, paint, args: ['-vf', `settb=1/90000,setpts='(${pts})/TB'`, '-fps_mode', 'passthrough', '-enc_time_base', '1/90000', ...x264(30, 2), '-video_track_timescale', '90000'] });
  describe('vfr.mp4', { fps: 30 });

  // Portrait picture stored lying on its side, with the turn in the metadata.
  await encode('phone-raw.mp4', { width: 360, height: 640, frames: 120, paint: painter(360, 640), args: ['-vf', 'transpose=2', ...x264(30, 0)] });
  ffmpeg('-display_rotation', '-90', '-i', join(out, 'phone-raw.mp4'), '-c', 'copy', join(out, 'phone.mp4'));
  rmSync(join(out, 'phone-raw.mp4'));
  describe('phone.mp4', { fps: 30, rotation: 90 });

  // A selfie: stored on its side and mirrored. The still shows what it has to look like.
  ffmpeg('-display_rotation', '90', '-display_hflip', '-i', join(out, 'n30.mp4'), '-t', '1', '-c', 'copy', join(out, 'mirrored.mp4'));
  ffmpeg('-i', join(out, 'mirrored.mp4'), '-frames:v', 1, join(out, 'mirrored.png'));

  await encode('alpha.mp4', { frames: 150, paint, args: proxy });
  await encode('alpha-matte.mp4', { frames: 150, paint: painter(640, 360, { row: 1, plain: true }), args: [...x264(25, 2), '-video_track_timescale', '90000'] });
  describe('alpha.mp4', { fps: 30 });
  describe('alpha-matte.mp4', { fps: 30 });

  await encode('vp9.webm', { frames: 90, paint, args: ['-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-cpu-used', 8, '-b:v', '1M', '-g', 30] });
  describe('vp9.webm', { fps: 30 });

  // Starts late, and starts before zero: a stream copy that begins between key frames keeps the earlier ones hidden.
  ffmpeg('-itsoffset', '0.7', '-i', join(out, 'n30.mp4'), '-t', '3', '-c', 'copy', join(out, 'late-start.mp4'));
  describe('late-start.mp4', { fps: 30 });
  ffmpeg('-ss', '1.03', '-i', join(out, 'n30.mp4'), '-t', '4', '-c', 'copy', join(out, 'cut-inside.mp4'));
  describe('cut-inside.mp4', { fps: 30, first: 31 });

  // White for two frames every second, together with a beep in sync.wav.
  await encode('sync.mp4', { frames: 300, paint: painter(640, 360, { flash: (n) => n % 30 < 2 }), args: proxy });
  describe('sync.mp4', { fps: 30 });

  const whole = readFileSync(join(out, 'n30.mp4'));
  writeFileSync(join(out, 'cut-off.mp4'), whole.subarray(0, Math.round(whole.length * 0.6)));
  const damaged = Buffer.from(whole);
  const middle = Math.round(whole.length / 2);
  for (let i = middle; i < middle + 60_000; i++) damaged[i] = (i * 7919) & 255;
  writeFileSync(join(out, 'damaged.mp4'), damaged);
  writeFileSync(join(out, 'not-a-video.mp4'), 'This is a text file with the wrong name.\n'.repeat(50));
}

function makeStills() {
  ffmpeg('-f', 'lavfi', '-i', 'color=c=red@0.5:s=400x300,format=rgba,drawbox=x=0:y=0:w=200:h=300:color=blue@1:t=fill:replace=1', '-frames:v', 1, join(out, 'half-clear.png'));
  ffmpeg('-f', 'lavfi', '-i', 'testsrc=s=6000x4000', '-frames:v', 1, '-q:v', 4, join(out, 'huge.jpg'));
  ffmpeg('-f', 'lavfi', '-i', 'color=c=red:s=320x200,drawbox=x=0:y=0:w=320:h=100:color=blue:t=fill', '-frames:v', 1, '-pix_fmt', 'yuvj444p', join(out, 'upright.jpg'));
  // Orientation 6: the camera was held upright, so the picture has to be turned 90 degrees clockwise.
  const jpeg = readFileSync(join(out, 'upright.jpg'));
  const exif = Buffer.from('ffe1002245786966000049492a0008000000010012010300010000000600000000000000', 'hex');
  writeFileSync(join(out, 'turned.jpg'), Buffer.concat([jpeg.subarray(0, 2), exif, jpeg.subarray(2)]));
  writeFileSync(join(out, 'badge.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100" fill="#00ff00"/></svg>');
  writeFileSync(join(out, 'half.cube'), `TITLE "half"\nLUT_3D_SIZE 2\n${[0, 1].flatMap((b) => [0, 1].flatMap((g) => [0, 1].map((r) => `${r / 2} ${g / 2} ${b / 2}`))).join('\n')}\n`);
}

// ---------------------------------------------------------------------------------------------------------------------
// Sound: 48 kHz stereo 16-bit, like the files the server makes

const RATE = 48000;

function wav(name, seconds, sample) {
  const frames = Math.round(seconds * RATE);
  const bytes = Buffer.alloc(44 + frames * 4);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(36 + frames * 4, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(2, 22);
  bytes.writeUInt32LE(RATE, 24);
  bytes.writeUInt32LE(RATE * 4, 28);
  bytes.writeUInt16LE(4, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(frames * 4, 40);
  const clip = (v) => Math.max(-32768, Math.min(32767, Math.round(v * 32767)));
  for (let i = 0; i < frames; i++) {
    const [l, r] = sample(i / RATE, i);
    bytes.writeInt16LE(clip(l), 44 + i * 4);
    bytes.writeInt16LE(clip(r), 46 + i * 4);
  }
  writeFileSync(join(out, name), bytes);
}

/** Repeatable noise, so the numbers measured from it never change. */
function noise(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 31 - 1;
  };
}

const TALK = [[0.5, 2], [4, 5.5], [5.8, 7], [10, 12]];
const talking = (t) => TALK.some(([a, b]) => t >= a && t < b);

/** A buzz with formant-like overtones, broken into syllables, over a faint room. */
function speech() {
  const room = noise(7);
  return (t) => {
    let v = room() * 0.0008;
    if (talking(t)) {
      const syllable = 0.35 + 0.65 * Math.sin(Math.PI * ((t * 4.5) % 1)) ** 2;
      for (const [k, a] of [[1, 0.5], [2, 0.35], [3, 0.3], [5, 0.2], [9, 0.12], [17, 0.06]]) v += Math.sin(2 * Math.PI * 140 * k * t) * a * 0.32 * syllable;
    }
    return [v, v];
  };
}

function makeSounds() {
  const tau = 2 * Math.PI;
  wav('tone.wav', 12, (t) => [0.25 * Math.sin(tau * 440 * t), 0.25 * Math.sin(tau * 440 * t)]);
  wav('sync.wav', 10, (t) => {
    const v = t % 1 < 0.06 ? 0.7 * Math.sin(tau * 1000 * (t % 1)) : 0;
    return [v, v];
  });
  // The pitch tells the time: 300 Hz at the start, 100 Hz more every second.
  wav('chirp.wav', 20, (t) => [0.4 * Math.sin(tau * (300 * t + 50 * t * t)), 0.4 * Math.sin(tau * (300 * t + 50 * t * t))]);
  // A different tone in each ear.
  wav('one-ear.wav', 6, (t) => [0.25 * Math.sin(tau * 440 * t), 0.1 * Math.sin(tau * 1000 * t)]);
  wav('voice.wav', 14, speech());
  const pink = [noise(1), noise(2)];
  const state = [[0, 0, 0], [0, 0, 0]];
  const shaped = (c) => {
    const white = pink[c]();
    const s = state[c];
    s[0] = 0.99765 * s[0] + white * 0.099046;
    s[1] = 0.963 * s[1] + white * 0.2965164;
    s[2] = 0.57 * s[2] + white * 1.0526913;
    return s[0] + s[1] + s[2] + white * 0.1848;
  };
  wav('music.wav', 40, () => [shaped(0) * 0.05, shaped(1) * 0.05]);
  wav('gated.wav', 24, (t) => {
    const level = t % 8 < 3 ? 0.16 : t % 8 < 5 ? 0.012 : 0;
    return [shaped(0) * level, shaped(1) * level * 0.6];
  });
  wav('hot.wav', 10, (t) => {
    // Four samples per cycle, hit between the samples: the real peak is 3 dB above what the samples show.
    const v = 0.99 * Math.sin(tau * 12000 * t + Math.PI / 4) * Math.min(1, t * 4, (10 - t) * 4);
    return [v * (t % 2 < 1 ? 1 : 0.3), v * 0.5];
  });
  const slow = noise(3);
  let level = 0;
  wav('long.wav', 180, (t, i) => {
    level = 0.98 * level + slow() * 0.02;
    return [level + 0.1 * Math.sin(tau * (200 + Math.floor(t)) * (i / RATE)), level];
  });
  const loudness = {};
  for (const name of ['tone.wav', 'voice.wav', 'music.wav', 'gated.wav', 'hot.wav']) {
    const report = execFileSync('sh', ['-c', `ffmpeg -nostats -hide_banner -i "${join(out, name)}" -af ebur128=peak=true -f null - 2>&1`]).toString().split('Summary:')[1];
    loudness[name] = { integrated: Number(/I:\s+(-?[\d.]+)/.exec(report)[1]), truePeak: Number(/Peak:\s+(-?[\d.]+)/.exec(report)[1]) };
  }
  return loudness;
}

const started = Date.now();
await makeVideos();
makeStills();
const loudness = makeSounds();
writeFileSync(manifestFile, JSON.stringify({ version, videos, loudness, talk: TALK }));
console.log(`Made ${Object.keys(videos).length} clips in ${((Date.now() - started) / 1000).toFixed(1)} s (${(statSync(join(out, 'long.wav')).size / 1e6).toFixed(0)} MB is the long sound).`);
