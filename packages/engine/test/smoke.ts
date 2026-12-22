import { ALL_FORMATS, Input } from 'mediabunny';
import { assert, near, shot, test } from './harness';

test('has WebGL2, WebCodecs and mediabunny', async () => {
  const canvas = new OffscreenCanvas(8, 8);
  const gl = canvas.getContext('webgl2');
  assert(gl, 'no WebGL2');
  gl.clearColor(1, 0.5, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  const px = new Uint8Array(4);
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  near(px[1]!, 128, 1);
  assert(typeof VideoDecoder === 'function' && typeof Input === 'function' && ALL_FORMATS.length > 3);
  await shot('smoke.png', canvas);
});
