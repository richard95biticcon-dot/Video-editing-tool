/** Textures made from decoded pictures and from Canvas2D drawings. Both keep what is still in use and recycle the rest. */
import type { Asset, Size } from '@cutroom/core';
import type { Picture } from '../contract';
import type { Gpu, Shader, Texture } from './gpu';

export interface PictureTexture extends Texture {
  /** Smaller copies exist, for drawing it much smaller without shimmer. */
  mips: boolean;
}

interface Entry {
  key: string;
  texture: PictureTexture;
  bytes: number;
  lastUsed: number;
}

/** Renders after which a picture nobody shows is dropped: long enough to cut back and forth without uploading again. */
const KEEP_FOR = 90;
const PICTURE_LIMIT = 768 * 2 ** 20;
const RASTER_LIMIT = 192 * 2 ** 20;

const PREMULTIPLY: Shader = {
  name: 'premultiply',
  source: `
uniform sampler2D uTex, uMatte;
uniform vec2 uSize;
uniform bool uMatted, uStraight;
void main() {
  vec4 c = texelFetch(uTex, ivec2(vPos), 0);
  if (uMatted) c.a = texture(uMatte, vPos / uSize).r;
  outColor = vec4(uStraight ? c.rgb * c.a : min(c.rgb, c.a), c.a);
}`,
};

/** Zero once the picture was closed, which is the only sign of it: WebGL would draw nothing and carry on. */
const sizeOf = (source: Picture['source']): Size => (source instanceof VideoFrame ? { width: source.displayWidth, height: source.displayHeight } : source);

/** Drops entries by age, then oldest first until the rest fits. Nothing used in this render is ever dropped. */
function evict<T extends { lastUsed: number; bytes: number }>(entries: Map<string, T>, tick: number, limit: number, keepFor: number, drop: (entry: T) => void): void {
  let total = 0;
  for (const entry of entries.values()) total += entry.bytes;
  for (const [key, entry] of [...entries].sort((a, b) => a[1].lastUsed - b[1].lastUsed)) {
    if (entry.lastUsed === tick || (total <= limit && tick - entry.lastUsed <= keepFor)) break;
    total -= entry.bytes;
    entries.delete(key);
    drop(entry);
  }
}

export class Pictures {
  private entries = new Map<string, Entry>();
  /** What each clip showed last. Its texture is the one to overwrite when the clip moves on to its next frame. */
  private shownBy = new Map<string, Entry>();
  private scratch: WebGLTexture[] = [];
  private tick = 0;

  constructor(private readonly gpu: Gpu) {}

  /** Null when the picture can no longer be read, for example because its frame was closed. */
  get(picture: Picture, asset: Asset, owner: string): PictureTexture | null {
    let entry = this.entries.get(picture.key);
    if (!entry) {
      if (!sizeOf(picture.source).width || (picture.matte && !sizeOf(picture.matte).width)) return null;
      const old = this.shownBy.get(owner);
      const reuse = old && old.lastUsed !== this.tick && this.entries.get(old.key) === old ? old : undefined;
      try {
        entry = this.upload(picture, asset, reuse);
      } catch {
        return null;
      }
      this.entries.set(entry.key, entry);
    }
    entry.lastUsed = this.tick;
    this.shownBy.set(owner, entry);
    return entry.texture;
  }

