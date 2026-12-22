/** Recordings of a screen and of the person who speaks over it, laid out so that both are seen. */
import { z } from 'zod';
import { fitSize, refScale, type Size } from '../layout';
import { exactFps } from '../time';
import { clipEnd } from '../timeline';
import type { Asset, Clip, Sequence } from '../types';
import { command, CommandError } from './define';
import { clipFromAsset, putClip } from './edit';
import { at } from './schemas';

/** How much of the frame a camera in a corner takes, along the side it fills first. */
const IN_CORNER = 0.28;
/** Distance to the edges of the frame, in reference pixels. */
const MARGIN = 36;
/** A screen that takes more of an upright frame than this leaves too little room for a face below it. */
const MOST_SCREEN = 0.6;
/** Files that began together also ended together. What one has more than the other below this many seconds is only the time it took to stop. */
const SAME_END = 1;

const round = (n: number): number => Math.round(n * 10_000) / 10_000;

/** Shows a clip in a part of the frame, cutting off what does not fit. `x` and `y` are the centre of that part. */
function fill(clip: Clip, natural: Size, canvas: Size, part: Size & { x: number; y: number }): void {
  const base = fitSize('contain', natural, canvas);
  const [shape, wanted] = [natural.width / natural.height, part.width / part.height];
  const [wide, high] = [Math.min(1, wanted / shape), Math.min(1, shape / wanted)];
  clip.fit = 'contain';
  clip.crop = { left: round((1 - wide) / 2), right: round((1 - wide) / 2), top: round((1 - high) / 2), bottom: round((1 - high) / 2) };
  Object.assign(clip.transform, { scale: round(part.width / (base.width * wide)), x: round(part.x), y: round(part.y) });
}

/** The screen fills the frame with the camera in a corner of it. In an upright frame a wide screen goes to the top and the camera fills the rest. */
function arrange(seq: Sequence, screen: { clip: Clip; asset: Asset }, camera: { clip: Clip; asset: Asset }, corner: string): void {
  const shown = fitSize('contain', screen.asset, seq);
  screen.clip.fit = 'contain';
  const top = shown.height / seq.height;
  if (seq.height > seq.width && top <= MOST_SCREEN) {
    screen.clip.transform.y = round(top / 2 - 0.5);
    fill(camera.clip, camera.asset, seq, { width: seq.width, height: seq.height - shown.height, x: 0, y: top / 2 });
    return;
  }
  const [vertical, side] = corner.split('-');
  const size = fitSize('contain', camera.asset, seq);
  const [width, height] = [(size.width * IN_CORNER) / seq.width, (size.height * IN_CORNER) / seq.height];
  const margin = MARGIN * refScale(seq);
  camera.clip.fit = 'contain';
  Object.assign(camera.clip.transform, {
    scale: IN_CORNER,
    x: round((0.5 - width / 2 - margin / seq.width) * (side === 'left' ? -1 : 1)),
    y: round((0.5 - height / 2 - margin / seq.height) * (vertical === 'top' ? -1 : 1)),
  });
  camera.clip.radius = 24;
}

export const recordCommands = [
  command({
    name: 'add_recording', title: 'Add recording', group: 'edit',
    description: 'Puts two files that were recorded at the same time on the timeline, in step and linked, so that they are moved, trimmed and split as one: a screen on the main track and the camera above it. The camera sits in a corner; in an upright frame it fills the part below the screen. Both stay ordinary clips.',
    input: z.object({
      screenAssetId: z.string(),
      cameraAssetId: z.string(),
      delay: z.number().min(-60).max(60).default(0).describe('Seconds by which the camera began later than the screen; negative when it began earlier.'),
      at: at.optional().describe('Timeline seconds. Left out: after the last clip on the main track.'),
      mode: z.enum(['insert', 'overwrite']).default('insert').describe('What happens to clips that are at "at" already: insert pushes them later, overwrite replaces them.'),
      corner: z.enum(['bottom-right', 'bottom-left', 'top-right', 'top-left']).default('bottom-right'),
    }),
    run(ctx, input) {
      const notes = ctx.notes.length;
      const files = [ctx.asset(input.screenAssetId), ctx.asset(input.cameraAssetId)] as const;
      const skipped = [Math.max(0, input.delay), Math.max(0, -input.delay)] as const;
      const left = files.map((asset, i) => {
        if (asset.kind !== 'video') throw new CommandError(`"${asset.name}" is not a video.`, 'Use add_clip for pictures and sounds.');
        if (asset.duration <= skipped[i]!) throw new CommandError(`"${asset.name}" ended before the other recording began.`, 'Check "delay", or add the two files one by one with add_clip.');
        return asset.duration - skipped[i]!;
      });
      const together = Math.abs(left[0]! - left[1]!) < SAME_END;
      const start = ctx.frames(input.at ?? 0);
      const [screen, camera] = files.map((asset, i) => clipFromAsset(ctx, asset, start, { from: skipped[i]!, seconds: together ? Math.min(...left) : left[i]! })) as [Clip, Clip];
      arrange(ctx.seq, { clip: screen, asset: files[0] }, { clip: camera, asset: files[1] }, input.corner);
      screen.linkId = camera.linkId = ctx.newId('lnk');
      putClip(ctx, screen, { role: 'main', mode: input.at === undefined ? 'append' : input.mode });
      camera.start = screen.start;
      putClip(ctx, camera, { role: 'broll', mode: 'place' });
      // That the camera found the main track occupied is how it should be.
      ctx.notes.length = notes;
      const rate = exactFps(ctx.fps);
      return { screenClipId: screen.id, cameraClipId: camera.id, start: ctx.seconds(screen.start), end: Math.round((Math.max(clipEnd(screen), clipEnd(camera)) / rate) * 1000) / 1000 };
    },
  }),
];
