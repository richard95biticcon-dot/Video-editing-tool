/** Where the captions of a video stand: one place for all of them, clear of the apps' buttons and of the faces, or on the line where two pictures meet. */
import { titleSize } from './boxes';
import { captionPreset } from './captions';
import { areaFor, captionHeight, keepSafe } from './safe';
import { captionsOf, endWithPicture, lineAt, near, seams, under } from './seams';
import { AIR, covering, freeHeight, thingsAt, type Kind, type Moment } from './standing';
import type { CaptionStyle, Project, Sequence, Track } from './types';
import { clone } from './util';

type Where = Pick<Project, 'assets' | 'sequences' | 'brand' | 'kind' | 'ad' | 'clip'>;

/** At most this many captions are looked at to find a place for all of them. */
const LOOKS = 300;

const tidy = (y: number): number => Math.round(y * 1000) / 1000;
const same = (a: number, b: number): boolean => Math.abs(a - b) < 0.002;

/** How far from the lower edge of a picture its captions end where nothing covers that edge, as a part of its height. */
const LOW = 0.08;
/** Only a video as tall as a phone has the texts and buttons of an app over its lower part. In a feed, square or 4:5, they stand below it, as in a wide one. */
const isOpen = ({ width, height }: Pick<Sequence, 'width' | 'height'>): boolean => width > height * 0.6;
/** From this height down captions of upright video stand below somebody's face, and not over the picture on purpose. */
const BELOW = 0.1;

/** Where a look belongs in a picture of this shape. Its own height is made for a phone held upright. In any other shape captions stand at the bottom, as subtitles do. */
const homeOf = (seq: Sequence, style: CaptionStyle, y: number): number =>
  isOpen(seq) && same(y, captionPreset(style.preset).y) ? 0.5 - LOW - captionHeight(style, seq) / 2 : y;

/** This height, moved out from under the buttons of the apps. The one that is usual for the look means the usual one for this shape. */
export const clearHeight = (project: Where, seq: Sequence, style: CaptionStyle, y = style.y): number =>
  tidy(keepSafe(homeOf(seq, style, y), captionHeight(style, seq), areaFor(project, seq)));

/** The height to wish for in another shape. Below the chin in upright video is the bottom of the others, also for captions that somebody has moved a little. */
export function wishIn(seq: Sequence, was: Pick<Sequence, 'width' | 'height'>, style: CaptionStyle, wish: number): number {
  const usual = captionPreset(style.preset).y;
  return isOpen(seq) && !isOpen(was) && wish >= BELOW && wish < homeOf(seq, style, usual) ? usual : wish;
}

/** Where captions would stand if nothing were in the way. Null when somebody has put them where they are. */
export function captionWish(project: Where, seq: Sequence, { captionStyle: style, captionSeat }: Track): number | null {
  if (!style) return null;
  if (captionSeat && same(style.y, captionSeat.y)) return captionSeat.wish;
  const usual = captionPreset(style.preset).y;
  return (!isOpen(seq) && same(style.y, usual)) || same(style.y, clearHeight(project, seq, style, usual)) ? usual : null;
}

/** Puts all captions there. They go on making way for faces, unless their look was given its place on purpose. */
export function putCaptions(track: Track, wish: number, y: number, kept: boolean = !!track.captionSeat?.kept): void {
  track.captionStyle!.y = tidy(y);
  track.captionSeat = { wish, y: tidy(y), ...(kept ? { kept } : {}) };
}

/** As wide as a look is made, but for the buttons that the apps have at the sides. */
export function clearWidth(project: Where, seq: Sequence, width: number): number {
  const area = areaFor(project, seq);
  return area ? Math.min(width, Math.round((1 - 2 * Math.max(area.left, area.right)) * 1000) / 1000) : width;
}

/** Gives captions the place of the look they have just been given. One that somebody chose for that look is kept; out of the usual one they make way for faces later. */
export function placeLook(project: Where, seq: Sequence, track: Track, chosen = !same(track.captionStyle!.y, captionPreset(track.captionStyle!.preset).y)): void {
  const style = track.captionStyle!;
  style.width = clearWidth(project, seq, style.width);
  putCaptions(track, style.y, clearHeight(project, seq, style), chosen);
}

/** The look of all captions of a track the way others are given it: with the place and the width it was made for where it was only fitted in between faces and buttons, and without the colours of the people. */
export function wornCaptions(project: Where, seq: Sequence, track: Track): CaptionStyle {
  const { speakerColors: _people, ...style } = clone(track.captionStyle!);
  const { width } = captionPreset(style.preset);
  return { ...style, y: captionWish(project, seq, track) ?? style.y, width: style.width === clearWidth(project, seq, width) ? width : style.width };
}

/** Clips that make way for the captions themselves. Arranged cards always do. */
type Yielding = ReadonlySet<string>;

