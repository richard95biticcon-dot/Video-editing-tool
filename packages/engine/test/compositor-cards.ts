/** Ready-made graphics: how they look, that they are the same at every size, and that time inside them is only a matter of the frame. */
import { CARDS, TALLEST_CARD, cardSize, cardTemplate, givenBy, makeProject, peakToByte, runCommand, startValues, type CardValue, type Clip, type Peaks, type Project } from '@cutroom/core';
import type { PictureSource } from '../src/contract';
import { loadFonts } from '../src/gl';
import { layoutCard, paintPlan } from '../src/raster/cards';
import { clip, compositor, contactSheet, draw, drawing, Library, photo, scene, type Pixels, type Scene } from './compositor-kit';
import { assert, near, shot, test } from './harness';

const library = new Library();
await document.fonts.load('700 20px "Inter Variable"');
library.add('day', photo(1080, 1920));
library.add('wide', photo(1920, 1080));
library.add('face', photo(400, 400));

/** Someone who talks for a while, stops, and goes on. */
const talk: Peaks = { sampleRate: 48_000, bucket: 480, data: Uint8Array.from({ length: 1000 }, (_, i) => (i % 400 > 330 ? 4 : peakToByte(0.1 + 0.5 * Math.abs(Math.sin(i * 0.21) * Math.sin(i * 0.043))))) };
library.assets.voice = { ...library.assets.day!, id: 'voice', kind: 'audio', name: 'voice', hasAudio: true, duration: 10 };
const source: PictureSource = { picture: library.picture, lut: library.lut, peaks: () => talk };

const BRANDS: Record<string, Partial<Project['brand']>> = {
  none: {},
  warm: { colors: ['#2b1d16', '#fff4e6', '#d9480f'], headingFont: 'Poppins', bodyFont: 'Poppins', name: 'Morning Mug' },
};

interface Extra extends Partial<Clip> {
  brand?: string;
  width?: number;
}

function card(template: string, fields: Record<string, CardValue> = {}, { brand = 'none', width, ...more }: Extra = {}): Clip {
  const { brand: empty, ad } = makeProject('x', 'edit');
  const made = cardTemplate(template)!;
  return clip('card', {
    duration: 300, card: { template, fields: { ...startValues(made.fields, givenBy({ brand: { ...empty, ...BRANDS[brand] }, ad })), ...fields }, width: (width ?? made.width) / 1080 },
    ...(made.lifted ? { shadow: { enabled: true, color: '#00000055', blur: 44, x: 0, y: 16 } } : {}), ...more,
  });
}

const EXAMPLES: Record<string, Record<string, CardValue>> = {
  comment: { name: 'maya.k', text: 'Okay but does the lid really not leak in a bag?' },
  review: { stars: 4.5, text: 'I drop it into my backpack every morning. Eight months in and not one wet notebook.', name: 'Example Customer', about: 'Bought the 500 ml mug' },
  chat: { name: 'Sam', messages: 'Did the mug arrive?\n> Yes! Coffee from 7, still hot at noon\nNo way\n> Look at this steam' },
  notification: { app: 'Morning Mug', title: 'Your order is on its way', text: 'Arrives tomorrow before 12.' },
  search: { text: 'mug that does not leak', results: 'mug that does not leak in a bag\nmug that keeps coffee hot\nmug for a car' },
  countdown: { from: 5, label: 'Time left' },
  price: { label: 'This week', was: '€39', now: '€24', note: 'Until Sunday at midnight' },
  checklist: { title: 'What is in the box', items: 'The 500 ml mug\nTwo spare seals\nA brush that reaches the bottom' },
  poll: { question: 'Coffee before or after breakfast?', options: 'Before 62%\nAfter 31%\nInstead of 7%' },
  steps: { number: 2, of: 3, text: 'Press the lid until it clicks' },
  wave: {},
};

async function picture(s: Scene, width: number, height: number, frame: number): Promise<Pixels> {
  await loadFonts(s.project, s.seq.id);
  return draw(s, source, width, height, frame);
}

const behind = (assetId = 'day'): Clip => clip('image', { assetId, fit: 'cover', duration: 300 });
const heard = (): Clip => clip('audio', { assetId: 'voice', duration: 300 });
const on = (made: Clip, assetId = 'day'): Scene => scene([behind(assetId), heard(), made], library.assets);

for (const brand of Object.keys(BRANDS)) {
  test(`contact sheet: every graphic, brand ${brand}`, async () => {
    const cells = [];
    for (const { id } of CARDS) cells.push({ name: id, image: (await picture(on(card(id, EXAMPLES[id], { brand })), 1080, 1080, 200)).canvas() });
    await shot(`a-cards-${brand}.png`, contactSheet(cells, 4, 480));
  });
}

