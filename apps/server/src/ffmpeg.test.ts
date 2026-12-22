import { readFileSync } from 'node:fs';
import { constants, getPriority } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { Ffmpeg } from './ffmpeg';
import { tempDir, tools } from './testing';

const dir = tempDir('ffmpeg');

it.each([[true, constants.priority.PRIORITY_BELOW_NORMAL], [false, getPriority()]])('lets other programs go first when it works behind the scenes: %s', async (behind, priority) => {
  const pids = join(dir, `${behind}.pid`);
  const sound = new Ffmpeg(tools.ffmpeg, tools.ffprobe, pids).read(['-re', '-f', 'lavfi', '-i', 'anullsrc', '-t', '20', '-f', 's16le', 'pipe:1'], { behind });
  await sound.next();
  expect(getPriority(Number(readFileSync(pids, 'utf8')))).toBe(priority);
  await sound.return(undefined);
});
