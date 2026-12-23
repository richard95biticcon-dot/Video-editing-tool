/** Sections that are played from a film instead of being drawn. The clips have the number of each frame painted into them, so it shows what is on screen. */
import { EFFECTS, runCommand, sectionsOf, type Project } from '@cutroom/core';
import { openDarkroom } from '../src/exporter';
import { createPlayer } from '../src/player';
import { assert, near, test } from './harness';
import { clip, edit, media, mediaUrl, network, numberIn, pause, videoAsset, videoTrack } from './playback-kit';

const n30 = videoAsset('n30.mp4');
const first = clip(n30, 0, 20, { sourceIn: 3 });
const second = clip(n30, 20, 100, { sourceIn: 3 + 20 / 30 });
/** The timeline shows 90 more than the frame it is at, the films begin with 0. */
const live = (frame: number): number => 90 + frame;
const films = [{ from: 20, to: 60, url: media('no-vui.mp4') }, { from: 60, to: 90, url: media('open-gop.mp4') }];
const filmed = (frame: number): number => (frame < 20 || frame >= 90 ? live(frame) : frame - (frame < 60 ? 20 : 60));

function open(project: Project, sequenceId: string) {
  const canvas = document.createElement('canvas');
  document.body.replaceChildren(canvas);
  const context = canvas.getContext.bind(canvas) as (type: string, options: object) => RenderingContext | null;
  canvas.getContext = ((type: string, options: object) => context(type, { ...options, preserveDrawingBuffer: true })) as typeof canvas.getContext;
  const player = createPlayer({ canvas, mediaUrl });
  player.resize(320, 180);
  const drawn: { frame: number; number: number | null }[] = [];
  const problems: string[] = [];
  const said: string[][] = [];
  player.on('frame', (frame) => drawn.push({ frame, number: numberIn(canvas, 320, 180) }));
  player.on('problem', ({ message }) => problems.push(message));
  player.on('layers', (layers) => said.push(layers.map((l) => l.clipId)));
  player.load(project, sequenceId);
  return {
    player, drawn, problems, said,
    number: () => numberIn(canvas, 320, 180),
    async reaches(frame: number): Promise<void> {
      for (const started = performance.now(); (drawn.at(-1)?.frame ?? -1) < frame; await pause(5)) assert(performance.now() - started < 8000, `playback does not get to frame ${frame}`);
    },
    async shows(number: number): Promise<void> {
      for (const started = performance.now(); numberIn(canvas, 320, 180) !== number; await new Promise(requestAnimationFrame)) assert(performance.now() - started < 2000, `expected ${number} on the canvas, but it shows ${numberIn(canvas, 320, 180)}`);
    },
  };
}
const { project, seq } = edit([n30], [videoTrack([first, second])]);
const rightly = (drawn: { frame: number; number: number | null }[], number: (frame: number) => number): void => {
  const wrong = drawn.filter((d) => d.number !== number(d.frame));
  assert(!wrong.length, `${wrong.length} of ${drawn.length} are wrong: ${wrong.slice(0, 6).map((d) => `${d.frame} shows ${d.number}`).join(', ')}`);
};

test('films play at their places, frame by frame, and what stands still is drawn', async () => {
  const { player, drawn, problems, reaches, shows } = open(project, seq.id);
  let asked = 0;
  player.setFilms(() => {
    asked++;
    return films;
  });
  await pause(300);
  assert(!asked, 'nobody needs films while it stands still');
  player.play({ from: 0 });
  await reaches(110);
  assert(asked === 1, `asked ${asked} times`);
  rightly(drawn, filmed);
  assert(drawn.filter((d) => d.frame >= 20 && d.frame < 90).length > 50, `only ${drawn.length} pictures in the first 110 frames`);
  player.play({ from: 30 });
  drawn.length = 0;
  await reaches(40);
  player.pause();
  await shows(live(player.frame));
  player.seek(70);
  await shows(live(70));
  // Nor does a film get into a still, whatever it is taken for.
  player.play({ from: 65 });
  const [still] = await player.stills([40], { width: 320 });
  assert(numberIn(await createImageBitmap(still!), 320, 180) === live(40), 'a still is not taken from a film');
  assert(!problems.length, problems.join());
  player.dispose();
});

test('what lies where is known while a film plays', async () => {
  const { player, drawn, said, number, reaches } = open(project, seq.id);
  player.setFilms(() => films);
  await pause(300);
  player.play({ from: 0 });
  await reaches(45);
  assert(said.at(-1)?.join() === first.id, 'the film is not part of the timeline');
  const [layer] = player.onScreen();
  assert(layer?.clipId === second.id, `it names ${layer?.clipId}`);
  near(layer.box.width, 320, 0.5, 'width');
  assert(number() === filmed(drawn.at(-1)!.frame), 'asking must not show on the screen');
  player.dispose();
});

