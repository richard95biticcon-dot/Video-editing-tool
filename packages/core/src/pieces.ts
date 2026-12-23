/**
 * Shows pieces of one picture in parts of the frame: two people of a wide shot above each other, or the small camera picture of a
 * recording large above its screen.
 */
import { APART } from './floor';
import { clipSize, croppedBox, fitSize, layerBox, type Size } from './layout';
import { STILL } from './motion';
import { findClip, type ClipLocation } from './timeline';
import type { Area, Asset, CameraScreen, Clip, FaceBox, Project, Sequence, Track } from './types';

export interface Point {
  x: number;
  y: number;
}

/** A piece of the picture, and the part of the frame it fills. */
export interface Shown {
  piece: Area;
  part: Area;
}

export const WHOLE: Area = { x: 0, y: 0, width: 1, height: 1 };
/** Shown whole, a screen has to leave the camera at least this much of the frame. */
const LEAST = 0.2;
/** What a camera picture may have around it, as a share of the width: a coloured border, a shadow. */
const BORDER = 0.012;
/** How much larger the screen has to come out before the camera picture may be seen in it a second time. */
const TWICE = 1.35;
/** How tall a face may get in its half of the frame, and the least of the picture that is shown of somebody. */
const FACE = 0.42;
const SOMEBODY = 0.3;

/** What people expect who have not chosen anything. */
export const CAMERA_SCREEN: CameraScreen = { show: 'both', side: 'top', share: 0.4, screen: 'fill' };
/** The same for a camera beside the screen. */
export const BESIDE = 0.32;

export const middleOf = ({ x, y, width, height }: Area): Point => ({ x: x + width / 2, y: y + height / 2 });
const clamp = (n: number, low: number, high: number): number => Math.min(high, Math.max(low, n));
const round = (n: number): number => Math.round(n * 1e6) / 1e6 || 0;
const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.01;

/** The largest piece of `room` with a shape (width divided by height, in pixels), as close to `centre` as the room allows. */
export function largestPiece(room: Area, natural: Size, shape: number, centre: Point = middleOf(room)): Area {
  const wanted = (shape * natural.height) / natural.width;
  const width = Math.min(room.width, room.height * wanted);
  const height = width / wanted;
  return { x: clamp(centre.x - width / 2, room.x, room.x + room.width - width), y: clamp(centre.y - height / 2, room.y, room.y + room.height - height), width, height };
}

/** Fills a part of the frame with a piece of the picture. The clip is turned and scaled around the middle of that piece from then on. */
export function showPiece(clip: Clip, natural: Size, canvas: Size, { piece, part }: Shown): void {
  const { flipX, flipY } = clip.transform;
  // Pieces are meant as filmed. What is cut off is counted on the clip as it is seen.
  const left = flipX ? 1 - piece.x - piece.width : piece.x;
  const top = flipY ? 1 - piece.y - piece.height : piece.y;
  const size = fitSize('contain', natural, canvas);
  const [anchorX, anchorY] = [left + piece.width / 2, top + piece.height / 2];
  const at = middleOf(part);
  for (const path of Object.keys(clip.keyframes)) if (/^(transform|crop)\./.test(path)) delete clip.keyframes[path];
  delete clip.motionLoop;
  clip.fit = 'contain';
  clip.crop = { left: round(left), right: round(1 - left - piece.width), top: round(top), bottom: round(1 - top - piece.height) };
  Object.assign(clip.transform, {
    scale: round((part.width * canvas.width) / (piece.width * size.width)), scaleX: 1, scaleY: 1, rotation: 0, anchorX: round(anchorX), anchorY: round(anchorY),
    x: round(at.x - 0.5 - ((anchorX - 0.5) * size.width) / canvas.width), y: round(at.y - 0.5 - ((anchorY - 0.5) * size.height) / canvas.height),
  });
}

