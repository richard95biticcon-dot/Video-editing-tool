/**
 * Draws the sections that would stutter once, into films that the player plays instead: while nobody touches anything, or at once when somebody
 * asks for it. Nothing but the player on screen ever sees them.
 */
import { online } from '../lib/place';
import { exactFps, fpsRational, type Project, type Section } from '@cutroom/core';
import { openDarkroom } from '@cutroom/engine';
import { isActive } from '../export/claims';
import { ApiFailure, mediaUrl } from '../lib/api';
import { plural } from '../lib/format';
import { FrameLine } from '../lib/frameLine';
import { toast, useApp } from '../state/app';
import { useProjectStore } from '../state/project';
import { runTask } from '../state/tasks';
import { getPlayer, useTransport } from '../state/transport';
import { useView } from '../state/view';
import { todosOf, Watch, type Todo } from './pace';
import { addFilm, askAnew, filmUrl, giveUp, isThere, knownNow, learn, lookAgain, playedAt, useFilms } from './state';

/** Nobody has touched anything for so long. */
const REST_MS = 3000;
/** Whoever touches things for longer than this is working again, and gets the graphics card back. */
const PATIENCE_MS = 10_000;
const CHECK_MS = 1000;
/** Changes that follow each other faster than this are looked at together. */
const SETTLED_MS = 400;
/** After trouble with the server. */
const PAUSE_MS = 60_000;

/** Share of the time a frame is on screen that drawing it may take. The rest is for what else a page does while it plays. */
const SHARE = 0.75;
/** Nobody sees that a picture is late by less than this. */
const LATE_MS = 120;
/** The first frames wait for files and for the graphics card to get ready, so they say nothing. */
const WARM_UP = 4;
/** A film is as large as the picture of the sequence, up to this. */
const [SIDE, LONGEST] = [1080, 4096];
/** Above this no screen shows every frame. */
const MOST_FPS = 60;

let touchedAt = 0;
let pausedUntil = 0;
/** Somebody waits for it, so it does not wait for them. */
let hurried = false;

/** What needs the whole computer as well. Vendors and downloads only make us wait. */
const othersWork = (): boolean => Object.values(useApp.getState().jobs).some((job) => isActive(job) && !job.idle && (job.id.startsWith('here_') || (job.kind !== 'generate' && job.kind !== 'download')));
/** Somebody looks at something else, or is being filmed. */
const isElsewhere = (): boolean => document.querySelector('[role="dialog"]') !== null || [...document.querySelectorAll('video')].some((video) => !video.paused);
const isFree = (): boolean => !useTransport.getState().playing && (hurried || (performance.now() - touchedAt > REST_MS && !othersWork() && !isElsewhere()));

let size = { width: 0, height: 0 };
/** Of the picture on screen. The studios have none, and count with the one of the editor. */
const sizeNow = (): typeof size => (size = getPlayer()?.size ?? size);
export const pixelsNow = (): number => sizeNow().width * sizeNow().height;

const isOpen = (): boolean => useProjectStore.getState().project?.id === useFilms.getState().projectId;
const todosNow = (): Todo[] => (isOpen() && pixelsNow() ? todosOf(useFilms.getState().sections, knownNow(), pixelsNow(), useTransport.getState().frame) : []);

// ---------------------------------------------------------------------------------------------------------------------
// One section

const sequenceOf = (project: Project) => project.sequences[project.activeSequenceId]!;
const framesOf = ({ from, to }: Section): number[] => Array.from({ length: to - from }, (_, i) => from + i);
const even = (n: number): number => Math.max(16, Math.round(n / 2) * 2);

/** One place to draw in for each size, for as long as the project stays the same. */
class Rooms {
  private readonly open = new Map<string, { project: Project; room: ReturnType<typeof openDarkroom> }>();