test('contact sheet: the blanks a new card starts with', async () => {
  const cells = [];
  for (const { id } of CARDS) cells.push({ name: id, image: (await picture(on(card(id)), 1080, 1080, 200)).canvas() });
  await shot('a-cards-blank.png', contactSheet(cells, 4, 480));
});

test('contact sheet: other shapes of the same graphics', async () => {
  const cells = [];
  const more: [string, Clip][] = [
    ['clock', card('countdown', { look: 'clock', from: 754, label: 'The offer ends in' })], ['clock with hours', card('countdown', { look: 'clock', from: 86_000, label: '' })],
    ['date', card('countdown', { look: 'date', label: 'Only until', until: 'Sunday at midnight' })], ['at zero', card('countdown', { from: 3 })],
    ['two answers', card('poll', { question: 'Would you use this?', options: 'Yes\nNo' })], ['three answers', card('poll', { question: 'Which colour should we make next?', options: 'Forest green\nBrick\nA very pale sort of blue that nobody can name' })],
    ['passing', card('wave', { look: 'passing' })], ['wave on a panel', card('wave', { background: '#111111ee' })],
    ['no face, no name', card('comment', { name: '', text: 'Nobody signed this one' })], ['long comment', card('comment', { name: 'a_name_that_goes_on_and_on_and_on', text: 'I bought two of these last year, one for me and one for my brother, and his started to leak after about three weeks. Mine is fine. So which one of us was unlucky, and what did you change since then?' })],
    ['face', card('comment', { name: 'maya', text: 'With a picture', picture: 'face' })], ['no stars, no name', card('review', { stars: 0, name: '', text: 'Only words.' })],
  ];
  for (const [name, made] of more) cells.push({ name, image: (await picture(on(made), 1080, 1080, 130)).canvas() });
  await shot('a-cards-more.png', contactSheet(cells, 4, 480));
});

test('contact sheet: what moves', async () => {
  const cells = [];
  for (const [id, seconds] of [['chat', [0, 1.1, 1.5, 2.3, 4]], ['search', [0, 0.8, 1.3, 2.3, 3]], ['countdown', [0, 0.5, 2.5, 4.9, 5.1]], ['price', [0, 0.6, 0.85, 1, 2]], ['checklist', [0, 0.65, 1.4, 2.2, 3]], ['poll', [0, 0.7, 1, 1.2, 2]], ['review', [0, 0.4, 0.6, 0.8, 1.2]], ['steps', [0, 0.4, 0.6, 0.8, 1]], ['wave', [0.4, 1.2, 2.1, 3.5, 5]]] as const) {
    for (const s of seconds) cells.push({ name: `${id} at ${s} s`, image: (await picture(on(card(id, EXAMPLES[id])), 540, 540, Math.round(s * 30))).canvas() });
  }
  await shot('a-cards-moving.png', contactSheet(cells, 5, 380));
});

test('time inside a graphic is only a matter of the frame', async () => {
  for (const id of ['chat', 'search', 'countdown', 'price', 'checklist', 'poll', 'review', 'steps', 'wave']) {
    const s = on(card(id, EXAMPLES[id]));
    const frames = [0, 14, 21, 25, 33, 48, 70, 95];
    const forwards: Pixels[] = [];
    for (const f of frames) forwards.push(await picture(s, 270, 480, f));
    for (const [i, f] of [...frames.entries()].reverse()) near((await picture(s, 270, 480, f)).largest(forwards[i]!), 0, 0, `${id} at frame ${f}, coming back`);
    assert(forwards.some((p) => p.largest(forwards[0]!) > 60), `${id} never moves`);
  }
});

test('a trimmed graphic goes on where it was', async () => {
  const whole = card('countdown', { from: 8 });
  const rest = { ...card('countdown', { from: 8 }), start: 60, duration: 100, sourceIn: 2 };
  near((await picture(on(whole), 270, 480, 95)).largest(await picture(on(rest), 270, 480, 95)), 0, 0, 'five seconds left in both');
});

test('the same picture in the small preview and in a 4K export', async () => {
  for (const { id } of CARDS) {
    const s = scene([clip('solid', { color2: '#3f86c9' } as Partial<Clip>), heard(), card(id, EXAMPLES[id])], library.assets);
    const full = await picture(s, 1080, 1920, 130);
    near((await picture(s, 2160, 3840, 130)).shrink(2).difference(full), 0, 0.6, `${id} at 4K`);
    near((await picture(s, 270, 480, 130)).difference(full.shrink(4)), 0, 2.5, `${id} in a small preview`);
  }
});

