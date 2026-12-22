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

/** The graphics card is several times faster, but a software renderer pretending to be one is several times slower. */
export function fastest(): 'GPU' | 'CPU' {
  const gl = new OffscreenCanvas(1, 1).getContext('webgl2');
  if (!gl) return 'CPU';
  const name = String(gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /swiftshader|llvmpipe|software|basic render/i.test(name) ? 'CPU' : 'GPU';
}
