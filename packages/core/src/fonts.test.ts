import { afterEach, describe, expect, it } from 'vitest';
import { makeAsset, makeProject } from './defaults';
import { FONTS, fontsOf, nearestWeight, ownFonts, registerFonts } from './fonts';
import { runCommand } from './commands';
import type { FontFile, Project } from './types';

const files = (...fonts: FontFile[]): Project['assets'] => Object.fromEntries(fonts.map((font, i) => [`ast_${i}`, makeAsset({ id: `ast_${i}`, kind: 'font', name: `${font.family}.otf`, font })]));
const BRAND = files({ family: 'Brand Sans', weight: 700, italic: false }, { family: 'Brand Sans', weight: 400, italic: true }, { family: 'Range', weight: 350, maxWeight: 650, italic: false }, { family: 'Anton', weight: 700, italic: false });

afterEach(() => registerFonts(FONTS));

describe('fonts somebody adds', () => {
  it('are families made of their files', () => {
    expect(ownFonts(BRAND).map(({ family, weights, italic }) => [family, weights, italic])).toEqual([['Anton', [400, 700], false], ['Brand Sans', [400, 700], true], ['Range', [400, 500, 600], false]]);
    expect(fontsOf(BRAND).filter((f) => f.family === 'Anton')).toHaveLength(1);
    expect(fontsOf({})).toEqual(FONTS);
  });

  it('snap to a weight they have once they are registered', () => {
    expect(nearestWeight('Brand Sans', 900)).toBe(900);
    registerFonts(fontsOf(BRAND));
    expect(nearestWeight('Brand Sans', 900)).toBe(700);
    expect(nearestWeight('Montserrat', 600)).toBe(500);
  });
});

describe('a title in a font of the project', () => {
  const project = { ...makeProject('Film', 'edit'), assets: BRAND };
  const run = (on: Project, name: string, input: unknown) => runCommand(on, name, input, { actor: 'human' });
  const titled = run(project, 'add_text', { text: 'Hello', at: 0, style: { font: 'brand sans' } });
  const fontOf = (p: Project) => Object.values(p.sequences)[0]!.tracks.flatMap((t) => t.clips)[0]!.text!.style.font;

  it('takes the name in any capitals and refuses one that is not there', () => {
    expect(fontOf(titled.project)).toBe('Brand Sans');
    expect(() => run(project, 'add_text', { text: 'Hello', at: 0, style: { font: 'Helvetica Now' } })).toThrow(/no font "Helvetica Now"/);
    expect(run(project, 'set_brand', { headingFont: 'RANGE' }).project.brand.headingFont).toBe('Range');
  });

  it('keeps the font from being removed until its last file goes on purpose', () => {
    const without = run(titled.project, 'remove_assets', { assetIds: ['ast_0'] }).project;
    expect(fontOf(without)).toBe('Brand Sans');
    expect(() => run(without, 'remove_assets', { assetIds: ['ast_1'] })).toThrow(/Still used 1 time: Hello/);
    expect(fontOf(run(without, 'remove_assets', { assetIds: ['ast_1'], removeClips: true }).project)).toBe('Inter');
  });
});
