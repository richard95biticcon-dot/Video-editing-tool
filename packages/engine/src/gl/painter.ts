/**
 * Puts the layers of a sequence onto a stage, bottom to top. For every clip: picture, crop, key, grade, effects, corners
 * and stroke, mask, shadow, place, opacity, blend. A clip that needs none of the extras costs a single draw.
 */
import {
  cardPictures, chainMaps, evaluateScene, exactFps, flatSize, fromSquare, heardLevels, inverted, isSurface, look as builtInLook, nestedFrame, pictureInBox, quadOf, refScale, resolveGrade, sideLines,
  type Asset, type Box, type Inside, type Layer, type Project, type SceneItem, type Sequence, type Size,
} from '@cutroom/core';
import type { PictureSource, RenderOptions, RenderReport } from '../contract';
import type { Hear } from '../raster/cards';
import { blendOver, needsBelow, replaceBelow } from './blend';
import { blur, blurSmall, halvings, SMOOTH_GLSL } from './blur';
import { Captions } from './captions';
import { parseColor, premultiplied, type Rgba } from './color';
import { stepsOf, type Fx, type Step } from './effects';
import { Grades, isNeutral } from './grade';
import type { Gpu, Layer2D, Rect, Shader, Target, Texture } from './gpu';
import { keyUniforms } from './key';
import { drawLayer, NO_FRAME, PLAIN, type Frame, type Look, type Subject } from './layer';
import { drawWithShadow, outlined } from './silhouette';
import { canvasSeenFrom, grow, inSteps, join, onCanvas, overlap, visibleFrame, visibleSides, type Sides } from './space';
import { nestedSize, pictureBox, placePicture, Subjects, visibleBox, type Placed, type Surroundings } from './subjects';
import { Pictures, Rasters } from './textures';
import { transitionMix } from './transitions';

const MAX_DEPTH = 8;

/** One call to render(). */
export interface Job {
  project: Project;
  pictures: PictureSource;
  options: RenderOptions;
  report: RenderReport;
  /** Sequences being drawn right now, outermost first. */
  open: string[];
}

export interface Stage extends Surroundings {
  /** Swapped for a new one whenever a layer has to read what is underneath it. */
  target: Target;
}

const FILL: Shader = { name: 'fill', source: 'uniform vec4 uColor;\nvoid main() { outColor = dithered(uColor); }' };

const COPY: Shader = {
  name: 'copy',
  source: `
uniform sampler2D uTex;
uniform float uOpacity;
void main() { outColor = dithered(texelFetch(uTex, ivec2(vAt), 0) * uOpacity); }`,
};

const BACKDROP: Shader = {
  name: 'backdrop',
  source: `
uniform sampler2D uTex;
uniform vec2 uSize;
uniform float uShrink, uLight;
${SMOOTH_GLSL}
void main() {
  vec4 c = smoothRead(uTex, vPos / uShrink, uSize);
  outColor = dithered(vec4(c.rgb * uLight, c.a));
}`,
};

/** Outside of a picture, what is at the nearest point of its border. */
const EDGES: Shader = {
  name: 'edges carried on',
  source: `
uniform sampler2D uTex;
uniform vec2 uSize, uMiddle, uTurn;
uniform vec4 uContent;
uniform float uShrink;
${SMOOTH_GLSL}
void main() {
  vec2 p = vPos - uMiddle;
  p = vec2(p.x * uTurn.x + p.y * uTurn.y, p.y * uTurn.x - p.x * uTurn.y) - uContent.xy;
  outColor = dithered(smoothRead(uTex, clamp(p, vec2(0.0), uContent.zw) / uShrink, uSize));
}`,
};

/** One picture through the shape or the light of another. */
const THROUGH: Shader = {
  name: 'seen through',
  source: `
uniform sampler2D uTex, uWindow;
uniform int uBy;
void main() {
  ivec2 p = ivec2(vPos);
  vec4 w = texelFetch(uWindow, p, 0);
  float light = dot(w.rgb, vec3(0.2126, 0.7152, 0.0722));
  float open = uBy == 0 ? w.a : uBy == 1 ? 1.0 - w.a : uBy == 2 ? light : 1.0 - light;
  outColor = dithered(texelFetch(uTex, p, 0) * clamp(open, 0.0, 1.0));
}`,
};
const THROUGH_BY: Record<Inside, number> = { shape: 0, around: 1, bright: 2, dark: 3 };

