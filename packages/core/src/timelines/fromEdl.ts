/**
 * Reads an EDL, the oldest and simplest list of cuts (CMX 3600 and what grew out of it). A line is one event: a tape or file, the channels, how it comes
 * in, and four timecodes: from where to where in the source, and from where to where on the timeline. A dissolve is a second line with the same number.
 * It names neither its frame rate nor the size of its frame, and its timecodes are those of the footage.
 */
import { CommandError } from '../commands/define';
import { exactFps, frameOfTimecode } from '../time';
import { clipEnd, trimTail } from '../timeline';
import type { Clip } from '../types';
import { fileNameOf, heldLevel, kindOf, linkUp, pathFrom, Reading, tidyName, transitionAround, type ForeignMedia, type ForeignTimelines } from './foreign';
import { markerColor } from './fromOtio';
import { setSpeed } from './retime';

const LINES = 400_000;
const CODE = String.raw`(\d{1,2}[:;.,]\d{2}[:;.,]\d{2}[:;.,]\d{2,3})`;
const EVENT = new RegExp(String.raw`^(\d{1,8})\s+(\S.{0,200}?)\s+(\S{1,20})\s+(C|D|W\d{1,4}|KB|KO|K)\s+(?:(\d{1,4})\s+)?${CODE}\s+${CODE}\s+${CODE}\s+${CODE}\s*$`, 'i');
const SPEED = new RegExp(String.raw`^M2\s+(\S.{0,200}?)\s+([+-]?\d{1,4}(?:\.\d+)?)\s+${CODE}`, 'i');

interface Event {
  number: string;
  reel: string;
  channels: string;
  /** C, D, W001, K … */
  way: string;
  /** Frames that a dissolve or a wipe takes. */
  length: number;
  source: [string, string];
  record: [string, string];
  /** What the list says about it below its line. */
  name?: string;
  file?: string;
  /** Pictures a second. */
  speed?: number;
  levels: number[];
  locators: { at: string; color: string; name: string }[];
  /** Resolve writes markers as events that are no clips. */
  marker?: { name: string; color: string; frames: number };
}

/** "V", "A", "A2", "B", "AA/V" and what else has been in use: the tracks an event is on. */
function lanesOf(channels: string): string[] {
  const text = channels.toUpperCase();
  return text === 'B' ? ['V', 'A'] : text.split('/').flatMap((name) => (name === 'AA' ? ['A', 'A2'] : /^[VA]1$/.test(name) ? [name[0]!] : /^[VA]\d*$/.test(name) ? [name] : []));
}

/** Takes in a line below an event. Says whether it was understood. */
function note(line: string, event: Event, before: Event | undefined): boolean {
  const [, what = '', text = ''] = /^\*?\s*([A-Z][A-Z0-9_ ]*?)\s*:\s*(.*)$/i.exec(line) ?? [];
  const blended = before?.number === event.number && event.way !== 'C';
  const say = text.trim();
  switch (what.toUpperCase()) {
    case 'FROM CLIP NAME':
      // Of the two clips of a dissolve this is the one that goes.
      if (blended) before.name ??= say;
      event.name ??= say;
      return true;
    case 'CLIP NAME':
      event.name ??= say;
      return true;
    case 'TO CLIP NAME':
      event.name = say;
      return true;
    case 'SOURCE FILE':
    case 'FROM FILE':
    case 'MEDIA FILE':
      event.file ??= say;
      return true;
    case 'COMMENT':
    case 'KEY CLIP NAME':
      return !say;
    case 'LOC': {
      const [, at, color = '', name = ''] = new RegExp(`^${CODE}\\s+(\\S+)\\s*(.*)$`).exec(say) ?? [];
      if (at) event.locators.push({ at, color, name });
      return !!at;
    }
  }
  const [, , speed] = SPEED.exec(line) ?? [];
  const [, color, name, frames] = /^\|C:(?:ResolveColor)?(\w*)\s*\|M:(.*?)\s*\|D:(\d+)/i.exec(line) ?? [];
  const [, level] = /^\*?\s*AUDIO LEVEL AT .* IS\s+([+-]?\d+(?:\.\d+)?)\s*DB/i.exec(line) ?? [];
  if (speed !== undefined) {
    const reel = SPEED.exec(line)![1]!.toUpperCase();
    const other = blended && before.reel.toUpperCase() === reel && event.reel.toUpperCase() !== reel;
    (other ? before : event).speed ??= Number(speed);
  } else if (/^\*?\s*\*?\s*FREEZE FRAME/i.test(line)) event.speed ??= 0;
  else if (frames !== undefined) event.marker = { name: name!, color: color!, frames: Number(frames) };
  else if (level !== undefined) event.levels.push(Number(level));
  else return false;
  return true;
}

