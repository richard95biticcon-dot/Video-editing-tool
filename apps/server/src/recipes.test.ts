import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { recipe } from './recipes';
import { inspect, tempDir, testFfmpeg, tools } from './testing';

const dir = tempDir('recipes');

it.each([[1080, 1920, 30, 41], [1920, 1080, 60, 42], [2160, 3840, 30, 51], [3840, 2160, 60, 52]])('the best quality of %i x %i at %i frames a second asks for no more than level %i, which phones play', async (width, height, fps, level) => {
  const info = await testFfmpeg.info();
  const { picture } = recipe({ sequenceId: 'seq', name: 'Reel', format: 'mp4', codec: 'h264', quality: 'high', width, height, fps: [fps, 1], frames: 2, hasAudio: false, transport: 'nv12' }, info!);
  const file = join(dir, `${width}-${fps}.mp4`);
  execFileSync(tools.ffmpeg, ['-v', 'error', ...picture!.args, file], { input: Buffer.alloc(width * height * 3, 90) });
  const { streams } = await inspect<{ streams: { level: number }[] }>(['-show_entries', 'stream=level', file]);
  expect(streams[0]!.level).toBeLessThanOrEqual(level);
});
