/**
 * What stands in for footage: a drawn person with skin, hair and foliage, a drawn view with sky and water, a bottle with
 * nothing around it, and the waveform of somebody talking.
 */
import { peakToByte, type Peaks } from '@cutroom/core';
import type { Still } from './stage';

const W = 640;
const H = 480;

function drawn(draw: (g: OffscreenCanvasRenderingContext2D) => void, width = W, height = H): () => Still {
  let picture: Still | null = null;
  return () => {
    if (!picture) {
      const canvas = new OffscreenCanvas(width, height);
      draw(canvas.getContext('2d')!);
      picture = canvas;
    }
    return picture;
  };
}

function fade(g: OffscreenCanvasRenderingContext2D, [x0, y0, x1, y1]: [number, number, number, number], ...stops: string[]): CanvasGradient {
  const gradient = g.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((color, i) => gradient.addColorStop(i / (stops.length - 1), color));
  return gradient;
}

function blob(g: OffscreenCanvasRenderingContext2D, fill: string | CanvasGradient, x: number, y: number, rx: number, ry: number, turn = 0): void {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  g.fill();
}

function outline(g: OffscreenCanvasRenderingContext2D, fill: string | CanvasGradient, path: string): void {
  g.fillStyle = fill;
  g.fill(new Path2D(path));
}

export const person = drawn((g) => {
  g.fillStyle = fade(g, [0, 0, W, H], '#e9d9c3', '#cdb497', '#9d8268');
  g.fillRect(0, 0, W, H);
  // A bright window for effects that work on light, and a plant for the greens.
  g.fillStyle = fade(g, [430, 20, 600, 260], '#fffdf5', '#dfeaf2');
  g.fillRect(436, 34, 158, 214);
  g.fillStyle = '#b79a7b';
  g.fillRect(510, 34, 8, 214);
  g.fillRect(436, 136, 158, 8);
  for (const [x, y, turn, tone] of [[64, 250, -0.5, '#3f7a4a'], [104, 214, 0.35, '#5c9a58'], [40, 306, -0.9, '#2f6440'], [122, 290, 0.8, '#477f49'], [84, 326, 0.1, '#6aa764']] as const) blob(g, tone, x, y, 22, 74, turn);
  outline(g, '#c2704a', 'M48 372 h84 l-10 108 h-64 z');
  outline(g, fade(g, [200, 340, 460, 480], '#2f6f86', '#1f4c66'), 'M178 480 C182 398 238 366 292 356 L356 356 C412 366 468 398 474 480 Z');
  outline(g, '#c08863', 'M292 298 h66 v62 c-14 26 -52 26 -66 0 z');
  blob(g, '#3a2620', 326, 190, 96, 108);
  outline(g, '#3a2620', 'M232 190 C222 290 236 336 256 346 L396 346 C420 330 428 280 420 190 Z');
  blob(g, fade(g, [262, 150, 392, 300], '#f0c3a0', '#dba07a', '#c08760'), 326, 222, 68, 88);
  outline(g, '#472f27', 'M250 206 C258 130 306 116 336 124 C392 128 404 176 402 210 C388 176 364 160 330 160 C296 162 268 172 250 206 Z');
  for (const x of [300, 352]) {
    blob(g, '#2d201c', x, 222, 6, 7);
    outline(g, '#4a332b', `M${x - 15} 203 q15 -10 30 0 l-1 4 q-14 -7 -28 0 z`);
  }
  outline(g, '#b9795a', 'M324 226 q-8 26 -6 30 q8 6 16 0 z');
  outline(g, '#b4473f', 'M302 272 q24 24 50 0 q-24 10 -50 0 z');
});

export const place = drawn((g) => {
  g.fillStyle = fade(g, [0, 0, 0, 300], '#2f6db5', '#7fb4dd', '#f6d7ae');
  g.fillRect(0, 0, W, 300);
  blob(g, '#fff3c9', 470, 176, 40, 40);
  outline(g, '#6d83a3', 'M0 276 L96 176 L170 232 L262 118 L372 240 L446 190 L560 262 L640 214 V320 H0 Z');
  outline(g, '#f3f6fa', 'M262 118 L304 166 L276 160 L258 176 L238 150 Z');
  outline(g, '#3f7250', 'M0 300 C120 262 210 286 320 290 C440 296 540 262 640 282 V360 H0 Z');
  g.fillStyle = fade(g, [0, 330, 0, 480], '#3c8ea6', '#1d5a78');
  g.fillRect(0, 336, W, 144);
  g.fillStyle = 'rgb(255 236 190 / 0.55)';
  for (const [y, w] of [[350, 120], [368, 86], [390, 104], [416, 62], [444, 78]] as const) g.fillRect(470 - w / 2, y, w, 5);
  for (const [x, y, s] of [[92, 300, 1], [140, 312, 0.8], [38, 316, 1.2], [560, 300, 0.9], [604, 314, 1.2]] as const) outline(g, '#274f3a', `M${x} ${y - 92 * s} l${30 * s} ${92 * s} h${-60 * s} z`);
  outline(g, '#c9453c', 'M286 392 h108 l-20 30 h-68 z');
  outline(g, '#fbf7ec', 'M338 300 v86 h-46 z M346 316 v70 h38 z');
});

/** Something to sell, cut out. */
export const bottle = drawn((g) => {
  const across = (...stops: string[]) => fade(g, [10, 0, 190, 0], ...stops);
  outline(g, across('#2b2e33', '#565b63', '#33363c', '#17191c'), 'M66 12 q0 -10 10 -10 h48 q10 0 10 10 v64 h-68 z');
  outline(g, across('#1d6e66', '#3aa597', '#1f7f74', '#114b45'), 'M72 76 h56 v18 C130 116 190 118 190 166 V432 q0 26 -26 26 H36 q-26 0 -26 -26 V166 C10 118 70 116 72 94 z');
  outline(g, across('#e6dfcf', '#fbf7ec', '#efe8d9', '#cfc6b2'), 'M10 218 H190 V376 H10 z');
  outline(g, '#1d5f58', 'M58 262 h84 v14 h-84 z M72 290 h56 v7 h-56 z M80 308 h40 v7 h-40 z');
  blob(g, '#e08a4f', 100, 344, 12, 12);
  outline(g, 'rgb(255 255 255 / 0.28)', 'M28 176 q0 -28 20 -36 q-8 14 -8 40 v262 q-12 -4 -12 -20 z');
}, 200, 460);

let talk: Peaks | null = null;
/** Ten seconds: syllables that rise and fall, and a breath after every sentence. */
export const speech = (): Peaks => (talk ??= {
  sampleRate: 48_000, bucket: 480,
  data: Uint8Array.from({ length: 1000 }, (_, i) => peakToByte(i % 270 > 240 ? 0 : 0.05 + 0.6 * Math.abs(Math.sin(i * 0.19) * Math.sin(i * 0.047 + 1)))),
});