/** A flat picture on a surface that is seen at an angle. Four reads for each pixel, because the far end of it is shown smaller. */
const TILTED: Shader = {
  name: 'tilted',
  source: `
uniform sampler2D uTex;
uniform mat3 uFlat;
uniform vec3 uSide[4];
vec4 flatAt(vec2 p) { vec3 q = uFlat * vec3(p, 1.0); return textureLod(uTex, clamp(q.xy / q.z, 0.0, 1.0), 0.0); }
void main() {
  float cover = 1.0;
  for (int i = 0; i < 4; i++) cover *= clamp(dot(uSide[i], vec3(vPos, 1.0)) + 0.5, 0.0, 1.0);
  vec4 c = flatAt(vPos + vec2(0.125, 0.375)) + flatAt(vPos + vec2(-0.375, 0.125)) + flatAt(vPos + vec2(-0.125, -0.375)) + flatAt(vPos + vec2(0.375, -0.125));
  outColor = dithered(c * 0.25 * cover);
}`,
};

const NO_SIDES: Sides = [0, 0, 0, 0];
const ALL_SIDES: Sides = [1, 1, 1, 1];
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const isPicture = (layer: Layer): boolean => layer.clip.kind === 'video' || layer.clip.kind === 'image' || layer.clip.kind === 'sequence';
const layersOf = (item: SceneItem): Layer[] => (item.type === 'layer' ? [item.layer] : [item.from, item.to].filter((l) => l !== null));

/** Whether a frame has to be put together off screen, because some layer changes or mixes with what is under it. */
export const readsBelow = (seq: Sequence, frame: number): boolean => evaluateScene(seq, frame).items.flatMap(layersOf).some(({ clip }) => clip.kind === 'adjustment' || needsBelow(clip.blend));

export class Painter {
  private readonly pictures: Pictures;
  private readonly rasters: Rasters;
  private readonly grades: Grades;
  private readonly subjects: Subjects;
  private readonly captions: Captions;

  constructor(private readonly gpu: Gpu) {
    this.pictures = new Pictures(gpu);
    this.rasters = new Rasters(gpu);
    this.grades = new Grades(gpu);
    this.subjects = new Subjects(gpu, this.pictures, this.rasters);
    this.captions = new Captions(gpu, this.rasters);
  }

  endFrame(): void {
    this.pictures.endFrame();
    this.rasters.endFrame();
  }

  sequence(seq: Sequence, frame: number, stage: Stage, job: Job): void {
    for (const item of evaluateScene(seq, frame).items) this.item(item, seq, frame, stage, job);
  }

  private item(item: SceneItem, seq: Sequence, frame: number, stage: Stage, job: Job): void {
    if (item.type === 'layer') this.layer(item.layer, stage, job);
    else this.transition(item, seq, frame, stage, job);
  }

  private layer(layer: Layer, stage: Stage, job: Job): void {
    if (job.options.without?.has(layer.clip.id)) return;
    if (layer.clip.kind === 'adjustment') return this.adjust(layer, stage, job);
    if (layer.within) {
      const { within, ...alone } = layer;
      const own = this.sheet(stage);
      this.layer({ ...alone, clip: { ...layer.clip, blend: 'normal' } }, own, job);
      const seen = this.through(own.target, layer, within, stage, job);
      this.lay(seen.texture, stage, layer.clip.blend, 1);
      this.gpu.release(seen);
      return;
    }
    if (layer.clip.surface) return this.tilt(layer, stage, job);
    const placed = this.place(layer, stage, job);
    if (!placed) return;
    this.note(layer, visibleBox(placed), job);
    const { clip, motion } = placed.layer;
    const opacity = clamp01(clip.opacity * motion.opacity);
    if (!opacity) return;
    const mixes = needsBelow(clip.blend);
    const backed = clip.backdrop.type === 'color' || (clip.backdrop.type !== 'none' && isPicture(layer));
    if (!mixes && !(backed && opacity < 1)) {
      if (backed) this.backdrop(placed, stage, job);
      this.draw(placed, stage, opacity, job);
      return;
    }
    const group = this.sheet(stage);
    if (backed) this.backdrop(placed, group, job);
    this.draw(placed, group, 1, job);
    this.lay(group.target.texture!, stage, clip.blend, opacity);
    this.gpu.release(group.target);
  }