/** What there is to keep clear of while captions are shown, and how large each of them is. */
function momentsOf(project: Where, seq: Sequence, { clips, captionStyle }: Track, yielding: Yielding = new Set(), kinds: readonly Kind[] = ['face', 'words', 'captions', 'logo']): Moment[] {
  const lines = seams(project, seq, seq);
  const shown = clips.filter((c) => c.caption?.words.length && c.enabled && lineAt(lines, c) === undefined);
  const except = new Set([...yielding, ...clips.map((c) => c.id), ...seq.tracks.flatMap((t) => t.clips.flatMap((c) => (c.seat ? c.id : [])))]);
  const every = Math.ceil(shown.length / LOOKS);
  return shown.filter((_, i) => i % every === 0).map((clip) => {
    const { words, style } = clip.caption!;
    const own = { ...captionStyle!, ...style };
    const { width, height } = titleSize({ text: { text: words.map((w) => w.text).join(' '), style: own, width: own.width } }, seq);
    return {
      things: thingsAt(project, seq, Math.floor(clip.start + clip.duration / 2), { kinds, except }),
      size: { width, height: height + 2 * AIR * seq.height },
      weight: clip.duration,
    };
  });
}

const middle = (seq: Sequence, y: number): number => (0.5 + y) * seq.height;

/** Of the time in which captions are shown, how much of it they spend on faces, other words and logos, or only on some of those, 0 to 1. */
export const captionsInTheWay = (project: Where, seq: Sequence, track: Track, y = track.captionStyle!.y, kinds?: readonly Kind[]): number =>
  covering(momentsOf(project, seq, track, undefined, kinds), seq.width / 2, middle(seq, y));

/** The one height for all captions of a track at which they cover faces and other words the least. The nearest to `wish` when there are several. */
export function captionPlace(project: Where, seq: Sequence, track: Track, wish = captionWish(project, seq, track) ?? track.captionStyle!.y, yielding?: Yielding): number {
  const style = track.captionStyle!;
  const [area, half] = [areaFor(project, seq), captionHeight(style, seq) / 2];
  const usual = clearHeight(project, seq, style, wish);
  const [from, to] = [(area?.top ?? 0) + half, 1 - (area?.bottom ?? 0) - half];
  if (from >= to) return usual;
  const [moments, cx] = [momentsOf(project, seq, track, yielding), seq.width / 2];
  const best = tidy(freeHeight(moments, { wish: middle(seq, usual), from: from * seq.height, to: to * seq.height, cx }, seq) / seq.height - 0.5);
  // The label of a person is there for so short a time that a step to the side would not seem worth it. Captions that have made way for one stay there.
  const now = track.captionSeat && same(style.y, track.captionSeat.y) && style.y >= from - 0.501 && style.y <= to - 0.499 ? style.y : best;
  return covering(moments, cx, middle(seq, now)) < covering(moments, cx, middle(seq, best)) - 1e-6 ? now : best;
}

/** Where all captions stand while one picture fills the frame. */
const alone = (project: Where, seq: Sequence, track: Track, wish: number, yielding?: Yielding): number =>
  track.captionSeat?.kept ? clearHeight(project, seq, track.captionStyle!, wish) : captionPlace(project, seq, track, wish, yielding);

/**
 * Gives captions their place. While two pictures are shown they stand on the line between them: anywhere else they would cover a face. Where all
 * of them do, the place they share is moved. Captions that somebody has put somewhere stay there.
 */
export function seatCaptions(project: Where, seq: Sequence, yielding?: Yielding): void {
  const track = captionsOf(seq);
  if (!track) return;
  const [shared, wish, lines] = [track.captionStyle!, captionWish(project, seq, track), seams(project, seq, seq)];
  const spots = track.clips.flatMap((clip) => (clip.caption ? [{ style: clip.caption.style, line: lineAt(lines, clip) }] : []));
  if (lines.length) endWithPicture(track, lines, seq.fps);
  const first = spots[0]!.line;
  if (first !== undefined && spots.every(({ line }) => line !== undefined && near(line, first))) {
    if (wish === null) return;
    putCaptions(track, wish, under(first, shared, seq));
    for (const { style } of spots) delete style.y;
    return;
  }
  for (const { style, line } of spots) if (line !== undefined) style.y = under(line, { ...shared, ...style }, seq);
  if (wish !== null) putCaptions(track, wish, alone(project, seq, track, wish, yielding));
}

/** Takes captions off the lines they were put on, back to where the others are. */
export function freeCaptions(project: Where, seq: Sequence): void {
  const track = captionsOf(seq);
  const lines = seams(project, seq, seq);
  if (!track || !lines.length) return;
  const shared = track.captionStyle!;
  const seated = (style: CaptionStyle, line: number | undefined) => line !== undefined && near(style.y, under(line, style, seq));
  for (const clip of track.clips) if (clip.caption?.style.y !== undefined && seated({ ...shared, ...clip.caption.style }, lineAt(lines, clip))) delete clip.caption.style.y;
  if (seated(shared, lines[0]!.line)) backToUsual(project, seq, track);
}

/** For captions that stood on a line which is not there any more. */
export function backToUsual(project: Where, seq: Sequence, track: Track): void {
  const wish = track.captionSeat?.wish ?? captionPreset(track.captionStyle!.preset).y;
  putCaptions(track, wish, alone(project, seq, track, wish));
}
