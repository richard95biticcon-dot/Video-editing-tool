/** Tools that build a whole graphic out of several clips in one go, and show it, so that the copilot can correct itself. */
import { allClips, arrivalFor, clearOf, clipEnd, exactFps, findClip, positionOfSourceTime, refScale, sceneElement, secondsToFrames, sequenceDuration, showArt, SIGN_OFFS, type Arrival, type SignOff } from '@cutroom/core';
import { contactSheet } from '@cutroom/engine';
import { z } from 'zod';
import { chartMade, saidNow } from '../../editor/panels/elements/said';
import { ApiFailure, mediaUrl } from '../../lib/api';
import { getProject, getSequence, run as edit } from '../../state/project';
import { material } from '../claude';
import { partsFor } from '../signoff';
import { check, line } from './checking';
import { grid } from './looking';
import { id, short, tool } from './tool';

/** The open sequence at these seconds, side by side. */
function seen(times: number[], signal: AbortSignal): Promise<Blob> {
  const seq = getSequence();
  const frames = [...new Set(times.map((t) => Math.min(sequenceDuration(seq) - 1, secondsToFrames(t, seq.fps))))];
  return contactSheet({ project: getProject(), sequenceId: seq.id, mediaUrl, frames, ...grid(frames.length, seq.width / seq.height), signal });
}

/** What to say when the brand kit has no picture for the end of a video. */
function nothingToShow(arrives: Arrival): string {
  const project = getProject();
  const { name, logoAssetId, show } = project.brand;
  if (arrives === 'cover' ? showArt(project) : logoAssetId) return '';
  const known = (arrives === 'cover' && show?.name.trim()) || name.trim();
  return known ? `The brand kit has no ${arrives === 'cover' ? 'cover of a podcast' : 'logo'}, so "${known}" is written instead.` : 'The brand has neither a logo nor a name, so it says "Your brand". Ask for them, and set them with set_brand before you call this again.';
}

/** Six pictures side by side are still large enough to read what is on them. */
const STAGES = 6;
/** When to look at something that builds itself up: once at the beginning, and then each time just before the next thing changes. */
export function stagesOf(changes: readonly number[], seconds: number): number[] {
  const last = Math.max(0, seconds - 0.3);
  // What comes one shortly after the other is one stage.
  const begins = [0, ...changes.filter((t) => t > 0 && t < last)].sort((a, b) => a - b).filter((t, i, all) => i > 0 && t - all[i - 1]! >= 0.35);
  const rests = [...begins.map((t) => t - 0.05), last];
  const all = rests[0]! > 0.6 ? [0.3, ...rests] : rests;
  return all.length <= STAGES ? all : Array.from({ length: STAGES }, (_, i) => all[Math.round((i * (all.length - 1)) / (STAGES - 1))]!);
}

/** The stages of the scene in this clip, as seconds of the open sequence. */
function stagesIn(clipId: string): number[] {
  const seq = getSequence();
  const { clip } = findClip(seq, clipId)!;
  const scene = getProject().sequences[clip.sequenceId!]!;
  const frames = allClips(scene).flatMap(({ clip: piece }) => [piece.start, clipEnd(piece), ...Object.values(piece.keyframes).flatMap((keys) => keys.map((k) => piece.start + k.t))]);
  const fps = exactFps(seq.fps);
  const changes = frames.map((frame) => (positionOfSourceTime(clip, frame / exactFps(scene.fps), seq.fps) - clip.start) / fps);
  return stagesOf(changes, clip.duration / fps).map((t) => clip.start / fps + t);
}

/** Where words are clear of the captions and of what the apps draw, in the way places are given. */
function freeFor(clipId: string): string {
  const seq = getSequence();
  const { left, right, top, bottom } = clearOf(getProject(), seq, findClip(seq, clipId)!.clip);
  const [x, y] = [left, top].map((from, i) => [from, i ? bottom : right].map((edge) => ((edge * refScale(seq)) / (i ? seq.height : seq.width)).toFixed(2)).join(' to '));
  return `x ${x} and y ${y}`;
}

