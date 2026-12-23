/**
 * Writes an EDL (CMX 3600), the oldest list of cuts, for programs that read nothing else. It has one track of pictures and two of sound, knows cuts,
 * dissolves and speeds, and names files in a remark below each line. The timeline begins at one o'clock, as everywhere.
 */
import { CommandError } from '../commands/define';
import { makeTrack } from '../defaults';
import { clipAtFrame } from '../evaluate';
import { clipSize, layerBox } from '../layout';
import { STILL } from '../motion';
import { talks } from '../sounds';
import { exactFps, fpsRational } from '../time';
import { clearRange, clipEnd, consumed, insertClip, sequenceDuration, sourceSpan, transitionWindows, trimHead, trimTail, type TransitionWindow } from '../timeline';
import type { Clip, Project, Sequence, Track } from '../types';
import { clone } from '../util';
import { pathFrom, tidyName } from './foreign';
import { markerName } from './fromOtio';
import { Plain, type PathOf, type Written } from './plain';

const counts = (fps: number): number => Math.round(exactFps(fps));
/** At 29.97 and 59.94 pictures a second the count skips numbers now and then, so that it stays with the clock. No picture is dropped. */
export const drops = (fps: number): boolean => fpsRational(fps)[1] !== 1 && counts(fps) % 30 === 0;

/** A timecode. */
export function codeOf(frame: number, fps: number): string {
  const base = counts(fps);
  const drop = drops(fps);
  const two = drop ? base / 15 : 0;
  // Two numbers go at the beginning of every minute, but not of every tenth.
  const [minute, ten] = [base * 60 - two, base * 600 - two * 9];
  const into = frame % ten;
  const count = frame + two * (9 * Math.floor(frame / ten) + (into >= base * 60 ? 1 + Math.floor((into - base * 60) / minute) : 0));
  const [h, m, s, f] = [Math.floor(count / base / 3600) % 24, Math.floor(count / base / 60) % 60, Math.floor(count / base) % 60, count % base].map((part) => String(part).padStart(2, '0'));
  return `${h}:${m}:${s}${drop ? ';' : ':'}${f}`;
}

/** Whether a timeline holds anything that is cut out of a file. A list of cuts knows nothing else. */
export const hasCuts = ({ tracks }: Sequence): boolean =>
  tracks.some(({ kind, hidden, muted, clips }) => !(muted && (hidden || kind === 'audio')) && clips.some(({ enabled, assetId, sequenceId }) => enabled && (assetId || sequenceId)));

/** So often is looked at a clip that moves. */
const LOOKS = 20;

/** Where there is nothing on a track between two frames. */
function gapsIn({ clips }: Track, start: number, end: number): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  let at = start;
  for (const clip of [...clips.filter((c) => clipEnd(c) > start && c.start < end), { start: end, duration: 0 }]) {
    if (clip.start > at) out.push({ start: at, end: clip.start });
    at = Math.max(at, clipEnd(clip));
  }
  return out;
}

