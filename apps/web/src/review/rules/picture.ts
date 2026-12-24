/** What people look at: is there always something, does it move, is it sharp? */
import { PLACED, SCRAP, clipEnd, clipSize, halfShown, handles, hiddenBetween, hides, jumpsToHide, motionPreset, overlap, roughBox, subtractRanges, type Asset, type Clip } from '@cutroom/core';
import type { Edit } from '../../state/project';
import { during, speaks, tracksOf, type Context, type Placed, type Rule } from '../context';
import type { Finding } from '../finding';
import { lasts, quote } from '../say';

const isPicture = ({ clip }: Placed): boolean => clip.kind !== 'caption' && clip.kind !== 'adjustment';
/** Written or drawn on top of the picture. */
export const isDrawn = ({ clip }: Placed): boolean => clip.kind === 'text' || clip.kind === 'shape' || clip.kind === 'card';

/** Whether nothing below this clip can be seen. */
export function fillsFrame({ clip }: Pick<Placed, 'clip'>, c: Pick<Context, 'project'>): boolean {
  const { transform: t, crop } = clip;
  const asset = clip.assetId ? c.project.assets[clip.assetId] : undefined;
  const whole = clip.opacity === 1 && clip.blend === 'normal' && clip.mask.shape === 'none' && !clip.key.enabled && !Object.keys(clip.keyframes).length;
  const large = t.scale >= 1 && t.scaleX >= 1 && t.scaleY >= 1 && !t.x && !t.y && !t.rotation && !crop.left && !crop.right && !crop.top && !crop.bottom;
  if (!whole || !large) return false;
  return clip.kind === 'solid' || ((clip.kind === 'video' || clip.kind === 'image') && !asset?.hasAlpha && (clip.fit !== 'contain' || clip.backdrop.type !== 'none') && clip.fit !== 'none');
}

/** The pictures in a stretch of frames that can really be seen, bottom to top. */
export function visible(c: Context, start: number, end: number): Placed[] {
  const layers = during(c.shown.filter(isPicture), start, end);
  const base = layers.findLastIndex((p) => p.clip.start <= start && clipEnd(p.clip) >= end && fillsFrame(p, c));
  return layers.slice(Math.max(0, base));
}

/** Whether a picture can be seen at some moment, and not only what lies over it. */
export function comesThrough(c: Context, clip: Clip): boolean {
  const [start, end] = [clip.start, clipEnd(clip)];
  const edges = [...new Set([start, end, ...during(c.shown, start, end).flatMap((p) => [p.clip.start, clipEnd(p.clip)])])].filter((f) => f >= start && f <= end).sort((a, b) => a - b);
  return edges.slice(1).some((until, i) => visible(c, edges[i]!, until).some((p) => p.clip === clip));
}

/** Stretches a neighbour over a stretch, when it has the footage and the room. */
function cover(c: Context, start: number, end: number, { without, among = c.shown }: { without?: Clip; among?: readonly Placed[] } = {}): Edit | null {
  const pictures = among.filter((p) => isPicture(p) && p.clip !== without && !isDrawn(p) && !p.track.locked);
  const room = ({ clip }: Placed) => handles(clip, clip.assetId ? c.project.assets[clip.assetId] : undefined, c.seq.fps);
  const free = ({ clip, track }: Placed) => during(track.clips.map((other) => ({ clip: other, track })), start, end).every((p) => p.clip === clip || p.clip === without);
  const before = pictures.findLast((p) => clipEnd(p.clip) === start && room(p).tail >= end - start && free(p));
  if (before) return { name: 'trim_clip', input: { clipId: before.clip.id, end: c.seconds(end) } };
  const after = pictures.findLast((p) => p.clip.start === end && room(p).head >= end - start && free(p));
  return after ? { name: 'trim_clip', input: { clipId: after.clip.id, start: c.seconds(start) } } : null;
}