  shrink(texture: PictureTexture): void {
    if (texture.mips) return;
    const { gl } = this.gpu;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture.handle);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    texture.mips = true;
  }

  endFrame(): void {
    evict(this.entries, this.tick, PICTURE_LIMIT, KEEP_FOR, (e) => this.gpu.free(e.texture.handle));
    for (const [owner, entry] of this.shownBy) if (this.entries.get(entry.key) !== entry) this.shownBy.delete(owner);
    this.tick++;
  }

  private upload(picture: Picture, asset: Asset, reuse: Entry | undefined): Entry {
    const { gpu } = this;
    const { gl } = gpu;
    const { source, matte, premultiplied } = picture;
    const straight = !premultiplied && (asset.hasAlpha || Boolean(matte) || !(source instanceof VideoFrame));
    let texture: Texture;
    if (straight || matte) {
      // Filtering straight colour drags in whatever hides under the transparent pixels, so multiply before anything samples it.
      const color = this.load(source, (this.scratch[0] ??= gpu.create()), false);
      const alpha = matte && this.load(matte, (this.scratch[1] ??= gpu.create()), false);
      const { width, height } = color;
      if (reuse) gpu.free(reuse.texture.handle);
      texture = gpu.texture(width, height, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null);
      const target = gpu.attach(texture);
      gpu.draw(PREMULTIPLY, target, { uTex: color, uSize: [width, height], uMatted: Boolean(alpha), uStraight: straight, ...(alpha ? { uMatte: alpha } : {}) });
      gl.deleteFramebuffer(target.fbo);
    } else {
      texture = this.load(source, reuse?.texture.handle ?? gpu.create(), true);
    }
    if (reuse) this.entries.delete(reuse.key);
    return { key: picture.key, texture: { ...texture, mips: false }, bytes: texture.width * texture.height * 5.4, lastUsed: this.tick };
  }

  /** Canvases are converted to straight or premultiplied colour as asked; bitmaps and frames always arrive as they are. */
  private load(source: Picture['source'], handle: WebGLTexture, premultiplied: boolean): Texture {
    const { gl, maxSize } = this.gpu;
    let { width, height } = sizeOf(source);
    let pixels: TexImageSource = source;
    if (width > maxSize || height > maxSize) {
      const ratio = maxSize / Math.max(width, height);
      const smaller = new OffscreenCanvas((width = Math.floor(width * ratio)), (height = Math.floor(height * ratio)));
      smaller.getContext('2d')!.drawImage(source, 0, 0, width, height);
      pixels = smaller;
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, handle);
    this.gpu.sampling(gl.TEXTURE_2D);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiplied && pixels instanceof OffscreenCanvas);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    return { handle, width, height };
  }
}

export interface Raster<T> {
  texture: Texture;
  info: T;
}

/** Text, captions and shapes, painted once and kept under a key that describes everything that shaped them. */
export class Rasters {
  private entries = new Map<string, Raster<unknown> & { bytes: number; lastUsed: number }>();
  private notes = new Map<string, unknown>();
  private tick = 0;

  constructor(private readonly gpu: Gpu) {}

  get<T>(key: string, paint: () => { canvas: OffscreenCanvas; info: T }): Raster<T> {
    let entry = this.entries.get(key);
    if (!entry) {
      const { gl } = this.gpu;
      const { canvas, info } = paint();
      const handle = this.gpu.create();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, handle);
      this.gpu.sampling(gl.TEXTURE_2D);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      entry = { texture: { handle, width: canvas.width, height: canvas.height }, info, bytes: canvas.width * canvas.height * 4, lastUsed: this.tick };
      this.entries.set(key, entry);
    }
    entry.lastUsed = this.tick;
    return entry as Raster<T>;
  }

  /** A single colour as a texture. */
  color(key: string, make: () => Texture): Texture {
    let entry = this.entries.get(`color ${key}`);
    if (!entry) this.entries.set(`color ${key}`, (entry = { texture: make(), info: null, bytes: 4, lastUsed: this.tick }));
    entry.lastUsed = this.tick;
    return entry.texture;
  }

  /** Remembers a worked-out value, such as where the words of a title go, next to the pictures made from it. */
  memo<T>(key: string, make: () => T): T {
    if (this.notes.has(key)) return this.notes.get(key) as T;
    const value = make();
    this.notes.set(key, value);
    if (this.notes.size > 400) this.notes.delete(this.notes.keys().next().value!);
    return value;
  }

  endFrame(): void {
    evict(this.entries, this.tick, RASTER_LIMIT, 600, (e) => this.gpu.free(e.texture.handle));
    this.tick++;
  }
}
