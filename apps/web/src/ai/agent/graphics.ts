/** Tools that build a whole graphic out of several clips in one go, and show it, so that the copilot can correct itself. */
import { secondsToFrames, sequenceDuration, SIGN_OFFS, type SignOff } from '@cutroom/core';
import { contactSheet } from '@cutroom/engine';
import { z } from 'zod';
import { mediaUrl } from '../../lib/api';
import { getProject, getSequence, run as edit } from '../../state/project';
import { partsFor } from '../signoff';
import { grid } from './looking';
import { tool } from './tool';

/** The open sequence at these seconds, side by side. */
function seen(times: number[], signal: AbortSignal): Promise<Blob> {
  const seq = getSequence();
  const frames = [...new Set(times.map((t) => Math.min(sequenceDuration(seq) - 1, secondsToFrames(t, seq.fps))))];
  return contactSheet({ project: getProject(), sequenceId: seq.id, mediaUrl, frames, ...grid(frames.length, seq.width / seq.height), signal });
}

export const graphicTools = [
  tool({
    name: 'sign_off',
    description:
      "Ends the video with the brand's logo: it arrives with a few words, the address of the website and a built-in sound that suits it, in the brand's colours and fonts. Free. Use it whenever a video needs an end card, an outro or a logo at the end, instead of placing the logo yourself. It chooses a background the logo can be read on, comes in over the last picture, makes the video longer, and lets the music run on. What it makes are ordinary clips in one group: change them with set_text, set_clip and set_motion, or delete the group to try another way. You get a picture of it.",
    input: z.object({
      way: z.enum(SIGN_OFFS.map((s) => s.id) as [SignOff['id'], ...SignOff['id'][]]).describe(SIGN_OFFS.map((s) => `${s.id}: ${s.about}`).join(' ')),
      line: z.string().max(70).default('').describe('A few words under the logo, such as the slogan or what to do now. Only what the brand says or the person asked for.'),
      website: z.string().max(80).optional().describe("Left out: the brand's own. Empty: none."),
      sound: z.boolean().default(true),
      ground: z.string().regex(/^#[0-9a-f]{6}$/i).optional().describe('The colour behind the logo, as #rrggbb. Left out, it is chosen so that the logo can be read.'),
      at: z.number().min(0).optional().describe('Seconds on the timeline. Left out: the end of the video.'),
      duration: z.number().min(1.5).max(15).default(3).describe('Seconds. It stays longer when a voice goes on over it.'),
    }),
    changes: true,
    title: ({ way }) => `Ending with the logo: ${SIGN_OFFS.find((s) => s.id === way)!.name}`,
    async run({ sound, ground, ...rest }, { how, signal }) {
      const parts = await partsFor(rest.way, { sound, ground });
      const { output, notes } = edit('add_sign_off', { ...rest, ...parts }, { ...how, strict: true });
      const { clipIds, start, end } = output;
      const { name, logoAssetId } = getProject().brand;
      const missing = !logoAssetId && (name.trim() ? 'The brand has no logo, so its name is written instead.' : 'The brand has neither a logo nor a name, so it says "Your brand". Ask for them, and set them with set_brand before you call this again.');
      const text = [`From ${start.toFixed(2)} s to ${end.toFixed(2)} s: ${clipIds.join(', ')}.`, missing, ...notes, 'The picture shows it coming in and at rest.'].filter(Boolean).join(' ');
      return { text, clipIds, at: start, pictures: [await seen([start + 0.35, start + 0.7, end - 0.3], signal)] };
    },
  }),
];