/** Takes an empty stretch out of the edit. Time is only cut where nobody speaks. */
function repair(c: Context, start: number, end: number): Pick<Finding, 'fix'> {
  const last = end === c.end;
  const behind = c.seq.tracks.filter((t) => t.clips.some((clip) => clipEnd(clip) > start));
  if (!speaks(c, start, end) && !behind.some((t) => t.locked)) return c.fix(last ? 'End with the picture' : 'Close the gap', [{ name: 'delete_ranges', input: { ranges: [{ start: c.seconds(start), end: c.seconds(end) }], includeMusic: last } }]);
  const stretched = cover(c, start, end);
  return stretched ? c.fix('Stretch a clip over it', [stretched]) : {};
}

const gaps: Rule = (c) => {
  const pictures = c.shown.filter(isPicture);
  if (!pictures.length) return [{ id: 'no-picture', severity: 'problem', area: 'picture', title: 'There is no picture', detail: 'Only sound over an empty screen would be exported. Add footage, or export the sound on its own.', at: 0 }];
  return subtractRanges([{ start: 0, end: c.end }], pictures.map(({ clip }) => ({ start: clip.start, end: clipEnd(clip) }))).map(({ start, end }): Finding => {
    const base = { severity: 'problem' as const, area: 'picture' as const, at: c.seconds(start), ...repair(c, start, end) };
    const length = lasts(c.seconds(end - start));
    const advice = base.fix ? '' : ' Put footage over it.';
    if (end === c.end) return { ...base, id: 'gap:end', title: 'The picture ends before the sound', detail: `The last ${length} have nothing to look at.${advice}` };
    return { ...base, id: `gap:${start}`, title: 'Nothing on screen', detail: `${start ? 'The screen is empty' : 'The video opens on an empty screen'} for ${length}${speaks(c, start, end) ? ' while someone speaks' : ''}.${advice}` };
  });
};

/** Clips of a frame or two are leftovers from cutting. They show up as a flash. */
const scraps: Rule = (c) => c.shown.filter((p) => p.clip.duration <= SCRAP && (p.clip.kind === 'video' || p.clip.kind === 'image') && visible(c, p.clip.start, clipEnd(p.clip)).includes(p)).map(({ clip, track }) => {
  const stretched = cover(c, clip.start, clipEnd(clip), { without: clip });
  return {
    id: `scrap:${clip.id}`, severity: 'problem', area: 'picture', title: 'A leftover piece flashes by', at: c.seconds(clip.start), clipIds: [clip.id],
    detail: `${quote(clip.name)} is on screen for ${clip.duration === 1 ? 'a single frame' : `${clip.duration} frames`}, which looks like a mistake.`,
    ...c.fix('Remove it', [{ name: 'delete_clips', input: { clipIds: [clip.id], ripple: stretched ? 'none' : 'all' } }, ...(stretched ? [stretched] : [])], [track]),
  };
});

/** Seconds. Nobody means a shot to be seen for only so long when there is more of it. */
const FLASH = 0.2;