  /** Puts a clip together as if the surface it lies on were the whole frame, and tilts that into its place. */
  private tilt(layer: Layer, stage: Stage, job: Job): void {
    const { gpu } = this;
    const { surface, ...lying } = layer.clip;
    const { corners, aspect } = surface!;
    const quad = quadOf(corners, stage.canvas);
    const [xs, ys] = [quad.map((p) => p[0]), quad.map((p) => p[1])];
    const [left, top, right, bottom] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    this.note(layer, { cx: (left + right) / 2, cy: (top + bottom) / 2, width: right - left, height: bottom - top, rotation: 0 }, job);
    const seen = overlap({ x: Math.floor(left) - 1, y: Math.floor(top) - 1, width: Math.ceil(right - left) + 3, height: Math.ceil(bottom - top) + 3 }, { x: 0, y: 0, ...stage.canvas });
    if (!seen || !isSurface(quad)) return;
    // Large enough for its nearest end. Few sizes, because one that is followed is a little larger or smaller in every frame.
    const near = flatSize(quad);
    const wanted = 2 ** (Math.ceil(Math.log2(Math.max(64, near.height, near.width / aspect)) * 2) / 2);
    const height = Math.min(wanted, gpu.maxSize, gpu.maxSize / aspect, Math.max(stage.canvas.width, stage.canvas.height) * 2);
    const canvas = { width: Math.max(1, Math.round(height * aspect)), height: Math.max(1, Math.round(height)) };
    const flat: Stage = { ...this.sheet({ ...stage, canvas }), path: `${stage.path}/${lying.id}` };
    this.layer({ ...layer, clip: { ...lying, blend: 'normal' } }, flat, { ...job, report: { layers: [], missing: job.report.missing } });
    const [a, b, c, d, e, f, g, h, i] = inverted(fromSquare(quad));
    const uniforms = { uTex: flat.target.texture!, uFlat: [a, d, g, b, e, h, c, f, i], uSide: sideLines(quad) };
    if (needsBelow(lying.blend)) {
      const own = this.sheet(stage);
      gpu.draw(TILTED, own.target, uniforms, { rect: seen });
      this.lay(own.target.texture!, stage, lying.blend, 1);
      gpu.release(own.target);
    } else gpu.draw(TILTED, stage.target, uniforms, { rect: seen, blend: 'over' });
    gpu.release(flat.target);
  }

  /** Keeps of a picture the size of the canvas what is seen through another layer, and gives the picture itself back to the pool. */
  private through(picture: Layer2D, { clip, frame }: Layer, window: SceneItem, stage: Stage, job: Job): Layer2D {
    const seq = job.project.sequences[job.open.at(-1)!]!;
    const shape = this.sheet(stage);
    this.item(window, seq, clip.start + frame, shape, job);
    const out = this.gpu.pass(THROUGH, stage.canvas, { uTex: picture.texture, uWindow: shape.target.texture!, uBy: THROUGH_BY[clip.inside!] });
    this.gpu.release(picture);
    this.gpu.release(shape.target);
    return out;
  }

  /** Remembers where a clip of the outermost sequence was drawn, for handles and hit testing. */
  private note(layer: Layer, box: Box, job: Job): void {
    if (job.open.length === 1) job.report.layers.push({ clipId: layer.clip.id, trackId: layer.track.id, kind: layer.clip.kind, box });
  }

  /** An empty, see-through stage of the same size. */
  private sheet(stage: Stage): Stage & { target: Layer2D } {
    const target = this.gpu.acquire(stage.canvas.width, stage.canvas.height);
    this.gpu.clear(target);
    return { ...stage, target };
  }