test('a change of the project ends them at once, and what there is for it comes after', async () => {
  const { player, drawn, reaches } = open(project, seq.id);
  player.setFilms(({ name }) => (name === 'Changed' ? films.slice(1) : films));
  await pause(300);
  player.play({ from: 10 });
  await reaches(35);
  const before = drawn.length;
  player.load({ ...project, name: 'Changed' }, seq.id);
  await reaches(85);
  rightly(drawn.slice(0, before), filmed);
  rightly(drawn.slice(before), (frame) => (frame < 60 ? live(frame) : filmed(frame)));
  player.dispose();
});

test('films that are made while it plays are used at once', async () => {
  const { player, drawn, reaches } = open(project, seq.id);
  let there = films.slice(0, 1);
  player.setFilms(() => there);
  await pause(300);
  player.play({ from: 10 });
  await reaches(35);
  there = films;
  await reaches(40);
  player.setFilms(() => there);
  await reaches(85);
  rightly(drawn, filmed);
  player.dispose();
});

test('without colour and effects the timeline is drawn', async () => {
  const { player, drawn, reaches } = open(project, seq.id);
  player.setFilms(() => films);
  player.setBypass(new Set([second.id]));
  await pause(300);
  player.play({ from: 10 });
  await reaches(40);
  rightly(drawn, live);
  player.setBypass(new Set());
  await reaches(58);
  // Until its decoder has caught up, the closest picture of the film has to do.
  rightly(drawn.filter((d) => d.frame > 50), filmed);
  player.dispose();
});

test('a film that cannot be played is left out, and only the page hears of it', async () => {
  const { player, drawn, problems, reaches } = open(project, seq.id);
  const lost: string[] = [];
  player.on('lost', (url) => lost.push(url.split('/').at(-1)!));
  network.broken = { text: 'no-vui', status: 404 };
  const more = [{ ...films[0]!, to: 40 }, { from: 40, to: 60, url: media('not-a-video.mp4') }, films[1]!];
  player.setFilms(() => more);
  await pause(300);
  player.play({ from: 10 });
  await reaches(80);
  network.broken = null;
  rightly(drawn, (frame) => (frame < 60 ? live(frame) : filmed(frame)));
  assert(lost.sort().join() === 'no-vui.mp4,not-a-video.mp4', `lost: ${lost.join()}`);
  // The first one is there again, and the other is still no film.
  player.pause();
  player.setFilms(() => more);
  drawn.length = 0;
  player.play({ from: 10 });
  await reaches(80);
  rightly(drawn, (frame) => (frame >= 40 && frame < 60 ? live(frame) : filmed(frame)));
  assert(lost.sort().join() === 'no-vui.mp4,not-a-video.mp4,not-a-video.mp4', `lost: ${lost.join()}`);
  assert(!problems.length, problems.join());
  player.dispose();
});

test('a section with the same key looks the same, whatever was cut before it', async () => {
  // Every effect on a shot of its own.
  const shots = EFFECTS.map((_, i) => clip(n30, i * 120, 120, { sourceIn: 1 }));
  let { project: now } = edit([n30], [videoTrack(shots)]);
  const run = (name: string, input: unknown): void => void ({ project: now } = runCommand(now, name, input));
  const sections = () => sectionsOf(now, now.sequences[now.activeSequenceId]!);
  const draw = async (project: Project, frames: number[]): Promise<Uint8Array[]> => {
    const room = openDarkroom({ project, sequenceId: project.activeSequenceId, mediaUrl, width: 160, height: 90, quality: 'preview' });
    const pictures: Uint8Array[] = [];
    for await (const pixels of room.develop(frames, 'rgba')) pictures.push(pixels.slice());
    room.dispose();
    return pictures;
  };
  EFFECTS.forEach(({ id }, i) => run('add_effect', { clipIds: [shots[i]!.id], type: id }));
  const [whole, before] = [now, sections()];
  shots.forEach((shot) => run('split_clip', { at: (shot.start + 35) / 30 }));
  const kept = sections().flatMap((s) => before.filter((b) => b.key === s.key).map((b) => ({ s, b })));
  assert(kept.length > EFFECTS.length * 0.6, `only ${kept.length} sections behind a cut have stayed`);
  const [was, is] = await Promise.all([draw(whole, kept.flatMap(({ b }) => [b.from, b.to - 1])), draw(now, kept.flatMap(({ s }) => [s.from, s.to - 1]))]);
  const other = kept.filter((_, i) => [0, 1].some((k) => was[i * 2 + k]!.some((value, at) => value !== is[i * 2 + k]![at])));
  assert(!other.length, `these look different: ${other.map(({ b }) => EFFECTS[Math.floor(b.from / 120)]!.id).join(', ')}`);
});