/** What lies over the film begins or ends a moment beside a cut, and the shot under it flashes up between the two. */
const flashes: Rule = (c) => {
  const { width, height } = c.seq;
  const frame = { cx: width / 2, cy: height / 2, width, height, rotation: 0 };
  // One that was moved a little hides what is below it all the same.
  const covers = (p: Placed): boolean => {
    if (fillsFrame(p, c)) return true;
    const box = hides(p.clip, c.project.assets) && p.clip.mask.shape === 'none' && !p.clip.key.enabled ? roughBox(c.project, c.seq, p.clip) : null;
    return !!box && box.width * box.height > width * height * 0.9 && overlap(box, frame) > 0.95;
  };
  const pictures = c.shown.filter((p) => isPicture(p) && !isDrawn(p));
  const edges = [...new Set(pictures.flatMap(({ clip }) => [clip.start, clipEnd(clip)]))].sort((a, b) => a - b);
  /** The picture that hides all others in a stretch, and those above it. */
  const seenIn = (start: number, end: number): Placed[] => {
    const layers = during(pictures, start, end);
    const at = layers.findLastIndex((p) => p.clip.start <= start && clipEnd(p.clip) >= end && covers(p));
    return at < 0 ? [] : layers.slice(at);
  };
  return edges.flatMap((start, i): Finding[] => {
    for (let j = i + 1; j < edges.length && edges[j]! - start <= FLASH * c.rate; j++) {
      const end = edges[j]!;
      const [seen, ...above] = seenIn(start, end);
      const [before, after] = [seenIn(start - 1, start)[0], seenIn(end, end + 1)[0]];
      if (!seen || seen.clip.duration <= end - start || seen.clip === before?.clip || seen.clip === after?.clip || above.some(covers) || (start && !before) || (end < c.end && !after)) continue;
      const [first, last] = [before, after].map((p) => (p && p.track !== seen.track ? p : undefined));
      if (!first && !last) continue;
      const frames = end - start > 1 ? `${end - start} frames` : 'a frame';
      const under = quote(seen.clip.name);
      const stretched = cover(c, start, end, { among: [first, last].flatMap((p) => p ?? []) });
      return [{
        id: `flash:${start}`, severity: 'problem', area: 'picture', title: 'A shot flashes up for a moment', at: c.seconds(start), clipIds: [seen, first, last].flatMap((p) => p?.clip.id ?? []),
        detail: first && last ? `${quote(first.clip.name)} ends ${frames} before ${quote(last.clip.name)} begins, so ${under} is seen between them.`
          : first ? `${quote(first.clip.name)} ends ${frames} before the ${after ? 'cut' : 'end of the video'}, so ${under} is seen again for a moment.`
            : `${quote(last!.clip.name)} begins ${frames} after the ${before ? 'cut' : 'beginning of the video'}, so ${under} is seen for a moment first.`,
        ...(stretched ? c.fix('Stretch a clip over it', [stretched]) : first && last ? {} : cutMoved(c, before, seen, after, end - start)),
      }];
    }
    return [];
  });
};

/** The cut under what lies over the film goes to where that begins or ends, when the shot beside it has more to show. */
function cutMoved(c: Context, before: Placed | undefined, seen: Placed, after: Placed | undefined, frames: number): Pick<Finding, 'fix'> {
  const room = ({ clip }: Placed) => handles(clip, clip.assetId ? c.project.assets[clip.assetId] : undefined, c.seq.fps);
  const [clip, by] = before?.track === seen.track && room(before).tail >= frames ? [seen.clip, frames] : after?.track === seen.track && room(after).head >= frames ? [after.clip, -frames] : [];
  return clip && by ? c.fix('Move the cut there', [{ name: 'roll_edit', input: { clipId: clip.id, by: c.seconds(by), alone: true } }], [seen.track]) : {};
}

/** A part of the talk was cut out and the same camera goes on, though another one ran beside it. One fix hides them all, because one hidden jump often hides the next. */
const cameraJumps: Rule = (c) => {
  const seen = jumpsToHide(c.project, c.seq, c.transcripts).filter(({ from, to, hidden }) => !hidden && visible(c, to.start - 1, to.start).some((p) => p.clip.id === from.id) && visible(c, to.start, to.start + 1).some((p) => p.clip.id === to.id));
  const [first] = seen;
  if (!first) return [];
  const where = seen.length > 1 ? `At ${seen.length} places a part of the talk is missing` : `A part of the talk is missing here (${lasts(first.missing)})`;
  return [{
    id: 'camera-jumps', severity: 'tip', area: 'picture', title: 'The picture jumps where something was cut out', at: c.seconds(first.to.start), clipIds: seen.map(({ to }) => to.id),
    detail: `${where} and the same camera goes on, so people see the cut. Another camera hides ${seen.length > 1 ? 'them' : 'it'}.`,
    ...c.fix('Show another camera', [{ name: 'cover_jumps', input: {} }], c.seq.tracks.filter((t) => t.clips.some((clip) => seen.some(({ to }) => to.id === clip.id)))),
  }];
};

// ---------------------------------------------------------------------------------------------------------------------
// Movement

/** Seconds a picture may stand still before thumbs move on. */
export const STILL = { tip: 3.5, problem: 5 };
const SHOT = { ad: 10, other: 14 };

/** Graphics on which one thing happens after the other. */
const LIVELY: ReadonlySet<string> = new Set(['chat', 'checklist', 'countdown', 'search', 'wave']);