/** The piece of its picture that a clip shows, as filmed. */
export function pieceShown({ crop: { left, right, top, bottom }, transform: { flipX, flipY } }: Clip): Area {
  return { x: flipX ? right : left, y: flipY ? bottom : top, width: 1 - left - right, height: 1 - top - bottom };
}

/** Where a clip is on the frame while nothing moves it, as fractions from the top left. */
export function partOf(clip: Clip, natural: Size, canvas: Size): Area {
  const box = croppedBox(layerBox({ clip, motion: STILL }, clipSize(clip, natural, canvas), canvas), clip.crop);
  return { x: (box.cx - box.width / 2) / canvas.width, y: (box.cy - box.height / 2) / canvas.height, width: box.width / canvas.width, height: box.height / canvas.height };
}

/** The side of the frame that a clip fills with a piece of its picture, when it leaves the other one to somebody else. */
export function sideFilled(clip: Clip, natural: Size, canvas: Size): 'top' | 'bottom' | 'left' | 'right' | null {
  const { left, right, top, bottom } = clip.crop;
  if (clip.fit !== 'contain' || clip.transform.rotation || left + right + top + bottom === 0) return null;
  const { x, y, width, height } = partOf(clip, natural, canvas);
  if (near(width, 1) === near(height, 1)) return null;
  if (near(width, 1)) return near(y, 0) ? 'top' : near(y + height, 1) ? 'bottom' : null;
  return near(x, 0) ? 'left' : near(x + width, 1) ? 'right' : null;
}

/** Where two parts above each other meet, counted like the position of a clip. Null when a clip does not share the frame that way. */
export function seamOf(clip: Clip, natural: Size, canvas: Size): number | null {
  const { x, y, width, height } = partOf(clip, natural, canvas);
  if (!near(x, 0) || !near(width, 1) || near(height, 1)) return null;
  return near(y, 0) ? height - 0.5 : near(y + height, 1) ? y - 0.5 : null;
}

/**
 * Two people of one wide shot, each in a half of the frame: whoever sits on the left above the other, or beside them in a wide
 * frame. `seen` holds both faces, from left to right, at several moments. Null when they sit too close together.
 */
export function eachTheirHalf(seen: readonly (readonly FaceBox[])[], natural: Size, canvas: Size): [Shown, Shown] | null {
  const pairs = seen.filter((faces) => faces.length === 2);
  if (!pairs.length) return null;
  const usual = (i: number, key: 'x' | 'y' | 'h') => pairs.map((p) => p[i]![key]).sort((a, b) => a - b)[Math.floor(pairs.length / 2)]!;
  const apart = usual(1, 'x') - usual(0, 'x');
  if (apart < APART) return null;
  const wide = canvas.width > canvas.height;
  const shape = wide ? canvas.width / 2 / canvas.height : canvas.width / (canvas.height / 2);
  const half = (i: 0 | 1): Shown => {
    // As close as it gets without cutting into the face, so that the other person stays out of the picture.
    const width = Math.min(1, Math.max(apart, SOMEBODY, ((usual(i, 'h') / FACE) * shape * natural.height) / natural.width));
    const height = Math.min(1, (width * natural.width) / natural.height / shape);
    // Eyes belong above the middle.
    const [x, y] = [usual(i, 'x'), usual(i, 'y') + height * 0.08];
    const room = { x: clamp(x - width / 2, 0, 1 - width), y: clamp(y - height / 2, 0, 1 - height), width, height };
    return { piece: largestPiece(room, natural, shape, { x, y }), part: wide ? { x: i / 2, y: 0, width: 0.5, height: 1 } : { x: 0, y: i / 2, width: 1, height: 0.5 } };
  };
  return [half(0), half(1)];
}

