/** Captions that follow the voice. Words are painted once; this moves, colours and reveals them for the moment on screen. */
import { inSpeakerColor, layerBox, refScale, shownWords, STILL, type Layer, type Project, type Size } from '@cutroom/core';
import { boxPadding, pagesOf, paintWords, type Page, type Tile } from '../raster/captions';
import { paintEmoji } from '../raster/emoji';
import { captionStyleOf, fontVersion } from '../raster/fonts';
import type { Word } from '../raster/layout';
import { drawLabel, labelOf, limitScale, overhang, paintText, sheet, type BoxInPicture } from '../raster/text';
import { parseColor, premultiplied } from './color';
import type { Gpu, Layer2D, Rect, Shader, Texture, Uniforms } from './gpu';
import { drawWithShadow } from './silhouette';
import { inSteps } from './space';
import { paintScale, placePainted, type Placed } from './subjects';
import type { Rasters } from './textures';

const ROUND_GLSL = `
uniform vec4 uBox;
uniform float uRadius;
float inBox(vec2 p) {
  vec2 half_ = uBox.zw * 0.5, q = abs(p - uBox.xy - half_) - half_ + uRadius;
  return clamp(0.5 - (length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius), 0.0, 1.0);
}`;

const BOX: Shader = {
  name: 'caption box',
  source: `
uniform vec4 uColor;
${ROUND_GLSL}
void main() { outColor = uColor * inBox(vAt); }`,
};

/** One word, or a blend of its two versions. Blending them in one draw keeps the edges of the letters from getting heavier. */
const WORD: Shader = {
  name: 'caption word',
  source: `
uniform sampler2D uTex;
uniform vec4 uRect, uTile, uOther;
uniform float uMix, uOpacity;
uniform bool uInBox;
${ROUND_GLSL}
vec4 read(vec4 tile) {
  vec2 size = vec2(textureSize(uTex, 0));
  vec2 p = tile.xy + (vAt - uRect.xy) / uRect.zw * tile.zw;
  return textureLod(uTex, clamp(p, tile.xy + 0.5, tile.xy + tile.zw - 0.5) / size, 0.0);
}
void main() {
  float k = uInBox ? inBox(vPos) : uMix;
  vec4 c = read(uTile);
  if (k > 0.0) c = mix(c, read(uOther), k);
  outColor = c * uOpacity;
}`,
};

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const easeOut = (p: number): number => 1 - (1 - clamp01(p)) ** 3;
/** 0 to 1 with one quick, damped overshoot. */
const spring = (seconds: number): number => (seconds <= 0 ? 0 : 1 - Math.exp(-15 * seconds) * Math.cos(24 * seconds));

/** Seconds. */
const LIGHT_UP = 0.07;
const SLIDE = 0.14;
const APPEAR = 0.1;
const GLOW = 0.16;
/** How bright the letters of a word are before it is said. Its outline is there in full, so that people can read ahead on any picture. */
const TO_COME = 0.68;

/** An emoji and the air between it and the words, by the size of the letters. Next to small captions it still has to be seen on a phone. */
const EMOJI = 1.5;
const EMOJI_LEAST = 96;
const EMOJI_GAP = 0.16;

/** How much larger a word gets while it is spoken: less when that would push it into the words beside it. */
function popOf(page: Page, word: Word): number {
  const { from, to } = page.layout.lines[word.line]!;
  const room = to - from > 1 ? page.style.size * 0.24 : Infinity;
  return 1 + Math.min(0.13, Math.max(0.05, room / Math.max(1, word.width)));
}

/** What a caption looks like at one moment, before it has a place. */
interface Drawn {
  texture: Texture;
  info: BoxInPicture;
  /** How large and how visible all of it is right now, for words that pop up as a whole. */
  size: number;
  opacity: number;
}

/** An emoji next to the words, in reference pixels. */
interface Sign {
  emoji: string;
  side: number;
  /** From the middle of the words to its own middle, y down. */
  away: number;
  /** Seconds since it came. */
  age: number;
}

/** Everything needed to compose one page at one size. */
interface Scene {
  page: Page;
  /** Index of the word being spoken, -1 before the first. */
  spoken: number;
  /** Seconds since each caption word began. */
  since: (word: Word) => number;
  scale: number;
  /** Where the text block's top-left corner lies in the picture. */
  x: number;
  y: number;
  target: Layer2D;
}

export class Captions {
  constructor(
    private readonly gpu: Gpu,
    private readonly rasters: Rasters,
  ) {}