export const moves = ({ clip }: Placed): boolean =>
  clip.kind === 'sequence' || LIVELY.has(clip.card?.template ?? '') || (!!clip.motionLoop && clip.motionLoop.id !== 'punch-in' && !!motionPreset(clip.motionLoop.id)) || Object.keys(clip.keyframes).some((path) => /^(transform|crop|opacity|mask|effects)/.test(path));

const films = ({ clip }: Placed): boolean => clip.kind === 'video' && (clip.speed !== 0 || !!clip.ramp?.length);

/** Frames at which the picture changes by itself: every cut, everything that appears or goes, and cuts inside the footage. */
function changes(c: Context): number[] {
  const at = new Set([0, c.end]);
  for (const p of c.shown.filter(isPicture)) {
    at.add(p.clip.start).add(clipEnd(p.clip));
    const asset = p.clip.assetId ? c.project.assets[p.clip.assetId] : undefined;
    for (const scene of asset?.scenes ?? []) {
      const frame = c.frameOf(p.clip, scene);
      if (frame !== null) at.add(frame);
    }
  }
  return [...at].filter((frame) => frame >= 0 && frame <= c.end).sort((a, b) => a - b);
}

/** Words are heard in a shot: in its own sound, or in that of a recorder which is tied to the camera. */
function isTalking(c: Context, { id, linkId }: Clip): boolean {
  const voices = new Set(c.heard.flatMap(({ clip }) => (clip.id === id || (linkId && clip.linkId === linkId) ? clip.id : [])));
  return c.words.some((w) => voices.has(w.clipId));
}

/** Words on a colour. At the end of a video that is a card with logo and offer: people read it, so it may stand longer than a picture they look at. */
const isCard = (layers: readonly Placed[]): boolean => layers.some(({ clip }) => clip.kind === 'solid') && layers.some(({ clip }) => clip.text);

const standstill: Rule = (c) => {
  if (!c.short) return [];
  const edges = changes(c);
  return edges.slice(1).flatMap((end, i): Finding[] => {
    const start = edges[i]!;
    const length = c.seconds(end - start);
    const layers = visible(c, start, end);
    if (!layers.length || layers.some(moves)) return [];
    const base = { area: 'picture' as const, at: c.seconds(start) };
    const film = layers.findLast(films);
    if (film) {
      const { clip, track } = film;
      const talks = isTalking(c, clip);
      const known = talks || !!c.project.assets[clip.assetId ?? '']?.scenes;
      if (!known || length <= (c.ad ? SHOT.ad : SHOT.other)) return [];
      return [{
        ...base, id: `static:${clip.id}:${start}`, severity: 'tip', title: 'One shot runs for a long time', clipIds: [clip.id],
        detail: `Nothing changes for ${lasts(length)}. Cut to other footage, or change the size of the shot between sentences.`,
        ...c.fix(talks ? 'Zoom in between sentences' : 'Add a slow zoom', [talks ? { name: 'punch_ins', input: { clipIds: [clip.id], splitSentences: true } } : { name: 'set_motion', input: { clipIds: [clip.id], loop: { id: 'push-in' } } }], [track]),
      }];
    }
    if (length <= (start && end === c.end && isCard(layers) ? STILL.problem : STILL.tip)) return [];
    const subject = layers.findLast(({ clip }) => clip.kind === 'image') ?? layers.findLast(({ clip }) => clip.kind === 'text' || clip.kind === 'card');
    return [{
      ...base, id: `static:${subject?.clip.id ?? 'card'}:${start}`, severity: length > STILL.problem ? 'problem' : 'tip', title: 'The picture stands still',
      detail: `A still picture stays for ${lasts(length)}. Give it movement, or make it shorter.`,
      ...(subject ? { clipIds: [subject.clip.id], ...c.fix('Add a slow zoom', [{ name: 'set_motion', input: { clipIds: [subject.clip.id], loop: { id: 'push-in' } } }], [subject.track]) } : {}),
    }];
  });
};

// ---------------------------------------------------------------------------------------------------------------------
// Privacy