  private swap(stage: Stage, next: Layer2D): void {
    this.gpu.release(stage.target);
    stage.target = next;
  }

  /** Lays a finished picture the size of the canvas over the stage. */
  private lay(picture: Texture, stage: Stage, blend: Layer['clip']['blend'], opacity: number): void {
    if (needsBelow(blend)) this.swap(stage, blendOver(this.gpu, stage.target.texture!, picture, blend, opacity));
    else this.gpu.draw(COPY, stage.target, { uTex: picture, uOpacity: opacity }, { blend: 'over' });
  }

  // -------------------------------------------------------------------------------------------------------------------
  // What a clip shows

  private place(layer: Layer, stage: Stage, job: Job): Placed | null {
    const { clip } = layer;
    const { canvas } = stage;
    switch (clip.kind) {
      case 'video':
      case 'image': {
        if (!clip.assetId) return clip.fill ? this.subjects.solid(layer, clip.fill, canvas) : null;
        const asset = job.project.assets[clip.assetId];
        if (!asset) return null;
        const placed = this.subjects.media(layer, asset, job.pictures, stage);
        if (placed !== undefined) return placed;
        job.report.missing.push({ clipId: clip.id, assetId: asset.id });
        if (asset.width && asset.height) this.note(layer, pictureBox(layer, asset, canvas, stage.pixelScale), job);
        return null;
      }
      case 'solid':
        return this.subjects.solid(layer, clip.fill, canvas);
      case 'text':
        return this.subjects.text(layer, canvas);
      case 'caption':
        return this.captions.place(layer, canvas, stage.fps, job.project);
      case 'shape':
        return this.subjects.shape(layer, canvas);
      case 'card':
        return this.card(layer, canvas, job);
      case 'sequence':
        return this.nested(layer, stage, job);
      default:
        return null;
    }
  }

  /** A graphic is drawn without what is not there yet, and drawn again when it arrives. */
  private card(layer: Layer, canvas: Size, job: Job): Placed | null {
    const { clip } = layer;
    const { project, pictures } = job;
    const seq = project.sequences[job.open.at(-1)!];
    if (!clip.card || !seq) return null;
    const lack = (asset: Asset) => job.report.missing.push({ clipId: clip.id, assetId: asset.id });
    const images = new Map(cardPictures(clip.card).flatMap((id) => {
      const asset = project.assets[id];
      const picture = asset && pictures.picture(asset, clip, 0);
      if (asset && !picture) lack(asset);
      return picture ? [[id, picture] as const] : [];
    }));
    const peaks = (asset: Asset) => {
      const found = pictures.peaks?.(asset) ?? null;
      if (!found && pictures.peaks) lack(asset);
      return found;
    };
    // The middle of the frame, which is also where the mixer thinks a frame's picture belongs to its sound.
    const now = clip.start + layer.frame + 0.5;
    const hear: Hear = (what, offsets, span) => heardLevels({ project, peaks }, seq, what, offsets.map((s) => now + s * exactFps(seq.fps)), span);
    return this.subjects.card(layer, images, hear, canvas);
  }

  private nested(layer: Layer, stage: Stage, job: Job): Placed | null {
    const seq = layer.clip.sequenceId ? job.project.sequences[layer.clip.sequenceId] : undefined;
    if (!seq || job.open.includes(seq.id) || job.open.length > MAX_DEPTH) return null;
    const canvas = nestedSize(layer, seq, stage, this.gpu.maxSize);
    const inner: Stage = { ...this.sheet({ ...stage, canvas }), pixelScale: canvas.width / seq.width, path: `${stage.path}/${layer.clip.id}` };
    this.sequence(seq, nestedFrame(layer, seq), inner, { ...job, open: [...job.open, seq.id] });
    return placePicture(layer, { ...inner.target.texture!, mips: false }, seq, stage.canvas, stage.pixelScale, 0, true);
  }

  // -------------------------------------------------------------------------------------------------------------------
  // How it looks

