/** Finds hard cuts: moments where the picture changes far more than it did just before and after. */
import { fromUs, type Ffmpeg, type RunOptions } from './ffmpeg';

const [WIDTH, HEIGHT] = [64, 36];
const FRAME = WIDTH * HEIGHT * 3;
/** Average change per colour value, out of 255. Film grain and people talking stay far below. */
const MIN_CHANGE = 12;
/** How many times more than its neighbours. A fast camera move changes every frame, a cut only one. */
const MIN_RATIO = 3;
const NEIGHBOURS = 3;
const MIN_SCENE = 0.4;

/** Seconds at which a new shot starts, without the first one. */
export async function findScenes(ffmpeg: Ffmpeg, proxy: string, options: RunOptions = {}): Promise<number[]> {
  const info = await ffmpeg.info();
  const { packets = [] } = await ffmpeg.probe<{ packets?: { pts_time?: string }[] }>(['-select_streams', 'v:0', '-show_entries', 'packet=pts_time', ...fromUs(proxy)], { limitMs: 600_000, ...options });
  const times = packets.map((p) => Number(p.pts_time)).filter(Number.isFinite).sort((a, b) => a - b);
  const changes: number[] = [];
  const last = Buffer.alloc(FRAME);
  const now = Buffer.alloc(FRAME);
  let filled = 0;
  const args = ['-copyts', ...fromUs(proxy), '-an', '-vf', `scale=${WIDTH}:${HEIGHT}:flags=area,format=rgb24`, ...(info?.passthrough ?? []), '-f', 'rawvideo', 'pipe:1'];
  for await (const chunk of ffmpeg.read(args, options)) {
    for (let at = 0; at < chunk.length; ) {
      const taken = chunk.copy(now, filled, at);
      at += taken;
      filled += taken;
      if (filled < FRAME) break;
      filled = 0;
      let sum = 0;
      for (let i = 0; i < FRAME; i++) sum += Math.abs(now[i]! - last[i]!);
      changes.push(changes.length ? sum / FRAME : 0);
      now.copy(last);
    }
  }
  return pickCuts(changes, times);
}

export function pickCuts(changes: number[], times: number[]): number[] {
  const cuts: number[] = [];
  changes.forEach((change, i) => {
    if (i === 0 || change < MIN_CHANGE || times[i] === undefined) return;
    const around = changes.slice(Math.max(1, i - NEIGHBOURS), i + NEIGHBOURS + 1).filter((_, k) => k !== i - Math.max(1, i - NEIGHBOURS));
    // The strongest neighbour is left out: after a flash or a one-frame glitch it would hide a real cut.
    const rest = around.sort((a, b) => a - b).slice(0, -1);
    const usual = rest.reduce((a, b) => a + b, 0) / Math.max(1, rest.length);
    if (change < usual * MIN_RATIO) return;
    if (times[i]! - (cuts.at(-1) ?? times[0]!) >= MIN_SCENE) cuts.push(Math.round(times[i]! * 1000) / 1000);
  });
  return cuts;
}
