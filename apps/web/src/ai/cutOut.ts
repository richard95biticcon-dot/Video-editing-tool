/** Cutting out what a clip shows: which seconds of its recording that takes, what somebody clicked on, and what a correction starts from. */
import { applyMap, clicksIn, clicksText, exactFps, invertMap, makeLayer, onFrame, pictureOnCanvas, picturesClicked, secondsToFrames, withSpare, type Asset, type ClickedPicture, type Project, type Range } from '@cutroom/core';
import { getProject, getSequence, type RunOptions } from '../state/project';
import { giveVersion } from '../takes/clip';
import { removeBackground } from './actions';
import { byClick, modelsFor, type MakeOptions, type MakeRequest } from './generate';
import { clipsFor, filmsOf, stretchOf, type For, type Stretch } from './newSound';
import { footage } from './seeing';

/** What a cut-out was made from by clicking on it, if that is still there: more clicks can correct it. */
export function clickedOut({ ai }: Asset, assets: Project['assets']): { source: Asset; points: string; part: Stretch } | null {
  const [source, points] = [assets[ai?.sourceAssetIds?.[0] ?? ''], String(ai?.params?.points ?? '')];
  if (ai?.capability !== 'remove-video-background' || source?.status !== 'ready' || !clicksIn(points).length) return null;
  return { source, points, part: { from: Number(ai.params?.from) || 0, to: Number(ai.params?.to) || source.duration } };
}

/** What a corrected cut-out is called, beside the one that stays: "mug, cut out 2", and after that 3. */
export const nextName = (name: string): string => name.replace(/(?: (\d+))?$/, (_, n?: string) => ` ${Number(n ?? 1) + 1}`);

const join = (...some: Stretch[]): Stretch => ({ from: Math.min(...some.map((s) => s.from)), to: Math.max(...some.map((s) => s.to)) });

/** Seconds. A frozen picture takes none of its film, and no service works on nothing. */
const MOMENT = 0.5;

/**
 * The seconds of a recording to cut out for clips that show these. What was clicked on belongs to them, also when a clip was trimmed since.
 * A service is paid by the second. In the browser a little more costs nothing, and the clips can still be moved and faded. `before`: a cut-out that
 * is corrected keeps what it had.
 */
export function partFor(source: Asset, shown: Stretch, points: string, free: boolean, before?: Stretch): Stretch {
  const all = join(shown, ...picturesClicked(points).flatMap(({ at }) => (at === null ? [] : { from: at, to: at })));
  if (before) return join(before, all);
  if (!free) {
    // From the beginning of the first picture that is shown. A service would leave that one out when its part starts in the middle of it.
    const from = onFrame(all.to > all.from ? all.from : Math.max(0, Math.min(all.from, source.duration - MOMENT)), source);
    return { from, to: all.to > all.from ? all.to : Math.min(source.duration, from + MOMENT) };
  }
  const { start, end } = withSpare({ start: all.from, end: all.to }, source);
  return { from: start, to: end };
}

/** The pictures with clicks that lie in a part of a file. */
export const clicksWithin = (points: string, part: Range | null): ClickedPicture[] => picturesClicked(points).filter(({ at }) => !part || at === null || (at >= part.start && at <= part.end));

/** A click as whoever looks at the timeline gives it: seconds of it, and fractions of the frame from its centre. */
export interface ClickInFrame {
  at: number;
  x: number;
  y: number;
  keep: boolean;
}

/** The same in the picture of the file that a clip shows there. */
export function clicksOn(clipId: string, clicks: readonly ClickInFrame[]): ClickedPicture[] {
  const { clip, track, asset } = footage(clipId);
  const seq = getSequence();
  const pictures = new Map<number | null, ClickedPicture>();
  for (const { at, x, y, keep } of clicks) {
    const layer = makeLayer(clip, track, secondsToFrames(at, seq.fps), seq.fps);
    const second = clip.kind === 'image' ? null : layer.sourceTime;
    const [px, py] = applyMap(invertMap(pictureOnCanvas(layer, asset, seq)), (x + 0.5) * seq.width, (y + 0.5) * seq.height);
    const picture = pictures.get(second) ?? { at: second, clicks: [] };
    picture.clicks.push({ x: px, y: py, meant: keep });
    pictures.set(second, picture);
  }
  return [...pictures.values()];
}

/**
 * Cuts out what a clip shows and puts it in its place. The original stays with the clip as another take. When the clip shows a cut-out that was
 * clicked on already, more clicks correct it everywhere it is shown. `everywhere`: all clips of this recording with one cut-out.
 */
export async function cutOutClip(clipId: string, request: Partial<MakeRequest>, clicks: readonly ClickInFrame[], { run, everywhere = false, ...options }: MakeOptions & { run?: RunOptions; everywhere?: boolean } = {}): Promise<{ made: Asset; clipIds: string[] } | null> {
  const { clip, asset } = footage(clipId);
  const { id: on, fps } = getSequence();
  const before = clickedOut(asset, getProject().assets);
  const source = before?.source ?? asset;
  const film = source.kind === 'video';
  const points = clicksText([...picturesClicked(before?.points ?? ''), ...clicksOn(clipId, clicks)]);
  const modelId = request.modelId ?? (points ? byClick(source.kind) : modelsFor(film ? 'remove-video-background' : 'remove-background').find((m) => m.available)?.id);
  const clips = film && (before || everywhere) ? filmsOf(getSequence(), asset.id) : [clip];
  const shown = stretchOf(clips, exactFps(fps));
  const free = modelsFor('remove-video-background').some((m) => m.id === modelId && m.inBrowser);
  const params = { ...request.params, ...(points ? { points } : {}), ...(film ? partFor(source, shown, points, free, before?.part) : {}) };
  const made = await removeBackground(source.id, { ...(before ? { name: nextName(asset.name) } : {}), ...request, ...(modelId ? { modelId } : {}), params }, options);
  if (!made) return null;
  const where: For = clips.length > 1 ? { ...shown, fps: exactFps(fps), on } : { clipId };
  return { made, clipIds: clipsFor(where, (seq) => filmsOf(seq, asset.id)).filter((id) => giveVersion(id, asset.id, made.id, run) === 'shown') };
}
