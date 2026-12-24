/**
 * MediaPipe inside a worker. Its files come from this app and models are handed over as bytes. On its own the library reports
 * how it is used to its maker, with no option to stop it. This tool promises that nothing leaves the computer unasked, so in
 * the workers that import this file only the app's own address can be reached. `loadModel` keeps the one way out it needs.
 */
import loader from '@mediapipe/tasks-vision/vision_wasm_module_internal.js?url';
import wasm from '@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url';

const fetchAnything = self.fetch.bind(self);
const MODELS = 'https://storage.googleapis.com/mediapipe-models/';

self.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input, self.location.href);
  const allowed = url.origin === self.location.origin || (url.href.startsWith(MODELS) && (init?.method ?? 'GET') === 'GET');
  return allowed ? fetchAnything(input, init) : new Response(null, { status: 403 });
};

// The library asks for its loader again before every task, but a module only runs once.
Object.assign(self, {
  import: async (url: string) => {
    const { default: factory } = (await import(/* @vite-ignore */ url)) as { default: unknown };
    Object.assign(self, { ModuleFactory: factory });
  },
});

export const files = { wasmLoaderPath: loader, wasmBinaryPath: wasm };

/** Address of a model, such as "face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite". */
export const modelAt = (path: string): string => MODELS + path;

export interface Place {
  delegate: 'GPU' | 'CPU';
  canvas: OffscreenCanvas;
}

/** The graphics card is several times faster, but a software renderer pretending to be one is several times slower. */
function hasCard(): boolean {
  const gl = new OffscreenCanvas(1, 1).getContext('webgl2');
  if (!gl) return false;
  const name = String(gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return !/swiftshader|llvmpipe|software|basic render/i.test(name);
}

/** Head and shoulders in a few strokes, in front of a sky, 256 pixels a side. */
function somebody(): OffscreenCanvas {
  const canvas = new OffscreenCanvas(256, 256);
  const pen = canvas.getContext('2d')!;
  const oval = (color: string, x: number, y: number, w: number, h: number, from = 0) => {
    pen.fillStyle = color;
    pen.beginPath();
    pen.ellipse(x, y, w, h, 0, from, 2 * Math.PI);
    pen.fill();
  };
  pen.fillStyle = '#8fb3d1';
  pen.fillRect(0, 0, 256, 256);
  oval('#df6140', 128, 262, 96, 84);
  pen.fillStyle = '#bd855d';
  pen.fillRect(110, 150, 36, 46);
  oval('#cf9468', 128, 116, 45, 58);
  oval('#2f1e16', 128, 98, 49, 50, Math.PI);
  oval('#1e1614', 110, 118, 5, 6);
  oval('#1e1614', 146, 118, 5, 6);
  oval('#7c2b29', 128, 146, 14, 9);
  return canvas;
}

export interface Ready<T> {
  model: T;
  /** To be called after every picture. */
  awake: () => void;
}

/**
 * Gets a model ready, on the graphics card if it may and there is one. A card that calculates wrongly, or that was lost on the way, does not say so: the
 * library then simply finds nobody any more. So the model first has to find the person in a drawing, and `awake` fails as soon as the card is gone.
 * The page then starts again without it (`fastest`).
 */
export async function ready<T>(onCard: boolean, make: (place: Place) => Promise<T>, finds: (model: T, drawing: OffscreenCanvas) => boolean): Promise<Ready<T>> {
  const place: Place = { delegate: onCard && hasCard() ? 'GPU' : 'CPU', canvas: new OffscreenCanvas(1, 1) };
  const model = await make(place);
  if (place.delegate === 'GPU' && !finds(model, somebody())) throw new Error('The graphics card calculates wrongly.');
  const gl = place.canvas.getContext('webgl2');
  return {
    model,
    awake: () => {
      if (gl?.isContextLost()) throw new Error('The graphics card has stopped.');
    },
  };
}
