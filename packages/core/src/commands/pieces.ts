/** Recordings of a screen with a small camera picture in it: tutorials, streams, calls. Shows the two apart, each as large as it deserves. */
import { z } from 'zod';
import type { Size } from '../layout';
import { BESIDE, bothParts, CAMERA_SCREEN, layOut, markInset, showPiece, type Shown } from '../pieces';
import { sharers } from '../splitScreen';
import { clipEnd, insertClip, isFree, removeClip, type ClipLocation } from '../timeline';
import type { Area, Asset, CameraScreen, Clip, Track } from '../types';
import { clone } from '../util';
import { command, CommandError, type CommandContext } from './define';
import { holdWords } from './seam';

const along = (what: string) => z.number().min(0).max(1).describe(what);

/** Where the camera picture is in a recording. */
export const inset = z.object({ x: along('Left edge.'), y: along('Upper edge.'), width: z.number().min(0.01).max(1), height: z.number().min(0.01).max(1) })
  .refine((a) => a.x + a.width < 1.001 && a.y + a.height < 1.001, 'It reaches beyond the picture: x + width and y + height can be 1 at most.');
/** The part of it that a recipe holds too. */
export const cameraLook = {
  side: z.enum(['top', 'bottom', 'left', 'right']),
  share: z.number().min(0.2).max(0.7),
  screen: z.enum(['fill', 'whole']),
};

/** Directly in front of the other half: over what the frame showed there before, and under cutaways and titles. */
function putOver(ctx: CommandContext, below: Track, clip: Clip): void {
  const { tracks } = ctx.seq;
  const row = tracks.indexOf(below) + 1;
  const free = tracks.slice(row).find((t) => t.kind === 'video' && (t.role === 'broll' || !t.role) && ctx.canEdit(t) && isFree(t, clip.start, clipEnd(clip)));
  if (!free) tracks.splice(row, 0, ctx.newTrack('video', { role: 'broll' }));
  insertClip(free ?? tracks[row]!, clip);
}

type Place = Pick<ClipLocation, 'clip' | 'track'>;

/** Shows two pieces of one moment at once, each in its part of the frame. The sound stays with the clip that was there, which lies below. */
export function inTwoParts(ctx: CommandContext, { clip, track }: Place, natural: Size, [mine, other]: readonly [Shown, Shown]): void {
  const over = { ...clone(clip), id: ctx.clipId() };
  over.linkId = clip.linkId ??= ctx.newId('lnk');
  over.audio.muted = true;
  showPiece(clip, natural, ctx.seq, mine);
  showPiece(over, natural, ctx.seq, other);
  putOver(ctx, track, over);
}

/** Takes the upper of two clips away that show the same moment. The sound stays, whichever of them was heard. */
export function dropOver(ctx: CommandContext, { clip }: Place, over: Place): void {
  ctx.assertEditable(over.track);
  if (clip.audio.muted) clip.audio = clone(over.clip.audio);
  removeClip(over.track, over.clip.id);
  if (!ctx.seq.tracks.some((t) => t.clips.some((c) => c.id !== clip.id && c.linkId === clip.linkId))) delete clip.linkId;
}

export const pieceCommands = [
  command({
    name: 'camera_and_screen', title: 'Camera and screen', group: 'clip',
    description: 'For a recording of a screen, a game or slides with a small picture of the person in it: shows the two apart, the camera large above the screen. Or only one of them: split a clip, open on the camera alone for the hook, then show both. show "screen" with screen "whole" is the recording as it was filmed. The result is two linked, ordinary clips. Calling it again changes them.',
    input: z.object({
      clipIds: z.array(z.string()).min(1).optional().describe('Omit for every clip whose recording has a known camera picture.'),
      camera: inset.optional().describe('Where the small camera picture is in the recording, without its border: fractions of width and height from the top left. Remembered for the recording. Omit when it is known already.'),
      show: z.enum(['both', 'camera', 'screen']).default('both'),
      side: cameraLook.side.optional().describe('Where the camera goes. Omit for the top, or the right side of a wide frame.'),
      share: cameraLook.share.optional().describe('How much of the frame the camera gets. Omit for two fifths, or a third beside the screen.'),
      screen: cameraLook.screen.default(CAMERA_SCREEN.screen).describe('fill cuts the screen to its part of the frame, around "focus". whole shows all of it, smaller; choose it when what stands at the sides matters.'),
      focus: z.object({ x: along('0 is the left edge.'), y: along('0 is the upper edge.') }).optional().describe('The spot of the screen that matters in these clips, as fractions of the recording. Omit for the middle.'),
    }),
    run(ctx, { clipIds, camera, focus, show, screen, ...look }) {
      const { seq } = ctx;
      const assetOf = ({ kind, assetId }: Clip): Asset | undefined => (kind === 'video' && assetId ? ctx.project.assets[assetId] : undefined);
      const found = clipIds?.map((id) => ctx.clip(id)) ?? ctx.editableTracks().flatMap((track) => track.clips.flatMap((clip, index) => (assetOf(clip)?.inset ? { clip, track, index } : [])));
      const pairs = new Map(found.map((at) => bothParts(seq, at)).map((pair) => [pair.base.clip.id, pair]));
      if (!pairs.size) throw new CommandError('No clip here comes from a recording with a known camera picture.', 'Look at a frame of the recording, then pass "clipIds" and "camera".');
      const side = look.side ?? (seq.width > seq.height ? 'right' : CAMERA_SCREEN.side);
      const layout: CameraScreen = { show, screen, side, share: look.share ?? (side === 'left' || side === 'right' ? BESIDE : CAMERA_SCREEN.share), ...(focus ? { focus } : {}) };
      const settle = holdWords(ctx.project, seq);
      const clips: { clipId: string; cameraClipId?: string }[] = [];
      for (const { base, over } of pairs.values()) {
        const { clip } = base;
        const asset = assetOf(clip);
        if (!asset?.width || !asset.height) throw new CommandError(`"${clip.name}" is not a video.`, 'Choose clips of a recording that shows a screen and a person.');
        const [other] = sharers(ctx.project, seq, clip);
        if (other) {
          if (!clipIds) continue;
          throw new CommandError(`"${clip.name}" shares the frame with "${other.clip.name}".`, 'Take the split screen apart first.');
        }
        if (camera) markInset(seq, ctx.editableTracks(), asset, camera);
        if (!asset.inset) throw new CommandError(`It is not known where the camera picture is in "${asset.name}".`, 'Look at a frame of it, then pass "camera".');
        // The sound belongs to the clip below, whichever of the two was heard.
        if (over && clip.audio.muted) clip.audio = clone(over.clip.audio);
        const upper = show === 'both' ? (over?.clip ?? { ...clone(clip), id: ctx.clipId() }) : null;
        layOut(asset as Asset & { inset: Area }, seq, layout, clip, upper);
        if (upper) {
          upper.linkId = clip.linkId ??= ctx.newId('lnk');
          upper.audio.muted = true;
          if (!over) putOver(ctx, base.track, upper);
        } else if (over) dropOver(ctx, base, over);
        clips.push({ clipId: clip.id, ...(upper ? { cameraClipId: upper.id } : {}) });
      }
      settle();
      return { clips };
    },
  }),
];