  private lookOf(layer: Layer, job: Job): Look {
    const { clip } = layer;
    const key = clip.key.enabled && isPicture(layer) ? keyUniforms(clip.key) : null;
    if (!clip.color.enabled || job.options.bypass?.has(clip.id)) return { key, grade: null };
    const grade = resolveGrade(clip.color);
    const only = !!job.options.kept?.has(clip.id) && !!clip.color.keep?.length;
    const table = grade.lut && grade.lutMix > 0 && !builtInLook(grade.lut) ? job.project.assets[grade.lut] : undefined;
    const lut = table ? job.pictures.lut(table) : null;
    if (table && !lut) job.report.missing.push({ clipId: clip.id, assetId: table.id });
    return { key, grade: lut || only || !isNeutral(grade) ? this.grades.uniforms(grade, lut, clip.color, only) : null };
  }

  /** Corners, stroke and mask of a clip. A cut-out has no box edge to draw a line on; its stroke follows its shape instead. */
  private frameOf(placed: Placed, frame: Rect, unit: number, cut: Sides): Frame {
    const { layer, subject } = placed;
    const { clip, motion } = layer;
    return {
      box: frame,
      radius: clip.radius * unit,
      strokeWidth: subject.cutout ? 0 : clip.stroke.width * unit,
      stroke: parseColor(clip.stroke.color),
      mask: clip.mask.shape === 'none' || (clip.mask.shape === 'path' && (clip.mask.path?.length ?? 0) < 3) ? null : clip.mask,
      wipe: motion.wipe,
      cut,
    };
  }

  private draw(placed: Placed, stage: Stage, opacity: number, job: Job): void {
    const { layer, box, unit } = placed;
    const { clip, motion } = layer;
    let { subject } = placed;
    let look = this.lookOf(layer, job);
    const view = canvasSeenFrom(box, stage.canvas);
    const sides = visibleSides(subject.content, view);
    const { frame, locked } = visibleFrame(subject.box, view, box.rotation);
    const line = locked ? refScale(stage.canvas) : unit;
    // Rounded or stroked, the picture has to reach its frame everywhere; otherwise soft effects may spread past its edges.
    const framed = !subject.cutout && (clip.radius > 0 || clip.stroke.width > 0);
    let edges = this.frameOf(placed, framed || clip.radius > 0 ? frame : subject.content, line, sides);
    const steps = job.options.bypass?.has(clip.id) ? [] : stepsOf(clip.effects);
    const softness = (motion.blur * unit) / 2;
    if (steps.length || softness > 0.2) {
      const reworked = this.rework(placed, { view, frame, line, sides, framed }, look, steps, softness, stage);
      if (!reworked) return;
      subject = reworked;
      look = PLAIN;
      if (!framed) edges = { ...edges, box: clip.radius > 0 ? frame : subject.content, cut: NO_SIDES };
    }
    const shadow = clip.shadow.enabled && parseColor(clip.shadow.color)[3] > 0 ? clip.shadow : null;
    const outline = subject.cutout && clip.stroke.width > 0 ? clip.stroke : null;
    if (!shadow && !outline) {
      drawLayer(this.gpu, stage.target, subject, edges, look, { rect: grow(subject.content, 1), box, opacity }, this.shrink);
      return;
    }
    // On a clip scaled up a lot they could need more room than the graphics card has. Half a canvas around is plenty.
    const most = Math.max(stage.canvas.width, stage.canvas.height) / 2;
    const lineWidth = outline ? Math.min(most, outline.width * unit) : 0;
    const reach = 2 + Math.min(most, lineWidth + (shadow ? (shadow.blur * 1.5 + Math.max(Math.abs(shadow.x), Math.abs(shadow.y))) * unit : 0));
    const seen = overlap(grow(onCanvas(box, framed ? frame : subject.content), reach), grow({ x: 0, y: 0, ...stage.canvas }, reach));
    if (!seen) return;
    const at = { x: Math.floor(seen.x), y: Math.floor(seen.y) };
    let sheet = this.gpu.acquire(Math.min(this.gpu.maxSize, inSteps(seen.width + 1)), Math.min(this.gpu.maxSize, inSteps(seen.height + 1)));
    this.gpu.clear(sheet);
    drawLayer(this.gpu, sheet, subject, edges, look, { rect: grow(subject.content, 1), box: { ...box, cx: box.cx - at.x, cy: box.cy - at.y } }, this.shrink);
    if (outline) {
      const lined = outlined(this.gpu, sheet.texture, lineWidth, parseColor(outline.color));
      this.gpu.release(sheet);
      sheet = lined;
    }
    if (shadow) drawWithShadow(this.gpu, stage.target, sheet.texture, { color: parseColor(shadow.color), blur: shadow.blur * unit, x: shadow.x * unit, y: shadow.y * unit }, at, opacity);
    else this.gpu.draw(COPY, stage.target, { uTex: sheet.texture, uOpacity: opacity }, { rect: { x: 0, y: 0, width: sheet.width, height: sheet.height }, place: [at.x, at.y, 1, 0], blend: 'over' });
    this.gpu.release(sheet);
  }

