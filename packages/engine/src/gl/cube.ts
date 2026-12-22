/** Reads .cube colour tables, the format every grading tool exports. */
import type { Lut } from '../contract';

const GRID = 65;
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

interface Table {
  size: number;
  cube: boolean;
  min: number[];
  max: number[];
  values: Float32Array;
}

function parse(text: string): Table {
  let size = 0;
  let cube = true;
  let min = [0, 0, 0];
  let max = [1, 1, 1];
  let values = new Float32Array(0);
  let count = 0;
  const triple = (words: string[], line: number, what: string): number[] => {
    const numbers = words.map(Number);
    if (numbers.length < 3 || !numbers.slice(0, 3).every(Number.isFinite)) throw new Error(`Line ${line} of this .cube file should hold three numbers (${what}) but reads "${words.join(' ').slice(0, 40)}". Export the look again and import the new file.`);
    return numbers.slice(0, 3);
  };
  text.split(/\r\n|\r|\n/).forEach((raw, i) => {
    const line = raw.replace(/#.*$/, '').replace(/^\uFEFF/, '').trim();
    if (!line || /^TITLE\b/i.test(line)) return;
    const words = line.split(/\s+/);
    const keyword = words[0]!.toUpperCase();
    if (keyword === 'LUT_3D_SIZE' || keyword === 'LUT_1D_SIZE') {
      if (size) throw new Error('This .cube file holds two tables, one after the other, which this editor cannot read. Export the look again as a plain 3D .cube file.');
      cube = keyword === 'LUT_3D_SIZE';
      size = Number(words[1]);
      const limit = cube ? 256 : 65536;
      if (!Number.isInteger(size) || size < 2 || size > limit) throw new Error(`This .cube file declares a size of "${words[1] ?? ''}". It has to be a whole number from 2 to ${limit}.`);
      values = new Float32Array((cube ? size ** 3 : size) * 3);
    } else if (keyword === 'DOMAIN_MIN') min = triple(words.slice(1), i + 1, 'the lowest input');
    else if (keyword === 'DOMAIN_MAX') max = triple(words.slice(1), i + 1, 'the highest input');
    else if (keyword === 'LUT_3D_INPUT_RANGE' || keyword === 'LUT_1D_INPUT_RANGE') {
      min = [Number(words[1]), Number(words[1]), Number(words[1])];
      max = [Number(words[2]), Number(words[2]), Number(words[2])];
    } else if (/^[-+.\d]/.test(line)) {
      if (!size) throw new Error('This .cube file has no LUT_3D_SIZE or LUT_1D_SIZE line before its colours, so it cannot be read. Export the look again as a .cube file.');
      if (count + 3 <= values.length) values.set(triple(words, i + 1, 'red, green, blue'), count);
      count += 3;
    }
  });
  if (!size) throw new Error('This does not look like a .cube file: it has no LUT_3D_SIZE or LUT_1D_SIZE line.');
  if (count !== values.length) throw new Error(`This .cube file should hold ${values.length / 3} colours but has ${count / 3}. It was probably cut short; export or download it again.`);
  if ([0, 1, 2].some((c) => !(max[c]! > min[c]!))) throw new Error('This .cube file has a DOMAIN_MAX that is not above its DOMAIN_MIN, so it cannot be used.');
  return { size, cube, min, max, values };
}

/** Always returns a cube over inputs 0..1: one-dimensional tables and other input ranges are resampled onto one. */
export function cubeLut(text: string): Lut {
  const { size, cube, min, max, values } = parse(text);
  if (cube && min.every((v) => v === 0) && max.every((v) => v === 1)) return { size, data: values.map(clamp01) };
  const n = cube ? size : GRID;
  const data = new Float32Array(n ** 3 * 3);
  // Where a grid line of the new cube falls in the old table, as an index and how far it is to the next one.
  const at = (i: number, c: number): [index: number, part: number] => {
    const p = clamp01((i / (n - 1) - min[c]!) / (max[c]! - min[c]!)) * (size - 1);
    const index = Math.min(size - 2, Math.floor(p));
    return [index, p - index];
  };
  const axes = [0, 1, 2].map((c) => Array.from({ length: n }, (_, i) => at(i, c)));
  for (let b = 0, o = 0; b < n; b++) {
    for (let g = 0; g < n; g++) {
      for (let r = 0; r < n; r++) {
        const [[ri, rf], [gi, gf], [bi, bf]] = [axes[0]![r]!, axes[1]![g]!, axes[2]![b]!];
        for (let c = 0; c < 3; c++, o++) {
          if (!cube) {
            const [i, f] = c === 0 ? [ri, rf] : c === 1 ? [gi, gf] : [bi, bf];
            data[o] = clamp01(values[i * 3 + c]! * (1 - f) + values[(i + 1) * 3 + c]! * f);
            continue;
          }
          let sum = 0;
          for (let corner = 0; corner < 8; corner++) {
            const [x, y, z] = [corner & 1, (corner >> 1) & 1, corner >> 2];
            const weight = (x ? rf : 1 - rf) * (y ? gf : 1 - gf) * (z ? bf : 1 - bf);
            if (weight) sum += weight * values[(((bi + z) * size + gi + y) * size + ri + x) * 3 + c]!;
          }
          data[o] = clamp01(sum);
        }
      }
    }
  }
  return { size: n, data };
}