/** A face or a number plate is hidden for as long as it was followed. A clip that was made longer later shows more. */
const uncovered: Rule = (c) => c.shown.flatMap(({ clip }) => clip.effects.flatMap((effect): Finding[] => {
  const { to, before, after } = hiddenBetween(clip, effect.id);
  if (!PLACED.has(effect.type) || !effect.enabled || !(before || after)) return [];
  const hides = effect.type === 'spot';
  return [{
    id: `uncovered:${clip.id}:${effect.id}`, severity: hides ? 'problem' : 'tip', area: 'picture', title: hides ? 'Something hidden may show again' : 'A correction stays behind', at: c.seconds(clip.start + (before ? 0 : to)), clipIds: [clip.id],
    detail: `${quote(clip.name)} was made longer after something in it was ${hides ? 'hidden' : 'corrected'}. From here it is not followed. Select the clip, and press Follow the rest under Follow and steady in the Inspector.`,
  }];
}));

// ---------------------------------------------------------------------------------------------------------------------
// Sharpness

/** Output pixels per source pixel. HD footage filling an upright frame is at 1.8 and still looks fine. */
const SOFT = { tip: 2, problem: 3 };

const enlarged: Rule = (c) => {
  /** By file. The small camera picture in a recording counts on its own: it has far fewer pixels, and nobody expects it to be sharp. */
  const worst = new Map<string, { asset: Asset; camera: boolean; factor: number; plain: number; at: number; uses: Placed[] }>();
  for (const p of c.shown) {
    const { clip } = p;
    const asset = clip.assetId ? c.project.assets[clip.assetId] : undefined;
    if (!asset?.width || !asset.height || asset.mime.includes('svg') || (clip.kind !== 'video' && clip.kind !== 'image')) continue;
    const { transform: t } = clip;
    const plain = (clipSize(clip, asset, c.seq).width / asset.width) * Math.max(t.scaleX, t.scaleY);
    const factor = plain * Math.max(t.scale, ...(clip.keyframes['transform.scale'] ?? []).map((k) => k.v));
    if (factor <= SOFT.tip) continue;
    const camera = halfShown(clip, asset.inset) === 'camera';
    const id = camera ? `${asset.id}:camera` : asset.id;
    const known = worst.get(id);
    if (!known) worst.set(id, { asset, camera, factor, plain, at: clip.start, uses: [p] });
    else worst.set(id, { ...known, factor: Math.max(known.factor, factor), plain: Math.max(known.plain, plain), at: Math.min(known.at, clip.start), uses: [...known.uses, p] });
  }
  return [...worst].map(([id, { asset, camera, factor, plain, at, uses }]): Finding => {
    const base = { id: `soft:${id}`, area: 'picture' as const, at: c.seconds(at), clipIds: uses.map(({ clip }) => clip.id) };
    if (camera) {
      return {
        ...base, severity: 'tip', title: 'The camera picture is small',
        detail: `In ${quote(asset.name)} it is only ${Math.round(asset.inset!.width * asset.width)} pixels wide, and it is shown ${factor.toFixed(1)} times as large, so it looks soft. Give it less of the frame, or make it larger in the next recording.`,
      };
    }
    // Pieces that were cut out to fill a part of the frame would no longer fill it.
    const zoomed = uses.filter(({ clip }) => clip.transform.scale > 1 && !clip.keyframes['transform.scale'] && !Object.values(clip.crop).some((side) => side > 0.01));
    return {
      ...base, severity: factor > SOFT.problem ? 'problem' : 'tip', title: 'A picture is stretched beyond its size',
      detail: `${quote(asset.name)} has ${asset.width} x ${asset.height} pixels and is shown ${factor.toFixed(1)} times as large, so it will look soft. Use a larger original, or show it smaller.`,
      ...(plain <= SOFT.tip && zoomed.length === uses.length ? c.fix('Take the zoom out', [{ name: 'set_clip', input: { clipIds: zoomed.map(({ clip }) => clip.id), scale: 1 } }], tracksOf(zoomed)) : {}),
    };
  });
};

export const pictureRules: Rule[] = [gaps, scraps, flashes, cameraJumps, standstill, uncovered, enlarged];