  private readonly shrink = (texture: Parameters<Pictures['shrink']>[0]): void => this.pictures.shrink(texture);

  /** Runs effects on the part of a clip that can be seen, and gives back the result as a picture in the same place. */
  private rework(
    { layer, subject, box, unit }: Placed,
    shape: { view: Rect; frame: Rect; line: number; sides: Sides; framed: boolean },
    look: Look,
    steps: Step[],
    softness: number,
    stage: Stage,
  ): Subject | null {
    const { gpu } = this;
    const { view, frame, line, sides, framed } = shape;
    const { content, cutout } = subject;
    const size = { width: frame.width / unit, height: frame.height / unit };
    const reach = softness * 3 + 2 + steps.reduce((sum, { program, values }) => sum + (program.reach?.(values, size) ?? 0) * unit, 0);
    let area: Rect | null;
    if (framed) area = overlap(view, frame);
    else {
      // Past the border of the canvas only things that bleed in from outside matter. A picture that runs on there is
      // mirrored instead, which costs nothing.
      const [left, top, right, bottom] = sides.map((seen) => (seen || cutout ? reach : 0)) as [number, number, number, number];
      const near = { x: view.x - left, y: view.y - top, width: view.width + left + right, height: view.height + top + bottom };
      area = overlap(near, grow(content, reach));
    }
    if (steps.some((s) => s.program.whole)) area = area ? join(area, frame) : frame;
    if (!area) return null;
    const upright = box.rotation === 0;
    const [x, y] = upright ? [Math.floor(box.cx + area.x + 1e-3) - box.cx, Math.floor(box.cy + area.y + 1e-3) - box.cy] : [area.x, area.y];
    const [w, h] = [Math.max(1, Math.ceil(area.x + area.width - x - 1e-3)), Math.max(1, Math.ceil(area.y + area.height - y - 1e-3))];
    const { canvas } = stage;
    const pixel = Math.max(1, Math.sqrt((w * h) / Math.max(2 ** 20, canvas.width * canvas.height * 2.6)), w / gpu.maxSize, h / gpu.maxSize);
    const exact = pixel === 1 && w === canvas.width && h === canvas.height;
    const [columns, rows] = exact ? [w, h] : [Math.min(gpu.maxSize, inSteps(w / pixel)), Math.min(gpu.maxSize, inSteps(h / pixel))];
    const rect = { x, y, width: columns * pixel, height: rows * pixel };

    let current = gpu.acquire(columns, rows);
    drawLayer(gpu, current, subject, { ...NO_FRAME, box: content, cut: framed ? NO_SIDES : sides }, look, { rect, pixel, blend: 'replace' }, this.shrink);
    const fx: Fx = {
      gpu, grades: this.grades,
      frame: { x: (frame.x - x) / pixel, y: (frame.y - y) / pixel, width: frame.width / pixel, height: frame.height / pixel },
      picture: chainMaps(pictureInBox(layer.clip, layer.sourceTime), { x: [box.width / pixel, 0, (-box.width / 2 - x) / pixel], y: [0, box.height / pixel, (-box.height / 2 - y) / pixel] }),
      ends: cutout ? ALL_SIDES : framed ? NO_SIDES : sides,
      px: unit / pixel, framePx: line / pixel, time: layer.time, clock: (layer.clip.start + layer.frame) / stage.fps, tick: layer.frame + (layer.clip.front?.into ?? 0), fps: stage.fps,
    };
    const become = (next: Layer2D) => {
      gpu.release(current);
      current = next;
    };
    for (const { program, values } of steps) become(program.run(fx, current.texture, values));
    if (softness > 0.2) become(blur(gpu, current.texture, softness / pixel));
    return { texture: { ...current.texture, mips: false }, u: [1 / rect.width, 0, -x / rect.width], v: [0, 1 / rect.height, -y / rect.height], content: rect, box: subject.box, cutout };
  }

