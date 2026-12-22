import { PieceCache } from '../src/media/range';
import { FrameReader } from '../src/media/reader';
import { VideoTrack } from '../src/media/track';
import { test } from './harness';
import { WatchedDecoder } from './playback-kit';
test('damaged', async () => {
  const started = performance.now();
  const log = (s: string) => console.log(`:: ${(performance.now() - started).toFixed(0)} ${s}`);
  const track = await VideoTrack.open('/media/damaged.mp4', new PieceCache(64e6));
  const reader = new FrameReader(track, () => {});
  let count = 0;
  let on = false;
  for (const name of ['start', 'broken', 'finish', 'receive', 'advance', 'feed'] as const) {
    const original = (reader as unknown as Record<string, (...a: unknown[]) => unknown>)[name]!.bind(reader);
    (reader as unknown as Record<string, unknown>)[name] = (...args: unknown[]) => {
      if (on && count++ < 70) log(`${name} ${args.map((a) => (a as { timestamp?: number })?.timestamp ?? (a as { packet?: { timestamp: number } })?.packet?.timestamp ?? String(a)).join(' ')} made ${WatchedDecoder.made} fed ${(reader as unknown as { fed: { timestamp: number } }).fed?.timestamp} newest ${(reader as unknown as { newest: number }).newest}`);
      return original(...args);
    };
  }
  for (const [target, name] of [[track, 'skip'], [track, 'skipGroup']] as const) {
    const original = (target as unknown as Record<string, (...a: unknown[]) => unknown>)[name]!.bind(target);
    (target as unknown as Record<string, unknown>)[name] = (...args: unknown[]) => {
      log(`TRACK ${name} ${args.map((a) => (a as { timestamp?: number })?.timestamp ?? String(a)).join(' ')}`);
      return original(...args);
    };
  }
  for (let t = 4; t < 9; t += 0.1) {
    const from = performance.now();
    reader.want([t]);
    while (!reader.frameAt(t) && !reader.error && performance.now() - from < 1500) await new Promise((r) => setTimeout(r, 5));
    if (performance.now() - from < 1500) continue;
    log(`STUCK at ${t} error ${reader.error}`);
    on = true;
    reader.want([t]);
    await new Promise((r) => setTimeout(r, 6000));
    break;
  }
  reader.close();
});