export const graphicTools = [
  tool({
    name: 'make_scene',
    description:
      `Builds a whole moving graphic in one call: an infographic, a diagram, steps, a checklist, a callout, an animated title, kinetic typography, a lower third, a mock-up of a message. You give all of its elements, the lowest first: words, shapes, lines drawn by hand, pictures of the library and ready-made graphics, each with its place, size and colour, when it comes and goes, and how it moves. It lies over the film as one clip, which is moved, trimmed, scaled and deleted like any other (set_clip, trim_clip, move_clips), and people can open it and change every part. Free. When one of the eight scenes of add_ready_scene is what is wanted, take that; for a single chart, review or button add_card is enough.
You get back what can be measured (words outside of the frame, too small, on top of each other, on the captions, under the buttons of the apps, gone too soon, or in a colour that cannot be told from what is behind them) and a picture of every stage. Look at it closely, then call this again with \`scene\` and only the elements that have to change, until it is right. Later fill_scene changes its words.
It looks designed when what belongs together shares an edge (pin "left" or "top-left"), gaps are equal, there are two or three sizes of type (about 90, 56 and 40), one accent colour marks the one thing that matters, and things come 0.1 to 0.3 seconds after each other. Words on a shape need the shape before them in the list, and large enough. Every fact, number, name and quote comes from the person, the product or the film. Never make one up.`,
    input: z.object({
      scene: id.optional().describe('The clip of a scene that is there, to correct it: an element with a name it has takes the place of that one, others come on top, and the rest stays as it is.'),
      name: z.string().trim().min(1).max(60).optional().describe('What a new one shows, such as "Three steps".'),
      at: z.number().min(0).optional().describe('Where a new one begins, in seconds on the timeline.'),
      duration: z.number().min(0.5).max(60).optional().describe('Seconds. Left out, a new one stays for 5.'),
      elements: z.array(sceneElement).max(60).default([]).describe('The lowest first.'),
      remove: z.array(z.string()).max(60).default([]).describe('Names of elements to take out of a scene that is there.'),
    }),
    changes: true,
    title: ({ scene, name }) => (scene ? 'Correcting a graphic' : `Building ${name ? `"${short(name, 36)}"` : 'a graphic'}`),
    async run({ scene, name, at, duration, elements, remove }, { how, signal }) {
      if (!scene && (at === undefined || !elements.length)) throw new ApiFailure('invalid', 'A new scene needs a time and something to show.', 'Give `at` and the elements, or `scene` to change one that is there.', 422);
      const strict = { ...how, strict: true } as const;
      const { output, notes } = scene ? edit('change_scene', { clipId: scene, duration, elements, remove }, strict) : edit('add_scene', { name, at: at!, duration, elements }, strict);
      const { clipId, start, end } = output;
      const times = stagesIn(clipId);
      const wrong = check(getSequence().id).filter((f) => f.clipIds?.includes(clipId));
      const text = [
        `It is clip ${clipId}, from ${start.toFixed(2)} s to ${end.toFixed(2)} s.`,
        scene && at !== undefined && Math.abs(at - start) > 0.05 && 'A scene that is there stays where it is. Move it with move_clips.',
        ...notes,
        wrong.length ? `Wrong with it:\n${wrong.map(line).join('\n')}\nCall this again with scene "${clipId}" and the elements that have to change.${wrong.some((f) => f.fix) ? ' A repair that is ready can be done by check_video.' : ''}` : 'The check finds nothing wrong with it.',
        `Words are clear of captions and buttons between ${freeFor(clipId)}.`,
        `The picture shows it at ${times.map((t) => t.toFixed(2)).join(', ')} s, left to right, top to bottom. See for yourself whether words stay inside their shapes and everything is in line.`,
      ].filter(Boolean).join('\n');
      return { text, clipIds: [clipId], at: start, pictures: [await seen(times, signal)] };
    },
  }),
  tool({
    name: 'find_numbers',
    description:
      'Finds the numbers somebody says on the open sequence and gives back, for each, a chart that shows it at its moment: a number that counts up, a ring for a share, bars for a change. Use it whenever charts, statistics, stats, data, an infographic or animated numbers are wanted for what is said. Then call add_card once for each one that matters, with its template, at, duration and fields as they are given; in a short video one to three are enough. You may shorten the words around a number and give a bar or a row a better name, but never change, round or add a number: it stands there as it was said. Years, dates, ages, guesses and ranges are left out. For numbers that are not said but given to you, call add_card with number, bars, line or ring yourself.',
    input: z.object({}),
    title: () => 'Looking for numbers in what is said',
    run() {
      const { said, missing } = saidNow();
      const seq = getSequence();
      const more = missing && 'Not everything that is heard here has a transcript yet: call transcribe for the rest, then this again.';
      if (!said.length) return more || 'Nobody says a number here that a chart could show.';
      const rows = said.map((n) => {
        const there = chartMade(seq, n);
        return `At ${n.start.toFixed(2)} s, "${n.said}."${there ? ` Has a chart already: ${there}.` : ''}\n${JSON.stringify(n.card)}`;
      });
      return [material('numbers in the timeline speech', rows.join('\n')), more].filter(Boolean).join('\n');
    },
  }),
  tool({
    name: 'sign_off',
    description:
      "Ends the video with the brand's logo, or with the cover of its podcast: it arrives with a few words, the address of the website and a built-in sound that suits it, in the brand's colours and fonts. Free. Use it whenever a video needs an end card, an outro or a logo at the end, instead of placing the logo yourself. It chooses a background the logo can be read on, comes in over the last picture, makes the video longer, and lets the music run on. What it makes are ordinary clips in one group: change them with set_text, set_clip and set_motion, or delete the group to try another way. You get a picture of it.",
    input: z.object({
      way: z.enum(SIGN_OFFS.map((s) => s.id) as [SignOff['id'], ...SignOff['id'][]]).describe(SIGN_OFFS.map((s) => `${s.id}: ${s.about}`).join(' ')),
      arrives: z.enum(['logo', 'cover']).optional().describe('Left out: the cover when the brand kit has one and the video is no ad, else the logo.'),
      line: z.string().max(70).default('').describe('A few words under it, such as the slogan or what to do now ("Listen to the whole episode"). Only what the brand says or the person asked for. Under a cover, the name of the show when left out.'),
      website: z.string().max(80).optional().describe("Left out: the brand's own. Empty: none."),
      sound: z.boolean().default(true),
      ground: z.string().regex(/^#[0-9a-f]{6}$/i).optional().describe('The colour behind the logo, as #rrggbb. Left out, it is chosen so that the logo can be read.'),
      at: z.number().min(0).optional().describe('Seconds on the timeline. Left out: the end of the video.'),
      duration: z.number().min(1.5).max(15).default(3).describe('Seconds. It stays longer when a voice goes on over it.'),
    }),
    changes: true,
    title: ({ way, arrives = arrivalFor(getProject(), getSequence()) }) => `Ending with the ${arrives}: ${SIGN_OFFS.find((s) => s.id === way)!.name}`,
    async run({ arrives = arrivalFor(getProject(), getSequence()), sound, ground, ...rest }, { how, signal }) {
      const parts = await partsFor(rest.way, { arrives, sound, ground });
      const { output, notes } = edit('add_sign_off', { ...rest, arrives, ...parts }, { ...how, strict: true });
      const { clipIds, start, end } = output;
      const missing = nothingToShow(arrives);
      const text = [`From ${start.toFixed(2)} s to ${end.toFixed(2)} s: ${clipIds.join(', ')}.`, missing, ...notes, 'The picture shows it coming in and at rest.'].filter(Boolean).join(' ');
      return { text, clipIds, at: start, pictures: [await seen([start + 0.35, start + 0.7, end - 0.3], signal)] };
    },
  }),
];