  place(layer: Layer, canvas: Size, fps: number, { people, bleep }: Pick<Project, 'people' | 'bleep'>): Placed | null {
    const { clip, track } = layer;
    const { caption } = clip;
    if (!caption?.words.length) return null;
    const words = shownWords(caption.words, bleep);
    const chosen = captionStyleOf(track, clip);
    const person = chosen.speakerColors && caption.speaker ? people?.[caption.speaker] : undefined;
    const style = person ? inSpeakerColor(chosen, person.color) : chosen;
    const ref = refScale(canvas);
    const wrap = Math.round((style.width * canvas.width) / ref);
    const key = JSON.stringify([words.map((w) => [w.text, w.start, w.emphasis]), style, wrap, fontVersion()]);
    const pages = this.rasters.memo(key, () => pagesOf(words, style, wrap));
    // Halfway through the frame, so a word that begins inside it already counts as spoken.
    const time = layer.time + 0.5 / fps;
    const index = pages.findLastIndex((p) => p.words[0]!.start <= time);
    const page = pages[Math.max(0, index)];
    if (!page) return null;
    const scale = paintScale(clip, ref);
    const pageKey = `${key}${scale} ${Math.max(0, index)}`;
    let drawn = style.animation === 'single' ? this.single(page, time, scale, pageKey) : this.phrase(page, time, scale, pageKey);
    if (!drawn) return null;
    // Handles and emoji stay put while the words change: they go by the space the largest page takes.
    const sizes = pages.map((p) => labelOf(p.layout, p.style).box);
    const [width, height] = [Math.max(...sizes.map((s) => s.width)), Math.max(...sizes.map((s) => s.height))];
    const largest = { width: width * ref, height: height * ref };
    const lowered = { ...clip, transform: { ...clip.transform, y: clip.transform.y + style.y } };
    const still = style.animation === 'none';
    const marked = words.findLast((w) => w.emoji && (still || w.start <= time));
    if (marked) {
      const side = Math.max(EMOJI_LEAST, style.size * EMOJI);
      const away = height / 2 + style.size * EMOJI_GAP + side / 2;
      const rest = layerBox({ clip: lowered, motion: STILL }, largest, canvas);
      // Captions at the top of the frame leave no room above them.
      const above = rest.cy > ((away + side / 2) * rest.height) / height;
      drawn = this.withEmoji(drawn, { emoji: marked.emoji!, side, away: above ? -away : away, age: still ? 1 : time - marked.start });
    }
    const { motion } = layer;
    const now = { ...layer, motion: { ...motion, scale: motion.scale * drawn.size, opacity: motion.opacity * drawn.opacity } };
    const placed = placePainted(now, { ...drawn.texture, mips: false }, drawn.info, canvas, style.y);
    return placed && { ...placed, handle: layerBox({ clip: lowered, motion }, largest, canvas) };
  }

  /** The words stay where they are; only their picture gets larger. The emoji keeps still while the words pop. */
  private withEmoji({ texture, info, size, opacity }: Drawn, { emoji, side, away, age }: Sign): Drawn {
    const { gpu } = this;
    const unit = info.scale / size;
    const painted = Math.ceil(side * info.scale);
    const { texture: art } = this.rasters.get(`emoji ${emoji} ${painted}`, () => paintEmoji(emoji, painted));
    const grown = side * unit * (0.5 + 0.5 * spring(age));
    const [x, y] = [info.left + (info.width * info.scale) / 2, info.top + (info.height * info.scale) / 2 + away * unit];
    // Room for the moment in which it is larger than it will be.
    const reach = side * unit * 0.6;
    const [left, top] = [Math.max(0, Math.ceil(reach - x)), Math.max(0, Math.ceil(reach - y))];
    const fit = (length: number) => Math.min(gpu.maxSize, inSteps(length));
    const target = gpu.acquire(fit(Math.max(texture.width + left, x + left + reach)), fit(Math.max(texture.height + top, y + top + reach)));
    gpu.clear(target);
    const put = (from: Texture, rect: Rect, uOpacity: number) => gpu.draw(WORD, target, { uTex: from, uTile: [0, 0, from.width, from.height], uOpacity }, { rect, blend: 'over' });
    put(texture, { x: left, y: top, width: texture.width, height: texture.height }, opacity);
    put(art, { x: x + left - grown / 2, y: y + top - grown / 2, width: grown, height: grown }, clamp01(age / 0.06));
    return { texture: target.texture, info: { ...info, left: info.left + left, top: info.top + top }, size, opacity: 1 };
  }