function eventsIn(text: string, reading: Reading): { title: string; drop: boolean; events: Event[] } {
  const lines = text.split(/\r\n?|\n/);
  if (lines.length > LINES) throw new CommandError('This list is longer than any timeline, so it was not read.', 'Export only the timeline you want to go on with.');
  const events: Event[] = [];
  let title = '';
  let drop = false;
  for (const raw of lines) {
    const line = raw.trim().slice(0, 2000);
    const [, named] = /^TITLE:\s*(.*)$/i.exec(line) ?? [];
    const [, number, reel, channels, way, length, sourceIn, sourceOut, recordIn, recordOut] = EVENT.exec(line) ?? [];
    const last = events.at(-1);
    if (!line) continue;
    if (named !== undefined) title ||= named;
    // It can change on the way because of the footage. The timeline counts as it does at the beginning.
    else if (/^FCM:/i.test(line)) drop ||= !last && /FCM:\s*DROP/i.test(line);
    else if (recordOut !== undefined) events.push({ number: number!, reel: reel!, channels: channels!, way: way!.toUpperCase(), length: Number(length ?? 0), source: [sourceIn!, sourceOut!], record: [recordIn!, recordOut], levels: [], locators: [] });
    else if (!last || !note(line, last, events.at(-2))) reading.lose(/^\d{3,}\s/.test(line) ? 'A line that could not be read' : /ASC_S(OP|AT)/i.test(line) ? 'Colour values of a clip' : 'A remark that only its program understands', 'left out', { name: tidyName(line).slice(0, 60), start: 0 });
  }
  return { title, drop, events };
}

/** The highest number that a timecode ends with tells how many pictures there are in a second, at least roughly. */
function rateFrom(events: readonly Event[], drop: boolean): number {
  const codes = events.flatMap(({ record, source }) => [...record, ...source]);
  if (drop || codes.some((code) => /;\d+$/.test(code))) return 29.97;
  const highest = codes.reduce((most, code) => Math.max(most, Number(/\d+$/.exec(code)![0])), 0);
  return highest >= 50 ? 60 : highest >= 30 ? 50 : highest >= 25 ? 30 : highest === 24 ? 25 : 24;
}

export function readEdl(text: string, wanted?: number): ForeignTimelines {
  const reading = new Reading('edl');
  const { title, drop, events } = eventsIn(text, reading);
  const cuts = events.filter((e) => !e.marker);
  if (!cuts.length) throw new CommandError(events.length ? 'This list only holds markers and no cuts.' : 'There are no cuts in this list.', 'Export the timeline itself as an EDL (CMX 3600), or as XML, which holds much more.');
  const fps = wanted ?? rateFrom(events, drop);
  const rate = exactFps(fps);
  const frame = (code: string): number => frameOfTimecode(code, fps, drop);
  const seq = reading.sequence({ id: reading.id('seq'), name: title, width: 1920, height: 1080, fps });
  reading.unsized.add(seq.id);

  // Timelines mostly begin at one o'clock. What lies far into an hour began at some other time.
  const earliest = events.reduce((least, e) => Math.min(least, frame(e.record[0])), Infinity);
  const hour = frameOfTimecode(`${Math.floor(earliest / rate / 3600 + 1e-6)}:00:00:00`, fps, drop);
  const zero = earliest - hour <= 600 * rate && earliest >= hour ? hour : earliest;

  const lanes = new Map<string, Clip[]>();
  const pairs: [Clip, Clip][] = [];
  for (const [i, event] of events.entries()) {
    const [start, end] = event.record.map((code) => frame(code) - zero) as [number, number];
    const { way, marker } = event;
    if (marker) {
      reading.marker(seq, start, marker.frames > 1 ? marker.frames : 0, marker.name, markerColor(marker.color));
      continue;
    }
    for (const { at, color, name } of event.locators) reading.marker(seq, frame(at) - zero, 0, name, markerColor(color));
    const length = way === 'D' || way.startsWith('W') ? event.length : 0;
    const black = isBlack(event);
    // The line before a dissolve says what it comes out of.
    const from = length ? events[i - 1] : undefined;
    const dark = from?.number === event.number && isBlack(from);
    const named = way === 'D' ? 'dissolve' : `Wipe ${way.slice(1)}`;
    const made: Clip[] = [];
    if (!lanesOf(event.channels).length && !/^NONE$/i.test(event.channels)) reading.lose(`An event on "${tidyName(event.channels)}"`, 'left out', { name: tidyName(event.name ?? event.reel), start }, fps);
    for (const lane of lanesOf(event.channels)) {
      const clips = lanes.get(lane) ?? [];
      lanes.set(lane, clips);
      const last = clips.at(-1);
      const before = last && clipEnd(last) === start ? last : undefined;
      // Black is where there is nothing. The clip before it plays on while it disappears.
      if (black && length && before) {
        trimTail(before, length, fps);
        if (before.kind === 'audio') before.audio.fadeOut = length;
        else before.transitionOut = transitionAround(reading, named, start + length, start, start + length, before, fps);
      }
      if (black || end <= start) continue;
      const clip = clipOf(reading, event, lane.startsWith('V') ? 'video' : 'audio', start, end - start, frame, fps);
      if (length && clip.kind === 'audio' && (dark || !before)) clip.audio.fadeIn = Math.min(length, clip.duration);
      else if (length && dark && before) {
        // One goes to black and the next comes out of it at once: here that is one transition.
        const gone = before.transitionOut?.duration ?? 0;
        delete before.transitionOut;
        clip.transitionIn = transitionAround(reading, 'Dip to Black', start, start - gone, start + Math.min(length, clip.duration), clip, fps);
      } else if (length) clip.transitionIn = transitionAround(reading, named, start, start, start + Math.min(length, clip.duration), clip, fps);
      if (way.startsWith('K')) reading.lose('A key, a picture laid over another one', 'an ordinary cut', clip, fps);
      clips.push(clip);
      made.push(clip);
    }
    for (const other of made.slice(1)) pairs.push([made[0]!, other]);
  }
  const order = (lane: string): number => Number(lane.slice(1) || 1) + (lane.startsWith('A') ? 1000 : 0);
  for (const [lane, clips] of [...lanes].sort(([a], [b]) => order(a) - order(b))) reading.lay(seq, reading.track(lane.startsWith('A') ? 'audio' : 'video'), clips);
  linkUp(reading, pairs);
  return reading.done(wanted ? {} : { guessedFps: true });
}

