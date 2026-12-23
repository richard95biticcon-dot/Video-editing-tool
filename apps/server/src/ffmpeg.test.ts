import { readFileSync, writeFileSync } from 'node:fs';
import { constants, getPriority } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { Ffmpeg, fromUs, fromUser } from './ffmpeg';
import { make, numbered, tempDir, testFfmpeg, tools } from './testing';

const dir = tempDir('ffmpeg');

it.each([[true, constants.priority.PRIORITY_BELOW_NORMAL], [false, getPriority()]])('lets other programs go first when it works behind the scenes: %s', async (behind, priority) => {
  const pids = join(dir, `${behind}.pid`);
  const sound = new Ffmpeg(tools.ffmpeg, tools.ffprobe, pids).read(['-re', '-f', 'lavfi', '-i', 'anullsrc', '-t', '20', '-f', 's16le', 'pipe:1'], { behind });
  await sound.next();
  expect(getPriority(Number(readFileSync(pids, 'utf8')))).toBe(priority);
  await sound.return(undefined);
});

it('opens no list of other files, whatever it is called and whoever is said to have made it', async () => {
  const secret = make(join(dir, 'private.ts'), ...numbered(30));
  const whole = async (from: string[]): Promise<boolean> => testFfmpeg.run([...from, '-f', 'null', '-']).then(() => true, () => false);
  const lists = { m3u8: `#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXTINF:1.0,\nfile://${secret}\n#EXT-X-ENDLIST\n`, ffconcat: `ffconcat version 1.0\nfile private.ts\n` };
  for (const [kind, text] of Object.entries(lists)) {
    for (const name of [`proxy.${kind}`, `${kind}.mp4`]) {
      const path = join(dir, name);
      writeFileSync(path, text);
      expect(await whole(fromUs(path)), name).toBe(false);
      expect(await whole(fromUser(path)), name).toBe(false);
    }
  }
  expect(await whole(fromUs(secret))).toBe(true);
  // A list of ours says so itself.
  expect(await whole(fromUs(join(dir, 'proxy.ffconcat'), 'concat'))).toBe(true);
});