  private single(page: Page, time: number, scale: number, key: string): Drawn | null {
    const word = page.words[0]!;
    const age = time - word.start;
    if (age < 0) return null;
    const { style, layout } = page;
    const { texture, info } = this.rasters.get(key, () => paintText(layout, style, scale, { color: word.emphasis ? style.accent : style.activeColor }));
    return { texture, info, size: 0.82 + 0.18 * spring(age), opacity: clamp01(0.4 + age / 0.05) };
  }

  private phrase(page: Page, time: number, wanted: number, key: string): Drawn | null {
    const { style, layout, words } = page;
    if (style.animation === 'none') return { ...this.rasters.get(key, () => paintText(layout, style, wanted)), size: 1, opacity: 1 };
    const spoken = words.findLastIndex((w) => w.start <= time);
    if (style.animation === 'reveal' && spoken < 0) return null;
    const { box } = labelOf(layout, style);
    const margin = overhang(style) + style.size * 0.15;
    const scale = limitScale(wanted, box.width + margin * 2, box.height + margin * 2);
    const edge = Math.ceil(margin * scale);
    const target = this.gpu.acquire(inSteps(box.width * scale + edge * 2), inSteps(box.height * scale + edge * 2));
    this.gpu.clear(target);
    const scene: Scene = { page, spoken, since: (word) => time - words[word.token]!.start, scale, x: edge - box.x * scale, y: edge - box.y * scale, target };
    this.label(scene, key);
    this.words(scene, key);
    let picture = target;
    if (style.shadow.enabled) {
      const { color, blur, x, y } = style.shadow;
      picture = this.gpu.acquire(target.width, target.height);
      drawWithShadow(this.gpu, picture, target.texture, { color: parseColor(color), blur: blur * scale, x: x * scale, y: y * scale }, { x: 0, y: 0 }, 1, 'replace');
      this.gpu.release(target);
    }
    return { texture: picture.texture, info: { left: edge, top: edge, width: box.width, height: box.height, scale }, size: 1, opacity: 1 };
  }

  /** The label behind the words. When words appear one by one, a label that hugs its lines grows with them. */
  private label({ page, spoken, scale, x, y, target }: Scene, key: string): void {
    const { style, layout } = page;
    if (style.box.mode === 'none') return;
    const grows = style.animation === 'reveal' && style.box.mode === 'line';
    const shown = grows ? layout.words.filter((w) => w.token <= spoken).length : layout.words.length;
    const { texture } = this.rasters.get(`${key} label ${shown}`, () => {
      const ctx = sheet(target.width, target.height);
      const { lines } = labelOf(layout, style, (i) => ({ from: layout.lines[i]!.from, to: Math.min(shown, layout.lines[i]!.to) }));
      drawLabel(ctx, style, lines, scale, x, y);
      return { canvas: ctx.canvas, info: null };
    });
    this.gpu.draw(WORD, target, { uTex: texture, uTile: [0, 0, texture.width, texture.height], uOpacity: 1 }, { blend: 'over' });
  }

