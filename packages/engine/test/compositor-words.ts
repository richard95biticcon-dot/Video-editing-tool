/** What captions show besides their words: who speaks, what nobody should read, and emoji. */
import { CAPTION_PRESETS, captionPreset, makeTrack, type CaptionStyle, type CaptionWord, type Person, type Project } from '@cutroom/core';
import { loadFonts } from '../src/gl';
import { clip, contactSheet, draw, Library, photo, scene, type Pixels } from './compositor-kit';
import { assert, near, shot, test } from './harness';

const library = new Library();
library.add('day', photo(1080, 1920));

const PEOPLE: Record<string, Person> = { per_a: { id: 'per_a', name: 'Maya', color: '#ffd23f' }, per_b: { id: 'per_b', name: 'Tom', color: '#5cc8ff' } };
const WORDS = ['I', 'saved', 'so', 'much', 'money'];
const said = (words: (string | Partial<CaptionWord>)[]): CaptionWord[] => words.map((w, i) => ({ text: '', start: i * 0.4, end: i * 0.4 + 0.4, ...(typeof w === 'string' ? { text: w } : w) }));

interface Options {
  frame?: number;
  speaker?: string;
  width?: number;
  height?: number;
  project?: Partial<Project>;
  over?: string;
}

async function caption(words: CaptionWord[], style: Partial<CaptionStyle>, { frame = 58, speaker, width = 540, height = 960, project = {}, over }: Options = {}): Promise<Pixels> {
  const captions = makeTrack('video', { role: 'captions', captionStyle: { ...captionPreset('clean'), ...style }, clips: [clip('caption', { duration: 90, caption: { words, style: {}, ...(speaker ? { speaker } : {}) } })] });
  const s = scene([...(over ? [clip('image', { assetId: over, fit: 'cover', duration: 90 })] : []), captions], library.assets);
  Object.assign(s.project, project);
  await loadFonts(s.project, s.seq.id);
  return draw(s, library, width, height, frame);
}

/** The rows and columns in which two pictures differ by more than rounding does at the edge of a letter. */
function changed(a: Pixels, b: Pixels): { top: number; bottom: number; left: number; right: number } | null {
  const box = { top: Infinity, bottom: -1, left: Infinity, right: -1 };
  for (let y = 0; y < a.height; y++) {
    for (let x = 0; x < a.width; x++) {
      const [p, q] = [a.at(x, y), b.at(x, y)];
      if (Math.max(...p.map((v, i) => Math.abs(v - q[i]!))) < 24) continue;
      Object.assign(box, { top: Math.min(box.top, y), bottom: Math.max(box.bottom, y), left: Math.min(box.left, x), right: Math.max(box.right, x) });
    }
  }
  return box.bottom < 0 ? null : box;
}

const withEmoji = (at: number, emoji = '💰'): CaptionWord[] => said(WORDS.map((text, i) => ({ text, ...(i === at ? { emoji } : {}) })));

test('words that are bleeped are written with stars, and written out again when the bleep is off', async () => {
  const words = said(['this', { text: 'shit,', bleep: true }, 'works']);
  const bleep = { on: true, sound: 'tone', mask: 'letters', words: [] } as const;
  const as = (text: string) => caption(said(['this', text, 'works']), {});
  const look = (project: Partial<Project>) => caption(words, {}, { project });
  near((await look({ bleep: { ...bleep, words: [] } })).largest(await as('sh*t,')), 0, 0, 'letters');
  near((await look({ bleep: { ...bleep, words: [], mask: 'stars' } })).largest(await as('****,')), 0, 0, 'stars');
  near((await look({ bleep: { ...bleep, words: [], on: false } })).largest(await as('shit,')), 0, 0, 'off');
});

/** How many pixels have this colour. */
function count({ data }: Pixels, [r, g, b]: readonly [number, number, number]): number {
  let n = 0;
  for (let i = 0; i < data.length; i += 4) if (Math.abs(data[i]! - r) + Math.abs(data[i + 1]! - g) + Math.abs(data[i + 2]! - b) < 24) n++;
  return n;
}

test('a word that is picked out keeps its colour while it is said, and is not lost when it stands alone', async () => {
  const [picked, spoken] = [[255, 0, 128], [0, 220, 255]] as const;
  const colours = { accent: '#ff0080', activeColor: '#00dcff', activeBox: '#101010' };
  for (const { id, style } of CAPTION_PRESETS) {
    const during = (emphasis: boolean) => caption(said([{ text: 'eighty', emphasis }]), { ...style, ...colours }, { frame: 8 });
    const [plain, number] = [await during(false), await during(true)];
    const boxed = style.animation === 'box';
    assert(count(number, boxed ? spoken : picked) > 120, `${id}: the picked-out word is not seen`);
    assert(count(number, boxed ? picked : spoken) < 40, `${id}: the picked-out word has two colours`);
    assert(count(plain, picked) < 40, `${id}: a word nobody picked out has the colour`);
  }
  const same = await caption(said([{ text: 'eighty', emphasis: true }]), { ...captionPreset('punch'), fill: '#ffffff', accent: '#ffffff', activeColor: '#00dcff' }, { frame: 8 });
  assert(count(same, spoken) > 120, 'a word in the colour of the others still lights up');
});