/** The picture without the camera's corner and its border: whichever side of it leaves the most for a part of this shape. */
function besides(camera: Area, natural: Size, shape: number, focus: Point): Area {
  const [across, down] = [BORDER, (BORDER * natural.width) / natural.height];
  const [left, right, above, below] = [camera.x - across, camera.x + camera.width + across, camera.y - down, camera.y + camera.height + down];
  const rooms: Area[] = [
    { x: 0, y: 0, width: left, height: 1 }, { x: right, y: 0, width: 1 - right, height: 1 },
    { x: 0, y: 0, width: 1, height: above }, { x: 0, y: below, width: 1, height: 1 - below },
  ];
  const all = largestPiece(WHOLE, natural, shape, focus);
  const far = (piece: Area) => Math.hypot(middleOf(piece).x - focus.x, middleOf(piece).y - focus.y);
  const free = rooms.filter((r) => r.width > 0.01 && r.height > 0.01).map((r) => largestPiece(r, natural, shape, focus)).sort((a, b) => (Math.abs(a.width - b.width) > 0.01 ? b.width - a.width : far(a) - far(b)))[0];
  return free && all.width < free.width * TWICE ? free : all;
}

/**
 * How a recording of a screen with a small camera picture in it is shown: which piece of it goes where. `face` is where the person sits
 * in the recording, `loose` says that the screen does not fill its part.
 */
export function cameraAndScreen(camera: Area, natural: Size, canvas: Size, look: CameraScreen, face?: Point): { camera?: Shown; screen?: Shown; loose: boolean } {
  const shapeOf = (part: Area) => (part.width * canvas.width) / (part.height * canvas.height);
  const person = (part: Area): Shown => ({ part, piece: largestPiece(camera, natural, shapeOf(part), face) });
  const focus = look.focus ?? { x: 0.5, y: 0.5 };
  const own = natural.width / natural.height;
  /** All of the screen inside a part, in the middle of it. */
  const inside = (part: Area): Shown => {
    const [width, height] = [Math.min(part.width, (part.height * own) / shapeOf(WHOLE)), Math.min(part.height, (part.width * shapeOf(WHOLE)) / own)];
    return { piece: WHOLE, part: { x: middleOf(part).x - width / 2, y: middleOf(part).y - height / 2, width, height } };
  };
  if (look.show === 'camera') return { camera: person(WHOLE), loose: false };
  if (look.show === 'screen') return look.screen === 'whole' ? { screen: inside(WHOLE), loose: Math.abs(Math.log(own / shapeOf(WHOLE))) > 0.01 } : { screen: { part: WHOLE, piece: besides(camera, natural, shapeOf(WHOLE), focus) }, loose: false };

  const stacked = look.side === 'top' || look.side === 'bottom';
  const pixels = stacked ? canvas.height : canvas.width;
  // Shown whole, the screen takes what its shape needs, and the camera gets what is left.
  const left = 1 - (stacked ? shapeOf(WHOLE) / own : own / shapeOf(WHOLE));
  const fits = look.screen === 'whole' && left >= LEAST;
  // On a whole pixel. The screen may lie a little under the camera, but no line of the background may show between them.
  const share = (fits ? Math.ceil(left * pixels) : Math.round(look.share * pixels)) / pixels;
  const [first, second]: [Area, Area] = stacked
    ? [{ x: 0, y: 0, width: 1, height: share }, { x: 0, y: share, width: 1, height: 1 - share }]
    : [{ x: 0, y: 0, width: share, height: 1 }, { x: share, y: 0, width: 1 - share, height: 1 }];
  const flipped = look.side === 'bottom' || look.side === 'right';
  const place = (part: Area): Area => (flipped ? { ...part, x: 1 - part.x - part.width, y: 1 - part.y - part.height } : part);
  const [mine, screens] = [place(first), place(second)];
  if (look.screen === 'whole') return { camera: person(mine), screen: fits ? { piece: WHOLE, part: screens } : inside(screens), loose: !fits };
  return { camera: person(mine), screen: { part: screens, piece: besides(camera, natural, shapeOf(screens), focus) }, loose: false };
}

// ---------------------------------------------------------------------------------------------------------------------
// On a timeline