test('letters are as sharp at 4K as at full HD', async () => {
  const steepest = ({ data, width, height }: Pixels) => {
    let most = 0;
    for (let i = 0; i < width * (height - 1) * 4; i += 4) most = Math.max(most, Math.abs(data[i]! - data[i + 4]!));
    return most;
  };
  for (const [w, h] of [[540, 960], [1080, 1920], [2160, 3840]] as const) assert(steepest(await picture(scene([card('comment', EXAMPLES.comment, { shadow: { enabled: false, color: '#000000', blur: 0, x: 0, y: 0 } })]), w, h, 0)) > 200, `the edges of the letters are soft at ${w}x${h}`);
});

test('no part is painted twice where a colour lets something through', () => {
  const alphas = (template: string, fields: Record<string, CardValue>, t = 0) => {
    const plan = layoutCard(card(template, fields).card!, cardTemplate(template)!.width, 1920)!;
    const { canvas, info } = paintPlan(plan, plan.at(t, () => []), 1, new Map());
    const { data, width } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    return { most: data.reduce((most, v, i) => (i % 4 === 3 ? Math.max(most, v) : most), 0), at: (x: number, y: number) => data[((Math.round(info.top + y)) * width + Math.round(info.left + x)) * 4 + 3]!, ...info };
  };
  const { most } = alphas('comment', { background: '#00000080', label: '', name: '', text: '' });
  near(most, 0x80, 1, 'the bubble of a comment and its tail');
  for (const [messages, side] of [['Hot?\n> Yes', 'right'], ['Hot?\nHello?', 'left']] as const) {
    const { at, width, height } = alphas('chat', { messages, background: '#00000000', typing: false }, 1.44);
    const x = side === 'right' ? width - 56 : 56;
    assert(at(x, height - 86) > 40 && at(x, height - 86) < 200, `the message is still fading in: ${at(x, height - 86)}`);
    near(at(x, height - 42), at(x, height - 86), 1, `the ${side} corner of a message that fades in`);
  }
});

const drawnBox = async (s: Scene, width: number, height: number) => {
  await loadFonts(s.project, s.seq.id);
  return compositor(width, height).render(s.project, s.seq.id, 0, source).layers.at(-1)!.box;
};

test('takes about the room that core expects before anything is measured', async () => {
  for (const { id } of CARDS) {
    for (const [what, fields] of [['with an example', EXAMPLES[id]], ['with blanks', {}]] as const) {
      const made = card(id, fields);
      const [box, guess] = [await drawnBox(scene([made]), 1080, 1920), cardSize(made.card!, { width: 1080, height: 1920 })];
      near(box.height / guess.height, 1, 0.25, `height of ${id} ${what}: ${Math.round(box.height)} drawn, ${Math.round(guess.height)} expected`);
    }
  }
});

test('nothing is cut off, however much is written', async () => {
  const words = 'Everything somebody could possibly want to say about a mug, and then a little more. ';
  const much: Record<string, Record<string, CardValue>> = {
    comment: { name: 'x'.repeat(40), text: words.repeat(4).slice(0, 300) }, review: { text: words.repeat(6).slice(0, 500), name: 'N'.repeat(40), about: 'a'.repeat(60) },
    chat: { name: 'Someone with a long name indeed', messages: Array.from({ length: 24 }, (_, i) => `${i % 2 ? '> ' : ''}Message ${i} ${words.slice(0, 30)}`).join('\n'), pace: 0.3 },
    notification: { app: 'W'.repeat(40), title: 'W'.repeat(80), text: words.repeat(3).slice(0, 200) }, search: { text: words.slice(0, 100), results: Array.from({ length: 10 }, (_, i) => `${i} ${words.slice(0, 30)}`).join('\n') },
    countdown: { look: 'clock', from: 359_999, label: 'l'.repeat(40) }, price: { was: 'was 1,234,567.89 EUR', now: 'now 1,234,567.89 EUR', label: 'L'.repeat(40), note: words.slice(0, 80) },
    checklist: { title: words.slice(0, 80), items: Array.from({ length: 18 }, (_, i) => `${i} ${words.slice(0, 28)}`).join('\n') }, poll: { question: words.repeat(2).slice(0, 120), options: Array.from({ length: 4 }, () => words.slice(0, 70)).join('\n') },
    steps: { number: 20, of: 20, text: words.repeat(2).slice(0, 120) }, wave: { height: 900 },
  };
  const cells = [];
  for (const [w, h] of [[1920, 1080], [1080, 1920]] as const) {
    for (const { id, width } of CARDS) {
      const made = card(id, much[id]);
      made.card!.width = width / w;
      const box = await drawnBox(scene([made]), w, h);
      assert(box.height <= h * TALLEST_CARD + 1, `${id} is ${Math.round(box.height)} high in a frame of ${h}`);
      near(box.width, id === 'countdown' ? box.width : width, 1, `width of ${id}`);
      cells.push({ name: `${id} ${w}x${h}`, image: (await picture(scene([clip('solid', {}), { ...made, start: -240, duration: 600 }]), w, h, 0)).canvas() });
    }
  }
  await shot('a-cards-much-wide.png', contactSheet(cells.slice(0, CARDS.length), 3, 640));
  await shot('a-cards-much-tall.png', contactSheet(cells.slice(CARDS.length), 6, 320));
});

