/** Draws a title inside a worker and says how many bright pixels came out. */
import { makeClip, makeProject, makeSequence, makeTrack, DEFAULT_TEXT_STYLE } from '@cutroom/core';
import { createCompositor, loadFonts } from '../src/gl';

try {
  const clip = makeClip('text', { id: 'title', start: 0, duration: 10, text: { text: 'Worker', width: 0.9, style: { ...DEFAULT_TEXT_STYLE, font: 'Inter', size: 200 } } });
  const seq = makeSequence({ id: 'seq', width: 270, height: 480, tracks: [makeTrack('video', { clips: [clip] })] });
  const project = makeProject('worker', 'edit', { sequences: { seq } });
  await loadFonts(project, 'seq');
  const compositor = createCompositor(new OffscreenCanvas(270, 480));
  compositor.render(project, 'seq', 0, { picture: () => null, lut: () => null });
  const pixels = await compositor.readRgba();
  let lit = 0;
  for (let i = 0; i < pixels.length; i += 4) if (pixels[i]! > 200) lit++;
  postMessage({ lit });
} catch (error) {
  postMessage({ error: String((error as Error).stack ?? error) });
}