test('captions take the colour of whoever speaks, in every style, and only when asked to', async () => {
  for (const preset of CAPTION_PRESETS) {
    const style = captionPreset(preset.id);
    const by = (speaker: string, speakerColors: boolean) => caption(said(WORDS), { ...style, speakerColors }, { speaker, project: { people: PEOPLE } });
    const [maya, tom, plain] = [await by('per_a', true), await by('per_b', true), await by('per_a', false)];
    assert(count(maya, [255, 210, 63]) > 120, `${preset.id}: nothing in Maya's colour`);
    assert(count(tom, [92, 200, 255]) > 120, `${preset.id}: nothing in Tom's colour`);
    assert(count(plain, [92, 200, 255]) < 40, `${preset.id}: a speaker's colour without being asked`);
  }
});

test('an emoji comes with its word and sits above the words, which stay where they are', async () => {
  for (const { id } of CAPTION_PRESETS) {
    const style = captionPreset(id);
    const [plain, late] = [await caption(said(WORDS), style), await caption(withEmoji(2), style)];
    const area = changed(plain, late);
    assert(area, `${id}: no emoji`);
    const side = Math.max(96, style.size * 1.5) / 2;
    near(area.bottom - area.top + 1, side, side * 0.16, `${id}: height`);
    near((area.left + area.right) / 2, 270, 3, `${id}: middle`);
    const words = changed(plain, await caption(said(['']), style))!;
    if (style.animation !== 'single') assert(area.bottom < words.top + 4, `${id}: the emoji (to ${area.bottom}) runs into the words (from ${words.top})`);
    if (style.animation !== 'none') near((await caption(withEmoji(2), style, { frame: 20 })).largest(await caption(said(WORDS), style, { frame: 20 })), 0, 0, `${id}: before the word`);
  }
});

test('words light up as they are said, and can be read before that', async () => {
  const style = captionPreset('calm');
  const at = (frame: number) => caption(said(WORDS), style, { frame });
  const nothing = await caption(said(['']), style);
  const [early, late] = [changed(await at(8), nothing)!, changed(await at(58), nothing)!];
  for (const side of ['top', 'bottom', 'left', 'right'] as const) near(early[side], late[side], 2, side);
  const lit: number[] = [];
  for (const frame of [8, 20, 32, 44, 56]) lit.push(count(await at(frame), [255, 255, 255]));
  assert(lit.every((n, i) => i === 0 || n > lit[i - 1]! + 40), `white pixels word by word: ${lit.join(', ')}`);
  // Before anybody speaks the first word is lit already, because the first frame of a video is its picture in every list.
  const silent = said(WORDS).map((w) => ({ ...w, start: w.start + 1, end: w.end + 1 }));
  near(count(await caption(silent, style, { frame: 2 }), [255, 255, 255]), lit[0]!, 4, 'the first word');
});

test('at the top of the frame the emoji goes below the words', async () => {
  const style = { ...captionPreset('punch'), y: -0.44 };
  const area = changed(await caption(said(WORDS), style), await caption(withEmoji(2), style))!;
  const words = changed(await caption(said(WORDS), style), await caption(said(['']), style))!;
  assert(area.top > words.bottom - 4, `the emoji begins at ${area.top}, the words end at ${words.bottom}`);
  assert(area.bottom < 959, 'the emoji is cut off');
});

test('the emoji keeps still while the words change and pop', async () => {
  const single = CAPTION_PRESETS.find((p) => captionPreset(p.id).animation === 'single')!;
  const words = withEmoji(0);
  const areaAt = async (frame: number) => changed(await caption(said(WORDS), captionPreset(single.id), { frame }), await caption(words, captionPreset(single.id), { frame }))!;
  // Long after the first word, and in the very frames in which the second one pops up.
  const resting = await areaAt(11);
  for (const frame of [12, 13, 15]) {
    const popping = await areaAt(frame);
    for (const side of ['top', 'left', 'right'] as const) near(popping[side], resting[side], 1, `${side} in frame ${frame}`);
  }
});

test('all sizes show the same', async () => {
  const [small, large] = [await caption(withEmoji(2), captionPreset('punch')), await caption(withEmoji(2), captionPreset('punch'), { width: 1080, height: 1920 })];
  assert(large.shrink(2).difference(small) < 0.6, `${large.shrink(2).difference(small)} apart`);
});

test('pictures to look at', async () => {
  const cells = [];
  for (const { id } of CAPTION_PRESETS) {
    const style = { ...captionPreset(id), speakerColors: true };
    cells.push({ name: `${id}, Maya, emoji`, image: (await caption(withEmoji(4), style, { speaker: 'per_a', project: { people: PEOPLE }, over: 'day' })).canvas() });
    cells.push({ name: `${id}, Tom, sh*t`, image: (await caption(said(['such', { text: 'shit', bleep: true }, 'happens', { text: 'every', emoji: '🔥' }, 'day']), style, { speaker: 'per_b', project: { people: PEOPLE, bleep: { on: true, sound: 'tone', mask: 'letters', words: [] } }, over: 'day' })).canvas() });
  }
  await shot('e-captions.png', contactSheet(cells, 8, 230));
});