  private words(scene: Scene, key: string): void {
    const { page, spoken, since, scale, x, y, target } = scene;
    const { style, layout } = page;
    const { animation } = style;
    const pops = layout.words.map((w) => (animation === 'pop' ? popOf(page, w) : 1));
    const { texture, info: tiles } = this.rasters.get(`${key} words`, () => paintWords(page, scale, x, y, pops));

    /** Draws a tile scaled around the middle of its word. `painted` is the scale it was painted at. */
    const put = (word: Word, tile: Tile, uniforms: Uniforms, size = 1, painted = 1, rise = 0) => {
      const k = size / painted;
      const [middleX, middleY] = [x + (word.x + word.width / 2) * scale, y + layout.lines[word.line]!.middle * scale];
      const rect = { x: middleX + (tile.left - middleX) * k, y: middleY + (tile.top - middleY) * k + rise, width: tile.width * k, height: tile.height * k };
      this.gpu.draw(WORD, target, { uTex: texture, uTile: area(tile), uOpacity: 1, ...uniforms }, { rect, blend: 'over' });
    };
    const each = (draw: (word: Word, index: number) => void) => layout.words.forEach(draw);

    if (animation === 'reveal') {
      const appear = (word: Word): [Uniforms, number] => {
        const p = easeOut((since(word) + 0.02) / APPEAR);
        return [{ uOpacity: p }, Math.round((1 - p) * style.size * 0.16 * scale)];
      };
      each((word, i) => {
        const { outline } = tiles[i]!;
        const [look, rise] = appear(word);
        if (outline && word.token <= spoken) put(word, outline, look, 1, 1, rise);
      });
      each((word, i) => {
        const [look, rise] = appear(word);
        if (word.token <= spoken) put(word, tiles[i]!.fill, look, 1, 1, rise);
      });
      return;
    }

    if (animation === 'pop') {
      /** The spoken word grows with a spring; the one before it settles back. */
      const size = (word: Word, i: number) => {
        if (word.token === spoken) return 1 + (pops[i]! - 1) * spring(since(word) + 0.012);
        const next = layout.words.find((w) => w.token === word.token + 1);
        return word.token === spoken - 1 && next ? 1 + (pops[i]! - 1) * (1 - easeOut(since(next) / 0.09)) : 1;
      };
      each((word, i) => word.token !== spoken && tiles[i]!.outline && put(word, tiles[i]!.outline!, {}, size(word, i)));
      each((word, i) => word.token !== spoken && put(word, tiles[i]!.fill, {}, size(word, i)));
      each((word, i) => word.token === spoken && tiles[i]!.activeOutline && put(word, tiles[i]!.activeOutline!, {}, size(word, i), pops[i]!));
      each((word, i) => word.token === spoken && put(word, tiles[i]!.active, {}, size(word, i), pops[i]!));
      return;
    }

    const lit = (word: Word): number => (word.token === spoken ? clamp01((since(word) + 0.012) / LIGHT_UP) : 0);
    // The first word is lit from the start: the first frame of a video is its picture in every list, and nobody has said anything there yet.
    const bright = (word: Word): number => (animation === 'karaoke' && word.token > 0 ? TO_COME + (1 - TO_COME) * clamp01(since(word) / GLOW) : 1);
    const around = animation === 'box' ? this.spokenBox(scene) : null;
    // The box takes the place of the spoken word's outline.
    each((word, i) => tiles[i]!.outline && put(word, tiles[i]!.outline!, { uOpacity: around ? 1 - lit(word) : 1 }));
    if (around) this.gpu.draw(BOX, target, { uColor: around.color, uBox: area(around.rect), uRadius: around.radius }, { rect: { x: around.rect.x - 1, y: around.rect.y - 1, width: around.rect.width + 2, height: around.rect.height + 2 }, blend: 'over' });
    each((word, i) => {
      const { fill, active } = tiles[i]!;
      const look: Uniforms = around?.line === word.line ? { uInBox: true, uBox: area(around.rect), uRadius: around.radius } : { uMix: animation === 'highlight' ? lit(word) : 0 };
      put(word, fill, { uOther: area(active), uOpacity: bright(word), ...look });
    });
  }

  /** The box around the spoken word: it slides along a line and springs up at the start of a new one. */
  private spokenBox({ page, spoken, since, scale, x, y }: Scene): { rect: Rect; line: number; radius: number; color: number[] } | null {
    const { style, layout } = page;
    const at = (token: number): { rect: Rect; line: number; word: Word } | null => {
      const parts = layout.words.filter((w) => w.token === token);
      const [first, last] = [parts[0], parts[parts.length - 1]];
      if (!first || !last) return null;
      const pitch = style.size * style.lineHeight;
      // Tall enough for the tail of a g, and on several lines not so tall that it reaches the letters above and below.
      const half = Math.min(style.size * 0.58 + style.box.padY, layout.lines.length > 1 ? Math.max(style.size * 0.66, pitch / 2) : Infinity);
      const pad = boxPadding(style);
      const left = Math.min(first.x, last.x) - pad;
      const right = Math.max(first.x + first.width, last.x + last.width) + pad;
      const middle = layout.lines[first.line]!.middle;
      return { rect: { x: x + left * scale, y: y + (middle - half) * scale, width: (right - left) * scale, height: half * 2 * scale }, line: first.line, word: first };
    };
    const now = at(spoken);
    if (!now) return null;
    const before = at(spoken - 1);
    const age = since(now.word) + 0.012;
    let { rect } = now;
    let opacity = 1;
    if (before?.line === now.line) {
      const p = easeOut(age / SLIDE);
      const go = (key: keyof Rect) => before.rect[key] + (rect[key] - before.rect[key]) * p;
      rect = { x: go('x'), y: go('y'), width: go('width'), height: go('height') };
    } else {
      const grown = 0.7 + 0.3 * spring(age);
      const [w, h] = [rect.width * grown, rect.height * grown];
      rect = { x: rect.x + (rect.width - w) / 2, y: rect.y + (rect.height - h) / 2, width: w, height: h };
      opacity = clamp01(age / 0.05);
    }
    const [r, g, b, a] = parseColor(style.activeBox);
    return { rect, line: now.line, radius: Math.min(style.box.radius * scale, rect.width / 2, rect.height / 2), color: premultiplied([r, g, b, a * opacity]) };
  }
}

const area = (r: Rect): number[] => [r.x, r.y, r.width, r.height];