  of(project: Project, width: number, height: number): ReturnType<typeof openDarkroom> {
    for (const { project: other } of this.open.values()) if (other !== project) this.close();
    const size = `${width}x${height}`;
    const room = this.open.get(size)?.room ?? openDarkroom({ project, sequenceId: project.activeSequenceId, mediaUrl, width, height, quality: 'preview' });
    this.open.set(size, { project, room });
    return room;
  }

  close(): void {
    for (const { room } of this.open.values()) room.dispose();
    this.open.clear();
  }
}

/** Draws a section as fast as it goes, and learns whether that would do for playing it. */
async function tryOut(section: Section, project: Project, rooms: Rooms, signal: AbortSignal): Promise<void> {
  const { width, height } = sizeNow();
  const enough = (SHARE * 1000) / exactFps(sequenceOf(project).fps);
  let [count, last, late] = [0, 0, 0];
  for await (const _pixels of rooms.of(project, even(width), even(height)).develop(framesOf(section), 'nv12')) {
    signal.throwIfAborted();
    // Whatever else goes on now would count as well.
    if (!isFree()) return;
    const now = performance.now();
    if (++count > WARM_UP) late = Math.max(0, late + now - last - enough);
    if (late > LATE_MS) break;
    last = now;
  }
  learn(section.key, late <= LATE_MS, width * height);
}

async function draw(section: Section, project: Project, rooms: Rooms, signal: AbortSignal): Promise<void> {
  const { width: w, height: h, fps } = sequenceOf(project);
  const scale = Math.min(1, SIDE / Math.min(w, h), LONGEST / Math.max(w, h));
  const [width, height] = [even(w * scale), even(h * scale)];
  const [num, den] = fpsRational(fps);
  const { key } = section;
  if (await isThere(project.id, key)) return;
  const frames = framesOf(section);
  const facts = Object.entries({ width, height, frames: frames.length, num, den }).map(([name, value]) => [name, String(value)]);
  const line = await FrameLine.open(`${filmUrl(project.id, key)}?${new URLSearchParams(facts)}`, signal);
  try {
    let drawn = 0;
    for await (const pixels of rooms.of(project, width, height).develop(frames, 'nv12')) {
      if (!(await mayGoOn(key, signal))) return;
      await line.write(pixels);
      useFilms.setState({ drawing: { key, share: ++drawn / frames.length } });
    }
    await line.end();
    addFilm(project.id, key);
  } finally {
    line.close();
    useFilms.setState({ drawing: null });
  }
}

/** Waits until the graphics card is free. False when that takes too long, or when nobody wants this section any more. */
async function mayGoOn(key: string, signal: AbortSignal): Promise<boolean> {
  for (const since = performance.now(); ; await new Promise((resolve) => setTimeout(resolve, 100))) {
    signal.throwIfAborted();
    if (!isOpen() || !useFilms.getState().sections.some((s) => s.key === key)) return false;
    if (isFree()) return true;
    if (!hurried && performance.now() - since > PATIENCE_MS) return false;
  }
}

/** One window at a time, because more would only take turns with the graphics card. False: another one is at it. */
function step({ section, what }: Todo, rooms: Rooms, signal: AbortSignal, options: LockOptions): Promise<boolean> {
  return navigator.locks.request('cutroom-films', options, async (lock) => {
    if (!lock) return false;
    const project = useFilms.getState().project!;
    try {
      await (what === 'try' ? tryOut : draw)(section, project, rooms, signal);
    } catch (error) {
      signal.throwIfAborted();
      // The server may be able to do later what it cannot do now. What is missing in a section is missing until somebody changes it.
      if (error instanceof ApiFailure) throw error;
      giveUp(project.id, section.key);
    }
    return true;
  }) as Promise<boolean>;
}

// ---------------------------------------------------------------------------------------------------------------------
// All of them

