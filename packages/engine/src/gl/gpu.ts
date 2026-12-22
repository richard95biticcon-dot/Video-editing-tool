/**
 * The only file that talks to WebGL2 directly for drawing: compiled programs, pooled render targets and the one draw
 * call everything else is built from.
 *
 * Every texture holds premultiplied colour with its first row at the top. Only the canvas runs bottom to top, and the
 * vertex shader deals with that, so the rest of the code counts y downward everywhere.
 */

export interface Texture {
  readonly handle: WebGLTexture;
  readonly width: number;
  readonly height: number;
}

export interface Target {
  /** Null for the canvas itself, which cannot be sampled. */
  readonly texture: Texture | null;
  readonly fbo: WebGLFramebuffer | null;
  readonly width: number;
  readonly height: number;
  /** Eight bits per channel: whatever draws into it has to dither. */
  readonly coarse: boolean;
}

/** A target from the pool, which can always be sampled. */
export interface Layer2D extends Target {
  readonly texture: Texture;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Shader {
  readonly name: string;
  readonly source: string;
}

export type UniformValue = number | boolean | readonly number[] | Float32Array | Texture;
export type Uniforms = Readonly<Record<string, UniformValue>>;

export interface DrawOptions {
  /** The quad in its own space. Default: the whole target. */
  rect?: Rect;
  /** Where the origin of that space sits in the target, and the cosine and sine of its clockwise turn. */
  place?: readonly [x: number, y: number, cos: number, sin: number];
  /** Default "replace". */
  blend?: 'replace' | 'over' | 'add';
}

interface Uniform {
  name: string;
  at: WebGLUniformLocation;
  type: number;
  size: number;
  /** Texture unit, for samplers. */
  unit: number;
}

interface Program {
  handle: WebGLProgram;
  uniforms: Uniform[];
}

interface Pooled extends Layer2D {
  lastUsed: number;
}

const VERTEX = `#version 300 es
uniform vec2 uView;
uniform vec4 uRect;
uniform vec4 uPlace;
uniform float uUp;
out vec2 vAt;
out vec2 vPos;
void main() {
  vAt = uRect.xy + vec2(gl_VertexID & 1, gl_VertexID >> 1) * uRect.zw;
  vPos = uPlace.xy + vec2(vAt.x * uPlace.z - vAt.y * uPlace.w, vAt.x * uPlace.w + vAt.y * uPlace.z);
  vec2 ndc = vPos / uView * 2.0 - 1.0;
  gl_Position = vec4(ndc.x, ndc.y * uUp, 0.0, 1.0);
}`;

/** vAt: position in the quad's own space. vPos: pixel position in the target. Both count y downward. */
const FRAGMENT_HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler3D;
in vec2 vAt;
in vec2 vPos;
out vec4 outColor;
uniform float uDither;
// Interleaved gradient noise, weak enough that a colour which is already exact stays exact after a trip through half floats.
vec4 dithered(vec4 c) {
  float n = fract(52.9829189 * fract(dot(floor(vPos), vec2(0.06711056, 0.00583715)))) - 0.5;
  return vec4(clamp(c.rgb + n * uDither * min(1.0, c.a * 4.0), 0.0, 1.0), c.a);
}
`;

const DITHER = 0.74 / 255;
/** Renders after which an unused target is given back to the GPU. */
const KEEP_FOR = 45;
/** Bytes. Beyond this only targets that the last frame needed are kept, so a clip that grows across the screen does not collect a target of every size. */
const POOL_LIMIT = 384 * 2 ** 20;

export class Gpu {
  readonly gl: WebGL2RenderingContext;
  /** Half-float targets are available, so in-between results lose nothing. */
  readonly precise: boolean;
  readonly maxSize: number;
  private readonly vertices: WebGLVertexArrayObject;
  private programs = new Map<string, Program>();
  private textures = new Set<WebGLTexture>();
  private pool: Pooled[] = [];
  private busy = new Set<Pooled>();
  private tick = 0;
  private blank: Texture;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.maxSize = (gl.getParameter(gl.MAX_TEXTURE_SIZE) as number | null) ?? 4096;
    this.precise = Boolean(gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float'));
    this.vertices = gl.createVertexArray();
    gl.bindVertexArray(this.vertices);
    gl.disable(gl.DEPTH_TEST);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.PACK_ALIGNMENT, 1);
    this.blank = this.texture(1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  }

  /** An empty texture that dispose() frees if nobody has by then. */
  create(): WebGLTexture {
    const handle = this.gl.createTexture();
    this.textures.add(handle);
    return handle;
  }

  free(handle: WebGLTexture): void {
    this.textures.delete(handle);
    this.gl.deleteTexture(handle);
  }

  texture(width: number, height: number, internal: number, format: number, type: number, data: ArrayBufferView | null, filter: number = this.gl.LINEAR): Texture {
    const { gl } = this;
    const handle = this.create();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, handle);
    this.sampling(gl.TEXTURE_2D, filter);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, width, height, 0, format, type, data);
    return { handle, width, height };
  }

  /** Smooth sampling that repeats the edge pixel, for the texture that is bound right now. */
  sampling(kind: number, filter: number = this.gl.LINEAR): void {
    const { gl } = this;
    gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, filter);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(kind, side, gl.CLAMP_TO_EDGE);
  }

  /** Lets an ordinary 8-bit texture be drawn into. The caller deletes the framebuffer. */
  attach(texture: Texture): Layer2D {
    const { gl } = this;
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture.handle, 0);
    return { texture, fbo, width: texture.width, height: texture.height, coarse: true };
  }

  /** The canvas as something to draw on. */
  screen(): Target {
    return { texture: null, fbo: null, width: this.gl.drawingBufferWidth, height: this.gl.drawingBufferHeight, coarse: true };
  }

  /** A target of exactly this size. Its old contents are still in it: draw over all of it, or clear it. Reading past its edge mirrors it. */
  acquire(width: number, height: number, precise = this.precise): Layer2D {
    const coarse = !precise;
    let found = this.pool.find((t) => !this.busy.has(t) && t.width === width && t.height === height && t.coarse === coarse);
    if (!found) {
      const { gl } = this;
      const texture = coarse ? this.texture(width, height, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null) : this.texture(width, height, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, null);
      // Blurs and distortions read past the edge. A reflection of the picture there is far less visible than a smear.
      for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.MIRRORED_REPEAT);
      found = { ...this.attach(texture), coarse, lastUsed: this.tick };
      this.pool.push(found);
    }
    found.lastUsed = this.tick;
    this.busy.add(found);
    return found;
  }

  release(target: Target | null | undefined): void {
    this.busy.delete(target as Pooled);
  }

  clear(target: Target, color: readonly [number, number, number, number] = [0, 0, 0, 0]): void {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
    gl.clearColor(...color);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  /** Call after every render. Reclaims targets that were not released and frees those nobody has needed for a while. */
  endFrame(keep: Target | null): void {
    this.busy.clear();
    if (keep) this.busy.add(keep as Pooled);
    let bytes = 0;
    this.pool.sort((a, b) => b.lastUsed - a.lastUsed);
    this.pool = this.pool.filter((t) => {
      bytes += t.width * t.height * (t.coarse ? 4 : 8);
      if (this.busy.has(t) || t.lastUsed === this.tick || (bytes <= POOL_LIMIT && this.tick - t.lastUsed < KEEP_FOR)) return true;
      this.drop(t);
      return false;
    });
    this.tick++;
  }

  /** Frees every target, for when the canvas changes size and none of them will fit again. */
  trim(): void {
    for (const t of this.pool) this.drop(t);
    this.pool = [];
    this.busy.clear();
  }

  private drop(t: Pooled): void {
    this.gl.deleteFramebuffer(t.fbo);
    this.free(t.texture.handle);
  }

  draw(shader: Shader, target: Target, uniforms: Uniforms, options: DrawOptions = {}): void {
    const { gl } = this;
    const program = this.program(shader);
    const { rect, place, blend = 'replace' } = options;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
    gl.viewport(0, 0, target.width, target.height);
    gl.useProgram(program.handle);
    if (blend === 'replace') gl.disable(gl.BLEND);
    else {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, blend === 'over' ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE);
    }
    for (const uniform of program.uniforms) {
      switch (uniform.name) {
        case 'uView': gl.uniform2f(uniform.at, target.width, target.height); break;
        case 'uRect': gl.uniform4f(uniform.at, rect?.x ?? 0, rect?.y ?? 0, rect?.width ?? target.width, rect?.height ?? target.height); break;
        case 'uPlace': gl.uniform4fv(uniform.at, place ?? [0, 0, 1, 0]); break;
        case 'uUp': gl.uniform1f(uniform.at, target.fbo ? 1 : -1); break;
        case 'uDither': gl.uniform1f(uniform.at, target.coarse ? DITHER : 0); break;
        default: this.set(uniform, uniforms[uniform.name]);
      }
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** Runs a full-size pass into a fresh target the size of `like`. */
  pass(shader: Shader, like: { width: number; height: number }, uniforms: Uniforms): Layer2D {
    const target = this.acquire(like.width, like.height);
    this.draw(shader, target, uniforms);
    return target;
  }

  dispose(): void {
    const { gl } = this;
    this.trim();
    for (const handle of this.textures) gl.deleteTexture(handle);
    for (const p of this.programs.values()) gl.deleteProgram(p.handle);
    gl.deleteVertexArray(this.vertices);
    this.textures.clear();
    this.programs.clear();
  }

  /** A uniform that was not given is set to zero, so a value from an earlier draw can never leak into this one. */
  private set(uniform: Uniform, value: UniformValue | undefined): void {
    const { gl } = this;
    const { at, type, size } = uniform;
    if (type === gl.SAMPLER_2D || type === gl.SAMPLER_3D) {
      gl.activeTexture(gl.TEXTURE0 + uniform.unit);
      gl.bindTexture(type === gl.SAMPLER_3D ? gl.TEXTURE_3D : gl.TEXTURE_2D, (value as Texture | undefined)?.handle ?? (type === gl.SAMPLER_3D ? null : this.blank.handle));
      return;
    }
    if (type === gl.INT || type === gl.BOOL) return gl.uniform1i(at, Number(value ?? 0));
    const width = type === gl.FLOAT ? 1 : type === gl.FLOAT_VEC2 ? 2 : type === gl.FLOAT_VEC3 ? 3 : type === gl.FLOAT_MAT3 ? 9 : 4;
    const list = typeof value === 'number' || typeof value === 'boolean' ? [Number(value)] : ((value as readonly number[] | undefined) ?? []);
    const full = list.length === width * size ? list : Array.from({ length: width * size }, (_, i) => list[i] ?? 0);
    if (width === 1) gl.uniform1fv(at, full);
    else if (width === 2) gl.uniform2fv(at, full);
    else if (width === 3) gl.uniform3fv(at, full);
    else if (width === 9) gl.uniformMatrix3fv(at, false, full);
    else gl.uniform4fv(at, full);
  }

  private program(shader: Shader): Program {
    const known = this.programs.get(shader.source);
    if (known) return known;
    const { gl } = this;
    const handle = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT_HEAD + shader.source]] as const) {
      const part = gl.createShader(type)!;
      gl.shaderSource(part, source);
      gl.compileShader(part);
      gl.attachShader(handle, part);
      gl.deleteShader(part);
    }
    gl.linkProgram(handle);
    if (!gl.getProgramParameter(handle, gl.LINK_STATUS) && !gl.isContextLost()) {
      const log = [...(gl.getAttachedShaders(handle) ?? []).map((s) => gl.getShaderInfoLog(s)), gl.getProgramInfoLog(handle)].filter(Boolean).join('\n');
      gl.deleteProgram(handle);
      throw new Error(`The graphics driver refused the "${shader.name}" shader:\n${log}`);
    }
    gl.useProgram(handle);
    const uniforms: Uniform[] = [];
    let unit = 0;
    const count = (gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS) as number | null) ?? 0;
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(handle, i);
      const at = info && gl.getUniformLocation(handle, info.name);
      if (!info || !at) continue;
      const sampler = info.type === gl.SAMPLER_2D || info.type === gl.SAMPLER_3D;
      if (sampler) gl.uniform1i(at, unit);
      uniforms.push({ name: info.name.replace('[0]', ''), at, type: info.type, size: info.size, unit: sampler ? unit++ : 0 });
    }
    const program = { handle, uniforms };
    this.programs.set(shader.source, program);
    return program;
  }
}
