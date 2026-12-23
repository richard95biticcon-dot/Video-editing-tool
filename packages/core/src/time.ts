/** Frame rates that are not whole numbers are really rationals; using 29.97 literally drifts by a frame every ~18 minutes. */
const RATIONAL: Record<string, [number, number]> = {
  '23.976': [24000, 1001],
  '23.98': [24000, 1001],
  '29.97': [30000, 1001],
  '47.952': [48000, 1001],
  '59.94': [60000, 1001],
  '119.88': [120000, 1001],
};

export function fpsRational(fps: number): [num: number, den: number] {
  return RATIONAL[String(fps)] ?? (Number.isInteger(fps) ? [fps, 1] : [Math.round(fps * 1000), 1000]);
}

export function exactFps(fps: number): number {
  const [n, d] = fpsRational(fps);
  return n / d;
}

/** The slowest speed at which a film still has a picture of its own for every one of the video. 1 when it has none to spare. */
export const slowestTrue = (film: number, fps: number): number => (film > exactFps(fps) * 1.05 ? exactFps(fps) / exactFps(film) : 1);

export function framesToSeconds(frames: number, fps: number): number {
  const [n, d] = fpsRational(fps);
  return (frames * d) / n;
}

/** Nearest frame. Use `floorFrame` when asking which frame is on screen at a time. */
export function secondsToFrames(seconds: number, fps: number): number {
  const [n, d] = fpsRational(fps);
  return Math.round((seconds * n) / d);
}

/** The frame being shown at `seconds`. The nudge absorbs float error so 1/30 s is frame 1, not 0. */
export function floorFrame(seconds: number, fps: number): number {
  const [n, d] = fpsRational(fps);
  return Math.floor((seconds * n) / d + 1e-6);
}

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

/** HH:MM:SS:FF, non-drop. */
export function timecode(frame: number, fps: number): string {
  const base = Math.round(exactFps(fps));
  const sign = frame < 0 ? '-' : '';
  const f = Math.abs(Math.round(frame));
  const totalSeconds = Math.floor(f / base);
  return `${sign}${pad(Math.floor(totalSeconds / 3600))}:${pad(Math.floor(totalSeconds / 60) % 60)}:${pad(totalSeconds % 60)}:${pad(f % base)}`;
}

/**
 * The frame that a whole timecode such as 01:00:00;00 stands for. The semicolon says "drop frame": at 29.97 pictures a second the count skips two numbers
 * at the beginning of every minute but each tenth, so that it stays with the clock. No picture is dropped.
 */
export function frameOfTimecode(code: string, fps: number, drop = false): number {
  const [h = 0, m = 0, s = 0, f = 0] = code.split(/[:;.,]/).map(Number);
  const base = Math.round(exactFps(fps));
  const minutes = h * 60 + m;
  const skips = (drop || /;\d+$/.test(code)) && base % 30 === 0 && fpsRational(fps)[1] !== 1;
  return (minutes * 60 + s) * base + f - (skips ? (base / 15) * (minutes - Math.floor(minutes / 10)) : 0);
}

/**
 * Reads what editors type into a timecode box: "12:04" (s:f), "1:12:04", "1:02:03:04", "300" (frames),
 * "4.5s", or a relative "+15" / "-1:00". Returns null when it is not a time.
 */
export function parseTimecode(input: string, fps: number, relativeTo = 0): number | null {
  const text = input.trim();
  if (!text) return null;
  const relative = /^[+-]/.test(text);
  const negative = text.startsWith('-');
  const body = relative ? text.slice(1) : text;
  let frames: number;
  const seconds = /^(\d+(?:\.\d+)?)\s*s$/i.exec(body) ?? /^(\d*\.\d+)$/.exec(body);
  if (seconds) {
    frames = secondsToFrames(Number(seconds[1]), fps);
  } else if (/^\d+$/.test(body)) {
    frames = Number(body);
  } else if (/^\d+([:;]\d+){1,3}$/.test(body)) {
    const parts = body.split(/[:;]/).map(Number);
    const base = Math.round(exactFps(fps));
    const [f = 0, s = 0, m = 0, h = 0] = parts.reverse();
    frames = ((h * 60 + m) * 60 + s) * base + f;
  } else {
    return null;
  }
  if (!relative) return frames;
  return Math.max(0, relativeTo + (negative ? -frames : frames));
}

/** "1:04.3" for humans who are not thinking in frames. */
export function clockTime(seconds: number, decimals = 1): string {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const rest = (s - m * 60).toFixed(decimals);
  const h = Math.floor(m / 60);
  const secs = rest.padStart(decimals ? 3 + decimals : 2, '0');
  return h ? `${h}:${pad(m % 60)}:${secs}` : `${m}:${secs}`;
}
