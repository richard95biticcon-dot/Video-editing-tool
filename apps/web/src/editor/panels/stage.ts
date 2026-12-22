/**
 * The little pictures in the panels are drawn by the engine that draws the video, so none of them can promise something
 * the timeline does not keep. One hidden canvas serves all cards: each is drawn there in turn and copied over.
 */
import { makeAsset, makeProject, makeSequence, type Asset, type Clip, type Project, type Sequence, type Track } from '@cutroom/core';
import { createCompositor, type Compositor, type Lut, type PictureSource } from '@cutroom/engine';

export type Still = ImageBitmap | OffscreenCanvas;

export interface Scene {
  project: Project;
  pictures: PictureSource;
}

/** The frame rate of all scenes. */
export const RATE = 30;

/** The same key means the same pixels to the engine, so every picture gets one of its own. */
const keys = new WeakMap<Still, string>();
let count = 0;
function keyOf(still: Still): string {
  const known = keys.get(still);
  if (known) return known;
  const key = `card ${++count}`;
  keys.set(still, key);
  return key;
}

export const stillAsset = (id: string, still: Still): Asset => makeAsset({ id, kind: 'image', name: id, width: still.width, height: still.height });

/** A project that exists only to be drawn: these tracks, and these pictures by asset id. */
export function sceneOf(tracks: Track[], stills: Record<string, Still>, look: { lut?: { asset: Asset; table: Lut }; sequence?: Partial<Sequence> } = {}): Scene {
  const sequence = makeSequence({ id: 'card', width: 1440, height: 1080, fps: RATE, tracks, ...look.sequence });
  const assets = Object.fromEntries(Object.entries(stills).map(([id, still]) => [id, stillAsset(id, still)]));
  if (look.lut) assets[look.lut.asset.id] = look.lut.asset;
  return {
    project: makeProject('Card', 'edit', { id: 'card', assets, sequences: { card: sequence }, activeSequenceId: 'card' }),
    pictures: {
      picture: (asset) => {
        const still = stills[asset.id];
        return still ? { key: keyOf(still), source: still, width: still.width, height: still.height, rotation: 0, premultiplied: true } : null;
      },
      lut: () => look.lut?.table ?? null,
    },
  };
}

export const secondsOf = (clips: Pick<Clip, 'start' | 'duration'>[]): number => Math.max(...clips.map((c) => c.start + c.duration)) / RATE;

let compositor: Compositor | null = null;
/** Set once the browser has refused a drawing context, so it is not asked again for every card. */
let refused = false;
/** Cards on screen, to be drawn again when the graphics card was reset. */
const cards = new Set<() => void>();
let leaving = 0;

/** Browsers allow about sixteen drawing contexts at once, so this one is given back a while after the last card has gone. */
const IDLE_MS = 20_000;

export function register(redraw: () => void): () => void {
  cards.add(redraw);
  window.clearTimeout(leaving);
  return () => {
    cards.delete(redraw);
    if (cards.size) return;
    leaving = window.setTimeout(() => {
      compositor?.dispose();
      compositor = null;
    }, IDLE_MS);
  };
}

function open(): Compositor | null {
  if (compositor || refused) return compositor;
  try {
    compositor = createCompositor(new OffscreenCanvas(1, 1));
    compositor.onRestored = () => cards.forEach((redraw) => redraw());
  } catch {
    refused = true;
  }
  return compositor;
}

/** Draws one moment of a scene into a canvas on the page, whose size is set already. */
export function paint(canvas: HTMLCanvasElement, { project, pictures }: Scene, seconds: number): void {
  const stage = open();
  if (!stage || !canvas.width || !canvas.height) return;
  stage.resize(canvas.width, canvas.height);
  stage.render(project, project.activeSequenceId, Math.round(seconds * RATE), pictures);
  const context = canvas.getContext('2d')!;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.drawImage(stage.canvas, 0, 0);
}

// ---------------------------------------------------------------------------------------------------------------------
// Drawing without holding up the app

const waiting = new Set<() => void>();
let pumping = 0;
/** Milliseconds per picture of the screen. The first use of an effect has to build its shader, which takes a while. */
const BUDGET = 7;

function pump(): void {
  const until = performance.now() + BUDGET;
  for (const draw of waiting) {
    waiting.delete(draw);
    draw();
    if (performance.now() > until) break;
  }
  pumping = waiting.size ? requestAnimationFrame(pump) : 0;
}

/** Draws as soon as there is time for it. The result takes it back. */
export function soon(draw: () => void): () => void {
  waiting.add(draw);
  pumping ||= requestAnimationFrame(pump);
  return () => void waiting.delete(draw);
}