let busy = false;
/** Goes on for as long as nobody does anything and something is left to do. */
async function workOn(signal: AbortSignal): Promise<void> {
  if (busy || performance.now() < pausedUntil) return;
  busy = true;
  const rooms = new Rooms();
  try {
    for (let todo; !hurried && useView.getState().drawAhead && isFree() && (todo = todosNow()[0]); ) if (!(await step(todo, rooms, signal, { ifAvailable: true }))) break;
  } catch {
    pausedUntil = performance.now() + PAUSE_MS;
  } finally {
    rooms.close();
    busy = false;
  }
}

export const isDrawingNow = (): boolean => hurried;

/** Draws everything that would stutter, whatever else is going on. */
export function drawNow(): void {
  if (hurried) return;
  hurried = true;
  const { projectId } = useFilms.getState();
  let drawn = 0;
  const { done } = runTask({ title: 'Drawing heavy sections ahead', kind: 'analyze', long: true }, async ({ signal, progress }) => {
    hurried = true;
    const rooms = new Rooms();
    try {
      await lookAgain();
      for (let [todos, count] = [todosNow(), 0]; todos.length; todos = todosNow(), count++) {
        const [todo] = todos as [Todo];
        const share = count / (count + todos.length);
        if (!isFree()) progress(share, 'Goes on when playback stops');
        if (!(await mayGoOn(todo.section.key, signal))) continue;
        progress(share, `${plural(todos.length, 'section')} to go`);
        await step(todo, rooms, signal, { signal });
        if (useFilms.getState().ready.has(todo.section.key)) drawn++;
      }
    } finally {
      rooms.close();
      hurried = false;
    }
  });
  done.then(() => {
    const { sections, stuck } = useFilms.getState();
    const left = sections.filter((s) => stuck.has(s.key)).length;
    if (!isOpen() || useFilms.getState().projectId !== projectId) return;
    if (left) toast(`${plural(left, 'section')} cannot be drawn ahead and may stutter.`, { tone: 'error', detail: 'Something in them is missing or cannot be read. They are orange under the ruler.' });
    else toast(drawn ? 'Every section plays smoothly now.' : 'Every section plays smoothly.', { tone: 'ok', detail: drawn ? `${plural(drawn, 'section')} drawn ahead. They are green under the ruler.` : 'Nothing had to be drawn ahead.' });
  }, () => void (hurried = false));
}

/** Looks after the open sequence for as long as the editor is on screen. The result ends it. */
export function startFilms(): () => void {
  // The frames go to the server uncompressed.
  if (online) return () => {};
  const stop = new AbortController();
  const { signal } = stop;
  const touch = () => void (touchedAt = performance.now());
  for (const type of ['pointerdown', 'pointermove', 'wheel', 'keydown'] as const) window.addEventListener(type, touch, { capture: true, passive: true, signal });
  touch();
  void lookAgain();
  let settled: ReturnType<typeof setTimeout> | undefined;
  const watch = new Watch((key, light) => learn(key, light, pixelsNow()));
  document.addEventListener('visibilitychange', () => {
    // Nothing is drawn while nobody can see it, which is no stutter.
    watch.end();
    if (!document.hidden) void askAnew();
  }, { signal });
  const stops = [
    useProjectStore.subscribe((now, before) => {
      if (now.project === before.project) return;
      touch();
      clearTimeout(settled);
      settled = setTimeout(() => void lookAgain(), SETTLED_MS);
    }),
    useTransport.subscribe(({ frame, playing, rate }, before) => {
      if (playing !== before.playing || rate !== before.rate) watch.start(frame);
      if (!playing || rate !== 1 || frame === before.frame) return;
      const section = playedAt(frame);
      if (section && !useFilms.getState().ready.has(section.key) && !useView.getState().bypass && exactFps(sequenceOf(useProjectStore.getState().project!).fps) <= MOST_FPS) watch.frame(frame, section.key);
      else watch.end();
    }),
  ];
  const timer = setInterval(() => void workOn(signal), CHECK_MS);
  return () => {
    stop.abort();
    clearInterval(timer);
    clearTimeout(settled);
    for (const end of stops) end();
  };
}