  /** Fills the canvas behind a clip that does not cover it. */
  private backdrop({ layer, subject, box }: Placed, stage: Stage, job: Job): void {
    const { backdrop } = layer.clip;
    const { gpu } = this;
    const { canvas } = stage;
    if (backdrop.type === 'color') return gpu.draw(FILL, stage.target, { uColor: premultiplied(parseColor(backdrop.color)) }, { blend: 'over' });
    const { content } = subject;
    const spread = Math.max(0.3, (backdrop.blur * refScale(canvas)) / 2);
    if (backdrop.type === 'edges') {
      const shrink = 2 ** halvings(spread, content.width, content.height);
      const soft = this.softCopy(layer, subject, { x: content.x, y: content.y, width: Math.ceil(content.width / shrink) * shrink, height: Math.ceil(content.height / shrink) * shrink }, { shrink, spread }, job);
      const angle = (box.rotation * Math.PI) / 180;
      gpu.draw(EDGES, stage.target, { uTex: soft.texture, uSize: [soft.width, soft.height], uMiddle: [box.cx, box.cy], uTurn: [Math.cos(angle), Math.sin(angle)], uContent: [content.x, content.y, content.width, content.height], uShrink: shrink }, { blend: 'over' });
      return gpu.release(soft);
    }
    const shrink = 2 ** halvings(spread, canvas.width, canvas.height);
    const zoom = Math.max(canvas.width / content.width, canvas.height / content.height);
    const larger: Subject = {
      ...subject,
      u: [subject.u[0] / zoom, subject.u[1] / zoom, subject.u[2]],
      v: [subject.v[0] / zoom, subject.v[1] / zoom, subject.v[2]],
      content: { x: content.x * zoom, y: content.y * zoom, width: content.width * zoom, height: content.height * zoom },
    };
    // The middle of the cropped picture goes to the middle of the canvas.
    const rect = {
      x: larger.content.x + (larger.content.width - canvas.width) / 2, y: larger.content.y + (larger.content.height - canvas.height) / 2,
      width: Math.ceil(canvas.width / shrink) * shrink, height: Math.ceil(canvas.height / shrink) * shrink,
    };
    const soft = this.softCopy(layer, larger, rect, { shrink, spread }, job);
    gpu.draw(BACKDROP, stage.target, { uTex: soft.texture, uSize: [soft.width, soft.height], uShrink: shrink, uLight: 1 - clamp01(backdrop.dim) }, { blend: 'over' });
    gpu.release(soft);
  }

