import { CAPTION_ANIMATIONS, CAPTION_PRESETS, EFFECTS, LOOKS, MOTIONS, TITLE_PRESETS, TRANSITIONS, captionPreset, defaultParams, defaultTransform, makeTrack, makeTransition, neutralGrade, type BlendMode, type Clip, type ClipKind } from '@cutroom/core';
import { createCompositor, loadFonts } from '../src/gl';
import { clip, contactSheet, draw, drawing, Library, photo, Pixels, scene, title } from './compositor-kit';
import { assert, shot, test } from './harness';

const library = new Library();
await document.fonts.load('700 20px "Inter Variable"');
library.add('day', photo(270, 480));
library.add('dusk', photo(480, 270, 1));
library.add('disc', drawing(200, 200, (ctx) => { ctx.fillStyle = '#ffffff'; ctx.arc(100, 100, 80, 0, Math.PI * 2); ctx.fill(); }), { hasAlpha: true });

const seedOf = (seed: number) => { let s = seed; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 2 ** 32; }; };
const BLENDS: BlendMode[] = ['normal', 'normal', 'normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion', 'add', 'subtract', 'hue', 'saturation', 'color', 'luminosity'];

test('fuzz', async () => {
  const canvas = new OffscreenCanvas(270, 480);
  const c = createCompositor(canvas);
  const gl = canvas.getContext('webgl2')!;
  const problems: string[] = [];
  const started = performance.now();
  let count = 0;
  for (let seed = 1; performance.now() - started < 45000 && seed < 2500; seed++) {
    count++;
    const r = seedOf(seed);
    const pick = <T>(list: readonly T[]): T => list[Math.floor(r() * list.length)]!;
    const maybe = (p: number) => r() < p;
    const wide = (values: number[]) => (maybe(0.3) ? pick(values) : r());
    const kinds: ClipKind[] = ['image', 'image', 'video', 'solid', 'text', 'text', 'caption', 'shape', 'adjustment', 'sequence'];
    const make = (depth = 0): Clip => {
      const kind = pick(kinds);
      const effects = Array.from({ length: maybe(0.5) ? Math.floor(r() * 4) : 0 }, (_, i) => { const e = pick(EFFECTS); const params = { ...defaultParams(e.id) }; for (const p of e.params) if (p.type === 'number') params[p.key] = p.min! + (p.max! - p.min!) * wide([0, 1, 0.001]); return { id: `e${i}`, type: e.id, enabled: maybe(0.9), params }; });
      const box = { mode: pick(['none', 'line', 'block'] as const), color: '#ffffffcc', padX: r() * 60, padY: r() * 40, radius: pick([0, 14, 999]) };
      return clip(kind, {
        duration: 60,
        assetId: kind === 'image' || kind === 'video' ? pick(['day', 'dusk', 'disc']) : undefined,
        sequenceId: kind === 'sequence' ? pick(['inner', 'seq', 'none']) : undefined,
        fill: pick(['#ff0000', '#00ff0080', '#000', 'nonsense']),
        fit: pick(['cover', 'contain', 'stretch', 'none'] as const),
        transform: { ...defaultTransform(), x: (wide([0, 3, -3]) - 0.5) * 1.4, y: (wide([0, 3, -3]) - 0.5) * 1.4, scale: wide([0, 0.0001, 40, 1, 1, 1]) * 2, scaleX: wide([0, 1, 1, 1]) * 1.5, scaleY: wide([0, 1, 1, 1]) * 1.5, rotation: (wide([0, 0, 0, 10]) - 0.5) * 720 * (maybe(0.5) ? 1 : 0), anchorX: wide([0, 1, 0.5]), anchorY: wide([0, 1, 0.5]), flipX: maybe(0.2), flipY: maybe(0.2) },
        crop: maybe(0.3) ? { left: wide([0, 0.5, 1]), top: r() * 0.5, right: wide([0, 0.5, 1]) * 0.6, bottom: r() * 0.5 } : { left: 0, top: 0, right: 0, bottom: 0 },
        opacity: wide([0, 1, 1, 1]),
        blend: pick(BLENDS),
        radius: maybe(0.3) ? pick([10, 60, 5000]) : 0,
        stroke: { color: pick(['#ffffff', '#ff000080']), width: maybe(0.3) ? pick([1, 14, 400]) : 0 },
        shadow: { enabled: maybe(0.3), color: '#000000aa', blur: pick([0, 20, 200]), x: r() * 100 - 50, y: r() * 400 - 200 },
        mask: { shape: pick(['none', 'none', 'none', 'rect', 'ellipse', 'linear'] as const), x: r(), y: r(), width: wide([0, 1, 4]), height: wide([0, 1, 4]), rotation: r() * 360, feather: wide([0, 1]), radius: r(), invert: maybe(0.3) },
        key: { enabled: maybe(0.1), color: pick(['#00ff00', '#ffffff', '#000000', '#0000ff']), similarity: wide([0, 1]), smoothness: wide([0, 1]), spill: wide([0, 1]) },
        backdrop: { type: pick(['none', 'none', 'color', 'blur'] as const), color: '#336699', blur: wide([0, 1]) * 200, dim: wide([0, 1]) },
        color: { ...neutralGrade(), ...(maybe(0.3) ? { exposure: r() * 6 - 3, contrast: r() * 2 - 1, saturation: r() * 2 - 1, hue: r() * 360 - 180, whites: r() * 2 - 1, blacks: r() * 2 - 1, lift: { r: r() - 0.5, g: 0, b: 1, y: -1 }, lut: pick([null, pick(LOOKS).id, 'gone']), lutMix: r(), bands: [{ id: 'b', hue: r() * 360, range: wide([0, 1]) * 180, hueShift: r() * 360 - 180, saturation: r() * 2 - 1, luminance: r() * 2 - 1 }], curves: { master: [[0, 0], [0.5, r()], [1, 1]], r: [], g: [[0.5, 0.5]], b: [[0, 1], [1, 0]] } } : {}) },
        effects,
        motionIn: maybe(0.4) ? { id: pick(MOTIONS).id, duration: pick([0, 10, 100]), strength: wide([0, 1]) * 2 } : undefined,
        motionLoop: maybe(0.3) ? { id: pick(MOTIONS).id, duration: pick([1, 20]), strength: 1 } : undefined,
        transitionIn: maybe(0.3) ? makeTransition(pick(TRANSITIONS).id, pick([1, 12, 40])) : undefined,
        ...(kind === 'text' ? { text: { text: pick(['', ' ', '*', '\n\n', 'Hello *world*', 'a\nb\nc', 'Supercalifragilisticexpialidocious', '😍', 'سلام', 'x'.repeat(300)]), width: wide([0, 0.01, 2]), style: { ...pick(TITLE_PRESETS).style, font: pick(['Inter', 'No Such Font']), weight: 700, italic: maybe(0.2), size: pick([0, 1, 40, 84, 900]), lineHeight: pick([0, 1, 3]), tracking: pick([-200, 0, 900]), align: pick(['left', 'center', 'right'] as const), uppercase: maybe(0.3), fill: '#ffffff', fillTo: maybe(0.2) ? '#ff00ff' : undefined, stroke: { color: '#000000', width: pick([0, 10, 200]) }, shadow: { enabled: maybe(0.5), color: '#000000', blur: pick([0, 30, 300]), x: 0, y: 10 }, box, accent: '#d7f64a' } } } : {}),
        ...(kind === 'shape' ? { shape: { shape: pick(['rect', 'ellipse', 'triangle', 'line', 'arrow', 'star', 'progress'] as const), width: wide([0, 3]), height: wide([0, 3]), fill: '#d7f64a', fillTo: maybe(0.3) ? '#ff00ff' : undefined, stroke: { color: '#ffffff', width: pick([0, 8, 500]) }, radius: pick([0, 20, 5000]) } } : {}),
        ...(kind === 'caption' ? { caption: { words: Array.from({ length: Math.floor(r() * 9) }, (_, i) => ({ text: pick(['one', 'two', '', '  ', 'incomprehensibilities', '😍', '...', '朝']), start: i * r() * 0.4, end: i * 0.4 + r(), emphasis: maybe(0.2) })), style: { ...pick(CAPTION_PRESETS).style, animation: pick(CAPTION_ANIMATIONS).id, size: pick([1, 70, 400]), width: wide([0, 0.8]), maxLines: pick([0, 1, 2]), box } } } : {}),
      });
    };
    const list = Array.from({ length: 1 + Math.floor(r() * 3) }, () => (maybe(0.4) ? [make(), { ...make(), start: 60 }] : [make()]));
    const s = scene(list, library.assets, { width: 270, height: 480 });
    s.project.sequences.inner = { ...scene([make(1)], library.assets, { width: 270, height: 480 }).seq, id: 'inner' };
    const frame = Math.floor(r() * 90);
    try {
      c.render(s.project, s.seq.id, frame, library, { transparent: maybe(0.2) });
      const e = gl.getError();
      if (e) problems.push(`seed ${seed} frame ${frame}: GL error ${e} ${s.seq.tracks.flatMap((t) => t.clips.map((k) => k.kind + ' ' + k.effects.map((f) => f.type))).join(' | ')}`);
      if (gl.isContextLost()) { problems.push(`seed ${seed}: context lost`); break; }
    } catch (error) {
      problems.push(`seed ${seed} frame ${frame}: ${(error as Error).stack!.split('\n').slice(0, 6).join(' < ')}`);
    }
    if (seed % 40 === 0) await c.readRgba();
  }
  console.log(`::  ${count} scenes, ${problems.length} problems\n${problems.slice(0, 12).join('\n')}`);
  assert(!problems.length, 'see above');
});