const twins = (a: Clip, b: Clip): boolean => a !== b && a.assetId === b.assetId && a.start === b.start && a.duration === b.duration && a.sourceIn === b.sourceIn;

/** A clip and the one that shows another piece of the same moment, by which of them lies below. */
export function bothParts(seq: Sequence, at: ClipLocation): { base: ClipLocation; over: ClipLocation | null } {
  const videos = seq.tracks.filter((t) => t.kind === 'video');
  for (const track of at.clip.linkId ? videos : []) {
    const index = track.clips.findIndex((c) => c.linkId === at.clip.linkId && twins(c, at.clip));
    if (index < 0) continue;
    const other = { clip: track.clips[index]!, track, index };
    return videos.indexOf(track) < videos.indexOf(at.track) ? { base: other, over: at } : { base: at, over: other };
  }
  return { base: at, over: null };
}

/** Where the person usually sits in the camera picture, once faces were looked for. */
export function faceIn({ faces }: Pick<Asset, 'faces'>, camera: Area): Point | undefined {
  const found = (faces?.samples ?? []).flatMap((boxes) => boxes.find((b) => b.x > camera.x && b.x < camera.x + camera.width && b.y > camera.y && b.y < camera.y + camera.height) ?? []);
  if (found.length < 3) return undefined;
  const usual = (axis: 'x' | 'y') => found.map((b) => b[axis]).sort((a, b) => a - b)[Math.floor(found.length / 2)]!;
  // Eyes belong above the middle.
  return { x: usual('x'), y: usual('y') + camera.height * 0.06 };
}

const within = ({ x, y }: Point, area: Area): boolean => x > area.x && x < area.x + area.width && y > area.y && y < area.y + area.height;

/** Whether a clip of a recording with a camera picture shows only that picture, or only the screen. Null when it is not cut to either. */
export function halfShown(clip: Clip, inset: Area | undefined): 'camera' | 'screen' | null {
  const piece = pieceShown(clip);
  if (!inset || clip.fit !== 'contain' || (near(piece.width, 1) && near(piece.height, 1))) return null;
  return within(middleOf(piece), inset) ? 'camera' : 'screen';
}

const lies = (piece: Area, area: Area): boolean =>
  piece.x > area.x - 0.01 && piece.y > area.y - 0.01 && piece.x + piece.width < area.x + area.width + 0.01 && piece.y + piece.height < area.y + area.height + 0.01;

/** How a clip shows a recording with a camera picture now. Null when it was framed in some other way, such as two people above each other. */
export function cameraScreenOf(seq: Sequence, at: ClipLocation, asset: Asset): CameraScreen | null {
  const { base, over } = bothParts(seq, at);
  if (!asset.inset || base.clip.fit !== 'contain' || base.clip.transform.rotation || (over && !lies(pieceShown(over.clip), asset.inset))) return null;
  const half = halfShown(base.clip, asset.inset);
  const look = { screen: half ? 'fill' : 'whole', ...(half === 'screen' ? { focus: middleOf(pieceShown(base.clip)) } : {}) } as const;
  if (over) {
    const part = partOf(over.clip, asset, seq);
    if (near(part.width, 1)) return { show: 'both', side: near(part.y, 0) ? 'top' : 'bottom', share: part.height, ...look };
    return near(part.height, 1) ? { show: 'both', side: near(part.x, 0) ? 'left' : 'right', share: part.width, ...look } : null;
  }
  const part = partOf(base.clip, asset, seq);
  return half && near(part.width, 1) && near(part.height, 1) ? { ...CAMERA_SCREEN, show: half, ...look } : null;
}

/** Puts the pieces of a recording on the clips that show it. `over` is the camera when both are shown. */
export function layOut(asset: Asset & { inset: Area }, canvas: Size, look: CameraScreen, base: Clip, over: Clip | null): void {
  const { camera, screen, loose } = cameraAndScreen(asset.inset, asset, canvas, look, faceIn(asset, asset.inset));
  showPiece(base, asset, canvas, (screen ?? camera)!);
  base.backdrop = { ...base.backdrop, ...(loose ? { type: 'blur', blur: 70, dim: 0.35 } : { type: 'none' }) };
  if (!over || !camera) return;
  showPiece(over, asset, canvas, camera);
  over.backdrop = { ...over.backdrop, type: 'none' };
}