  /** A part of a picture out of focus, in one pixel for every `shrink` of the canvas. */
  private softCopy(layer: Layer, subject: Subject, rect: Rect, { shrink, spread }: { shrink: number; spread: number }, job: Job): Layer2D {
    const { gpu } = this;
    const small = gpu.acquire(rect.width / shrink, rect.height / shrink);
    drawLayer(gpu, small, subject, { ...NO_FRAME, box: subject.content }, { ...this.lookOf(layer, job), key: null }, { rect, pixel: shrink, blend: 'replace' }, this.shrink);
    const soft = blurSmall(gpu, small.texture, Math.sqrt(Math.max(0.1, (spread / shrink) ** 2 - 0.4)), 0);
    gpu.release(small);
    return soft;
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Layers that work on what is under them

  /** Grades and reworks everything beneath the clip, where its box and mask are. */
  private adjust(layer: Layer, stage: Stage, job: Job): void {
    const { gpu } = this;
    const { clip, motion } = layer;
    const { canvas } = stage;
    const area = this.subjects.solid(layer, '#ffffff', canvas);
    if (!area) return;
    this.note(layer, visibleBox(area), job);
    const opacity = clamp01(clip.opacity * motion.opacity);
    const look: Look = { key: null, grade: this.lookOf(layer, job).grade };
    const steps = job.options.bypass?.has(clip.id) ? [] : stepsOf(clip.effects);
    const unit = refScale(canvas);
    const softness = (motion.blur * unit) / 2;
    if (!opacity || (!look.grade && !steps.length && softness <= 0.2)) return;

    const whole: Rect = { x: -canvas.width / 2, y: -canvas.height / 2, width: canvas.width, height: canvas.height };
    const under: Placed = {
      layer, unit,
      box: { cx: canvas.width / 2, cy: canvas.height / 2, width: canvas.width, height: canvas.height, rotation: 0 },
      subject: { texture: { ...stage.target.texture!, mips: false }, u: [1 / canvas.width, 0, 0.5], v: [0, 1 / canvas.height, 0.5], content: whole, box: whole, cutout: false },
    };
    const changed = this.rework(under, { view: whole, frame: whole, line: unit, sides: NO_SIDES, framed: false }, look, steps, softness, stage)!;

    let cover: Layer2D = this.sheet(stage).target;
    const view = canvasSeenFrom(area.box, canvas);
    const { frame, locked } = visibleFrame(area.subject.box, view, area.box.rotation);
    const shape = this.frameOf(area, clip.radius > 0 ? frame : area.subject.content, locked ? unit : area.unit, visibleSides(area.subject.content, view));
    drawLayer(gpu, cover, area.subject, { ...shape, strokeWidth: 0 }, PLAIN, { rect: grow(area.subject.content, 1), box: area.box }, this.shrink);
    if (layer.within) cover = this.through(cover, layer, layer.within, stage, job);
    this.swap(stage, replaceBelow(gpu, stage.target.texture!, changed.texture, cover.texture, clip.blend, opacity));
    gpu.release(cover);
  }

  private transition(item: SceneItem & { type: 'transition' }, seq: Sequence, frame: number, stage: Stage, job: Job): void {
    const { gpu } = this;
    const { from, to, transition, progress } = item;
    const { canvas } = stage;
    const sides = layersOf(item);
    const track = sides[0]?.track;
    if (!track) return;
    // An adjustment has nothing to show by itself: its side is the picture beneath with the adjustment applied.
    const adjusts = sides.some((l) => l.clip.kind === 'adjustment');
    const side = (layer: Layer | null): Layer2D | null => {
      if (!layer && !adjusts) return null;
      const own: Stage = this.sheet(stage);
      if (adjusts) gpu.draw(COPY, own.target, { uTex: stage.target.texture!, uOpacity: 1 });
      if (layer) this.layer(adjusts ? layer : { ...layer, clip: { ...layer.clip, blend: 'normal' } }, own, job);
      return own.target as Layer2D;
    };
    const [a, b] = [side(from), side(to)];
    const progressAt = (at: number, outside: number): number =>
      evaluateScene({ ...seq, tracks: [track] }, at).items.flatMap((i) => (i.type === 'transition' && i.transition === transition ? [i.progress] : []))[0] ?? outside;
    const mix = transitionMix(transition, {
      gpu, from: a?.texture ?? null, to: b?.texture ?? null, width: canvas.width, height: canvas.height, progress,
      speed: Math.abs(progressAt(frame + 1, 1) - progressAt(frame - 1, 0)) / 2, px: refScale(canvas), tick: (to ?? from)!.frame,
    });
    // One this version does not know plays as a cut.
    const result = mix ?? (progress < 0.5 ? a : b);
    if (result && adjusts) {
      const next = gpu.pass(COPY, canvas, { uTex: result.texture, uOpacity: 1 });
      this.swap(stage, next);
    } else if (result) this.lay(result.texture, stage, (progress < 0.5 ? (from ?? to) : (to ?? from))!.clip.blend, 1);
    for (const used of new Set([a, b, mix])) gpu.release(used);
  }
}
