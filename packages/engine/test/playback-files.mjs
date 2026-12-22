/**
 * Runs the export suite and lets ffmpeg judge what came out: node packages/engine/test/playback-files.mjs
 * Raw frames and H.264 streams are packed into MP4 files the way the server does it, then every frame number is read back.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'cutroom-export-'));
const rates = { 23.976: '24000/1001', 29.97: '30000/1001', 59.94: '60000/1001' };
let failed = 0;

function check(name, good, detail) {
  console.log(`  ${good ? 'ok  ' : 'FAIL'} ${name}: ${detail}`);
  if (!good) failed++;
}

/** The painted numbers of all frames in a file, read with ffmpeg. */
function numbersIn(file, width, height) {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-fps_mode', 'passthrough', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 2 ** 31 });
  const y = Math.round(height / 18);
  return Array.from({ length: raw.length / (width * height) }, (_, i) => {
    const bits = Array.from({ length: 16 }, (_, c) => (raw[(i * height + y) * width + Math.round(((c + 0.5) * width) / 16)] > 127 ? 1 : 0));
    const digits = bits.slice(2, 14);
    const sound = bits[0] && !bits[1] && bits[14] * 2 + bits[15] === digits.filter(Boolean).length % 4;
    return sound ? digits.reduce((sum, bit) => sum * 2 + bit, 0) : -1;
  });
}

try {
  const suite = spawnSync(process.execPath, [join(here, 'run.mjs'), 'playback-export', '--shots', dir], { stdio: 'inherit' });
  if (suite.status) failed++;
  for (const name of ['small.nv12', 'small.h264', 'wide.h264', 'vertical30.h264', 'vertical60.h264']) {
    if (!existsSync(join(dir, name))) {
      check(name, false, 'was not written');
      continue;
    }
    const { width, height, fps, numbers } = JSON.parse(readFileSync(join(dir, `${name}.json`), 'utf8'));
    const rate = rates[fps] ?? String(fps);
    const file = join(dir, `${name}.mp4`);
    const input = name.endsWith('nv12') ? ['-f', 'rawvideo', '-pix_fmt', 'nv12', '-s', `${width}x${height}`, '-r', rate, '-i', join(dir, name), '-c:v', 'libx264', '-crf', '16'] : ['-f', 'h264', '-r', rate, '-i', join(dir, name), '-c', 'copy'];
    execFileSync('ffmpeg', ['-y', '-v', 'error', ...input, file]);
    const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-count_packets', '-show_entries', 'stream=codec_name,profile,level,width,height,r_frame_rate,avg_frame_rate,nb_read_packets,duration:packet=pts_time,flags', '-of', 'json', file]));
    const [stream] = probe.streams;
    const got = numbersIn(file, width, height);
    const wrong = got.map((n, i) => (numbers[i]?.includes(n) ? null : `${i} shows ${n}`)).filter(Boolean);
    check(name, got.length === numbers.length && !wrong.length, `${got.length} of ${numbers.length} frames, ${wrong.length} wrong ${wrong.slice(0, 5).join(', ')}`);
    const keys = probe.packets.filter((p) => p.flags.includes('K')).map((p) => Number(p.pts_time));
    const gap = Math.max(...keys.map((t, i) => (keys[i + 1] ?? Number(stream.duration)) - t));
    const length = numbers.length / (rate.includes('/') ? rate.split('/')[0] / rate.split('/')[1] : Number(rate));
    check(`${name} as a file`, stream.width === width && stream.height === height && stream.r_frame_rate === (rate.includes('/') ? rate : `${rate}/1`) && Math.abs(stream.duration - length) < 0.002 && (name.endsWith('nv12') || gap <= 2.05), `${stream.codec_name} ${stream.profile} level ${stream.level}, ${stream.width}x${stream.height} at ${stream.r_frame_rate}, ${stream.duration} s, longest wait for a key frame ${gap.toFixed(2)} s`);
  }
  // Both ways out have to give the same colours.
  const report = spawnSync('ffmpeg', ['-hide_banner', '-f', 'rawvideo', '-pix_fmt', 'nv12', '-s', '320x180', '-r', '30', '-i', join(dir, 'small.nv12'), '-f', 'h264', '-r', '30', '-i', join(dir, 'small.h264'), '-lavfi', '[0:v]format=yuv420p[a];[1:v]format=yuv420p[b];[a][b]psnr', '-f', 'null', '-']).stderr.toString();
  const [y, u, v] = ['y', 'u', 'v'].map((plane) => Number(new RegExp(`PSNR.* ${plane}:([\\d.]+|inf)`).exec(report)?.[1]?.replace('inf', '99')));
  check('H.264 against NV12', y > 34 && u > 34 && v > 34, `PSNR ${y} ${u} ${v} dB`);
} finally {
  if (process.argv.includes('--keep')) console.log(dir);
  else rmSync(dir, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