test('eight bits', async () => {
  const proto = WebGL2RenderingContext.prototype;
  const original = proto.getExtension;
  const s = scene([clip('image', { assetId: 'day', fit: 'cover', effects: [{ id: 'g', type: 'glow', enabled: true, params: defaultParams('glow') }, { id: 'v', type: 'vignette', enabled: true, params: defaultParams('vignette') }] }), title('Eight *bits*', { shadow: { enabled: true, color: '#000000', blur: 40, x: 0, y: 10 } })], library.assets, { width: 270, height: 480 });
  await loadFonts(s.project, s.seq.id);
  const fine = await draw(s, library, 270, 480);
  proto.getExtension = function (this: WebGL2RenderingContext, name: string) { return name.startsWith('EXT_color_buffer') ? null : original.call(this, name); } as typeof original;
  const c = createCompositor(new OffscreenCanvas(270, 480));
  proto.getExtension = original;
  c.render(s.project, s.seq.id, 0, library);
  const coarse = new Pixels(await c.readRgba(), 270, 480);
  console.log(`::  8-bit: mean ${coarse.difference(fine).toFixed(3)}, largest ${coarse.largest(fine)}`);
  const grey = scene([clip('solid', { fill: '#303238', effects: [{ id: 'v', type: 'vignette', enabled: true, params: { ...defaultParams('vignette'), amount: 0.6 } }] })], {}, { width: 1080, height: 1920 });
  const stretch = (p: Pixels) => { const d = Uint8Array.from(p.data); for (let i = 0; i < d.length; i++) if (i % 4 !== 3) d[i] = Math.min(255, d[i]! * 5); return new Pixels(d, p.width, p.height).canvas(); };
  const smooth = await draw(grey, library, 540, 960);
  const c2 = (() => { proto.getExtension = function (this: WebGL2RenderingContext, name: string) { return name.startsWith('EXT_color_buffer') ? null : original.call(this, name); } as typeof original; const k = createCompositor(new OffscreenCanvas(540, 960)); proto.getExtension = original; return k; })();
  c2.render(grey.project, 'seq', 0, library);
  const rough = new Pixels(await c2.readRgba(), 540, 960);
  await shot('tmp.png', contactSheet([{ name: '16-bit, 5x contrast', image: stretch(smooth) }, { name: '8-bit, 5x contrast', image: stretch(rough) }], 2, 540));
});