const alike = (a: Area, b: Area | undefined): boolean => !!b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

/** Remembers where the camera picture is in a recording. Clips on these tracks that showed it, or the screen without it, do so in the new place. */
export function markInset(seq: Sequence, tracks: readonly Track[], asset: Asset, inset: Area): void {
  if (alike(inset, asset.inset)) return;
  const clips = asset.inset ? tracks.flatMap((track) => track.clips.flatMap((clip, index) => (clip.kind === 'video' && clip.assetId === asset.id ? [{ clip, track, index }] : []))) : [];
  const looks = clips.flatMap((at) => {
    const { base, over } = bothParts(seq, at);
    const look = base.clip === at.clip ? cameraScreenOf(seq, at, asset) : null;
    return look ? [{ look, base: base.clip, over: over?.clip ?? null }] : [];
  });
  asset.inset = inset;
  for (const { look, base, over } of looks) layOut(asset as Asset & { inset: Area }, seq, look, base, over);
}

/** The same look in a frame it was not chosen for: side by side in a wide one, above each other in any other. */
export const turned = (look: CameraScreen, canvas: Size): CameraScreen => {
  const beside = look.side === 'left' || look.side === 'right';
  if (look.show !== 'both' || beside === canvas.width > canvas.height) return look;
  return { ...look, side: beside ? 'top' : 'right', share: beside ? CAMERA_SCREEN.share : BESIDE };
};

/** Fits what filled parts of a frame of another shape into this one: the same person or screen, about as large, in the same part. */
export function refitPieces(seq: Sequence, clips: readonly Clip[], assets: Project['assets'], was: Size): void {
  const before = { ...seq, width: was.width, height: was.height };
  const done = new Set<string>();
  // All of them are looked at before any is changed: the two halves of a recording are read together.
  const looks = clips.flatMap((clip) => {
    const at = clip.fit === 'contain' ? findClip(seq, clip.id) : null;
    const asset = clip.assetId ? assets[clip.assetId] : undefined;
    return at && asset?.width && asset.height ? [{ at, asset, look: cameraScreenOf(before, at, asset) }] : [];
  });
  for (const { at, asset, look } of looks) {
    if (done.has(at.clip.id)) continue;
    if (look) {
      const { base, over } = bothParts(seq, at);
      layOut(asset as Asset & { inset: Area }, seq, turned(look, seq), base.clip, over?.clip ?? null);
      for (const id of [base.clip.id, over?.clip.id]) if (id) done.add(id);
      continue;
    }
    const [piece, before] = [pieceShown(at.clip), partOf(at.clip, asset, was)];
    const fills = [near(before.x, 0), near(before.y, 0), near(before.x + before.width, 1), near(before.y + before.height, 1)].filter(Boolean).length > 2;
    if (!fills || (near(piece.width, 1) && near(piece.height, 1))) continue;
    // Two people above each other stand beside each other in a wide frame.
    const turn = was.width > was.height !== seq.width > seq.height && bothParts(seq, at).over;
    const part = turn ? { x: before.y, y: before.x, width: before.height, height: before.width } : before;
    const shape = (part.width * seq.width) / (part.height * seq.height);
    const width = Math.min(1, Math.sqrt(piece.width * asset.width * piece.height * asset.height * shape) / asset.width);
    const height = Math.min(1, (width * asset.width) / shape / asset.height);
    const { x, y } = middleOf(piece);
    const room = { x: clamp(x - width / 2, 0, 1 - width), y: clamp(y - height / 2, 0, 1 - height), width, height };
    showPiece(at.clip, asset, seq, { piece: largestPiece(room, asset, shape, { x, y }), part });
  }
}
