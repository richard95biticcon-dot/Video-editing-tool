/** The compositor: owns the canvas and its graphics context, survives losing it, and hands finished frames back. */
import type { Project } from '@cutroom/core';
import type { Compositor, PictureSource, RenderOptions, RenderReport } from '../contract';
import { parseColor } from './color';
import { Gpu, type Layer2D, type Shader } from './gpu';
import { Painter, readsBelow, type Stage } from './painter';
import { Readback } from './readback';

const PRESENT: Shader = {
  name: 'present',
  source: `
uniform sampler2D uTex;
void main() { outColor = dithered(texelFetch(uTex, ivec2(vPos), 0)); }`,
};

const RESET = 'The graphics card is being reset. Draw the frame again in a moment.';

class GlCompositor implements Compositor {
  onRestored: (() => void) | null = null;
  private readonly gl: WebGL2RenderingContext;
  private gpu!: Gpu;
  private painter!: Painter;
  private readback!: Readback;
  private lost = false;
  /** The last frame, when it was put together off screen. */
  private composite: Layer2D | null = null;
  private seeThrough = false;

  constructor(readonly canvas: HTMLCanvasElement | OffscreenCanvas) {
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' }) as WebGL2RenderingContext | null;
    if (!gl) throw new Error('The picture cannot be drawn because this browser offers no WebGL 2. Turn on hardware acceleration in the browser settings, or open the app in a current version of Chrome or Edge.');
    this.gl = gl;
    this.start();
    this.lost = gl.isContextLost();
    canvas.addEventListener('webglcontextlost', this.onLost as EventListener);
    canvas.addEventListener('webglcontextrestored', this.onBack as EventListener);
  }

  get width(): number {
    return this.canvas.width;
  }

  get height(): number {
    return this.canvas.height;
  }

  resize(width: number, height: number): void {
    const [w, h] = [Math.max(1, Math.round(width)), Math.max(1, Math.round(height))];
    if (this.canvas.width === w && this.canvas.height === h) return;
    this.canvas.width = w;
    this.canvas.height = h;
    this.composite = null;
    this.gpu.trim();
  }

  render(project: Project, sequenceId: string, frame: number, pictures: PictureSource, options: RenderOptions = {}): RenderReport {
    const report: RenderReport = { layers: [], missing: [] };
    const seq = project.sequences[sequenceId];
    if (this.lost || !seq) return report;
    const { gpu } = this;
    const screen = gpu.screen();
    const { width, height } = screen;
    this.seeThrough = Boolean(options.transparent);
    // Most frames go straight to the canvas. Only a layer that reads what is under it needs a picture to read from.
    const target = this.seeThrough || readsBelow(seq, frame) ? gpu.acquire(width, height) : screen;
    const [r, g, b] = parseColor(seq.background);
    gpu.clear(target, this.seeThrough ? [0, 0, 0, 0] : [r, g, b, 1]);
    const stage: Stage = { target, canvas: { width, height }, fps: seq.fps, pixelScale: width / seq.width, path: '' };
    this.painter.sequence(seq, frame, stage, { project, pictures, options, report, open: [sequenceId] });
    this.composite = stage.target.texture ? (stage.target as Layer2D) : null;
    if (this.composite) gpu.draw(PRESENT, screen, { uTex: this.composite.texture });
    gpu.endFrame(this.composite);
    this.painter.endFrame();
    return report;
  }

  readRgba(into?: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
    return this.read((frame) => this.readback.rgba(frame, !this.seeThrough, into));
  }

  readNv12(into?: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
    return this.read((frame) => this.readback.nv12(frame, into));
  }

  sample(width: number, height: number): Promise<Uint8Array<ArrayBuffer>> {
    if (this.lost) return Promise.reject(new Error(RESET));
    const { gl, gpu } = this;
    const [w, h] = [Math.min(width, this.width), Math.min(height, this.height)];
    const small = gpu.acquire(w, h, false);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, small.fbo);
    gl.blitFramebuffer(0, 0, this.width, this.height, 0, h, w, 0, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    const done = this.readback.rgba(small, true);
    gpu.release(small);
    return done;
  }

  dispose(): void {
    this.canvas.removeEventListener('webglcontextlost', this.onLost as EventListener);
    this.canvas.removeEventListener('webglcontextrestored', this.onBack as EventListener);
    this.readback.abandon();
    this.gpu.dispose();
    this.lost = true;
    // Browsers allow about sixteen contexts and take the oldest away first, which would be the preview's. A canvas on the
    // page keeps its context: it can only ever have this one, and may be given to a new compositor.
    if (this.canvas instanceof OffscreenCanvas) this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  private start(): void {
    this.gpu = new Gpu(this.gl);
    this.painter = new Painter(this.gpu);
    this.readback = new Readback(this.gpu);
    this.composite = null;
  }

  private onLost = (event: Event): void => {
    // Without this the browser never gives the context back.
    event.preventDefault();
    this.lost = true;
    this.readback.abandon();
  };

  private onBack = (): void => {
    this.lost = false;
    this.start();
    this.onRestored?.();
  };

  private read<T>(start: (frame: Layer2D) => Promise<T>): Promise<T> {
    const { gl, gpu, composite } = this;
    if (this.lost) return Promise.reject(new Error(RESET));
    if (composite) return start(composite);
    // Drawn straight to the canvas, whose first row is at the bottom.
    const { width, height } = gpu.screen();
    const copy = gpu.acquire(width, height, false);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, copy.fbo);
    gl.blitFramebuffer(0, 0, width, height, 0, height, width, 0, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    const done = start(copy);
    gpu.release(copy);
    return done;
  }
}

export const createCompositor = (canvas: HTMLCanvasElement | OffscreenCanvas): Compositor => new GlCompositor(canvas);
