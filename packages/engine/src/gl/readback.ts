/** Brings finished frames back to memory without making the CPU wait for the GPU. */
import type { Gpu, Layer2D, Shader } from './gpu';

type Bytes = Uint8Array<ArrayBuffer>;

interface Reading {
  sync: WebGLSync;
  buffer: WebGLBuffer;
  size: number;
  bytes: number;
  into: Bytes | undefined;
  resolve: (bytes: Bytes) => void;
  reject: (error: Error) => void;
}

const STRAIGHT: Shader = {
  name: 'straight alpha',
  source: `
uniform sampler2D uTex;
void main() {
  vec4 c = texelFetch(uTex, ivec2(vPos), 0);
  outColor = vec4(dithered(vec4(c.rgb / max(c.a, 1e-5), 1.0)).rgb, clamp(c.a, 0.0, 1.0));
}`,
};

/**
 * Four bytes of the finished NV12 file per output pixel: first all brightness rows, then the half-size colour rows.
 * Colour samples sit level with the left pixel of each pair, which is what players assume for H.264.
 */
const NV12: Shader = {
  name: 'nv12',
  source: `
uniform sampler2D uTex;
uniform vec2 uSize;
uniform float uRow;
vec3 at(int x, int y) { return texelFetch(uTex, ivec2(clamp(x, 0, int(uSize.x) - 1), y), 0).rgb; }
float bright(int byte) {
  int w = int(uSize.x);
  return (16.0 + 219.0 * dot(at(byte % w, byte / w), vec3(0.2126, 0.7152, 0.0722))) / 255.0;
}
vec2 tint(int pair) {
  int w = int(uSize.x) / 2;
  int x = (pair % w) * 2, y = (pair / w) * 2;
  vec3 c = (at(x, y) + at(x, y + 1)) * 0.25 + (at(x - 1, y) + at(x + 1, y) + at(x - 1, y + 1) + at(x + 1, y + 1)) * 0.125;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return (128.0 + 224.0 * vec2((c.b - l) / 1.8556, (c.r - l) / 1.5748)) / 255.0;
}
void main() {
  int first = (int(vPos.y) * int(uRow) + int(vPos.x)) * 4;
  int whole = int(uSize.x) * int(uSize.y);
  outColor = first < whole
    ? vec4(bright(first), bright(first + 1), bright(first + 2), bright(first + 3))
    : vec4(tint((first - whole) / 2), tint((first - whole) / 2 + 1));
}`,
};

export class Readback {
  private queue: Reading[] = [];
  private spare: { buffer: WebGLBuffer; size: number }[] = [];
  private waiting = false;

  constructor(private readonly gpu: Gpu) {}

  /** Top row first. A frame that is already plain, opaque bytes is read as it is. */
  rgba(frame: Layer2D, opaque: boolean, into?: Bytes): Promise<Bytes> {
    const { width, height } = frame;
    if (opaque && frame.coarse) return this.read(frame, width * height * 4, into);
    return this.convert(STRAIGHT, frame, width, height, width * height * 4, into);
  }

  nv12(frame: Layer2D, into?: Bytes): Promise<Bytes> {
    const { width, height } = frame;
    if (width % 2 || height % 2) return Promise.reject(new Error(`This video format needs even sides, but the frame is ${width} x ${height}. Pick a size with even numbers.`));
    const bytes = (width * height * 3) / 2;
    // Rows of whole pixels: a width that is not a multiple of four gets two picture rows per output row.
    const row = width % 4 ? width / 2 : width / 4;
    return this.convert(NV12, frame, row, Math.ceil(bytes / 4 / row), bytes, into);
  }

  private convert(shader: Shader, frame: Layer2D, width: number, height: number, bytes: number, into: Bytes | undefined): Promise<Bytes> {
    const target = this.gpu.acquire(width, height, false);
    this.gpu.draw(shader, target, { uTex: frame.texture, uSize: [frame.width, frame.height], uRow: width });
    const done = this.read(target, bytes, into);
    this.gpu.release(target);
    return done;
  }

  /** The GPU went away or is no longer needed, and the frames being read go with it. */
  abandon(): void {
    const { gl } = this.gpu;
    for (const { sync, buffer, reject } of this.queue.splice(0)) {
      gl.deleteSync(sync);
      gl.deleteBuffer(buffer);
      reject(new Error('This frame got lost on its way back from the graphics card, which was reset or closed. Draw it again.'));
    }
    for (const { buffer } of this.spare.splice(0)) gl.deleteBuffer(buffer);
  }

  private read({ fbo, width, height }: Layer2D, bytes: number, into: Bytes | undefined): Promise<Bytes> {
    const { gl } = this.gpu;
    if (into && into.byteLength < bytes) return Promise.reject(new Error(`The buffer given for a frame holds ${into.byteLength} bytes; ${bytes} are needed.`));
    if (gl.isContextLost()) return Promise.reject(new Error('The graphics card is being reset. Draw the frame again in a moment.'));
    const size = width * height * 4;
    const index = this.spare.findIndex((s) => s.size === size);
    const buffer = index >= 0 ? this.spare.splice(index, 1)[0]!.buffer : gl.createBuffer();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    // Also for a buffer that is used again: fresh storage spares the driver from protecting the old contents.
    gl.bufferData(gl.PIXEL_PACK_BUFFER, size, gl.STREAM_READ);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!;
    gl.flush();
    return new Promise((resolve, reject) => {
      this.queue.push({ sync, buffer, size, bytes, into, resolve, reject });
      this.wait();
    });
  }

  private wait(): void {
    if (this.waiting || !this.queue.length) return;
    this.waiting = true;
    const look = () => {
      this.waiting = false;
      this.collect();
      this.wait();
    };
    // Timers in a hidden tab fire once a second, which would stall an export; messages are never held back.
    if (typeof document !== 'undefined' && document.hidden) {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => {
        channel.port1.close();
        look();
      };
      channel.port2.postMessage(null);
    } else setTimeout(look, 1);
  }

  /** Hands out finished frames, oldest first. */
  private collect(): void {
    const { gl } = this.gpu;
    if (gl.isContextLost()) return this.abandon();
    while (this.queue.length) {
      const next = this.queue[0]!;
      const state = gl.clientWaitSync(next.sync, 0, 0);
      if (state === gl.TIMEOUT_EXPIRED) return;
      this.queue.shift();
      gl.deleteSync(next.sync);
      if (state === gl.WAIT_FAILED) {
        next.reject(new Error('The graphics card could not hand back a frame. Try again.'));
        continue;
      }
      const out = next.into ?? new Uint8Array(next.bytes);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, next.buffer);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, out, 0, next.bytes);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      if (this.spare.length < 4) this.spare.push({ buffer: next.buffer, size: next.size });
      else gl.deleteBuffer(next.buffer);
      next.resolve(out);
    }
  }
}
