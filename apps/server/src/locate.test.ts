import { chmodSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { findTools, unlocked } from './locate';
import { tempDir } from './testing';

const dir = tempDir('locate');
const program = (name: string, mode: number): string => {
  const path = join(dir, name);
  writeFileSync(path, '#!/bin/sh\n');
  chmodSync(path, mode);
  return path;
};

it.skipIf(process.platform === 'win32')('gives a program that came without it the right to be started', () => {
  const path = program('came-locked', 0o644);
  expect(unlocked(path)).toBe(path);
  expect(statSync(path).mode & 0o111).toBe(0o111);
  expect(() => unlocked(join(dir, 'not-there'))).toThrow();
});

it.skipIf(process.platform === 'win32')('takes the program or its folder, and the probe that lies beside it', () => {
  const [ffmpeg, ffprobe] = [program('ffmpeg', 0o755), program('ffprobe', 0o755)];
  expect(findTools({ FFMPEG_PATH: ffmpeg, PATH: '' })).toEqual({ ffmpeg, ffprobe });
  expect(findTools({ FFMPEG_PATH: dir, PATH: '' })).toEqual({ ffmpeg, ffprobe });
  expect(findTools({ PATH: dir })).toEqual({ ffmpeg, ffprobe });
});