test('a picture that is still loading is reported, and appears when it is there', async () => {
  library.add('late', null);
  const s = on(card('comment', { ...EXAMPLES.comment, picture: 'late' }));
  await loadFonts(s.project, s.seq.id);
  const without = compositor(540, 960).render(s.project, s.seq.id, 5, source);
  assert(without.missing.length === 1 && without.missing[0]!.assetId === 'late', JSON.stringify(without.missing));
  const initials = await picture(s, 540, 960, 5);
  library.replace('late', photo(400, 400), 'late, now here');
  assert((await picture(s, 540, 960, 5)).largest(initials) > 40, 'the picture did not appear');
});

test('a sound wave shows what is heard at that moment, also when the sound has moved', async () => {
  const loud: Peaks = { sampleRate: 48_000, bucket: 480, data: Uint8Array.from({ length: 1000 }, (_, i) => (i >= 300 && i < 400 ? peakToByte(0.6) : 0)) };
  /** How tall the bar in the middle is, in pixels of the frame. */
  const tall = async (voice: Partial<Clip>, second: number, look = 'middle') => {
    const s = scene([clip('solid', {}), { ...heard(), ...voice }, card('wave', { look, accent: '#ffffff' })], library.assets);
    const p = await draw(s, { ...source, peaks: () => loud }, 540, 960, Math.round(second * 30));
    let n = 0;
    for (let y = 0; y < 960; y++) if (p.at(270, y)[1] > 128) n++;
    return n;
  };
  for (const look of ['middle', 'passing']) {
    assert((await tall({}, 3.5, look)) > 90, `${look}: loud at 3.5 s`);
    assert((await tall({}, 2, look)) < 12, `${look}: silent at 2 s`);
    assert((await tall({ start: 90, sourceIn: 2 }, 3.5, look)) < 12, `${look}: silent there after the voice was moved`);
    assert((await tall({ start: 90, sourceIn: 2 }, 4.5, look)) > 90, `${look}: loud where the voice is now`);
    assert((await tall({ audio: { ...heard().audio, muted: true } }, 3.5, look)) < 12, `${look}: silent when it is muted`);
  }
});

test('before and after: the line uncovers the second picture from the right side', async () => {
  library.add('red', drawing(300, 200, (ctx) => { ctx.fillStyle = '#ff0000'; ctx.fillRect(0, 0, 300, 200); }));
  library.add('blue', drawing(200, 500, (ctx) => { ctx.fillStyle = '#0000ff'; ctx.fillRect(0, 0, 200, 500); }));
  const cells = [];
  for (const direction of ['right', 'left', 'down', 'up'] as const) {
    const s = scene([], library.assets, { width: 1080, height: 1920 });
    const project: Project = { ...s.project, activeSequenceId: s.seq.id };
    const made = runCommand(project, 'before_after', { before: 'red', after: 'blue', at: 0, duration: 4, direction }).project;
    const done = { project: made, seq: made.sequences[s.seq.id]! };
    const colour = async (second: number, x: number, y: number) => {
      const [r, , b] = (await picture(done, 270, 480, Math.round(second * 30))).at(x * 270, y * 480);
      return r > 200 && b < 60 ? 'red' : b > 200 && r < 60 ? 'blue' : `${r} ${b}`;
    };
    const [first, second] = { right: [[0.1, 0.5], [0.9, 0.5]], left: [[0.9, 0.5], [0.1, 0.5]], down: [[0.5, 0.1], [0.5, 0.9]], up: [[0.5, 0.9], [0.5, 0.1]] }[direction] as [[number, number], [number, number]];
    const seen = [await colour(0.1, ...first), await colour(0.1, ...second), await colour(2, ...first), await colour(2, ...second), await colour(3.9, ...first), await colour(3.9, ...second)].join(' ');
    assert(seen === 'red red blue red blue blue', `${direction}: ${seen}`);
    for (const t of [0.2, 1.1, 2, 2.9, 3.8]) cells.push({ name: `${direction} ${t} s`, image: (await picture(done, 540, 960, Math.round(t * 30))).canvas() });
  }
  await shot('a-before-after.png', contactSheet(cells, 10, 180));
});