const isBlack = ({ reel }: Event): boolean => /^(BL|BLACK)$/i.test(reel);

function clipOf(reading: Reading, event: Event, kind: 'video' | 'audio', start: number, duration: number, frame: (code: string) => number, fps: number): Clip {
  const rate = exactFps(fps);
  const media = mediaOf(reading, event, kind);
  const clip = reading.clip(kind === 'audio' ? 'audio' : media.kind === 'image' ? 'image' : 'video', { name: event.name ?? media.name, start, duration, assetId: media.key });
  if (kind === 'video') clip.audio.muted = true;
  else if (event.levels.length) {
    clip.audio.volume = heldLevel(event.levels[0]!);
    if (event.levels.some((level) => level !== event.levels[0])) reading.lose('A level that changes within a clip', 'the first level for all of it', clip, fps);
  }
  if (clip.kind === 'image') return clip;
  const [from, to] = event.source.map(frame) as [number, number];
  const covered = Math.abs(to - from);
  const speed = speedOf(event.speed === undefined ? undefined : event.speed / rate, covered, duration, rate);
  if (speed !== 1) setSpeed(reading, clip, speed, fps);
  const needed = duration * Math.abs(speed);
  clip.sourceIn = Math.max(0, clip.reversed && Math.abs(covered - needed) > 2 ? from - needed : Math.min(from, to)) / rate;
  return clip;
}

/** Without a word about the speed, more footage than there is time for says it as well. And over a long clip it says it better than a word with one decimal. */
function speedOf(told: number | undefined, covered: number, duration: number, rate: number): number {
  const taken = covered / duration;
  if (told === undefined) return covered > 1 && Math.abs(covered - duration) > 2 ? taken : 1;
  const same = Math.abs(Math.abs(told) - taken) < 0.06 / rate + 1 / duration;
  return same && (covered === duration || duration > 20 * rate) ? Math.sign(told) * taken : told;
}

function mediaOf(reading: Reading, { reel, name, file }: Event, kind: 'video' | 'audio'): ForeignMedia {
  // AX stands for "no tape".
  const tape = /^AX$/i.test(reel) ? '' : reel;
  const path = file && pathFrom(file);
  const own = tidyName((path && fileNameOf(path)) || name || tape, 'Clip');
  // Files in different folders can have the same name.
  const key = `${path || own}|${tape}`;
  const known = reading.media.get(key);
  if (known) {
    if (kind === 'audio') known.hasAudio = true;
    else Object.assign(known, { hasVideo: true, kind: kindOf(own, true) });
    return known;
  }
  const others = [name, tape].flatMap((other) => (other && tidyName(other) !== own ? [tidyName(other)] : []));
  const media: ForeignMedia = { key, name: own, ...(path && path !== own ? { path } : {}), kind: kindOf(own, kind === 'video'), hasVideo: kind === 'video', hasAudio: kind === 'audio', byTimecode: true, ...(others.length ? { others } : {}) };
  reading.media.set(key, media);
  return media;
}