/** The frame at which a transition between two clips is all black, when it goes through black. */
const darkest = (w: TransitionWindow | undefined): number | undefined =>
  (w?.from && w.to && w.end - w.start > 1 && w.transition.type === 'dip' && /^#0{6}/.test(String(w.transition.params.color)) ? Math.round((w.start + w.end) / 2) : undefined);

interface Event {
  /** V, A, A2, or B for a picture with its own sound. */
  channel: string;
  /** Frames of the timeline. */
  start: number;
  end: number;
  /** Nothing where it goes to black. */
  clip: Clip | null;
  /** What goes while this comes, and for how many frames. Null stands for black. */
  blend?: { from: Clip | null; length: number };
}

class EdlWriter {
  private readonly plain: Plain;
  private readonly fps: number;
  private readonly hour: number;

  constructor(project: Project, private readonly seq: Sequence, private readonly pathOf: PathOf) {
    this.plain = new Plain(project);
    this.fps = seq.fps;
    this.hour = counts(seq.fps) * 3600 - (drops(seq.fps) ? (counts(seq.fps) / 15) * 54 : 0);
  }

  private lose(when: unknown, what: string): void {
    if (when) this.plain.lost.add(what);
  }

  write(): Written {
    if (!hasCuts(this.seq)) throw new CommandError('An EDL only knows cuts between files, and there are none in this timeline.', 'Choose one of the XML files instead: they hold titles and colours as well.');
    const { fps, plain } = this;
    const seq = plain.whole(this.seq);
    this.lose(seq.inPoint !== null || seq.outPoint !== null, 'the in and out point of the timeline');
    this.lose(seq.tracks.some((track) => (track.kind === 'video' ? track.hidden : track.muted)), 'tracks that are switched off');
    // The sound of the main pictures and the voices matter most to whoever goes on cutting.
    const rank = (track: Track): number => (track.role === 'main' ? 0 : talks(track, undefined) ? 1 : track.kind === 'audio' ? 2 : 3);
    const [one, two, ...others] = seq.tracks.filter(({ muted }) => !muted).sort((a, b) => rank(a) - rank(b)).map((track) => plain.sounds(track, fps)).filter(({ clips }) => clips.length);
    this.lose(others.length, `the sound of ${others.map(({ name, role }) => `"${tidyName(name || role, 'a track')}"`).join(', ')} (there are only two tracks for sound)`);
    const events = this.merge(this.events(this.flat(seq), 'V'), one ? this.events(one, 'A') : [], two ? this.events(two, 'A2') : []);
    // Nothing but colours can be seen, and nothing be heard.
    if (!events.length) events.push({ channel: 'V', start: 0, end: sequenceDuration(seq), clip: null });
    this.lose(events.length > 999, 'perhaps everything after the 999th cut (some programs stop reading there)');
    this.lose(seq.markers.some(({ duration }) => duration), 'how long markers are');
    const blocks = events.map((event, i) => {
      const [from, to] = [i ? event.start : 0, events[i + 1]?.start ?? Infinity];
      const markers = seq.markers.filter(({ at }) => at >= from && at < to).sort((a, b) => a.at - b.at);
      return [...this.lines(event, String(i + 1).padStart(3, '0')), ...markers.map(({ at, color, name }) => `* LOC: ${this.record(at)} ${markerName(color).padEnd(7)} ${tidyName(name)}`)].join('\r\n');
    });
    // Who is told that the titles are gone need not hear about their edges.
    if (plain.lost.has('titles')) for (const what of plain.lost) if (what.endsWith('words of titles')) plain.lost.delete(what);
    return { text: `${[`TITLE: ${tidyName(this.seq.name, 'Timeline')}`, `FCM: ${drops(fps) ? '' : 'NON-'}DROP FRAME`, ...blocks.map((block) => `\r\n${block}`)].join('\r\n')}\r\n`, lost: [...plain.lost] };
  }

  // -------------------------------------------------------------------------------------------------------------------
  // One track of pictures

  /** What is seen of all tracks together, as far as one track can hold it: whoever fills the frame hides what is below, and the others show where nothing is. */
  private flat(seq: Sequence): Track {
    const { fps } = this;
    const flat = makeTrack('video', { id: 'flat', clips: [] });
    let ids = 0;
    for (const track of seq.tracks) {
      if (track.kind !== 'video' || track.hidden) continue;
      let last: Clip | undefined;
      for (const clip of track.clips) {
        const [start, end] = [clip.start, clipEnd(clip)];
        this.lose(!clip.enabled, 'clips that are switched off');
        this.lose(clip.enabled && clip.text, 'titles');
        if (!clip.enabled || clip.text) continue;
        const hides = this.fills(seq, clip);
        // Splinters between two other clips would only be in the way of whoever goes on cutting.
        const spaces = hides ? [{ start, end }] : gapsIn(flat, start, end).filter((s) => s.end - s.start >= Math.min(clip.duration, exactFps(fps) / 2));
        this.lose(!hides && spaces.reduce((sum, s) => sum + s.end - s.start, 0) < clip.duration, 'pictures that only cover a part of the frame, such as a logo or a picture in the picture');
        if (hides) this.clear(flat, start, end, () => `${clip.id}-${++ids}`);
        // Black is where there is nothing.
        this.lose(clip.kind === 'solid' && !/^#0{6}/.test(clip.fill ?? ''), 'colour clips (black there)');
        if (clip.kind === 'solid') continue;
        for (const space of spaces) {
          const made = { ...clone(clip), id: `${clip.id}-${++ids}` };
          if (space.start > start) delete made.transitionIn;
          if (space.end < end) delete made.transitionOut;
          trimHead(made, space.start - start, fps);
          trimTail(made, space.end - end, fps);
          // At a free edge it opens onto what goes on below it.
          if (made.transitionIn && !(last && clipEnd(last) === made.start)) made.transitionIn.align = 'start';
          const after = flat.clips.find((c) => c.start === clipEnd(made));
          if (made.transitionOut && after) {
            after.transitionIn = { ...made.transitionOut, align: 'end' };
            delete made.transitionOut;
          }
          insertClip(flat, made);
          last = made;
        }
      }
    }
    return flat;
  }

  /** Makes room for a clip that hides everything below it. */
  private clear(flat: Track, start: number, end: number, newId: () => string): void {
    for (const w of transitionWindows(flat)) {
      if (w.start >= end || w.end <= start) continue;
      this.lose(w.start < start || w.end > end, 'transitions that lie partly below another picture (a plain cut there)');
      if (w.to) delete w.to.transitionIn;
      else delete w.from!.transitionOut;
    }
    clearRange(flat, start, end, this.fps, newId);
  }

  /** Whether nothing can be seen below a clip for most of the time. */
  private fills(seq: Sequence, clip: Clip): boolean {
    const [asset, inner] = [this.plain.asset(clip), this.plain.inner(clip)];
    if (asset?.hasAlpha || clip.blend !== 'normal') return false;
    const size = clipSize(clip, inner ?? (asset?.width ? asset : null), seq);
    const full = Array.from({ length: LOOKS }, (_, i) => clipAtFrame(clip, Math.floor(((i + 0.5) / LOOKS) * clip.duration))).filter((now) => {
      const box = layerBox({ clip: now, motion: STILL }, size, seq);
      const [side, up] = [(box.width - seq.width) / 2 + 1.5, (box.height - seq.height) / 2 + 1.5];
      return now.opacity > 0.95 && !Object.values(now.crop).some((part) => part > 0.005) && Math.abs(box.rotation % 360) < 0.01 && Math.abs(box.cx - seq.width / 2) <= side && Math.abs(box.cy - seq.height / 2) <= up;
    });
    return full.length > LOOKS / 2;
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Events

  /** Each clip is one line, from where it begins to come until the next one does. What goes to black needs a line for the black. */
  private events(track: Track, channel: string): Event[] {
    const windows = transitionWindows(track);
    return track.clips.flatMap((clip): Event[] => {
      const [into, out] = [windows.find((w) => w.to === clip), windows.find((w) => w.from === clip)];
      const { fadeIn, fadeOut } = clip.kind === 'audio' ? clip.audio : { fadeIn: 0, fadeOut: 0 };
      const [dawn, dusk] = [darkest(into), darkest(out)];
      const [start, end] = [dawn ?? into?.start ?? clip.start, out?.start ?? clipEnd(clip) - fadeOut];
      const gone = !out ? fadeOut : dusk !== undefined ? dusk - out.start : out.to ? 0 : out.end - out.start;
      const blend = dawn !== undefined ? { from: null, length: into!.end - dawn } : into ? { from: into.from, length: into.end - into.start } : fadeIn ? { from: null, length: fadeIn } : undefined;
      this.lose([into, out].some((w) => w && w.transition.type !== 'dissolve' && darkest(w) === undefined), 'the look of some transitions (they are dissolves there)');
      this.look(clip);
      return [{ channel, start, end, clip, ...(blend ? { blend } : {}) }, ...(gone ? [{ channel, start: end, end: end + gone, clip: null, blend: { from: clip, length: gone } }] : [])];
    });
  }

  /** Names what a line cannot say about a clip. */
  private look(clip: Clip): void {
    const { transform: t, audio, keyframes } = clip;
    const { width, height } = this.seq;
    this.lose(clip.sequenceId, 'what is inside of nested timelines (only their names are there)');
    this.lose(clip.ramp, 'speeds that change within a clip (their average there)');
    if (clip.kind === 'audio') {
      this.lose(audio.pan || audio.channels === 'left' || audio.channels === 'right' || ['audio.volume', 'audio.pan'].some((path) => keyframes[path]?.length), 'levels that change, balance, and sounds of one channel');
      this.lose(!clip.ramp && clip.speed !== 1 && clip.preservePitch, 'the pitch of voices and music at another speed (it changes with the speed there)');
      return;
    }
    const natural = this.plain.inner(clip) ?? this.plain.asset(clip);
    const other = !!natural?.width && Math.abs((natural.width / natural.height) * (height / width) - 1) > 0.01;
    this.lose(other || t.x || t.y || t.rotation || t.flipX || t.flipY || [t.scale, t.scaleX, t.scaleY, clip.opacity].some((v) => v !== 1) || clip.blend !== 'normal' || Object.values(clip.crop).some(Boolean) || Object.keys(keyframes).some((path) => !path.startsWith('audio.')), 'places, sizes, crops, opacity and blend modes');
  }

  /** In the order of the timeline. A picture and a sound that are the same piece of the same file are one line. */
  private merge(pictures: Event[], one: Event[], two: Event[]): Event[] {
    const piece = (clip: Clip | null | undefined, at: number): unknown => clip && [clip.assetId, clip.sequenceId, clip.reversed, this.pace(clip), this.source(clip, at)];
    const key = ({ start, end, clip, blend }: Event): string => JSON.stringify([start, end, piece(clip, start), blend?.length, piece(blend?.from, start)]);
    const own = new Map(one.map((event) => [key(event), event]));
    const both = pictures.map((event) => {
      const sound = own.get(key(event));
      own.delete(key(event));
      return sound ? { ...event, channel: 'B', clip: event.clip && sound.clip && { ...event.clip, audio: sound.clip.audio } } : event;
    });
    return [...both, ...own.values(), ...two].sort((a, b) => a.start - b.start);
  }

  private readonly record = (frame: number): string => codeOf(this.hour + frame, this.fps);

  /** Seconds of the file for each second of the timeline. */
  private readonly pace = (clip: Clip): number => (this.plain.asset(clip)?.kind === 'image' ? 1 : clip.ramp ? (sourceSpan(clip, this.fps) * exactFps(this.fps)) / clip.duration : clip.speed);

  /** The timecode of the footage at a frame of the timeline, counted in pictures of the timeline. */
  private source(clip: Clip | null, frame: number): number {
    const asset = clip && this.plain.asset(clip);
    if (!clip || asset?.kind === 'image') return 0;
    const into = consumed({ duration: clip.duration, speed: this.pace(clip) }, frame - clip.start, this.fps);
    return Math.max(0, Math.round(((asset?.startsAt ?? 0) + clip.sourceIn + (clip.reversed ? sourceSpan(clip, this.fps) - into : into)) * exactFps(this.fps)));
  }

  private lines({ channel, start, end, clip, blend }: Event, id: string): string[] {
    const { fps } = this;
    const line = (tape: Clip | null, way: string, from: number, to: number, first: number, last: number): string =>
      `${id}  ${(tape ? 'AX' : 'BL').padEnd(8)} ${channel.padEnd(5)} ${way.padEnd(8)} ${codeOf(from, fps)} ${codeOf(to, fps)} ${this.record(first)} ${this.record(last)}`;
    const name = (of: Clip): string => tidyName(this.plain.asset(of)?.name ?? of.name, 'Clip');
    const asset = clip && this.plain.asset(clip);
    const speed = clip ? this.pace(clip) : 1;
    // A picture that stands still is one all the same.
    const from = clip?.reversed ? this.source(clip, end) : this.source(clip, start);
    const to = from + Math.max(1, Math.round((end - start) * speed));
    const level = clip && channel !== 'V' ? clip.audio.volume : 0;
    return [
      ...(blend ? [line(blend.from, 'C', this.source(blend.from, start), this.source(blend.from, start), start, start)] : []),
      line(clip, blend ? `D    ${String(blend.length).padStart(3, '0')}` : 'C', from, to, start, end),
      ...(clip && (speed !== 1 || clip.reversed) ? [`M2   ${'AX'.padEnd(8)} ${clip.reversed ? '-' : ''}${(speed * exactFps(fps)).toFixed(1).padStart(5, '0')}                ${codeOf(clip.reversed ? to : from, fps)}`] : []),
      ...(blend?.from ? [`* FROM CLIP NAME: ${name(blend.from)}`] : []),
      ...(clip ? [`* ${blend ? 'TO' : 'FROM'} CLIP NAME: ${name(clip)}`] : []),
      ...(asset ? [`* SOURCE FILE: ${pathFrom(this.pathOf(asset)).replace(/\p{Cc}+/gu, ' ')}`] : []),
      ...(clip && !speed ? ['* FREEZE FRAME'] : []),
      ...(level ? [`* AUDIO LEVEL AT ${this.record(start)} IS ${level.toFixed(2)} DB  (REEL AX ${channel === 'A2' ? 'A2' : 'A1'})`] : []),
    ];
  }
}

export const toEdl = (project: Project, seq: Sequence, pathOf: PathOf): Written => new EdlWriter(project, seq, pathOf).write();
